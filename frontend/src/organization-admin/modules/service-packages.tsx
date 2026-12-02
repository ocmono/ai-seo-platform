"use client";

import { useActionState, type ReactNode } from "react";
import { saveServicePackage } from "@/app/(workspace)/settings/service-packages/actions";
import { PageHeading, Table } from "@/components/records";
import { marketingModules, type ServicePackage } from "@contracts/workspace-scope";

export type PackageAssignment = { id: string; name: string; kind: "client" | "project"; packageId: string | null };

function PackageForm({ workspace, operation, children }: { workspace: string; operation: "save" | "assign"; children: ReactNode }) {
  const [result, action, pending] = useActionState(saveServicePackage, { error: "" });
  return <form action={action} className="stack-form engine-form">
    <input type="hidden" name="workspace" value={workspace} />
    <input type="hidden" name="operation" value={operation} />
    {children}
    <div><button className="button" disabled={pending}>{pending ? "Saving…" : "Save"}</button></div>
    {result.error ? <p className="error" role="alert">{result.error}</p> : "message" in result && <p role="status">{result.message}</p>}
  </form>;
}

export function ServicePackages({ workspace, currency, packages, assignments }: {
  workspace: string; currency: string; packages: ServicePackage[]; assignments: PackageAssignment[];
}) {
  function fields(pkg?: ServicePackage) {
    return <>
      {pkg && <input type="hidden" name="package" value={pkg.id} />}
      <label>Package name<input name="name" required maxLength={120} defaultValue={pkg?.name} /></label>
      <div className="form-grid">
        <label>Service fee<input name="fee" type="number" min={0} max={9999999.99} step="0.01" required defaultValue={pkg ? pkg.feeMinor / 100 : 0} /></label>
        <label>Currency code<input name="currency" required maxLength={3} defaultValue={pkg?.currency ?? currency} /></label>
      </div>
      <label>Billing cycle<select name="cycle" defaultValue={pkg?.cycle ?? "Monthly"}>
        {["Monthly", "Quarterly", "Yearly", "One-time"].map((cycle) => <option key={cycle}>{cycle}</option>)}
      </select></label>
      <fieldset><legend>Included modules</legend>{marketingModules.map((module) =>
        <label className="organization-check" key={module}><input type="checkbox" name="module" value={module} defaultChecked={pkg?.modules.includes(module)} />
          {module === "seo" ? "SEO" : module.charAt(0).toUpperCase() + module.slice(1)}</label>)}</fieldset>
    </>;
  }
  return <>
    <PageHeading title="Service Packages" description="Set the marketing services your agency offers and assign them to clients and projects." />
    <div className="integration-grid">
      <section className="panel integration"><h2>Create package</h2><PackageForm workspace={workspace} operation="save">{fields()}</PackageForm></section>
      <section className="panel integration"><h2>Saved packages</h2>
        {packages.length ? packages.map((pkg) => <details key={pkg.id}><summary>{pkg.name} · {pkg.currency} {(pkg.feeMinor / 100).toFixed(2)} · {pkg.cycle}</summary>
          <PackageForm workspace={workspace} operation="save">{fields(pkg)}</PackageForm>
        </details>) : <p>No service packages yet.</p>}
      </section>
    </div>
    <section className="panel integration engine-form"><h2>Client and project assignments</h2>
      <p>Projects inherit the client package. A project package can narrow the client’s included modules.</p>
      {assignments.length ? <Table columns={["Name", "Scope", "Package"]}>{assignments.map((item) => <tr key={`${item.kind}:${item.id}`}>
        <td>{item.name}</td><td>{item.kind === "client" ? "Client" : "Project"}</td>
        <td><PackageForm workspace={workspace} operation="assign">
          <input type="hidden" name="kind" value={item.kind} /><input type="hidden" name="target" value={item.id} />
          <select aria-label={`Package for ${item.name}`} name="package" defaultValue={item.packageId ?? ""}>
            <option value="">{item.kind === "project" ? "Inherit client package" : "No package"}</option>
            {packages.map((pkg) => <option value={pkg.id} key={pkg.id}>{pkg.name}</option>)}
          </select>
        </PackageForm></td>
      </tr>)}</Table> : <p>No clients or projects to assign.</p>}
    </section>
  </>;
}
