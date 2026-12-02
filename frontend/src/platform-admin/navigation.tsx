"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Boxes, Building2, Cpu, LayoutDashboard, Sparkles } from "lucide-react";

const groups = [
  ["Platform", [["Overview", "dashboard", LayoutDashboard], ["Organizations", "organizations", Building2], ["Modules", "modules", Boxes]]],
  ["Engine control", [["Engines", "engines", Cpu], ["AI Providers", "providers", Sparkles]]],
  ["System", [["Job Monitor", "jobs", Activity]]],
] as const;

export function PlatformNavigation({ breadcrumb = false }: { breadcrumb?: boolean }) {
  const pathname = usePathname();
  if (breadcrumb) {
    if (pathname.startsWith("/platform/organizations/")) {
      return <div className="breadcrumb"><span>Platform Console</span><span aria-hidden="true">/</span>
        <Link href="/platform/organizations">Organizations</Link><span aria-hidden="true">/</span><strong>Details</strong></div>;
    }
    const current = groups.flatMap(([, links]) => [...links]).find(([, route]) => pathname === `/platform/${route}`);
    return <div className="breadcrumb"><span>Platform Console</span><span aria-hidden="true">/</span><strong>{current?.[0]}</strong></div>;
  }
  return <nav aria-label="Platform console">{groups.map(([group, links]) => <div className="nav-group" key={group}>
    <div className="nav-label">{group}</div>
    {links.map(([label, route, Icon]) => {
      const href = `/platform/${route}`;
      const active = pathname === href || pathname.startsWith(href + "/");
      return <Link className={active ? "nav-link active" : "nav-link"} aria-current={active ? "page" : undefined} key={route} href={href}>
        <Icon className="nav-icon" aria-hidden="true" />{label}</Link>;
    })}
  </div>)}</nav>;
}
