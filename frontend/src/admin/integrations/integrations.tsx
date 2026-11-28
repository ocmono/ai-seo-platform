"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { saveEngine, testEngine } from "@/app/(workspace)/settings/integrations/actions";
import { aiProviders, seoStrategies, type EngineResult } from "@contracts/engines";
import { Badge, PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";

function EngineCard({ kind }: { kind: "ai" | "seo" }) {
  const { active, engines, projects, organization } = useWorkspace();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<EngineResult>();
  const ai = kind === "ai";
  const configured = ai ? engines.aiProvider : engines.seoStrategy;
  const websites = projects.filter((project) => project.url);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    form.set("workspace", active.id);
    form.set("kind", kind);
    setResult(undefined);
    setPending(true);
    try {
      setResult(await (form.get("operation") === "test" ? testEngine(form) : saveEngine(form)));
    } catch {
      setResult({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  return <section className="panel integration">
    <Badge value={configured ? "Configured" : "Not configured"} />
    <h2>{ai ? "AI provider" : "SEO engine"}</h2>
    <p>{ai ? "Choose a provider and verify access to its model." : "Run an on-page SEO check with Google PageSpeed Insights."}</p>
    {active.role === "Admin" ? <>
      <form className="stack-form engine-form" method="post" onSubmit={submit}
        key={ai ? `${engines.aiProvider}:${engines.aiModel}` : engines.seoStrategy ?? ""}>
        {ai ? <>
          <label>Provider<select name="provider" defaultValue={engines.aiProvider ?? aiProviders[0]}>
            {aiProviders.map((provider) => <option key={provider}>{provider}</option>)}
          </select></label>
          <label>Model ID<input name="model" defaultValue={engines.aiModel} maxLength={120} required /></label>
          <p>Manage API keys in <Link href="/settings/organization">Organization settings</Link>.</p>
        </> : <label>Device<select name="strategy" defaultValue={engines.seoStrategy ?? "mobile"}>
          {seoStrategies.map((strategy) => <option value={strategy} key={strategy}>{strategy === "mobile" ? "Mobile" : "Desktop"}</option>)}
        </select></label>}
        <div className="button-group">
          <button className="button" disabled={pending}>Save settings</button>
          {configured && <button className="button secondary" name="operation" value="clear" formNoValidate disabled={pending}>Clear settings</button>}
        </div>
      </form>
      {configured && <form className="stack-form engine-form" method="post" onSubmit={submit}>
        <input type="hidden" name="operation" value="test" />
        {!ai && <label>Project website<select name="project" defaultValue="" required>
          <option value="">Select a project</option>
          {websites.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label>}
        <div><button className="button secondary" disabled={pending || (!ai && !websites.length) || !(ai ? organization.policy.aiEnabled : organization.policy.seoEnabled)}>
          {pending ? "Working…" : ai ? "Test saved connection" : "Run SEO check"}
        </button></div>
        {!ai && !websites.length && <p>Add a project with a public website URL to run a check.</p>}
        {!(ai ? organization.policy.aiEnabled : organization.policy.seoEnabled) && <p>This engine is disabled in Organization settings.</p>}
      </form>}
      {result?.error && <p className="error engine-form" role="alert">{result.error}</p>}
      {result?.message && <p className="engine-form" role="status">{result.message}</p>}
    </> : configured && <p>{ai ? `${engines.aiProvider} · ${engines.aiModel}` : `PageSpeed Insights · ${engines.seoStrategy}`}</p>}
  </section>;
}

export function Integrations() {
  return <><PageHeading title="Integrations" description="Configure your workspace’s SEO engine and AI provider." />
    <div className="integration-grid">
      <EngineCard kind="seo" />
      <EngineCard kind="ai" />
      <section className="panel integration"><Badge value="Not connected" /><h2>Google Search Console</h2><p>Organic search performance</p></section>
      <section className="panel integration"><Badge value="Not connected" /><h2>File storage</h2><p>Project documents and media</p></section>
    </div>
  </>;
}
