import { listPlatformJobs } from "@api/platform/organizations/overview";
import { Badge, PageHeading, Table } from "@/components/records";
import { requirePlatformAdmin } from "@/platform-admin/access";
import { auditWorkerStatus } from "@api/modules/integrations/audit-queue";

// Sibling pages under the platform layout are validated separately, and this one reads the session.
export const instant = false;

export default async function Page() {
  const user = await requirePlatformAdmin();
  const [jobs, worker] = await Promise.all([listPlatformJobs(user.id, 50), auditWorkerStatus()]);
  return <><PageHeading title="Job Monitor" description="Latest PageSpeed audits and Claude analyses across organizations." />
    <section className="panel">
      <div className="panel-header"><h2>SEO worker</h2><Badge value={worker} /></div>
      {jobs.length ? <Table columns={["Engine", "Organization", "Project", "Status", "Updated"]}>
        {jobs.map((job) => <tr key={job.id}><td>{job.engine}</td><td>{job.organization}</td><td>{job.project}</td>
          <td><Badge value={job.status} /></td><td>{job.updated ?? "—"}</td></tr>)}
      </Table> : <div className="empty">No SEO jobs yet.</div>}
    </section>
  </>;
}
