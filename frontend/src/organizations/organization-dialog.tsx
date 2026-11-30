"use client";

import { useRef, useState, type FormEvent } from "react";
import { completeAccountStep } from "@/app/account-actions";
import { OrganizationFields } from "./organization-fields";

export function OrganizationDialog({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("mode", "onboarding");
    setPending(true);
    setError("");
    try {
      const result = await completeAccountStep(form);
      if (result.error) setError(result.error);
      else window.location.replace("/dashboard");
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <dialog className="dialog" aria-labelledby="organization-dialog-heading" onClose={onClose}
    onCancel={(event) => { if (pending) event.preventDefault(); }}
    ref={(element) => {
      dialog.current = element;
      if (element && !element.open) element.showModal();
    }}>
    <form method="post" onSubmit={submit}>
      <h2 id="organization-dialog-heading">Create organization</h2>
      <OrganizationFields requestId={requestId} additional />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="button secondary" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
        <button className="button" disabled={pending}>{pending ? "Creating…" : "Create organization"}</button>
      </div>
    </form>
  </dialog>;
}
