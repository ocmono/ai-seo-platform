import { Tasks } from "@/tasks/tasks";
import { Suspense } from "react";
import Link from "next/link";
import type { RowDataPacket } from "mysql2/promise";
import { Badge } from "@/components/records";
import { AuditRefresh } from "@/marketing/audit-refresh";
import { VerifySeoFix } from "@/tasks/verify-seo-fix";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { findTaskAudit } from "@api/modules/integrations/seo-verification";
import { resolveOrganization } from "@api/tenancy/permissions";
import { loadWorkspace } from "@api/tenancy/repository";

export const metadata = { title: "Tasks" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

async function SeoVerification({ searchParams }: { searchParams: PageProps<"/tasks">["searchParams"] }) {
  const { task: taskId } = await searchParams;
  if (typeof taskId !== "string") return null;
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace?.scope.modules.includes("seo")) return null;
  const task = workspace.data.tasks.find(({ id }) => id === taskId);
  if (!task || task.category !== "SEO") return null;
  const data = await transaction(async (db) => {
    await resolveOrganization(db, user.id, workspace.active.id, "read");
    const source = await findTaskAudit(db, workspace.active.id, task.projectId, task.id);
    if (!source) return null;
    const [runs] = await db.execute<(RowDataPacket & { id: string; status: string; verification_result: string | null; error: string | null })[]>(
      `SELECT id, status, verification_result, error FROM seo_audit_runs
       WHERE workspace_id = ? AND project_id = ? AND verification_task_id = ? AND verification_source_id = ?
       ORDER BY created_at DESC, id DESC LIMIT 5`, [workspace.active.id, task.projectId, task.id, source.audit.id]);
    return { ...source, runs };
  });
  if (!data) return null;
  const { audit, finding, runs } = data;
  const running = runs.some(({ status }) => status === "Queued" || status === "Running");
  const auditHref = (id: string) => `/seo?project=${task.projectId}&days=0&audit=${id}#audit-${id}`;
  return <section className="panel" aria-labelledby="seo-verification-title" style={{ marginTop: 16 }}>
    <AuditRefresh pending={running} />
    <div className="panel-header">
      <div><h2 id="seo-verification-title">SEO fix verification</h2><p>{finding.title} · {audit.strategy === "mobile" ? "Mobile" : "Desktop"}</p></div>
      {workspace.active.role !== "Viewer" && <VerifySeoFix workspace={workspace.active.id} task={task.id} busy={running} done={task.status === "Done"} />}
    </div>
    <ul className="deadline-list">
      <li><div><strong>Original finding</strong><small>{audit.url}</small></div>
        <Link className="status" href={auditHref(audit.id)}>View original audit →</Link></li>
      {task.status !== "Done" && <li>Mark the task done to run verification.</li>}
      {runs.map((run, index) => <li key={run.id}>
        <div><strong>{index ? "Earlier verification" : "Latest verification"}</strong>
          {run.error && <small>{run.error}</small>}
          {run.status === "Completed" && run.verification_result === "Couldn’t verify" && <small>Lighthouse did not score the original check.</small>}</div>
        <Badge value={run.verification_result ?? (run.status === "Failed" || run.status === "Completed" ? "Couldn’t verify" : run.status)} />
        <Link href={auditHref(run.id)}>View follow-up audit →</Link>
      </li>)}
    </ul>
  </section>;
}

export default function Page({ searchParams }: PageProps<"/tasks">) {
  return <><Tasks /><Suspense><SeoVerification searchParams={searchParams} /></Suspense></>;
}
