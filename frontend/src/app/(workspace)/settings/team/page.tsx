import { Suspense } from "react";
import { Team, type PendingInvitation } from "@/organization-admin/members/team";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { resolveOrganization } from "@api/tenancy/permissions";
import { transaction } from "@api/core/database/pool";
import type { RowDataPacket } from "mysql2/promise";

export const metadata = { title: "Team" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Suspense fallback={<p role="status">Loading team…</p>}><TeamOverview /></Suspense>;
}

async function TeamOverview() {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace) return null;
  if (workspace.active.role !== "Admin") return <Team pendingInvitations={[]} />;
  const pendingInvitations = await transaction(async (connection) => {
    await resolveOrganization(connection, user.id, workspace.active.id, "admin");
    const [rows] = await connection.execute<(RowDataPacket & PendingInvitation)[]>(
      `SELECT email, role, DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%sZ') AS expiresAt
       FROM organization_invitations WHERE workspace_id = ? AND expires_at > UTC_TIMESTAMP()
       ORDER BY expires_at DESC, email`, [workspace.active.id]);
    return rows.map(({ email, role, expiresAt }) => ({ email, role, expiresAt }));
  });
  return <Team pendingInvitations={pendingInvitations} />;
}
