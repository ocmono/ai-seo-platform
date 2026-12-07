"use client";

import { useActionState } from "react";
import Link from "next/link";
import { configureSearchConsole, loadSearchConsoleReport } from "@/app/(workspace)/settings/integrations/search-console-actions";
import { useWorkspace } from "@/lib/organization-context";
import { Table } from "@/components/records";

export function SearchConsoleSettings() {
  const { active, organization, projects, scope } = useWorkspace();
  const connected = organization.credentials.includes("Search Console");
  const [result, submit, pending] = useActionState(
    (_: Awaited<ReturnType<typeof configureSearchConsole>>, form: FormData) => configureSearchConsole(form), { error: "" },
  );
  return <form action={submit}>
    <h2 id="integration-dialog-title">Google Search Console</h2>
    <p>Enable the Search Console API in Google Cloud. Add the service account email to the verified Search Console property, then paste its JSON key here.</p>
    <p>One project property can be connected per organization. Connecting another replaces the existing connection.</p>
    <input type="hidden" name="workspace" value={active.id} />
    <label>Project<select name="project" required defaultValue={scope.projectId ?? ""}>
      <option value="">Select a project</option>
      {projects.filter(({ url }) => url).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <label>Verified property<input name="property" required placeholder="sc-domain:example.com" maxLength={2048} /></label>
    <label>Service account JSON<textarea name="account" required maxLength={10000} autoComplete="off" spellCheck={false} /></label>
    <div className="dialog-actions">
      <button className="button" name="operation" value="connect" disabled={pending}>{pending ? "Checking…" : "Verify and connect"}</button>
      {connected && <button className="button secondary" name="operation" value="disconnect" formNoValidate disabled={pending}>Disconnect</button>}
    </div>
    {result.error && <p className="error" role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </form>;
}

export function SearchConsoleReport({ project, days }: { project?: string; days: number }) {
  const { active, organization } = useWorkspace();
  const [result, submit, pending] = useActionState(
    (_: Awaited<ReturnType<typeof loadSearchConsoleReport>>, form: FormData) => loadSearchConsoleReport(form), { error: "" },
  );
  if (!organization.credentials.includes("Search Console") || !project) {
    return <><p>{project ? "Connect a verified property to load Google Search performance." : "Select a project to view its search performance."}</p>
      <Link href="/settings/integrations">View integrations</Link></>;
  }
  const report = result.report;
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
  return <div className="seo-gsc-report">
    <form className="seo-quick-actions" action={submit}>
      <input type="hidden" name="workspace" value={active.id} />
      <input type="hidden" name="project" value={project} />
      <label>Search Console period<select name="days" defaultValue={days || 30}>
        <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option>
      </select></label>
      <button className="button secondary" disabled={pending}>{pending ? "Loading…" : "Load Search Console report"}</button>
    </form>
    {result.error && <p className="error" role="alert">{result.error}</p>}
    {report && <>
      <p>{result.property} · {report.startDate} to {report.endDate}</p>
      {report.totals ? <dl className="seo-gsc-metrics">
        <div><dt>Clicks</dt><dd>{number.format(report.totals.clicks)}</dd></div>
        <div><dt>Impressions</dt><dd>{number.format(report.totals.impressions)}</dd></div>
        <div><dt>Average CTR</dt><dd>{percent.format(report.totals.ctr)}</dd></div>
        <div><dt>Average position</dt><dd>{number.format(report.totals.position)}</dd></div>
      </dl> : <p>No search performance data for this period.</p>}
      {report.queries.length > 0 && <Table columns={["Top query", "Clicks", "Impressions", "Position"]}>{report.queries.map((row) =>
        <tr key={row.keys?.[0]}><td>{row.keys?.[0]}</td><td>{number.format(row.clicks)}</td><td>{number.format(row.impressions)}</td><td>{number.format(row.position)}</td></tr>
      )}</Table>}
    </>}
  </div>;
}
