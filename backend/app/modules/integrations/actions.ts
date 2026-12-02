import { wakeAuditWorker } from "@api/modules/integrations/audit-queue";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { aiProviders, seoStrategies, type EngineResult, type EngineSettings } from "@contracts/engines";
import { runEngine, validatePageAuditInput } from "@api/gateways/engines";
import { listModels, verifyModel, verifyProviderKey } from "@api/gateways/ai_providers";
import { requireUser } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { actionError, choice, field, InputError, recordId, text } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy, reserveEngineRequest } from "@api/tenancy/policies";
import { getCredential } from "@api/gateways/credentials";
import { encryptCredential } from "@api/gateways/credentials";

export async function availableModels(form: FormData): Promise<{ error: string; models: string[] }> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const provider = choice(form, "provider", aiProviders);
    const key = await transaction(async (connection) => {
      const context = await resolveOrganization(connection, user.id, workspace, "admin");
      const policy = await lockPolicy(connection, context.organizationId);
      if (!policy.aiEnabled) throw new InputError("AI is disabled in Organization settings.");
      const credential = await getCredential(connection, workspace, provider, policy.allowSharedCredentials);
      if (!credential) throw new InputError("Save an API key for this provider first.");
      await reserveEngineRequest(connection, context, policy);
      return credential;
    });
    return { error: "", models: await listModels(provider, key) };
  } catch (error) {
    return { ...actionError(error), models: [] };
  }
}

export async function configureIntegration(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const provider = choice(form, "provider", aiProviders);
    const operation = choice(form, "operation", ["test", "save", "clear"] as const);
    let verification: EngineResult | undefined;
    if (operation === "test") {
      const key = await transaction(async (connection) => {
        const context = await resolveOrganization(connection, user.id, workspace, "admin");
        const policy = await lockPolicy(connection, context.organizationId);
        if (!policy.aiEnabled) throw new InputError("AI is disabled in Organization settings.");
        const credential = await getCredential(connection, workspace, provider, policy.allowSharedCredentials);
        if (!credential) throw new InputError(`No ${provider} API key is configured for this organization.`);
        await reserveEngineRequest(connection, context, policy);
        return credential;
      });
      verification = await verifyProviderKey(provider, key);
    }
    await transaction(async (connection) => {
      const context = await resolveOrganization(connection, user.id, workspace, "admin");
      await lockPolicy(connection, context.organizationId);
      if (operation === "clear") {
        await connection.execute("DELETE FROM organization_credentials WHERE workspace_id = ? AND provider = ?", [workspace, provider]);
      } else if (operation === "save") {
        const key = text(form, "key", "API key", 1000);
        if (!/^[\x21-\x7e]+$/.test(key)) throw new InputError("Enter an API key without spaces or line breaks.");
        const secret = encryptCredential(workspace, provider, key);
        await connection.execute(`INSERT INTO organization_credentials (workspace_id, provider, secret) VALUES (?, ?, ?)
          ON DUPLICATE KEY UPDATE secret = VALUES(secret)`, [workspace, provider, secret]);
      } else if (field(form, "operation") !== "test") {
        throw new InputError("Choose an integration operation.");
      }
    });
    refresh();
    return verification ?? { error: "", message: operation === "clear" ? "Provider key removed." : "Provider key saved." };
  } catch (error) {
    return actionError(error);
  }
}

export async function saveEngine(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const kind = choice(form, "kind", ["ai", "seo"] as const);
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "admin");
      const clear = field(form, "operation") === "clear";
      if (kind === "ai") {
        const provider = clear ? null : choice(form, "provider", aiProviders);
        const model = clear ? "" : text(form, "model", "Model ID", 120);
        if (model && !/^[\w][\w.:-]*$/.test(model)) throw new InputError("Enter a valid model ID.");
        await connection.execute(
          `INSERT INTO workspace_engines (workspace_id, ai_provider, ai_model) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE ai_provider = ?, ai_model = ?`, [workspace, provider, model, provider, model]);
      } else {
        const strategy = clear ? null : choice(form, "strategy", seoStrategies);
        await connection.execute(
          `INSERT INTO workspace_engines (workspace_id, seo_strategy) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE seo_strategy = ?`, [workspace, strategy, strategy]);
      }
    });
    refresh();
    return { error: "", message: "Settings saved." };
  } catch (error) {
    return actionError(error);
  }
}

export async function testEngine(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const kind = choice(form, "kind", ["ai", "seo"] as const);
    const run = await transaction(async (connection) => {
      const context = await resolveOrganization(connection, user.id, workspace, kind === "ai" ? "admin" : "write");
      const policy = await lockPolicy(connection, context.organizationId);
      if (!(kind === "ai" ? policy.aiEnabled : policy.seoEnabled)) {
        throw new InputError("This engine is disabled by your organization policy.");
      }
      const [rows] = await connection.execute<(RowDataPacket & { ai_provider: EngineSettings["aiProvider"]; ai_model: string; seo_strategy: EngineSettings["seoStrategy"] })[]>(
        "SELECT ai_provider, ai_model, seo_strategy FROM workspace_engines WHERE workspace_id = ?", [workspace]);
      const settings = rows[0];
      if (kind === "ai") {
        if (!settings?.ai_provider) throw new InputError("Save an AI provider and model first.");
        const key = await getCredential(connection, workspace, settings.ai_provider, policy.allowSharedCredentials);
        if (!key) throw new InputError("Set an API key for this provider in Organization settings or configure an allowed shared key.");
        await reserveEngineRequest(connection, context, policy);
        return { kind, provider: settings.ai_provider, model: settings.ai_model, key };
      }
      const projectId = recordId(form, "project");
      await requireProjectModule(connection, workspace, projectId, "seo", user.id);
      const [projects] = await connection.execute<(RowDataPacket & { url: string })[]>(
        "SELECT url FROM projects WHERE workspace_id = ? AND id = ?", [workspace, projectId]);
      const projectUrl = projects[0]?.url;
      const strategy = field(form, "strategy") ? choice(form, "strategy", seoStrategies) : settings?.seo_strategy ?? "mobile";
      const input = { url: projectUrl ?? "", strategy };
      const error = validatePageAuditInput(input);
      if (error) throw new InputError(error.message);
      const key = await getCredential(connection, workspace, "PageSpeed", policy.allowSharedCredentials);
      await reserveEngineRequest(connection, context, policy);
      return { kind, input, key };
    });

    if (run.kind === "ai") return await verifyModel(run.provider, run.model, run.key);
    const audit = await runEngine("seo.audit.page", run.input, run.key);
    return audit.ok
      ? { error: "", message: `Lighthouse SEO category score (${run.input.strategy}) · ${audit.result.score}/100` }
      : { error: audit.error.message };
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")) {
      return { error: "Could not reach the engine. Try again." };
    }
    return actionError(error);
  }
}

export async function runSeoAudit(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const projectId = recordId(form, "project");
    const strategy = choice(form, "strategy", seoStrategies);
    const queued = await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      await requireProjectModule(connection, workspace, projectId, "seo", user.id);
      const policy = await lockPolicy(connection, workspace);
      if (!policy.seoEnabled) throw new InputError("SEO is disabled in Organization settings.");
      const [projects] = await connection.execute<(RowDataPacket & { name: string; url: string })[]>(
        "SELECT name, url FROM projects WHERE workspace_id = ? AND id = ?", [workspace, projectId]);
      const project = projects[0];
      if (!project) throw new InputError("Project unavailable in this workspace.");
      const error = validatePageAuditInput({ url: project.url, strategy });
      if (error) throw new InputError(error.message);
      const [pending] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM seo_audit_runs WHERE workspace_id = ? AND project_id = ? AND strategy = ?
         AND source_audit_id IS NULL AND status IN ('Queued', 'Running') LIMIT 1`, [workspace, projectId, strategy]);
      if (pending.length) return false;
      await connection.execute(
        `INSERT INTO seo_audit_runs (id, workspace_id, project_id, project_name, url, strategy, status, findings, available_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Queued', JSON_ARRAY(), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [randomUUID(), workspace, projectId, project.name, project.url, strategy]);
      return true;
    });
    if (queued) await wakeAuditWorker();
    refresh();
    return { error: "", message: queued ? "Audit queued. Follow its progress in audit history." : "An audit for this project and device is already in progress." };
  } catch (error) {
    return actionError(error);
  }
}
