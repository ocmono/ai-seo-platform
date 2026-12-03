"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { displayDate, taskStatuses, type Task } from "@contracts/workspace";
import { Badge, Empty, Filter, NewRecord, options, PageHeading, RecordForm, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";
import { isOpenTask, isOverdueTask } from "./task-view";

export function TaskList({ tasks }: { tasks: Task[] }) {
  const { projects, active } = useWorkspace();
  const editable = active.role !== "Viewer";
  const [editing, setEditing] = useState<string>();
  const task = editable ? tasks.find((item) => item.id === editing) : undefined;
  return tasks.length ? <>
    <Table columns={["Task", "Assignee", "Due date", "Priority", "Status"]}>{tasks.map((item) => {
      const project = projects.find((candidate) => candidate.id === item.projectId);
      return <tr key={item.id}>
        <td>{editable ? <button className="text-button" onClick={() => setEditing(item.id)}>{item.title}</button> : <strong>{item.title}</strong>}
          {project && <Link className="row-sub" href={`/projects/${project.id}`}>{project.name}</Link>}</td>
        <td>{item.assignee || "Unassigned"}</td><td>{displayDate(item.due)}</td><td><Badge value={item.priority} /></td><td><Badge value={item.status} /></td>
      </tr>;
    })}</Table>
    {task && <RecordForm kind="task" task={task} close={() => setEditing(undefined)} />}
  </> : <Empty>No tasks to show.</Empty>;
}

export function Tasks() {
  const query = useSearchParams();
  const rawView = query.get("view");
  const taskId = query.get("task") ?? "";
  const view = rawView === "open" || rawView === "overdue" ? rawView : "";
  return <FilteredTasks key={`${view}:${taskId}`} view={view} taskId={taskId} />;
}

function FilteredTasks({ view, taskId }: { view: "" | "open" | "overdue"; taskId: string }) {
  const { clients, projects, tasks, members, organization } = useWorkspace();
  const today = useLocalDate(organization.region.timezone);
  const router = useRouter();
  const setView = (value: string) => router.replace(value ? `/tasks?view=${encodeURIComponent(value)}` : "/tasks", { scroll: false });
  const [client, setClient] = useState("");
  const [project, setProject] = useState("");
  const [status, setStatus] = useState("");
  const [assignee, setAssignee] = useState("");
  const scopedProjects = projects.filter((item) => !client || item.clientId === client);
  const results = tasks.filter((item) => (!taskId || item.id === taskId) && scopedProjects.some((candidate) => candidate.id === item.projectId) &&
    (!project || project === item.projectId) && (!status || status === item.status) &&
    (!assignee || (item.assigneeId || "unassigned") === assignee) &&
    (view === "open" ? isOpenTask(item) : view === "overdue" ? isOverdueTask(item, today) : true));
  return <><PageHeading title="Tasks" description="See assignments, deadlines, and progress across projects."
    action={projects.length > 0 && <NewRecord kind="task" />} />
    <section className="panel"><div className="filters">
      <Filter label="View" value={view} onChange={setView}
        items={[{ value: "open", label: "Open tasks" }, { value: "overdue", label: "Overdue tasks" }]} />
      <Filter label="Client" value={client} onChange={(value) => { setClient(value); setProject(""); }} items={clients.map((item) => ({ value: item.id, label: item.name }))} />
      <Filter label="Project" value={project} onChange={setProject} items={scopedProjects.map((item) => ({ value: item.id, label: item.name }))} />
      <Filter label="Status" value={status} onChange={setStatus} items={options(taskStatuses)} />
      <Filter label="Assignee" value={assignee} onChange={setAssignee} items={[...members.map((member) => ({ value: member.id, label: member.name })), { value: "unassigned", label: "Unassigned" }]} />
      {(client || project || status || assignee || view || taskId) && <button className="button secondary" onClick={() => { setClient(""); setProject(""); setStatus(""); setAssignee(""); setView(""); }}>Clear filters</button>}
    </div><TaskList tasks={results} /></section></>;
}
