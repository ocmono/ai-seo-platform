"use server";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { requireUser } from "@api/identity/authentication/session";
import type { ArticleReviewEvent } from "@api/modules/article-review-notifications";
import { resolveOrganization } from "@api/tenancy/permissions";
import { requireProjectModule, resolveWorkspaceScope, workspacePreference } from "@api/tenancy/workspace-scope";
import { actionError, InputError } from "@api/shared/validators/input";

type NotificationRow = RowDataPacket & {
  id: string; task: string; project: string; title: string; event: ArticleReviewEvent; createdAt: string; unread: number;
};

const notificationSource = `FROM article_review_notifications n
  JOIN tasks t ON t.workspace_id = n.workspace_id AND t.id = n.task_id
  JOIN projects p ON p.workspace_id = t.workspace_id AND p.id = t.project_id
  JOIN clients c ON c.workspace_id = p.workspace_id AND c.id = p.client_id
  WHERE n.workspace_id = ? AND n.recipient_id = ? AND c.status <> 'Archived'`;

async function inboxScope(db: PoolConnection, workspace: string, user: string) {
  await resolveOrganization(db, user, workspace, "read");
  const saved = await workspacePreference(db, user);
  const selection = saved?.workspace_id === workspace ? saved : undefined;
  return resolveWorkspaceScope(db, workspace, selection?.client_id ?? null, selection?.project_id ?? null);
}

export async function listReviewNotifications(workspace: string) {
  try {
    const user = await requireUser();
    return await transaction(async (db) => {
      const scope = await inboxScope(db, workspace, user.id);
      if (!scope.modules.includes("content")) return { items: [] };
      const [rows] = await db.execute<NotificationRow[]>(
        `SELECT n.id, n.task_id AS task, p.id AS project, t.title, n.event,
          DATE_FORMAT(n.created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt, n.read_at IS NULL AS unread
         ${notificationSource} AND (? IS NULL OR p.client_id = ?) AND (? IS NULL OR p.id = ?)
         ORDER BY unread DESC, n.created_at DESC, n.id DESC LIMIT 30`,
        [workspace, user.id, scope.clientId, scope.clientId, scope.projectId, scope.projectId],
      );
      const allowed = new Map<string, boolean>();
      const items = [];
      for (const row of rows) {
        if (!allowed.has(row.project)) {
          try {
            await requireProjectModule(db, workspace, row.project, "content");
            allowed.set(row.project, true);
          } catch (error) {
            if (!(error instanceof InputError)) throw error;
            allowed.set(row.project, false);
          }
        }
        if (allowed.get(row.project)) {
          const { id, title, event, createdAt, unread } = row;
          items.push({ id, title, event, createdAt, unread: Boolean(unread) });
        }
      }
      return { items };
    });
  } catch (error) {
    return actionError(error);
  }
}

export async function openReviewNotification(workspace: string, id: string) {
  try {
    const user = await requireUser();
    return await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "read");
      const [[row]] = await db.execute<NotificationRow[]>(
        `SELECT n.task_id AS task, p.id AS project ${notificationSource} AND n.id = ?`, [workspace, user.id, id],
      );
      if (!row) throw new InputError("Notification unavailable.");
      await requireProjectModule(db, workspace, row.project, "content", user.id);
      await db.execute(
        "UPDATE article_review_notifications SET read_at = UTC_TIMESTAMP(3) WHERE workspace_id = ? AND recipient_id = ? AND id = ? AND read_at IS NULL",
        [workspace, user.id, id],
      );
      return { task: row.task };
    });
  } catch (error) {
    return actionError(error);
  }
}
