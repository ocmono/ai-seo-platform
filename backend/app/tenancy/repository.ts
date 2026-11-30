import type { RowDataPacket } from "mysql2/promise";
import type { EngineSettings } from "@contracts/engines";
import type { Client, Member, Project, Task, WorkspaceData, WorkspaceSummary } from "@contracts/workspace";
import { requestedWorkspace } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { readOrganizationSettings } from "@api/tenancy/policies";
import { resolveOrganization } from "@api/tenancy/permissions";

export async function loadWorkspace(userId: string) {
  const preferred = await requestedWorkspace();
  return transaction(async (connection) => {
    const [entries] = await connection.execute<(RowDataPacket & WorkspaceSummary)[]>(
      `SELECT w.id, w.name, m.role FROM members m JOIN workspaces w ON w.id = m.workspace_id
      WHERE m.user_id = ? ORDER BY w.name, w.id`, [userId]);
    const workspaces = entries.map(({ id, name, role }) => ({ id, name, role }));
    const active = workspaces.find(({ id }) => id === preferred) ?? workspaces[0];
    if (!active) return null;
    const context = await resolveOrganization(connection, userId, active.id, "read");
    const [clients] = await connection.execute<(RowDataPacket & Client)[]>(
      "SELECT id, name, website, status, country, currency, timezone FROM clients WHERE workspace_id = ? ORDER BY name, id", [active.id]);
    const [projects] = await connection.execute<(RowDataPacket & Project)[]>(
      "SELECT id, client_id AS clientId, name, url, status FROM projects WHERE workspace_id = ? ORDER BY name, id", [active.id]);
    const [tasks] = await connection.execute<(RowDataPacket & Task)[]>(
      `SELECT t.id, t.project_id AS projectId, t.title, t.description, COALESCE(t.assignee_id, '') AS assigneeId,
      COALESCE(u.name, '') AS assignee, COALESCE(DATE_FORMAT(t.due, '%Y-%m-%d'), '') AS due, t.priority, t.status, t.category
      FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id WHERE t.workspace_id = ? ORDER BY t.title, t.id`, [active.id]);
    const [members] = await connection.execute<(RowDataPacket & Member)[]>(
      `SELECT u.id, u.name, u.email, m.role FROM members m JOIN users u ON u.id = m.user_id
      WHERE m.workspace_id = ? ORDER BY u.name, u.id`, [active.id]);
    const [engines] = await connection.execute<(RowDataPacket & EngineSettings)[]>(
      "SELECT ai_provider AS aiProvider, ai_model AS aiModel, seo_strategy AS seoStrategy FROM workspace_engines WHERE workspace_id = ?",
      [active.id]);
    const data: WorkspaceData = {
      clients: clients.map((row) => ({ ...row })),
      projects: projects.map((row) => ({ ...row })),
      tasks: tasks.map((row) => ({ ...row })),
      members: members.map((row) => ({ ...row })),
      engines: engines[0] ? { ...engines[0] } : { aiProvider: null, aiModel: "", seoStrategy: null },
      organization: await readOrganizationSettings(connection, context),
    };
    return { active, workspaces, data };
  });
}
