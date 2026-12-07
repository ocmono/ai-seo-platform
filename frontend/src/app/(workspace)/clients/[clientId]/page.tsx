import { Suspense } from "react";
import { ClientDetail } from "@/clients/clients";
import type { ClientDetailData } from "@/clients/client-sections";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import type { RowDataPacket } from "mysql2/promise";
import type { ClientContact, ClientKnowledge } from "@contracts/client-profile";

async function Details({ clientId }: { clientId: string }) {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace || !workspace.data.clients.some(({ id }) => id === clientId)) return <ClientDetail id={clientId} />;
  const detail = await transaction(async (connection) => {
    const scope = await resolveOrganization(connection, user.id, workspace.active.id, "read");
    const args = [workspace.active.id, clientId];
    const [[client]] = await connection.execute<(RowDataPacket & { knowledge: ClientKnowledge | null })[]>(
      "SELECT knowledge FROM clients WHERE workspace_id = ? AND id = ?", args);
    const [contacts] = scope.role === "Viewer" ? [[]] : await connection.execute<(RowDataPacket & ClientContact)[]>(
      "SELECT id, name, email, phone, title FROM client_contacts WHERE workspace_id = ? AND client_id = ? ORDER BY name", args);
    const [activity] = await connection.execute<(RowDataPacket & { id: string; description: string; created: string })[]>(
      `SELECT id, description, created_at AS created FROM client_activity WHERE workspace_id = ? AND client_id = ?
       ORDER BY created_at DESC, id DESC LIMIT 25`, args);
    const [audits] = await connection.execute<(RowDataPacket & ClientDetailData["audits"][number])[]>(
      `SELECT r.id, r.project_name AS project,
        IF(r.claude_model = 'seo-audit', 'Full SEO', IF(r.source_audit_id IS NULL, 'PageSpeed', 'Claude SEO')) AS source,
        r.strategy, r.score, r.status, JSON_LENGTH(r.recommendations) AS recommendations,
        DATE_FORMAT(COALESCE(r.finished_at, r.created_at), '%Y-%m-%d') AS day
       FROM seo_audit_runs r JOIN projects p ON p.workspace_id = r.workspace_id AND p.id = r.project_id
       WHERE p.workspace_id = ? AND p.client_id = ? ORDER BY COALESCE(r.finished_at, r.created_at) DESC LIMIT 25`, args);
    const [[stamp]] = await connection.execute<(RowDataPacket & { since: string | null })[]>(
      "SELECT DATE_FORMAT(MIN(created_at), '%Y-%m-%d') AS since FROM client_activity WHERE workspace_id = ? AND client_id = ?", args);
    const [links] = await connection.execute<(RowDataPacket & ClientDetailData["links"][number])[]>(
      "SELECT id, kind, name, url FROM client_links WHERE workspace_id = ? AND client_id = ? ORDER BY name", args);
    return { knowledge: client?.knowledge ?? {}, contacts: contacts.map((row) => ({ ...row })),
      activity: activity.map((row) => ({ ...row })), audits: audits.map((row) => ({ ...row, recommendations: Number(row.recommendations) || 0 })),
      links: links.map((row) => ({ ...row })), since: stamp?.since ?? null };
  });
  return <ClientDetail id={clientId} detail={detail} />;
}

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page({ params }: PageProps<"/clients/[clientId]">) {
  return <Suspense fallback={<p role="status">Loading client…</p>}>
    {params.then(({ clientId }) => <Details clientId={clientId} />)}
  </Suspense>;
}
