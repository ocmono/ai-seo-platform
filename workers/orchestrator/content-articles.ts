import type { RowDataPacket } from "mysql2/promise";
import { database, transaction } from "@api/core/database/pool";
import { InputError } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy } from "@api/tenancy/policies";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { generateArticleDraft } from "@engines/claude-blog";

type ArticleJob = RowDataPacket & { workspace_id: string; task_id: string; author_id: string; version: number };

export async function processContentArticle() {
  const job = await transaction(async (db) => {
    await db.execute("UPDATE content_articles SET status = 'Failed', lease_until = NULL, error = 'The worker stopped before saving the draft. Try again.' WHERE status = 'Generating' AND lease_until <= UTC_TIMESTAMP(3)");
    const [[queued]] = await db.execute<ArticleJob[]>(
      "SELECT workspace_id, task_id, author_id, version FROM content_articles WHERE status = 'Queued' ORDER BY created_at, task_id LIMIT 1 FOR UPDATE SKIP LOCKED");
    if (!queued) return null;
    await db.execute("UPDATE content_articles SET status = 'Generating', lease_until = UTC_TIMESTAMP(3) + INTERVAL 3 MINUTE WHERE workspace_id = ? AND task_id = ?",
      [queued.workspace_id, queued.task_id]);
    return queued;
  });
  if (!job) return false;
  const { workspace_id: workspace, task_id: task, author_id: author, version } = job;
  try {
    const brief = await transaction(async (db) => {
      await resolveOrganization(db, author, workspace, "write");
      const [[source]] = await db.execute<(RowDataPacket & { title: string; description: string; project_id: string })[]>(
        "SELECT title, description, project_id FROM tasks WHERE workspace_id = ? AND id = ? AND category = 'Content'", [workspace, task]);
      if (!source) throw new InputError("The brief is unavailable.");
      await requireProjectModule(db, workspace, source.project_id, "content");
      if (!(await lockPolicy(db, workspace)).aiEnabled) throw new InputError("AI is disabled in Organization settings.");
      return source;
    });
    const outcome = await generateArticleDraft({ title: brief.title.replace(/^SEO brief: /, ""), brief: brief.description });
    if (!outcome.ok) throw new InputError(outcome.error.code === "provider_error"
      ? "Claude CLI could not generate the article. Check the worker’s Claude sign-in and usage limits."
      : outcome.error.message);
    await transaction(async (db) => {
      await resolveOrganization(db, author, workspace, "write");
      await requireProjectModule(db, workspace, brief.project_id, "content");
      await db.execute("UPDATE content_articles SET body = ?, status = 'Draft', lease_until = NULL, version = version + 1 WHERE workspace_id = ? AND task_id = ? AND version = ? AND status = 'Generating' AND lease_until > UTC_TIMESTAMP(3)",
        [outcome.result, workspace, task, version]);
    });
  } catch (error) {
    if (!(error instanceof InputError)) console.error("Article job failed:", error instanceof Error ? error.name : "UnknownError");
    await database().execute("UPDATE content_articles SET status = 'Failed', lease_until = NULL, error = ? WHERE workspace_id = ? AND task_id = ? AND version = ? AND status = 'Generating'",
      [error instanceof InputError ? error.message.slice(0, 300) : "Unable to save the article. Try again.", workspace, task, version]);
  }
  return true;
}
