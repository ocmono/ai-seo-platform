import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { currentUser } from "@api/identity/authentication/session";
import { listPlatformOrganizations } from "@api/platform/organizations/directory";
import { OrganizationDirectory } from "@/platform-admin/organizations/directory";

async function ProtectedDirectory() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!user.emailVerified) redirect("/verify-email");
  const organizations = await listPlatformOrganizations(user.id);
  if (!organizations) notFound();
  return <OrganizationDirectory organizations={organizations} />;
}

export default function Page() {
  return <Suspense fallback={<main role="status">Loading organizations…</main>}><ProtectedDirectory /></Suspense>;
}
