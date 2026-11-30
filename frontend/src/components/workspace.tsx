"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Bell, Building2, CalendarDays, Check, CircleHelp, ClipboardList, FileText, FolderClosed, Image, Layers, LayoutDashboard, Megaphone, Plus, Search, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/(workspace)/actions";
import { RecordForm } from "@/components/records";
import { OrganizationDialog } from "@/organizations/organization-dialog";
import { OrganizationSelector } from "@/organizations/organization-selector";
import { WorkspaceContext } from "@/lib/organization-context";
import type { User } from "@api/identity/authentication/session";
import type { WorkspaceData, WorkspaceSummary } from "@contracts/workspace";

const navigation = [
  { title: "Workspace", links: [
    ["Dashboard", "/dashboard", LayoutDashboard], ["Clients", "/clients", Users], ["Projects", "/projects", FolderClosed],
    ["Tasks", "/tasks", Check], ["Calendar", "/calendar", CalendarDays],
  ] },
  { title: "Marketing", links: [
    ["Content", "/content", FileText], ["SEO", "/seo", Search],
    ["Creative", "/creative", Image], ["Campaigns", "/campaigns", Megaphone],
  ] },
  { title: "Resources", links: [["Assets", "/assets", Layers], ["Documents", "/documents", FileText], ["Reports", "/reports", BarChart3]] },
  { title: "Settings", links: [
    ["Team", "/settings/team", Users], ["Organization", "/settings/organization", Building2], ["Integrations", "/settings/integrations", ClipboardList],
    ["AI Providers", "/settings/ai-providers", Layers], ["Available Engines", "/settings/engines", Layers],
    ["Usage & Budgets", "/settings/usage", BarChart3], ["Subscription", "/settings/subscription", ClipboardList],
  ] },
] as const;

export function Workspace({ children, user, active: current, workspaces, data, platformAdmin }: {
  children: React.ReactNode; user: User; active: WorkspaceSummary; workspaces: WorkspaceSummary[]; data: WorkspaceData; platformAdmin: boolean;
}) {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState(false);
  const links = navigation.flatMap(({ links }) => [...links]);
  const active = links.find(([, href]) => pathname === href || pathname.startsWith(href + "/"));
  const id = pathname.split("/")[2];
  const detail = pathname.startsWith("/clients/") ? data.clients.find((item) => item.id === id)?.name
    : pathname.startsWith("/projects/") ? data.projects.find((item) => item.id === id)?.name : undefined;

  return <WorkspaceContext.Provider value={{ ...data, active: current }}>
    <a className="skip-link" href="#main">Skip to content</a>
    <div className="shell">
      <aside className="sidebar" id="workspace-navigation" data-open={openMenu}>
        <Link className="brand" href="/dashboard" onClick={() => setOpenMenu(false)}>
          <span className="brand-mark" aria-hidden="true">✦</span><span>Orbit<span className="brand-sub">Marketing workspace</span></span>
        </Link>
        <nav aria-label="Workspace">
          {navigation.map((group) => <div className="nav-group" key={group.title}>
            <div className="nav-label">{group.title}</div>
            {group.links.map(([label, href, Icon]) => <Link key={href} href={href} className={active?.[1] === href ? "nav-link active" : "nav-link"}
              aria-current={active?.[1] === href ? "page" : undefined} onClick={() => setOpenMenu(false)}>
              <Icon className="nav-icon" aria-hidden="true" />{label}
            </Link>)}
          </div>)}
        </nav>
        <div className="profile"><span className="avatar" aria-hidden="true">{user.name.slice(0, 2).toUpperCase()}</span><div>{user.name}<small>{current.role === "Admin" ? "Organization Admin" : current.role}</small></div></div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="menu-button button secondary" aria-expanded={openMenu} aria-controls="workspace-navigation" onClick={() => setOpenMenu(!openMenu)}>{openMenu ? "Close" : "Menu"}</button>
          <div className="breadcrumb"><span>Workspace</span><span aria-hidden="true">/</span>{active && <Link href={active[1]}>{active[0]}</Link>}{detail && <><span aria-hidden="true">/</span><strong>{detail}</strong></>}</div>
          <WorkspaceHeader user={user} active={current} workspaces={workspaces} data={data} platformAdmin={platformAdmin} />
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  </WorkspaceContext.Provider>;
}

type HeaderPanel = "create" | "alerts" | "help" | "account";
type Draft = "client" | "project" | "task";

function WorkspaceHeader({ user, active, workspaces, data, platformAdmin }: {
  user: User; active: WorkspaceSummary; workspaces: WorkspaceSummary[]; data: WorkspaceData; platformAdmin: boolean;
}) {
  const [panel, setPanel] = useState<HeaderPanel | "">("");
  const [draft, setDraft] = useState<Draft | "">("");
  const [requestId, setRequestId] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const editable = active.role !== "Viewer";

  useEffect(() => {
    if (!panel) return;
    function close(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setPanel("");
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPanel("");
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [panel]);

  function toggle(next: HeaderPanel) {
    setPanel(panel === next ? "" : next);
  }

  function create(kind: Draft) {
    setPanel("");
    setDraft(kind);
  }

  return <div className="workspace-actions" ref={root}>
    <OrganizationSelector active={active} workspaces={workspaces} />
    <div className="header-slot">
      <button className="button header-create" type="button" aria-expanded={panel === "create"} aria-haspopup="menu"
        onClick={() => toggle("create")}><Plus aria-hidden="true" />Create</button>
      {panel === "create" && <div className="header-menu" role="menu">
        {editable && <button type="button" role="menuitem" onClick={() => create("client")}>New client</button>}
        {editable && <button type="button" role="menuitem" disabled={!data.clients.length} onClick={() => create("project")}>New project</button>}
        {editable && <button type="button" role="menuitem" disabled={!data.projects.length} onClick={() => create("task")}>New task</button>}
        <button type="button" role="menuitem" onClick={() => { setPanel(""); setRequestId(crypto.randomUUID()); }}>New organization</button>
      </div>}
    </div>
    <div className="header-slot">
      <button className="header-icon" type="button" aria-label="Notifications" aria-expanded={panel === "alerts"} onClick={() => toggle("alerts")}>
        <Bell aria-hidden="true" /><span className="header-dot" aria-hidden="true" />
      </button>
      {panel === "alerts" && <div className="header-menu header-note" role="status"><p>No new notifications.</p></div>}
    </div>
    <div className="header-slot">
      <button className="header-icon" type="button" aria-label="Help" aria-expanded={panel === "help"} onClick={() => toggle("help")}>
        <CircleHelp aria-hidden="true" />
      </button>
      {panel === "help" && <div className="header-menu header-note"><p>Use Create to add a client, project, or task. Switch organizations from the menu beside it.</p></div>}
    </div>
    <div className="header-slot">
      <button className="header-avatar" type="button" aria-label={`Account menu for ${user.name}`} aria-expanded={panel === "account"} onClick={() => toggle("account")}>
        {user.name.slice(0, 1).toUpperCase()}
      </button>
      {panel === "account" && <div className="header-menu">
        <div className="header-account"><strong>{user.name}</strong><small>{user.email}</small></div>
        {platformAdmin && <Link className="header-menu-item" href="/platform/dashboard">Open Platform Console</Link>}
        <form action={signOut}><button className="header-menu-item" type="submit">Sign out</button></form>
      </div>}
    </div>
    {draft && <RecordForm kind={draft} close={() => setDraft("")} />}
    {requestId && <OrganizationDialog requestId={requestId} onClose={() => setRequestId("")} />}
  </div>;
}
