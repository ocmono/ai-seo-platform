import type { EngineFailure, EngineOutcome, PageAuditInput, PageAuditResult, SeoFinding } from "@contracts/engines";

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
}

function scoreFraction(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function failure(code: EngineFailure["code"], message: string): EngineOutcome<PageAuditResult> {
  return { ok: false, error: { code, message } };
}

function normalize(payload: unknown, verificationCheck?: string | null): EngineOutcome<PageAuditResult> {
  const lighthouse = record(record(payload)?.lighthouseResult);
  const seo = record(record(lighthouse?.categories)?.seo);
  if (lighthouse?.runtimeError || !scoreFraction(seo?.score)) {
    return failure("invalid_response", "PageSpeed Insights did not return an SEO score for this site.");
  }

  const audits = record(lighthouse?.audits);
  const findings: SeoFinding[] = [];
  const seen = new Set<string>();
  if (audits && Array.isArray(seo.auditRefs)) {
    for (const reference of seo.auditRefs) {
      const id = record(reference)?.id;
      if (typeof id !== "string" || !/^[a-z0-9-]{1,100}$/.test(id) || seen.has(id) || !Object.hasOwn(audits, id)) continue;
      const audit = record(audits[id]);
      if (!scoreFraction(audit?.score) || audit.score === 1 || typeof audit.title !== "string" || !audit.title.trim()) continue;
      seen.add(id);
      findings.push({ id, title: audit.title.trim().slice(0, 250), score: Math.floor(audit.score * 100) });
      if (findings.length === 50) break;
    }
  }
  const result: PageAuditResult = { score: Math.round(seo.score * 100), findings };
  if (verificationCheck) {
    const referenced = Array.isArray(seo.auditRefs) && seo.auditRefs.some((item) => record(item)?.id === verificationCheck);
    const check = referenced && audits && Object.hasOwn(audits, verificationCheck) ? record(audits[verificationCheck]) : undefined;
    const unscored = ["notApplicable", "informative", "manual", "error"].includes(String(check?.scoreDisplayMode));
    result.verification = !unscored && scoreFraction(check?.score)
      ? (check.score === 1 ? "Verified" : "Still present") : "Couldn’t verify";
  }
  return { ok: true, result };
}

export async function auditPage(input: PageAuditInput, apiKey?: string): Promise<EngineOutcome<PageAuditResult>> {
  const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  endpoint.searchParams.set("url", input.url);
  endpoint.searchParams.set("category", "seo");
  endpoint.searchParams.set("strategy", input.strategy);
  if (apiKey) endpoint.searchParams.set("key", apiKey);
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(45000), redirect: "error", cache: "no-store" });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 429) {
        return failure("quota_exceeded", "PageSpeed Insights quota was exceeded. Check the quota for your organization’s API key.");
      }
      return failure("provider_error", `PageSpeed Insights could not audit the site (HTTP ${response.status}). Check the public URL and API quota.`);
    }
    return normalize(await response.json(), input.verificationCheck);
  } catch (error) {
    if (error instanceof SyntaxError) return failure("invalid_response", "PageSpeed Insights returned an invalid response.");
    return failure("unavailable", "Could not reach the engine. Try again.");
  }
}
