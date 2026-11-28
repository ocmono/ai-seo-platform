"use client";

import Link from "next/link";
import { displayDate, taskStatuses } from "@contracts/workspace";
import { Empty, NewRecord } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";

export function Dashboard() {
  const { clients, projects, tasks, active } = useWorkspace();
  const today = useLocalDate();
  const open = tasks.filter((item) => item.status !== "Done");
  const overdue = open.filter((item) => item.due && item.due < today);
  const due = open.filter((item) => item.due).sort((a, b) => a.due.localeCompare(b.due));
  const counts = [
    { label: "Active clients", count: clients.filter((item) => item.status === "Active").length, icon: "♙", href: "/clients" },
    { label: "Active projects", count: projects.filter((item) => item.status === "Active").length, icon: "▱", href: "/projects" },
    { label: "Open tasks", count: open.length, icon: "✓", href: "/tasks" },
    { label: "Overdue tasks", count: overdue.length, icon: "◷", href: "#deadlines" },
  ];
  return <>
    <section className="hero">
      <div className="orbit-art" aria-hidden="true"><i /><i /><i /><b /><b /><b /></div>
      <div className="hero-content">{today && <p className="hero-date">{displayDate(today)}</p>}<h1>Workspace overview</h1>
        <p>Track client projects and see what needs your attention.</p>
        <Link className="button hero-button" href="/projects">View projects <span aria-hidden="true">↗</span></Link>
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
            <time className={item.due < today ? "overdue" : ""} dateTime={item.due}>{displayDate(item.due)}</time></li>;
        })}</ul> : <Empty>No open tasks with deadlines.</Empty>}
      </section>
      <section className="panel"><div className="panel-header"><div><h2>Task progress</h2><p>{tasks.length} tasks across all projects</p></div></div>
        <div className="progress-list">{taskStatuses.map((status) => {
          const count = tasks.filter((item) => item.status === status).length;
          return <div key={status}><div className="progress-label"><span>{status}</span><strong>{count}</strong></div>
            <progress aria-label={status} value={count} max={tasks.length || 1} data-status={status} /></div>;
        })}</div>
        {active.role !== "Viewer" && <div className="panel-footer"><NewRecord kind="task" /></div>}
      </section>
    </div>
  </>;
}
