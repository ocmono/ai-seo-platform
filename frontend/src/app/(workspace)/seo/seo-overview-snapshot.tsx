import Link from "next/link";
import type { ReactNode } from "react";
import { FindingTaskAction } from "@/marketing/audit-action";
import { SearchConsoleReport } from "@/marketing/search-console";
import { Badge } from "@/components/records";
import { displayDate, type Task } from "@contracts/workspace";
import type { SeoFinding } from "@contracts/engines";
import { PagedList, PagedTable } from "./paged-table";
import { SeoTabs } from "./seo-tabs";

type Run = {
  id: string; project_id: string; project_name: string; strategy: string; status: string;
  score: number | null; findings: SeoFinding[]; finished_at: string | null;
  claude_model: string | null; source_audit_id: string | null;
  verification_task_id: string | null; verification_result: string | null;
  recommendations?: { title: string; taskId?: string }[] | null;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (parts[0][0] + (parts.length > 1 ? parts.at(-1)![0] : "")).toUpperCase();
}

function shortDate(value: string) {
  return value ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`)) : "—";
}

function findingCopy(title: string) {
  const clean = title.replaceAll("**", "").replace(/^The /, "").split(/\s*\(Google's|\. I checked/)[0].trim();
  const sentence = clean.split(/(?<=\.)\s+/)[0] ?? clean;
  return { title: sentence.replace(/\.$/, ""), detail: clean.slice(sentence.length).trim() };
}

function runKind(run: Run) {
  if (run.verification_task_id) return { label: "Fix verification", kind: "verify" };
  if (run.claude_model === "seo-audit") return { label: "Full SEO report", kind: "report" };
  if (run.source_audit_id) return { label: "Claude analysis", kind: "claude" };
  return { label: "PageSpeed", kind: "pagespeed" };
}

function taskSource(taskId: string, runs: Run[]) {
  if (runs.some((run) => run.findings?.some((finding) => finding.taskId === taskId))) return "Lighthouse";
  if (runs.some((run) => run.recommendations?.some((item) => item.taskId === taskId))) return "AI recommendation";
  return "—";
}

function reportSummary(report: string) {
  const scoreMatch = /\b(?:SEO )?Health Score\s*[:—–-]?\s*\**(\d{1,3})\s*\/\s*100\b/i.exec(report);
  const score = scoreMatch && Number(scoreMatch[1]) <= 100 ? Number(scoreMatch[1]) : null;
  const lines = report.split(/\r?\n/);
  const row = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((part) => part.trim().replaceAll("**", ""));
  const areaIndex = lines.findIndex((line) => /^area$/i.test(row(line)[0]) && /^score/i.test(row(line)[1] ?? ""));
  const areas: { name: string; score: number }[] = [];
  for (const line of lines.slice(areaIndex + 1)) {
    if (areaIndex < 0) break;
    if (/^\s*\|?[\s:|\-]+$/.test(line)) continue;
    const [name, raw] = row(line);
    const match = /^(\d{1,3})(?:\s*\/\s*100)?/.exec(raw ?? "");
    if (!name || !match || Number(match[1]) > 100) break;
    areas.push({ name, score: Number(match[1]) });
  }
  const priorities = ["Critical", "High", "Medium", "Low"] as const;
  const reportFindings: { title: string; priority: string }[] = [];
  for (const priority of priorities) {
    const start = lines.findIndex((line) => new RegExp(`^\\s*#{0,6}\\s*(?:\\*\\*)?${priority}(?:\\s+(?:issues|findings|priority))?(?:\\*\\*)?\\s*:?[\\s]*$`, "i").test(line));
    if (start < 0) continue;
    for (const line of lines.slice(start + 1)) {
      if (/^\s*(?:#{1,6}\s*)?(?:\*\*)?(?:Critical|High|Medium|Low|Action plan|Notes)(?:\s+(?:issues|findings|priority))?(?:\*\*)?\s*:?[\s]*$/i.test(line)) break;
      const match = /^\s*\d+[.)]\s+(.+)$/.exec(line);
      if (match) reportFindings.push({ title: match[1].replaceAll("**", "").trim(), priority });
    }
  }
  const actionIndex = lines.findIndex((line) => /^#?\s*\|?\s*(?:rank|priority|#)\s*\|\s*action\s*\|/i.test(line));
  const actions: { title: string; unblocks: string; done: string; failing: string }[] = [];
  if (actionIndex >= 0) {
    const headings = row(lines[actionIndex]).map((part) => part.toLowerCase());
    for (const line of lines.slice(actionIndex + 1)) {
      if (/^\s*\|?[\s:|\-]+$/.test(line)) continue;
      const cells = row(line);
      if (!/^\d+$/.test(cells[0])) break;
      const value = (key: string) => cells[headings.findIndex((item) => item.includes(key))] ?? "";
      actions.push({ title: value("action"), unblocks: value("unblocks"), done: value("leading indicator") || value("done when"), failing: value("know it failed") || value("still failing") });
    }
  }
  return { score, areas, actions, reportFindings };
}

export function SeoOverviewSnapshot({ report, latest, runs, tasks, projectId, projectUrl, days, canWrite, workspace, openTaskCount, reportPanel, followUp, recommendations, history }: {
  report: string; latest?: Run; runs: Run[]; tasks: Task[]; projectId?: string; projectUrl?: string;
  days: number; canWrite: boolean; workspace: string; openTaskCount: number;
  reportPanel: ReactNode; followUp: ReactNode; recommendations: ReactNode; history: ReactNode;
}) {
  const { score, areas, actions, reportFindings } = reportSummary(report);
  const openTasks = tasks.filter((task) => task.status !== "Done");
  const findings = latest?.findings ?? [];
  const scoreRuns = runs.filter((run) => run.score !== null && run.status === "Completed" && !run.source_audit_id && !run.claude_model && run.strategy === latest?.strategy).slice(0, 8).reverse();
  const format = (value: string | null) => value ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(value.replace(" ", "T") + "Z")) : "—";
  const origin = projectUrl?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? "Selected project";
  const today = new Date().toISOString().slice(0, 10);
  const titleCounts = new Map<string, number>();
  for (const task of tasks) titleCounts.set(task.title, (titleCounts.get(task.title) ?? 0) + 1);
  const previewFindings = (reportFindings.length ? reportFindings : findings.map((finding) => ({ title: finding.title, priority: "High", id: finding.id, taskId: finding.taskId }))).slice(0, 2);
  const findingTotal = reportFindings.length || findings.length;
  const priorityCount = (priority: string) => reportFindings.filter((item) => item.priority === priority).length;
  const failedRuns = runs.filter((run) => run.status === "Failed").length;
  const windowLabel = days === 0 ? "in this view" : `in the last ${days} days`;
  const taskFor = (title: string) => tasks.find((task) => title.toLowerCase().includes(task.title.toLowerCase()) && task.title.length > 12);
  const overviewFindings = previewFindings.map((finding, index) => {
    const copy = findingCopy(finding.title);
    const linked = "taskId" in finding ? tasks.find((task) => task.id === finding.taskId) : taskFor(copy.title);
    const lighthouse = findings.find((item) => item.title === finding.title);
    return <div key={`${finding.priority}:${index}`} className="seo-snapshot-finding">
      <span className="seo-number" data-priority={finding.priority}>{index + 1}</span>
      <div><strong>{copy.title}</strong>{copy.detail && <p>{copy.detail}</p>}</div>
      <div className="seo-finding-actions">
        {linked ? <Link href={`/tasks?task=${linked.id}`}>View task</Link> : canWrite && latest && lighthouse && !lighthouse.taskId ? <FindingTaskAction workspace={workspace} audit={latest.id} finding={lighthouse.id} /> : null}
        <a href="#full-seo-report">Details</a>
      </div>
    </div>;
  });
  const overviewActions = actions.slice(0, 3).map((action, index) => {
    const linked = taskFor(action.title);
    return <li key={index}><span className="seo-number">{index + 1}</span><div><strong>{action.title}</strong><dl><div><dt>Unblocks</dt><dd>{action.unblocks || "—"}</dd></div><div><dt>Done when</dt><dd>{action.done || "—"}</dd></div><div><dt>Still failing if</dt><dd>{action.failing || "—"}</dd></div></dl></div><div className="seo-action-status">{linked ? <Link href={`/tasks?task=${linked.id}`}>View task</Link> : <span>No task</span>}</div></li>;
  });
  const overviewTasks = tasks.slice(0, 5).map((task) => {
    const overdue = Boolean(task.due) && task.status !== "Done" && task.due < today;
    const mark = initials(task.assignee);
    return <tr key={task.id} data-done={task.status === "Done"}><td><Link href={`/tasks?task=${task.id}`}>{task.title}</Link>{(titleCounts.get(task.title) ?? 0) > 1 && <span className="seo-duplicate">Possible duplicate</span>}</td><td>{taskSource(task.id, runs)}</td><td>{mark ? <span className="seo-person"><span className="seo-avatar" data-done={task.status === "Done"}>{mark}</span>{task.assignee}</span> : "Unassigned"}</td><td>{task.due ? <span className={overdue ? "seo-overdue" : undefined}>{shortDate(task.due)}{overdue ? " · overdue" : ""}</span> : "—"}</td><td><Badge value={task.priority} /></td><td><Badge value={task.status} /></td></tr>;
  });
  const overviewRuns = runs.slice(0, 5).map((run) => {
    const kind = runKind(run);
    const status = run.verification_result === "Verified" ? "Passed" : run.verification_result === "Still present" ? "Failed" : run.status;
    return <tr key={run.id}><td><span className="seo-run-kind" data-kind={kind.kind}>{kind.label}</span></td><td>{run.claude_model === "seo-audit" ? "Full site" : run.strategy === "mobile" ? "Mobile" : "Desktop"}</td><td><Badge value={status} /></td><td>{run.score === null ? "—" : <strong>{run.score}/100</strong>}</td><td>{format(run.finished_at)}</td><td><a href={`#audit-${run.id}`}>View</a></td></tr>;
  });
  return <SeoTabs labels={[
    { id: "overview", label: "Overview" },
    { id: "findings", label: "Findings" },
    { id: "action-plan", label: "Action plan" },
    { id: "tasks", label: <>Tasks{openTaskCount ? ` ${openTaskCount}` : ""}</> },
    { id: "audits", label: "Audit history" },
    { id: "keywords", label: "Keywords" },
  ]}>
    <div className="seo-snapshot" id="seo-summary">
    <div className="seo-snapshot-grid">
      <div className="seo-snapshot-main">
        <section className="panel seo-health-card" aria-label="SEO health summary">
          <div className="seo-health-score"><div className="seo-health-ring" style={{ background: `conic-gradient(#dd7c00 ${(score ?? 0) * 1}%, #edf0f4 0)` }}><div><strong>{score ?? "—"}</strong><small>out of 100</small></div></div><b>SEO health score</b><small>{score === null ? "Run a full SEO audit for this score" : "From the latest completed full audit"}</small><a href="#full-seo-report">View full report →</a></div>
          <div className="seo-health-areas"><div className="seo-card-heading"><h2>Score by audit area</h2>{score !== null && <span className="seo-soft-warning">{score < 80 ? "Needs work" : "Good"}</span>}</div>
            {areas.length ? <div className="seo-area-list">{areas.map((area) => <div className="seo-area-row" key={area.name}><span>{area.name}</span><div className="seo-area-track"><i style={{ width: `${area.score}%`, background: area.score < 50 ? "#e12e36" : area.score < 80 ? "#dc7a00" : "#16a34a" }} /></div><strong>{area.score}<small>/100</small></strong></div>)}</div> : <p className="seo-muted">Category scores will appear after a full SEO audit.</p>}
            <div className="seo-score-legend"><span>🔴 Below 50 · poor</span><span>🟠 50–79 · needs work</span><span>🟢 80+ · good</span></div>
          </div>
        </section>
        <div className="seo-overview-stats">
          <section className="panel"><span>Full audit findings</span><strong>{reportFindings.length || "—"}</strong><small>{reportFindings.length ? `${reportFindings.filter((item) => item.priority === "Critical").length} critical · ${reportFindings.filter((item) => item.priority === "High").length} high` : "Run a full audit"}</small></section>
          <section className="panel"><span>Open SEO tasks</span><strong>{openTasks.length}</strong><small>{tasks.length - openTasks.length} done</small></section>
          <section className="panel"><span>Tracked keywords</span><strong>—</strong><small>Connect keyword tracking</small></section>
          <section className="panel"><span>Organic clicks</span><strong>—</strong><a href="#keywords">Connect Search Console</a></section>
        </div>
      </div>
      <aside className="seo-snapshot-side">
        <section className="panel seo-snapshot-card"><header><div><h2>Lighthouse SEO</h2><p>Automated technical check · {latest?.strategy ?? "desktop"}</p></div><a href="#audits">History</a></header><div className="seo-side-body"><div className="seo-lighthouse-score"><strong>{latest?.score ?? "—"}<small>/100</small></strong><Badge value={latest ? "Completed" : "To do"} /></div><div className="seo-mini-trend">{scoreRuns.map((run) => <span key={run.id} title={`${format(run.finished_at)} · ${run.score}/100`} style={{ height: `${Math.max(run.score ?? 0, 8)}%` }} />)}</div><small>{scoreRuns.length ? `${scoreRuns.length} scored runs in this view` : "No score history yet"}</small>{findings.slice(0, 2).map((finding) => <p key={finding.id} className="seo-side-finding">{finding.title}</p>)}<p className="seo-side-note">Lighthouse measures technical SEO. The full audit also covers content and site quality.</p></div></section>
        <section className="panel seo-snapshot-card"><header><h2>Recent activity</h2><a href="#audits">View all</a></header><div className="seo-activity-list">{runs.slice(0, 5).map((run) => <Link key={run.id} href={`#audit-${run.id}`}><span>{runKind(run).label} · {run.status}</span><small>{format(run.finished_at)}</small></Link>)}{!runs.length && <p>No activity yet.</p>}</div></section>
      </aside>
    </div>
    <div className="seo-overview-extra">
      <section className="panel seo-snapshot-card">
        <header><div><h2>Top findings</h2><p>{reportFindings.length ? "From the full SEO audit. Fix critical items first." : "From the latest Lighthouse audit."}</p></div>{findingTotal > 0 && <a href="#findings">All {findingTotal} findings →</a>}</header>
        {findingTotal ? <div>
          {reportFindings.length > 0 && <div className="seo-priority-counts">{["Critical", "High", "Medium", "Low"].map((priority) => <span key={priority} data-priority={priority}>{priority} {priorityCount(priority)}</span>)}</div>}
          <div className="seo-snapshot-findings">{overviewFindings}</div>
          <div className="seo-section-foot"><span>{["Critical", "High", "Medium", "Low"].filter((priority) => priorityCount(priority)).map((priority) => `${priorityCount(priority)} ${priority.toLowerCase()}`).join(" · ") || `${findingTotal} findings`}</span><a href="#findings">Show all findings →</a></div>
        </div> : <p className="seo-empty-message">{latest ? "No failing Lighthouse checks in the latest audit." : "Run a Lighthouse audit to see findings."}</p>}
      </section>
      <section className="panel seo-snapshot-card">
        <header><div><h2>Prioritized action plan</h2><p>{actions.length ? "Do these in order — each one unblocks the next." : "Recommendations from the latest full SEO report."}</p></div><a href="#action-plan">{actions.length ? "View action plan →" : "Full report →"}</a></header>
        {actions.length ? <ol className="seo-action-items seo-action-preview">{overviewActions}</ol> : <p className="seo-empty-message">Run a full SEO audit to generate an action plan.</p>}
      </section>
      <section className="panel seo-snapshot-card">
        <header><div><h2>SEO tasks</h2><p>{openTasks.length} open · {tasks.length - openTasks.length} done</p></div><Link href="/tasks">Open task board →</Link></header>
        {tasks.length ? <div className="seo-table-wrap"><table><thead><tr><th>Task</th><th>Source</th><th>Assignee</th><th>Due</th><th>Priority</th><th>Status</th></tr></thead><tbody>{overviewTasks}</tbody></table></div> : <p className="seo-empty-message">No SEO tasks yet.</p>}
        {tasks.length > 5 && <div className="seo-section-foot"><span>Showing 5 of {tasks.length}</span><a href="#tasks">All tasks →</a></div>}
      </section>
      <section className="panel seo-snapshot-card">
        <header><div><h2>Recent audits</h2><p>{runs.length} runs {windowLabel}{failedRuns ? ` · ${failedRuns} failed` : ""}</p></div><a href="#audits">Full history →</a></header>
        {runs.length ? <div className="seo-table-wrap"><table><thead><tr><th>Run</th><th>Device</th><th>Status</th><th>Lighthouse SEO</th><th>Finished</th><th></th></tr></thead><tbody>{overviewRuns}</tbody></table></div> : <p className="seo-empty-message">No audits saved yet.</p>}
      </section>
    </div>
    </div>
    <div className="seo-tab-stack">
      <section className="panel seo-snapshot-card" id="overview-findings"><header><div><h2>Top findings</h2><p>{reportFindings.length ? "From the full SEO audit. Fix critical items first." : "From the latest Lighthouse audit."}</p></div><a href="#full-seo-report">Full report →</a></header>
        {reportFindings.length ? <><div className="seo-priority-counts">{["Critical", "High", "Medium", "Low"].map((priority) => <span key={priority} data-priority={priority}>{priority} {reportFindings.filter((item) => item.priority === priority).length}</span>)}</div><PagedList className="seo-snapshot-findings" label="Findings pages">{reportFindings.map((finding, index) => <div key={`${finding.priority}:${index}`} className="seo-snapshot-finding"><span className="seo-number">{index + 1}</span><div><strong>{finding.title.split(/\s*\(Google's|\. I checked/)[0].replace(/^The /, "")}</strong><p>{finding.priority} · Full SEO audit</p></div><a href="#full-seo-report">Details</a></div>)}</PagedList></> : findings.length ? <PagedList className="seo-snapshot-findings" label="Findings pages">{findings.map((finding, index) => <div key={finding.id} className="seo-snapshot-finding"><span className="seo-number">{index + 1}</span><div><strong>{finding.title}</strong><p>Audit score: {finding.score}/100</p></div><div>{finding.taskId ? <Link href={`/tasks?task=${finding.taskId}#seo-verification-title`}>View task</Link> : canWrite && latest ? <FindingTaskAction workspace={workspace} audit={latest.id} finding={finding.id} /> : null}</div></div>)}</PagedList> : <p className="seo-empty-message">{latest ? "No failing Lighthouse checks in the latest audit." : "Run a Lighthouse audit to see findings."}</p>}
      </section>
      {followUp}
      {recommendations}
      {reportPanel}
    </div>
    <section className="panel seo-snapshot-card" id="overview-action-plan"><header><div><h2>Prioritized action plan</h2><p>Recommendations from the latest full SEO report.</p></div><a href="#full-seo-report">View full report →</a></header>
      {actions.length ? <PagedList as="ol" className="seo-action-items" label="Action plan pages">{actions.map((action, index) => <li key={index}><span className="seo-number">{index + 1}</span><div><strong>{action.title}</strong><dl><div><dt>Unblocks</dt><dd>{action.unblocks || "—"}</dd></div><div><dt>Done when</dt><dd>{action.done || "—"}</dd></div><div><dt>Still failing if</dt><dd>{action.failing || "—"}</dd></div></dl></div></li>)}</PagedList> : <p className="seo-empty-message">Run a full SEO audit to generate an action plan.</p>}
    </section>
    <section className="panel seo-snapshot-card" id="overview-tasks"><header><div><h2>SEO tasks</h2><p>{openTasks.length} open · {tasks.length - openTasks.length} done</p></div><Link href="/tasks">Open task board →</Link></header>
      {tasks.length ? <PagedTable columns={["Task", "Assignee", "Due", "Priority", "Status"]} label="SEO task pages">{tasks.map((task) => <tr key={task.id} data-done={task.status === "Done"}><td><Link href={`/tasks?task=${task.id}`}>{task.title}</Link></td><td>{task.assignee || "Unassigned"}</td><td>{task.due ? displayDate(task.due) : "—"}</td><td><Badge value={task.priority} /></td><td><Badge value={task.status} /></td></tr>)}</PagedTable> : <p className="seo-empty-message">No SEO tasks yet.</p>}
    </section>
    <div id="overview-audits">{history}</div>
    <div id="seo-organic"><section className="panel seo-snapshot-card"><header><div><h2>Organic performance</h2><p>Clicks, impressions and rankings</p></div></header><div className="seo-side-body seo-organic"><SearchConsoleReport project={projectId} days={days} /><small>{origin}</small></div></section></div>
  </SeoTabs>;
}
