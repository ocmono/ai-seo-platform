"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/records";
import { CalendarDays, Check, CheckSquare, Clock3, FileText, ListChecks, LoaderCircle, Play, TriangleAlert } from "lucide-react";
import { displayDate, type Task } from "@contracts/workspace";
import { useWorkspace } from "@/lib/organization-context";
import { isOpenTask } from "@/tasks/task-view";
import { loadProjectReviewTasks } from "@/app/(workspace)/dashboard/task-review-actions";
import type { ProjectAudit } from "./project-dashboard";

const views = ["Today", "Scheduled", "History"] as const;
type ReviewTask = Pick<Task, "id" | "title" | "due" | "status" | "priority" | "assigneeId">;
type CheckEntry = { id: string; title: string; date?: string | null; href?: string; detail?: string | null };

const projectChecks = [
  { id: "deadlines", title: "Deadlines and overdue tasks", summary: "Finds tasks due today or already past due", empty: "No open tasks are due today or overdue.", Icon: Clock3, tone: "amber",
    matches: (task: ReviewTask, today: string) => isOpenTask(task) && Boolean(task.due) && task.due <= today },
  { id: "review", title: "Tasks awaiting review", summary: "Work submitted and waiting for approval", empty: "No project tasks are awaiting review.", Icon: CheckSquare, tone: "purple",
    matches: (task: ReviewTask) => task.status === "In review" },
  { id: "unassigned", title: "Unassigned high-priority tasks", summary: "High-priority work with no owner", empty: "All open high-priority tasks have an assignee.", Icon: TriangleAlert, tone: "red",
    matches: (task: ReviewTask) => isOpenTask(task) && task.priority === "High" && !task.assigneeId },
] as const;

const additionalChecks = [
  { id: "approvals", title: "Pending article approvals", summary: "Content drafts waiting on a reviewer", empty: "No articles are awaiting approval.", Icon: FileText, tone: "purple", module: "content" },
  { id: "publications", title: "Upcoming planned publications", summary: "Approved articles with upcoming publish dates", empty: "No upcoming planned publications.", Icon: CalendarDays, tone: "amber", module: "content" },
  { id: "audit-failure", title: "Failed scheduled Lighthouse audits", summary: "Checks the latest scheduled audit failure", empty: "No scheduled Lighthouse failures recorded.", Icon: TriangleAlert, tone: "red", module: "seo" },
] as const;
type ReviewCheck = (typeof projectChecks | typeof additionalChecks)[number];

export function DailyProjectChecklist({ projectId, today, scheduled, audits = [], auditsComplete = 0, actions, scheduledActions, children }: {
  projectId: string;
  today: string;
  scheduled: Task[];
  audits?: ProjectAudit[];
  auditsComplete?: number;
  actions?: ReactNode;
  scheduledActions?: ReactNode;
  children?: ReactNode;
}) {
  const { active, scope, projects } = useWorkspace();
  const projectName = projects.find(({ id }) => id === projectId)?.name ?? "this project";
  const checks: ReviewCheck[] = [...projectChecks, ...additionalChecks.filter(({ module }) => scope.modules.includes(module))];
  const [view, setView] = useState<(typeof views)[number]>("Today");
  const [results, setResults] = useState<Record<string, { day: string; entries: CheckEntry[]; checkedAt: string; unchanged: boolean }>>({});
  const [running, setRunning] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const completed = checks.filter(({ id }) => results[id]?.day === today).length;
  const total = checks.length + (children ? 3 : 0);
  const finishedAudits = audits.filter(({ status }) => status === "Completed" || status === "Failed");

  async function runChecks(requested: ReviewCheck[]) {
    const ids = requested.map(({ id }) => id);
    setRunning(ids);
    setErrors((previous) => ({ ...previous, ...Object.fromEntries(ids.map((id) => [id, ""])) }));
    try {
      const response = await loadProjectReviewTasks(active.id, projectId);
      if (!("tasks" in response) || !response.tasks || !response.checkedAt) {
        setErrors((previous) => ({ ...previous, ...Object.fromEntries(ids.map((id) => [id, response.error])) }));
        return;
      }
      const checkedAt = response.checkedAt;
      const articleLink = (id: string) => `/content/article?workspace=${active.id}&task=${id}`;
      const updates = requested.map((check): [string, CheckEntry[]] => {
        if ("matches" in check) return [check.id, response.tasks.filter((task) => check.matches(task, today))
          .map(({ id, title, due }) => ({ id, title, date: due, href: `/tasks?task=${id}` }))];
        if (check.id === "audit-failure") {
          const failure = response.failure;
          return [check.id, failure ? [{ ...failure, title: `Latest scheduled ${failure.strategy} audit failure`,
            detail: failure.error ?? "No failure reason recorded.", href: `/seo?project=${projectId}&days=0&audit=${failure.id}#audit-${failure.id}` }] : []];
        }
        return [check.id, response.articles.filter(({ status, date }) => check.id === "approvals"
          ? status === "In review" : status === "Approved" && Boolean(date && date >= today))
          .map(({ id, title, date }) => ({ id, title, date, href: articleLink(id) }))];
      });
      setResults((previous) => {
        return { ...previous, ...Object.fromEntries(updates.map(([id, entries]) => {
          const last = previous[id];
          const unchanged = last?.day === today && JSON.stringify(last.entries) === JSON.stringify(entries);
          return [id, { day: today, entries, checkedAt, unchanged }];
        })) };
      });
    } catch {
      setErrors((previous) => ({ ...previous, ...Object.fromEntries(ids.map((id) => [id, "Couldn’t run this check. Try again."])) }));
    } finally {
      setRunning([]);
    }
  }
  return <section className="panel project-dashboard-tile project-checklist-card" aria-label="Daily project checklist">
    <header>
      <div className="project-checklist-heading">
        <span aria-hidden="true"><ListChecks /></span>
        <div><h2>Project checklist</h2><p>Audits and daily health checks for {projectName}.</p></div>
      </div>
      <div className="project-checklist-actions">
        {actions}
        {view === "Today" && <button type="button" className="button" disabled={!today || running.length > 0}
          onClick={() => void runChecks(checks)}><Play size={13} fill="currentColor" aria-hidden="true" />
          {running.length > 1 ? "Checking…" : "Run all daily checks"}</button>}
      </div>
      {view === "Today" && <div className="project-checklist-progress">
        <progress value={completed + auditsComplete} max={total} aria-label="Checklist completion" />
        <small role="status"><strong>{completed + auditsComplete} of {total}</strong> complete</small>
      </div>}
    </header>
    <div className="project-checklist-tabs" role="group" aria-label="Checklist view">
      {views.map((tab) => <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}>{tab}{tab === "Today" && <span className="project-checklist-count">{total}</span>}</button>)}
    </div>
    <div hidden={view !== "Today"}>
      {children && <><div className="project-checklist-group">SEO audits
        <progress value={auditsComplete} max={3} aria-label="SEO audit completion" /><span>{auditsComplete} / 3</span></div><ul>{children}</ul></>}
      <div className="project-checklist-group">Daily checks
        <progress value={completed} max={checks.length} aria-label="Daily check completion" /><span>{completed} / {checks.length}</span>
        <button type="button" className="button secondary" disabled={!today || running.length > 0} onClick={() => void runChecks(checks)}>
          <Play size={10} fill="currentColor" aria-hidden="true" /> Run all {checks.length}
        </button>
      </div>
      <ul>{checks.map((check) => {
        const { id, title, summary, empty, Icon, tone } = check;
        const result = results[id]?.day === today ? results[id] : undefined;
        const checking = running.includes(id);
        const count = result?.entries.length ?? 0;
        const noun = "matches" in check ? "matching project task" : "result";
        return <li className="project-checklist-job" key={id} data-done={Boolean(result)}>
          <div className="project-checklist-row">
            <button type="button" className="project-check-tick" data-complete={Boolean(result) && !checking}
              disabled={running.length > 0 || !today} title={result ? "Re-run check" : "Run check"}
              aria-label={`${result ? "Re-run" : "Run"}: ${title}`} onClick={() => void runChecks([check])}>
              {checking ? <LoaderCircle aria-hidden="true" /> : result && <Check aria-hidden="true" />}
            </button>
            <Icon className="project-check-kind" aria-hidden="true" data-tone={tone} />
            <div className="project-checklist-copy"><strong>{title}</strong><small>{summary}</small></div>
            <Badge value={checking ? "Checking…" : result ? "Completed" : "To do"} />
            <button type="button" className="button secondary project-check-run" disabled={running.length > 0 || !today}
              aria-label={`${result ? "Re-run" : "Run"} ${title}`} onClick={() => void runChecks([check])}>{checking ? "Checking…" : result ? "Re-run" : "Run"}</button>
          </div>
          {errors[id] && <p className="error" role="alert">{errors[id]}</p>}
          {result && <div>
            <p role="status">{count ? `${count} ${noun}${count === 1 ? "" : "s"}` : empty}
              {" · "}Last checked <time dateTime={result.checkedAt}>{new Date(result.checkedAt).toLocaleTimeString()}</time>
              {result.unchanged && " · No changes"}</p>
            {result.entries.length > 0 && <ul>{result.entries.map((entry) => <li key={entry.id}>
              {entry.href ? <Link href={entry.href}>{entry.title}</Link> : entry.title}{entry.date && ` · ${displayDate(entry.date)}`}
              {entry.detail && <p>{entry.detail}</p>}
            </li>)}</ul>}
          </div>}
        </li>;
      })}</ul>
      <footer className="project-checklist-footer"><span><Clock3 size={13} aria-hidden="true" /> Daily checks run on demand</span>
        {scheduledActions && <button type="button" onClick={() => setView("Scheduled")}>View audit schedule →</button>}
      </footer>
    </div>
    {view === "Scheduled" && <>{scheduledActions}{scheduled.length ? <ul className="project-checklist-panel">{scheduled.map((task) => <li className="project-task-row" key={task.id}>
      <strong>{task.title}</strong><small>{displayDate(task.due)}</small>
    </li>)}</ul> : <p className="project-checklist-empty">No upcoming project tasks with deadlines.</p>}</>}
    {view === "History" && (finishedAudits.length ? <ul className="project-checklist-panel">{finishedAudits.map((run) => <li key={run.id}>
      <details><summary>{run.sourceAuditId ? "Claude SEO analysis" : `${run.automated ? "Scheduled " : ""}PageSpeed audit · ${run.strategy}`} · {run.status}{run.day && ` · ${displayDate(run.day)}`}</summary>
        {run.error && <p>{run.error}</p>}
        {run.score != null && !run.sourceAuditId && <p>Lighthouse SEO {run.score}/100</p>}
        {run.findings?.map(({ id, title }) => <p key={id}>{title}</p>)}
        {run.recommendations?.map(({ title, description }, index) => <p key={index}><strong>{title}</strong> · {description}</p>)}
      </details>
    </li>)}</ul> : <p className="project-checklist-empty">No finished audit runs for this project.</p>)}
  </section>;
}
