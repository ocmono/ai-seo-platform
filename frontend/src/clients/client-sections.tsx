"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { updateClientProfile } from "@/app/(workspace)/clients/actions";
import { Badge, Empty, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { TaskList } from "@/tasks/tasks";
import { knowledgeFields, type ClientContact, type ClientKnowledge } from "@contracts/client-profile";
import type { Client, Project } from "@contracts/workspace";
import { ClientOverview } from "./client-overview";

export const clientTabs = [
  ["overview", "Overview"], ["contacts", "Contacts"], ["projects", "Projects"], ["services", "Services"],
  ["knowledge", "Knowledge base"], ["tasks", "Tasks"], ["calendar", "Calendar"], ["assets", "Assets & documents"],
  ["integrations", "Integrations"], ["reports", "Reports"], ["activity", "Activity"],
] as const;

export type ClientDetailData = {
  knowledge: ClientKnowledge; contacts: ClientContact[];
  activity: { id: string; description: string; created: string }[];
  audits: { id: string; project: string; source: string; strategy: string; score: number | null; status: string; recommendations: number; day: string }[];
  links: { id: string; kind: "asset" | "integration"; name: string; url: string }[];
  since: string | null;
};

function ProfileForm({ id, operation, children, label = "Save changes", close }: {
  id: string; operation: string; children?: ReactNode; label?: string; close?: () => void;
}) {
  const { active } = useWorkspace();
  const [result, submit, pending] = useActionState(async (previous: Awaited<ReturnType<typeof updateClientProfile>>, form: FormData) => {
    const next = await updateClientProfile(previous, form);
    if (!next.error) close?.();
    return next;
  }, { error: "" });
  return <form className="stack-form client-form" action={submit}>
    <input type="hidden" name="workspace" value={active.id} />
    <input type="hidden" name="client" value={id} />
    <input type="hidden" name="operation" value={operation} />
    {children}
    {result.error ? <p className="error" role="alert">{result.error}</p> : "message" in result && <p role="status">{result.message}</p>}
    <div className={close ? "dialog-actions" : undefined}>
      {close && <button type="button" className="button secondary" onClick={close} disabled={pending}>Cancel</button>}
      <button className={operation === "archive" ? "button danger" : "button"} disabled={pending}>{pending ? "Saving…" : label}</button>
    </div>
  </form>;
}

function ContactFields({ contact }: { contact?: ClientContact }) {
  return <>
    {contact && <input type="hidden" name="contact" value={contact.id} />}
    <div className="form-grid">
      <label>Name<input name="name" required maxLength={120} defaultValue={contact?.name} /></label>
      <label>Role<input name="title" maxLength={120} defaultValue={contact?.title} /></label>
      <label>Email<input name="email" type="email" maxLength={254} defaultValue={contact?.email} /></label>
      <label>Phone<input name="phone" type="tel" maxLength={50} defaultValue={contact?.phone} /></label>
    </div>
  </>;
}

export function ClientSections({ tab, client, projects, detail, archive }: {
  tab: typeof clientTabs[number][0]; client: Client; projects: Project[]; detail: ClientDetailData; archive: boolean;
}) {
  const { active, tasks } = useWorkspace();
  const router = useRouter();
  const [addingContact, setAddingContact] = useState(false);
  const canWrite = active.role !== "Viewer";
  const projectIds = new Set(projects.map(({ id }) => id));
  const clientTasks = tasks.filter((task) => projectIds.has(task.projectId));
  const href = `/clients/${client.id}`;
  const archiveDialog = archive && canWrite && client.status !== "Archived" && <dialog className="dialog" aria-labelledby="archive-client-heading"
    ref={(element) => { if (element && !element.open) element.showModal(); }} onClose={() => router.replace(href)}>
    <h2 id="archive-client-heading">Archive {client.name}?</h2>
    <p>Archived clients stay available through the status filter. Their projects, tasks, and history are preserved.</p>
    <ProfileForm id={client.id} operation="archive" label="Archive client" />
    <form method="dialog" className="dialog-actions"><button className="button secondary">Close</button></form>
  </dialog>;
  let content: ReactNode;
  switch (tab) {
    case "overview":
      return <><ClientOverview client={client} projects={projects} detail={detail} />{archiveDialog}</>;
    case "contacts":
      content = canWrite ? <div className="client-stack">
        {detail.contacts.length === 0 && <p>No contacts added.</p>}
        {detail.contacts.map((contact) => <details className="client-contact" key={contact.id}>
          <summary><strong>{contact.name}</strong>{contact.title && ` · ${contact.title}`}{contact.email && ` · ${contact.email}`}</summary>
          <ProfileForm id={client.id} operation="contact"><ContactFields contact={contact} /></ProfileForm>
          <details><summary>Remove contact</summary><ProfileForm id={client.id} operation="remove-contact" label="Confirm removal">
            <input type="hidden" name="contact" value={contact.id} />
          </ProfileForm></details>
        </details>)}
        {addingContact && <dialog className="dialog" aria-labelledby="add-contact-heading"
          ref={(element) => { if (element && !element.open) element.showModal(); }} onClose={() => setAddingContact(false)}>
          <h2 id="add-contact-heading">Add contact</h2>
          <ProfileForm id={client.id} operation="contact" label="Add contact" close={() => setAddingContact(false)}><ContactFields /></ProfileForm>
        </dialog>}
      </div> : <Empty>Contact details are available to workspace Admins and Editors.</Empty>;
      break;
    case "services":
      content = <>{client.services?.length ? <ul>{client.services.map((service) => <li key={service}>{service}</li>)}</ul> : <p>No services recorded.</p>}
        {canWrite && <ProfileForm id={client.id} operation="services"><label>Contracted services, one per line
          <textarea name="services" rows={5} maxLength={1200} defaultValue={client.services?.join("\n")} />
        </label></ProfileForm>}
      </>;
      break;
    case "knowledge": {
      const fields = Object.entries(knowledgeFields) as [keyof ClientKnowledge, string][];
      content = <><p>Claude SEO uses these notes to tailor recommendations for this client.</p>
        {canWrite ? <ProfileForm id={client.id} operation="knowledge">
          {fields.map(([key, label]) => <label key={key}>{label}<textarea name={key} rows={3} maxLength={3000} defaultValue={detail.knowledge[key]} /></label>)}
        </ProfileForm> : <dl className="client-knowledge">{fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd className="client-note">{detail.knowledge[key] || "—"}</dd></div>)}</dl>}
      </>;
      break;
    }
    case "tasks": content = <TaskList tasks={clientTasks} />; break;
    case "calendar":
      content = <><Link className="back-link" href={`/calendar?client=${client.id}`}>Open client calendar</Link>
        <TaskList tasks={clientTasks.filter(({ due }) => due).sort((a, b) => a.due.localeCompare(b.due))} /></>;
      break;
    case "reports":
      content = <><p>{clientTasks.filter(({ status }) => status === "Done").length} of {clientTasks.length} tasks completed.</p>
        {detail.audits.length ? <Table columns={["Project", "Report source", "Status", "Lighthouse SEO"]}>{detail.audits.map((audit) => <tr key={audit.id}>
          <td>{audit.project}</td><td>{audit.source}</td><td><Badge value={audit.status} /></td><td>{audit.score === null ? "—" : `${audit.score}/100`}</td>
        </tr>)}</Table> : <p>No SEO runs recorded for this client.</p>}
      </>;
      break;
    case "integrations":
    case "assets": {
      const kind = tab === "assets" ? "asset" : "integration";
      const links = detail.links.filter((link) => link.kind === kind);
      content = <>
        {kind === "integration" ? <><p>{client.website || "No client website saved."}</p>
          <Link href="/settings/integrations">Open workspace integrations</Link></> : <p>Save links to client files and deliverables.</p>}
        {links.length ? <ul className="client-stack">{links.map((link) => <li key={link.id}>
          <a href={link.url} target="_blank" rel="noreferrer">{link.name}</a>
          {canWrite && <details><summary>Remove link</summary><ProfileForm id={client.id} operation="remove-link" label="Confirm removal">
            <input type="hidden" name="link" value={link.id} />
          </ProfileForm></details>}
        </li>)}</ul> : <p>No reference links saved.</p>}
        {canWrite && <ProfileForm id={client.id} operation="link" label="Add link">
          <input type="hidden" name="kind" value={kind} />
          <label>Name<input name="name" required maxLength={120} /></label>
          <label>URL<input name="url" type="url" required maxLength={2048} /></label>
        </ProfileForm>}
      </>;
      break;
    }
    case "activity":
      content = detail.activity.length ? <Table columns={["Change", "Time (UTC)"]}>{detail.activity.map((row) =>
        <tr key={row.id}><td>{row.description}</td><td>{row.created}</td></tr>)}</Table> : <p>No client changes recorded yet.</p>;
      break;
  }
  return <section className="panel integration client-section">
    <div className={tab === "contacts" && canWrite ? "client-contacts-heading" : undefined}>
      <h2>{clientTabs.find(([key]) => key === tab)?.[1]}</h2>
      {tab === "contacts" && canWrite && <button type="button" className="button" onClick={() => setAddingContact(true)}>
        <Plus size={16} aria-hidden="true" /> Add contact
      </button>}
    </div>
    {content}
    {archiveDialog}
  </section>;
}
