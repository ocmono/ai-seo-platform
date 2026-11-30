import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/(workspace)/actions";
import { requirePlatformAdmin } from "@/platform-admin/access";

export const instant = false;

const navigation = [
  ["Platform", [["Overview", "dashboard"], ["Organizations", "organizations"], ["Modules", "modules"]]],
  ["Engine control", [["Engines", "engines"], ["AI Providers", "providers"]]],
] as const;

async function Console({ children }: { children: React.ReactNode }) {
  const user = await requirePlatformAdmin();

  return <div className="shell platform-shell">
    <aside className="sidebar">
      <Link className="brand" href="/platform/dashboard"><span className="brand-mark" aria-hidden="true">✦</span>
        <span>Orbit<span className="brand-sub">Platform Console</span></span></Link>
      <nav aria-label="Platform console">{navigation.map(([group, links]) => <div className="nav-group" key={group}>
        <div className="nav-label">{group}</div>
        {links.map(([label, route]) => <Link className="nav-link" key={route} href={`/platform/${route}`}>{label}</Link>)}
      </div>)}</nav>
      <div className="profile"><div>{user.name}<small>Platform Super Admin</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><span>Platform Console</span><div className="button-group">
        <Link href="/dashboard" className="button secondary">Open workspace</Link>
        <form action={signOut}><button className="button secondary">Sign out</button></form>
      </div></header>
      <main>{children}</main>
    </div>
  </div>;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main role="status">Loading platform console…</main>}><Console>{children}</Console></Suspense>;
}
