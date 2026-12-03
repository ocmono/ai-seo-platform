"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";
import { manageMember } from "@/app/(workspace)/actions";
import { editableRoles } from "@contracts/workspace";
import { Badge, PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";

export type PendingInvitation = { email: string; role: string; expiresAt: string };

export function Team({ pendingInvitations }: { pendingInvitations: PendingInvitation[] }) {
  const { active, members } = useWorkspace();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const invitation = useRef<HTMLDialogElement>(null);
  const [inviting, setInviting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(element, submitter);
    if (!form.has("operation")) form.set("operation", "change");
    if (form.get("operation") === "remove" &&
      !window.confirm("Remove this member? Their tasks in this workspace will become unassigned.")) return;
    form.set("workspace", active.id);
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await manageMember(form);
      if (result.error) setError(result.error);
      else if (form.get("operation") === "add") {
        element.reset();
        invitation.current?.close();
        setMessage("Invitation sent. The invitee joins the team after accepting it.");
        router.refresh();
      }
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <><PageHeading title="Team" description="See who can access this workspace and what they can do."
    action={active.role === "Admin" && <button type="button" className="button" aria-haspopup="dialog" disabled={pending}
      onClick={() => { setError(""); setMessage(""); setInviting(true); invitation.current?.showModal(); }}>Invite member</button>} />
    {active.role === "Admin" && <dialog ref={invitation} className="dialog" aria-labelledby="team-invitation-title"
      onCancel={(event) => { if (pending) event.preventDefault(); }} onClose={() => { setInviting(false); setError(""); }}>
      <form method="post" onSubmit={submit}>
        <h2 id="team-invitation-title">Invite member</h2>
        <input type="hidden" name="operation" value="add" />
        <label>Invitee email<input name="email" type="email" maxLength={254} required /></label>
        <label>Role<select name="role" defaultValue="Viewer">{editableRoles.map((role) => <option key={role}>{role}</option>)}</select></label>
        {inviting && error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={pending} onClick={() => invitation.current?.close()}>Cancel</button>
          <button className="button" disabled={pending}>{pending ? "Sending…" : "Send invitation"}</button>
        </div>
      </form>
    </dialog>}
    {!inviting && error && <p className="error team-error" role="alert">{error}</p>}
    <div style={{ display: "grid", gap: 16 }}>
    {message && <div className="panel-header panel" style={{ justifyContent: "flex-start", background: "#eaf7f0", color: "#176249" }} role="status">
      <CircleCheck size={18} aria-hidden="true" />{message}
    </div>}
    <section className="panel" aria-labelledby="team-members-heading">
      <header className="panel-header" style={{ justifyContent: "flex-start" }}>
        <h2 id="team-members-heading">Members</h2><Badge value={String(members.length)} />
      </header>
      <ul className="deadline-list team-list">{members.map((member) => <li key={member.id}>
        <span className="avatar" aria-hidden="true">{member.name.slice(0, 2).toUpperCase()}</span>
        <div><strong>{member.name}</strong><small>{member.email}</small></div>
        {active.role === "Admin" && member.role !== "Admin" ? <form className="member-actions" onSubmit={submit} key={member.role}>
          <input type="hidden" name="member" value={member.id} />
          <select name="role" aria-label={`Role for ${member.name}`} defaultValue={member.role}>
            {editableRoles.map((role) => <option key={role}>{role}</option>)}
          </select>
          <button className="button secondary" name="operation" value="change" disabled={pending}>Save role</button>
          <button className="button secondary" name="operation" value="remove" disabled={pending}>Remove</button>
        </form> : <Badge value={member.role} />}
      </li>)}</ul>
    </section>
    {active.role === "Admin" && pendingInvitations.length > 0 && <section className="panel" aria-labelledby="team-pending-heading">
      <header className="panel-header" style={{ justifyContent: "flex-start" }}>
        <h2 id="team-pending-heading">Pending invitations</h2><Badge value={String(pendingInvitations.length)} />
      </header>
      <ul className="deadline-list team-list">{pendingInvitations.map(({ email, role, expiresAt }) => <li key={email}>
        <span className="avatar" aria-hidden="true">{email.slice(0, 2).toUpperCase()}</span>
        <div><strong>{email}</strong><small>{role} · Expires {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(expiresAt))} UTC</small></div>
        <Badge value="Pending" />
      </li>)}</ul>
    </section>}
    </div>
  </>;
}
