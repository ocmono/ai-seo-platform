"use server";

import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { validatePageAuditInput } from "@api/gateways/engines";
import { requireUser } from "@api/identity/authentication/session";
import { wakeAuditWorker } from "@api/modules/integrations/audit-queue";
import { nextWeeklyAudit } from "@api/modules/integrations/audit-schedules";
import { actionError, choice, field, InputError, recordId } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy } from "@api/tenancy/policies";
import { requireProjectModule } from "@api/tenancy/workspace-scope";

export async function saveAuditSchedule(_: { error: string; message?: string }, form: FormData): Promise<{ error: string; message?: string }> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const project = recordId(form, "project");
    const operation = choice(form, "operation", ["save", "pause"] as const);
    await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "admin");
      await requireProjectModule(db, workspace, project, "seo", user.id);
      if (operation === "pause") {
        await db.execute("UPDATE seo_audit_schedules SET enabled=FALSE WHERE workspace_id=? AND project_id=?", [workspace, project]);
        return;
      }
      if (!(await lockPolicy(db, workspace)).seoEnabled) throw new InputError("Enable SEO in Organization settings before scheduling audits.");
      const strategy = choice(form, "strategy", ["desktop", "mobile"] as const);
      const weekday = Number(choice(form, "weekday", ["0", "1", "2", "3", "4", "5", "6"] as const));
      const time = field(form, "time");
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new InputError("Choose a valid UTC time.");
      const [[target]] = await db.execute<(RowDataPacket & { url: string })[]>("SELECT url FROM projects WHERE workspace_id=? AND id=?", [workspace, project]);
      const invalid = validatePageAuditInput({ url: target?.url ?? "", strategy });
      if (invalid) throw new InputError(invalid.message);
      const next = nextWeeklyAudit(weekday, time, new Date());
      await db.execute(`INSERT INTO seo_audit_schedules (workspace_id, project_id, strategy, weekday, run_time, next_run_at)
        VALUES (?, ?, ?, ?, ?, ?) AS input ON DUPLICATE KEY UPDATE strategy=input.strategy, weekday=input.weekday,
        run_time=input.run_time, next_run_at=input.next_run_at, enabled=TRUE`, [workspace, project, strategy, weekday, time, next]);
    });
    await wakeAuditWorker();
    refresh();
    return { error: "", message: operation === "pause" ? "Schedule paused." : "Weekly audit schedule saved." };
  } catch (error) {
    return actionError(error);
  }
}
