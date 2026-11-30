import Link from "next/link";
import { PageHeading } from "@/components/records";

export default function Page() {
  return <><PageHeading title="Documents" description="Workspace documents" />
    <section className="panel integration"><p>Document storage is unavailable.</p><Link href="/assets">View assets</Link></section>
  </>;
}
