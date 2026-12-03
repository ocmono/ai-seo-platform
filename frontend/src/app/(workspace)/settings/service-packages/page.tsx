import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
import { currentUser } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { ServicePackages, type PackageAssignment } from "@/organization-admin/modules/service-packages";
import { servicePackagesEnabled, type ServicePackage } from "@contracts/workspace-scope";

async function Packages() {
  if (!servicePackagesEnabled) notFound();
  const user = await currentUser();
  const workspace = user && await loadWorkspace(user.id);
  if (!user || !workspace || workspace.active.role !== "Admin") notFound();
  const id = workspace.active.id;
  const { packages, assignments } = await transaction(async (connection) => {
    await resolveOrganization(connection, user.id, id, "admin");
    const [packages] = await connection.execute<(RowDataPacket & ServicePackage)[]>(
      "SELECT id, name, modules, fee_minor AS feeMinor, currency, cycle FROM service_packages WHERE workspace_id = ? ORDER BY name", [id]);
    const [assignments] = await connection.execute<(RowDataPacket & PackageAssignment)[]>(
      `SELECT id, name, 'client' AS kind, service_package_id AS packageId FROM clients WHERE workspace_id = ? AND status <> 'Archived'
       UNION ALL SELECT p.id, CONCAT(c.name, ' · ', p.name), 'project', p.service_package_id
       FROM projects p JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
       WHERE p.workspace_id = ? AND c.status <> 'Archived' ORDER BY kind, name`, [id, id]);
    return { packages: packages.map((row) => ({ ...row })), assignments: assignments.map((row) => ({ ...row })) };
  });
  return <ServicePackages workspace={id} currency={workspace.data.organization.region.currency ?? "USD"} packages={packages} assignments={assignments} />;
}

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Suspense fallback={<p role="status">Loading service packages…</p>}><Packages /></Suspense>;
}
