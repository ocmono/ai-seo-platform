"use client";

import { useRef, useState, type FormEvent } from "react";
import { manageMember } from "@/app/(workspace)/actions";
import { editableRoles } from "@contracts/workspace";
import { Badge, PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";

export function Team() {
  const { active, members } = useWorkspace();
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
        setMessage("Invitation sent.");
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
    <section className="panel">
      {!inviting && error && <p className="error team-error" role="alert">{error}</p>}
      {message && <p className="team-error" role="status">{message}</p>}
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
  </>;
}
