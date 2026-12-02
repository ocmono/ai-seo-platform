import { refresh } from "next/cache";
import { requireUser, selectWorkspace } from "@api/identity/authentication/session";
import { transaction } from "@api/core/database/pool";
import { actionError, choice, field, InputError, recordId, text } from "@api/shared/validators/input";
import { encryptCredential } from "@api/gateways/credentials";
import { resolveOrganization } from "@api/tenancy/permissions";
import { lockPolicy } from "@api/tenancy/policies";

export async function updateOrganization(form: FormData) {
  try {
    const user = await requireUser();
    const organization = recordId(form, "organization");
    const name = text(form, "name", "Organization name");
    const rawLimit = field(form, "limit").trim();
    if (rawLimit && !/^\d{1,7}$/.test(rawLimit)) throw new InputError("Enter a whole-number request limit or leave it blank.");
    const limit = rawLimit ? Number(rawLimit) : null;
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, organization, "admin");
      await lockPolicy(connection, organization);
      await connection.execute("UPDATE workspaces SET name = ? WHERE id = ?", [name, organization]);
      await connection.execute(`UPDATE organization_policies SET seo_enabled = ?, ai_enabled = ?, allow_shared_credentials = ?,
        monthly_engine_limit = ? WHERE workspace_id = ?`,
        [field(form, "seo") === "on", field(form, "ai") === "on", field(form, "shared") === "on", limit, organization]);
    });
    refresh();
    return { error: "", message: "Organization settings saved." };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateCredential(form: FormData) {
  try {
    const user = await requireUser();
    const organization = recordId(form, "organization");
    const provider = choice(form, "provider", ["Anthropic", "OpenAI", "PageSpeed"] as const);
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, organization, "admin");
      await lockPolicy(connection, organization);
      if (field(form, "operation") === "clear") {
        await connection.execute("DELETE FROM organization_credentials WHERE workspace_id = ? AND provider = ?", [organization, provider]);
      } else {
        const key = text(form, "key", "API key", 1000);
        if (!/^[\x21-\x7e]+$/.test(key)) throw new InputError("Enter an API key without spaces or line breaks.");
        const secret = encryptCredential(organization, provider, key);
        await connection.execute(`INSERT INTO organization_credentials (workspace_id, provider, secret) VALUES (?, ?, ?)
          ON DUPLICATE KEY UPDATE secret = ?`, [organization, provider, secret, secret]);
      }
    });
    refresh();
    return { error: "", message: "Provider key settings saved." };
  } catch (error) {
    return actionError(error);
  }
}

export async function enterWorkspace(form: FormData) {
  try {
    const user = await requireUser();
    const id = recordId(form, "workspace");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, id, "read");
      await connection.execute(`INSERT INTO user_workspace_preferences (user_id, workspace_id) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE workspace_id = ?, client_id = NULL, project_id = NULL`, [user.id, id, id]);
    });
    await selectWorkspace(id);
  } catch (error) {
    return actionError(error);
  }
  return { error: "" };
}
