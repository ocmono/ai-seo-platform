import Link from "next/link";
import { getArticle } from "../article-actions";
import { ArticleEditor } from "@/marketing/article-editor";
import "@/marketing/marketing.css";

export const metadata = { title: "SEO Article Draft" };
export const instant = false;

export default async function Page({ searchParams }: { searchParams: Promise<{ workspace?: string; task?: string }> }) {
  const { workspace, task } = await searchParams;
  const ids = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  const result = typeof workspace === "string" && typeof task === "string" && ids.test(workspace) && ids.test(task)
    ? await getArticle(workspace, task) : { error: "SEO brief unavailable." };
  if ("brief" in result && workspace && task) return <ArticleEditor workspace={workspace} task={task} result={result} />;
  return <div className="mkt"><Link href="/content">← Marketing Content</Link>
    <p role="alert">{"error" in result ? result.error : "SEO brief unavailable."}</p>
  </div>;
}
