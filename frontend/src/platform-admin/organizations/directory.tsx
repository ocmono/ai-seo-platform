"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, BarChart3, Building2, CheckCircle2, ChevronLeft, ChevronRight, CirclePause, Ellipsis, Eye, FlaskConical, Plus, Search, ShieldCheck, SquarePen, Users } from "lucide-react";
import { PageHeading, Table } from "@/components/records";
import { ConsoleMetrics } from "@/platform-admin/metrics";

export function OrganizationDirectory({ organizations }: {
  organizations: { id: string; name: string; website: string; requests: number; users: number }[];
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const term = search.trim().toLowerCase();
  const visible = organizations.filter(({ name, website }) => name.toLowerCase().includes(term) || website.toLowerCase().includes(term));
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pageCount);
  const offset = (current - 1) * pageSize;
  const displayed = visible.slice(offset, offset + pageSize);
  return <><PageHeading title="Organizations" description="View organizations, memberships, and monthly engine usage."
    action={<Link className="button" href="/onboarding?create=1"><Plus size={16} aria-hidden="true" /> Add organization</Link>} />
    <ConsoleMetrics items={[
      { label: "Total organizations", value: organizations.length, icon: <Building2 /> },
      { label: "Active plans", value: "—", icon: <CheckCircle2 /> },
      { label: "Trials", value: "—", icon: <FlaskConical /> },
      { label: "Memberships", value: organizations.reduce((total, item) => total + Number(item.users), 0), icon: <Users /> },
    ]} />
    <section className="panel console-directory" aria-label="Organization directory">
      <div className="console-toolbar"><label className="console-search"><Search aria-hidden="true" />
        <input aria-label="Search organizations" placeholder="Search organizations…" value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      </label><select aria-label="Organizations per page" value={pageSize}
        onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
        {[10, 25, 50].map((size) => <option key={size} value={size}>{size} per page</option>)}
      </select></div>
      {displayed.length ? <Table columns={["Organization", "Plan", "Users", "Engine requests this month", "Status", "Created on", "Actions"]}>
        {displayed.map(({ id, name, website, users, requests }) => {
          const href = `/platform/organizations/${id}`;
          const menu = `organization-actions-${id}`;
          return <tr key={id}>
          <td><div className="console-org"><span className="console-icon" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
            <div><Link href={href}>{name}</Link>{website && <small className="row-sub">{website}</small>}</div></div></td>
          <td>—</td><td>{Number(users).toLocaleString()}</td><td>{Number(requests).toLocaleString()}</td><td>—</td><td>—</td>
          <td><button type="button" className="button secondary console-org-action" popoverTarget={menu}
            aria-label={`Actions for ${name}`} onClick={(event) => {
              const anchor = event.currentTarget.getBoundingClientRect();
              const popup = document.getElementById(menu);
              if (!popup) return;
              popup.style.left = `${Math.max(8, anchor.right - 224)}px`;
              popup.style.top = `${Math.max(8, Math.min(anchor.bottom + 5, window.innerHeight - 322))}px`;
            }}><Ellipsis size={16} aria-hidden="true" /></button>
            <div id={menu} popover="auto" className="console-org-popover">
              <Link href={href} className="console-org-view"><Eye aria-hidden="true" />View organization</Link>
              <Link href={`${href}?edit=1`}><SquarePen aria-hidden="true" />Edit organization</Link>
              <Link href={`${href}?tab=members`}><Users aria-hidden="true" />Manage members</Link>
              <Link href={`${href}?tab=engines`}><ShieldCheck aria-hidden="true" />Manage access</Link>
              <Link href={`${href}?tab=usage`}><BarChart3 aria-hidden="true" />View usage</Link>
              <hr />
              <button type="button" className="console-org-suspend" disabled><CirclePause aria-hidden="true" />Suspend organization</button>
              <button type="button" className="console-org-archive" disabled><Archive aria-hidden="true" />Archive organization</button>
            </div></td>
        </tr>;
        })}
      </Table> : <div className="empty">No matching organizations.</div>}
      <div className="console-directory-footer">
        <p aria-live="polite">{visible.length ? `Showing ${offset + 1}–${offset + displayed.length} of ${visible.length} organizations` : "Showing 0 organizations"}</p>
        <nav className="button-group" aria-label="Organization pages">
          <button type="button" className="button secondary" aria-label="Previous page" disabled={current === 1}
            onClick={() => setPage(current - 1)}><ChevronLeft size={16} /></button>
          <span className="button" aria-current="page">{current}</span>
          <button type="button" className="button secondary" aria-label="Next page" disabled={current === pageCount}
            onClick={() => setPage(current + 1)}><ChevronRight size={16} /></button>
        </nav>
      </div>
    </section>
  </>;
}
