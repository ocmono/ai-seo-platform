import { Suspense } from "react";
import { SignIn } from "@/components/sign-in";
import { registrationPolicies } from "@api/identity/authentication/legal";
import { skipLocalEmailVerification } from "@api/identity/authentication/session";

export const metadata = { title: "Sign in" };

async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { invite, reset, recover } = await searchParams;
  return <SignIn invite={typeof invite === "string" && /^[A-Za-z0-9_-]{43}$/.test(invite) ? invite : undefined}
    reset={reset === "1"} recover={recover === "1"} localReset={process.env.NODE_ENV === "development"}
    policies={registrationPolicies()} skipVerification={skipLocalEmailVerification()} />;
}

export default function Page(props: PageProps<"/sign-in">) {
  return <Suspense fallback={<main role="status">Loading…</main>}><SignInPage {...props} /></Suspense>;
}
