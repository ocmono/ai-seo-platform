"use client";

import { useState, type FormEvent } from "react";
import { saveCredential, saveOrganization } from "@/app/(workspace)/settings/organization/actions";
import { PageHeading } from "@/components/records";
import { RegionalSettingsForm, RegionSummary } from "@/components/regional-settings-form";
import { useWorkspace } from "@/lib/organization-context";

export function OrganizationSettingsPage() {
  const { active, organization } = useWorkspace();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: string; message?: string }>();
  const { policy, workspacePolicy, monthlyUsed, credentials } = organization;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target, (event.nativeEvent as SubmitEvent).submitter);
    form.set("organization", active.id);
    setPending(true);
    setFeedback(undefined);
    try {
      const save = form.has("provider") ? saveCredential : saveOrganization;
      const result = await save(form);
      if (!result.error && form.has("provider")) target.reset();
      setFeedback(result);
    } catch {
      setFeedback({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  return <><PageHeading title="Organization settings" description={active.name} />
    <div className="integration-grid">
      <section className="panel integration"><h2>Regional defaults</h2>
        <RegionSummary region={organization.region} />
        {active.role === "Admin" && <RegionalSettingsForm region={organization.region} organizationId={active.id} />}
      </section>
      <section className="panel integration"><h2>Engine usage</h2>
        <p>{monthlyUsed} requests this month · {policy.monthlyEngineLimit ?? "No limit"}</p>
        {active.role === "Admin" && <form className="stack-form engine-form" method="post" onSubmit={submit}>
          <label>Organization name<input name="name" maxLength={120} required defaultValue={active.name} /></label>
          <label>Monthly engine request limit<input name="limit" type="number" min="0" max="9999999" step="1"
            defaultValue={workspacePolicy.monthlyEngineLimit ?? ""} placeholder="No limit" /></label>
          <label className="organization-check"><input type="checkbox" name="seo" defaultChecked={workspacePolicy.seoEnabled} />Enable SEO checks</label>
          <label className="organization-check"><input type="checkbox" name="ai" defaultChecked={workspacePolicy.aiEnabled} />Enable AI model checks</label>
          <label className="organization-check"><input type="checkbox" name="shared" defaultChecked={policy.allowSharedCredentials} />Allow shared API keys when enabled by the platform</label>
          <div><button className="button" disabled={pending}>Save organization</button></div>
        </form>}
      </section>
      {active.role === "Admin" && <section className="panel integration"><h2>Provider API keys</h2>
        <p>{credentials.length ? `Keys saved for ${credentials.join(", ")}.` : "No organization-specific keys saved."}</p>
        <form className="stack-form engine-form" method="post" onSubmit={submit}>
          <label>Provider<select name="provider"><option>Anthropic</option><option>OpenAI</option><option>PageSpeed</option></select></label>
          <label>API key<input type="password" name="key" autoComplete="new-password" maxLength={1000} required /></label>
          <div className="button-group">
            <button className="button" disabled={pending}>Save key</button>
            <button className="button secondary" name="operation" value="clear" formNoValidate disabled={pending}>Remove key</button>
          </div>
        </form>
      </section>}
    </div>
    {feedback?.error && <p className="error engine-form" role="alert">{feedback.error}</p>}
    {feedback?.message && <p className="engine-form" role="status">{feedback.message}</p>}
  </>;
}
