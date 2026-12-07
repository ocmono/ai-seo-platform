"use client";

import { useActionState } from "react";
import { queueSeoFixVerification } from "@/app/(workspace)/seo/actions";
import type { EngineResult } from "@contracts/engines";

export function VerifySeoFix({ workspace, task, busy, done }: { workspace: string; task: string; busy: boolean; done: boolean }) {
  const [result, submit, pending] = useActionState(
    (_: EngineResult, data: FormData) => queueSeoFixVerification(data), { error: "" },
  );
  return <form action={submit}>
    <input type="hidden" name="workspace" value={workspace} />
    <input type="hidden" name="task" value={task} />
    <button className="button" disabled={!done || pending || busy}>{pending ? "Queueing…" : busy ? "Verification in progress" : "Verify fix"}</button>
    {result.error && <p className="error" role="alert">{result.error}</p>}
  </form>;
}
