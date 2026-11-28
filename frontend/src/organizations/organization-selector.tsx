"use client";

import Link from "next/link";
import { useState } from "react";
import { enterWorkspace } from "@/app/(workspace)/actions";
import type { WorkspaceSummary } from "@contracts/workspace";

export function OrganizationSelector({ active, workspaces }: { active: WorkspaceSummary; workspaces: WorkspaceSummary[] }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function changeOrganization(id: string) {
    const form = new FormData();
    form.set("workspace", id);
    setError("");
    setPending(true);
    try {
      const result = await enterWorkspace(form);
      if (result.error) setError(result.error);
      else window.location.replace("/dashboard");
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <div className="workspace-selector">
    <select aria-label="Current organization" value={active.id} disabled={pending}
      onChange={(event) => void changeOrganization(event.target.value)}>
      {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
    </select>
    <Link className="button secondary" aria-label="New organization" href="/onboarding?create=1">+</Link>
    {error && <p className="workspace-popover panel error" role="alert">{error}</p>}
  </div>;
}
