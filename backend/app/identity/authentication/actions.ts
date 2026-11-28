import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
import { database, transaction } from "@api/core/database/pool";
import { endSession, beginSession, clearSignInAttempts, hashPassword, rememberInvitation, reserveSignInAttempt, skipLocalEmailVerification, verifyPassword } from "@api/identity/authentication/session";
import { sendUserToken } from "./account-tokens";
import { registrationPolicies } from "./legal";
import { actionError, emailAddress, field, hasCode, InputError, text } from "@api/shared/validators/input";

export async function authenticate(form: FormData): Promise<{ error: string; next?: string }> {
  try {
    const email = emailAddress(form);
    const password = field(form, "password");
    const registering = field(form, "mode") === "register";
    if (!password || password.length > 128 || (registering && password.length < 12)) {
      throw new InputError(registering ? "Use a password with 12 to 128 characters." : "Email or password is incorrect.");
    }
    if (registering) {
      const name = text(form, "name", "Full name");
      const policies = registrationPolicies();
      if (policies && field(form, "policies") !== policies.version) throw new InputError("Review and accept the current terms and privacy policy.");
      if (!await transaction((connection) => reserveSignInAttempt(connection, "registration:" + email))) {
        throw new InputError("Too many requests. Try again in 15 minutes.");
      }
      const id = randomUUID();
      const passwordHash = await hashPassword(password);
      await database().execute(`INSERT INTO users (id, email, name, password_hash, policy_version, policy_accepted_at)
        VALUES (?, ?, ?, ?, ?, IF(? IS NULL, NULL, UTC_TIMESTAMP()))`,
        [id, email, name, passwordHash, policies?.version ?? null, policies?.version ?? null]);
      await beginSession(id);
      const invite = field(form, "invite");
      await rememberInvitation(invite);
      if (skipLocalEmailVerification() && !/^[A-Za-z0-9_-]{43}$/.test(invite)) {
        return { error: "", next: "/onboarding" };
      }
      try { await sendUserToken({ id, email }, "verify"); }
      catch { return { error: "", next: "/verify-email?delivery=retry" }; }
      return { error: "", next: "/verify-email?delivery=sent" };
    } else {
      const allowed = await transaction((connection) => reserveSignInAttempt(connection, email));
      if (!allowed) throw new InputError("Too many sign-in attempts. Try again in 15 minutes.");
      const [rows] = await database().execute<(RowDataPacket & { id: string; password_hash: string })[]>(
        "SELECT id, password_hash FROM users WHERE email = ?", [email]);
      const user = rows[0];
      if (!await verifyPassword(password, user?.password_hash) || !user) {
        throw new InputError("Email or password is incorrect.");
      }
      await clearSignInAttempts(email);
      await beginSession(user.id, user.password_hash);
      await rememberInvitation(field(form, "invite"));
    }
  } catch (error) {
    if (hasCode(error, "ER_DUP_ENTRY")) return { error: "Unable to create that account. If you already have an account, sign in." };
    return actionError(error);
  }
  return { error: "", next: "/onboarding" };
}

export async function signOut() {
  await endSession();
  redirect("/sign-in");
}
