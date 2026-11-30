"use client";

import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { displayDate, type Task, type TaskCategory } from "@contracts/workspace";
import { RecordForm } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import "./marketing.css";

export function useCategoryTasks(category: TaskCategory) {
  const data = useWorkspace();
  const tasks = data.tasks.filter((task) => task.category === category);
  const projectOf = (task: Task) => data.projects.find((project) => project.id === task.projectId);
  const clientOf = (task: Task) => data.clients.find((client) => client.id === projectOf(task)?.clientId);
  return { ...data, tasks, projectOf, clientOf };
}

export function PageIntro({ icon, title, description, action }: {
  icon: ReactNode; title: string; description: string; action?: ReactNode;
}) {
  return <header className="mkt-head">
    <div className="mkt-title"><span className="mkt-title-icon">{icon}</span><div><h1>{title}</h1><p>{description}</p></div></div>
    {action}
  </header>;
}

export function MarketingCreate({ category, label }: { category: TaskCategory; label: string }) {
  const [open, setOpen] = useState(false);
  const { active, projects } = useWorkspace();
  if (active.role === "Viewer") return null;
  return <>
    <button className="button mkt-create" type="button" disabled={!projects.length} onClick={() => setOpen(true)}>
      <Plus aria-hidden="true" />{label}
    </button>
    {!projects.length && <p className="mkt-hint"><Link href="/projects">Create a project</Link> before adding work.</p>}
    {open && <RecordForm kind="task" category={category} close={() => setOpen(false)} />}
  </>;
}

export function Stat({ icon, label, value, note, tone }: {
  icon: ReactNode; label: string; value: number | string; note: string; tone: string;
}) {
  return <article className="mkt-stat">
    <span className="mkt-stat-icon" data-tone={tone}>{icon}</span>
    <div><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
  </article>;
}

export function Donut({ parts, caption }: { parts: { name: string; value: number; color: string }[]; caption: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  let cursor = 0;
  const arcs = parts.filter((part) => part.value > 0).map((part) => {
    const length = (part.value / total) * circumference;
    const arc = { ...part, length, offset: cursor };
    cursor += length;
    return arc;
  });
  return <div className="mkt-donut-block">
    <div className="mkt-donut-wrap">
      <svg viewBox="0 0 100 100" role="img" aria-label={caption}>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#e8eef6" strokeWidth="12" />
        {arcs.map((arc) => <circle key={arc.name} cx="50" cy="50" r={radius} fill="none" stroke={arc.color} strokeWidth="12"
          strokeDasharray={`${arc.length} ${circumference - arc.length}`} strokeDashoffset={-arc.offset} transform="rotate(-90 50 50)" />)}
      </svg>
      <strong>{total}</strong>
    </div>
    <ul>{parts.map((part) => <li key={part.name}>
      <i style={{ background: part.color }} /><span>{part.name}</span>
      <b>{part.value} <small>({total ? Math.round(part.value / total * 100) : 0}%)</small></b>
    </li>)}</ul>
  </div>;
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="mkt-search"><Search aria-hidden="true" />
    <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return <div className="mkt-empty"><strong>{title}</strong><p>{text}</p>{action}</div>;
}

export function Pager({ page, pages, total, size, onPage }: {
  page: number; pages: number; total: number; size: number; onPage: (page: number) => void;
}) {
  const start = total ? (page - 1) * size + 1 : 0;
  const end = Math.min(page * size, total);
  return <div className="mkt-pager">
    <span>Showing {start}–{end} of {total}</span>
    {pages > 1 && <div>
      <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button>
      {Array.from({ length: pages }, (_, index) => index + 1).slice(0, 6).map((number) =>
        <button type="button" key={number} data-current={number === page} onClick={() => onPage(number)}>{number}</button>)}
      <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>}
  </div>;
}

export function shortName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Unassigned";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].slice(0, 1).toUpperCase()}.`;
}

export function when(task: Task) {
  return task.due ? displayDate(task.due) : "No due date";
}

export const pageSize = 7;
