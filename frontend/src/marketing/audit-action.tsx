"use client";

import { useActionState } from "react";
import { createRecommendationTask, queueClaudeAnalysis } from "@/app/(workspace)/seo/actions";

export function AuditAction({ workspace, audit, recommendation, choices }: {
  workspace: string; audit: string; recommendation?: number; choices?: { id: string; label: string }[];
}) {
  const action = recommendation === undefined ? queueClaudeAnalysis : createRecommendationTask;
  const [result, submit, pending] = useActionState((_: { error: string; message?: string }, form: FormData) => action(form), { error: "" });
  return <form action={submit}>
    <input type="hidden" name="workspace" value={workspace} />
    {choices ? <label>Completed PageSpeed audit<select name="audit" defaultValue={audit}>
      {choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </select></label> : <input type="hidden" name="audit" value={audit} />}
    {recommendation !== undefined && <input type="hidden" name="recommendation" value={recommendation} />}
    <button className="button secondary" disabled={pending}>{pending ? "Submitting…" : recommendation === undefined ? "Analyze with Claude" : "Create SEO task"}</button>
    {result.error ? <p className="error" role="alert">{result.error}</p> : result.message && <p role="status">{result.message}</p>}
  </form>;
}
