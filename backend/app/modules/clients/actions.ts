import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { clientStatuses, priorities, projectStatuses, taskStatuses } from "@contracts/workspace";
import { requireUser } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { actionError, choice, dueDate, field, hasCode, InputError, recordId, text, webUrl } from "@api/shared/validators/input";

export async function saveRecord(form: FormData) {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const kind = choice(form, "kind", ["client", "project", "task"] as const);
    const name = text(form, "name", kind === "task" ? "Title" : "Name");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      if (kind === "client") {
        await connection.execute("INSERT INTO clients (workspace_id, id, name, website, status) VALUES (?, ?, ?, ?, ?)",
          [workspace, randomUUID(), name, webUrl(form), choice(form, "status", clientStatuses)]);
      } else if (kind === "project") {
        await connection.execute("INSERT INTO projects (workspace_id, id, client_id, name, url, status) VALUES (?, ?, ?, ?, ?, ?)",
          [workspace, randomUUID(), recordId(form, "client"), name, webUrl(form), choice(form, "status", projectStatuses)]);
      } else {
        const project = recordId(form, "project");
        const values = [project, name, text(form, "description", "Description", 4000, false),
          field(form, "assignee") ? recordId(form, "assignee") : null, dueDate(form),
          choice(form, "priority", priorities), choice(form, "status", taskStatuses)];
        if (field(form, "id")) {
          const id = recordId(form, "id");
          const [existing] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM tasks WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, id]);
          if (!existing.length) throw new InputError("Task unavailable in this workspace.");
          await connection.execute(
            `UPDATE tasks SET project_id = ?, title = ?, description = ?, assignee_id = ?, due = ?, priority = ?, status = ?
            WHERE workspace_id = ? AND id = ?`, [...values, workspace, id]);
        } else {
          await connection.execute(
            `INSERT INTO tasks (project_id, title, description, assignee_id, due, priority, status, workspace_id, id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...values, workspace, randomUUID()]);
        }
      }
    });
  } catch (error) {
    if (hasCode(error, "ER_NO_REFERENCED_ROW_2")) return { error: "Choose a client, project, or assignee in this workspace." };
    return actionError(error);
  }
  refresh();
  return { error: "" };
}
