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
    const [workspaces] = await database().execute<RowDataPacket[]>("SELECT 1 FROM members WHERE user_id = ? LIMIT 1", [user.id]);
    if (workspaces.length) redirect("/dashboard");
  }
  return <AccountStep mode="onboarding" token={randomUUID()} additional={additional} skipVerification={skipLocalEmailVerification()} />;
}

export default function Page(props: PageProps<"/onboarding">) {
  return <Suspense fallback={<main role="status">Loading…</main>}><Onboarding {...props} /></Suspense>;
}
