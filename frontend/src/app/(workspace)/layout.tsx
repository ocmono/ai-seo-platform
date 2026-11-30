import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { isPlatformAdmin } from "@api/platform/organizations/directory";

// The workspace must check the current session before choosing what to render.
export const instant = false;

async function ProtectedWorkspace({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!user.emailVerified && !skipLocalEmailVerification()) redirect("/verify-email");
  const [workspace, platformAdmin] = await Promise.all([loadWorkspace(user.id), isPlatformAdmin(user.id)]);
  if (!workspace) redirect("/onboarding?workspace=1");
  return <Workspace user={user} platformAdmin={platformAdmin} {...workspace} key={workspace.active.id}>{children}</Workspace>;
}

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<main role="status">Loading workspace…</main>}>
    <ProtectedWorkspace>{children}</ProtectedWorkspace>
  </Suspense>;
}
