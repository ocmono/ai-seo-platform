import { notFound } from "next/navigation";
import { listPlatformOrganizations } from "@api/platform/organizations/directory";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { OrganizationDirectory } from "@/platform-admin/organizations/directory";

// Sibling pages under the platform layout are validated separately, and this one reads the session.
export const instant = false;

export default async function Page() {
  const user = await requirePlatformAdmin();
  const organizations = await listPlatformOrganizations(user.id);
  if (!organizations) notFound();
  return <OrganizationDirectory organizations={organizations} />;
}
