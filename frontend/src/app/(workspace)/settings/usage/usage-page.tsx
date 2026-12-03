"use client";

import Link from "next/link";
import { PageHeading } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";

export default function UsagePage() {
  const { active, organization } = useWorkspace();
  return <><PageHeading title="Usage & Budgets" description={active.name} />
    <section className="panel integration"><h2>Monthly engine requests</h2>
      <p>{organization.monthlyUsed} used · {organization.policy.monthlyEngineLimit ?? "No limit"}{organization.policy.monthlyEngineLimit !== null && " allowed"}</p>
      {active.role === "Admin" && <Link href="/settings/organization">Manage request limit</Link>}
    </section>
  </>;
}
