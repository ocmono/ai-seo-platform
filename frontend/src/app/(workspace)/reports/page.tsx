import { Reports } from "@/reports/reports";
import { Suspense } from "react";
import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { RowDataPacket } from "mysql2/promise";
import type { SeoFinding } from "@contracts/engines";
import { Badge } from "@/components/records";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { loadWorkspace } from "@api/tenancy/repository";
import { AuditScorecard, splitAuditReport } from "../seo/audit-scorecard";
import "../seo/seo-overview.css";
import "./reports.css";

export const metadata = { title: "Reports" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

type ReportRow = RowDataPacket & {
  id: string; project_name: string; strategy: string; finishedAt: string | null;
  score: number | null; findings: SeoFinding[]; report: string | null;
};

async function SavedSeoReports({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace?.scope.modules.includes("seo")) return null;
  const query = await searchParams;
  const project = workspace.data.projects.find(({ id }) => id === (query.project ?? workspace.scope.projectId));
  const projectIds = project ? [project.id] : query.project ? [] : workspace.data.projects.map(({ id }) => id);
  const [reports, audits] = await transaction(async (connection) => {
    await resolveOrganization(connection, user.id, workspace.active.id, "read");
    if (!projectIds.length) return [[], []] as [ReportRow[], ReportRow[]];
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
    return [reports, audits];
  });
  const formatDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const dateLabel = (date: string | null) => date ? `${formatDate.format(new Date(date.replace(" ", "T") + "Z"))} UTC` : "Date unavailable";
  const seoHref = project ? `/seo?project=${project.id}` : "/seo";

  return <section className="panel seo-tile seo-report-card seo-report-library" id="seo-reports">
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
  </section>;
}

export default function Page({ searchParams }: PageProps<"/reports">) {
  return <Reports><Suspense fallback={<p role="status">Loading SEO reports…</p>}><SavedSeoReports searchParams={searchParams} /></Suspense></Reports>;
}
