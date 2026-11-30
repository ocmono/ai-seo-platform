"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { clientStatuses } from "@contracts/workspace";
import { Badge, Empty, Filter, NewRecord, options, PageHeading, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { ProjectList } from "@/clients/projects";
import { RegionalSettingsForm, RegionSummary } from "@/components/regional-settings-form";
import { effectiveRegion } from "@contracts/regional";

export function Clients() {
  const { clients, projects } = useWorkspace();
  const [query, setQuery] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = clientStatuses.find((value) => value === searchParams.get("status")) ?? "";
  const setStatus = (value: string) => router.replace(value ? `/clients?status=${encodeURIComponent(value)}` : "/clients", { scroll: false });
  const results = clients.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()) && (!status || item.status === status));
  return <><PageHeading title="Clients" description="Manage the businesses your agency works with." action={<NewRecord kind="client" />} />
    <section className="panel"><div className="filters"><label className="filter-label">Search clients<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Client name" /></label>
      <Filter label="Status" value={status} onChange={setStatus} items={options(clientStatuses)} />
      {(query || status) && <button className="button secondary" onClick={() => { setQuery(""); setStatus(""); }}>Clear filters</button>}</div>
      {results.length ? <Table columns={["Client", "Website", "Projects", "Status"]}>{results.map((item) => <tr key={item.id}>
        <td><Link href={`/clients/${item.id}`}>{item.name}</Link></td><td>{item.website || "—"}</td><td>{projects.filter((project) => project.clientId === item.id).length}</td><td><Badge value={item.status} /></td>
      </tr>)}</Table> : <Empty>No clients match your filters.</Empty>}
    </section></>;
}

export function ClientDetail({ id }: { id: string }) {
  const { active, clients, organization, projects } = useWorkspace();
  const client = clients.find((item) => item.id === id);
  if (!client) return <Empty>Client unavailable. <Link href="/clients">Back to clients</Link></Empty>;
  return <><PageHeading title={client.name} description={client.website || "Client workspace"} action={<NewRecord kind="project" clientId={id} />} />
    <section className="panel"><div className="panel-header"><h2>Projects</h2><Badge value={client.status} /></div><ProjectList projects={projects.filter((item) => item.clientId === id)} /></section>
    <section className="panel integration engine-form"><h2>Client region</h2>
      <RegionSummary region={effectiveRegion(client, organization.region)} />
      {active.role !== "Viewer" && <RegionalSettingsForm key={id}
        region={{ country: client.country, currency: client.currency, timezone: client.timezone }}
        organizationId={active.id} clientId={id} />}
    </section>
  </>;
}
