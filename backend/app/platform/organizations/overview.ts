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
