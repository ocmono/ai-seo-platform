import { RegionalFields } from "@/components/regional-preferences";

export function OrganizationFields({ requestId, additional }: { requestId: string; additional: boolean }) {
  return <>
    <input type="hidden" name="request" value={requestId} />
    <input type="hidden" name="additional" value={String(additional)} />
    <label>Organization name<input name="name" autoComplete="organization" maxLength={120} required /></label>
    <label>Organization type<select name="type" defaultValue="" required>
      <option value="">Select an organization type</option>
      {["Marketing agency", "Business / Brand", "Freelancer", "Enterprise"].map((type) => <option key={type}>{type}</option>)}
    </select></label>
    <label>Website (optional)<input name="url" type="url" autoComplete="url" placeholder="https://example.com" /></label>
    <RegionalFields suggest />
    <p>You can adjust these preferences later in Organization settings.</p>
  </>;
}
