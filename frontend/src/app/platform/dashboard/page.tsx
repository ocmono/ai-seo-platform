import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { platformOverview } from "@api/platform/organizations/overview";
import { Catalog, engineCatalog } from "@/platform-admin/catalog";

export default async function Page() {
  const user = await requirePlatformAdmin();
  const overview = await platformOverview(user.id);
  if (!overview) notFound();
  return <>
    <div className="page-heading"><div><h1>Platform Overview</h1><p>Manage Orbit Marketing across organizations.</p></div></div>
    <div className="integration-grid">
      <section className="panel integration"><h2>Organizations</h2><p>{overview.organizations.length}</p></section>
      <section className="panel integration"><h2>Total users</h2><p>{overview.totalUsers}</p></section>
      <section className="panel integration"><h2>Database</h2><p>Connected</p></section>
    </div>
    <Catalog title="Engine status" entries={engineCatalog} />
  </>;
}
