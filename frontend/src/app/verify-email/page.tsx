import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@api/identity/authentication/session";
import { AccountStep } from "@/components/account-step";

async function Verification({ searchParams }: PageProps<"/verify-email">) {
  const query = await searchParams;
  if (typeof query.token === "string") return <AccountStep mode="verify" token={query.token} />;
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (user.emailVerified) redirect("/onboarding");
  const notice = query.delivery === "retry" ? "We couldn’t send the email. Request a new link below."
    : query.delivery === "sent" ? "Open the verification link we sent to your email."
    : "Verify your email address to access your organizations.";
  return <AccountStep mode="resend" notice={notice} />;
}

export default function Page(props: PageProps<"/verify-email">) {
  return <Suspense fallback={<main role="status">Loading…</main>}><Verification {...props} /></Suspense>;
}
