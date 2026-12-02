"use client";

import { useActionState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { updatePlatformOrganization } from "@/app/platform/organizations/actions";
import { RegionalFields } from "@/components/regional-preferences";
import type { RegionalPreferences } from "@contracts/regional";

export function OrganizationForm({ id, operation, children, label = "Save changes" }: {
  id: string; operation: "details" | "member" | "access" | "budget"; children: ReactNode; label?: string;
}) {
  const [result, action, pending] = useActionState(updatePlatformOrganization, { error: "" });
  return <form action={action} className="stack-form console-management-form">
    <input type="hidden" name="organization" value={id} />
    <input type="hidden" name="operation" value={operation} />
    {children}
    <div><button className="button" disabled={pending}>{pending ? "Saving…" : label}</button></div>
    {result.error ? <p className="error" role="alert">{result.error}</p> : "message" in result && <p role="status">{result.message}</p>}
  </form>;
}

export function OrganizationDrawer({ id, name, website, type, region, closeHref }: {
  id: string; name: string; website: string; type: string | null; region: RegionalPreferences; closeHref: string;
}) {
  const router = useRouter();
  return <dialog className="dialog console-org-drawer" aria-labelledby="edit-org-title"
    ref={(element) => { if (element && !element.open) element.showModal(); }}
    onClose={() => router.replace(closeHref, { scroll: false })}>
    <div className="console-section-heading"><h2 id="edit-org-title">Edit organization</h2>
      <form method="dialog"><button className="button secondary">Close</button></form></div>
    <OrganizationForm id={id} operation="details">
      <label>Organization name<input name="name" defaultValue={name} required maxLength={120} /></label>
      <label>Website<input name="url" type="url" defaultValue={website} maxLength={2048} /></label>
      <label>Organization type<select name="type" defaultValue={type ?? ""}>
        <option value="">Unspecified</option>
        {["Marketing agency", "Business / Brand", "Freelancer", "Enterprise"].map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <RegionalFields initial={region} required={false} />
    </OrganizationForm>
  </dialog>;
}
