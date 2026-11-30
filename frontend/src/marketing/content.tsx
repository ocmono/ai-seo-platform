"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Eye, FileText, Image, Megaphone, Pencil, PenLine, Search, Users } from "lucide-react";
import type { Task, TaskCategory } from "@contracts/workspace";
import { RecordForm } from "@/components/records";
import { Donut, EmptyState, MarketingCreate, PageIntro, Pager, SearchField, Stat, pageSize, shortName, useCategoryTasks, when } from "./shared";

const tabs: { href: string; label: string; icon: typeof FileText }[] = [
  { href: "/content", label: "Content", icon: FileText },
  { href: "/seo", label: "SEO", icon: Search },
  { href: "/creative", label: "Creative", icon: Image },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
];

const statuses = {
  "To do": ["Draft", "gray"],
  "In progress": ["Scheduled", "orange"],
  "In review": ["In Review", "purple"],
  Done: ["Published", "green"],
} as const;

const kinds = ["Blog Post", "Social Post", "Ad Copy", "Landing Page", "Infographic", "Email", "Video Script", "Content"] as const;

function kindOf(title: string) {
  const value = title.toLowerCase();
  if (value.includes("blog")) return "Blog Post";
  if (value.includes("social")) return "Social Post";
  if (value.includes("ad")) return "Ad Copy";
  if (value.includes("landing")) return "Landing Page";
  if (value.includes("infographic")) return "Infographic";
  if (value.includes("email") || value.includes("newsletter")) return "Email";
  if (value.includes("video")) return "Video Script";
  return "Content";
}

const tones: Record<string, string> = {
  "Blog Post": "purple", "Social Post": "blue", "Ad Copy": "orange", "Landing Page": "blue",
  Infographic: "green", Email: "purple", "Video Script": "orange", Content: "gray",
};

export function ContentBoard() {
  const { tasks, projects, clients, members, projectOf, clientOf, active } = useCategoryTasks("Content");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [client, setClient] = useState("");
  const [author, setAuthor] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Task | null>(null);
  const [draft, setDraft] = useState<TaskCategory | "">("");

  const counts = {
    Draft: tasks.filter((task) => task.status === "To do").length,
    "In Review": tasks.filter((task) => task.status === "In review").length,
    Scheduled: tasks.filter((task) => task.status === "In progress").length,
    Published: tasks.filter((task) => task.status === "Done").length,
  };
  const filtered = useMemo(() => tasks.filter((task) => {
    const project = projectOf(task);
    const owner = clientOf(task);
    const text = `${task.title} ${project?.name ?? ""} ${owner?.name ?? ""} ${task.assignee}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase()))
      && (!kind || kindOf(task.title) === kind)
      && (!status || task.status === status)
      && (!client || owner?.id === client)
      && (!author || task.assigneeId === author);
  }), [tasks, query, kind, status, client, author, projectOf, clientOf]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);

  function change(update: () => void) {
    update();
    setPage(1);
  }

  return <div className="mkt">
    <PageIntro icon={<PenLine aria-hidden="true" />} title="Marketing Content" description="Plan, create, review and publish all your marketing content in one place."
      action={<MarketingCreate category="Content" label="Create content" />} />
    <nav className="mkt-tabs" aria-label="Marketing">{tabs.map((tab) => {
      const Icon = tab.icon;
      return <Link key={tab.href} href={tab.href} aria-current={tab.href === "/content" ? "page" : undefined}><Icon aria-hidden="true" />{tab.label}</Link>;
    })}</nav>
    <div className="mkt-layout">
      <div className="mkt-main">
        <div className="mkt-stats">
          <Stat icon={<FileText aria-hidden="true" />} tone="blue" label="Drafts" value={counts.Draft} note="To do" />
          <Stat icon={<Users aria-hidden="true" />} tone="purple" label="In review" value={counts["In Review"]} note="Waiting on review" />
          <Stat icon={<PenLine aria-hidden="true" />} tone="orange" label="Scheduled" value={counts.Scheduled} note="In progress" />
          <Stat icon={<FileText aria-hidden="true" />} tone="green" label="Published" value={counts.Published} note="Done" />
        </div>
        <section className="mkt-panel">
          <div className="mkt-panel-head"><h2>Content ({tasks.length})</h2></div>
          <div className="mkt-toolbar">
            <SearchField value={query} placeholder="Search content by title, keyword, or client..." onChange={(value) => change(() => setQuery(value))} />
            <select aria-label="Type" value={kind} onChange={(event) => change(() => setKind(event.target.value))}>
              <option value="">All types</option>{kinds.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Status" value={status} onChange={(event) => change(() => setStatus(event.target.value))}>
              <option value="">All statuses</option>
              <option value="To do">Draft</option><option value="In review">In review</option>
              <option value="In progress">Scheduled</option><option value="Done">Published</option>
            </select>
          </div>
          {rows.length ? <div className="mkt-table-wrap"><table className="mkt-table">
            <thead><tr><th>Title</th><th>Type</th><th>Status</th><th>Author</th><th>Updated</th><th>Actions</th></tr></thead>
            <tbody>{rows.map((task) => {
              const [label, tone] = statuses[task.status];
              const type = kindOf(task.title);
              const project = projectOf(task);
              return <tr key={task.id}>
                <td><div className="mkt-item"><span className="mkt-mark">{task.title.slice(0, 1).toUpperCase()}</span>
                  <div><strong>{task.title}</strong><small>{clientOf(task)?.name ?? "No client"} / {project?.name ?? "No project"}</small></div></div></td>
                <td><span className="mkt-pill" data-tone={tones[type]}>{type}</span></td>
                <td><span className="mkt-pill" data-tone={tone}>{label}</span></td>
                <td>{shortName(task.assignee)}</td>
                <td>{when(task)}</td>
                <td><div className="mkt-actions">
                  <Link href={`/projects/${task.projectId}`} aria-label={`Open project for ${task.title}`}><Eye aria-hidden="true" /></Link>
                  {active.role !== "Viewer" && <button type="button" aria-label={`Edit ${task.title}`} onClick={() => setEditing(task)}><Pencil aria-hidden="true" /></button>}
                </div></td>
              </tr>;
            })}</tbody>
          </table></div> : <EmptyState title="No content yet" text="Create your first piece of marketing content." action={<MarketingCreate category="Content" label="Create content" />} />}
          <Pager page={current} pages={pages} total={filtered.length} size={pageSize} onPage={setPage} />
        </section>
      </div>
      <aside className="mkt-side">
        <section className="mkt-panel">
          <h2>Content progress</h2>
          <Donut caption="Content by status" parts={[
            { name: "Drafts", value: counts.Draft, color: "#2459d9" },
            { name: "In review", value: counts["In Review"], color: "#7a45c4" },
            { name: "Scheduled", value: counts.Scheduled, color: "#f59e0b" },
            { name: "Published", value: counts.Published, color: "#14b86a" },
          ]} />
        </section>
        {active.role !== "Viewer" && <section className="mkt-panel">
          <h2>Quick actions</h2>
          {(["Content", "SEO", "Creative", "Campaign"] as const).map((category) =>
            <button className="mkt-quick" type="button" key={category} disabled={!projects.length} onClick={() => setDraft(category)}>
              <PlusIcon />{category === "Content" ? "Create content" : category === "SEO" ? "Create SEO task" : category === "Creative" ? "Add creative" : "Create campaign"}
            </button>)}
        </section>}
        <section className="mkt-panel">
          <h2>Filters</h2>
          <div className="mkt-filters">
            <label>Client<select value={client} onChange={(event) => change(() => setClient(event.target.value))}><option value="">All clients</option>{clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label>Author<select value={author} onChange={(event) => change(() => setAuthor(event.target.value))}><option value="">All authors</option>{members.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          </div>
        </section>
      </aside>
    </div>
    {editing && <RecordForm kind="task" task={editing} category={editing.category} close={() => setEditing(null)} />}
    {draft && <RecordForm kind="task" category={draft} close={() => setDraft("")} />}
  </div>;
}

function PlusIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
