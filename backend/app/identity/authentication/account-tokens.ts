import { createHash, randomBytes } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";
import { InputError } from "@api/shared/validators/input";
import { sendAccountLink } from "./email";

export function tokenHash(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new InputError("This link is invalid or has expired.");
  return createHash("sha256").update(token).digest();
}

export function newToken() {
  return randomBytes(32).toString("base64url");
}

export async function issueUserToken(userId: string, purpose: "verify" | "reset") {
  const token = newToken();
  const hash = tokenHash(token);
  const duration = purpose === "verify" ? 1440 : 30;
  await database().execute(
    `INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))
     ON DUPLICATE KEY UPDATE token_hash = ?, expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE)`,
    [userId, purpose, hash, duration, hash, duration]);
  return token;
}

export async function sendUserToken(user: { id: string; email: string }, purpose: "verify" | "reset") {
  const token = await issueUserToken(user.id, purpose);
  await sendAccountLink(user.email, purpose === "verify" ? "Verify your Orbit Marketing email" : "Reset your Orbit Marketing password",
    purpose === "verify" ? "/verify-email" : "/reset-password", token);
}

export async function consumeUserToken(connection: PoolConnection, token: string, purpose: "verify" | "reset") {
  const hash = tokenHash(token);
  const [rows] = await connection.execute<(RowDataPacket & { user_id: string })[]>(
    "SELECT user_id FROM account_tokens WHERE token_hash = ? AND purpose = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE",
    [hash, purpose]);
  if (!rows[0]) throw new InputError("This link is invalid or has expired. Request a new one.");
  await connection.execute("DELETE FROM account_tokens WHERE token_hash = ?", [hash]);
  return rows[0].user_id;
}
