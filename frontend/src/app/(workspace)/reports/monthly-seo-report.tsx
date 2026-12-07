import Link from "next/link";
import type { RowDataPacket } from "mysql2/promise";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { getCredential } from "@api/gateways/credentials";
import { searchPerformanceForDates, type SearchConsoleConnection } from "@api/gateways/search-console";
import { resolveOrganization } from "@api/tenancy/permissions";
import { loadWorkspace } from "@api/tenancy/repository";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { dateKey } from "@contracts/workspace";

type Totals = { audits: number; fullReports: number; scheduledFailures: number; verifiedFixes: number };
type Latest = { id: string; score: number; strategy: string };

export async function MonthlySeoReport({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace?.scope.modules.includes("seo")) return null;
  const { project: projectParam, month: monthParam } = await searchParams;
  const projects = workspace.data.projects;
  if (!projects.length) return null;
  const project = projects.find(({ id }) => id === (projectParam ?? workspace.scope.projectId));
  const now = new Date();
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const month = typeof monthParam === "string" && /^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(monthParam) && monthParam <= now.toISOString().slice(0, 7)
    ? monthParam : previous;
  const start = month + "-01";
  const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString().slice(0, 10);
  const lastDay = new Date(Date.parse(end) - 86400000).toISOString().slice(0, 10);
  const label = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(start));
  const monthly = project && await transaction(async (db) => {
    await resolveOrganization(db, user.id, workspace.active.id, "read");
    await requireProjectModule(db, workspace.active.id, project.id, "seo", user.id);
    const parameters = [workspace.active.id, project.id, start, end];
    const period = "workspace_id=? AND project_id=? AND finished_at>=? AND finished_at<?";
    const [[totals]] = await db.execute<(RowDataPacket & Totals)[]>(`SELECT
      COUNT(CASE WHEN status='Completed' AND source_audit_id IS NULL AND claude_model IS NULL AND verification_source_id IS NULL AND score IS NOT NULL THEN 1 END) AS audits,
      COUNT(CASE WHEN status='Completed' AND claude_model='seo-audit' THEN 1 END) AS fullReports,
      COUNT(CASE WHEN status='Failed' AND scheduled_for IS NOT NULL THEN 1 END) AS scheduledFailures,
      COUNT(DISTINCT CASE WHEN status='Completed' AND verification_result='Verified' THEN verification_task_id END) AS verifiedFixes
      FROM seo_audit_runs WHERE ${period}`, parameters);
    const [[latest]] = await db.execute<(RowDataPacket & Latest)[]>(`SELECT id, score, strategy FROM seo_audit_runs WHERE ${period}
      AND status='Completed' AND source_audit_id IS NULL AND claude_model IS NULL AND verification_source_id IS NULL AND score IS NOT NULL
      ORDER BY finished_at DESC, id DESC LIMIT 1`, parameters);
    return { totals, latest };
  }).catch(() => null);

  let metrics: Awaited<ReturnType<typeof searchPerformanceForDates>> | undefined;
  let searchMessage = "Connect a Search Console property for this project to include search performance.";
  if (monthly && project) {
    try {
      const config = await transaction(async (db) => {
        await resolveOrganization(db, user.id, workspace.active.id, "read");
        await requireProjectModule(db, workspace.active.id, project.id, "seo", user.id);
        const secret = await getCredential(db, workspace.active.id, "Search Console", false);
        const connection: SearchConsoleConnection | null = secret ? JSON.parse(secret) : null;
        return connection?.project === project.id ? connection : null;
      });
      if (config) {
        const finalized = dateKey(new Date(now.getTime() - 3 * 86400000), "America/Los_Angeles");
        const searchEnd = lastDay < finalized ? lastDay : finalized;
        if (searchEnd >= start) metrics = await searchPerformanceForDates(config, start, searchEnd);
        searchMessage = "Search Console has no finalized data for this period.";
      }
    } catch {
      searchMessage = "Search Console data is temporarily unavailable for this report.";
    }
  }

  return <section className="panel seo-tile seo-report-card seo-report-library" aria-labelledby="monthly-seo-report">
    <div className="seo-tile-heading"><div><h2 id="monthly-seo-report">Monthly client SEO report</h2><p>{project ? `${project.name} · ${label}` : "Choose a project and reporting month."}</p></div></div>
    <form action="/reports" className="monthly-report-filters">
      <label>Project<select name="project" defaultValue={project?.id ?? ""} required>
        <option value="">Choose project</option>{projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Month<input type="month" name="month" defaultValue={month} max={now.toISOString().slice(0, 7)} required /></label>
      <button className="button secondary">View monthly report</button>
    </form>
    {project && (monthly ? <>
      <dl className="seo-remediation-metrics">
        {([["Lighthouse audits", monthly.totals.audits], ["Full SEO reports", monthly.totals.fullReports],
          ["Verified fixes", monthly.totals.verifiedFixes], ["Scheduled audit failures", monthly.totals.scheduledFailures]] as const)
          .map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      {monthly.latest && <p><Link href={`/seo?project=${project.id}&days=0&audit=${monthly.latest.id}#audit-${monthly.latest.id}`}>
        Latest Lighthouse result · {monthly.latest.strategy === "mobile" ? "Mobile" : "Desktop"} · {monthly.latest.score}/100
      </Link></p>}
      <h3>Search performance</h3>
      {metrics?.totals ? <>
        <p>Finalized Search Console data · {metrics.startDate} to {metrics.endDate}</p>
        <dl className="seo-remediation-metrics">
          {([["Clicks", metrics.totals.clicks], ["Impressions", metrics.totals.impressions],
            ["CTR", (metrics.totals.ctr * 100).toFixed(1) + "%"], ["Average position", metrics.totals.position.toFixed(1)]] as const)
            .map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value.toLocaleString("en")}</dd></div>)}
        </dl>
      </> : <p>{searchMessage}</p>}
    </> : <p>This project’s monthly SEO report is unavailable.</p>)}
  </section>;
}
