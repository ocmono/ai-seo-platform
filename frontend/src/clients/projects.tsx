"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { projectStatuses, type Project } from "@contracts/workspace";
import { deleteProject } from "@/app/(workspace)/actions";
import { Badge, Empty, Filter, NewRecord, options, PageHeading, RecordForm, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { TaskList } from "@/tasks/tasks";

export function ProjectList({ projects }: { projects: Project[] }) {
  const { active, clients } = useWorkspace();
  const canWrite = active.role !== "Viewer";
  const columns = ["Project", "Client", "Target URL", "Status"];
  if (canWrite) columns.push("Actions");
  return projects.length ? <Table columns={columns}>{projects.map((item) => <tr key={item.id}>
    <td><Link href={`/projects/${item.id}`}>{item.name}</Link></td>
    <td>{clients.find((client) => client.id === item.clientId)?.name}</td><td>{item.url || "—"}</td><td><Badge value={item.status} /></td>
    {canWrite && <td><ProjectActions project={item} /></td>}
  </tr>)}</Table> : <Empty>No projects to show.</Empty>;
}

function ProjectActions({ project, backToProjects = false }: { project: Project; backToProjects?: boolean }) {
  const { active } = useWorkspace();
  const router = useRouter();
  const headingId = useId();
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (active.role === "Viewer") return null;

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const form = new FormData();
    form.set("workspace", active.id);
    form.set("id", project.id);
    try {
      const result = await deleteProject(form);
      if (result.error) {
        setError(result.error);
      } else {
        setMode(null);
        if (backToProjects) router.replace("/projects");
      }
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <div className="button-group">
    <button className="button secondary" aria-label={`Edit ${project.name}`} onClick={() => setMode("edit")}>Edit</button>
    <button className="button secondary delete-button" aria-label={`Delete ${project.name}`}
      onClick={() => { setError(""); setMode("delete"); }}>Delete</button>
    {mode === "edit" && <RecordForm kind="project" project={project} close={() => setMode(null)} />}
    {mode === "delete" && <dialog className="dialog" aria-labelledby={headingId}
      ref={(element) => { if (element && !element.open) element.showModal(); }}
      onCancel={(event) => { event.preventDefault(); if (!pending) setMode(null); }}>
      <form onSubmit={remove}>
        <h2 id={headingId}>Delete project?</h2>
        <p>This permanently deletes <strong>{project.name}</strong> and all tasks linked to it.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button secondary" type="button" disabled={pending} onClick={() => setMode(null)}>Cancel</button>
          <button className="button danger" type="submit" disabled={pending}>{pending ? "Deleting…" : "Delete project"}</button>
        </div>
      </form>
    </dialog>}
  </div>;
}

export function Projects() {
  const { clients, projects } = useWorkspace();
  const [client, setClient] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = projectStatuses.find((value) => value === searchParams.get("status")) ?? "";
  const setStatus = (value: string) => router.replace(value ? `/projects?status=${encodeURIComponent(value)}` : "/projects", { scroll: false });
  return <><PageHeading title="Projects" description="Track marketing work across your clients." action={<NewRecord kind="project" />} />
    <section className="panel"><div className="filters">
      <Filter label="Client" value={client} onChange={setClient} items={clients.map((item) => ({ value: item.id, label: item.name }))} />
      <Filter label="Status" value={status} onChange={setStatus} items={options(projectStatuses)} />
      {(client || status) && <button className="button secondary" onClick={() => { setClient(""); setStatus(""); }}>Clear filters</button>}
    </div><ProjectList projects={projects.filter((item) => (!client || item.clientId === client) && (!status || item.status === status))} /></section></>;
}

export function ProjectDetail({ id }: { id: string }) {
  const { projects, clients, tasks } = useWorkspace();
  const project = projects.find((item) => item.id === id);
  if (!project) return <Empty>Project unavailable. <Link href="/projects">Back to projects</Link></Empty>;
  const client = clients.find((item) => item.id === project.clientId);
  return <>{client && <Link className="back-link" href={`/clients/${client.id}`}>← {client.name}</Link>}
    <PageHeading title={project.name} description={project.url || "Project workspace"} action={<div className="button-group project-heading-actions">
      <ProjectActions project={project} backToProjects />
      <NewRecord kind="task" projectId={id} />
    </div>} />
    <section className="panel"><div className="panel-header"><h2>Project tasks</h2><Badge value={project.status} /></div><TaskList tasks={tasks.filter((item) => item.projectId === id)} /></section></>;
}
