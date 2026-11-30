"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, ChevronDown } from "lucide-react";
import { enterWorkspace } from "@/app/(workspace)/actions";
import type { WorkspaceSummary } from "@contracts/workspace";

export function OrganizationSelector({ active, workspaces }: { active: WorkspaceSummary; workspaces: WorkspaceSummary[] }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function changeOrganization(id: string) {
    setOpen(false);
    if (id === active.id) return;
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

  return <div className="workspace-selector" ref={root}>
    <button className="org-switcher" type="button" aria-label="Current organization" aria-haspopup="listbox" aria-expanded={open}
      disabled={pending} onClick={() => setOpen(!open)}>
      <Building2 aria-hidden="true" />
      <span>{active.name}</span>
      <ChevronDown aria-hidden="true" />
    </button>
    {open && <div className="header-menu org-menu" role="listbox" aria-label="Organizations">
      {workspaces.map((workspace) => <button type="button" role="option" key={workspace.id} aria-selected={workspace.id === active.id}
        disabled={pending} onClick={() => void changeOrganization(workspace.id)}>
        <Building2 aria-hidden="true" /><span>{workspace.name}</span>{workspace.id === active.id && <Check aria-hidden="true" />}
      </button>)}
    </div>}
    {error && <p className="workspace-popover panel error" role="alert">{error}</p>}
  </div>;
}
