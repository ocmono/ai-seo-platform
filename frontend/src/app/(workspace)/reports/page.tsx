import { Reports } from "@/reports/reports";
import { Suspense } from "react";
import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { RowDataPacket } from "mysql2/promise";
import type { SeoFinding } from "@contracts/engines";
import { Badge, Table } from "@/components/records";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { loadWorkspace } from "@api/tenancy/repository";
import { AuditScorecard, splitAuditReport } from "../seo/audit-scorecard";
import "../seo/seo-overview.css";
import "./reports.css";
import { MonthlySeoReport } from "./monthly-seo-report";

export const metadata = { title: "Reports" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

type ReportRow = RowDataPacket & {
  id: string; project_name: string; strategy: string; finishedAt: string | null;
  score: number | null; findings: SeoFinding[]; report: string | null;
};

type RemediationRow = RowDataPacket & {
  taskId: string; taskStatus: string; projectId: string; projectName: string;
  finding: string; sourceId: string; strategy: string;
  followUpId: string | null; followUpStatus: string | null; result: string | null;
};

function RemediationSummary({ rows }: { rows: RemediationRow[] }) {
  const status = (row: RemediationRow) => {
    if (!row.followUpId) return "Not run";
    if (row.followUpStatus === "Queued" || row.followUpStatus === "Running") return row.followUpStatus;
    return row.result ?? "Couldn’t verify";
  };
  const auditHref = (project: string, audit: string) => `/seo?project=${project}&days=0&audit=${audit}#audit-${audit}`;
  const metrics = [
    ["Findings with tasks", rows.length],
    ["Tasks marked done", rows.filter((row) => row.taskStatus === "Done").length],
    ["Verified fixes", rows.filter((row) => status(row) === "Verified").length],
    ["Still present", rows.filter((row) => status(row) === "Still present").length],
  ] as const;

  return <section className="panel seo-tile seo-report-card seo-report-library" aria-labelledby="seo-remediation-title">
    <div className="seo-tile-heading">
      <div><h2 id="seo-remediation-title">SEO remediation summary</h2>
        <p>Task status and the latest follow-up result for each linked Lighthouse finding.</p></div>
    </div>
    <dl className="seo-remediation-metrics">{metrics.map(([label, count]) => <div key={label}>
      <dt>{label}</dt><dd>{count}</dd>
    </div>)}</dl>
    {rows.length ? <Table columns={["Finding", "Task status", "Verification", "Audits"]}>{rows.map((row) => <tr key={row.taskId}>
      <td><Link href={`/tasks?task=${row.taskId}#seo-verification-title`}>{row.finding}</Link>
        <small className="row-sub">{row.projectName} · {row.strategy === "mobile" ? "Mobile" : "Desktop"}</small></td>
      <td><Badge value={row.taskStatus} /></td>
      <td><Badge value={status(row)} /></td>
      <td><div className="seo-remediation-links">
        <Link href={auditHref(row.projectId, row.sourceId)}>Original</Link>
        {row.followUpId && <Link href={auditHref(row.projectId, row.followUpId)}>Follow-up</Link>}
      </div></td>
    </tr>)}</Table> : <p>No Lighthouse findings with linked tasks in this view.</p>}
  </section>;
}

async function SavedSeoReports({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace?.scope.modules.includes("seo")) return null;
  const query = await searchParams;
  const project = workspace.data.projects.find(({ id }) => id === (query.project ?? workspace.scope.projectId));
  const projectIds = project ? [project.id] : query.project ? [] : workspace.data.projects.map(({ id }) => id);
  const { reports, audits, remediation } = await transaction(async (connection) => {
    await resolveOrganization(connection, user.id, workspace.active.id, "read");
    if (!projectIds.length) return { reports: [], audits: [], remediation: [] };
    const placeholders = projectIds.map(() => "?").join(", ");
    const filter = `workspace_id = ? AND project_id IN (${placeholders}) AND status = 'Completed' AND source_audit_id IS NULL`;
    const params = [workspace.active.id, ...projectIds];
    const [reports] = await connection.execute<ReportRow[]>(
      `SELECT id, project_name, report, finished_at AS finishedAt FROM seo_audit_runs
       WHERE ${filter} AND claude_model = 'seo-audit' AND NULLIF(TRIM(report), '') IS NOT NULL
       ORDER BY finished_at DESC, id DESC LIMIT 10`, params);
    const [audits] = await connection.execute<ReportRow[]>(
      `SELECT id, project_name, strategy, score, findings, finished_at AS finishedAt FROM seo_audit_runs
       WHERE ${filter} AND claude_model IS NULL AND score IS NOT NULL
       ORDER BY finished_at DESC, id DESC LIMIT 15`, params);
    const [remediation] = await connection.execute<RemediationRow[]>(
      `WITH linked AS (
         SELECT t.id AS taskId, t.status AS taskStatus, r.workspace_id, r.project_id AS projectId,
           r.project_name AS projectName, r.id AS sourceId, r.strategy, f.title AS finding,
           ROW_NUMBER() OVER (PARTITION BY t.id ORDER BY r.finished_at DESC, r.id DESC) AS sourceRank
         FROM seo_audit_runs r
         JOIN JSON_TABLE(r.findings, '$[*]' COLUMNS (
           taskId CHAR(36) PATH '$.taskId', title VARCHAR(250) PATH '$.title'
         )) f ON f.taskId IS NOT NULL
         JOIN tasks t ON t.workspace_id = r.workspace_id AND t.project_id = r.project_id
           AND t.id = f.taskId COLLATE utf8mb4_0900_as_ci
         WHERE r.workspace_id = ? AND r.project_id IN (${placeholders}) AND r.status = 'Completed'
           AND r.source_audit_id IS NULL AND r.claude_model IS NULL AND t.category = 'SEO'
       )
       SELECT l.taskId, l.taskStatus, l.projectId, l.projectName, l.sourceId, l.strategy, l.finding,
         v.id AS followUpId, v.status AS followUpStatus, v.verification_result AS result
       FROM linked l
       LEFT JOIN seo_audit_runs v ON v.id = (
         SELECT a.id FROM seo_audit_runs a
         WHERE a.workspace_id = l.workspace_id AND a.project_id = l.projectId AND a.verification_task_id = l.taskId
           AND a.verification_source_id = l.sourceId
         ORDER BY a.created_at DESC, a.id DESC LIMIT 1
       )
       WHERE l.sourceRank = 1
       ORDER BY l.projectName, l.finding, l.taskId`, params);
    return { reports, audits, remediation };
  });
  const formatDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const dateLabel = (date: string | null) => date ? `${formatDate.format(new Date(date.replace(" ", "T") + "Z"))} UTC` : "Date unavailable";
  const seoHref = project ? `/seo?project=${project.id}` : "/seo";

  return <><RemediationSummary rows={remediation} />
    <section className="panel seo-tile seo-report-card seo-report-library" id="seo-reports">
    <div className="seo-tile-heading">
      <div><h2>SEO reports</h2><p>{project ? `Saved audit results for ${project.name}` : "Saved audit results in this workspace view"}</p></div>
      <Link className="button secondary" href={seoHref}>Open SEO Overview</Link>
    </div>
    {!reports.length && !audits.length && <p>No completed SEO reports in this view. Run an audit from SEO Overview to see results here.</p>}
    {reports.map((run) => {
      const { body, notes } = splitAuditReport(run.report ?? "");
      return <details className="seo-report-reader" key={run.id}>
        <summary>{run.project_name} · Full SEO report · {dateLabel(run.finishedAt)}</summary>
        <div className="seo-report-crawlability">
          <AuditScorecard report={body} />
          <details className="seo-report-notes"><summary>View full report</summary>
            <article className="seo-full-report"><Markdown skipHtml remarkPlugins={[remarkGfm]}>{body}</Markdown></article>
          </details>
          {notes && <details className="seo-report-notes"><summary>Audit notes</summary>
            <article className="seo-full-report"><Markdown skipHtml remarkPlugins={[remarkGfm]}>{notes}</Markdown></article>
          </details>}
        </div>
      </details>;
    })}
    {audits.length > 0 && <h3>Lighthouse SEO audits</h3>}
    {audits.map((run) => <details className="seo-report-reader" key={run.id}>
      <summary>{run.project_name} · {run.strategy === "mobile" ? "Mobile" : "Desktop"} · {dateLabel(run.finishedAt)} · <Badge value={`${run.score}/100`} /></summary>
      <div className="seo-full-report">{run.findings?.length
        ? <ul>{run.findings.map(({ id, title }) => <li key={id}>{title}</li>)}</ul>
        : <p>No failed SEO checks were recorded.</p>}</div>
    </details>)}
  </section></>;
}

export default function Page({ searchParams }: PageProps<"/reports">) {
  return <Reports>
    <Suspense fallback={<p role="status">Loading monthly report…</p>}><MonthlySeoReport searchParams={searchParams} /></Suspense>
    <Suspense fallback={<p role="status">Loading SEO reports…</p>}><SavedSeoReports searchParams={searchParams} /></Suspense>
  </Reports>;
}
