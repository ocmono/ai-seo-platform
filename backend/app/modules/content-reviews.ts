import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { InputError } from "@api/shared/validators/input";
import { servicePackagesEnabled } from "@contracts/workspace-scope";

type AssignedReview = RowDataPacket & {
  taskId: string; projectId: string; title: string; project: string; submittedDate: string | null;
};

export async function loadAssignedReviews(workspace: string, user: string, projectIds: string[]) {
  if (!projectIds.length) return [];
  return transaction(async (db) => {
    const context = await resolveOrganization(db, user, workspace, "read");
    if (context.role === "Viewer") return [];
    const [rows] = await db.execute<AssignedReview[]>(
      `SELECT a.task_id AS taskId, p.id AS projectId, t.title, p.name AS project,
         DATE_FORMAT(a.submitted_at, '%Y-%m-%d') AS submittedDate
       FROM content_articles a
       JOIN tasks t ON t.workspace_id = a.workspace_id AND t.id = a.task_id
       JOIN content_brief_jobs j ON j.workspace_id = t.workspace_id AND j.id = t.id AND j.status = 'Completed'
       JOIN projects p ON p.workspace_id = t.workspace_id AND p.id = t.project_id
       JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
       WHERE a.workspace_id = ? AND a.reviewer_id = ? AND a.author_id <> a.reviewer_id AND a.status = 'In review'
         AND t.category = 'Content' AND c.status <> 'Archived' AND p.id IN (${projectIds.map(() => "?").join(", ")})
       ORDER BY a.submitted_at DESC, a.task_id`,
      [workspace, user, ...projectIds],
    );
    if (!servicePackagesEnabled) return rows;
    const allowed = new Set<string>();
    for (const project of new Set(rows.map(({ projectId }) => projectId))) {
      try {
        await requireProjectModule(db, workspace, project, "content", user);
        allowed.add(project);
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
      }
    }
    return rows.filter(({ projectId }) => allowed.has(projectId));
  });
}
