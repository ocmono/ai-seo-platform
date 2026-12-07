"use client";

import { useActionState } from "react";
import { createFindingTask, createRecommendationTask, dispatchSeoAction } from "@/app/(workspace)/seo/actions";
import { useWorkspace } from "@/lib/organization-context";

export function FindingTaskAction({ workspace, audit, finding }: { workspace: string; audit: string; finding: string }) {
  const { members } = useWorkspace();
  const [result, submit, pending] = useActionState(
    (_: { error: string; message?: string }, form: FormData) => createFindingTask(form), { error: "" },
  );

  return <details>
    <summary>Create task</summary>
    <form className="stack-form" action={submit}>
      <input type="hidden" name="workspace" value={workspace} />
      <input type="hidden" name="audit" value={audit} />
      <input type="hidden" name="finding" value={finding} />
      <label>Assignee<select name="assignee">
        <option value="">Unassigned</option>
        {members.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Due date<input name="due" type="date" /></label>
      <div><button className="button secondary" disabled={pending}>{pending ? "Creating…" : "Create SEO task"}</button></div>
      {result.error && <p className="error" role="alert">{result.error}</p>}
    </form>
  </details>;
}

export function AuditAction({ workspace, audit, recommendation, choices }: {
  workspace: string; audit: string; recommendation?: number; choices?: { id: string; label: string }[];
}) {
  const action = recommendation === undefined ? dispatchSeoAction : createRecommendationTask;
  const [result, submit, pending] = useActionState((_: { error: string; message?: string }, form: FormData) => action(form), { error: "" });
  return <form action={submit}>
    <input type="hidden" name="workspace" value={workspace} />
    {recommendation === undefined && <input type="hidden" name="intent" value="recommendations" />}
    {choices ? <label>Completed PageSpeed audit<select name="audit" defaultValue={audit}>
      {choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </select></label> : <input type="hidden" name="audit" value={audit} />}
    {recommendation !== undefined && <input type="hidden" name="recommendation" value={recommendation} />}
    <button className="button secondary" disabled={pending}>{pending ? "Submitting…" : recommendation === undefined ? "Analyze with Claude" : "Create SEO task"}</button>
    {result.error ? <p className="error" role="alert">{result.error}</p> : result.message && <p role="status">{result.message}</p>}
  </form>;
}
