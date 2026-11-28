import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { Role } from "@contracts/workspace";
import { InputError } from "@api/shared/validators/input";

export type OrganizationContext = { organizationId: string; userId: string; role: Role };
type Access = "read" | "write" | "admin";

export async function resolveOrganization(
  connection: PoolConnection, userId: string, organizationId: string, access: Access,
): Promise<OrganizationContext> {
  const [rows] = await connection.execute<(RowDataPacket & { role: Role })[]>(
    "SELECT role FROM members WHERE user_id = ? AND workspace_id = ?" + (access === "read" ? "" : " FOR UPDATE"),
    [userId, organizationId]);
  const role = rows[0]?.role;
  if (!role || (access === "write" && role === "Viewer") || (access === "admin" && role !== "Admin")) {
    throw new InputError(access === "read" ? "Organization unavailable." : "You do not have permission to make this change.");
  }
  return { organizationId, userId, role };
}
