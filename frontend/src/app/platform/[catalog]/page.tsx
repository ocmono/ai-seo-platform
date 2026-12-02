import { notFound } from "next/navigation";
import { Catalog, engineCatalog } from "@/platform-admin/catalog";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { Boxes, CheckCircle2, Clock } from "lucide-react";
import { ConsoleMetrics } from "@/platform-admin/metrics";

const catalogs = {
  engines: ["Engines", engineCatalog],
} as const;

// Sibling pages under the platform layout are validated separately, and this one reads the session.
export const instant = false;

export default async function Page({ params }: { params: Promise<{ catalog: string }> }) {
  const { catalog } = await params;
  await requirePlatformAdmin();
  if (!Object.hasOwn(catalogs, catalog)) notFound();
  const [title, entries] = catalogs[catalog as keyof typeof catalogs];
  return <><div className="page-heading"><div><h1>{title}</h1><p>Availability across the Orbit Marketing platform.</p></div></div>
    <ConsoleMetrics items={[
      {label: "Total entries", value: entries.active.length + entries.planned.length, icon: <Boxes />},
      {label: "Active", value: entries.active.length, icon: <CheckCircle2 />},
      {label: "Planned", value: entries.planned.length, icon: <Clock />},
    ]} />
    <Catalog title={`${title} and availability`} entries={entries} filter /></>;
}
