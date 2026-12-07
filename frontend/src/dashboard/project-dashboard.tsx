"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Check, ClipboardList, Clock3, ExternalLink, FileText, Gauge, Info, Link2, Sparkles } from "lucide-react";
import { Badge, NewRecord } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";
import { isOpenTask, isOverdueTask } from "@/tasks/task-view";
import type { Project } from "@contracts/workspace";
import type { SeoRecommendation } from "@contracts/engines";
import type { ProjectAuditSchedule } from "@api/modules/integrations/audit-schedules";
import { ProjectChecklist } from "./project-checklist";
import { DailyProjectChecklist } from "./daily-project-checklist";
import "./project-dashboard.css";

export type ProjectAudit = {
  id: string; strategy: string; score: number | null; status: string;
  sourceAuditId: string | null; recommendations: SeoRecommendation[] | null; day: string | null;
  findings: { id: string; title: string }[];
  error: string | null;
  model: string | null;
  finishedAt: string | null;
  automated?: boolean;
};

export function ProjectDashboard({ project, audits, workerOffline, auditSchedule }: { project: Project; audits: ProjectAudit[]; workerOffline: boolean; auditSchedule: ProjectAuditSchedule | null }) {
  const { organization, clients, tasks, members, scope, active } = useWorkspace();
  const today = useLocalDate(organization.region.timezone);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const client = clients.find(({ id }) => id === project.clientId);
  const manager = members.find(({ id }) => id === client?.accountManagerId);
  const projectTasks = tasks.filter(({ projectId }) => projectId === project.id);
  const open = projectTasks.filter(isOpenTask);
  const scheduled = today ? open.filter(({ due }) => due && due >= today).sort((a, b) => a.due.localeCompare(b.due)) : [];
  const pageSpeed = audits.filter((run) => !run.sourceAuditId && run.model !== "seo-audit");
  const completedAudits = pageSpeed.filter((run) => run.status === "Completed" && run.score !== null);
  const latest = completedAudits[0];
  const deviceRuns = pageSpeed.filter((run) => run.strategy === device);
  const currentAudit = deviceRuns.find((run) => run.status === "Running" || run.status === "Queued") ?? deviceRuns[0];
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
  const recentScores = history.map((run) => run.score).filter((score): score is number => score !== null);
  const scoreStable = recentScores.length > 1 && recentScores.every((score) => score === recentScores[0]);
  const month = today.slice(0, 7);
  const monthAudits = completedAudits.filter((run) => (run.finishedAt ?? run.day ?? "").startsWith(month)).length;
  const failing = currentAudit?.findings?.length ?? 0;
  const recommendations = audits.find((run) => run.sourceAuditId && run.status === "Completed")?.recommendations ?? [];
  const monthLabel = month && new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  const monthly = month ? projectTasks.filter(({ due }) => due.startsWith(month)) : [];
  const deliverables = [...new Set(monthly.map(({ category }) => category))].map((category) => ({
    category, total: monthly.filter((task) => task.category === category).length,
    done: monthly.filter((task) => task.category === category && task.status === "Done").length,
  }));
  const canUseSeo = scope.modules.includes("seo");
  const seoHref = `/seo?project=${project.id}`;
  const ringRadius = 52;
  const ringLength = 2 * Math.PI * ringRadius;
  const ringValue = auditScore ?? (auditBusy ? 29 : 0);
  const points = history.map((run, index) => ({
    x: history.length === 1 ? 174 : 28 + index * 292 / (history.length - 1),
    y: 88 - (run.score ?? 0) * .8,
  }));
  const trend = points.map(({ x, y }) => `${x},${y}`).join(" ");
  return <div className="project-dashboard">
    <section className="panel project-banner">
      <span className="project-dashboard-icon" aria-hidden="true">{project.name.slice(0, 2).toUpperCase()}</span>
      <div className="project-banner-copy"><h1>{project.name}</h1><Badge value={project.status} />
        <p>{project.url && <a href={project.url} target="_blank" rel="noreferrer"><Link2 size={13} aria-hidden="true" />{project.url.replace(/^https?:\/\//i, "")}</a>}
          {client && <> <span aria-hidden="true">·</span> <Link href={`/clients/${client.id}`}>{client.name}</Link></>}</p></div>
      <div className="project-banner-meta"><small>Account manager</small>{manager ? <strong className="project-chip">{manager.name}</strong>
        : <Link className="project-chip" href={`/clients/${project.clientId}`}>+ Assign</Link>}</div>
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
        <span className="project-dashboard-icon" data-tone={tone}><Icon aria-hidden="true" /></span><div><strong>{value}</strong><p>{label}</p>
          <small data-good={label !== "Lighthouse SEO" ? value === 0 || label === "Open tasks" : scoreStable}>{label === "Open tasks" ? "All in checklist below"
            : label === "Overdue" ? (value === 0 ? "Nothing past due" : "Past due date")
            : label === "In review" ? (value === 0 ? "No tasks waiting" : "Awaiting review")
            : !latest ? "No completed audits" : scoreStable ? `↑ Stable vs. last ${recentScores.length} audits` : "Latest completed audit"}</small></div>
      </div>)}
    </div>
    {canUseSeo
      ? <div className="project-checklist-layout">
        <ProjectChecklist key={project.id} project={project} workspace={active.id} audits={audits} today={today} scheduled={scheduled} canRun={active.role !== "Viewer"}
          auditSchedule={auditSchedule} canSchedule={active.role === "Admin"} />
        <section className="panel project-dashboard-tile project-audit-card" id="project-lighthouse">
          <header className="project-audit-heading">
            <div>
              <h2><Gauge aria-hidden="true" />Lighthouse SEO check</h2>
              <p>Latest audit for {projectHost || "this project"}{currentAudit?.finishedAt && ` · ${new Intl.DateTimeFormat("en-GB", {
                day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: organization.region.timezone || "UTC",
              }).format(new Date(currentAudit.finishedAt))}`}</p>
            </div>
            <Badge value={auditStatus === "Queued" && workerOffline ? "Waiting for SEO worker" : auditStatus ?? "Not run"} />
          </header>
          <div className="project-audit-devices" role="group" aria-label="Lighthouse device">
            <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>Desktop</button>
            <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>Mobile</button>
          </div>
          <div className="project-audit-body">
            <div className="project-audit-ring" data-running={auditBusy} role="img" aria-label={auditScore != null ? `Lighthouse score ${auditScore} out of 100` : "Lighthouse score unavailable"}>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r={ringRadius} fill="none" stroke="#e7eef6" strokeWidth="10" />
                <circle cx="60" cy="60" r={ringRadius} fill="none" stroke={auditScore != null ? "#22c55e" : "var(--accent)"} strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={`${ringLength} ${ringLength}`} strokeDashoffset={ringLength * (1 - ringValue / 100)} transform={`rotate(${-54 + (100 - ringValue) * 3.6} 60 60)`} />
              </svg>
              <strong>{auditScore ?? (auditBusy ? "…" : "—")}{auditScore != null && <small>out of 100</small>}</strong>
            </div>
            <ol className="project-audit-stages" aria-live="polite">
              {auditStages.map(({ label, done, active }) => <li key={label} data-done={done} data-active={active} aria-current={active ? "step" : undefined}>
                <span aria-hidden="true">{done && <Check size={12} strokeWidth={3} />}</span>{label}
              </li>)}
            </ol>
          </div>
          <dl className="project-audit-meta">
            <div><dt>Website</dt><dd>{project.url ? <a href={project.url} target="_blank" rel="noreferrer">{projectHost} <ExternalLink size={12} aria-hidden="true" /></a> : "—"}</dd></div>
            <div><dt>Device</dt><dd>{device === "desktop" ? "Desktop" : "Mobile"}</dd></div>
            <div><dt>Mode</dt><dd>Lighthouse via PageSpeed Insights</dd></div>
            <div><dt>Findings</dt><dd>{auditStatus === "Completed" ? `${failing} failing audit${failing === 1 ? "" : "s"}` : "—"}</dd></div>
          </dl>
          {currentAudit?.error && <div className="project-audit-notice"><Info size={17} aria-hidden="true" /><p>{currentAudit.error}</p></div>}
          <Link className="button secondary project-audit-report-link" href={`${seoHref}#full-seo-report`}>View full report</Link>
          <footer><small>{monthAudits} audit{monthAudits === 1 ? "" : "s"} this month</small>
            <Link href={`${seoHref}#audit-history-title`}>View audit history →</Link></footer>
        </section>
      </div>
      : <DailyProjectChecklist key={project.id} projectId={project.id} today={today} scheduled={scheduled} />}
    <div className="project-dashboard-grid">
      <section className="panel project-dashboard-tile"><header><h2><ClipboardList aria-hidden="true" />Monthly deliverables</h2>{monthLabel && <small className="project-chip">{monthLabel}</small>}</header>
        {deliverables.length ? <ul>{deliverables.map(({ category, done, total }) => <li className="project-deliverable" key={category}>
          <span><FileText aria-hidden="true" />{category}</span><progress value={done} max={total} aria-label={`${category} completion`} /><small>{done} of {total} delivered</small>
        </li>)}</ul> : <p>No tasks are due this month.</p>}
        <div className="project-deliverable-empty"><p>No other deliverables planned this month.</p>
          <NewRecord kind="task" projectId={project.id} label="Add deliverable" className="project-add-deliverable" /></div>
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
      <section className="panel project-dashboard-tile" id="project-recommendations"><header><h2><Sparkles size={17} aria-hidden="true" /> AI recommendations</h2>
        {canUseSeo && recommendations.length > 0 && <Link href={`${seoHref}#claude-analysis-title`}>View all {recommendations.length} →</Link>}</header>
        {recommendations.length ? <ul>{recommendations.slice(0, 3).map((item, index) => <li className="project-icon-row project-recommendation" key={index}><span aria-hidden="true">{index + 1}</span><div><strong>{item.title}</strong><p>{item.description}</p>{item.taskId && <Badge value="Task created" />}</div></li>)}</ul>
          : <p>No saved Claude recommendations for this project.</p>}
      </section>
    </div>
  </div>;
}
