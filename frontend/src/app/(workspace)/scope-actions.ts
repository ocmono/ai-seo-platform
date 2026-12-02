"use server";

import { redirect } from "next/navigation";
import { requireUser, selectWorkspace } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { resolveWorkspaceScope } from "@api/tenancy/workspace-scope";
import { actionError, field, InputError, recordId } from "@api/shared/validators/input";
import type { RowDataPacket } from "mysql2/promise";
import type { ScopeChoices } from "@contracts/workspace-scope";

export async function loadScopeChoices(form: FormData): Promise<{ error: string; choices?: ScopeChoices }> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const choices = await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "read");
      const [clients] = await connection.execute<(RowDataPacket & ScopeChoices["clients"][number])[]>(
        "SELECT id, name FROM clients WHERE workspace_id = ? AND status <> 'Archived' ORDER BY name, id", [workspace]);
      const [projects] = await connection.execute<(RowDataPacket & ScopeChoices["projects"][number])[]>(
        `SELECT p.id, p.name, p.client_id AS clientId FROM projects p
         JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
         WHERE p.workspace_id = ? AND c.status <> 'Archived' ORDER BY p.name, p.id`, [workspace]);
      return { clients: clients.map(({ id, name }) => ({ id, name })), projects: projects.map(({ id, name, clientId }) => ({ id, name, clientId })) };
    });
    return { error: "", choices };
  } catch (error) {
    return actionError(error);
  }
}

export async function changeWorkspaceScope(form: FormData) {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const client = field(form, "client") ? recordId(form, "client") : null;
    const project = field(form, "project") ? recordId(form, "project") : null;
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "read");
      const scope = await resolveWorkspaceScope(connection, workspace, client, project);
      if (scope.clientId !== client || scope.projectId !== project) throw new InputError("That workspace selection is unavailable.");
      await connection.execute(`INSERT INTO user_workspace_preferences (user_id, workspace_id, client_id, project_id)
        VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE workspace_id = ?, client_id = ?, project_id = ?`,
      [user.id, workspace, client, project, workspace, client, project]);
    });
    await selectWorkspace(workspace);
  } catch (error) {
    return actionError(error);
  }
  redirect("/dashboard");
}
