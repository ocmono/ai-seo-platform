"use client";

import Link from "next/link";
import { displayDate, taskStatuses } from "@contracts/workspace";
import { Empty, NewRecord } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";
import { isOpenTask, isOverdueTask } from "@/tasks/task-view";

export function Dashboard() {
  const { clients, projects, tasks, active, organization } = useWorkspace();
  const today = useLocalDate(organization.region.timezone);
  const open = tasks.filter(isOpenTask);
  const overdue = open.filter((item) => isOverdueTask(item, today));
  const due = open.filter((item) => item.due).sort((a, b) => a.due.localeCompare(b.due));
  const first = active.role === "Viewer" ? null : !clients.length ? "client" : !projects.length ? "project" : !tasks.length ? "task" : null;
  const counts = [
    { label: "Active clients", count: clients.filter((item) => item.status === "Active").length, icon: "♙", href: "/clients?status=Active" },
    { label: "Active projects", count: projects.filter((item) => item.status === "Active").length, icon: "▱", href: "/projects?status=Active" },
    { label: "Open tasks", count: open.length, icon: "✓", href: "/tasks?view=open" },
    { label: "Overdue tasks", count: overdue.length, icon: "◷", href: "/tasks?view=overdue" },
  ];
  return <>
    <section className="hero">
      <div className="orbit-art" aria-hidden="true"><i /><i /><i /><b /><b /><b /></div>
      <div className="hero-content">{today && <p className="hero-date">{displayDate(today)}</p>}<h1>Workspace overview</h1>
        <p>{first ? `Create your first ${first} to get started.` : "Track client projects and see what needs your attention."}</p>
        {first ? <NewRecord key={first} kind={first} label={`Create first ${first}`} className="button hero-button"
          clientId={first === "project" && clients.length === 1 ? clients[0].id : undefined}
          projectId={first === "task" && projects.length === 1 ? projects[0].id : undefined} />
          : <Link className="button hero-button" href="/projects">View projects <span aria-hidden="true">↗</span></Link>}
      </div>
    </section>
    <div className="metrics">{counts.map((metric) => <Link href={metric.href} className="metric panel" key={metric.label}>
      <span className="metric-icon" aria-hidden="true">{metric.icon}</span><span className="metric-arrow" aria-hidden="true">↗</span>
      <strong>{metric.count}</strong><span>{metric.label}</span>
    </Link>)}</div>
    <div className="dashboard-grid">
      <section className="panel" id="deadlines"><div className="panel-header"><div><h2>Task deadlines</h2><p>Open tasks ordered by due date</p></div><Link href="/tasks">View tasks ↗</Link></div>
        {due.length ? <ul className="deadline-list">{due.slice(0, 6).map((item) => {
          const project = projects.find((candidate) => candidate.id === item.projectId);
          return <li key={item.id}><span className="deadline-icon" aria-hidden="true">✓</span><div>
            <Link href={`/projects/${item.projectId}`}>{item.title}</Link>
            <small>{project?.name} · {item.assignee || "Unassigned"}</small></div>
            <time className={isOverdueTask(item, today) ? "overdue" : ""} dateTime={item.due}>{displayDate(item.due)}</time></li>;
        })}</ul> : <Empty>No open tasks with deadlines.</Empty>}
      </section>
      <section className="panel"><div className="panel-header"><div><h2>Task progress</h2><p>{tasks.length} tasks across all projects</p></div></div>
        <div className="progress-list">{taskStatuses.map((status) => {
          const count = tasks.filter((item) => item.status === status).length;
          return <div key={status}><div className="progress-label"><span>{status}</span><strong>{count}</strong></div>
            <progress aria-label={status} value={count} max={tasks.length || 1} data-status={status} /></div>;
        })}</div>
        {active.role !== "Viewer" && projects.length > 0 && first !== "task" && <div className="panel-footer"><NewRecord kind="task" /></div>}
      </section>
    </div>
  </>;
}
