"use client";

import { useState, type ReactNode } from "react";
import { Badge } from "@/components/records";
import { CheckSquare, Clock3, ListChecks, TriangleAlert } from "lucide-react";
import { displayDate, type Task } from "@contracts/workspace";
import { useWorkspace } from "@/lib/organization-context";
import { isOpenTask } from "@/tasks/task-view";
import type { ProjectAudit } from "./project-dashboard";

const views = ["Today", "Scheduled", "History"] as const;

const projectChecks = [
  { id: "deadlines", title: "Check today’s deadlines and overdue tasks", empty: "No open tasks are due today or overdue.", Icon: Clock3, tone: "amber",
    matches: (task: Task, today: string) => isOpenTask(task) && Boolean(task.due) && task.due <= today },
  { id: "review", title: "Check tasks awaiting review", empty: "No project tasks are awaiting review.", Icon: CheckSquare, tone: "purple",
    matches: (task: Task) => task.status === "In review" },
  { id: "unassigned", title: "Check unassigned high-priority tasks", empty: "All open high-priority tasks have an assignee.", Icon: TriangleAlert, tone: "red",
    matches: (task: Task) => isOpenTask(task) && task.priority === "High" && !task.assigneeId },
] as const;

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
  const { tasks } = useWorkspace();
  const [view, setView] = useState<(typeof views)[number]>("Today");
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, { day: string; tasks: Task[] }>>({});
  const completed = projectChecks.filter(({ id }) => results[id]?.day === today).length;
  const total = projectChecks.length + (children ? 3 : 0);
  const finishedAudits = audits.filter(({ status }) => status === "Completed" || status === "Failed");
  return <section className="panel project-dashboard-tile project-checklist-card" aria-label="Daily project checklist">
    <header><div><h2><ListChecks aria-hidden="true" />Project Checklist</h2><p>Run SEO audits and check the current state of project work.</p></div>
      <div className="project-checklist-actions">
        {view === "Today" && <div className="project-checklist-progress">
          <progress value={completed + auditsComplete} max={total} aria-label="Checklist completion" />
          <small role="status">{completed + auditsComplete} of {total} done</small>
        </div>}
        {actions}
      </div>
    </header>
    <div className="project-checklist-tabs" role="group" aria-label="Checklist view">
      {views.map((tab) => <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}>{tab}{tab === "Today" && <span className="project-checklist-count">{total}</span>}</button>)}
    </div>
    <div hidden={view !== "Today"}>
      {children && <><div className="project-checklist-group">SEO audits <span>{auditsComplete} / 3 complete</span></div><ul>{children}</ul></>}
      <div className="project-checklist-group">Task reviews <span>{completed} / {projectChecks.length} complete</span></div>
      <ul>{projectChecks.map(({ id, title, empty, Icon, tone, matches }) => {
        const result = results[id]?.day === today ? results[id] : undefined;
        return <li className="project-checklist-job" key={id} data-done={Boolean(result)}>
          <div className="project-checklist-row">
            <label><input type="checkbox" checked={Boolean(result) || selected.includes(id)} disabled={Boolean(result)}
              onChange={(event) => setSelected(event.target.checked ? [...selected, id] : selected.filter((item) => item !== id))} />
              <Icon aria-hidden="true" data-tone={tone} /><span>{title}</span></label>
            <Badge value={result ? "Completed" : "To do"} />
            <button type="button" className={result ? "button secondary" : "button"} disabled={!today || (!result && !selected.includes(id))}
              aria-label={`Run: ${title}`} onClick={() => {
                const matching = tasks.filter((task) => task.projectId === projectId && matches(task, today));
                setResults((previous) => ({ ...previous, [id]: { day: today, tasks: matching } }));
              }}>{result ? "Re-run" : "Run"}</button>
          </div>
          {result && <div>
            <p role="status">{result.tasks.length ? `${result.tasks.length} matching project tasks` : empty}</p>
            {result.tasks.length > 0 && <ul>{result.tasks.map((task) => <li key={task.id}>
              {task.title}{task.due && ` · ${displayDate(task.due)}`}
            </li>)}</ul>}
          </div>}
        </li>;
      })}</ul>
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
