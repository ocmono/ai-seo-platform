import { Suspense } from "react";
import { Activity, CircleAlert, ClipboardCheck, Gauge, KeyRound, Play, Sparkles } from "lucide-react";
import { SeoAudit } from "@/admin/integrations/integrations";
import { SearchConsoleReport } from "@/marketing/search-console";
import { SeoFilters } from "@/marketing/seo-filters";
import { ModuleUnavailable } from "@/marketing/module-access";
import { Badge, PageHeading, Table } from "@/components/records";
import { TaskList } from "@/tasks/tasks";
import { AuditRefresh } from "@/marketing/audit-refresh";
import { AuditAction, FindingTaskAction } from "@/marketing/audit-action";
import { FullSeoReportButton } from "./full-report-button";
import { InPageLink } from "@/app/(workspace)/seo/in-page-link";
import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CrawlabilityReport } from "./crawlability-report";
import { AuditScorecard, splitAuditReport } from "./audit-scorecard";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import type { RowDataPacket } from "mysql2/promise";
import type { SeoFinding, SeoRecommendation } from "@contracts/engines";
import "./seo-overview.css";

export const metadata = { title: "SEO" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

type AuditRun = RowDataPacket & {
  id: string; project_id: string; project_name: string; url: string; strategy: "mobile" | "desktop";
  status: "Completed" | "Failed" | "Queued" | "Running"; score: number | null; findings: SeoFinding[];
  error: string | null; finished_at: string | null;
  source_audit_id: string | null; recommendations: SeoRecommendation[] | null; has_analysis: number;
  claude_model: string | null; report: string | null;
  verification_task_id: string | null; verification_result: string | null;
};

async function SeoOverview({ searchParams }: { searchParams: PageProps<"/seo">["searchParams"] }) {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace) return null;
  if (!workspace.scope.modules.includes("seo")) return <ModuleUnavailable />;
  const query = await searchParams;
  const auditId = typeof query.audit === "string" ? query.audit : null;
  const projects = workspace.data.projects;
  const project = projects.find(({ id }) => id === query.project);
  const days = query.days === "0" ? 0 : query.days === "7" ? 7 : query.days === "90" ? 90 : 30;
  const runs = await transaction(async (connection) => {
    await resolveOrganization(connection, user.id, workspace.active.id, "read");
    const [rows] = await connection.execute<AuditRun[]>(
      `SELECT r.*, EXISTS(SELECT 1 FROM seo_audit_runs a WHERE a.workspace_id = r.workspace_id
         AND a.source_audit_id = r.id AND a.status <> 'Failed') AS has_analysis
       FROM seo_audit_runs r WHERE r.workspace_id = ?
       AND (? IS NULL OR r.project_id = ?)
       AND (? IS NULL OR EXISTS (SELECT 1 FROM projects p WHERE p.workspace_id = r.workspace_id
         AND p.id = r.project_id AND p.client_id = ?))
       AND (? = 0 OR r.finished_at IS NULL OR r.finished_at >= TIMESTAMPADD(DAY, ?, UTC_TIMESTAMP()))
       AND (? IS NULL OR r.id = ?)
       ORDER BY (r.finished_at IS NULL) DESC, COALESCE(r.finished_at, r.created_at) DESC, r.id DESC LIMIT 25`,
      [workspace.active.id, project?.id ?? workspace.scope.projectId, project?.id ?? workspace.scope.projectId,
        workspace.scope.clientId, workspace.scope.clientId, days, -days, auditId, auditId],
    );
    return rows;
  });
  const timestamp = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const measured = runs.filter((run) => run.claude_model !== "seo-audit");
  const fullReport = runs.find((run) => run.claude_model === "seo-audit");
  const savedReport = runs.find((run) => run.claude_model === "seo-audit" && run.project_id === fullReport?.project_id
    && run.status === "Completed" && run.report?.trim());
  const reportBusy = fullReport?.status === "Queued" || fullReport?.status === "Running";
  const reportText = savedReport?.report?.trim() ?? "";
  const { body: reportBody, notes: reportNotes } = splitAuditReport(reportText);
  const selected = project ?? projects.find((item) => item.id === workspace.scope.projectId);
  const analysis = measured.find((run) => run.source_audit_id);
  const sources = measured.filter((run) => !run.source_audit_id && run.status === "Completed" && !run.has_analysis);
  const canWrite = workspace.active.role !== "Viewer";
  const configured = workspace.data.engines.aiProvider === "Anthropic" && workspace.data.engines.aiModel;
  const completed = measured.filter((run) => !run.source_audit_id && run.status === "Completed");
  const latest = completed[0];
  const trend = latest ? completed.filter((run) => run.strategy === latest.strategy && run.project_id === latest.project_id && run.score !== null).slice(0, 8).reverse() : [];
  const tasks = workspace.data.tasks.filter((task) => task.category === "SEO" && (!project || task.projectId === project.id));
  const cards = [
    { label: "Lighthouse SEO score", value: latest?.score == null ? "—" : `${latest.score}/100`, Icon: Gauge, tone: "green" },
    { label: "Latest audit findings", value: latest?.findings.length ?? "—", Icon: CircleAlert, tone: "red" },
    { label: "Tracked keywords", value: "—", Icon: KeyRound, tone: "blue" },
    { label: "Recent completed audits", value: completed.length, Icon: Activity, tone: "purple" },
    { label: "SEO tasks", value: tasks.length, Icon: ClipboardCheck, tone: "purple" },
  ];
  return <div className="seo-overview">
    <AuditRefresh pending={runs.some((run) => run.finished_at === null)} />
    <PageHeading title="SEO Overview" description="Track site audits, issues, and recommendations to improve organic search."
      action={<SeoFilters projects={projects.map(({ id, name, url }) => ({ id, name, url }))} project={project?.id ?? ""} days={days} />} />
    <div className="seo-metrics">{cards.map(({ label, value, Icon, tone }) => <section className="panel seo-metric" key={label}>
      <span data-tone={tone}><Icon size={19} aria-hidden="true" /></span><div><p>{label}</p><strong>{value}</strong></div>
    </section>)}</div>
    <section className="panel seo-tile seo-report-card" id="full-seo-report" aria-labelledby="full-seo-report-title">
      <div className="seo-tile-heading">
        <div><h2 id="full-seo-report-title">Full SEO report</h2>
          <p>{selected?.url ? `Claude SEO audit for ${selected.url}` : "Select a project with a public website to run the full report."}</p>
        </div>
        {canWrite && selected?.url && <FullSeoReportButton key={selected.id} workspace={workspace.active.id}
          projectId={selected.id} projectName={selected.name} busy={reportBusy} />}
      </div>
      {fullReport && <div className="seo-report-status" role="status">
        <strong>{fullReport.project_name}</strong><Badge value={fullReport.status} />
        {fullReport.finished_at && <small>{timestamp.format(new Date(fullReport.finished_at.replace(" ", "T") + "Z"))} UTC</small>}
      </div>}
      {fullReport?.error && <p className="error" role="alert">{fullReport.error}</p>}
      {reportBusy && <p>Claude SEO is auditing this website. Results will appear here when the run finishes.</p>}
      {savedReport ? <>
        <AuditScorecard report={reportBody} />
        <CrawlabilityReport report={reportBody} history={runs.filter((run) => run.project_id === savedReport.project_id
          && run.claude_model === "seo-audit" && run.status === "Completed" && run.report)} />
        <details className="seo-report-reader" key={savedReport.id}>
        <summary>{savedReport.id === fullReport?.id ? "View full report" : "View last completed report"}</summary>
        <article className="seo-full-report">
          <Markdown skipHtml remarkPlugins={[remarkGfm]}>{reportBody}</Markdown>
        </article>
        {reportNotes && <details className="seo-report-notes">
          <summary>Audit notes</summary>
          <article className="seo-full-report"><Markdown skipHtml remarkPlugins={[remarkGfm]}>{reportNotes}</Markdown></article>
        </details>}
        </details>
      </> : !reportBusy && !fullReport?.error && <p>No full SEO report for this view yet.</p>}
    </section>
    <div className="seo-dashboard-layout">
      <div className="seo-dashboard-main">
        <section className="panel seo-tile">
          <div className="seo-tile-heading"><div><h2>Lighthouse SEO trend</h2><p>{latest ? `${latest.project_name} · ${latest.strategy}` : "Scores from completed PageSpeed audits"}</p></div>
            <InPageLink target="audit-history-title">View history</InPageLink></div>
          {trend.length ? <div className="seo-trend">{trend.map((run) => <div key={run.id}>
            <strong>{run.score}/100</strong><div className="seo-trend-track" aria-hidden="true"><span style={{ height: `${run.score}%` }} /></div>
            <small>{run.finished_at?.slice(0, 10)}</small>
          </div>)}</div> : <div className="empty">Run a PageSpeed audit to see scores here.</div>}
        </section>
        <div className="seo-dashboard-pair">
          <section className="panel seo-tile" id="seo-findings"><div className="seo-tile-heading"><div><h2>Recent audit issues</h2><p>Findings from the latest completed PageSpeed audit</p></div></div>
            {latest?.findings.length ? <Table columns={["Finding", "Score", "Task"]}>{latest.findings.map((finding) => {
              const task = workspace.data.tasks.find(({ id }) => id === finding.taskId);
              return <tr key={finding.id}><td>{finding.title}</td><td>{finding.score}/100</td><td>
                {task ? <><Link href={`/tasks?task=${task.id}#seo-verification-title`}>{task.status === "Done" ? "View fix verification" : "View task"}</Link> <Badge value={task.status} /></>
                  : canWrite ? <FindingTaskAction key={latest.id} workspace={workspace.active.id} audit={latest.id} finding={finding.id} /> : "—"}
              </td></tr>;
            })}</Table>
              : <p>{latest ? "PageSpeed returned no failed checks." : "No audit findings yet."}</p>}
          </section>
          <section className="panel seo-tile"><div className="seo-tile-heading"><div><h2>Organic performance & rankings</h2><p>Clicks, impressions, and keyword positions</p></div></div>
            <SearchConsoleReport key={`${selected?.id ?? ""}:${days}`} project={selected?.id} days={days} />
          </section>
        </div>
    <section className="panel seo-tile" aria-labelledby="claude-analysis-title">
      <div className="seo-tile-heading"><div><h2 id="claude-analysis-title">AI recommendations</h2>
        <p>Review recommendations based on a completed PageSpeed audit’s Lighthouse SEO findings.</p></div></div>
      {canWrite && !configured && <p>Select an Anthropic model in <Link href="/settings/ai-providers">AI Providers</Link> to run an analysis.</p>}
      {canWrite && configured && sources.length > 0 && <AuditAction workspace={workspace.active.id} audit={sources[0].id}
        choices={sources.map((run) => ({ id: run.id, label: `${run.project_name} · ${run.strategy} · ${run.finished_at ? timestamp.format(new Date(run.finished_at.replace(" ", "T") + "Z")) : run.id} UTC` }))} />}
      {!analysis && <p>{sources.length ? "No Claude analysis has been run yet." : "Run a PageSpeed audit to get started."}</p>}
      {analysis && <div className="seo-recommendations">
        <h3>{analysis.project_name} · {analysis.strategy}</h3><p role="status">{analysis.status}</p>
        {analysis.error && <p className="error">{analysis.error}</p>}
        {analysis.recommendations?.length === 0 && <p>Claude returned no recommendations for this audit.</p>}
        {analysis.recommendations?.map((item, index) => <article key={index}>
          <strong>{item.title}</strong><p>{item.description}</p>
          {item.taskId ? <p>SEO task created</p> : canWrite && <AuditAction workspace={workspace.active.id} audit={analysis.id} recommendation={index} />}
        </article>)}
      </div>}
    </section>
    <section className="panel seo-tile" aria-labelledby="audit-history-title">
    <div className="seo-tile-heading"><div><h2 id="audit-history-title">SEO audit history</h2><p>PageSpeed audits and Claude analyses, with active runs first</p></div></div>
    {runs.length === 0 ? <p>No audits saved yet.</p> : <div className="table-scroll"><table>
      <thead><tr><th scope="col">Project and result</th><th scope="col">Device</th><th scope="col">Status</th><th scope="col">Lighthouse SEO</th><th scope="col">Finished (UTC)</th></tr></thead>
      <tbody>{runs.map((run) => <tr key={run.id} id={`audit-${run.id}`}>
        <td><details open={run.id === auditId || undefined}><summary>{run.project_name} · {run.verification_task_id ? "Fix verification" : run.claude_model === "seo-audit" ? "Full SEO report" : run.source_audit_id ? "Claude analysis" : "PageSpeed"}</summary><p>{run.url}</p>
          {run.verification_task_id && <p><Link href={`/tasks?task=${run.verification_task_id}#seo-verification-title`}>View linked task</Link>
            {run.verification_result && <> · {run.verification_result}</>}</p>}
          {run.error ? <p>{run.error}</p> : run.claude_model === "seo-audit" ? <p>The report is shown in Full SEO report on this page.</p> : run.findings.length ? <ul>{run.findings.map((finding) =>
            <li key={finding.id}>{finding.title} · {finding.score}/100 {finding.taskId && <Link href={`/tasks?task=${finding.taskId}#seo-verification-title`}>View linked task</Link>}</li>)}</ul> : run.status === "Completed" && !run.source_audit_id && <p>No failed SEO checks were returned.</p>}
          {run.recommendations?.length === 0 && <p>Claude returned no recommendations for this audit.</p>}
          {run.recommendations?.map((recommendation, index) => <div key={index}>
            <strong>{recommendation.title}</strong><p>{recommendation.description}</p>
            {recommendation.taskId ? <p>SEO task created</p> : workspace.active.role !== "Viewer" &&
              <AuditAction workspace={workspace.active.id} audit={run.id} recommendation={index} />}
          </div>)}
          {workspace.active.role !== "Viewer" && !run.source_audit_id && run.status === "Completed" && !run.has_analysis &&
            <AuditAction workspace={workspace.active.id} audit={run.id} />}
        </details></td>
        <td>{run.claude_model === "seo-audit" ? "Full site" : run.strategy === "mobile" ? "Mobile" : "Desktop"}</td><td>{run.status}</td>
        <td>{run.score === null ? "—" : `${run.score}/100`}</td>
        <td>{run.finished_at ? timestamp.format(new Date(run.finished_at.replace(" ", "T") + "Z")) : "—"}</td>
      </tr>)}</tbody>
    </table></div>}
    </section>
    <section className="panel seo-tile" id="seo-tasks"><div className="seo-tile-heading"><h2>SEO tasks</h2></div><TaskList tasks={tasks} /></section>
      </div>
      <aside className="panel seo-tile seo-dashboard-side">
        <section><h2>Needs attention</h2><p>{latest ? `${latest.findings.length} findings in the latest audit` : "No completed audit in this view."}</p>
          {latest?.findings.length ? <ul>{latest.findings.slice(0, 3).map((finding) => <li key={finding.id}>{finding.title}</li>)}</ul> : null}
          <InPageLink target="seo-findings">View findings</InPageLink>
        </section>
        <section className="seo-action-groups"><h2>SEO Actions</h2>
          <h3>Audit &amp; diagnose</h3>
          {canWrite && <details className="seo-audit-disclosure">
            <summary className="button secondary"><Play size={15} aria-hidden="true" />Quick check</summary>
            <SeoAudit key={selected?.id ?? ""} projectId={selected?.id} />
          </details>}
          <div className="seo-quick-actions">
            <InPageLink className="button secondary" target="full-seo-report">Full SEO audit</InPageLink>
            <InPageLink className="button secondary" target="claude-analysis-title"><Sparkles size={15} aria-hidden="true" />AI recommendations</InPageLink>
          </div>
          <h3>Search data &amp; reports</h3>
          <div className="seo-quick-actions">
            <Link className="button secondary" href={selected ? `/reports?project=${selected.id}` : "/reports"}>Open reports</Link>
            <Link className="button secondary" href="/settings/integrations">Integrations</Link>
          </div>
          <details className="seo-action-roadmap">
            <summary>Planned actions</summary>
            <dl>
              <div><dt>Audit &amp; diagnose</dt><dd>Single-page audit, technical SEO, change comparison</dd></div>
              <div><dt>Site structure &amp; assets</dt><dd>Sitemap, structured data, images, language targeting</dd></div>
              <div><dt>Content &amp; search strategy</dt><dd>Content review, briefs, keyword groups, competitor pages</dd></div>
              <div><dt>AI search &amp; agent readiness</dt><dd>AI visibility, agent readiness</dd></div>
              <div><dt>Local &amp; ecommerce</dt><dd>Local SEO, Maps visibility, store audit</dd></div>
              <div><dt>Search data &amp; reports</dt><dd>Indexing status, backlinks, analytics, report exports</dd></div>
              <div><dt>Engine settings</dt><dd>Runtime readiness, extension setup</dd></div>
            </dl>
          </details>
        </section>
        <section><h2>Recent activity</h2>{runs.length ? <ul>{runs.slice(0, 5).map((run) => <li key={run.id}>
          <strong>{run.claude_model === "seo-audit" ? "Full SEO report" : run.source_audit_id ? "Claude analysis" : "PageSpeed audit"}</strong>
          <p>{run.project_name} · <Badge value={run.status} /></p>
        </li>)}</ul> : <p>No audit activity yet.</p>}</section>
      </aside>
    </div>
  </div>;
}

export default function Page({ searchParams }: PageProps<"/seo">) {
  return <Suspense fallback={<p role="status">Loading SEO overview…</p>}><SeoOverview searchParams={searchParams} /></Suspense>;
}
