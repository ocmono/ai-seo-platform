import engines from "../../../config/engines.json";
import providers from "../../../config/providers.json";
import modules from "../../../config/modules.json";
import { CatalogView } from "./catalog-view";

export const engineCatalog = { active: engines.active, planned: engines.planned };
export const providerCatalog = { active: providers.active, planned: providers.planned };
export const moduleCatalog = modules;

const labels: Record<string, string> = {
  pagespeed: "PageSpeed Insights", "claude-seo": "Claude SEO", "claude-blog": "Claude Blog",
  "banana-claude": "Banana Claude", "claude-ads": "Claude Ads", unlighthouse: "Unlighthouse",
  changedetection: "ChangeDetection.io", serpbear: "SerpBear", openai: "OpenAI", openrouter: "OpenRouter",
  ai: "AI", seo: "SEO", anthropic: "Anthropic (Claude)", gemini: "Google Gemini", deepseek: "DeepSeek",
};

const descriptions: Record<string, string> = {
  clients: "Client records and access", projects: "Project tracking", tasks: "Assignments and due dates",
  calendar: "Schedule workspace work", reports: "Workspace reporting", integrations: "External services",
  users: "Membership and roles", documents: "Document workspace", seo: "Audits and recommendations",
  content: "Content planning", creative: "Creative production", monitoring: "Website monitoring",
  ads: "Advertising", social: "Social media", reputation: "Reputation management", email: "Email marketing",
  publishing: "Publish content", usage: "Usage tracking", anthropic: "Claude models", openai: "OpenAI models",
  gemini: "Gemini models", deepseek: "DeepSeek models", openrouter: "Multi-provider model access", ollama: "Locally hosted models",
};

export function catalogLabel(id: string) {
  return labels[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

export function Catalog({ title, entries, variant = "table", filter = false, modules = false }: {
  title: string; entries: { active: string[]; planned: string[]; preview?: string[] }; variant?: "cards" | "table"; filter?: boolean; modules?: boolean;
}) {
  const rows = [
    ...entries.active.map((id) => [id, "Active"]),
    ...(entries.preview ?? []).map((id) => [id, "Preview"]),
    ...entries.planned.map((id) => [id, "Planned"]),
  ];
  return <section className="panel console-panel">
    <h2>{title}</h2>
    <CatalogView cards={variant === "cards"} filter={filter} modules={modules}
      rows={rows.map(([id, status]) => ({ id, name: catalogLabel(id), status, description: descriptions[id] ?? "" }))} />
  </section>;
}
