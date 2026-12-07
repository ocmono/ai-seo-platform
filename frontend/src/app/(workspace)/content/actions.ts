"use server";

import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { wakeAuditWorker } from "@api/modules/integrations/audit-queue";
import { requireUser } from "@api/identity/authentication/session";
import { actionError, InputError, recordId, text } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy, reserveEngineRequest } from "@api/tenancy/policies";
import { requireProjectModule } from "@api/tenancy/workspace-scope";

export async function createContentBrief(form: FormData): Promise<{ error: string; jobId?: string }> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const project = recordId(form, "project");
    const topic = text(form, "topic", "Topic", 100);
    const jobId = await transaction(async (db) => {
      const context = await resolveOrganization(db, user.id, workspace, "write");
      await requireProjectModule(db, workspace, project, "content", user.id);
      const policy = await lockPolicy(db, workspace);
      if (!policy.aiEnabled) throw new InputError("Enable AI in Organization settings before generating a brief.");
      const [[existing]] = await db.execute<RowDataPacket[]>(
        "SELECT id FROM content_brief_jobs WHERE workspace_id = ? AND project_id = ? AND user_id = ? AND topic = ? AND status IN ('Queued', 'Running')",
        [workspace, project, user.id, topic]);
      if (existing) return String(existing.id);
      await reserveEngineRequest(db, context, policy);
      const id = randomUUID();
      await db.execute("INSERT INTO content_brief_jobs (id, workspace_id, project_id, user_id, topic) VALUES (?, ?, ?, ?, ?)",
        [id, workspace, project, user.id, topic]);
      return id;
    });
    await wakeAuditWorker();
    return { error: "", jobId };
  } catch (error) {
    return actionError(error);
  }
}

export async function contentBriefStatus(workspace: string, jobId: string): Promise<{
  status?: "Queued" | "Running" | "Completed" | "Failed"; error: string;
}> {
  try {
    const user = await requireUser();
    return await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "write");
      const [[job]] = await db.execute<RowDataPacket[]>(
        "SELECT project_id, status, error FROM content_brief_jobs WHERE workspace_id = ? AND id = ? AND user_id = ?",
        [workspace, jobId, user.id]);
      if (!job) throw new InputError("This brief request is unavailable.");
      await requireProjectModule(db, workspace, job.project_id, "content", user.id);
      return { status: job.status, error: job.error ?? "" };
    });
  } catch (error) {
    return actionError(error);
  }
}
