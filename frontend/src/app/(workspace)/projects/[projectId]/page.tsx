import { Suspense } from "react";
import { ProjectDetail } from "@/clients/projects";

export default function Page({ params }: PageProps<"/projects/[projectId]">) {
  return <Suspense fallback={<p role="status">Loading project…</p>}>
    {params.then(({ projectId }) => <ProjectDetail id={projectId} />)}
  </Suspense>;
}
