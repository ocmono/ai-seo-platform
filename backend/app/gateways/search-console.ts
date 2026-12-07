import { createPrivateKey, sign } from "node:crypto";
import { InputError } from "@api/shared/validators/input";
import { dateKey } from "@contracts/workspace";

export type SearchConsoleConnection = { project: string; property: string; email: string; key: string };
type SearchRow = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };

export function parseSearchConsoleConnection(project: string, property: string, raw: string, target: string): SearchConsoleConnection {
  let account;
  try { account = JSON.parse(raw); } catch { throw new InputError("Enter the Google service account JSON key."); }
  if (account?.type !== "service_account" || typeof account.client_email !== "string" || typeof account.private_key !== "string"
    || !/^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/.test(account.client_email)) {
    throw new InputError("Enter a valid Google service account JSON key.");
  }
  try {
    if (createPrivateKey(account.private_key).asymmetricKeyType !== "rsa") throw new Error();
  } catch { throw new InputError("The service account private key is invalid."); }
  try {
    const site = new URL(target);
    const domain = /^sc-domain:([a-z0-9.-]+)$/i.exec(property)?.[1]?.toLowerCase();
    if (domain) {
      if (site.hostname !== domain && !site.hostname.endsWith(`.${domain}`)) throw new Error();
    } else {
      const prefix = new URL(property);
      if (!["https:", "http:"].includes(prefix.protocol) || prefix.origin !== site.origin || prefix.username || prefix.password
        || prefix.search || prefix.hash || !prefix.pathname.endsWith("/") || !site.pathname.startsWith(prefix.pathname)) throw new Error();
      property = prefix.href;
    }
  } catch { throw new InputError("Use a verified property that covers the project website, such as sc-domain:example.com or https://example.com/."); }
  return { project, property, email: account.client_email, key: account.private_key };
}

async function authorize({ email, key }: SearchConsoleConnection) {
  const endpoint = "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const assertion = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: endpoint, iat: now, exp: now + 3600,
  })}`;
  const response = await fetch(endpoint, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${assertion}.${sign("RSA-SHA256", Buffer.from(assertion), key).toString("base64url")}` }),
  });
  if (!response.ok) throw new InputError("Google could not authenticate this service account. Check that its key is active.");
  const token = (await response.json()).access_token;
  if (typeof token !== "string" || !token) throw new InputError("Google did not return an access token.");
  return token;
}

export async function searchPerformance(connection: SearchConsoleConnection, days: number) {
  const endDate = dateKey(new Date(Date.now() - 3 * 86400000), "America/Los_Angeles");
  const startDate = new Date(Date.parse(endDate) - (days - 1) * 86400000).toISOString().slice(0, 10);
  return searchPerformanceForDates(connection, startDate, endDate);
}

export async function searchPerformanceForDates(connection: SearchConsoleConnection, startDate: string, endDate: string) {
  const token = await authorize(connection);
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(connection.property)}/searchAnalytics/query`;
  async function query(dimensions: string[], rowLimit: number): Promise<SearchRow[]> {
    const response = await fetch(endpoint, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      cache: "no-store", signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, type: "web", dataState: "final" }),
    });
    if (response.status === 403 || response.status === 404) {
      throw new InputError("Google denied access to this property. Enable the Search Console API and add the service account to the verified property.");
    }
    if (!response.ok) throw new InputError("Search Console could not load performance data. Try again later.");
    return (await response.json()).rows ?? [];
  }
  const [totals, queries] = await Promise.all([query([], 1), query(["query"], 5)]);
  return { startDate, endDate, totals: totals[0], queries };
}
