"use client";

import Link from "next/link";
import { Badge, PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { catalogLabel, engineCatalog } from "@/platform-admin/catalog";

export default function EnginesPage() {
  const { active, organization, engines } = useWorkspace();
  return <><PageHeading title="Available Engines" description={active.name} />
    <div className="integration-grid">
      <section className="panel integration">
        <Badge value={organization.policy.seoEnabled ? "Enabled" : "Disabled"} />
        <h2>PageSpeed Insights</h2><p>Managed by platform</p>
        <Link href="/seo#seo-audit">Open SEO audit</Link>
      </section>
      <section className="panel integration">
        <Badge value={organization.policy.aiEnabled && organization.policy.seoEnabled && engines.aiProvider === "Anthropic" && engines.aiModel
          ? "Enabled" : "Setup required"} />
        <h2>Claude SEO</h2><p>Analyze completed PageSpeed audits and review suggested tasks.</p>
        <Link href="/settings/ai-providers">Open AI Providers</Link>
      </section>
      {engineCatalog.planned.map((engine) => <section className="panel integration" key={engine}>
        <Badge value="Planned" /><h2>{catalogLabel(engine)}</h2><p>Managed by platform</p>
      </section>)}
    </div>
  </>;
}
