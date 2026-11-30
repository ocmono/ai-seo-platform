import { notFound } from "next/navigation";
import { Catalog, engineCatalog, moduleCatalog, providerCatalog } from "@/platform-admin/catalog";
import { requirePlatformAdmin } from "@/platform-admin/access";

const catalogs = {
  engines: ["Engines", engineCatalog],
  providers: ["AI Providers", providerCatalog],
  modules: ["Modules", moduleCatalog],
} as const;

export default async function Page({ params }: { params: Promise<{ catalog: string }> }) {
  const { catalog } = await params;
  await requirePlatformAdmin();
  if (!Object.hasOwn(catalogs, catalog)) notFound();
  const [title, entries] = catalogs[catalog as keyof typeof catalogs];
  return <><div className="page-heading"><div><h1>{title}</h1><p>Platform catalog</p></div></div>
    <Catalog title={`${title} and availability`} entries={entries} /></>;
}
