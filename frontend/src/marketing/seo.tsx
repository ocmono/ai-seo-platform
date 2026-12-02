"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChartNoAxesCombined, CircleAlert, Search, ShieldCheck } from "lucide-react";
import type { Task } from "@contracts/workspace";
import { RecordForm } from "@/components/records";
import { isOpenTask } from "@/tasks/task-view";
import { SeoAudit } from "@/admin/integrations/integrations";
import { EmptyState, PageIntro, SearchField, Stat, shortName, useCategoryTasks, when } from "./shared";

export function SeoBoard({ auditHistory }: { auditHistory: ReactNode }) {
  const { tasks, projects, projectOf, clientOf, active } = useCategoryTasks("SEO");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Task | null>(null);
  const done = tasks.filter((task) => task.status === "Done").length;
  const review = tasks.filter((task) => task.status === "In review").length;
  const open = tasks.filter(isOpenTask);
  const health = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  const site = projects.find((project) => project.url);
  const rows = tasks.filter((task) => `${task.title} ${projectOf(task)?.name ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const issues = open.filter((task) => task.priority === "High").concat(open.filter((task) => task.priority !== "High")).slice(0, 4);
  const share = (count: number) => tasks.length ? Math.round(count / tasks.length * 100) : 0;

  return <div className="mkt">
    <PageIntro icon={<Search aria-hidden="true" />} title="SEO" description="Improve visibility, rankings, and organic traffic."
      action={<Link className="button mkt-create" href="#seo-audit">Run SEO audit</Link>} />
    <SeoAudit />
    {auditHistory}
    <div className="mkt-stats">
      <Stat icon={<ChartNoAxesCombined aria-hidden="true" />} tone="blue" label="SEO tasks" value={tasks.length} note="In this workspace" />
      <Stat icon={<Search aria-hidden="true" />} tone="purple" label="Still open" value={open.length} note="Not published" />
      <Stat icon={<CircleAlert aria-hidden="true" />} tone="orange" label="In review" value={review} note="Waiting on review" />
      <Stat icon={<ShieldCheck aria-hidden="true" />} tone="green" label="Task completion" value={tasks.length ? `${health}%` : "—"} note={tasks.length ? "Share marked done" : "No SEO tasks yet"} />
    </div>
    <section className="mkt-panel">
      <div className="mkt-panel-head"><div><h2>SEO task progress</h2><p>{site ? site.name : active.name}{site?.url ? ` · ${site.url.replace(/^https?:\/\//, "")}` : ""}</p></div>
        <Link href="/reports">View reports</Link></div>
      <div className="mkt-health">
        <div className="mkt-score"><div className="mkt-ring" style={{ background: `conic-gradient(#14b86a ${health}%, #e8eef6 0)` }}><span><strong>{health}</strong>/100</span></div><b>{health >= 80 ? "Strong" : health >= 50 ? "Needs work" : "Early"}</b></div>
        <div className="mkt-meters">
          <Meter label="Completed" value={share(done)} />
          <Meter label="In review" value={share(review)} />
          <Meter label="Still open" value={share(open.length)} />
        </div>
      </div>
      <ul className="mkt-insights">
        <li><ShieldCheck aria-hidden="true" />{tasks.length ? `${done} of ${tasks.length} SEO tasks are done.` : "Add SEO tasks or run a PageSpeed audit."}</li>
        <li><CircleAlert aria-hidden="true" />{open.filter((task) => task.priority === "High").length} high-priority items still need attention.</li>
      </ul>
    </section>
    <div className="mkt-layout">
      <section className="mkt-panel" id="keywords">
        <div className="mkt-panel-head"><h2>Keyword performance</h2></div>
        <div className="mkt-toolbar"><SearchField value={query} placeholder="Search SEO tasks..." onChange={setQuery} /></div>
        {rows.length ? <div className="mkt-table-wrap"><table className="mkt-table">
          <thead><tr><th>Keyword</th><th>Project</th><th>Priority</th><th>Status</th><th>Owner</th><th>Due</th></tr></thead>
          <tbody>{rows.map((task) => <tr key={task.id}>
            <td><button className="text-button" type="button" onClick={() => setEditing(task)}>{task.title}</button></td>
            <td>{projectOf(task)?.name ?? "—"}<small className="row-sub">{clientOf(task)?.name}</small></td>
            <td><span className="mkt-pill" data-tone={task.priority === "High" ? "red" : task.priority === "Medium" ? "orange" : "gray"}>{task.priority}</span></td>
            <td>{task.status}</td>
            <td>{shortName(task.assignee)}</td>
            <td>{when(task)}</td>
          </tr>)}</tbody>
        </table></div> : <EmptyState title="No SEO tasks yet" text="Track keywords and fixes as SEO tasks." />}
      </section>
      <aside className="mkt-side">
        <section className="mkt-panel">
          <div className="mkt-panel-head"><h2>Recent audit issues</h2></div>
          {issues.length ? <ul className="mkt-insights">{issues.map((task) => <li key={task.id}>
            <span className="mkt-pill" data-tone={task.priority === "High" ? "red" : task.priority === "Medium" ? "orange" : "gray"}>{task.priority}</span>
            <div><strong>{task.title}</strong><p>{projectOf(task)?.name ?? "No project"}</p>
              <button className="text-button" type="button" onClick={() => setEditing(task)}>Fix now</button></div>
          </li>)}</ul> : <EmptyState title="No open issues" text="High-priority SEO tasks show up here." />}
        </section>
      </aside>
    </div>
    {editing && <RecordForm kind="task" task={editing} category="SEO" close={() => setEditing(null)} />}
  </div>;
}

function Meter({ label, value }: { label: string; value: number }) {
  return <div className="mkt-meter"><div><span>{label}</span><b>{value}%</b></div><progress value={value} max={100} /></div>;
}
