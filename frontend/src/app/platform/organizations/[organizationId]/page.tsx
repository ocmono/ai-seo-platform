import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, CreditCard, Cpu, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";
import { Badge, Table } from "@/components/records";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { Catalog, engineCatalog, moduleCatalog } from "@/platform-admin/catalog";
import { ConsoleMetrics } from "@/platform-admin/metrics";
import { OrganizationDrawer, OrganizationForm } from "@/platform-admin/organizations/editor";

const tabs = {
  overview: "Overview", members: "Members", modules: "Modules", engines: "Engines",
  providers: "AI Providers", integrations: "Integrations", usage: "Usage", billing: "Billing", activity: "Activity",
} as const;
type Tab = keyof typeof tabs;

type Organization = RowDataPacket & {
  id: string; name: string; website: string; organization_type: string | null;
  country: string | null; currency: string | null; timezone: string | null; members: number; requests: number;
};

function DetailPanel({ title, fields }: { title: string; fields: [string, ReactNode][] }) {
  return <section className="panel console-panel console-org-dialog"><h2>{title}</h2><dl>
    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}
  </dl></section>;
}

async function Management({ tab, org }: { tab: Tab; org: Organization }) {
  const id = org.id;
  if (tab === "overview") return <div className="console-overview">
    <DetailPanel title="Organization details" fields={[
      ["Organization name", org.name], ["Organization type", org.organization_type], ["Country", org.country],
      ["Currency", org.currency], ["Time zone", org.timezone],
    ]} />
    <DetailPanel title="Account details" fields={[
      ["Organization ID", id], ["Owner", null], ["Status", null], ["Created on", null], ["Subscription", null],
    ]} />
  </div>;
  if (tab === "members") {
    const [[members], [invites]] = await Promise.all([
      database().execute<(RowDataPacket & { id: string; name: string; email: string; role: string })[]>(
        "SELECT u.id, u.name, u.email, m.role FROM members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY u.name", [id]),
      database().execute<(RowDataPacket & { email: string; role: string; expires_at: string })[]>(
        "SELECT email, role, expires_at FROM organization_invitations WHERE workspace_id = ? AND expires_at > UTC_TIMESTAMP() ORDER BY expires_at", [id]),
    ]);
    return <div className="console-management-stack">
      <section className="panel console-panel"><h2>Members</h2>
        {members.length ? <Table columns={["Name", "Email", "Role", "Change role"]}>{members.map((member) => <tr key={member.id}>
          <td>{member.name}</td><td>{member.email}</td><td>{member.role}</td>
          <td>{member.role === "Admin" ? "—" : <OrganizationForm id={id} operation="member" label="Save role">
            <input type="hidden" name="member" value={member.id} />
            <select aria-label={`Role for ${member.name}`} name="role" defaultValue={member.role}><option>Editor</option><option>Viewer</option></select>
          </OrganizationForm>}</td>
        </tr>)}</Table> : <p>No members.</p>}
      </section>
      <section className="panel console-panel"><h2>Pending invitations</h2>
        {invites.length ? <Table columns={["Email", "Role", "Expires (UTC)"]}>{invites.map((invite) =>
          <tr key={invite.email}><td>{invite.email}</td><td>{invite.role}</td><td>{invite.expires_at}</td></tr>)}</Table> : <p>No pending invitations.</p>}
      </section>
    </div>;
  }
  if (tab === "modules") return <Catalog title="Platform module availability" entries={moduleCatalog} variant="cards" modules filter />;
  if (tab === "engines" || tab === "providers") {
    const [[policy]] = await database().execute<(RowDataPacket & {
      platform_seo_enabled: number; platform_ai_enabled: number; platform_engine_limit: number | null;
    })[]>("SELECT platform_seo_enabled, platform_ai_enabled, platform_engine_limit FROM organization_policies WHERE workspace_id = ?", [id]);
    if (tab === "engines") return <div className="console-management-stack">
      <section className="panel console-panel"><h2>Engine access</h2>
        <OrganizationForm id={id} operation="access">
          <label className="organization-check"><input type="checkbox" name="seo" defaultChecked={Boolean(policy?.platform_seo_enabled ?? 1)} />Allow SEO engines</label>
          <label className="organization-check"><input type="checkbox" name="ai" defaultChecked={Boolean(policy?.platform_ai_enabled ?? 1)} />Allow AI requests</label>
        </OrganizationForm>
      </section><Catalog title="Engine availability" entries={engineCatalog} />
    </div>;
    const [[setting]] = await database().execute<(RowDataPacket & { ai_provider: string | null; ai_model: string })[]>(
      "SELECT ai_provider, ai_model FROM workspace_engines WHERE workspace_id = ?", [id]);
    return <div className="console-management-stack">
      <DetailPanel title="Configured AI provider" fields={[["Provider", setting?.ai_provider], ["Model", setting?.ai_model]]} />
      <section className="panel console-panel"><h2>Request budget</h2>
        <OrganizationForm id={id} operation="budget"><label>Platform monthly engine request cap
          <input type="number" min={0} max={9999999} name="limit" defaultValue={policy?.platform_engine_limit ?? ""} placeholder="No platform cap" />
        </label></OrganizationForm>
      </section>
    </div>;
  }
  if (tab === "usage") {
    const [jobs] = await database().execute<(RowDataPacket & { id: string; project_name: string; engine: string; status: string; updated: string | null })[]>(
      `SELECT id, project_name, IF(source_audit_id IS NULL, 'PageSpeed Insights', 'Claude SEO') AS engine,
       status, COALESCE(finished_at, created_at) AS updated FROM seo_audit_runs WHERE workspace_id = ?
       ORDER BY COALESCE(finished_at, created_at) DESC LIMIT 25`, [id]);
    return <section className="panel console-panel"><h2>Recent jobs</h2>
      {jobs.length ? <Table columns={["Project", "Engine", "Status", "Updated (UTC)"]}>{jobs.map((job) => <tr key={job.id}>
        <td>{job.project_name}</td><td>{job.engine}</td><td><Badge value={job.status} /></td><td>{job.updated ?? "—"}</td>
      </tr>)}</Table> : <p>No jobs recorded.</p>}
    </section>;
  }
  if (tab === "activity") {
    const [entries] = await database().execute<(RowDataPacket & { id: string; description: string; actor: string; created_at: string })[]>(
      `SELECT a.id, a.description, COALESCE(u.name, a.actor_id) AS actor, a.created_at FROM platform_organization_audit a
       LEFT JOIN users u ON u.id = a.actor_id WHERE a.workspace_id = ? ORDER BY a.created_at DESC LIMIT 50`, [id]);
    return <section className="panel console-panel"><h2>Platform administrative changes</h2>
      {entries.length ? <Table columns={["Change", "Administrator", "Time (UTC)"]}>{entries.map((entry) =>
        <tr key={entry.id}><td>{entry.description}</td><td>{entry.actor}</td><td>{entry.created_at}</td></tr>)}</Table> : <p>No changes recorded.</p>}
    </section>;
  }
  if (tab === "integrations") {
    const [rows] = await database().execute<(RowDataPacket & { provider: string })[]>(
      "SELECT provider FROM organization_credentials WHERE workspace_id = ? ORDER BY provider", [id]);
    return <DetailPanel title="Integrations" fields={[["Services with organization keys", rows.map(({ provider }) => provider).join(", ")]]} />;
  }
  return <section className="panel console-panel"><h2>Subscription and billing</h2><p>Billing is unavailable.</p></section>;
}

// This page reads the session and organization records, so it is allowed to block.
export const instant = false;

export default async function Page({ params, searchParams }: {
  params: Promise<{ organizationId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePlatformAdmin();
  const [{ organizationId }, query] = await Promise.all([params, searchParams]);
  const tab = typeof query.tab === "string" && Object.hasOwn(tabs, query.tab) ? query.tab as Tab : "overview";
  const [[org]] = await database().execute<Organization[]>(
    `SELECT w.*, (SELECT COUNT(*) FROM members m WHERE m.workspace_id = w.id) AS members, COALESCE(u.requests, 0) AS requests
      FROM workspaces w JOIN platform_admins a ON a.user_id = ?
      LEFT JOIN organization_usage u ON u.workspace_id = w.id AND u.month_key = DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m')
      WHERE w.id = ?`, [actor.id, organizationId]);
  if (!org) notFound();
  const href = `/platform/organizations/${org.id}`;
  const tabHref = `${href}?tab=${tab}`;
  return <>
    <div className="page-heading">
      <div className="console-detail-heading"><span className="console-icon" aria-hidden="true">{org.name.slice(0, 2).toUpperCase()}</span>
        <div><h1>{org.name}</h1>{/^https?:\/\//i.test(org.website) && <a href={org.website}>{org.website}</a>}</div>
      </div>
      <Link className="button secondary" href={`${tabHref}&edit=1`}>Edit details</Link>
    </div>
    <ConsoleMetrics items={[
      { label: "Members", value: Number(org.members), icon: <Users /> },
      { label: "Engine requests this month", value: Number(org.requests), icon: <Activity /> },
      { label: "Current plan", value: "—", icon: <CreditCard /> },
      { label: "AI token usage", value: "—", icon: <Cpu /> },
    ]} />
    <nav className="console-org-tabs" aria-label="Organization details">
      {Object.entries(tabs).map(([key, label]) => <Link key={key} href={`${href}?tab=${key}`} aria-current={key === tab ? "page" : undefined}>{label}</Link>)}
    </nav>
    <Management tab={tab} org={org} />
    {query.edit === "1" && <OrganizationDrawer id={org.id} name={org.name} website={org.website} type={org.organization_type}
      region={{ country: org.country, currency: org.currency, timezone: org.timezone }} closeHref={tabHref} />}
  </>;
}
