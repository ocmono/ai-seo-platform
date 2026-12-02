import Link from "next/link";
import { Suspense } from "react";
import { PlatformHeader } from "@/platform-admin/header";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { PlatformNavigation } from "@/platform-admin/navigation";
import "./console.css";

export const instant = false;

async function Console({ children }: { children: React.ReactNode }) {
  const user = await requirePlatformAdmin();

  return <div className="shell platform-shell">
    <aside className="sidebar">
      <Link className="brand" href="/platform/dashboard"><span className="brand-mark" aria-hidden="true">✦</span>
        <span>Orbit<span className="brand-sub">Platform Console</span></span></Link>
      <PlatformNavigation />
      <div className="profile"><span className="avatar" aria-hidden="true">{user.name.slice(0, 2).toUpperCase()}</span><div>{user.name}<small>Platform Super Admin</small></div></div>
    </aside>
    <div className="workspace">
      <PlatformHeader name={user.name} />
      <main>{children}</main>
    </div>
  </div>;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main role="status">Loading platform console…</main>}><Console>{children}</Console></Suspense>;
}
