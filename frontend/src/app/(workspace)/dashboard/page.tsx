import { Dashboard } from "@/dashboard/dashboard";
import { Suspense } from "react";
import { ProjectDashboard, type ProjectAudit } from "@/dashboard/project-dashboard";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import type { RowDataPacket } from "mysql2/promise";
import { auditWorkerStatus } from "@api/modules/integrations/audit-queue";
import { readAuditSchedule } from "@api/modules/integrations/audit-schedules";

export const metadata = { title: "Dashboard" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

async function Overview() {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  const project = workspace?.data.projects.find(({ id }) => id === workspace.scope.projectId);
  if (!workspace || !project) return <Dashboard />;
  const { audits, auditSchedule } = await transaction(async (connection) => {
    await resolveOrganization(connection, user.id, workspace.active.id, "read");
    if (!workspace.scope.modules.includes("seo")) return { audits: [], auditSchedule: null };
    const [rows] = await connection.execute<(RowDataPacket & ProjectAudit)[]>(
      `SELECT id, strategy, score, status, source_audit_id AS sourceAuditId, claude_model AS model, recommendations, findings, error,
        scheduled_for IS NOT NULL AS automated,
        DATE_FORMAT(finished_at, '%Y-%m-%dT%H:%i:%sZ') AS finishedAt,
        DATE_FORMAT(COALESCE(finished_at, created_at), '%Y-%m-%d') AS day
       FROM seo_audit_runs WHERE workspace_id = ? AND project_id = ?
       ORDER BY COALESCE(finished_at, created_at) DESC, id DESC LIMIT 25`, [workspace.active.id, project.id]);
    return { audits: rows.map((row) => ({ ...row })), auditSchedule: await readAuditSchedule(connection, workspace.active.id, project.id) };
  });
  const workerOffline = audits.some(({ status }) => status === "Queued") && await auditWorkerStatus() === "Offline";
  return <ProjectDashboard project={project} audits={audits} workerOffline={workerOffline} auditSchedule={auditSchedule} />;
}

export default function Page() {
  return <Suspense fallback={<p role="status">Loading overview…</p>}><Overview /></Suspense>;
}
