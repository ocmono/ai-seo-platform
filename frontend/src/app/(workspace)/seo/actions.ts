"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { getCredential } from "@api/gateways/credentials";
import { requireUser } from "@api/identity/authentication/session";
import { wakeAuditWorker } from "@api/modules/integrations/audit-queue";
import { runSeoAudit } from "@api/modules/integrations/actions";
import { findTaskAudit } from "@api/modules/integrations/seo-verification";
import { actionError, dueDate, field, hasCode, InputError, recordId, text } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { lockPolicy } from "@api/tenancy/policies";
import { validatePageAuditInput } from "@api/gateways/engines";
import type { EngineResult, SeoFinding, SeoRecommendation } from "@contracts/engines";

export async function dispatchSeoAction(form: FormData): Promise<EngineResult> {
  switch (field(form, "intent")) {
    case "quick-check":
      return runSeoAudit(form);
    case "full-audit":
      return queueFullSeoReport(form);
    case "recommendations":
      return queueClaudeAnalysis(form);
    default:
      return { error: "Choose a supported SEO action." };
  }
}

export async function queueSeoFixVerification(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const taskId = recordId(form, "task");
    const queued = await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "write");
      const policy = await lockPolicy(db, workspace);
      if (!policy.seoEnabled) throw new InputError("SEO is disabled in Organization settings.");
      const [[task]] = await db.execute<(RowDataPacket & { project_id: string; status: string })[]>(
        "SELECT project_id, status FROM tasks WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, taskId]);
      if (task?.status !== "Done") throw new InputError("Mark the linked task done before verifying the fix.");
      await requireProjectModule(db, workspace, task.project_id, "seo", user.id);
      const source = await findTaskAudit(db, workspace, task.project_id, taskId);
      if (!source) throw new InputError("This task is not linked to a Lighthouse finding.");
      const { audit, finding } = source;
      const invalid = validatePageAuditInput(audit);
      if (invalid) throw new InputError(invalid.message);
      if (!/^[a-z0-9-]{1,100}$/.test(finding.id)) throw new InputError("This Lighthouse check cannot be verified.");
      const [[pending]] = await db.execute<RowDataPacket[]>(
        `SELECT id FROM seo_audit_runs WHERE workspace_id = ? AND verification_task_id = ?
         AND status IN ('Queued', 'Running') LIMIT 1`, [workspace, taskId]);
      if (pending) return false;
      await db.execute(
        `INSERT INTO seo_audit_runs (id, workspace_id, project_id, project_name, url, strategy, status, findings,
         verification_source_id, verification_task_id, verification_check, available_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Queued', JSON_ARRAY(), ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [randomUUID(), workspace, task.project_id, audit.project_name, audit.url, audit.strategy, audit.id, taskId, finding.id]);
      return true;
    });
    if (queued) await wakeAuditWorker();
    refresh();
    return { error: "", message: queued ? "Verification audit queued." : "Verification is already in progress." };
  } catch (error) {
    return actionError(error);
  }
}

export async function createFindingTask(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const auditId = recordId(form, "audit");
    const findingId = text(form, "finding", "Finding");
    const assignee = field(form, "assignee") ? recordId(form, "assignee") : null;
    const due = dueDate(form);
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      const [[audit]] = await connection.execute<(RowDataPacket & { project_id: string; findings: SeoFinding[]; strategy: string; url: string })[]>(
        `SELECT project_id, findings, strategy, url FROM seo_audit_runs
         WHERE workspace_id = ? AND id = ? AND source_audit_id IS NULL AND status = 'Completed' FOR UPDATE`, [workspace, auditId]);
      const finding = audit?.findings.find(({ id }) => id === findingId);
      if (!finding) throw new InputError("Audit finding unavailable.");
      await requireProjectModule(connection, workspace, audit.project_id, "seo", user.id);
      if (finding.taskId) {
        const [[existing]] = await connection.execute<RowDataPacket[]>(
          "SELECT id FROM tasks WHERE workspace_id = ? AND id = ?", [workspace, finding.taskId]);
        if (existing) return;
      }
      const taskId = randomUUID();
      await connection.execute(
        `INSERT INTO tasks (workspace_id, id, project_id, title, description, assignee_id, due, priority, status, category)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Medium', 'To do', 'SEO')`,
        [workspace, taskId, audit.project_id, finding.title.slice(0, 120),
          `PageSpeed Lighthouse SEO finding for ${audit.url} (${audit.strategy}). Finding score: ${finding.score}/100. Source audit: ${auditId}.`,
          assignee, due]);
      finding.taskId = taskId;
      await connection.execute("UPDATE seo_audit_runs SET findings = ? WHERE workspace_id = ? AND id = ?",
        [JSON.stringify(audit.findings), workspace, auditId]);
    });
    refresh();
    return { error: "", message: "SEO task linked to this finding." };
  } catch (error) {
    if (hasCode(error, "ER_NO_REFERENCED_ROW_2")) return { error: "Choose an assignee in this workspace." };
    return actionError(error);
  }
}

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
      const credential = await getCredential(connection, workspace, "Anthropic", policy.allowSharedCredentials);
      if (credential && !settings?.ai_model) throw new InputError("Select an Anthropic model in AI Providers.");
      const model = settings?.ai_model || "claude-cli";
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
        [randomUUID(), model, workspace, id]);
    });
    await wakeAuditWorker();
    refresh();
    return { error: "", message: "Claude analysis queued." };
  } catch (error) {
    return actionError(error);
  }
}

export async function queueFullSeoReport(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const projectId = recordId(form, "project");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      const policy = await lockPolicy(connection, workspace);
      if (!policy.seoEnabled || !policy.aiEnabled) throw new InputError("Enable SEO and AI in Organization settings.");
      await requireProjectModule(connection, workspace, projectId, "seo", user.id);
      const [[project]] = await connection.execute<(RowDataPacket & { name: string; url: string })[]>(
        "SELECT name, url FROM projects WHERE workspace_id = ? AND id = ?", [workspace, projectId]);
      if (!project) throw new InputError("Choose a project.");
      const invalid = validatePageAuditInput({ url: project.url, strategy: "desktop" });
      if (invalid) throw new InputError(invalid.message);
      const [[active]] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM seo_audit_runs WHERE workspace_id = ? AND project_id = ? AND claude_model = 'seo-audit'
         AND status IN ('Queued', 'Running') LIMIT 1`, [workspace, projectId]);
      if (active) throw new InputError("A full SEO report is already running for this project.");
      await connection.execute(
        `INSERT INTO seo_audit_runs (id, workspace_id, project_id, project_name, url, strategy, status, findings, claude_model, available_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'desktop', 'Queued', '[]', 'seo-audit', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [randomUUID(), workspace, projectId, project.name, project.url]);
    });
    await wakeAuditWorker();
    refresh();
    return { error: "", message: "Full SEO report started. It appears on this page when Claude SEO finishes." };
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
