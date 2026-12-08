"use server";

import { refresh } from "next/cache";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { sendWordpressDraft, wordpressEditorUrl, wordpressTarget } from "@api/gateways/wordpress";
import { requireUser } from "@api/identity/authentication/session";
import { notifyArticleReview } from "@api/modules/article-review-notifications";
import { wakeAuditWorker } from "@api/modules/integrations/audit-queue";
import { actionError, choice, dueDate, InputError, recordId, text } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy, reserveEngineRequest } from "@api/tenancy/policies";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import { optimizeArticleKeywords, researchArticleKeywords } from "@engines/claude-seo";

type Article = {
  author_id: string; reviewer_id: string | null;
  status: "Queued" | "Generating" | "Failed" | "Draft" | "In review" | "Changes requested" | "Approved";
  body: string; review_note: string; error: string; version: number;
  wordpress_post_id: number | null; wordpress_site: string | null;
  meta_title: string; meta_description: string; url_slug: string;
  plannedPublishDate: string | null;
};

async function sourceBrief(db: PoolConnection, workspace: string, task: string, user: string, lock = false) {
  const [[brief]] = await db.execute<(RowDataPacket & { title: string; description: string; project_id: string; project: string; topic: string; assignee: string | null; due: string | null })[]>(
    "SELECT t.title, t.description, t.project_id, p.name AS project, j.topic, u.name AS assignee, DATE_FORMAT(t.due, '%Y-%m-%d') AS due FROM tasks t JOIN projects p ON p.workspace_id=t.workspace_id AND p.id=t.project_id JOIN content_brief_jobs j ON j.id = t.id AND j.workspace_id = t.workspace_id LEFT JOIN users u ON u.id=t.assignee_id WHERE t.workspace_id = ? AND t.id = ? AND t.category = 'Content' AND j.status = 'Completed'" + (lock ? " FOR UPDATE" : ""),
    [workspace, task]);
  if (!brief) throw new InputError("SEO brief unavailable.");
  await requireProjectModule(db, workspace, brief.project_id, "content", user);
  return brief;
}

async function readArticle(db: PoolConnection, workspace: string, task: string, lock = false) {
  const [[article]] = await db.execute<(RowDataPacket & Article)[]>(
    "SELECT author_id, reviewer_id, status, body, review_note, error, version, wordpress_post_id, wordpress_site, meta_title, meta_description, url_slug, DATE_FORMAT(planned_publish_date, '%Y-%m-%d') AS plannedPublishDate FROM content_articles WHERE workspace_id = ? AND task_id = ?" + (lock ? " FOR UPDATE" : ""), [workspace, task]);
  return article;
}

export async function getArticle(workspace: string, task: string) {
  const user = await requireUser();
  try {
    return await transaction(async (db) => {
      const context = await resolveOrganization(db, user.id, workspace, "read");
      const brief = await sourceBrief(db, workspace, task, user.id);
      const article = await readArticle(db, workspace, task);
      const canEdit = context.role === "Admin" || (context.role === "Editor" && (!article || article.author_id === user.id));
      const canReview = context.role !== "Viewer" && article?.reviewer_id === user.id && article.author_id !== user.id;
      const [reviewers] = canEdit ? await db.execute<(RowDataPacket & { id: string; name: string })[]>(
        "SELECT u.id, u.name FROM members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? AND m.role IN ('Admin','Editor') AND u.id NOT IN (?, ?) ORDER BY u.name",
        [workspace, article?.author_id ?? user.id, user.id]) : [[]];
      const target = article?.status === "Approved" && context.role === "Admin" ? wordpressTarget(workspace, brief.project_id) : null;
      const wordpress = {
        site: target?.site ?? null,
        editorUrl: article?.wordpress_site && article.wordpress_post_id
          ? wordpressEditorUrl(article.wordpress_site, article.wordpress_post_id) : null,
        canSend: context.role === "Admin" && article?.status === "Approved",
      };
      return { brief, article, canEdit, canReview, reviewers, wordpress };
    });
  } catch (error) {
    return actionError(error);
  }
}

async function prepareArticleKeywordRequest(form: FormData) {
  const user = await requireUser();
  const workspace = recordId(form, "workspace");
  const task = recordId(form, "task");
  const body = text(form, "body", "Article draft", 20000);
  const topic = await transaction(async (db) => {
    const context = await resolveOrganization(db, user.id, workspace, "write");
    const brief = await sourceBrief(db, workspace, task, user.id);
    const article = await readArticle(db, workspace, task, true);
    if (!article || !["Draft", "Changes requested"].includes(article.status) ||
      (context.role !== "Admin" && article.author_id !== user.id)) throw new InputError("This article is unavailable for editing.");
    if (String(article.version) !== form.get("version")) throw new InputError("The article changed. Refresh before trying again.");
    const policy = await lockPolicy(db, workspace);
    if (!policy.aiEnabled) throw new InputError("Enable AI in Organization settings before optimizing an article.");
    await reserveEngineRequest(db, context, policy);
    return brief.topic;
  });
  return { body, topic };
}

export async function findArticleKeywords(form: FormData): Promise<{ error: string; keywords?: string[] }> {
  try {
    const result = await researchArticleKeywords(await prepareArticleKeywordRequest(form));
    if (!result.ok) throw new InputError(result.error.code === "provider_error"
      ? "Claude couldn't suggest keywords. Check the Claude CLI connection and try again." : result.error.message);
    return { error: "", keywords: result.result };
  } catch (error) {
    return actionError(error);
  }
}

export async function suggestArticleKeywords(form: FormData): Promise<{ error: string; body?: string }> {
  try {
    const keywords = [...new Set(text(form, "keywords", "Keywords", 500).split(",").map((word) => word.trim()).filter(Boolean))];
    if (!keywords.length || keywords.length > 10) throw new InputError("Enter 1 to 10 comma-separated keywords.");
    const { body } = await prepareArticleKeywordRequest(form);
    const result = await optimizeArticleKeywords({ body, keywords });
    if (!result.ok) throw new InputError(result.error.code === "provider_error"
      ? "Claude couldn't optimize the draft. Check the Claude CLI connection and try again." : result.error.message);
    return { error: "", body: result.result };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateArticle(_: { error: string; message?: string }, form: FormData): Promise<{ error: string; message?: string }> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const task = recordId(form, "task");
    const action = choice(form, "action", ["generate", "save", "submit", "approve", "request-changes", "wordpress", "plan-publish", "set-due-date"] as const);
    await transaction(async (db) => {
      const context = await resolveOrganization(db, user.id, workspace, "write");
      const brief = await sourceBrief(db, workspace, task, user.id, true);
      const article = await readArticle(db, workspace, task, true);
      const canEdit = !article || context.role === "Admin" || article.author_id === user.id;
      if (action === "set-due-date") {
        if (!canEdit) throw new InputError("Only the article author or an agency admin can change the due date.");
        if ((brief.due ?? "") !== form.get("originalDue")) throw new InputError("The due date changed. Refresh before trying again.");
        await db.execute("UPDATE tasks SET due = ? WHERE workspace_id = ? AND id = ?", [dueDate(form, "taskDue"), workspace, task]);
        return;
      }
      if (action === "generate") {
        if (!canEdit || (article && article.status !== "Failed")) throw new InputError("This article cannot be generated again.");
        const policy = await lockPolicy(db, workspace);
        if (!policy.aiEnabled) throw new InputError("Enable AI in Organization settings before generating an article.");
        await reserveEngineRequest(db, context, policy);
        if (article) await db.execute("UPDATE content_articles SET status = 'Queued', author_id = ?, error = '', version = version + 1, created_at = UTC_TIMESTAMP(3) WHERE workspace_id = ? AND task_id = ?", [user.id, workspace, task]);
        else await db.execute("INSERT INTO content_articles (workspace_id, task_id, author_id, status, body) VALUES (?, ?, ?, 'Queued', '')", [workspace, task, user.id]);
        return;
      }
      if (!article || String(article.version) !== form.get("version")) throw new InputError("The article changed. Refresh before trying again.");
      if (action === "plan-publish") {
        if (!canEdit || article.status !== "Approved") throw new InputError("Only the author or an agency admin can plan publication for an approved article.");
        await db.execute("UPDATE content_articles SET planned_publish_date = ?, version = version + 1 WHERE workspace_id = ? AND task_id = ?",
          [dueDate(form), workspace, task]);
        return;
      }
      if (action === "wordpress") {
        if (context.role !== "Admin" || article.status !== "Approved") throw new InputError("An agency admin can send an approved article to WordPress.");
        const target = wordpressTarget(workspace, brief.project_id);
        if (!target || (article.wordpress_site && article.wordpress_site !== target.site)) {
          throw new InputError("The WordPress connection for this article is unavailable.");
        }
        const postId = await sendWordpressDraft(target, { task, title: brief.title, body: article.body, postId: article.wordpress_post_id });
        await db.execute("UPDATE content_articles SET wordpress_post_id = ?, wordpress_site = ? WHERE workspace_id = ? AND task_id = ?",
          [postId, target.site, workspace, task]);
        return;
      }
      if (action === "approve" || action === "request-changes") {
        if (article.status !== "In review" || article.reviewer_id !== user.id || article.author_id === user.id) throw new InputError("Only the assigned reviewer can make this decision.");
        const note = text(form, "note", "Review note", 2000, action === "request-changes");
        await db.execute("UPDATE content_articles SET status = ?, review_note = ?, version = version + 1 WHERE workspace_id = ? AND task_id = ?",
          [action === "approve" ? "Approved" : "Changes requested", note, workspace, task]);
        await notifyArticleReview(db, workspace, task, article.author_id, action === "approve" ? "approved" : "changes_requested");
        return;
      }
      if (!canEdit || !["Draft", "Changes requested"].includes(article.status)) throw new InputError("This article is unavailable for editing.");
      const body = text(form, "body", "Article draft", 20000);
      const metaTitle = text(form, "metaTitle", "Meta title", 60, false);
      const metaDescription = text(form, "metaDescription", "Meta description", 160, false);
      const slug = text(form, "slug", "URL slug", 120, false);
      if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new InputError("Use lowercase letters, numbers, and single hyphens in the URL slug.");
      if (action === "save") {
        await db.execute("UPDATE content_articles SET body = ?, meta_title = ?, meta_description = ?, url_slug = ?, version = version + 1 WHERE workspace_id = ? AND task_id = ?", [body, metaTitle, metaDescription, slug, workspace, task]);
        return;
      }
      const reviewer = recordId(form, "reviewer");
      if (reviewer === article.author_id || reviewer === user.id) throw new InputError("Choose another workspace member to review the article.");
      const [[member]] = await db.execute<RowDataPacket[]>("SELECT user_id FROM members WHERE workspace_id = ? AND user_id = ? AND role IN ('Admin','Editor')", [workspace, reviewer]);
      if (!member) throw new InputError("Choose an active admin or editor to review the article.");
      await db.execute("UPDATE content_articles SET body = ?, meta_title = ?, meta_description = ?, url_slug = ?, reviewer_id = ?, status = 'In review', review_note = '', submitted_at = UTC_TIMESTAMP(3), version = version + 1 WHERE workspace_id = ? AND task_id = ?",
        [body, metaTitle, metaDescription, slug, reviewer, workspace, task]);
      await notifyArticleReview(db, workspace, task, reviewer, article.status === "Changes requested" ? "review_resubmitted" : "review_requested");
    });
    if (action === "generate") await wakeAuditWorker();
    refresh();
    return { error: "", message: action === "wordpress" ? "Draft saved in WordPress." : action === "save" ? "Draft saved."
      : action === "set-due-date" ? "Due date saved." : undefined };
  } catch (error) {
    return actionError(error);
  }
}
