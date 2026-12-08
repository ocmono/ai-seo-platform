import { randomUUID } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";

export type ArticleReviewEvent = "review_requested" | "review_resubmitted" | "changes_requested" | "approved";

export async function notifyArticleReview(
  db: PoolConnection, workspace: string, task: string, recipient: string, event: ArticleReviewEvent,
) {
  await db.execute(
    `INSERT INTO article_review_notifications (id, workspace_id, task_id, recipient_id, event, created_at)
     SELECT ?, workspace_id, ?, user_id, ?, UTC_TIMESTAMP(3)
     FROM members WHERE workspace_id = ? AND user_id = ?`,
    [randomUUID(), task, event, workspace, recipient],
  );
}
