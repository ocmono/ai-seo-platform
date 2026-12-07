import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { CredentialProvider } from "@contracts/organization";
import { InputError } from "@api/shared/validators/input";

function encryptionKey() {
  const key = process.env.ORGANIZATION_CREDENTIAL_KEY;
  if (!key || !/^[a-f0-9]{64}$/i.test(key)) {
    throw new InputError("Set ORGANIZATION_CREDENTIAL_KEY on the server before using organization API keys.");
  }
  return Buffer.from(key, "hex");
}

function associatedData(organizationId: string, provider: CredentialProvider) {
  return Buffer.from(organizationId + ":" + provider, "utf8");
}

export function encryptCredential(organizationId: string, provider: CredentialProvider, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(associatedData(organizationId, provider));
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}

export async function getCredential(connection: PoolConnection, organizationId: string, provider: CredentialProvider, allowShared: boolean) {
  const [rows] = await connection.execute<(RowDataPacket & { secret: Buffer })[]>(
    "SELECT secret FROM organization_credentials WHERE workspace_id = ? AND provider = ?", [organizationId, provider]);
  const value = rows[0]?.secret;
  if (value) {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), value.subarray(0, 12));
    decipher.setAAD(associatedData(organizationId, provider));
    decipher.setAuthTag(value.subarray(12, 28));
    return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString("utf8");
  }
  if (!allowShared || process.env.ALLOW_SHARED_ENGINE_CREDENTIALS !== "true") return undefined;
  if (provider === "Anthropic") return process.env.ANTHROPIC_API_KEY;
  if (provider === "OpenAI") return process.env.OPENAI_API_KEY;
  if (provider === "PageSpeed") return process.env.PAGESPEED_API_KEY;
}
