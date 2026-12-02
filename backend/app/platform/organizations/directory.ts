import type { RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";

export async function isPlatformAdmin(userId: string) {
  const [admins] = await database().execute<RowDataPacket[]>("SELECT 1 FROM platform_admins WHERE user_id = ?", [userId]);
  return admins.length > 0;
}

export async function listPlatformOrganizations(userId: string) {
  if (!await isPlatformAdmin(userId)) return null;
  const [rows] = await database().execute<(RowDataPacket & { id: string; name: string; website: string; users: number; requests: number })[]>(
    `SELECT w.id, w.name, w.website, (SELECT COUNT(*) FROM members m WHERE m.workspace_id = w.id) AS users,
      COALESCE(u.requests, 0) AS requests FROM workspaces w
      JOIN platform_admins a ON a.user_id = ?
      LEFT JOIN organization_usage u ON w.id = u.workspace_id AND u.month_key = DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m')
      ORDER BY w.name, w.id`, [userId]);
  return rows;
}
