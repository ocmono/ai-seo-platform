"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { ChevronDown, FileText, Image, Megaphone, PenLine, Plus, Search } from "lucide-react";
import { contentTypes, displayDate, type ContentType, type Task } from "@contracts/workspace";
import { RecordForm } from "@/components/records";
import { ContentBrief } from "./content-brief";
import { EmptyState, PageIntro, Pager, SearchField, pageSize, useCategoryTasks } from "./shared";

const tabs = [
  { href: "/content", label: "Content", icon: FileText },
  { href: "/seo", label: "SEO", icon: Search },
  { href: "/creative", label: "Creative", icon: Image },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
];

export type ContentArticleSummary = { topic: string; status: string | null; sent: boolean; title?: string; words: number | null };
const stages = [
  { label: "Drafts", note: "Being written", statuses: ["SEO brief ready", "Queued", "Generating", "Draft", "Failed", "Changes requested", "In progress"] },
  { label: "In review", note: "Waiting for a decision", statuses: ["In review"] },
  { label: "Scheduled", note: "Awaiting publication", statuses: ["Scheduled"] },
  { label: "Published", note: "Live content", statuses: ["Published"] },
];

function workflowStatus(task: Task, article?: ContentArticleSummary) {
  if (article) return article.sent ? "Sent to WordPress" : article.status ?? "SEO brief ready";
  if (task.status === "To do") return "Draft";
  return task.status === "Done" ? "Task complete" : task.status;
}

export function ContentBoard({ myReviews, articles }: { myReviews?: ReactNode; articles: Record<string, ContentArticleSummary> }) {
  const { tasks, projects, clients, members, projectOf, clientOf, active } = useCategoryTasks("Content");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [client, setClient] = useState("");
  const [assignee, setAssignee] = useState("");
  const [sort, setSort] = useState("title");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState<ContentType | "brief" | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const writable = active.role !== "Viewer";
  const entries = tasks.map((task) => {
    const article = articles[task.id];
    return { task, article, title: article?.title ?? (article ? task.title.replace(/^SEO brief: /, "") : task.title),
      kind: article ? article.status ? "Blog article" : "SEO brief" : task.contentType ?? "Unspecified",
      status: workflowStatus(task, article), client: clientOf(task), project: projectOf(task) };
  });
  const statuses = [...new Set(entries.map((entry) => entry.status))].sort();
  const stage = stages.find(({ label }) => status === label);
  const filtered = entries.filter((entry) =>
    (!query || [entry.title, entry.article?.topic, entry.client?.name, entry.project?.name].some((value) => value?.toLowerCase().includes(query.trim().toLowerCase()))) &&
    (!kind || entry.kind === kind) &&
    (!status || (stage ? stage.statuses.includes(entry.status) : entry.status === status)) &&
    (!client || entry.client?.id === client) &&
    (!assignee || (assignee === "unassigned" ? !entry.task.assigneeId : entry.task.assigneeId === assignee)),
  ).sort((a, b) => (sort === "due" ? (a.task.due || "9999").localeCompare(b.task.due || "9999") : 0) || a.title.localeCompare(b.title));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);

  function change(update: () => void) {
    update();
    setPage(1);
  }

  function create(type: ContentType | "brief") {
    if (menu.current) menu.current.open = false;
    setCreating(type);
  }

  return <div className="mkt content-list">
    <PageIntro icon={<PenLine aria-hidden="true" />} title="Marketing Content" description="Manage content briefs, drafts, and reviews across your projects."
      action={writable && (projects.length ? <details className="content-create" ref={menu}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
        onKeyDown={(event) => { if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}>
        <summary className="button"><Plus size={16} /> New content <ChevronDown size={15} /></summary>
        <div>{(["brief", ...contentTypes] as const).map((type) => <button key={type} type="button" onClick={() => create(type)}>{type === "brief" ? "SEO brief with Claude" : type}</button>)}</div>
      </details> : <Link href="/projects">Create a project</Link>)} />
    <nav className="content-tabs" aria-label="Marketing">{tabs.map(({ href, label, icon: Icon }) =>
      <Link key={href} href={href} aria-current={href === "/content" ? "page" : undefined}><Icon size={16} aria-hidden="true" />{label}</Link>
    )}</nav>
    <div className="mkt-stats">
      {stages.map(({ label, note, statuses: matches }) => <button type="button" className="mkt-stat content-stat" key={label} aria-pressed={status === label}
        onClick={() => change(() => setStatus(status === label ? "" : label))}>
        <span>{label}</span><strong>{entries.filter((entry) => matches.includes(entry.status)).length}</strong><small>{note}</small>
      </button>)}
    </div>
    <div className="mkt-layout">
      <section className="mkt-panel">
        <div className="mkt-panel-head"><h2>Content ({filtered.length})</h2></div>
        <div className="mkt-toolbar">
          <SearchField value={query} placeholder="Search title, keyword, or project…" onChange={(value) => change(() => setQuery(value))} />
          <select aria-label="Content type" value={kind} onChange={(event) => change(() => setKind(event.target.value))}>
            <option value="">All types</option>{["SEO brief", ...contentTypes, "Unspecified"].map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Content status" value={status} onChange={(event) => change(() => setStatus(event.target.value))}>
            <option value="">All statuses</option>{stage && !statuses.includes(stage.label) && <option>{stage.label}</option>}
            {statuses.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Assignee" value={assignee} onChange={(event) => change(() => setAssignee(event.target.value))}>
            <option value="">All assignees</option><option value="unassigned">Unassigned</option>{members.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
          </select>
          <select aria-label="Sort content" value={sort} onChange={(event) => change(() => setSort(event.target.value))}>
            <option value="title">Title A–Z</option><option value="due">Due date</option>
          </select>
        </div>
        {rows.length ? <div className="mkt-table-wrap"><table className="mkt-table content-table">
          <thead><tr>{["Title", "Type", "Status", "Target keyword", "Words", "Assignee", "Due date", "Planned publish", "Actions"].map((heading) => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
          <tbody>{rows.map((entry) => {
            const { task, article } = entry;
            const href = article ? `/content/article?workspace=${active.id}&task=${task.id}` : `/tasks?task=${task.id}`;
            const tone = entry.status === "In review" ? "purple" : ["Approved", "Sent to WordPress"].includes(entry.status) ? "green" : entry.status === "Changes requested" ? "orange" : "gray";
            return <tr key={task.id}>
              <td><div className="mkt-item"><span className="mkt-mark"><FileText size={16} aria-hidden="true" /></span>
                <div><strong>{entry.title}</strong><small>{[entry.client?.name, entry.project?.name].filter(Boolean).join(" / ")}</small></div>
              </div></td>
              <td>{entry.kind}</td>
              <td><span className="mkt-pill" data-tone={tone}>{entry.status}</span></td>
              <td>{article?.topic ?? "—"}</td>
              <td>{article?.words?.toLocaleString("en") ?? "—"}</td>
              <td>{task.assignee || (writable ? <button className="content-text-button" type="button" onClick={() => setEditing(task)}>Assign</button> : "Unassigned")}</td>
              <td>{task.due ? displayDate(task.due) : writable ? <button className="content-text-button" type="button" onClick={() => setEditing(task)}>Set date</button> : "—"}</td>
              <td>{displayDate(task.plannedPublishDate ?? "")}</td>
              <td>{article || !writable
                ? <Link className="button secondary content-open" href={href} aria-label={`Open ${entry.title}`}>Open</Link>
                : <button className="button secondary content-open" type="button" aria-label={`Open ${entry.title}`} onClick={() => setEditing(task)}>Open</button>}</td>
            </tr>;
          })}</tbody>
        </table></div> : <EmptyState title={entries.length ? "No matching content" : "No content yet"}
          text={entries.length ? "Try a different search or clear a filter." : writable ? "Use New content to start a brief or create a content plan." : "Content will appear here when it’s added."} />}
        <Pager page={current} pages={pages} total={filtered.length} size={pageSize} onPage={setPage} />
      </section>
      <aside className="mkt-side">
        {myReviews}
        {clients.length > 1 && <section className="mkt-panel"><h2>Client filter</h2>
          <label className="mkt-filters"><select aria-label="Client" value={client} onChange={(event) => change(() => setClient(event.target.value))}>
            <option value="">All clients</option>{clients.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
        </section>}
      </aside>
    </div>
    {editing && <RecordForm kind="task" task={editing} category="Content" close={() => setEditing(null)} />}
    {creating === "brief" && <dialog className="dialog content-brief-dialog" aria-labelledby="content-brief-heading"
      ref={(element) => { if (element && !element.open) element.showModal(); }} onCancel={() => setCreating(null)}>
      <ContentBrief onClose={() => setCreating(null)} />
    </dialog>}
    {creating && creating !== "brief" && <RecordForm kind="task" category="Content" contentType={creating} close={() => setCreating(null)} />}
  </div>;
}
