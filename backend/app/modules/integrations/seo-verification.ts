import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { PageAuditInput, SeoFinding } from "@contracts/engines";

export async function findTaskAudit(db: PoolConnection, workspace: string, project: string, task: string) {
  const [[audit]] = await db.execute<(RowDataPacket & PageAuditInput & { id: string; project_name: string; findings: SeoFinding[] })[]>(
    `SELECT id, project_name, url, strategy, findings FROM seo_audit_runs
     WHERE workspace_id = ? AND project_id = ? AND status = 'Completed'
       AND source_audit_id IS NULL AND claude_model IS NULL
       AND JSON_CONTAINS(findings, JSON_OBJECT('taskId', ?))
     ORDER BY finished_at DESC, id DESC LIMIT 1`, [workspace, project, task]);
  const finding = audit?.findings.find(({ taskId }) => taskId === task);
  return finding ? { audit, finding } : null;
}
