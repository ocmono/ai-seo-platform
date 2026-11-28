import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { requireUser, selectWorkspace, clearInvitation, pendingInvitation, reserveSignInAttempt } from "@api/identity/authentication/session";
import { sendAccountLink } from "@api/identity/authentication/email";
import { newToken, tokenHash } from "@api/identity/authentication/account-tokens";
import { resolveOrganization } from "@api/tenancy/permissions";
import { actionError, choice, emailAddress, field, InputError, recordId } from "@api/shared/validators/input";
import { editableRoles } from "@contracts/workspace";

export async function sendInvitation(form: FormData) {
  try {
    const user = await requireUser();
    const organization = recordId(form, "workspace");
    const email = emailAddress(form);
    const role = choice(form, "role", editableRoles);
    const token = newToken();
    const hash = tokenHash(token);
    const allowed = await transaction(async (db) => {
      await resolveOrganization(db, user.id, organization, "admin");
      if (!await reserveSignInAttempt(db, "invitations:" + organization + ":" + user.id)) return false;
      const [existing] = await db.execute<RowDataPacket[]>(
        "SELECT 1 FROM members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? AND u.email = ?", [organization, email]);
      if (existing.length) throw new InputError("That person is already a member.");
      await db.execute(
        `INSERT INTO organization_invitations (workspace_id, email, role, token_hash, expires_at)
         VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY))
         ON DUPLICATE KEY UPDATE role = ?, token_hash = ?, expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY)`,
        [organization, email, role, hash, role, hash]);
      return true;
    });
    if (!allowed) throw new InputError("Too many invitations. Try again in 15 minutes.");
    await sendAccountLink(email, "Organization invitation to Orbit Marketing", "/accept-invitation", token);
    return { error: "", message: "Invitation sent." };
  } catch (error) {
    return actionError(error);
  }
}

export async function acceptInvitation(form: FormData) {
  try {
    const user = await requireUser({ verifiedEmail: true });
    const hash = tokenHash(field(form, "token") || await pendingInvitation() || "");
    const organization = await transaction(async (db) => {
      const [rows] = await db.execute<(RowDataPacket & { workspace_id: string; role: "Editor" | "Viewer" })[]>(
        `SELECT workspace_id, role FROM organization_invitations
         WHERE token_hash = ? AND email = ? AND expires_at > UTC_TIMESTAMP() FOR UPDATE`, [hash, user.email]);
      if (!rows[0]) throw new InputError("This invitation is expired, already used, or addressed to a different email.");
      const { workspace_id, role } = rows[0];
      await db.execute(
        "INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE role = members.role",
        [workspace_id, user.id, role]);
      await db.execute("DELETE FROM organization_invitations WHERE token_hash = ?", [hash]);
      return workspace_id;
    });
    await selectWorkspace(organization);
    await clearInvitation();
    return { error: "" };
  } catch (error) {
    return actionError(error);
  }
}

export async function dismissInvitation() {
  await clearInvitation();
  return { error: "" };
}
