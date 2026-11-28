import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { aiProviders, seoStrategies, type EngineResult, type EngineSettings } from "@contracts/engines";
import { seoEngines } from "@api/gateways/engines";
import { verifyModel } from "@api/gateways/ai_providers";
import { requireUser } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { actionError, choice, field, InputError, recordId, text } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy, reserveEngineRequest } from "@api/tenancy/policies";
import { getCredential } from "@api/gateways/credentials";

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
      const context = await resolveOrganization(connection, user.id, workspace, "admin");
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
      if (!settings?.seo_strategy) throw new InputError("Save an SEO strategy first.");
      const [projects] = await connection.execute<(RowDataPacket & { url: string })[]>(
        "SELECT url FROM projects WHERE workspace_id = ? AND id = ?", [workspace, recordId(form, "project")]);
      const projectUrl = projects[0]?.url;
      if (!projectUrl) throw new InputError("Choose a project with a public website URL.");
      const key = await getCredential(connection, workspace, "PageSpeed", policy.allowSharedCredentials);
      await reserveEngineRequest(connection, context, policy);
      return { kind, strategy: settings.seo_strategy, projectUrl, key };
    });

    return run.kind === "ai"
      ? await verifyModel(run.provider, run.model, run.key)
      : await seoEngines.pagespeed(run.projectUrl, run.strategy, run.key);
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")) {
      return { error: "Could not reach the engine. Try again." };
    }
    return actionError(error);
  }
}
