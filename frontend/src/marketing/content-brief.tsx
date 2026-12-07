"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/lib/organization-context";
import { contentBriefStatus, createContentBrief } from "@/app/(workspace)/content/actions";

export function ContentBrief({ onClose }: { onClose: () => void }) {
  const { active, projects, scope } = useWorkspace();
  const router = useRouter();
  const [result, submit, pending] = useActionState(
    (_: Awaited<ReturnType<typeof createContentBrief>>, form: FormData) => createContentBrief(form), { error: "" },
  );
  const [progress, setProgress] = useState<{ jobId: string; result: Awaited<ReturnType<typeof contentBriefStatus>> }>();
  const jobId = result.jobId;
  useEffect(() => {
    const requestId = jobId;
    if (!requestId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      let current: Awaited<ReturnType<typeof contentBriefStatus>>;
      try { current = await contentBriefStatus(active.id, requestId); }
      catch { current = { error: "Unable to check the brief status. Checking again…" }; }
      if (cancelled) return;
      setProgress({ jobId: requestId, result: current });
      if (current.status === "Completed") router.refresh();
      else if (current.status !== "Failed") timer = setTimeout(poll, 2500);
    };
    void poll();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active.id, jobId, router]);
  if (active.role === "Viewer") return null;

  const current = progress?.jobId === jobId ? progress?.result : undefined;
  const working = Boolean(jobId && current?.status !== "Completed" && current?.status !== "Failed");
  return <section className="mkt-panel">
    <h2 id="content-brief-heading">Create SEO brief</h2>
    <p>Generate an audience, search intent, outline, and internal link suggestions using the client’s Knowledge Base. Saved as a draft Content task.</p>
    {projects.length ? <form className="stack-form engine-form" action={submit}>
      <input type="hidden" name="workspace" value={active.id} />
      <label>Project<select name="project" defaultValue={scope.projectId ?? (projects.length === 1 ? projects[0].id : "")} required>
        <option value="">Select a project</option>
        {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Topic<input name="topic" placeholder="Example: Appointment reminders for clinics" maxLength={100} required /></label>
      <div className="dialog-actions">
        <button className="button" disabled={pending || working}>{pending ? "Submitting…" : working ? current?.status === "Running" ? "Generating…" : "Queued…" : "Generate and save"}</button>
        <button className="button secondary" type="button" onClick={onClose}>Close</button>
      </div>
    </form> : <><p>Add a project before generating a brief.</p><div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Close</button></div></>}
    {result.error && <p className="error" role="alert">{result.error}</p>}
    {current?.error && <p className="error" role="alert">{current.error}</p>}
    {current?.status === "Completed" && <p role="status">Brief saved. <Link href={`/tasks?task=${jobId}`}>Open brief task</Link> · <Link href={`/content/article?workspace=${active.id}&task=${jobId}`}>Article draft</Link></p>}
  </section>;
}
