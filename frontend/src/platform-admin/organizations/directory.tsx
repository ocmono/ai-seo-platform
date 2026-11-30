import { PageHeading, Table } from "@/components/records";

export function OrganizationDirectory({ organizations }: { organizations: { id: string; name: string; requests: number }[] }) {
  return <><PageHeading title="Organizations" description="Platform-wide organization directory and current-month engine requests." />
    <section className="panel"><Table columns={["Organization", "Monthly engine requests"]}>
      {organizations.map(({ id, name, requests }) => <tr key={id}><td>{name}</td><td>{requests}</td></tr>)}
    </Table></section>
  </>;
}
