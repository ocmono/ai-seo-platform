"use client";

import { useMemo, useState } from "react";
import { CircleCheck, CirclePause, Megaphone, Pencil, Timer } from "lucide-react";
import type { Task } from "@contracts/workspace";
import { RecordForm } from "@/components/records";
import { EmptyState, MarketingCreate, PageIntro, Pager, SearchField, Stat, pageSize, useCategoryTasks, when } from "./shared";

const labels = {
  "To do": ["Scheduled", "orange", 20],
  "In progress": ["Active", "green", 55],
  "In review": ["In review", "purple", 80],
  Done: ["Completed", "blue", 100],
} as const;
const colors = ["#2459d9", "#7a45c4", "#e11d48", "#14b86a", "#f59e0b", "#64748b"];

export function CampaignBoard() {
  const { tasks, projectOf, clientOf } = useCategoryTasks("Campaign");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Task | null>(null);
  const filtered = useMemo(() => tasks.filter((task) => {
    const text = `${task.title} ${projectOf(task)?.name ?? ""} ${clientOf(task)?.name ?? ""}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (!status || task.status === status);
  }), [tasks, query, status, projectOf, clientOf]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);
  const upcoming = tasks.filter((task) => task.status !== "Done" && task.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  const byClient = new Map<string, number>();
  for (const task of tasks) byClient.set(clientOf(task)?.name ?? "No client", (byClient.get(clientOf(task)?.name ?? "No client") ?? 0) + 1);
  const groups = [...byClient.entries()];
  let cursor = 0;
  const stops = groups.map(([, count], index) => {
    const start = tasks.length ? cursor / tasks.length * 100 : 0;
    cursor += count;
    const end = tasks.length ? cursor / tasks.length * 100 : 0;
    return `${colors[index % colors.length]} ${start}% ${end}%`;
  }).join(", ");

  return <div className="mkt">
    <PageIntro icon={<Megaphone aria-hidden="true" />} title="Campaigns" description="Plan, launch, and measure your marketing campaigns."
      action={<MarketingCreate category="Campaign" label="Create campaign" />} />
    <div className="mkt-stats">
      <Stat icon={<Megaphone aria-hidden="true" />} tone="blue" label="Active campaigns" value={tasks.filter((task) => task.status === "In progress").length} note="In progress" />
      <Stat icon={<Timer aria-hidden="true" />} tone="purple" label="Scheduled" value={tasks.filter((task) => task.status === "To do").length} note="Not started" />
      <Stat icon={<CirclePause aria-hidden="true" />} tone="orange" label="In review" value={tasks.filter((task) => task.status === "In review").length} note="Waiting on review" />
      <Stat icon={<CircleCheck aria-hidden="true" />} tone="green" label="Completed" value={tasks.filter((task) => task.status === "Done").length} note="Marked done" />
    </div>
    <div className="mkt-layout">
      <section className="mkt-panel">
        <div className="mkt-panel-head"><h2>Campaigns</h2></div>
        <div className="mkt-toolbar">
          <div className="mkt-tabs" role="tablist" aria-label="Campaign status">
            {[["", "All"], ["In progress", "Active"], ["To do", "Scheduled"], ["Done", "Completed"], ["In review", "In review"]].map(([value, label]) =>
              <button type="button" key={label} aria-current={status === value ? "page" : undefined} onClick={() => { setStatus(value); setPage(1); }}>{label} {value ? tasks.filter((task) => task.status === value).length : tasks.length}</button>)}
          </div>
          <SearchField value={query} placeholder="Search campaigns..." onChange={(value) => { setQuery(value); setPage(1); }} />
        </div>
        {rows.length ? <div className="mkt-table-wrap"><table className="mkt-table">
          <thead><tr><th>Campaign</th><th>Client</th><th>Status</th><th>Due</th><th>Progress</th><th></th></tr></thead>
          <tbody>{rows.map((task) => {
            const [label, tone, progress] = labels[task.status];
            return <tr key={task.id}>
              <td><div className="mkt-item"><span className="mkt-mark"><Megaphone aria-hidden="true" /></span><div><strong>{task.title}</strong><small>{projectOf(task)?.name ?? "No project"}</small></div></div></td>
              <td>{clientOf(task)?.name ?? "—"}</td>
              <td><span className="mkt-pill" data-tone={tone}>{label}</span></td>
              <td>{when(task)}</td>
              <td><div className="mkt-bar" data-tone={tone === "green" ? "green" : tone === "orange" ? "orange" : undefined}><i style={{ width: `${progress}%` }} /></div><small>{progress}%</small></td>
              <td><div className="mkt-actions"><button type="button" aria-label={`Edit ${task.title}`} onClick={() => setEditing(task)}><Pencil aria-hidden="true" /></button></div></td>
            </tr>;
          })}</tbody>
        </table></div> : <EmptyState title="No campaigns yet" text="Create a campaign to plan the work, dates, and progress." action={<MarketingCreate category="Campaign" label="Create campaign" />} />}
        <Pager page={current} pages={pages} total={filtered.length} size={pageSize} onPage={setPage} />
      </section>
      <aside className="mkt-side">
        <section className="mkt-panel">
          <h2>Upcoming campaigns</h2>
          {upcoming.length ? <ul className="mkt-insights">{upcoming.map((task) => {
            const [label, tone] = labels[task.status];
            return <li key={task.id}><Megaphone aria-hidden="true" /><div><strong>{task.title}</strong><p>{when(task)} · {clientOf(task)?.name ?? "No client"}</p><span className="mkt-pill" data-tone={tone}>{label}</span></div></li>;
          })}</ul> : <EmptyState title="Nothing scheduled" text="Campaigns with a due date show up here." />}
        </section>
        <section className="mkt-panel">
          <h2>Campaigns by client</h2>
          {tasks.length ? <>
            <div className="mkt-ring" style={{ background: `conic-gradient(${stops || "#e8eef6 0 100%"})` }}><span><strong>{tasks.length}</strong>Total</span></div>
            <ul className="mkt-legend">{groups.map(([name, count], index) => <li key={name}><i style={{ background: colors[index % colors.length] }} /><span>{name}</span><b>{count} ({Math.round(count / tasks.length * 100)}%)</b></li>)}</ul>
          </> : <EmptyState title="No mix yet" text="Client share appears after the first campaign." />}
        </section>
      </aside>
    </div>
    {editing && <RecordForm kind="task" task={editing} category="Campaign" close={() => setEditing(null)} />}
  </div>;
}
