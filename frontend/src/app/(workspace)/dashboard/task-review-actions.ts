"use server";

import { requireUser } from "@api/identity/authentication/session";
import { loadWorkspace } from "@api/tenancy/repository";
import { actionError, InputError } from "@api/shared/validators/input";
import { transaction } from "@api/core/database/pool";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import type { RowDataPacket } from "mysql2/promise";

export async function loadProjectReviewTasks(workspaceId: string, projectId: string) {
  try {
    const user = await requireUser();
    const workspace = await loadWorkspace(user.id);
    if (workspace?.active.id !== workspaceId || !workspace?.data.projects.some(({ id }) => id === projectId)) {
      throw new InputError("Project unavailable in the current workspace.");
    }
    const tasks = workspace.data.tasks.filter(({ projectId: id }) => id === projectId)
      .map(({ id, title, due, status, priority, assigneeId }) => ({ id, title, due, status, priority, assigneeId }));
    const { articles, failure } = await transaction(async (db) => {
      const articles = workspace.scope.modules.includes("content")
        ? await (async () => {
          await requireProjectModule(db, workspaceId, projectId, "content", user.id);
          const [rows] = await db.execute<(RowDataPacket & { id: string; title: string; status: string; date: string | null })[]>(
            `SELECT t.id, t.title, a.status, DATE_FORMAT(a.planned_publish_date, '%Y-%m-%d') AS date
             FROM content_articles a JOIN tasks t ON t.workspace_id=a.workspace_id AND t.id=a.task_id
             JOIN content_brief_jobs j ON j.workspace_id=t.workspace_id AND j.id=t.id AND j.status='Completed'
             WHERE t.workspace_id=? AND t.project_id=? AND t.category='Content'
             AND (a.status='In review' OR (a.status='Approved' AND a.planned_publish_date IS NOT NULL))
             ORDER BY date, t.title, t.id`, [workspaceId, projectId]);
          return rows.map(({ id, title, status, date }) => ({ id, title: title.replace(/^SEO brief: /, ""), status, date }));
        })() : [];
      let failure = null;
      if (workspace.scope.modules.includes("seo")) {
        await requireProjectModule(db, workspaceId, projectId, "seo", user.id);
        const [[row]] = await db.execute<(RowDataPacket & { id: string; strategy: string; error: string | null; date: string | null })[]>(
          `SELECT id, strategy, error, DATE_FORMAT(finished_at, '%Y-%m-%d') AS date
           FROM seo_audit_runs WHERE workspace_id=? AND project_id=? AND scheduled_for IS NOT NULL AND status='Failed'
           ORDER BY finished_at DESC, id DESC LIMIT 1`, [workspaceId, projectId]);
        if (row) failure = { id: row.id, strategy: row.strategy, error: row.error, date: row.date };
      }
      return { articles, failure };
    });
    return { tasks, articles, failure, checkedAt: new Date().toISOString(), error: "" };
  } catch (error) {
    return actionError(error);
  }
}
