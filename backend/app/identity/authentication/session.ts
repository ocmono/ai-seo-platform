import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";
import { InputError } from "@api/shared/validators/input";

const scrypt = promisify(scryptCallback);
const keyLength = 32;
const tokenCookie = "orbit_session";
const workspaceCookie = "orbit_workspace";
const duration = 7 * 24 * 60 * 60;
const options = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };
const digest = (value: string) => createHash("sha256").update(value).digest();

export type User = { id: string; name: string; email: string; emailVerified: boolean };

export function skipLocalEmailVerification() {
  return process.env.NODE_ENV === "development" && process.env.SKIP_LOCAL_EMAIL_VERIFICATION === "true";
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, keyLength) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, hash?: string) {
  const [salt, expected] = (hash ?? `${"0".repeat(32)}:${"0".repeat(keyLength * 2)}`).split(":");
  const key = await scrypt(password, salt, keyLength) as Buffer;
  const expectedKey = Buffer.from(expected ?? "", "hex");
  return expectedKey.length === key.length && timingSafeEqual(key, expectedKey) && Boolean(hash);
}

export async function beginSession(userId: string, expectedPasswordHash?: string) {
  const token = randomBytes(32).toString("base64url");
  const store = await cookies();
  const oldToken = store.get(tokenCookie)?.value;
  const [insert] = await database().execute<ResultSetHeader>(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     SELECT ?, id, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND) FROM users
     WHERE id = ? AND (? IS NULL OR BINARY password_hash = ?)`,
    [digest(token), duration, userId, expectedPasswordHash ?? null, expectedPasswordHash ?? null]);
  if (!insert.affectedRows) throw new InputError("Unable to sign in. Check your password and try again.");
  if (oldToken) await database().execute("DELETE FROM sessions WHERE token_hash = ?", [digest(oldToken)]);
  store.set(tokenCookie, token, { ...options, maxAge: duration });
  store.set(workspaceCookie, "", { ...options, maxAge: 0 });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(tokenCookie)?.value;
  if (token) await database().execute("DELETE FROM sessions WHERE token_hash = ?", [digest(token)]);
  store.set(tokenCookie, "", { ...options, maxAge: 0 });
  store.set(workspaceCookie, "", { ...options, maxAge: 0 });
  store.set("orbit_invite", "", { ...options, maxAge: 0 });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(tokenCookie)?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [rows] = await database().execute<(Omit<User, "emailVerified"> & { emailVerified: number } & RowDataPacket)[]>(
    `SELECT u.id, u.name, u.email, u.email_verified_at IS NOT NULL AS emailVerified FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`, [digest(token)]);
  const user = rows[0];
  return user ? { ...user, emailVerified: Boolean(user.emailVerified) } : null;
}

export async function requireUser({ verifiedEmail = false } = {}) {
  const user = await currentUser();
  if (!user) throw new InputError("Your session has ended. Sign in again.");
  if (!user.emailVerified && (verifiedEmail || !skipLocalEmailVerification())) {
    throw new InputError("Verify your email before accessing an organization.");
  }
  return user;
}

export async function rememberInvitation(token: string) {
  if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
    (await cookies()).set("orbit_invite", token, { ...options, maxAge: 7 * 86400 });
  }
}

export async function pendingInvitation() {
  return (await cookies()).get("orbit_invite")?.value;
}

export async function clearInvitation() {
  (await cookies()).set("orbit_invite", "", { ...options, maxAge: 0 });
}

export async function requestedWorkspace() {
  return (await cookies()).get(workspaceCookie)?.value;
}

export async function selectWorkspace(workspaceId: string) {
  (await cookies()).set(workspaceCookie, workspaceId, { ...options, maxAge: duration });
}

export async function insertWorkspace(connection: PoolConnection, userId: string, name: string, id: string = randomUUID()) {
  await connection.execute("INSERT INTO workspaces (id, name) VALUES (?, ?)", [id, name]);
  await connection.execute("INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, 'Admin')", [id, userId]);
  return id;
}

export async function reserveSignInAttempt(connection: PoolConnection, email: string) {
  const key = digest(email);
  await connection.execute(
    `INSERT INTO sign_in_attempts (scope, attempts, expires_at) VALUES (?, 1, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE))
    ON DUPLICATE KEY UPDATE attempts = IF(expires_at <= UTC_TIMESTAMP(), 1, LEAST(attempts + 1, 11)),
    expires_at = IF(expires_at <= UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE), expires_at)`, [key]);
  const [rows] = await connection.execute<(RowDataPacket & { attempts: number })[]>(
    "SELECT attempts FROM sign_in_attempts WHERE scope = ?", [key]);
  return rows[0].attempts <= 10;
}

export async function clearSignInAttempts(email: string) {
  await database().execute("DELETE FROM sign_in_attempts WHERE scope = ?", [digest(email)]);
}
