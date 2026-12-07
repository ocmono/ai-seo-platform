"use client";

import Link from "next/link";
import Markdown from "react-markdown";
import { ArrowLeft, ArrowRight, Check, Eye, Link2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { updateArticle, type getArticle } from "@/app/(workspace)/content/article-actions";
import { displayDate } from "@contracts/workspace";
import "./article-editor.css";

type ArticleView = Extract<Awaited<ReturnType<typeof getArticle>>, { brief: object }>;

export function ArticleEditor({ workspace, task, result }: { workspace: string; task: string; result: ArticleView }) {
  const router = useRouter();
  const processing = result.article?.status === "Queued" || result.article?.status === "Generating";
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [processing, router]);

  return <ArticleForm key={result.article?.version ?? "new"} workspace={workspace} task={task} result={result} />;
}

function ArticleForm({ workspace, task, result }: { workspace: string; task: string; result: ArticleView }) {
  const { article, brief, canEdit, canReview, reviewers, wordpress } = result;
  const [notice, submit, pending] = useActionState(updateArticle, { error: "" });
  const [body, setBody] = useState(article?.body ?? "");
  const [reviewer, setReviewer] = useState(article?.reviewer_id ?? "");
  const [note, setNote] = useState("");
  const [metaTitle, setMetaTitle] = useState(article?.meta_title ?? "");
  const [metaDescription, setMetaDescription] = useState(article?.meta_description ?? "");
  const [slug, setSlug] = useState(article?.url_slug ?? "");
  const [publishDate, setPublishDate] = useState(article?.plannedPublishDate ?? "");
  const [taskDue, setTaskDue] = useState<string | null>(null);
  const currentDue = brief.due ?? "";
  const [mode, setMode] = useState<"write" | "markdown" | "preview">("write");
  const [openBrief, setOpenBrief] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const title = /^#\s+(.+)$/m.exec(body)?.[1] ?? brief.topic;
  const editable = canEdit && (article?.status === "Draft" || article?.status === "Changes requested");
  const reviewing = canReview && article?.status === "In review";
  const stage = article?.status === "Approved" ? 4 : article?.status === "In review" ? 3 : article?.body ? 2 : 1;
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const sections = body.split(/<!--([\s\S]*?)-->/g);
  const notes = sections.filter((part, index) => index % 2 === 1 && part.trim()).length;
  const checks = [
    { label: "Target topic in title", passed: title.toLowerCase().includes(brief.topic.toLowerCase()) },
    { label: "Article has section headings", passed: /^#{2,3}\s+\S/m.test(body) },
    { label: "Meta description added", passed: Boolean(metaDescription.trim()) },
    { label: "URL slug added", passed: /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) },
  ];
  const passed = checks.filter((check) => check.passed).length;
  const score = Math.round(100 * passed / checks.length);

  function format(before: string, after = "") {
    const start = editor.current?.selectionStart ?? body.length;
    const end = editor.current?.selectionEnd ?? body.length;
    const prefix = before.startsWith("#") && start && body[start - 1] !== "\n" ? "\n" + before : before;
    setBody(body.slice(0, start) + prefix + body.slice(start, end) + after + body.slice(end));
    setMode("markdown");
    requestAnimationFrame(() => {
      editor.current?.focus();
      editor.current?.setSelectionRange(start + prefix.length, end + prefix.length);
    });
  }

  return <form action={submit} className="article-workspace">
    <input type="hidden" name="workspace" value={workspace} />
    <input type="hidden" name="task" value={task} />
    <input type="hidden" name="version" value={article?.version ?? ""} />
    <Link className="article-back" href="/content"><ArrowLeft size={15} />Marketing content</Link>
    <header className="article-top">
      <div>
        <h1>{title}</h1>
        <div className="article-meta"><span className="article-type">Blog article</span><span className="article-status">{article?.status ?? "SEO brief ready"}</span><span>{brief.project}</span>{article?.body && <span>Drafted by Claude from SEO brief</span>}</div>
      </div>
      <div className="article-buttons">
        {article?.body && <button type="button" className="button secondary" aria-pressed={mode === "preview"} onClick={() => setMode(mode === "preview" ? "write" : "preview")}><Eye size={16} /> Preview</button>}
        {canEdit && (!article || article.status === "Failed") && <button className="button" name="action" value="generate" disabled={pending}>{pending ? "Queuing…" : "Generate article draft"}</button>}
        {editable && <>
          <button className="button secondary" name="action" value="save" disabled={pending}>Save draft</button>
          <button className="button" name="action" value="submit" disabled={pending || !reviewer}>Submit for review <ArrowRight size={15} /></button>
        </>}
      </div>
    </header>
    <ol className="article-steps" aria-label="Article workflow">
      {["SEO brief", "Draft", "Review", "Approved", "Published"].map((label, index) => {
        const step = index + 1;
        return <li key={label} data-state={step < stage ? "complete" : step === stage ? "active" : "upcoming"} aria-current={step === stage ? "step" : undefined}>
          <span>{step < stage ? <Check size={13} /> : step}</span>{label}
        </li>;
      })}
    </ol>
    {article?.error && <p className="error" role="alert">{article.error}</p>}
    {notice.error && <p className="error" role="alert">{notice.error}</p>}
    {notice.message && <p role="status">{notice.message}</p>}
    <div className="article-layout">
      <section className="article-card article-document" aria-label="Article document">
        {article?.body ? <>
          <div className="article-toolbar">
            <div className="article-mode">
              <button type="button" aria-pressed={mode === "write"} onClick={() => setMode("write")}>Write</button>
              {editable && <button type="button" aria-pressed={mode === "markdown"} onClick={() => setMode("markdown")}>Markdown</button>}
            </div>
            {editable && <div className="article-format" aria-label="Markdown formatting">
              {[1, 2, 3].map((level) => <button type="button" key={level} onClick={() => format("#".repeat(level) + " ")} aria-label={"Heading " + level}>H{level}</button>)}
              <button type="button" aria-label="Bold" onClick={() => format("**", "**")}><strong>B</strong></button>
              <button type="button" aria-label="Italic" onClick={() => format("*", "*")}><em>I</em></button>
              <button type="button" aria-label="Link" onClick={() => format("[", "](https://)")}><Link2 size={16} /></button>
              <button type="button" aria-label="Bullet list" onClick={() => format("\n- ")}>≡</button>
            </div>}
          </div>
          <div className="article-paper">
            {article.review_note && <aside className="article-note"><strong>Reviewer note</strong><p>{article.review_note}</p></aside>}
            {editable && mode === "markdown"
              ? <textarea ref={editor} aria-label="Article text" name="body" rows={24} maxLength={20000} value={body} onChange={(event) => setBody(event.target.value)} required />
              : <><input type="hidden" name="body" value={body} />{editable && mode === "write" && <button type="button" className="article-edit-link" onClick={() => setMode("markdown")}>Edit article text</button>}
                {mode === "preview" ? <Markdown skipHtml>{body}</Markdown> : sections.map((part, index) => index % 2 === 0
                  ? <Markdown key={index} skipHtml>{part}</Markdown>
                  : part.trim() && <aside className="article-note" key={index}><strong>Editorial note</strong><p>{part.trim()}</p></aside>)}
              </>}
          </div>
          <footer className="article-footer"><span>{words.toLocaleString()} words</span><span>{Math.max(1, Math.ceil(words / 225))} min read</span>{notes > 0 && <span>{notes} editorial {notes === 1 ? "note" : "notes"}</span>}</footer>
        </> : <div className="article-paper"><h2>Article draft</h2><p>{article?.status === "Queued" || article?.status === "Generating" ? "Claude is preparing the article draft." : "Generate an article from the saved SEO brief."}</p></div>}
      </section>
      <aside className="article-sidebar">
        <section className="article-card">
          <header><h2>Workflow</h2></header>
          <div className="article-card-body">
            {editable && <label>Reviewer<select name="reviewer" value={reviewer} onChange={(event) => setReviewer(event.target.value)}>
              <option value="">Choose a reviewer</option>{reviewers.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select></label>}
            {editable && !reviewers.length && <p className="article-hint">No other admins or editors are available. <Link href="/settings/team">Invite a reviewer</Link></p>}
            <div className="article-task-info">
              <dl><dt>Assignee</dt><dd>{brief.assignee ?? "Unassigned"}</dd></dl>
              {canEdit ? <label>Due date<input name="taskDue" type="date" value={taskDue ?? currentDue}
                onChange={(event) => setTaskDue(event.target.value)} /></label>
                : <dl><dt>Due date</dt><dd>{currentDue ? displayDate(currentDue) : "No due date"}</dd></dl>}
            </div>
            {canEdit && taskDue !== null && taskDue !== currentDue && <div>
              <input type="hidden" name="originalDue" value={currentDue} />
              <button className="button secondary" name="action" value="set-due-date" formNoValidate disabled={pending}>
                {taskDue ? "Save due date" : "Clear due date"}
              </button>
            </div>}
            {article?.status === "Approved" && (canEdit ? <>
              <label>Planned publish date<input name="due" type="date" value={publishDate} onChange={(event) => setPublishDate(event.target.value)} /></label>
              <div><button className="button secondary" name="action" value="plan-publish"
                disabled={pending || publishDate === (article.plannedPublishDate ?? "")}>Save publish date</button></div>
            </> : <p>Planned publish date · {displayDate(article.plannedPublishDate ?? "")}</p>)}
            {reviewing && <><label>Review note<textarea name="note" rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /></label><div className="article-buttons">
              <button className="button secondary" name="action" value="request-changes" disabled={pending || !note.trim()}>Request changes</button>
              <button className="button" name="action" value="approve" disabled={pending}>Approve</button>
            </div></>}
            {article?.status === "Approved" && (wordpress.canSend || wordpress.editorUrl) && <>
              {wordpress.editorUrl && <a href={wordpress.editorUrl} target="_blank" rel="noreferrer">Open WordPress post</a>}
              {wordpress.canSend && (wordpress.site ? <><p className="article-hint">WordPress draft on {wordpress.site}</p><button className="button" name="action" value="wordpress" disabled={pending}>{wordpress.editorUrl ? "Update WordPress draft" : "Send to WordPress"}</button></> : <p className="article-hint">WordPress is unconfigured for this project.</p>)}
            </>}
          </div>
        </section>
        {article?.body && <>
          <section className="article-card">
            <header><h2>SEO check</h2><p>Target <strong>{brief.topic}</strong></p></header>
            <div className="article-card-body">
              <div className="article-score"><span className="article-ring" style={{ background: "conic-gradient(" + (score === 100 ? "#16a34a " : "#dc790c ") + score + "%, #e9edf2 0)" }}><strong>{score}</strong></span><div><strong>{score === 100 ? "All checks passed" : "Needs work"}</strong><p>{passed} passed · {checks.length - passed} to fix</p></div></div>
              <ul className="article-checks">{checks.map(({ label, passed }) => <li key={label}><span data-passed={passed} aria-label={passed ? "Passed" : "Needs work"}>{passed ? "✓" : "!"}</span>{label}</li>)}</ul>
            </div>
          </section>
          <section className="article-card">
            <header><h2>Search appearance</h2></header>
            <div className="article-card-body">
              <label><span>Meta title <small>{metaTitle.length} / 60</small></span><input name="metaTitle" maxLength={60} value={metaTitle} placeholder={title} readOnly={!editable} onChange={(event) => setMetaTitle(event.target.value)} /></label>
              <label><span>Meta description <small>{metaDescription.length} / 160</small></span><textarea name="metaDescription" rows={3} maxLength={160} value={metaDescription} placeholder="Summarize the article for search results…" readOnly={!editable} onChange={(event) => setMetaDescription(event.target.value)} /></label>
              <label>URL slug<input name="slug" maxLength={120} value={slug} placeholder="appointment-reminders-clinics" readOnly={!editable} onChange={(event) => setSlug(event.target.value)} /></label>
            </div>
          </section>
        </>}
        <section className="article-card">
          <header className="article-brief-head"><h2>SEO brief</h2><button type="button" aria-expanded={openBrief} onClick={() => setOpenBrief(!openBrief)}>{openBrief ? "Close full brief" : "Open full brief"}</button></header>
          {openBrief && <div className="article-card-body article-brief"><Markdown skipHtml>{brief.description}</Markdown></div>}
        </section>
      </aside>
    </div>
  </form>;
}
