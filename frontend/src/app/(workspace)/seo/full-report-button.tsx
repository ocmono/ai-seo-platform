"use client";

import { useState, type FormEvent } from "react";
import { dispatchSeoAction } from "./actions";

export function FullSeoReportButton({ workspace, projectId, projectName, busy }: {
  workspace: string; projectId: string; projectName: string; busy: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      form.set("intent", "full-audit");
      const result = await dispatchSeoAction(form);
      if (result.error) setError(result.error);
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit}>
    <input type="hidden" name="workspace" value={workspace} />
    <input type="hidden" name="project" value={projectId} />
    <button className="button" type="submit" disabled={pending || busy}>{pending ? "Starting…" : busy ? "Audit in progress" : `Run full SEO for ${projectName}`}</button>
    {error && <p className="error" role="alert">{error}</p>}
  </form>;
}
