"use client";

import Link from "next/link";
import { useState } from "react";
import { projectStatuses, type Project } from "@contracts/workspace";
import { Badge, Empty, Filter, NewRecord, options, PageHeading, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { TaskList } from "@/tasks/tasks";

export function ProjectList({ projects }: { projects: Project[] }) {
  const { clients } = useWorkspace();
  return projects.length ? <Table columns={["Project", "Client", "Target URL", "Status"]}>{projects.map((item) => <tr key={item.id}>
    <td><Link href={`/projects/${item.id}`}>{item.name}</Link></td>
    <td>{clients.find((client) => client.id === item.clientId)?.name}</td><td>{item.url || "—"}</td><td><Badge value={item.status} /></td>
  </tr>)}</Table> : <Empty>No projects to show.</Empty>;
}

export function Projects() {
  const { clients, projects } = useWorkspace();
  const [client, setClient] = useState("");
  const [status, setStatus] = useState("");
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
    <PageHeading title={project.name} description={project.url || "Project workspace"} action={<NewRecord kind="task" projectId={id} />} />
    <section className="panel"><div className="panel-header"><h2>Project tasks</h2><Badge value={project.status} /></div><TaskList tasks={tasks.filter((item) => item.projectId === id)} /></section></>;
}
