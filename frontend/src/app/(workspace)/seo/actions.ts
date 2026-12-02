"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { getCredential } from "@api/gateways/credentials";
import { requireUser } from "@api/identity/authentication/session";
import { wakeAuditWorker } from "@api/modules/integrations/audit-queue";
import { actionError, InputError, recordId } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { lockPolicy } from "@api/tenancy/policies";
import type { EngineResult, SeoRecommendation } from "@contracts/engines";

export async function queueClaudeAnalysis(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const id = recordId(form, "audit");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      const policy = await lockPolicy(connection, workspace);
      if (!policy.seoEnabled || !policy.aiEnabled) throw new InputError("Enable SEO and AI in Organization settings.");
      const [[settings]] = await connection.execute<(RowDataPacket & { ai_model: string })[]>(
        "SELECT ai_model FROM workspace_engines WHERE workspace_id = ? AND ai_provider = 'Anthropic'", [workspace]);
      if (!settings?.ai_model) throw new InputError("Select an Anthropic model in AI Providers.");
      if (!await getCredential(connection, workspace, "Anthropic", policy.allowSharedCredentials)) {
        throw new InputError("Configure an Anthropic API key in Organization settings.");
      }
      const [[source]] = await connection.execute<(RowDataPacket & { project_id: string })[]>(
        `SELECT project_id FROM seo_audit_runs WHERE workspace_id = ? AND id = ? AND status = 'Completed'
         AND source_audit_id IS NULL FOR UPDATE`, [workspace, id]);
      if (!source) throw new InputError("Choose a completed PageSpeed audit.");
      await requireProjectModule(connection, workspace, source.project_id, "seo", user.id);
      const [[existing]] = await connection.execute<RowDataPacket[]>(
        "SELECT id FROM seo_audit_runs WHERE workspace_id = ? AND source_audit_id = ? AND status <> 'Failed' LIMIT 1",
        [workspace, id]);
      if (existing) throw new InputError("This audit already has a Claude analysis.");
      await connection.execute(
        `INSERT INTO seo_audit_runs (id, workspace_id, project_id, project_name, url, strategy, status, score,
          findings, source_audit_id, claude_model, available_at, created_at)
         SELECT ?, workspace_id, project_id, project_name, url, strategy, 'Queued', score, findings, id, ?,
           UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) FROM seo_audit_runs WHERE workspace_id = ? AND id = ?`,
        [randomUUID(), settings.ai_model, workspace, id]);
    });
    await wakeAuditWorker();
    refresh();
    return { error: "", message: "Claude analysis queued." };
  } catch (error) {
    return actionError(error);
  }
}

export async function createRecommendationTask(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const id = recordId(form, "audit");
    const index = Number(form.get("recommendation"));
    if (!/^[0-4]$/.test(String(form.get("recommendation")))) throw new InputError("Choose a recommendation.");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      const [[analysis]] = await connection.execute<(RowDataPacket & { project_id: string; recommendations: SeoRecommendation[] })[]>(
        `SELECT project_id, recommendations FROM seo_audit_runs
         WHERE workspace_id = ? AND id = ? AND source_audit_id IS NOT NULL AND status = 'Completed' FOR UPDATE`, [workspace, id]);
      const recommendation = analysis?.recommendations?.[index];
      if (!recommendation) throw new InputError("Recommendation unavailable.");
      if (recommendation.taskId) return;
      await requireProjectModule(connection, workspace, analysis.project_id, "seo", user.id);
      const taskId = randomUUID();
      await connection.execute(
        `INSERT INTO tasks (workspace_id, id, project_id, title, description, priority, status, category)
         VALUES (?, ?, ?, ?, ?, 'Medium', 'To do', 'SEO')`,
        [workspace, taskId, analysis.project_id, recommendation.title, recommendation.description]);
      recommendation.taskId = taskId;
      await connection.execute("UPDATE seo_audit_runs SET recommendations = ? WHERE workspace_id = ? AND id = ?",
        [JSON.stringify(analysis.recommendations), workspace, id]);
    });
    refresh();
    return { error: "", message: "SEO task created." };
  } catch (error) {
    return actionError(error);
  }
}
