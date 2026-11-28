import { refresh } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { editableRoles } from "@contracts/workspace";
import { requireUser } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { actionError, choice, hasCode, InputError, recordId } from "@api/shared/validators/input";
import { sendInvitation } from "@api/identity/invitations/actions";

export async function manageMember(form: FormData) {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const operation = choice(form, "operation", ["add", "change", "remove"] as const);
    if (operation === "add") return sendInvitation(form);
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "admin");
      const member = recordId(form, "member");
      const [members] = await connection.execute<(RowDataPacket & { role: string })[]>(
        "SELECT role FROM members WHERE workspace_id = ? AND user_id = ? FOR UPDATE", [workspace, member]);
      if (!members[0] || members[0].role === "Admin") throw new InputError("This member cannot be changed.");
      if (operation === "change") {
        await connection.execute("UPDATE members SET role = ? WHERE workspace_id = ? AND user_id = ?",
          [choice(form, "role", editableRoles), workspace, member]);
      } else {
        await connection.execute("UPDATE tasks SET assignee_id = NULL WHERE workspace_id = ? AND assignee_id = ?", [workspace, member]);
        const [deleted] = await connection.execute<ResultSetHeader>(
          "DELETE FROM members WHERE workspace_id = ? AND user_id = ?", [workspace, member]);
        if (!deleted.affectedRows) throw new InputError("Member unavailable.");
      }
    });
  } catch (error) {
    if (hasCode(error, "ER_DUP_ENTRY")) return { error: "That person is already a workspace member." };
    return actionError(error);
  }
  refresh();
  return { error: "" };
}
