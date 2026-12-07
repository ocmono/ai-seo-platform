import Link from "next/link";
import { Suspense } from "react";
import { ContentBoard } from "@/marketing/content";
import { ModuleUnavailable } from "@/marketing/module-access";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { loadAssignedReviews } from "@api/modules/content-reviews";
import { loadWorkspace } from "@api/tenancy/repository";
import { transaction } from "@api/core/database/pool";
import { resolveOrganization } from "@api/tenancy/permissions";
import type { RowDataPacket } from "mysql2/promise";
import type { ContentArticleSummary } from "@/marketing/content";

export const metadata = { title: "Marketing Content" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

const submittedDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

async function WorkspaceContent() {
  const user = await currentUser();
  if (!user || (!user.emailVerified && !skipLocalEmailVerification())) return null;
  const workspace = await loadWorkspace(user.id);
  if (!workspace?.scope.modules.includes("content")) return <ModuleUnavailable />;
  const taskIds = workspace.data.tasks.filter(({ category }) => category === "Content").map(({ id }) => id);
  const [reviews, articles] = await Promise.all([
    loadAssignedReviews(workspace.active.id, user.id, workspace.data.projects.map(({ id }) => id)),
    taskIds.length ? transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace.active.id, "read");
      const [rows] = await db.execute<(RowDataPacket & { id: string; topic: string; status: string | null; sent: number; body: string | null })[]>(
        `SELECT j.id, j.topic, a.status, a.body, a.wordpress_post_id IS NOT NULL AS sent
         FROM content_brief_jobs j LEFT JOIN content_articles a ON a.workspace_id = j.workspace_id AND a.task_id = j.id
         WHERE j.workspace_id = ? AND j.status = 'Completed' AND j.id IN (${taskIds.map(() => "?").join(", ")})`, [workspace.active.id, ...taskIds]);
      return Object.fromEntries(rows.map(({ id, topic, status, sent, body }): [string, ContentArticleSummary] => {
        const text = body?.replace(/<!--[\s\S]*?-->/g, "").trim();
        return [id, { topic, status, sent: Boolean(sent), title: /^#\s+(.+)$/m.exec(text ?? "")?.[1],
          words: text ? text.split(/\s+/).length : null }];
      }));
    }) : {},
  ]);
  const myReviews = workspace.active.role !== "Viewer" && <section className="mkt-panel" aria-labelledby="my-reviews">
    <h2 id="my-reviews">Needs attention</h2>
    {reviews.length > 0 && <p>{reviews.length} assigned for your review</p>}
    {reviews.length ? <ul className="deadline-list">
      {reviews.map((review) => <li key={review.taskId}>
        <div>
          <strong>{review.title.replace(/^SEO brief: /, "")}</strong>
          <small>{review.project}{review.submittedDate && <> · Submitted <time dateTime={review.submittedDate}>{submittedDate.format(new Date(review.submittedDate))}</time></>}</small>
        </div>
        <Link href={`/content/article?workspace=${workspace.active.id}&task=${review.taskId}`}>Open draft</Link>
      </li>)}
    </ul> : <p>No articles are waiting for your review in this workspace selection.</p>}
  </section>;
  return <ContentBoard myReviews={myReviews} articles={articles} />;
}

export default function Page() {
  return <Suspense fallback={<p role="status">Loading workspace access…</p>}><WorkspaceContent /></Suspense>;
}
