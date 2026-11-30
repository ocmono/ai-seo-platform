import assert from "node:assert/strict";
import { test } from "node:test";
import { runEngine } from "../backend/app/gateways/engines";

const input = { url: "https://example.com/", strategy: "mobile" } as const;

test("the page audit capability returns a normalized PageSpeed score and relevant findings", async (t) => {
  t.mock.method(globalThis, "fetch", async (request: URL) => {
    assert.equal(request.hostname, "www.googleapis.com");
    assert.equal(request.searchParams.get("url"), input.url);
    assert.equal(request.searchParams.get("strategy"), "mobile");
    return Response.json({
      lighthouseResult: {
        categories: { seo: { score: 0.83, auditRefs: [{ id: "meta-description" }, { id: "viewport" }, { id: "manual" }] } },
        audits: {
          "meta-description": { title: "Document lacks a meta description", score: 0 },
          viewport: { title: "Pass", score: 1 },
          manual: { title: "Manual check", score: null },
          unrelated: { title: "Outside the SEO category", score: 0 },
        },
      },
    });
  });
  assert.deepEqual(await runEngine("seo.audit.page", input), {
    ok: true, engineId: "pagespeed", capability: "seo.audit.page",
    result: { score: 83, findings: [{ id: "meta-description", title: "Document lacks a meta description", score: 0 }] },
  });
});

test("invalid targets fail before the provider is called", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.error());
  const outcome = await runEngine("seo.audit.page", { ...input, url: "file:///test" });
  assert.equal(request.mock.callCount(), 0);
  assert.equal(outcome.ok ? "" : outcome.error.code, "invalid_input");
});

test("provider quota and malformed success responses have distinct errors", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 429 }));
  const quota = await runEngine("seo.audit.page", input);
  assert.equal(quota.ok ? "" : quota.error.code, "quota_exceeded");

  request.mock.mockImplementation(async () => Response.json({ lighthouseResult: { categories: { seo: { score: null } } } }));
  const invalid = await runEngine("seo.audit.page", input);
  assert.equal(invalid.ok ? "" : invalid.error.code, "invalid_response");
});
