"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock3, Copy, Ellipsis, FolderClosed, Globe, MapPin, Pencil, Users } from "lucide-react";
import { clientStatuses, displayDate, type Client } from "@contracts/workspace";
import { Badge, Empty, Filter, NewRecord, options, PageHeading, RecordForm, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { ProjectList } from "@/clients/projects";
import { effectiveRegion } from "@contracts/regional";
import { isOpenTask } from "@/tasks/task-view";
import { useLocalDate } from "@/lib/local-date";
import { ClientSections, clientTabs, type ClientDetailData } from "./client-sections";
import "./clients.css";

export function Clients() {
  const { active, clients, projects, tasks, members, organization } = useWorkspace();
  const today = useLocalDate(organization.region.timezone);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Client>();
  const [industry, setIndustry] = useState("");
  const [service, setService] = useState("");
  const [manager, setManager] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = clientStatuses.find((value) => value === searchParams.get("status")) ?? "";
  const setStatus = (value: string) => router.replace(value ? `/clients?status=${encodeURIComponent(value)}` : "/clients", { scroll: false });
  const term = query.trim().toLowerCase();
  const canWrite = active.role !== "Viewer";
  const results = clients.filter((item) => [item.name, item.website, item.contactSearch ?? ""].some((value) => value.toLowerCase().includes(term))
    && (status ? item.status === status : item.status !== "Archived") && (!industry || item.industry === industry)
    && (!service || item.services?.includes(service)) && (!manager || item.accountManagerId === manager))
    .sort((a, b) => sort === "name-desc" ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name));
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const current = Math.min(page, pageCount);
  const offset = (current - 1) * pageSize;
  const shown = results.slice(offset, offset + pageSize);
  const filterOptions = (values: string[]) => options([...new Set(values.filter(Boolean))].sort());
  return <><PageHeading title="Clients" description="Manage the businesses your agency works with." action={<NewRecord kind="client" />} />
    <div className="metrics client-metrics">
      {[
        { label: "Total clients", value: clients.filter((client) => client.status !== "Archived").length, Icon: Users },
        { label: "Active clients", value: clients.filter((client) => client.status === "Active").length, Icon: CheckCircle2 },
        { label: "Inactive clients", value: clients.filter((client) => client.status === "Inactive").length, Icon: FolderClosed },
        { label: "Onboarding", value: clients.filter((client) => client.status === "Onboarding").length, Icon: Clock3 },
        { label: "Total projects", value: projects.length, Icon: FolderClosed },
      ].map(({ label, value, Icon }) => <div className="panel integration" key={label}>
        <Icon size={18} aria-hidden="true" /><h2>{value}</h2><p>{label}</p>
      </div>)}
    </div>
    <section className="panel"><div className="filters"><label className="filter-label">Search clients<input value={query}
      onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={canWrite ? "Name, website or contact" : "Client name or website"} /></label>
      <Filter label="Industry" value={industry} onChange={(value) => { setIndustry(value); setPage(1); }} items={filterOptions(clients.map((item) => item.industry ?? ""))} />
      <Filter label="Service" value={service} onChange={(value) => { setService(value); setPage(1); }} items={filterOptions(clients.flatMap((item) => item.services ?? []))} />
      <Filter label="Account manager" value={manager} onChange={(value) => { setManager(value); setPage(1); }} items={members.map(({ id, name }) => ({ value: id, label: name }))} />
      <Filter label="Status" value={status} onChange={(value) => { setStatus(value); setPage(1); }} items={options(clientStatuses)} />
      <label>Sort by name<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
        <option value="name">A to Z</option><option value="name-desc">Z to A</option>
      </select></label>
      {(query || status || industry || service || manager) && <button className="button secondary" onClick={() => {
        setQuery(""); setStatus(""); setIndustry(""); setService(""); setManager(""); setPage(1);
      }}>Clear filters</button>}</div>
      {shown.length ? <Table columns={["Client", "Account manager", "Services", "Projects", "Next deadline", "Status", "Actions"]}>{shown.map((item) => {
        const related = projects.filter((project) => project.clientId === item.id);
        const ids = new Set(related.map(({ id }) => id));
        const deadline = tasks.filter((task) => ids.has(task.projectId) && task.due && task.due >= today && task.status !== "Done")
          .map(({ due }) => due).sort()[0];
        const href = `/clients/${item.id}`;
        const menuId = `client-actions-${item.id}`;
        return <tr key={item.id}>
          <td><div className="client-identity"><span className="client-initials" aria-hidden="true">{item.name.slice(0, 2).toUpperCase()}</span>
            <div><Link href={href}>{item.name}</Link>{item.website && <small className="row-sub">{item.website}</small>}</div></div></td>
          <td>{members.find(({ id }) => id === item.accountManagerId)?.name ?? "—"}</td><td>{item.services?.join(", ") || "—"}</td>
          <td>{related.length}</td><td>{deadline ? displayDate(deadline) : "—"}</td><td><Badge value={item.status} /></td>
          <td><button type="button" className="button secondary" popoverTarget={menuId} aria-label={`Actions for ${item.name}`} onClick={(event) => {
            const anchor = event.currentTarget.getBoundingClientRect();
            const popup = document.getElementById(menuId);
            if (!popup) return;
            popup.style.left = `${Math.max(8, anchor.right - 200)}px`;
            popup.style.top = `${Math.max(8, Math.min(anchor.bottom + 5, window.innerHeight - 290))}px`;
          }}><Ellipsis size={16} aria-hidden="true" /></button>
          <div id={menuId} popover="auto" className="client-action-menu">
            <Link href={href}>View client</Link>
            {canWrite && <button type="button" onClick={() => { document.getElementById(menuId)?.hidePopover(); setEditing(item); }}>Edit client</button>}
            <Link href={`${href}?tab=projects`}>View projects</Link>
            {canWrite && item.status !== "Archived" && <Link href={`${href}?tab=projects&create=1`}>Create project</Link>}
            <Link href={`${href}?tab=knowledge`}>{canWrite ? "Manage knowledge base" : "View knowledge base"}</Link>
            <Link href={`${href}?tab=reports`}>View reports</Link>
            {canWrite && item.status !== "Archived" && <Link href={`${href}?archive=1`}>Archive client</Link>}
          </div></td>
        </tr>;
      })}</Table> : <Empty>{clients.length ? "No clients match your filters." : "No clients yet."}</Empty>}
      <div className="client-list-footer">
        <span aria-live="polite">{results.length ? `Showing ${offset + 1}–${offset + shown.length} of ${results.length} clients` : "Showing 0 clients"}</span>
        <div className="button-group">
          <select aria-label="Clients per page" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            {[10, 25, 50].map((size) => <option key={size} value={size}>{size} per page</option>)}
          </select>
          <button className="button secondary" disabled={current === 1} aria-label="Previous page" onClick={() => setPage(current - 1)}><ChevronLeft size={16} /></button>
          <button className="button secondary" disabled={current === pageCount} aria-label="Next page" onClick={() => setPage(current + 1)}><ChevronRight size={16} /></button>
        </div>
      </div>
    </section>
    {editing && <RecordForm kind="client" client={editing} close={() => setEditing(undefined)} />}
  </>;
}

export function ClientDetail({ id, detail }: { id: string; detail?: ClientDetailData }) {
  const { active, clients, organization, projects, tasks } = useWorkspace();
  const search = useSearchParams();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const client = clients.find((item) => item.id === id);
  if (!client) return <Empty>Client unavailable. <Link href="/clients">Back to clients</Link></Empty>;
  const tab = clientTabs.find(([key]) => key === search.get("tab"))?.[0] ?? "overview";
  const href = `/clients/${id}`;
  const canWrite = active.role !== "Viewer";
  const clientProjects = projects.filter((item) => item.clientId === id);
  const projectIds = new Set(clientProjects.map((item) => item.id));
  const counts: Partial<Record<typeof tab, number>> = {
    projects: clientProjects.length,
    tasks: tasks.filter((task) => projectIds.has(task.projectId) && isOpenTask(task)).length,
  };
  const region = effectiveRegion(client, organization.region);
  const country = region.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(region.country) : "";
  const city = region.timezone?.split("/").at(-1)?.replaceAll("_", " ") ?? "";
  const place = [country, city].filter(Boolean).join(" · ");
  const host = client.website.replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const menuId = `client-detail-actions-${id}`;
  return <div className="client-page">
    <Link className="client-back" href="/clients"><ChevronLeft size={16} aria-hidden="true" /> All clients</Link>
    <header className="client-hero">
      <span className="client-avatar" aria-hidden="true">{client.name.slice(0, 2).toUpperCase()}</span>
      <div className="client-hero-copy">
        <h1>{client.name} <Badge value={client.status} /></h1>
        <p>
          {host && <a href={client.website} target="_blank" rel="noreferrer"><Globe size={13} aria-hidden="true" />{host}</a>}
          {place && <span><MapPin size={13} aria-hidden="true" />{place}</span>}
          <span className="client-id">ID {id.slice(0, 8)}…{id.slice(-4)}
            <button type="button" aria-label={copied ? "Client ID copied" : "Copy client ID"} onClick={() => {
              void navigator.clipboard.writeText(id).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); });
            }}><Copy size={12} aria-hidden="true" /></button>
          </span>
        </p>
      </div>
      <div className="client-hero-actions">
        <button type="button" className="button secondary client-icon-button" popoverTarget={menuId} aria-label={`Actions for ${client.name}`} onClick={(event) => {
          const anchor = event.currentTarget.getBoundingClientRect();
          const popup = document.getElementById(menuId);
          if (!popup) return;
          popup.style.left = `${Math.max(8, anchor.right - 200)}px`;
          popup.style.top = `${anchor.bottom + 6}px`;
        }}><Ellipsis size={16} aria-hidden="true" /></button>
        <div id={menuId} popover="auto" className="client-action-menu">
          {canWrite && <button type="button" onClick={() => { document.getElementById(menuId)?.hidePopover(); setEditing(true); }}>Edit client</button>}
          <Link href={`${href}?tab=projects`}>View projects</Link>
          {canWrite && client.status !== "Archived" && <Link href={`${href}?tab=projects&create=1`}>Create project</Link>}
          <Link href={`${href}?tab=knowledge`}>{canWrite ? "Manage knowledge base" : "View knowledge base"}</Link>
          <Link href={`${href}?tab=reports`}>View reports</Link>
          {canWrite && client.status !== "Archived" && <Link href={`${href}?archive=1`}>Archive client</Link>}
        </div>
        {canWrite && <button type="button" className="button secondary" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true" /> Edit client</button>}
        {client.status !== "Archived" && <NewRecord kind="project" clientId={id} label="New project" />}
      </div>
    </header>
    <nav className="client-tabs" aria-label="Client workspace">{clientTabs.map(([key, label]) => <Link key={key}
      href={`${href}?tab=${key}`} aria-current={key === tab ? "page" : undefined}>{label}{counts[key] ? <span>{counts[key]}</span> : null}</Link>)}</nav>
    {tab === "projects" ? <section className="panel"><div className="panel-header"><h2>Projects</h2></div><ProjectList projects={clientProjects} /></section>
      : detail && <ClientSections key={`${id}:${tab}`} tab={tab} client={client} projects={clientProjects} detail={detail} archive={search.get("archive") === "1"} />}
    {editing && canWrite && <RecordForm kind="client" client={client} close={() => setEditing(false)} />}
    {canWrite && client.status !== "Archived" && search.get("create") === "1" &&
      <RecordForm kind="project" clientId={id} close={() => router.replace(`${href}?tab=projects`)} />}
  </div>;
}
