import { randomUUID } from "node:crypto";
import { recordClientActivity } from "./activity";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { clientStatuses, contentTypes, priorities, projectStatuses, taskCategories, taskStatuses } from "@contracts/workspace";
import { requireUser } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import type { MarketingModule } from "@contracts/workspace-scope";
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
        const values = [name, webUrl(form), choice(form, "status", clientStatuses)];
        if (field(form, "id")) {
          const id = recordId(form, "id");
          const [[existing]] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM clients WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, id]);
          if (!existing) throw new InputError("Client unavailable in this workspace.");
          await connection.execute("UPDATE clients SET name = ?, website = ?, status = ? WHERE workspace_id = ? AND id = ?",
            [...values, workspace, id]);
          await recordClientActivity(connection, workspace, id, user.id, "Updated client details.");
        } else {
          const id = randomUUID();
          await connection.execute("INSERT INTO clients (workspace_id, id, name, website, status) VALUES (?, ?, ?, ?, ?)",
            [workspace, id, ...values]);
          await recordClientActivity(connection, workspace, id, user.id, "Created client.");
        }
      } else if (kind === "project") {
        const values = [recordId(form, "client"), name, webUrl(form), choice(form, "status", projectStatuses)];
        if (field(form, "id")) {
          const id = recordId(form, "id");
          const [existing] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM projects WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, id]);
          if (!existing.length) throw new InputError("Project unavailable in this workspace.");
          await connection.execute(
            "UPDATE projects SET client_id = ?, name = ?, url = ?, status = ? WHERE workspace_id = ? AND id = ?",
            [...values, workspace, id]);
        } else {
          const [[available]] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM clients WHERE workspace_id = ? AND id = ? AND status <> 'Archived' FOR SHARE", [workspace, values[0]]);
          if (!available) throw new InputError("Choose a client that is available for new projects.");
          await connection.execute("INSERT INTO projects (workspace_id, id, client_id, name, url, status) VALUES (?, ?, ?, ?, ?, ?)",
            [workspace, randomUUID(), ...values]);
        }
      } else {
        const project = recordId(form, "project");
        const category = field(form, "category") ? choice(form, "category", taskCategories) : null;
        const contentType = category === "Content" && field(form, "contentType") ? choice(form, "contentType", contentTypes) : null;
        const moduleForCategory: Record<string, MarketingModule> = { SEO: "seo", Content: "content", Creative: "creative", Campaign: "campaigns" };
        const values = [project, name, text(form, "description", "Description", 4000, false),
          field(form, "assignee") ? recordId(form, "assignee") : null, dueDate(form),
          choice(form, "priority", priorities), choice(form, "status", taskStatuses),
          category];
        if (field(form, "id")) {
          const id = recordId(form, "id");
          const [[existing]] = await connection.execute<(RowDataPacket & { project_id: string; category: string })[]>(
            "SELECT project_id, category FROM tasks WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, id]);
          if (!existing) throw new InputError("Task unavailable in this workspace.");
          const nextCategory = category ?? existing.category;
          const module = moduleForCategory[nextCategory];
          if (module && (existing.project_id !== project || existing.category !== nextCategory)) {
            await requireProjectModule(connection, workspace, project, module, user.id);
          }
          await connection.execute(
            `UPDATE tasks SET project_id = ?, title = ?, description = ?, assignee_id = ?, due = ?, priority = ?, status = ?, category = COALESCE(?, category),
            content_type = CASE WHEN category <> 'Content' THEN NULL WHEN ? THEN ? ELSE content_type END
            WHERE workspace_id = ? AND id = ?`, [...values, form.has("contentType"), contentType, workspace, id]);
        } else {
          if (category && moduleForCategory[category]) await requireProjectModule(connection, workspace, project, moduleForCategory[category], user.id);
          await connection.execute(
            `INSERT INTO tasks (project_id, title, description, assignee_id, due, priority, status, category, content_type, workspace_id, id)
            VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, 'Task'), ?, ?, ?)`, [...values, contentType, workspace, randomUUID()]);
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

export async function deleteProject(form: FormData) {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const id = recordId(form, "id");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      const [existing] = await connection.execute<RowDataPacket[]>(
        "SELECT id FROM projects WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, id]);
      if (!existing.length) throw new InputError("Project unavailable in this workspace.");
      await connection.execute("DELETE FROM tasks WHERE workspace_id = ? AND project_id = ?", [workspace, id]);
      await connection.execute("DELETE FROM projects WHERE workspace_id = ? AND id = ?", [workspace, id]);
    });
  } catch (error) {
    if (hasCode(error, "ER_ROW_IS_REFERENCED_2")) return { error: "This project has other linked records and cannot be deleted." };
    return actionError(error);
  }
  refresh();
  return { error: "" };
}
