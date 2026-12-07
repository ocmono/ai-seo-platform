import { randomUUID } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

export function nextWeeklyAudit(weekday: number, time: string, now: Date) {
  const next = new Date(now);
  const [hour, minute] = time.split(":").map(Number);
  next.setUTCHours(hour, minute, 0, 0);
  next.setUTCDate(next.getUTCDate() + ((weekday - now.getUTCDay() + 7) % 7));
  if (next <= now) next.setUTCDate(next.getUTCDate() + 7);
  return next.toISOString().slice(0, 19).replace("T", " ");
}

type ScheduledRun = { id: string; strategy: string; status: string; score: number | null; error: string | null; finishedAt: string | null };
export type ProjectAuditSchedule = {
  strategy: "desktop" | "mobile"; weekday: number; time: string; enabled: number; nextRun: string;
  lastRun?: ScheduledRun; lastSuccess?: ScheduledRun;
};

export async function readAuditSchedule(db: PoolConnection, workspace: string, project: string): Promise<ProjectAuditSchedule | null> {
  const [[schedule]] = await db.execute<(RowDataPacket & ProjectAuditSchedule)[]>(`SELECT strategy, weekday, TIME_FORMAT(run_time, '%H:%i') AS time, enabled,
    DATE_FORMAT(next_run_at, '%Y-%m-%dT%H:%i:%sZ') AS nextRun FROM seo_audit_schedules WHERE workspace_id=? AND project_id=?`, [workspace, project]);
  if (!schedule) return null;
  const select = `SELECT id, strategy, status, score, error, DATE_FORMAT(finished_at, '%Y-%m-%dT%H:%i:%sZ') AS finishedAt
    FROM seo_audit_runs WHERE workspace_id=? AND project_id=? AND scheduled_for IS NOT NULL`;
  const [[lastRun]] = await db.execute<(RowDataPacket & ScheduledRun)[]>(select + " ORDER BY scheduled_for DESC LIMIT 1", [workspace, project]);
  const [[lastSuccess]] = await db.execute<(RowDataPacket & ScheduledRun)[]>(select + " AND status='Completed' ORDER BY scheduled_for DESC LIMIT 1", [workspace, project]);
  return { ...schedule, lastRun, lastSuccess };
}

export async function enqueueDueAudit(db: PoolConnection) {
  const [[due]] = await db.execute<(RowDataPacket & {
    workspace_id: string; project_id: string; weekday: number; run_time: string; strategy: string;
    scheduled: string; nowUtc: string;
  })[]>(`SELECT s.workspace_id, s.project_id, s.weekday, s.run_time, s.strategy,
    DATE_FORMAT(s.next_run_at, '%Y-%m-%d %H:%i:%s') AS scheduled, DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS nowUtc
    FROM seo_audit_schedules s WHERE s.enabled AND s.next_run_at <= UTC_TIMESTAMP(3)
    AND NOT EXISTS (SELECT 1 FROM seo_audit_runs r WHERE r.workspace_id=s.workspace_id AND r.project_id=s.project_id
      AND r.scheduled_for IS NOT NULL AND r.status IN ('Queued','Running'))
    ORDER BY s.next_run_at LIMIT 1 FOR UPDATE SKIP LOCKED`);
  if (!due) return false;
  await db.execute(`INSERT INTO seo_audit_runs
    (id, workspace_id, project_id, project_name, url, strategy, status, findings, scheduled_for, available_at, created_at)
    SELECT ?, workspace_id, id, name, url, ?, 'Queued', JSON_ARRAY(), ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)
    FROM projects WHERE workspace_id=? AND id=?`,
  [randomUUID(), due.strategy, due.scheduled, due.workspace_id, due.project_id]);
  await db.execute("UPDATE seo_audit_schedules SET next_run_at=? WHERE workspace_id=? AND project_id=?",
    [nextWeeklyAudit(due.weekday, due.run_time, new Date(due.nowUtc)), due.workspace_id, due.project_id]);
  return true;
}
