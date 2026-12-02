import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { CredentialProvider, OrganizationPolicy, OrganizationSettings } from "@contracts/organization";
import { canonicalTimezone, emptyRegion, type RegionalPreferences } from "@contracts/regional";
import { InputError } from "@api/shared/validators/input";
import type { OrganizationContext } from "./permissions";

const defaults: OrganizationPolicy = {
  seoEnabled: true,
  aiEnabled: true,
  allowSharedCredentials: true,
  monthlyEngineLimit: null,
};

async function readPolicies(connection: PoolConnection, organizationId: string, lock = false) {
  const [rows] = await connection.execute<(RowDataPacket & {
    seo_enabled: number; ai_enabled: number; allow_shared_credentials: number; monthly_engine_limit: number | null;
    platform_seo_enabled: number; platform_ai_enabled: number; platform_engine_limit: number | null;
  })[]>(`SELECT seo_enabled, ai_enabled, allow_shared_credentials, monthly_engine_limit,
    platform_seo_enabled, platform_ai_enabled, platform_engine_limit
    FROM organization_policies WHERE workspace_id = ?${lock ? " FOR UPDATE" : ""}`, [organizationId]);
  const row = rows[0];
  if (!row) return { effective: defaults, workspace: defaults };
  const workspace: OrganizationPolicy = {
    seoEnabled: Boolean(row.seo_enabled),
    aiEnabled: Boolean(row.ai_enabled),
    allowSharedCredentials: Boolean(row.allow_shared_credentials),
    monthlyEngineLimit: row.monthly_engine_limit,
  };
  const effective: OrganizationPolicy = {
    ...workspace,
    seoEnabled: workspace.seoEnabled && Boolean(row.platform_seo_enabled),
    aiEnabled: workspace.aiEnabled && Boolean(row.platform_ai_enabled),
    monthlyEngineLimit: row.monthly_engine_limit === null ? row.platform_engine_limit
      : Math.min(row.monthly_engine_limit, row.platform_engine_limit ?? row.monthly_engine_limit),
  };
  return { effective, workspace };
}

export async function readPolicy(connection: PoolConnection, organizationId: string, lock = false): Promise<OrganizationPolicy> {
  return (await readPolicies(connection, organizationId, lock)).effective;
}

export async function lockPolicy(connection: PoolConnection, organizationId: string) {
  await connection.execute("INSERT INTO organization_policies (workspace_id) VALUES (?) ON DUPLICATE KEY UPDATE workspace_id = workspace_id",
    [organizationId]);
  return readPolicy(connection, organizationId, true);
}

export async function readOrganizationSettings(connection: PoolConnection, context: OrganizationContext): Promise<OrganizationSettings> {
  const { organizationId } = context;
  const { effective: policy, workspace: workspacePolicy } = await readPolicies(connection, organizationId);
  const [counts] = await connection.execute<(RowDataPacket & { requests: number })[]>(
    "SELECT requests FROM organization_usage WHERE workspace_id = ? AND month_key = DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m')",
    [organizationId]);
  const [credentials] = await connection.execute<(RowDataPacket & { provider: CredentialProvider })[]>(
    "SELECT provider FROM organization_credentials WHERE workspace_id = ? ORDER BY provider", [organizationId]);
  const [regions] = await connection.execute<(RowDataPacket & RegionalPreferences)[]>(
    "SELECT country, currency, timezone FROM workspaces WHERE id = ?", [organizationId]);
  const saved = regions[0] ?? emptyRegion;
  const region = { country: saved.country, currency: saved.currency, timezone: saved.timezone ? canonicalTimezone(saved.timezone) : null };
  return { policy, workspacePolicy, region, monthlyUsed: counts[0]?.requests ?? 0, credentials: credentials.map(({ provider }) => provider) };
}

export async function reserveEngineRequest(connection: PoolConnection, context: Pick<OrganizationContext, "organizationId">, policy: OrganizationPolicy) {
  const [rows] = await connection.execute<(RowDataPacket & { month_key: string })[]>(
    "SELECT DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m') AS month_key");
  const month = rows[0].month_key;
  const [counts] = await connection.execute<(RowDataPacket & { requests: number })[]>(
    "SELECT requests FROM organization_usage WHERE workspace_id = ? AND month_key = ? FOR UPDATE",
    [context.organizationId, month]);
  if (policy.monthlyEngineLimit !== null && (counts[0]?.requests ?? 0) >= policy.monthlyEngineLimit) {
    throw new InputError("This organization has reached its monthly engine request limit.");
  }
  await connection.execute(`INSERT INTO organization_usage (workspace_id, month_key, requests) VALUES (?, ?, 1)
    ON DUPLICATE KEY UPDATE requests = requests + 1`, [context.organizationId, month]);
}
