import { InputError } from "@api/shared/validators/input";
import type { EngineSettings } from "@contracts/engines";

export async function auditPage(projectUrl: string, strategy: NonNullable<EngineSettings["seoStrategy"]>, key?: string) {
  const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  endpoint.searchParams.set("url", projectUrl);
  endpoint.searchParams.set("category", "seo");
  endpoint.searchParams.set("strategy", strategy);
  if (key) endpoint.searchParams.set("key", key);
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(45000), redirect: "error", cache: "no-store" });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429) {
      throw new InputError("PageSpeed Insights quota was exceeded. Check the quota for your organization’s API key.");
    }
    throw new InputError(`PageSpeed Insights could not audit the site (HTTP ${response.status}). Check the public URL and API quota.`);
  }
  const result = await response.json();
  const score = result?.lighthouseResult?.categories?.seo?.score;
  if (typeof score !== "number" || score < 0 || score > 1) throw new InputError("PageSpeed Insights did not return an SEO score for this site.");
  return { error: "", message: `SEO score for ${strategy} · ${Math.round(score * 100)}/100` };
}
