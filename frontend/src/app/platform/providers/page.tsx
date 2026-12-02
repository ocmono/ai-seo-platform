import { Box, CheckCircle2, Clock, Database, Ellipsis } from "lucide-react";
import type { RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";
import { Badge, PageHeading, Table } from "@/components/records";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { catalogLabel, providerCatalog } from "@/platform-admin/catalog";
import { ConsoleMetrics } from "@/platform-admin/metrics";

const domains: Record<string, string> = {
  anthropic: "claude.ai", openai: "openai.com", gemini: "ai.google.dev",
  deepseek: "deepseek.com", openrouter: "openrouter.ai", ollama: "ollama.com",
};

// Sibling pages under the platform layout are validated separately, and this one reads the session.
export const instant = false;

export default async function Page() {
  const user = await requirePlatformAdmin();
  const [models] = await database().execute<(RowDataPacket & { provider: string; model: string })[]>(
    `SELECT DISTINCT LOWER(e.ai_provider) AS provider, e.ai_model AS model
     FROM workspace_engines e JOIN platform_admins a ON a.user_id = ?
     WHERE e.ai_provider IS NOT NULL AND e.ai_model <> '' ORDER BY model`, [user.id]);
  const { active, planned } = providerCatalog;
  const providers = [...active, ...planned];
  return <>
    <PageHeading title="AI Providers" description="View provider availability and models configured across Orbit." />
    <ConsoleMetrics items={[
      {label: "Total providers", value: providers.length, icon: <Box />},
      {label: "Active", value: active.length, icon: <CheckCircle2 />},
      {label: "Planned", value: planned.length, icon: <Clock />},
      {label: "Monthly token usage", value: "—", icon: <Database />},
    ]} />
    <section className="panel console-provider-table" aria-label="AI providers">
      <Table columns={["Provider", "Status", "Configured models", "Monthly token usage", "Last check", "Actions"]}>
        {providers.map((id) => {
          const name = catalogLabel(id);
          const configured = models.filter((row) => row.provider === id).map((row) => row.model);
          const enabled = active.includes(id);
          return <tr key={id}>
            <td><div className="console-org"><span className="console-icon console-provider-icon" data-provider={id} aria-hidden="true">
              {id === "anthropic" ? "✳" : name.slice(0, 2).toUpperCase()}</span><div><strong>{name}</strong><small className="row-sub">{domains[id]}</small></div></div></td>
            <td><Badge value={enabled ? "Active" : "Planned"} /></td>
            <td>{configured.join(", ") || "—"}</td><td>—</td><td>—</td>
            <td><details className="console-provider-details"><summary className="button secondary" aria-label={`Details for ${name}`}><Ellipsis size={16} /></summary>
              <p>{enabled ? `${configured.length} distinct workspace model selections.` : "This provider is planned."}</p>
            </details></td>
          </tr>;
        })}
      </Table>
    </section>
  </>;
}
