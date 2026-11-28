import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser, pendingInvitation } from "@api/identity/authentication/session";
import { AccountStep } from "@/components/account-step";

async function Invitation({ searchParams }: PageProps<"/accept-invitation">) {
  const query = await searchParams;
  const token = typeof query.token === "string" ? query.token : await pendingInvitation();
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) redirect("/onboarding");
  const user = await currentUser();
  if (!user || !user.emailVerified) redirect("/sign-in?invite=" + encodeURIComponent(token));
  return <AccountStep mode="invite" token={token} notice="Accept this invitation with the account it was sent to." />;
}

export default function Page(props: PageProps<"/accept-invitation">) {
  return <Suspense fallback={<main role="status">Loading…</main>}><Invitation {...props} /></Suspense>;
}
