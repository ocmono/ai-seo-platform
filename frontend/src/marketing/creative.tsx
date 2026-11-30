"use client";

import { useMemo, useState } from "react";
import { Image as ImageIcon, LayoutGrid, List, Pencil } from "lucide-react";
import type { Task } from "@contracts/workspace";
import { RecordForm } from "@/components/records";
import { EmptyState, MarketingCreate, PageIntro, Pager, SearchField, Stat, pageSize, useCategoryTasks } from "./shared";

const art = ["#2459d9", "#7a45c4", "#0f9f6e", "#d97706", "#e11d48", "#0f766e"];

function toneOf(task: Task) {
  if (task.status === "Done") return ["Approved", "green"] as const;
  if (task.status === "In review" || task.status === "In progress") return ["In review", "orange"] as const;
  return ["Draft", "gray"] as const;
}

export function CreativeBoard() {
  const { tasks, clients, projectOf, clientOf } = useCategoryTasks("Creative");
  const [query, setQuery] = useState("");
  const [client, setClient] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Task | null>(null);
  const approved = tasks.filter((task) => task.status === "Done").length;
  const review = tasks.filter((task) => task.status === "In review" || task.status === "In progress").length;
  const drafts = tasks.filter((task) => task.status === "To do").length;
  const filtered = useMemo(() => {
    const rows = tasks.filter((task) => {
      const owner = clientOf(task);
      const text = `${task.title} ${projectOf(task)?.name ?? ""} ${owner?.name ?? ""}`.toLowerCase();
      const stage = task.status === "Done" ? "approved" : task.status === "To do" ? "draft" : "review";
      return (!query || text.includes(query.toLowerCase())) && (!client || owner?.id === client) && (!status || stage === status);
    });
    return rows.sort((a, b) => sort === "name" ? a.title.localeCompare(b.title) : (b.due || "").localeCompare(a.due || ""));
  }, [tasks, query, client, status, sort, clientOf, projectOf]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);

  return <div className="mkt">
    <PageIntro icon={<ImageIcon aria-hidden="true" />} title="Creative" description="Organize and manage your brand assets and creative work."
      action={<MarketingCreate category="Creative" label="Upload creative" />} />
    <div className="mkt-stats">
      <Stat icon={<ImageIcon aria-hidden="true" />} tone="blue" label="Total assets" value={tasks.length} note="Creative tasks" />
      <Stat icon={<Pencil aria-hidden="true" />} tone="orange" label="In review" value={review} note="In progress or review" />
      <Stat icon={<ImageIcon aria-hidden="true" />} tone="green" label="Approved" value={approved} note="Marked done" />
      <Stat icon={<LayoutGrid aria-hidden="true" />} tone="purple" label="Drafts" value={drafts} note="Not started" />
    </div>
    <section className="mkt-panel">
      <div className="mkt-panel-head"><h2>Asset library</h2></div>
      <div className="mkt-toolbar">
        <SearchField value={query} placeholder="Search assets by name, tag, or project..." onChange={(value) => { setQuery(value); setPage(1); }} />
        <select aria-label="Client" value={client} onChange={(event) => { setClient(event.target.value); setPage(1); }}>
          <option value="">All clients</option>{clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option><option value="draft">Draft</option><option value="review">In review</option><option value="approved">Approved</option>
        </select>
        <div className="mkt-actions" role="group" aria-label="Layout">
          <button type="button" aria-pressed={layout === "grid"} aria-label="Grid" onClick={() => setLayout("grid")}><LayoutGrid aria-hidden="true" /></button>
          <button type="button" aria-pressed={layout === "list"} aria-label="List" onClick={() => setLayout("list")}><List aria-hidden="true" /></button>
        </div>
        <select aria-label="Sort" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="newest">Sort: Newest</option><option value="name">Sort: Name</option>
        </select>
      </div>
      {!rows.length && <EmptyState title="No creative yet" text="Add a creative task to start the asset library." action={<MarketingCreate category="Creative" label="Upload creative" />} />}
      {rows.length > 0 && layout === "grid" && <div className="mkt-cards">{rows.map((task, index) => {
        const [label, tone] = toneOf(task);
        return <article className="mkt-card" key={task.id}>
          <div className="mkt-card-art" style={{ background: art[index % art.length] }}><ImageIcon aria-hidden="true" /></div>
          <div>
            <h3>{task.title}</h3>
            <small>{clientOf(task)?.name ?? "No client"} / {projectOf(task)?.name ?? "No project"}</small>
            <span className="mkt-pill" data-tone={tone}>{label}</span>
            <button className="text-button" type="button" onClick={() => setEditing(task)}>Edit</button>
          </div>
        </article>;
      })}</div>}
      {rows.length > 0 && layout === "list" && <div className="mkt-table-wrap"><table className="mkt-table">
        <thead><tr><th>Asset</th><th>Client</th><th>Status</th><th></th></tr></thead>
        <tbody>{rows.map((task) => {
          const [label, tone] = toneOf(task);
          return <tr key={task.id}><td>{task.title}</td><td>{clientOf(task)?.name ?? "—"}</td><td><span className="mkt-pill" data-tone={tone}>{label}</span></td>
            <td><button className="text-button" type="button" onClick={() => setEditing(task)}>Edit</button></td></tr>;
        })}</tbody>
      </table></div>}
      <Pager page={current} pages={pages} total={filtered.length} size={pageSize} onPage={setPage} />
    </section>
    {editing && <RecordForm kind="task" task={editing} category="Creative" close={() => setEditing(null)} />}
  </div>;
}
