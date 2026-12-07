import type { RowDataPacket } from "mysql2/promise";
import { database, transaction } from "@api/core/database/pool";
import { InputError } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy } from "@api/tenancy/policies";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { type ClientKnowledge, knowledgeFields } from "@contracts/client-profile";
import { generateContentBrief } from "@engines/claude-seo";

type BriefJob = RowDataPacket & { id: string; workspace_id: string; project_id: string; user_id: string; topic: string };

export async function processContentBrief() {
  const job = await transaction(async (db) => {
    await db.execute(`UPDATE content_brief_jobs SET status = 'Failed', error = 'The worker stopped before saving the brief. Try again.', lease_until = NULL
      WHERE status = 'Running' AND lease_until <= UTC_TIMESTAMP(3)`);
    const [[queued]] = await db.execute<BriefJob[]>(`SELECT id, workspace_id, project_id, user_id, topic
      FROM content_brief_jobs WHERE status = 'Queued' ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`);
    if (!queued) return null;
    await db.execute(`UPDATE content_brief_jobs SET status = 'Running', lease_until = UTC_TIMESTAMP(3) + INTERVAL 3 MINUTE WHERE id = ?`, [queued.id]);
    return queued;
  });
  if (!job) return false;

  try {
    const input = await transaction(async (db) => {
      await resolveOrganization(db, job.user_id, job.workspace_id, "write");
      await requireProjectModule(db, job.workspace_id, job.project_id, "content", job.user_id);
      if (!(await lockPolicy(db, job.workspace_id)).aiEnabled) throw new InputError("AI is disabled in Organization settings.");
      const [[client]] = await db.execute<(RowDataPacket & { name: string; url: string; knowledge: ClientKnowledge | null })[]>(
        `SELECT c.name, p.url, c.knowledge FROM projects p JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
         WHERE p.workspace_id = ? AND p.id = ?`, [job.workspace_id, job.project_id]);
      if (!client) throw new InputError("This project is unavailable.");
      const knowledge = Object.fromEntries(Object.keys(knowledgeFields).flatMap((field) => {
        const value = client.knowledge?.[field as keyof ClientKnowledge];
        return typeof value === "string" && value.trim() ? [[field, value.slice(0, 1500)]] : [];
      }));
      return { topic: job.topic, client: client.name, website: client.url, knowledge };
    });
    const outcome = await generateContentBrief(input);
    if (!outcome.ok) {
      throw new InputError(outcome.error.code === "provider_error"
        ? "Claude CLI could not generate the brief. Check the worker’s Claude sign-in and usage limits."
        : outcome.error.message);
    }
    await transaction(async (db) => {
      await resolveOrganization(db, job.user_id, job.workspace_id, "write");
      await requireProjectModule(db, job.workspace_id, job.project_id, "content", job.user_id);
      const [[running]] = await db.execute<RowDataPacket[]>(`SELECT id FROM content_brief_jobs
        WHERE id = ? AND status = 'Running' AND lease_until > UTC_TIMESTAMP(3) FOR UPDATE`, [job.id]);
      if (!running) return;
      await db.execute(`INSERT INTO tasks (workspace_id, id, project_id, title, description, priority, status, category)
        VALUES (?, ?, ?, ?, ?, 'Medium', 'To do', 'Content')`,
      [job.workspace_id, job.id, job.project_id, `SEO brief: ${job.topic}`, outcome.result]);
      await db.execute("UPDATE content_brief_jobs SET status = 'Completed', lease_until = NULL WHERE id = ?", [job.id]);
    });
  } catch (error) {
    if (!(error instanceof InputError)) console.error("Content brief job failed:", error instanceof Error ? error.name : "Unknown error");
    await database().execute("UPDATE content_brief_jobs SET status = 'Failed', error = ?, lease_until = NULL WHERE id = ? AND status = 'Running'",
      [error instanceof InputError ? error.message.slice(0, 300) : "Unable to save the brief. Try again.", job.id]);
  }
  return true;
}
