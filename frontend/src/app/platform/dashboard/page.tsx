import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/platform-admin/access";
import Link from "next/link";
import { Boxes, Building2, Cpu, Users } from "lucide-react";
import { listPlatformJobs, platformOverview } from "@api/platform/organizations/overview";
import { Catalog, engineCatalog, moduleCatalog } from "@/platform-admin/catalog";
import { ConsoleMetrics } from "@/platform-admin/metrics";
import { Badge } from "@/components/records";

// Sibling pages under the platform layout are validated separately, and this one reads the session.
export const instant = false;

export default async function Page() {
  const user = await requirePlatformAdmin();
  const [overview, jobs] = await Promise.all([platformOverview(user.id), listPlatformJobs(user.id, 5)]);
  if (!overview) notFound();
  const engineTotal = engineCatalog.active.length + engineCatalog.planned.length;
  const moduleTotal = moduleCatalog.active.length + moduleCatalog.preview.length + moduleCatalog.planned.length;
  const activeShare = engineTotal ? engineCatalog.active.length / engineTotal * 100 : 0;
  return <>
    <div className="page-heading"><div><h1>Platform Overview</h1><p>Manage Orbit Marketing across organizations.</p></div></div>
    <ConsoleMetrics items={[
      {label: "Organizations", value: overview.organizations.length, icon: <Building2 />},
      {label: "Total users", value: overview.totalUsers, icon: <Users />},
      {label: "Active engines", value: `${engineCatalog.active.length} / ${engineTotal}`, icon: <Cpu />},
      {label: "Active modules", value: `${moduleCatalog.active.length} / ${moduleTotal}`, icon: <Boxes />},
    ]} />
    <div className="console-overview">
      <section className="panel console-panel"><h2>Engine availability</h2>
        <div className="console-chart">
          <div className="console-ring" style={{background: `conic-gradient(#159a76 ${activeShare}%, #3972ff 0)`}}>
            <div><strong>{engineCatalog.active.length}</strong><small>Active engines</small></div>
          </div>
          <div className="console-legend"><p><Badge value="Active" /> <strong>{engineCatalog.active.length}</strong></p>
            <p><Badge value="Planned" /> <strong>{engineCatalog.planned.length}</strong></p></div>
        </div>
      </section>
      <section className="panel console-panel">
        <div className="console-section-heading"><h2>Recent jobs</h2><Link href="/platform/jobs">View all</Link></div>
        {jobs.length ? <ul className="console-activity">{jobs.map((job) => <li key={job.id}>
          <div><strong>{job.engine}</strong><p>{job.organization} · {job.project}</p></div><Badge value={job.status} />
        </li>)}</ul> : <p>No SEO jobs yet.</p>}
      </section>
    </div>
    <Catalog title="Engine status" entries={engineCatalog} variant="cards" />
  </>;
}
