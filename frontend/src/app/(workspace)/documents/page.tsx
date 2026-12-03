import Link from "next/link";
import { PageHeading } from "@/components/records";

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <><PageHeading title="Documents" description="Workspace documents" />
    <section className="panel integration"><p>Document storage is unavailable.</p><Link href="/assets">View assets</Link></section>
  </>;
}
