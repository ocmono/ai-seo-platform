import { OrganizationSettingsPage } from "@/organization-admin/modules/settings";

export const metadata = { title: "Organization settings" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <OrganizationSettingsPage />;
}
