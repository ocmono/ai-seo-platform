"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/(workspace)/actions";
import { OrganizationSelector } from "@/organizations/organization-selector";
import { WorkspaceContext } from "@/lib/organization-context";
import type { User } from "@api/identity/authentication/session";
import type { WorkspaceData, WorkspaceSummary } from "@contracts/workspace";

const navigation = [
  { title: "Workspace", links: [
    ["Dashboard", "/dashboard", "◫"], ["Clients", "/clients", "♙"], ["Projects", "/projects", "▱"],
    ["Tasks", "/tasks", "✓"], ["Calendar", "/calendar", "▦"],
  ] },
  { title: "Resources", links: [["Assets", "/assets", "▧"], ["Reports", "/reports", "▥"]] },
  { title: "Settings", links: [["Team", "/settings/team", "♧"], ["Organization", "/settings/organization", "◇"], ["Integrations", "/settings/integrations", "⊞"]] },
];

export function Workspace({ children, user, active: current, workspaces, data, platformAdmin }: {
  children: React.ReactNode; user: User; active: WorkspaceSummary; workspaces: WorkspaceSummary[]; data: WorkspaceData; platformAdmin: boolean;
}) {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState(false);
  const active = navigation.flatMap((group) => group.links).find(([, href]) => pathname === href || pathname.startsWith(href + "/"));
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
            {group.links.map(([label, href, icon]) => <Link key={href} href={href} className={active?.[1] === href ? "nav-link active" : "nav-link"}
              aria-current={pathname === href ? "page" : undefined} onClick={() => setOpenMenu(false)}>
              <span className="nav-icon" aria-hidden="true">{icon}</span>{label}
            </Link>)}
          </div>)}
          {platformAdmin && <div className="nav-group"><div className="nav-label">Platform admin</div>
            <Link className="nav-link" href="/platform-admin/organizations">Organizations</Link></div>}
        </nav>
        <div className="profile"><span className="avatar" aria-hidden="true">{user.name.slice(0, 2).toUpperCase()}</span><div>{user.name}<small>{current.role}</small></div></div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="menu-button button secondary" aria-expanded={openMenu} aria-controls="workspace-navigation" onClick={() => setOpenMenu(!openMenu)}>{openMenu ? "Close" : "Menu"}</button>
          <div className="breadcrumb"><span>Workspace</span><span aria-hidden="true">/</span>{active && <Link href={active[1]}>{active[0]}</Link>}{detail && <><span aria-hidden="true">/</span><strong>{detail}</strong></>}</div>
          <div className="workspace-actions"><OrganizationSelector active={current} workspaces={workspaces} />
            <form action={signOut}><button className="button secondary">Sign out</button></form></div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  </WorkspaceContext.Provider>;
}
