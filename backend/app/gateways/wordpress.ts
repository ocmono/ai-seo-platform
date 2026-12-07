import { InputError } from "@api/shared/validators/input";

export function wordpressTarget(workspace: string, project: string) {
  if (workspace !== process.env.WORDPRESS_WORKSPACE_ID || project !== process.env.WORDPRESS_PROJECT_ID) return null;
  const { WORDPRESS_SITE_URL: url, WORDPRESS_USERNAME: username, WORDPRESS_APPLICATION_PASSWORD: password } = process.env;
  if (!url || !username || !password || username.includes(":")) return null;
  try {
    const site = new URL(url);
    if (site.protocol !== "https:" || site.username || site.password || site.search || site.hash || site.href.length > 512) return null;
    return { site: site.href.replace(/\/+$/, ""), authorization: "Basic " + Buffer.from(username + ":" + password).toString("base64") };
  } catch {
    return null;
  }
}

export function wordpressEditorUrl(site: string, id: number) {
  return site + "/wp-admin/post.php?post=" + id + "&action=edit";
}

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
function draftHtml(body: string) {
  return body.trim().split(/\r?\n[ \t]*\r?\n/).map((block) => {
    const lines = block.split(/\r?\n/);
    return lines.map((line) => {
      const heading = /^(#{1,6})\s+(.+)$/.exec(line);
      if (!heading) return line.replace(/[&<>]/g, (value) => entities[value]);
      const level = Math.min(heading[1].length + 1, 6);
      return "<h" + level + ">" + heading[2].replace(/[&<>]/g, (value) => entities[value]) + "</h" + level + ">";
    }).reduce<string[]>((blocks, line) => {
      if (line.startsWith("<h") || !blocks.length || blocks.at(-1)?.startsWith("<h")) blocks.push(line);
      else blocks[blocks.length - 1] += "<br>\n" + line;
      return blocks;
    }, []).map((part) => part.startsWith("<h") ? part : "<p>" + part + "</p>").join("\n");
  }).join("\n");
}

type Post = { id: number; status: string };
function readPost(value: unknown): Post {
  const post = value as Partial<Post> | null;
  if (!post || !Number.isSafeInteger(post.id) || Number(post.id) < 1 || typeof post.status !== "string") {
    throw new InputError("WordPress returned an unexpected post response.");
  }
  return post as Post;
}

export async function sendWordpressDraft(
  target: NonNullable<ReturnType<typeof wordpressTarget>>,
  article: { task: string; title: string; body: string; postId: number | null },
) {
  const endpoint = target.site + "/wp-json/wp/v2/posts";
  const slug = "orbit-" + article.task;
  async function request(url: string, payload?: object): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: payload ? "POST" : "GET",
        headers: { Authorization: target.authorization, Accept: "application/json", "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined,
        signal: AbortSignal.timeout(8000),
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new InputError("Could not reach WordPress. Check the connection and try again.");
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new InputError("WordPress rejected the request (HTTP " + response.status + "). Check the site and account permissions.");
    }
    try { return await response.json(); }
    catch { throw new InputError("WordPress returned an unreadable response."); }
  }

  let existing: Post | undefined;
  if (article.postId) {
    existing = readPost(await request(endpoint + "/" + article.postId + "?context=edit&_fields=id,status"));
    if (existing.id !== article.postId) throw new InputError("WordPress returned a different post.");
  } else {
    const options = new URLSearchParams({ context: "edit", slug, status: "any", _fields: "id,status", per_page: "2" });
    const matches = await request(endpoint + "?" + options);
    if (!Array.isArray(matches) || matches.length > 1) throw new InputError("WordPress could not identify a single matching post.");
    if (matches.length) existing = readPost(matches[0]);
  }
  if (existing && existing.status !== "draft") throw new InputError("This WordPress post is no longer a draft. Manage it in WordPress.");
  const title = article.title.replace(/^SEO brief: /, "");
  const content = draftHtml(article.body);
  const saved = readPost(await request(existing ? endpoint + "/" + existing.id : endpoint, existing
    ? { title, content }
    : { title, content, slug, status: "draft" }));
  if (saved.status !== "draft" || (existing && saved.id !== existing.id)) throw new InputError("WordPress did not confirm the draft.");
  return saved.id;
}
