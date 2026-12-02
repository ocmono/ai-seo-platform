import { CheckCircle2, Clock, FileText, LayoutGrid } from "lucide-react";
import { PageHeading } from "@/components/records";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { Catalog, moduleCatalog } from "@/platform-admin/catalog";
import { ConsoleMetrics } from "@/platform-admin/metrics";

// Sibling pages under the platform layout are validated separately, and this one reads the session.
export const instant = false;

export default async function Page() {
  await requirePlatformAdmin();
  const { active, planned, preview } = moduleCatalog;
  return <>
    <PageHeading title="Modules" description="Browse platform modules and their availability." />
    <ConsoleMetrics items={[
      { label: "Total modules", value: active.length + planned.length + preview.length, icon: <LayoutGrid /> },
      { label: "Active", value: active.length, icon: <CheckCircle2 /> },
      { label: "Planned", value: planned.length, icon: <Clock /> },
      { label: "Preview", value: preview.length, icon: <FileText /> },
    ]} />
    <Catalog title="Module catalog" entries={moduleCatalog} variant="cards" filter modules />
  </>;
}
