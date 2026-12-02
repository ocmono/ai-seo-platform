import type { RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";
import { isPlatformAdmin, listPlatformOrganizations } from "./directory";

export async function platformOverview(userId: string) {
  if (!await isPlatformAdmin(userId)) return null;
  const [organizations, [rows]] = await Promise.all([
    listPlatformOrganizations(userId),
    database().execute<(RowDataPacket & { total: number })[]>("SELECT COUNT(*) AS total FROM users"),
  ]);
  return organizations && { organizations, totalUsers: Number(rows[0].total) };
}

export async function listPlatformJobs(userId: string, limit: number) {
  if (!await isPlatformAdmin(userId)) return [];
  const [jobs] = await database().execute<(RowDataPacket & {
    id: string; organization: string; project: string; engine: string; status: string; updated: string | null;
  })[]>(
    `SELECT r.id, w.name AS organization, r.project_name AS project,
       IF(r.source_audit_id IS NULL, 'PageSpeed Insights', 'Claude SEO') AS engine, r.status,
       DATE_FORMAT(COALESCE(r.finished_at, r.created_at), '%Y-%m-%d %H:%i UTC') AS updated
     FROM seo_audit_runs r JOIN workspaces w ON w.id = r.workspace_id
     ORDER BY COALESCE(r.finished_at, r.created_at) DESC, r.id DESC LIMIT ?`, [limit]);
  return jobs;
}
