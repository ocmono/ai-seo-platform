import { loadEnvFile } from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import type { RowDataPacket } from "mysql2/promise";
import { database, transaction } from "@api/core/database/pool";
import { getCredential } from "@api/gateways/credentials";
import { runEngine } from "@api/gateways/engines";
import { auditQueue, auditRedis, publishAuditWorkerHeartbeat } from "@api/modules/integrations/audit-queue";
import { InputError } from "@api/shared/validators/input";
import { lockPolicy, reserveEngineRequest } from "@api/tenancy/policies";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import type { PageAuditInput, SeoFinding } from "@contracts/engines";
import { knowledgeFields, type ClientKnowledge } from "@contracts/client-profile";
import { analyzeSeo, runFullSeoAudit } from "@engines/claude-seo";
import { processContentBrief } from "./content-briefs";
import { processContentArticle } from "./content-articles";
import { enqueueDueAudit } from "@api/modules/integrations/audit-schedules";

try { loadEnvFile(".env.local"); } catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

type Job = RowDataPacket & PageAuditInput & {
  id: string; workspace_id: string; attempts: number; claude_model: string | null;
  project_id: string; score: number; findings: SeoFinding[];
};
const maxAttempts = 3;

async function claim() {
  return transaction(async (connection) => {
    await connection.execute(
      `UPDATE seo_audit_runs SET status = 'Failed', error = 'The worker stopped before completing the audit.',
       finished_at = UTC_TIMESTAMP(3), lease_until = NULL
       WHERE status = 'Running' AND lease_until <= UTC_TIMESTAMP(3) AND attempts >= ?`, [maxAttempts]);
    const [[job]] = await connection.execute<Job[]>(
      `SELECT id, workspace_id, project_id, url, strategy, attempts, claude_model, score, findings,
        verification_check AS verificationCheck FROM seo_audit_runs
       WHERE (status = 'Queued' AND available_at <= UTC_TIMESTAMP(3))
          OR (status = 'Running' AND lease_until <= UTC_TIMESTAMP(3))
       ORDER BY available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`);
    if (!job) return null;
    job.attempts += 1;
    await connection.execute(
      `UPDATE seo_audit_runs SET status = 'Running', attempts = ?, lease_until = UTC_TIMESTAMP(3) + INTERVAL ? SECOND
       WHERE id = ?`, [job.attempts, job.claude_model === "seo-audit" ? 20 * 60 : job.claude_model ? 180 : 90, job.id]);
    return job;
  });
}

async function run(job: Job) {
  let outcome;
  try {
    const { key, clientContext } = await transaction(async (connection) => {
      await requireProjectModule(connection, job.workspace_id, job.project_id, "seo");
      const policy = await lockPolicy(connection, job.workspace_id);
      if (!policy.seoEnabled) throw new InputError("SEO is disabled in Organization settings.");
      if (job.claude_model && !policy.aiEnabled) throw new InputError("AI is disabled in Organization settings.");
      const credential = await getCredential(connection, job.workspace_id, job.claude_model ? "Anthropic" : "PageSpeed", policy.allowSharedCredentials);
      let clientContext: ClientKnowledge | undefined;
      if (job.claude_model) {
        const [[client]] = await connection.execute<(RowDataPacket & { knowledge: ClientKnowledge | null })[]>(
          `SELECT c.knowledge FROM projects p JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
           WHERE p.workspace_id = ? AND p.id = ?`, [job.workspace_id, job.project_id]);
        if (!client) throw new InputError("The audit project is unavailable.");
        clientContext = Object.fromEntries(Object.keys(knowledgeFields).flatMap((field) => {
          const value = client.knowledge?.[field as keyof ClientKnowledge];
          return typeof value === "string" && value.trim() ? [[field, value]] : [];
        }));
      }
      await reserveEngineRequest(connection, { organizationId: job.workspace_id }, policy);
      return { key: credential, clientContext };
    });
    outcome = job.claude_model === "seo-audit"
      ? await runFullSeoAudit(job.url)
      : job.claude_model
      ? await analyzeSeo(job.claude_model, key, { score: job.score, findings: job.findings }, clientContext)
      : await runEngine("seo.audit.page", job, key);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    await database().execute(
      `UPDATE seo_audit_runs SET status = 'Failed', error = ?, finished_at = UTC_TIMESTAMP(3), lease_until = NULL
       WHERE id = ? AND attempts = ? AND status = 'Running'`, [error.message, job.id, job.attempts]);
    return;
  }

  if (!outcome.ok && outcome.error.code === "unavailable" && job.attempts < maxAttempts) {
    await database().execute(
      `UPDATE seo_audit_runs SET status = 'Queued', available_at = TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP(3)), lease_until = NULL
       WHERE id = ? AND attempts = ? AND status = 'Running'`, [5 * 2 ** (job.attempts - 1), job.id, job.attempts]);
    return;
  }
  const recommendations = outcome.ok && Array.isArray(outcome.result) ? outcome.result : null;
  const report = outcome.ok && typeof outcome.result === "string" ? outcome.result : null;
  const audit = outcome.ok && outcome.result && typeof outcome.result === "object" && !Array.isArray(outcome.result) ? outcome.result : null;
  await database().execute(
    `UPDATE seo_audit_runs SET status = ?, score = ?, findings = ?, recommendations = ?, report = ?, error = ?, verification_result = ?,
     finished_at = UTC_TIMESTAMP(3), lease_until = NULL
     WHERE id = ? AND attempts = ? AND status = 'Running'`,
    [outcome.ok ? "Completed" : "Failed", audit?.score ?? null, JSON.stringify(audit?.findings ?? []),
      recommendations ? JSON.stringify(recommendations) : null, report,
      outcome.ok ? null : outcome.error.message.slice(0, 500), audit?.verification ?? null, job.id, job.attempts]);
}

let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });
let redis = auditRedis();
console.log("PageSpeed audit worker started.");
let activeJob = false;
let lastQueueCheck = 0;
const heartbeat = setInterval(() => {
  if (activeJob || Date.now() - lastQueueCheck < 15000) void publishAuditWorkerHeartbeat();
}, 8000);
async function main() {
  while (!stopping) {
    try {
      await transaction(enqueueDueAudit);
      const job = await claim();
      if (!lastQueueCheck) void publishAuditWorkerHeartbeat();
      lastQueueCheck = Date.now();
      if (job) {
        activeJob = true;
        try { await run(job); } finally { activeJob = false; }
      }
      activeJob = true;
      let processedBrief;
      let processedArticle;
      try {
        processedBrief = await processContentBrief();
        processedArticle = await processContentArticle();
      } finally { activeJob = false; }
      if (!job && !processedBrief && !processedArticle) {
        if (redis.status === "ready") {
          try {
            await redis.blpop(auditQueue, 2);
          } catch {
            await delay(2000);
          }
        } else {
          await delay(2000);
        }
      }
    } catch (error) {
      if (redis.status === "end" || redis.status === "close") redis = auditRedis();
      else console.error("Audit worker operation failed:", error instanceof Error ? error.name : "Unknown error");
      await delay(2000);
    }
  }
  clearInterval(heartbeat);
  redis.disconnect();
  await database().end();
}

void main().catch(() => { clearInterval(heartbeat); process.exitCode = 1; });
