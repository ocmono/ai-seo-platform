import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import type { MarketingModule } from "@contracts/workspace-scope";

export function ModuleUnavailable() {
  return <section className="panel integration"><h1>Module unavailable</h1>
    <p>This module is outside your current workspace access or service package.</p>
    <Link href="/dashboard">Return to overview</Link>
  </section>;
}

async function ProtectedMarketing({ module, children }: { module: MarketingModule; children: ReactNode }) {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  return workspace?.scope.modules.includes(module) ? children : <ModuleUnavailable />;
}

export function MarketingAccess({ module, children }: { module: MarketingModule; children: ReactNode }) {
  return <Suspense fallback={<p role="status">Loading workspace access…</p>}>
    <ProtectedMarketing module={module}>{children}</ProtectedMarketing>
  </Suspense>;
}
