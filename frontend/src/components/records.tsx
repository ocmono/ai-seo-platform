"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { clientStatuses, contentTypes, priorities, projectStatuses, taskCategories, taskStatuses, type Client, type ContentType, type Project, type Task, type TaskCategory } from "@contracts/workspace";
import { saveRecord } from "@/app/(workspace)/actions";
import { useWorkspace } from "@/lib/organization-context";

export function PageHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function Badge({ value }: { value: string }) {
  return <span className="status" data-value={value}><span aria-hidden="true" />{value}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

function Select({ name, label, options, initial, required }: {
  name: string; label: string; options: { value: string; label: string }[]; initial?: string; required?: boolean;
}) {
  return <label>{label}<select name={name} defaultValue={initial} required={required}>
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select></label>;
}

export const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
type Kind = "client" | "project" | "task";

export function RecordForm({ kind, clientId, projectId, project, client, task, category, contentType, due, close }: {
  kind: Kind; clientId?: string; projectId?: string; project?: Project; client?: Client; task?: Task; category?: TaskCategory; contentType?: ContentType; due?: string; close: () => void;
}) {
  const data = useWorkspace();
  const [error, setError] = useState("");

  const [pending, setPending] = useState(false);

  const editing = Boolean(task ?? project ?? client);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("workspace", data.active.id);
    form.set("kind", kind);
    const existing = task ?? project ?? client;
    if (existing) form.set("id", existing.id);
    setPending(true);
    setError("");
    try {
      const result = await saveRecord(form);
      if (result.error) setError(result.error);
      else close();
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <dialog className="dialog" ref={(element) => { if (element && !element.open) element.showModal(); }}
    aria-labelledby="record-heading" onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}>
    <form onSubmit={submit}>
      <h2 id="record-heading">{editing ? `Edit ${kind}` : contentType ? `New ${contentType.toLowerCase()}` : category === "Meeting" ? "Add event" : category === "Content" ? "Create content plan" : `New ${kind}`}</h2>
      <label>{kind === "task" ? "Title" : "Name"}<input name="name" required maxLength={120} defaultValue={task?.title ?? project?.name ?? client?.name} /></label>
      {kind === "project" && <Select name="client" label="Client" initial={project?.clientId ?? clientId ?? ""} required
        options={[{ value: "", label: "Select a client" }, ...data.clients.filter((item) => (!clientId || item.id === clientId)
          && (item.status !== "Archived" || item.id === project?.clientId)).map((item) => ({ value: item.id, label: item.name }))]} />}
      {kind === "task" && <Select name="project" label="Project" initial={projectId ?? task?.projectId ?? ""} required
        options={[{ value: "", label: "Select a project" }, ...data.projects.filter((item) => !projectId || item.id === projectId).map((item) => ({
          value: item.id, label: `${item.name} · ${data.clients.find((client) => client.id === item.clientId)?.name ?? ""}`,
        }))]} />}
      {kind !== "task" && <label>{kind === "client" ? "Website" : "Target URL"}<input name="url" type="url" maxLength={2048} placeholder="https://example.com" defaultValue={project?.url ?? client?.website} /></label>}
      {kind === "task" && <>
        {(contentType || task?.category === "Content") && <Select name="contentType" label="Content type" initial={task?.contentType ?? contentType ?? ""}
          options={[{ value: "", label: "Unspecified" }, ...options(contentTypes)]} />}
        <label>Description<textarea name="description" maxLength={4000} rows={3} defaultValue={task?.description} /></label>
        <div className="form-grid">
          <Select name="assignee" label="Assignee" initial={task?.assigneeId} options={[{value:"", label:"Unassigned"}, ...data.members.map((member) => ({ value: member.id, label: member.name }))]} />
          <label>Due date<input name="due" type="date" defaultValue={task?.due ?? due} required={Boolean(due)} /></label>
          <Select name="category" label="Type" options={options(taskCategories)} initial={task?.category ?? category} />
          <Select name="priority" label="Priority" options={options(priorities)} initial={task?.priority ?? "Medium"} />
          <Select name="status" label="Status" options={options(taskStatuses)} initial={task?.status} />
        </div>
      </>}
      {kind !== "task" && <Select name="status" label="Status" options={options(kind === "client" ? clientStatuses : projectStatuses)} initial={project?.status ?? client?.status} />}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="button secondary" type="button" disabled={pending} onClick={close}>Cancel</button><button className="button" type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : category === "Meeting" ? "Add event" : category === "Content" ? "Create content plan" : `Create ${kind}`}</button></div>
    </form>
  </dialog>;
}

export function NewRecord({ kind, clientId, projectId, label, className = "button" }: {
  kind: Kind; clientId?: string; projectId?: string; label?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { active } = useWorkspace();
  if (active.role === "Viewer") return null;
  return <><button className={className} onClick={() => setOpen(true)}><span aria-hidden="true">＋</span> {label ?? `New ${kind}`}</button>
    {open && <RecordForm kind={kind} clientId={clientId} projectId={projectId} close={() => setOpen(false)} />}</>;
}

export function Filter({ label, value, onChange, items }: { label: string; value: string; onChange: (value: string) => void; items: { value: string; label: string }[] }) {
  return <label className="filter-label">{label}<select value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">All</option>{items.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
  </select></label>;
}

export function Table({ columns, children }: { columns: string[]; children: ReactNode }) {
  return <div className="table-scroll"><table><thead><tr>{columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
