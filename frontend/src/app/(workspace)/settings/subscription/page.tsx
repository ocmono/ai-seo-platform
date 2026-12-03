import { PageHeading } from "@/components/records";

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <><PageHeading title="Subscription" description="Workspace billing" />
    <section className="panel integration"><p>Subscription management is unavailable.</p></section>
  </>;
}
