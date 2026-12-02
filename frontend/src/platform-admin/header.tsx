"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, CircleHelp, Layers } from "lucide-react";
import { signOut } from "@/app/(workspace)/actions";
import { PlatformNavigation } from "./navigation";

type Panel = "switcher" | "notifications" | "help" | "account";

export function PlatformHeader({ name }: { name: string }) {
  const [open, setOpen] = useState<Panel | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !controls.current?.contains(event.target)) setOpen(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(null);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function button(panel: Panel) {
    return {
      type: "button" as const,
      "aria-expanded": open === panel,
      "aria-controls": open === panel ? `platform-header-${panel}` : undefined,
      onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
        trigger.current = event.currentTarget;
        setOpen(open === panel ? null : panel);
      },
    };
  }

  return <header className="topbar platform-topbar">
    <PlatformNavigation breadcrumb />
    <div className="platform-header-controls" ref={controls}>
      <div className="header-slot">
        <button {...button("switcher")} className="button secondary platform-switcher">
          <Layers aria-hidden="true" />Platform Console<ChevronDown aria-hidden="true" />
        </button>
        {open === "switcher" && <div className="header-menu" id="platform-header-switcher">
          <Link className="header-menu-item" href="/platform/dashboard" onClick={() => setOpen(null)}>Platform overview</Link>
          <Link className="header-menu-item" href="/dashboard" onClick={() => setOpen(null)}>Open workspace</Link>
        </div>}
      </div>
      <div className="header-slot">
        <button {...button("notifications")} className="header-icon" aria-label="Notifications"><Bell aria-hidden="true" /></button>
        {open === "notifications" && <div className="header-menu" id="platform-header-notifications">
          <div className="header-account"><strong>Notifications</strong></div>
          <Link className="header-menu-item" href="/platform/jobs" onClick={() => setOpen(null)}>View recent jobs</Link>
        </div>}
      </div>
      <div className="header-slot">
        <button {...button("help")} className="header-icon" aria-label="Help"><CircleHelp aria-hidden="true" /></button>
        {open === "help" && <div className="header-menu" id="platform-header-help">
          <div className="header-account"><strong>Platform Console help</strong><small>Open Organizations to manage workspace members, access, and usage.</small></div>
          <Link className="header-menu-item" href="/platform/organizations" onClick={() => setOpen(null)}>Open Organizations</Link>
        </div>}
      </div>
      <div className="header-slot">
        <button {...button("account")} className="header-avatar" aria-label={`Account menu for ${name}`}>{name.slice(0, 1).toUpperCase()}</button>
        {open === "account" && <div className="header-menu" id="platform-header-account">
          <div className="header-account"><strong>{name}</strong><small>Platform Super Admin</small></div>
          <form action={signOut}><button className="header-menu-item" type="submit">Sign out</button></form>
        </div>}
      </div>
    </div>
  </header>;
}
