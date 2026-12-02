import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { InputError } from "@api/shared/validators/input";
import { marketingModules, servicePackagesEnabled, type MarketingModule, type WorkspaceScope } from "@contracts/workspace-scope";

export async function workspacePreference(connection: PoolConnection, user: string) {
  const [[row]] = await connection.execute<(RowDataPacket & {
    workspace_id: string; client_id: string | null; project_id: string | null;
  })[]>("SELECT workspace_id, client_id, project_id FROM user_workspace_preferences WHERE user_id = ?", [user]);
  return row;
}

export async function resolveWorkspaceScope(
  connection: PoolConnection, workspace: string, clientId: string | null, projectId: string | null,
): Promise<WorkspaceScope> {
  if (!clientId) return { clientId: null, projectId: null, packageName: null, modules: [...marketingModules] };
  const [[client]] = await connection.execute<(RowDataPacket & { name: string | null; modules: MarketingModule[] | null })[]>(
    `SELECT s.name, s.modules FROM clients c LEFT JOIN service_packages s ON s.workspace_id = c.workspace_id AND s.id = c.service_package_id
     WHERE c.workspace_id = ? AND c.id = ? AND c.status <> 'Archived'`, [workspace, clientId]);
  if (!client) return resolveWorkspaceScope(connection, workspace, null, null);
  const [[project]] = projectId ? await connection.execute<(RowDataPacket & {
    id: string; name: string | null; modules: MarketingModule[] | null;
  })[]>(
    `SELECT p.id, s.name, s.modules FROM projects p LEFT JOIN service_packages s ON s.workspace_id = p.workspace_id AND s.id = p.service_package_id
     WHERE p.workspace_id = ? AND p.client_id = ? AND p.id = ?`, [workspace, clientId, projectId]) : [[]];
  if (!servicePackagesEnabled) return { clientId, projectId: project?.id ?? null, packageName: null, modules: [...marketingModules] };
  const modules = marketingModules.filter((key) => {
    if (project?.modules) return project.modules.includes(key) && (!client.modules || client.modules.includes(key));
    return client.modules?.includes(key);
  });
  return { clientId, projectId: project?.id ?? null, packageName: project?.name ?? client.name, modules };
}

export async function requireProjectModule(connection: PoolConnection, workspace: string, projectId: string, module: MarketingModule, user?: string) {
  const [[project]] = await connection.execute<(RowDataPacket & { client_id: string; client_package: string | null; project_package: string | null; status: string })[]>(
    `SELECT p.client_id, c.service_package_id AS client_package, p.service_package_id AS project_package, c.status
     FROM projects p JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
     WHERE p.workspace_id = ? AND p.id = ?`, [workspace, projectId]);
  if (!project || project.status === "Archived") throw new InputError("Project unavailable.");
  if (user) {
    const saved = await workspacePreference(connection, user);
    if (saved?.workspace_id === workspace && saved.client_id) {
      const scope = await resolveWorkspaceScope(connection, workspace, saved.client_id, saved.project_id);
      if ((scope.clientId && scope.clientId !== project.client_id) || (scope.projectId && scope.projectId !== projectId)) {
        throw new InputError("Switch workspace context to use this project.");
      }
      if (scope.clientId && !scope.modules.includes(module)) throw new InputError("This service is outside the selected workspace package.");
    }
  }
  if (!servicePackagesEnabled || (!project.client_package && !project.project_package)) return;
  const scope = await resolveWorkspaceScope(connection, workspace, project.client_id, projectId);
  if (!scope.modules.includes(module)) throw new InputError("This service is outside the project's assigned package.");
}
