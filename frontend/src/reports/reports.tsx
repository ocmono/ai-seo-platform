"use client";

import Link from "next/link";
import { PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";

export function Reports() {
  const { projects, tasks } = useWorkspace();
  return <><PageHeading title="Reports" description="Review task completion by project." />
    <section className="panel"><div className="panel-header"><h2>Project progress</h2></div>
      <div className="progress-list">{projects.map((project) => {
        const assigned = tasks.filter((item) => item.projectId === project.id);
        const done = assigned.filter((item) => item.status === "Done").length;
        return <div key={project.id}><div className="progress-label"><Link href={`/projects/${project.id}`}>{project.name}</Link><strong>{done} of {assigned.length} done</strong></div>
          <progress aria-label={project.name} value={done} max={assigned.length || 1} /></div>;
      })}</div></section></>;
}
