"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Cloud, FileImage, Globe, HardDrive, Link2, Search, Sparkles, X } from "lucide-react";
import { configureIntegration, loadModels, saveEngine, testEngine } from "@/app/(workspace)/settings/integrations/actions";
import { dispatchSeoAction } from "@/app/(workspace)/seo/actions";
import { aiProviders, seoStrategies, type EngineResult, type EngineSettings } from "@contracts/engines";
import { Badge, PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { SearchConsoleSettings } from "@/marketing/search-console";

type Provider = NonNullable<EngineSettings["aiProvider"]>;

export function AiProviders() {
  const { active, engines, organization } = useWorkspace();
  const [provider, setProvider] = useState<Provider>(engines.aiProvider ?? aiProviders[0]);
  const [retry, setRetry] = useState(0);
  const [modelResponse, setModelResponse] = useState<{ key: string; models: string[]; error: string }>();
  const request = useRef<{ key: string; promise: ReturnType<typeof loadModels> } | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<EngineResult>();
  const canLoad = active.role === "Admin" && organization.policy.aiEnabled;
  const loadKey = `${active.id}:${provider}:${retry}`;
  const loaded = modelResponse?.key === loadKey ? modelResponse : undefined;
  const loading = canLoad && !loaded;
  const choices = [...new Set([...(provider === engines.aiProvider && engines.aiModel ? [engines.aiModel] : []), ...(loaded?.models ?? [])])];

  useEffect(() => {
    if (!canLoad) return;
    if (request.current?.key !== loadKey) {
      const form = new FormData();
      form.set("workspace", active.id);
      form.set("provider", provider);
      request.current = { key: loadKey, promise: loadModels(form) };
    }
    let current = true;
    void request.current.promise.then(
      (response) => { if (current) setModelResponse({ key: loadKey, ...response }); },
      () => { if (current) setModelResponse({ key: loadKey, models: [], error: "Could not load models. Try again." }); },
    );
    return () => { current = false; };
  }, [active.id, canLoad, loadKey, provider]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    form.set("workspace", active.id);
    form.set("kind", "ai");
    setPending(true);
    setResult(undefined);
    try {
      switch (form.get("operation")) {
        case "test":
          setResult(await testEngine(form));
          break;
        default:
          setResult(await saveEngine(form));
      }
    } catch {
      setResult({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  return <><PageHeading title="AI Providers" description={active.name} />
    <section className="panel integration">
      <h2>Default provider</h2>
      <p>{engines.aiProvider ? `${engines.aiProvider} · ${engines.aiModel}` : "No default model configured."}</p>
      {active.role === "Admin" && <form className="stack-form engine-form" onSubmit={submit}>
        <label>Provider<select name="provider" value={provider} disabled={pending} onChange={(event) => {
          setProvider(event.target.value as Provider);
          setRetry((value) => value + 1);
          setResult(undefined);
        }}>{aiProviders.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>Model<select name="model" key={provider} required disabled={loading || !choices.length} defaultValue={provider === engines.aiProvider ? engines.aiModel : ""}>
          <option value="">{loading ? "Loading models…" : "Select a model"}</option>{choices.map((model) => <option key={model}>{model}</option>)}
        </select></label>
        {loaded?.error ? <p className="error" role="alert">{loaded.error}</p>
          : loaded && !loaded.models.length && <p role="status">The provider returned no compatible models.</p>}
        <p>Manage API keys in <Link href="/settings/organization">Organization settings</Link>.</p>
        <div className="button-group">
          <button className="button secondary" type="button" onClick={() => setRetry((value) => value + 1)} disabled={pending || loading || !canLoad}>Reload models</button>
          <button className="button" name="operation" value="save" disabled={pending || loading || !choices.length}>Save settings</button>
          {engines.aiProvider && <button className="button secondary" name="operation" value="test" formNoValidate disabled={pending || !organization.policy.aiEnabled}>Test saved connection</button>}
          {engines.aiProvider && <button className="button secondary" name="operation" value="clear" formNoValidate disabled={pending}>Clear settings</button>}
        </div>
        <Feedback result={result} />
      </form>}
    </section>
  </>;
}

function Feedback({ result }: { result?: EngineResult }) {
  if (!result) return null;
  return result.error ? <p className="error" role="alert">{result.error}</p> : <p role="status">{result.message}</p>;
}

export function SeoAudit({ projectId = "" }: { projectId?: string }) {
  const { active, projects, engines, organization } = useWorkspace();
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<EngineResult>();
  const websites = projects.filter((project) => project.url);
  const enabled = organization.policy.seoEnabled;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("workspace", active.id);
    form.set("kind", "seo");
    setPending(true);
    setResult(undefined);
    try {
      form.set("intent", "quick-check");
      setResult(await dispatchSeoAction(form));
    } catch {
      setResult({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  return <section className="panel integration" id="seo-audit">
    <h2>PageSpeed Insights audit</h2>
    <p>Check the Lighthouse SEO category for a project website.</p>
    {active.role !== "Viewer" && <form className="stack-form engine-form" onSubmit={submit}>
      <label>Project website<select name="project" required defaultValue={projectId}>
        <option value="">Select a project</option>{websites.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}
      </select></label>
      <label>Device<select name="strategy" defaultValue={engines.seoStrategy ?? "mobile"}>
        {seoStrategies.map((strategy) => <option key={strategy} value={strategy}>{strategy === "mobile" ? "Mobile" : "Desktop"}</option>)}
      </select></label>
      {!websites.length && <p>Add a public URL to a project to run an audit.</p>}
      {!enabled && <p>SEO checks are disabled in Organization settings.</p>}
      <div><button className="button" disabled={pending || !enabled || !websites.length}>{pending ? "Queueing audit…" : "Run SEO audit"}</button></div>
      <Feedback result={result} />
    </form>}
  </section>;
}

export function Integrations() {
  const router = useRouter();
  const { active, organization } = useWorkspace();
  const [category, setCategory] = useState("All");
  const [selected, setSelected] = useState<string>();
  const [result, setResult] = useState<EngineResult>();
  const [pending, setPending] = useState(false);
  const admins = active.role === "Admin";
  const integrationRows = [
    { id: "gsc", name: "Google Search Console", description: "Google Search clicks, impressions and top queries.", category: "SEO & Analytics", status: organization.credentials.includes("Search Console") ? "Connected" : "Not connected", icon: Search, action: "search-console" },
    { id: "ga4", name: "Google Analytics 4", description: "Website traffic, engagement and conversions.", category: "SEO & Analytics", status: "Not connected", icon: Globe, action: "connect" },
    { id: "pagespeed", name: "PageSpeed Insights", description: "Website speed and performance diagnostics.", category: "SEO & Analytics",
      status: result?.error.toLowerCase().includes("quota") ? "Quota exceeded" : organization.credentials.includes("PageSpeed") ? "Connected" : "Available", icon: GaugeIcon, action: "pagespeed" },
    { id: "gbp", name: "Google Business Profile", description: "Local search performance and business reviews.", category: "SEO & Analytics", status: "Not connected", icon: MapIcon, action: "connect" },
    { id: "anthropic", name: "Anthropic Claude", description: "AI research, analysis and content generation.", category: "AI Providers",
      status: organization.credentials.includes("Anthropic") ? "Connected" : "Not configured", icon: Sparkles, action: "provider" },
    { id: "openai", name: "OpenAI", description: "Language and image generation models.", category: "AI Providers",
      status: organization.credentials.includes("OpenAI") ? "Connected" : "Not configured", icon: Sparkles, action: "provider" },
    { id: "gemini", name: "Google Gemini", description: "Multimodal AI and image generation.", category: "AI Providers", status: "Planned", icon: Sparkles, action: "planned" },
    { id: "spaces", name: "DigitalOcean Spaces", description: "Persistent document and media storage.", category: "Storage", status: "Not connected", icon: Cloud, action: "planned" },
    { id: "local-storage", name: "Local Storage", description: "Local development and Docker file storage.", category: "Storage", status: "Available", icon: HardDrive, action: "storage" },
    { id: "wordpress", name: "WordPress", description: "Website content and blog publishing.", category: "Publishing", status: "Not connected", icon: FileImage, action: "planned" },
    { id: "drupal", name: "Drupal", description: "Content management and publishing.", category: "Publishing", status: "Not connected", icon: FileImage, action: "planned" },
    { id: "meta-ads", name: "Meta Ads", description: "Advertising accounts and campaign performance.", category: "Advertising", status: "Planned", icon: Globe, action: "planned" },
  ] as const;
  const categories = ["All", "SEO & Analytics", "AI Providers", "Storage", "Publishing", "Advertising"];
  const visible = integrationRows.filter((item) => category === "All" || item.category === category);
  const activeCount = integrationRows.filter((item) => item.status === "Connected" || item.status === "Available").length;
  const attentionCount = integrationRows.filter((item) => item.status === "Quota exceeded" || item.status === "Not configured").length;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    form.set("workspace", active.id);
    setPending(true);
    setResult(undefined);
    try {
      setResult(await configureIntegration(form));
    } catch {
      setResult({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  function open(item: typeof integrationRows[number]) {
    setResult(undefined);
    if (item.action === "pagespeed") {
      router.push("/seo#seo-audit");
      return;
    }
    setSelected(item.id);
  }

  const selectedItem = integrationRows.find((item) => item.id === selected);
  const selectedProvider = selected === "anthropic" ? "Anthropic" : "OpenAI";

  return <><PageHeading title="Integrations" description="Connect your marketing tools, AI providers and workspace services." />
    <div className="integration-summary">
      <StatCard label="Connected or available" value={activeCount} icon={<Check aria-hidden="true" />} />
      <StatCard label="Needs attention" value={attentionCount} icon={<AlertTriangle aria-hidden="true" />} />
      <StatCard label="Available services" value={integrationRows.length} icon={<Link2 aria-hidden="true" />} />
    </div>
    <div className="integration-tabs" role="group" aria-label="Filter integrations">
      {categories.map((item) => <button className={category === item ? "active" : ""} type="button" key={item}
        aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
    </div>
    <div className="integration-cards">{visible.map((item) => {
      const Icon = item.icon;
      return <article className="panel integration-card" key={item.id}>
        <span className="integration-icon"><Icon aria-hidden="true" /></span>
        <div className="integration-card-copy"><Badge value={item.status} /><h2>{item.name}</h2><p>{item.description}</p></div>
        {item.action === "pagespeed" ? <Link className="button secondary" href="/seo#seo-audit">Open SEO</Link>
          : item.action === "storage" ? <button className="button secondary" type="button" onClick={() => open(item)}>Details</button>
          : item.action === "planned" ? <button className="button secondary" disabled>Planned</button>
          : <button className="button secondary" type="button" disabled={!admins} onClick={() => open(item)}>Configure</button>}
      </article>;
    })}</div>
    {selectedItem && <dialog className="dialog integration-dialog"
      ref={(element) => { if (element && !element.open) element.showModal(); }}
      aria-labelledby="integration-dialog-title" onCancel={(event) => { event.preventDefault(); setSelected(undefined); }}>
      <button className="integration-dialog-close" type="button" aria-label="Close dialog" onClick={() => setSelected(undefined)}><X /></button>
      {selectedItem.action === "search-console" ? <SearchConsoleSettings /> : selectedItem.action === "provider" ? <form onSubmit={submit}>
        <h2 id="integration-dialog-title">Configure {selectedItem.name}</h2>
        <p>The API key is encrypted and stored for this organization.</p>
        <input type="hidden" name="provider" value={selectedProvider} />
        <label>API key<input type="password" name="key" autoComplete="new-password" required={false} maxLength={1000} placeholder="Enter a new key to replace the saved key" /></label>
        <div className="dialog-actions">
          <button className="button secondary" type="button" onClick={() => setSelected(undefined)}>Cancel</button>
          <button className="button secondary" name="operation" value="test" formNoValidate disabled={pending || !organization.credentials.includes(selectedProvider)}>Test connection</button>
          <button className="button secondary" name="operation" value="clear" formNoValidate disabled={pending || !organization.credentials.includes(selectedProvider)}>Remove key</button>
          <button className="button" name="operation" value="save" disabled={pending}>{pending ? "Saving…" : "Save key"}</button>
        </div>
        {result?.error && <p className="error" role="alert">{result.error}</p>}
        {result?.message && <p role="status">{result.message}</p>}
      </form> : selectedItem.action === "connect" ? <div>
        <h2 id="integration-dialog-title">{selectedItem.name}</h2>
        <p>OAuth connection is not available yet.</p>
        <div className="dialog-actions"><button className="button" onClick={() => setSelected(undefined)}>Close</button></div>
      </div> : <div><h2 id="integration-dialog-title">Local Storage</h2><p>Local and Docker storage configuration is not available yet.</p>
        <div className="dialog-actions"><button className="button" onClick={() => setSelected(undefined)}>Close</button></div>
      </div>}
    </dialog>}
    {result?.error && !selectedItem && <p className="error" role="alert">{result.error}</p>}
  </>;
}

function GaugeIcon() {
  return <span aria-hidden="true">PS</span>;
}

function MapIcon() {
  return <span aria-hidden="true">GB</span>;
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <section className="panel integration-stat"><span>{icon}</span><div><strong>{value}</strong><small>{label}</small></div></section>;
}
