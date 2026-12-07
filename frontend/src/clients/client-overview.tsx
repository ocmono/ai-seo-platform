"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Check, Plus, Target, UserRound } from "lucide-react";
import { countries, type TCountryCode } from "countries-list";
import { getAllTimezones } from "countries-and-timezones";
import { updateClientProfile } from "@/app/(workspace)/clients/actions";
import { countryOptions, currencyOptions } from "@/components/regional-preferences";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";
import { isOpenTask, isOverdueTask } from "@/tasks/task-view";
import { effectiveRegion } from "@contracts/regional";
import type { Client, Project } from "@contracts/workspace";
import type { ClientDetailData } from "./client-sections";

const countryChoices = countryOptions.map(({ code }) => ({ code, label: countries[code as TCountryCode].name }));
const currencyChoices = currencyOptions.map(({ code, label }) => ({ code, label: label.replace(/ \([^)]*\)$/, "") }));

function zoneLabel(code: string) {
  try {
    const offset = new Intl.DateTimeFormat("en", { timeZone: code, timeZoneName: "longOffset" })
      .formatToParts().find(({ type }) => type === "timeZoneName")?.value ?? "GMT";
    return `${code} (${offset})`;
  } catch {
    return code;
  }
}

const zoneIds = ["UTC", ...Object.keys(getAllTimezones())].sort()
  .filter((code, index, codes) => codes.indexOf(code) === index)
  .map((code) => ({ code, label: code }));
let clientZoneChoices: { code: string; label: string }[] | null = null;
function getClientZoneChoices() {
  clientZoneChoices ??= zoneIds.map(({ code }) => ({ code, label: zoneLabel(code) }));
  return clientZoneChoices;
}

function useZoneChoices() {
  return useSyncExternalStore(() => () => {}, getClientZoneChoices, () => zoneIds);
}

function monthLabel(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
}

function dayLabel(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
}

function cityName(timezone: string | null | undefined) {
  return timezone?.split("/").at(-1)?.replaceAll("_", " ") ?? "";
}

export function ClientOverview({ client, projects, detail }: { client: Client; projects: Project[]; detail: ClientDetailData }) {
  const { active, members, organization, tasks, clients } = useWorkspace();
  const today = useLocalDate(organization.region.timezone);
  const zoneChoices = useZoneChoices();
  const canWrite = active.role !== "Viewer";
  const [industry, setIndustry] = useState(client.industry ?? "");
  const [manager, setManager] = useState(client.accountManagerId ?? "");
  const [website, setWebsite] = useState(client.website ?? "");
  const [objectives, setObjectives] = useState(detail.knowledge.objectives ?? "");
  const [addingObjective, setAddingObjective] = useState(Boolean(detail.knowledge.objectives));
  const [country, setCountry] = useState<string | null>(client.country ?? null);
  const [currency, setCurrency] = useState<string | null>(client.currency ?? null);
  const [timezone, setTimezone] = useState<string | null>(client.timezone ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const org = organization.region;
  const draftRegion = effectiveRegion({ country, currency, timezone }, org);
  const activeProjects = projects.filter((project) => project.status === "Active");
  const projectIds = new Set(projects.map(({ id }) => id));
  const openTasks = tasks.filter((task) => projectIds.has(task.projectId) && isOpenTask(task));
  const overdue = openTasks.filter((task) => isOverdueTask(task, today)).length;
  const latest = detail.audits.find((audit) => audit.source === "PageSpeed" && audit.status === "Completed" && audit.score !== null);
  const checks = [
    { done: Boolean(website.trim()), label: "Website added" },
    { done: Boolean(draftRegion.country && draftRegion.timezone), label: "Region set" },
    { done: Boolean(industry.trim()), label: "Set industry", action: "Add", focus: "client-industry" },
    { done: Boolean(manager), label: "Assign account manager", action: "Assign", focus: "client-manager" },
    { done: Boolean(objectives.trim()), label: "Add marketing objectives", action: "Add" },
  ];
  const percent = Math.round(checks.filter((item) => item.done).length / checks.length * 100);
  const industries = [...new Set(clients.map((item) => item.industry).filter(Boolean))].sort();
  const contact = detail.contacts[0];
  const place = [draftRegion.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(draftRegion.country) : "", draftRegion.currency, cityName(draftRegion.timezone)].filter(Boolean).join(" · ");
  const dirty = industry !== (client.industry ?? "") || manager !== (client.accountManagerId ?? "") || website !== (client.website ?? "")
    || objectives !== (detail.knowledge.objectives ?? "") || country !== (client.country ?? null) || currency !== (client.currency ?? null) || timezone !== (client.timezone ?? null);
  const activity = [
    ...detail.audits.flatMap((audit) => {
      const rows = [];
      if (audit.source === "PageSpeed" && audit.status === "Completed" && audit.score !== null) {
        rows.push({ id: audit.id, tone: "green", title: `${audit.strategy === "mobile" ? "Mobile" : "Desktop"} SEO audit completed — ${audit.score}/100`, meta: `${audit.project} · ${dayLabel(audit.day)}`, time: audit.day });
      }
      if (audit.source === "Claude SEO" && audit.recommendations > 0) {
        rows.push({ id: `${audit.id}-recommendations`, tone: "purple", title: `${audit.recommendations} AI recommendation${audit.recommendations === 1 ? "" : "s"} generated`, meta: `${audit.project} · ${dayLabel(audit.day)}`, time: audit.day });
      }
      return rows;
    }),
    ...detail.activity.map((row) => ({ id: row.id, tone: "blue", title: row.description, meta: dayLabel(row.created), time: row.created })),
  ].sort((a, b) => b.time.localeCompare(a.time)).slice(0, 4);

  function resetRegion() {
    setCountry(null);
    setCurrency(null);
    setTimezone(null);
  }

  function discard() {
    setIndustry(client.industry ?? "");
    setManager(client.accountManagerId ?? "");
    setWebsite(client.website ?? "");
    setObjectives(detail.knowledge.objectives ?? "");
    setAddingObjective(Boolean(detail.knowledge.objectives));
    setCountry(client.country ?? null);
    setCurrency(client.currency ?? null);
    setTimezone(client.timezone ?? null);
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("workspace", active.id);
    form.set("client", client.id);
    form.set("operation", "overview");
    setPending(true);
    setError("");
    try {
      const result = await updateClientProfile({ error: "" }, form);
      if (result.error) setError(result.error);
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <form className="client-overview" onSubmit={save}>
    <input type="hidden" name="country" value={country ?? ""} />
    <input type="hidden" name="currency" value={currency ?? ""} />
    <input type="hidden" name="timezone" value={timezone ?? ""} />
    <input type="hidden" name="objectives" value={objectives} />
    <div className="client-overview-main">
      <section className="panel client-stats" aria-label="Client summary">
        <div><p>Active projects</p><strong>{activeProjects.length}</strong><small>{activeProjects[0]?.name ?? "None"}</small></div>
        <div><p>Open tasks</p><strong>{openTasks.length}</strong><small data-good={overdue === 0}>{overdue} overdue</small></div>
        <div><p>Lighthouse SEO</p><strong>{latest ? `${latest.score}/100` : "—"}</strong><small>{latest ? "Latest audit" : "No completed audits"}</small></div>
        <div><p>Client since</p><strong>{detail.since ? monthLabel(detail.since) : "—"}</strong><small>{draftRegion.currency ? `Billing in ${draftRegion.currency}` : "No billing currency"}</small></div>
      </section>
      <section className="panel client-card">
        <header><h2>Client details</h2><p>Basic information used across projects and reports.</p></header>
        <div className="client-detail-grid">
          <label className="client-field" htmlFor="client-industry">Industry
            <input id="client-industry" name="industry" list="client-industries" maxLength={120} disabled={!canWrite}
              placeholder="e.g. Healthcare, Clinics" value={industry} onChange={(event) => setIndustry(event.target.value)} />
            <datalist id="client-industries">{industries.map((item) => <option key={item} value={item} />)}</datalist>
            <small>Helps tailor SEO recommendations.</small>
          </label>
          <label className="client-field" htmlFor="client-manager">Account manager
            <span className="client-control">
              <UserRound size={15} aria-hidden="true" />
              <select id="client-manager" name="manager" disabled={!canWrite} value={manager} onChange={(event) => setManager(event.target.value)}>
                <option value="">Unassigned</option>
                {members.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </span>
            <small>Receives alerts for this client.</small>
          </label>
          <label className="client-field client-field-wide" htmlFor="client-website">Website
            <input id="client-website" name="url" type="url" maxLength={2048} disabled={!canWrite} placeholder="https://example.com"
              value={website} onChange={(event) => setWebsite(event.target.value)} />
          </label>
        </div>
      </section>
      <section className="panel client-card">
        <header><h2>Marketing objectives</h2><p>What this client wants to achieve. Used by Claude when generating recommendations.</p></header>
        {addingObjective ? <textarea className="client-objectives" rows={4} maxLength={3000} disabled={!canWrite} value={objectives}
          placeholder='Add goals like "Rank top 3 for clinic software in Kolkata".' onChange={(event) => setObjectives(event.target.value)} />
          : <div className="client-objective-empty">
            <span aria-hidden="true"><Target size={16} /></span>
            <strong>No objectives yet</strong>
            <p>Add goals like “Rank top 3 for clinic software in Kolkata”.</p>
            <div>
              {canWrite && <button type="button" className="button" onClick={() => setAddingObjective(true)}><Plus size={14} aria-hidden="true" /> Add objective</button>}
              <Link className="button secondary" href={`/clients/${client.id}?tab=knowledge`}>Open knowledge base</Link>
            </div>
          </div>}
      </section>
      <section className="panel client-card">
        <header className="client-card-heading">
          <div><h2>Regional preferences</h2><p>Leave as <strong>Inherit</strong> to use your organization’s defaults.</p></div>
          {canWrite && <button type="button" className="button secondary" onClick={resetRegion}>Reset to defaults</button>}
        </header>
        <div className="client-region-grid">
          <RegionSelect label="Country" value={country} inherited={org.country} choices={countryChoices} disabled={!canWrite} onChange={setCountry} />
          <RegionSelect label="Default currency" value={currency} inherited={org.currency} choices={currencyChoices} disabled={!canWrite} onChange={setCurrency} />
          <RegionSelect label="City / market" value={timezone} inherited={org.timezone} text={cityName(draftRegion.timezone)} choices={[]} disabled displayOnly />
          <RegionSelect label="Time zone" value={timezone} inherited={org.timezone} choices={zoneChoices} disabled={!canWrite} onChange={setTimezone} />
        </div>
      </section>
    </div>
    <aside className="client-overview-side">
      <section className="panel client-card">
        <header className="client-card-heading"><h2>Profile completeness</h2><strong data-complete={percent === 100}>{percent}%</strong></header>
        <progress value={percent} max={100} aria-label="Profile completeness" />
        <ul className="client-checks">{checks.map((item) => <li key={item.label} data-done={item.done}>
          <span aria-hidden="true">{item.done && <Check size={12} strokeWidth={3} />}</span>
          {item.label}
          {!item.done && item.action && canWrite && <button type="button" onClick={() => {
            if (item.focus) document.getElementById(item.focus)?.focus();
            else setAddingObjective(true);
          }}>{item.action}</button>}
        </li>)}</ul>
      </section>
      <section className="panel client-card">
        <h2>At a glance</h2>
        <dl className="client-glance">
          <div><dt>Status</dt><dd><i data-status={client.status} />{client.status}</dd></div>
          <div><dt>Industry</dt><dd>{industry.trim() || "Not set"}</dd></div>
          <div><dt>Account manager</dt><dd>{members.find(({ id }) => id === manager)?.name ?? "Unassigned"}</dd></div>
          <div><dt>Region</dt><dd>{place || "Not set"}</dd></div>
          <div><dt>Primary contact</dt><dd>{contact ? contact.name : <Link href={`/clients/${client.id}?tab=contacts`}>Add contact</Link>}</dd></div>
        </dl>
      </section>
      <section className="panel client-card">
        <header className="client-card-heading"><h2>Recent activity</h2><Link href={`/clients/${client.id}?tab=activity`}>View all</Link></header>
        {activity.length ? <ul className="client-activity">{activity.map((item) => <li key={item.id} data-tone={item.tone}>
          <span>{item.title}</span><small>{item.meta}</small>
        </li>)}</ul> : <p>No client changes recorded yet.</p>}
      </section>
    </aside>
    {canWrite && <div className="client-savebar">
      <p>{dirty && <><i aria-hidden="true" /> You have unsaved changes</>}{error && <span role="alert">{error}</span>}</p>
      <div>
        <button type="button" className="button secondary" disabled={!dirty || pending} onClick={discard}>Discard</button>
        <button className="button" disabled={!dirty || pending}>{pending ? "Saving…" : "Save changes"}</button>
      </div>
    </div>}
  </form>;
}

function RegionSelect({ label, value, inherited, text, choices, disabled, onChange, displayOnly = false }: {
  label: string; value: string | null; inherited: string | null; text?: string; choices: { code: string; label: string }[];
  disabled?: boolean; onChange?: (value: string | null) => void; displayOnly?: boolean;
}) {
  const shown = text ?? value ?? inherited ?? "";
  return <label className="client-field">{label}
    <span className="client-control" data-inherited={value === null && Boolean(inherited)}>
      {displayOnly ? <span className="client-readonly">{shown || "Not set"}</span> : <select aria-label={label} disabled={disabled} value={shown}
        onChange={(event) => onChange?.(event.target.value || null)}>
        <option value="">Not set</option>
        {choices.map((choice) => <option key={choice.code} value={choice.code}>{choice.label}</option>)}
      </select>}
      {value === null && inherited && <em>Inherited</em>}
    </span>
  </label>;
}
