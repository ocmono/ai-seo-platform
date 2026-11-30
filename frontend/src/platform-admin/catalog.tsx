import engines from "../../../config/engines.json";
import providers from "../../../config/providers.json";
import modules from "../../../config/modules.json";

export const engineCatalog = { active: engines.active, planned: engines.planned };
export const providerCatalog = { active: providers.active, planned: providers.planned };
export const moduleCatalog = modules;

const labels: Record<string, string> = {
  pagespeed: "PageSpeed Insights", "claude-seo": "Claude SEO", "claude-blog": "Claude Blog",
  "banana-claude": "Banana Claude", "claude-ads": "Claude Ads", unlighthouse: "Unlighthouse",
  changedetection: "ChangeDetection.io", serpbear: "SerpBear", openai: "OpenAI", openrouter: "OpenRouter",
  ai: "AI", seo: "SEO",
};

export function catalogLabel(id: string) {
  return labels[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
}

export function Catalog({ title, entries }: { title: string; entries: { active: string[]; planned: string[]; preview?: string[] } }) {
  const rows = [
    ...entries.active.map((id) => [id, "Active"]),
    ...(entries.preview ?? []).map((id) => [id, "Preview"]),
    ...entries.planned.map((id) => [id, "Planned"]),
  ];
  return <section className="panel integration">
    <h2>{title}</h2>
    <div className="table-scroll"><table><thead><tr><th scope="col">Name</th><th scope="col">Status</th></tr></thead>
      <tbody>{rows.map(([id, status]) => <tr key={id}><td>{catalogLabel(id)}</td><td>{status}</td></tr>)}</tbody>
    </table></div>
  </section>;
}
