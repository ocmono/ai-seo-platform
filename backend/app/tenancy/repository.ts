import type { RowDataPacket } from "mysql2/promise";
import type { EngineSettings } from "@contracts/engines";
import type { Client, Member, Project, Task, WorkspaceData, WorkspaceSummary } from "@contracts/workspace";
import { requestedWorkspace } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { readOrganizationSettings } from "@api/tenancy/policies";
import { resolveOrganization } from "@api/tenancy/permissions";
import { resolveWorkspaceScope, workspacePreference } from "./workspace-scope";

export async function loadWorkspace(userId: string) {
  const preferred = await requestedWorkspace();
  return transaction(async (connection) => {
    const [entries] = await connection.execute<(RowDataPacket & WorkspaceSummary)[]>(
      `SELECT w.id, w.name, m.role, w.organization_type AS organizationType,
        (SELECT COUNT(*) FROM clients c WHERE c.workspace_id = w.id AND c.status <> 'Archived') AS clientCount
      FROM members m JOIN workspaces w ON w.id = m.workspace_id
      WHERE m.user_id = ? ORDER BY w.name, w.id`, [userId]);
    const workspaces = entries.map(({ id, name, role, organizationType, clientCount }) => ({ id, name, role, organizationType, clientCount: Number(clientCount) }));
    const saved = await workspacePreference(connection, userId);
    const active = workspaces.find(({ id }) => id === (preferred ?? saved?.workspace_id)) ?? workspaces[0];
    if (!active) return null;
    const context = await resolveOrganization(connection, userId, active.id, "read");
    const selection = saved?.workspace_id === active.id ? saved : undefined;
    const scope = await resolveWorkspaceScope(connection, active.id, selection?.client_id ?? null, selection?.project_id ?? null);
    const [clients] = await connection.execute<(RowDataPacket & Client)[]>(
      `SELECT id, name, website, status, country, currency, timezone, industry, account_manager_id AS accountManagerId,
       COALESCE(services, JSON_ARRAY()) AS services FROM clients WHERE workspace_id = ? ORDER BY name, id`, [active.id]);
    const contactSearch = new Map<string, string>();
    if (context.role !== "Viewer") {
      const [contacts] = await connection.execute<(RowDataPacket & { client_id: string; name: string; email: string; phone: string })[]>(
        "SELECT client_id, name, email, phone FROM client_contacts WHERE workspace_id = ?", [active.id]);
      for (const contact of contacts) contactSearch.set(contact.client_id,
        `${contactSearch.get(contact.client_id) ?? ""} ${contact.name} ${contact.email} ${contact.phone}`);
    }
    const [projects] = await connection.execute<(RowDataPacket & Project)[]>(
      "SELECT id, client_id AS clientId, name, url, status FROM projects WHERE workspace_id = ? ORDER BY name, id", [active.id]);
    const [tasks] = await connection.execute<(RowDataPacket & Task)[]>(
      `SELECT t.id, t.project_id AS projectId, t.title, t.description, COALESCE(t.assignee_id, '') AS assigneeId,
      COALESCE(u.name, '') AS assignee, COALESCE(DATE_FORMAT(t.due, '%Y-%m-%d'), '') AS due, t.priority, t.status, t.category, t.content_type AS contentType,
      DATE_FORMAT(article.planned_publish_date, '%Y-%m-%d') AS plannedPublishDate
      FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN content_articles article ON article.workspace_id = t.workspace_id AND article.task_id = t.id AND article.status = 'Approved' AND t.category = 'Content'
      WHERE t.workspace_id = ? ORDER BY t.title, t.id`, [active.id]);
    const [members] = await connection.execute<(RowDataPacket & Member)[]>(
      `SELECT u.id, u.name, u.email, m.role FROM members m JOIN users u ON u.id = m.user_id
      WHERE m.workspace_id = ? ORDER BY u.name, u.id`, [active.id]);
    const [engines] = await connection.execute<(RowDataPacket & EngineSettings)[]>(
      "SELECT ai_provider AS aiProvider, ai_model AS aiModel, seo_strategy AS seoStrategy FROM workspace_engines WHERE workspace_id = ?",
      [active.id]);
    const scopedProjects = projects.filter(({ id, clientId }) => (!scope.projectId || id === scope.projectId) && (!scope.clientId || clientId === scope.clientId));
    const projectIds = new Set(scopedProjects.map(({ id }) => id));
    const data: WorkspaceData = {
      clients: clients.filter(({ id }) => !scope.clientId || id === scope.clientId).map((row) => ({ ...row, contactSearch: contactSearch.get(row.id) })),
      projects: scopedProjects.map((row) => ({ ...row })),
      tasks: tasks.filter(({ projectId }) => projectIds.has(projectId)).map((row) => ({ ...row })),
      members: members.map((row) => ({ ...row })),
      engines: engines[0] ? { ...engines[0] } : { aiProvider: null, aiModel: "", seoStrategy: null },
      organization: await readOrganizationSettings(connection, context),
    };
    if (!data.organization.policy.seoEnabled) scope.modules = scope.modules.filter((module) => module !== "seo");
    const selectable = clients.filter(({ status }) => status !== "Archived").map(({ id, name }) => ({ id, name }));
    const selectableIds = new Set(selectable.map(({ id }) => id));
    return { active, workspaces, data, scope, hasSavedScope: Boolean(selection), scopeChoices: {
      clients: selectable,
      projects: projects.filter(({ clientId }) => selectableIds.has(clientId)).map(({ id, name, clientId }) => ({ id, name, clientId })),
    } };
  });
}
