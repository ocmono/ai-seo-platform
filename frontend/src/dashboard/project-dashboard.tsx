"use client";

import Link from "next/link";
import { Activity, BarChart3, CalendarDays, Check, ChevronRight, ClipboardList, Clock3, ExternalLink, FileText, FolderClosed, Gauge, Globe, Info, Layers, Link2, Monitor, Search, SlidersHorizontal, Sparkles, Square, Zap } from "lucide-react";
import { Badge, NewRecord } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";
import { isOpenTask, isOverdueTask } from "@/tasks/task-view";
import { displayDate, type Project } from "@contracts/workspace";
import type { SeoRecommendation } from "@contracts/engines";
import { ProjectChecklist } from "./project-checklist";
import { DailyProjectChecklist } from "./daily-project-checklist";
import "./project-dashboard.css";

export type ProjectAudit = {
  id: string; strategy: string; score: number | null; status: string;
  sourceAuditId: string | null; recommendations: SeoRecommendation[] | null; day: string | null;
  findings: { id: string; title: string }[];
  error: string | null;
};

export function ProjectDashboard({ project, audits }: { project: Project; audits: ProjectAudit[] }) {
  const { organization, clients, tasks, members, scope, active } = useWorkspace();
  const today = useLocalDate(organization.region.timezone);
  const client = clients.find(({ id }) => id === project.clientId);
  const manager = members.find(({ id }) => id === client?.accountManagerId);
  const projectTasks = tasks.filter(({ projectId }) => projectId === project.id);
  const open = projectTasks.filter(isOpenTask);
  const scheduled = today ? open.filter(({ due }) => due && due >= today).sort((a, b) => a.due.localeCompare(b.due)) : [];
  const upcoming = scheduled.slice(0, 5);
  const completedAudits = audits.filter((run) => !run.sourceAuditId && run.status === "Completed" && run.score !== null);
  const latest = completedAudits[0];
  const currentAudit = audits.find((run) => !run.sourceAuditId && (run.status === "Running" || run.status === "Queued"))
    ?? audits.find((run) => !run.sourceAuditId);
  const auditStatus = currentAudit?.status;
  const auditBusy = auditStatus === "Queued" || auditStatus === "Running";
  const auditScore = auditStatus === "Completed" ? currentAudit?.score : null;
  const auditStages = [
    { label: "Preparing audit", done: Boolean(auditStatus && auditStatus !== "Queued"), active: auditStatus === "Queued" },
    { label: auditStatus === "Running" ? "Analyzing website…" : "Analyzing website", done: auditStatus === "Completed", active: auditStatus === "Running" },
    { label: auditStatus === "Failed" ? "Audit failed" : "Report available", done: auditStatus === "Completed", active: false },
  ];
  const projectHost = project.url?.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const history = latest ? completedAudits.filter((run) => run.strategy === latest.strategy).slice(0, 7).reverse() : [];
  const recommendations = audits.find((run) => run.sourceAuditId && run.status === "Completed")?.recommendations ?? [];
  const month = today.slice(0, 7);
  const monthLabel = month && new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  const monthly = month ? projectTasks.filter(({ due }) => due.startsWith(month)) : [];
  const deliverables = [...new Set(monthly.map(({ category }) => category))].map((category) => ({
    category, total: monthly.filter((task) => task.category === category).length,
    done: monthly.filter((task) => task.category === category && task.status === "Done").length,
  }));
  const canUseSeo = scope.modules.includes("seo");
  const seoHref = `/seo?project=${project.id}`;
  const done = deliverables.reduce((sum, row) => sum + row.done, 0);
  const points = history.map((run, index) => ({
    x: history.length === 1 ? 174 : 28 + index * 292 / (history.length - 1),
    y: 88 - (run.score ?? 0) * .8,
  }));
  const trend = points.map(({ x, y }) => `${x},${y}`).join(" ");
  return <div className="project-dashboard">
    <section className="panel project-banner">
      <span className="project-dashboard-icon"><FolderClosed aria-hidden="true" /></span>
      <div className="project-banner-copy"><h1>{project.name}</h1><Badge value={project.status} />
        <p>{project.url && <a href={project.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" />{project.url.replace(/^https?:\/\//i, "")}</a>}
          {client && <> <span aria-hidden="true">·</span> <Link href={`/clients/${client.id}`}>{client.name}</Link></>}</p></div>
      <div className="project-banner-meta"><small>Account manager</small><strong className="project-chip">{manager?.name ?? "Unassigned"}</strong></div>
      <div className="project-banner-meta"><small>Reporting month</small><strong className="project-chip"><CalendarDays size={14} aria-hidden="true" />{monthLabel || "—"}</strong></div>
      <Link className="button secondary" href={`/projects/${project.id}`}>Project details</Link>
    </section>
    <div className="project-dashboard-metrics">
      {[
        { label: "Open tasks", value: open.length, Icon: ClipboardList, tone: "blue" },
        { label: "Overdue", value: open.filter((task) => isOverdueTask(task, today)).length, Icon: Clock3, tone: "amber" },
        { label: "In review", value: projectTasks.filter(({ status }) => status === "In review").length, Icon: Check, tone: "purple" },
        { label: "Lighthouse SEO", value: latest ? `${latest.score}/100` : "—", Icon: Gauge, tone: "green" },
      ].map(({ label, value, Icon, tone }) => <div className="panel project-dashboard-metric" key={label}>
        <span className="project-dashboard-icon" data-tone={tone}><Icon aria-hidden="true" /></span><div><strong>{value}</strong><p>{label}</p></div>
      </div>)}
    </div>
    {canUseSeo
      ? <div className="project-checklist-layout">
        <ProjectChecklist key={project.id} project={project} workspace={active.id} audits={audits} today={today} scheduled={scheduled} canRun={active.role !== "Viewer"} />
        <section className="panel project-dashboard-tile project-audit-card">
          <header className="project-audit-heading">
            <span className="project-dashboard-icon"><Gauge aria-hidden="true" /></span>
            <div>
              <span className="project-audit-status" data-status={auditStatus}>{auditStatus === "Running" ? "Running now" : auditStatus ?? "Ready to run"}</span>
              <h2>Lighthouse SEO check</h2>
              <p>{auditBusy ? "Running a Lighthouse audit" : "Lighthouse audit"}{projectHost && ` for ${projectHost}`}</p>
            </div>
          </header>
          <div className="project-audit-body">
            <div className="project-audit-ring" data-running={auditBusy} style={{ background: `conic-gradient(var(--accent) ${auditScore ?? (auditBusy ? 29 : 0)}%, #e8eef9 0)` }}>
              <strong>{auditScore != null ? `${auditScore}%` : auditBusy ? "…" : "—"}</strong>
            </div>
            <ol className="project-audit-stages" aria-live="polite">
              {auditStages.map(({ label, done, active }) => <li key={label} data-done={done} data-active={active} aria-current={active ? "step" : undefined}>
                <span aria-hidden="true">{done && <Check size={10} />}</span>{label}
              </li>)}
            </ol>
          </div>
          <dl className="project-audit-meta">
            <div><dt><Globe aria-hidden="true" />Website</dt><dd>{project.url ? <a href={project.url} target="_blank" rel="noreferrer">{projectHost} <ExternalLink size={12} aria-hidden="true" /></a> : "—"}</dd></div>
            <div><dt><Monitor aria-hidden="true" />Device</dt><dd>{currentAudit?.strategy ?? "Desktop"}</dd></div>
            <div><dt><SlidersHorizontal aria-hidden="true" />Mode</dt><dd>Lighthouse via PageSpeed Insights</dd></div>
            <div><dt><Clock3 aria-hidden="true" />Status</dt><dd>{auditStatus ?? "Not run"}</dd></div>
          </dl>
          <div className="project-audit-notice"><Info size={17} aria-hidden="true" />
            <p>{currentAudit?.error || (auditBusy ? "You can continue working. This panel updates while the audit runs." : auditStatus === "Completed"
              ? <Link href={`${seoHref}#audit-history-title`}>View audit history →</Link>
              : "Select Desktop SEO audit in the checklist to get started.")}</p>
          </div>
        </section>
      </div>
      : <DailyProjectChecklist key={project.id} projectId={project.id} today={today} scheduled={scheduled} />}
    <div className="project-dashboard-grid">
      <section className="panel project-dashboard-tile"><header><h2><ClipboardList aria-hidden="true" />Monthly deliverables</h2>{monthLabel && <small className="project-chip">{monthLabel}</small>}</header>
        {deliverables.length ? <ul>{deliverables.map(({ category, done, total }) => <li className="project-deliverable" key={category}>
          <span><FileText aria-hidden="true" />{category}</span><progress value={done} max={total} aria-label={`${category} completion`} /><small>{done} / {total}</small>
        </li>)}</ul> : <p>No tasks are due this month.</p>}
        <footer>{monthly.length > 0 && <small>{monthly.length - done} remaining · {Math.round(done / monthly.length * 100)}% completed</small>}<Link href="/tasks">View tasks →</Link></footer>
      </section>
      <section className="panel project-dashboard-tile"><header><h2>Marketing performance (SEO)</h2>{canUseSeo && <Link className="project-chip" href={seoHref}>SEO overview</Link>}</header>
        {history.length ? <><div className="project-seo-stats">
          <div><small>Lighthouse SEO</small><strong>{latest?.score}/100</strong></div>
          <div><small>Device</small><strong>{latest?.strategy}</strong></div>
          <div><small>Audits shown</small><strong>{history.length}</strong></div>
        </div>
        <svg className="project-score-chart" viewBox="0 0 344 110" role="img" aria-label={`Lighthouse SEO scores by audit: ${history.map((run) => `${run.day ?? "Undated"} ${run.score}/100`).join(", ")}`}>
          {[100, 75, 50, 25, 0].map((score) => <g key={score}>
            <line x1="28" x2="320" y1={88 - score * .8} y2={88 - score * .8} />
            <text x="21" y={91 - score * .8} textAnchor="end">{score}</text>
          </g>)}
          {points.length > 1 && <polygon points={`28,88 ${trend} 320,88`} />}
          <polyline points={trend} />
          {points.map(({ x, y }, index) => <g key={history[index].id}>
            <circle cx={x} cy={y} r="2.8" />
            <text x={x} y="104" textAnchor="middle">{history[index].day?.slice(5)}</text>
          </g>)}
        </svg></> : <p>{canUseSeo ? "Run a PageSpeed audit to see the project’s Lighthouse score." : "SEO is disabled for this workspace."}</p>}
      </section>
      <section className="panel project-dashboard-tile"><header><h2><Sparkles size={17} aria-hidden="true" /> AI recommendations</h2></header>
        {recommendations.length ? <ul>{recommendations.slice(0, 3).map((item, index) => <li className="project-icon-row" key={index}><Sparkles aria-hidden="true" /><div><strong>{item.title}</strong><p>{item.taskId ? "SEO task created" : item.description}</p></div></li>)}</ul>
          : <p>No saved Claude recommendations for this project.</p>}
        {canUseSeo && <footer><Link href={`${seoHref}#claude-analysis-title`}>View all recommendations →</Link></footer>}
      </section>
      <section className="panel project-dashboard-tile"><header><h2><CalendarDays size={17} aria-hidden="true" /> Upcoming work</h2></header>
        {upcoming.length ? <ul>{upcoming.map((task) => <li className="project-task-row" key={task.id}><span><Square size={13} aria-hidden="true" />{task.title}</span><small className="project-chip">{displayDate(task.due)}</small></li>)}</ul>
          : <p>No upcoming tasks with deadlines.</p>}
        <footer><Link href={`/calendar?client=${project.clientId}`}>View calendar →</Link></footer>
      </section>
      <section className="panel project-dashboard-tile"><header><h2><Layers aria-hidden="true" />Marketing tools</h2></header>
        {scope.modules.length ? <ul>{scope.modules.map((key) => <li className="project-task-row project-icon-row" key={key}>
          <Link href={key === "seo" ? seoHref : `/${key}`}><Layers size={15} aria-hidden="true" />{key === "seo" ? "SEO" : key.charAt(0).toUpperCase() + key.slice(1)}<ChevronRight size={13} aria-hidden="true" /></Link>
          <Badge value="Active" />
        </li>)}</ul> : <p>No marketing tools available.</p>}
      </section>
      <section className="panel project-dashboard-tile"><header><h2><Zap aria-hidden="true" />Quick actions</h2></header>
        <div className="project-quick-actions">
          {canUseSeo && active.role !== "Viewer" && <Link className="button secondary" href={`${seoHref}#seo-audit`}><Search size={16} aria-hidden="true" />Run audit</Link>}
          <NewRecord kind="task" projectId={project.id} className="button secondary" />
          {client && <Link className="button secondary" href={`/clients/${client.id}?tab=knowledge`}><FileText size={16} aria-hidden="true" />Knowledge Base</Link>}
          <Link className="button secondary" href="/reports"><BarChart3 aria-hidden="true" />Open reports</Link>
        </div>
      </section>
      <section className="panel project-dashboard-tile project-dashboard-activity"><header><h2><Activity size={17} aria-hidden="true" /> Recent activity</h2>
        {canUseSeo && <Link href={`${seoHref}#audit-history-title`}>Audit history</Link>}</header>
        {audits.length ? <ul className="project-activity-timeline">{audits.slice(0, 5).map((run) => <li className="project-task-row" data-status={run.status} key={run.id}>
          <div><strong>{run.sourceAuditId ? "Claude analysis" : "PageSpeed audit"}</strong><p>{run.status} · {run.strategy}</p></div><small>{run.day ?? "—"}</small>
        </li>)}</ul> : <p>No recent audit activity.</p>}
      </section>
    </div>
  </div>;
}
