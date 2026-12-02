import type { NextRequest } from "next/server";
import { transaction } from "@api/core/database/pool";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { resolveOrganization } from "@api/tenancy/permissions";
import { readPolicy } from "@api/tenancy/policies";
import { InputError } from "@api/shared/validators/input";
import { resolveWorkspaceScope, workspacePreference } from "@api/tenancy/workspace-scope";
import { marketingModules } from "@contracts/workspace-scope";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest, { params }: { params: Promise<{ organizationId: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401, headers });
  if (!user.emailVerified && !skipLocalEmailVerification()) return Response.json({ error: "Email verification required." }, { status: 403, headers });
  const { organizationId } = await params;
  try {
    const result = await transaction(async (connection) => {
      const context = await resolveOrganization(connection, user.id, organizationId, "read");
      const saved = await workspacePreference(connection, user.id);
      const selection = saved?.workspace_id === organizationId ? saved : undefined;
      const query = request.nextUrl.searchParams;
      const explicit = query.has("client") || query.has("project");
      const client = explicit ? query.get("client") || null : selection?.client_id ?? null;
      const project = explicit ? query.get("project") || null : selection?.project_id ?? null;
      const scope = await resolveWorkspaceScope(connection, organizationId, client, project);
      if (explicit && (scope.clientId !== client || scope.projectId !== project)) throw new InputError("Workspace context unavailable.");
      const policy = await readPolicy(connection, organizationId);
      const enabled = scope.modules.filter((module) => policy.seoEnabled || module !== "seo");
      return {
        organization_id: organizationId, client_id: scope.clientId, project_id: scope.projectId, role: context.role,
        scope: scope.projectId ? "project" : scope.clientId ? "client" : "organization", service_package: scope.packageName,
        enabled_modules: ["dashboard", "tasks", "calendar", "assets", "documents", "reports", ...enabled],
        disabled_modules: marketingModules.filter((module) => !enabled.includes(module)),
        service_limits: { monthly_engine_requests: policy.monthlyEngineLimit },
      };
    });
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof InputError) return Response.json({ error: "Workspace context unavailable." }, { status: 404, headers });
    throw error;
  }
}
