import type { RowDataPacket } from "mysql2/promise";
import { transaction, database } from "@api/core/database/pool";
import { actionError, emailAddress, field, InputError } from "@api/shared/validators/input";
import { consumeUserToken, sendUserToken } from "./account-tokens";
import { currentUser, hashPassword, reserveSignInAttempt } from "./session";

export async function resendVerification() {
  try {
    const user = await currentUser();
    if (!user) throw new InputError("Sign in to resend your verification email.");
    if (user.emailVerified) return { error: "", message: "Your email is already verified." };
    if (!await transaction((db) => reserveSignInAttempt(db, "verification:" + user.id))) {
      throw new InputError("Too many requests. Try again in 15 minutes.");
    }
    await sendUserToken(user, "verify");
    return { error: "", message: "Verification email sent. Check your inbox." };
  } catch (error) {
    return actionError(error);
  }
}

export async function verifyEmail(form: FormData) {
  try {
    await transaction(async (db) => {
      const id = await consumeUserToken(db, field(form, "token"), "verify");
      await db.execute("UPDATE users SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP()) WHERE id = ?", [id]);
    });
    return { error: "" };
  } catch (error) {
    return actionError(error);
  }
}

export async function requestPasswordReset(form: FormData) {
  try {
    const email = emailAddress(form);
    if (await transaction((db) => reserveSignInAttempt(db, "reset:" + email))) {
      const [users] = await database().execute<(RowDataPacket & { id: string; email: string })[]>(
        "SELECT id, email FROM users WHERE email = ?", [email]);
      if (users[0]) {
        try { await sendUserToken(users[0], "reset"); }
        catch { console.error("Password reset email delivery failed."); }
      }
    }
    return { error: "", message: "If an account matches that email, a reset link will be sent." };
  } catch (error) {
    return actionError(error);
  }
}

export async function resetPassword(form: FormData) {
  try {
    const password = field(form, "password");
    if (password.length < 12 || password.length > 128) throw new InputError("Use a password with 12 to 128 characters.");
    if (password !== field(form, "confirm")) throw new InputError("Both passwords must match.");
    const hash = await hashPassword(password);
    await transaction(async (db) => {
      const id = await consumeUserToken(db, field(form, "token"), "reset");
      await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [hash, id]);
      await db.execute("DELETE FROM sessions WHERE user_id = ?", [id]);
    });
    return { error: "" };
  } catch (error) {
    return actionError(error);
  }
}
