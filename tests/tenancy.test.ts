import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { test } from "node:test";
import { database } from "../backend/app/core/database/pool";
import { encryptCredential, getCredential } from "../backend/app/gateways/credentials";
import { resolveOrganization } from "../backend/app/tenancy/permissions";
import { lockPolicy, reserveEngineRequest } from "../backend/app/tenancy/policies";

test("organization membership, resource ownership, credentials, and usage are isolated", async () => {
  try {
    loadEnvFile(".env.local");
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
  }
  const originalKey = process.env.ORGANIZATION_CREDENTIAL_KEY;
  const originalShared = process.env.ALLOW_SHARED_ENGINE_CREDENTIALS;
  const originalProviderKey = process.env.OPENAI_API_KEY;
  process.env.ORGANIZATION_CREDENTIAL_KEY = randomBytes(32).toString("hex");
  const pool = database();
  const db = await pool.getConnection();
  const user = randomUUID();
  const first = randomUUID();
  const second = randomUUID();
  const unrelated = randomUUID();
  const client = randomUUID();
  try {
    await db.beginTransaction();
    await db.execute("INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, 'Test', 'unused')", [user, user + "@example.test"]);
    await db.execute("INSERT INTO workspaces (id, name) VALUES (?, 'First'), (?, 'Second'), (?, 'Unrelated')", [first, second, unrelated]);
    await db.execute("INSERT INTO members (workspace_id, user_id, role) VALUES (?, ?, 'Admin'), (?, ?, 'Viewer')", [first, user, second, user]);

    const admin = await resolveOrganization(db, user, first, "admin");
    assert.equal(admin.organizationId, first);
    const viewer = await resolveOrganization(db, user, second, "read");
    assert.equal(viewer.role, "Viewer");
    await assert.rejects(resolveOrganization(db, user, second, "write"), /permission/);
    await assert.rejects(resolveOrganization(db, user, second, "admin"), /permission/);
    await assert.rejects(resolveOrganization(db, user, unrelated, "read"), /unavailable/);

    await db.execute("INSERT INTO clients (workspace_id, id, name, status) VALUES (?, ?, 'Test', 'Active')", [first, client]);
    await assert.rejects(
      db.execute("INSERT INTO projects (workspace_id, id, client_id, name, status) VALUES (?, ?, ?, 'Test', 'Active')",
        [second, randomUUID(), client]), { code: "ER_NO_REFERENCED_ROW_2" });

    const ciphertext = encryptCredential(first, "OpenAI", "test-key");
    assert.equal(ciphertext.includes(Buffer.from("test-key")), false);
    await db.execute("INSERT INTO organization_credentials (workspace_id, provider, secret) VALUES (?, 'OpenAI', ?)", [first, ciphertext]);
    assert.equal(await getCredential(db, first, "OpenAI", false), "test-key");
    assert.equal(await getCredential(db, second, "OpenAI", false), undefined);
    process.env.OPENAI_API_KEY = "test-shared-key";
    process.env.ALLOW_SHARED_ENGINE_CREDENTIALS = "false";
    assert.equal(await getCredential(db, second, "OpenAI", true), undefined);
    process.env.ALLOW_SHARED_ENGINE_CREDENTIALS = "true";
    assert.equal(await getCredential(db, second, "OpenAI", true), "test-shared-key");
    assert.equal(await getCredential(db, second, "OpenAI", false), undefined);
    await db.execute("INSERT INTO organization_credentials (workspace_id, provider, secret) VALUES (?, 'OpenAI', ?)", [second, ciphertext]);
    await assert.rejects(getCredential(db, second, "OpenAI", false));

    await lockPolicy(db, first);
    await db.execute("UPDATE organization_policies SET monthly_engine_limit = 1 WHERE workspace_id = ?", [first]);
    const policy = await lockPolicy(db, first);
    await reserveEngineRequest(db, admin, policy);
    await assert.rejects(reserveEngineRequest(db, admin, policy), /monthly engine request limit/);
    assert.equal((await lockPolicy(db, second)).monthlyEngineLimit, null);
  } finally {
    await db.rollback();
    db.release();
    await pool.end();
    if (originalKey === undefined) delete process.env.ORGANIZATION_CREDENTIAL_KEY;
    else process.env.ORGANIZATION_CREDENTIAL_KEY = originalKey;
    if (originalShared === undefined) delete process.env.ALLOW_SHARED_ENGINE_CREDENTIALS;
    else process.env.ALLOW_SHARED_ENGINE_CREDENTIALS = originalShared;
    if (originalProviderKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalProviderKey;
  }
});
