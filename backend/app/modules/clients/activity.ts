import { randomUUID } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";

export async function recordClientActivity(connection: PoolConnection, workspace: string, client: string, actor: string, description: string) {
  await connection.execute(
    "INSERT INTO client_activity (workspace_id, client_id, id, actor_id, description, created_at) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3))",
    [workspace, client, randomUUID(), actor, description]);
}
