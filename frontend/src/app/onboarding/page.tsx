import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { currentUser, pendingInvitation, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { database } from "@api/core/database/pool";
import type { RowDataPacket } from "mysql2/promise";
import { AccountStep } from "@/components/account-step";
import { isPlatformAdmin } from "@api/platform/organizations/directory";

async function Onboarding({ searchParams }: PageProps<"/onboarding">) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const additional = query.create === "1";
  const invite = !additional && await pendingInvitation();
  if (!user.emailVerified && (invite || !skipLocalEmailVerification())) redirect("/verify-email");
  if (invite) redirect("/accept-invitation");
  if (!additional && query.workspace !== "1" && await isPlatformAdmin(user.id)) redirect("/platform/dashboard");
  if (!additional) {
    const [workspaces] = await database().execute<(RowDataPacket & { id: string; name: string })[]>(
      "SELECT w.id, w.name FROM members m JOIN workspaces w ON w.id = m.workspace_id WHERE m.user_id = ? ORDER BY w.name, w.id", [user.id]);
    if (workspaces.length === 1) redirect("/dashboard");
    if (workspaces.length > 1) return <AccountStep mode="select" organizations={workspaces.map(({ id, name }) => ({ id, name }))} />;
  }
  return <AccountStep mode="onboarding" token={randomUUID()} additional={additional} skipVerification={skipLocalEmailVerification()} />;
}

export default function Page(props: PageProps<"/onboarding">) {
  return <Suspense fallback={<main role="status">Loading…</main>}><Onboarding {...props} /></Suspense>;
}
