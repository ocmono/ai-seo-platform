import { Suspense } from "react";
import { ProjectDetail } from "@/clients/projects";

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page({ params }: PageProps<"/projects/[projectId]">) {
  return <Suspense fallback={<p role="status">Loading project…</p>}>
    {params.then(({ projectId }) => <ProjectDetail id={projectId} />)}
  </Suspense>;
}
