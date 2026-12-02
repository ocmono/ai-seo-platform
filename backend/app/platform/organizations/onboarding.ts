import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { insertWorkspace, requireUser, selectWorkspace } from "@api/identity/authentication/session";
import { actionError, choice, field, recordId, text, webUrl } from "@api/shared/validators/input";
import { regionalPreferences } from "@api/shared/validators/regional";

export async function onboardOrganization(form: FormData) {
  try {
    const user = await requireUser();
    const name = text(form, "name", "Organization name");
    const type = choice(form, "type", ["Marketing agency", "Business / Brand", "Freelancer", "Enterprise"] as const);
    const website = webUrl(form);
    const { country, currency, timezone } = regionalPreferences(form);

    const id = recordId(form, "request");
    const workspace = await transaction(async (db) => {
      await db.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [user.id]);
      const [memberships] = await db.execute<(RowDataPacket & { workspace_id: string })[]>(
        "SELECT workspace_id FROM members WHERE user_id = ? AND (? = 0 OR workspace_id = ?) LIMIT 1",
        [user.id, field(form, "additional") === "true" ? 1 : 0, id]);
      if (memberships[0]) return memberships[0].workspace_id;
      await insertWorkspace(db, user.id, name, id);
      await db.execute(`UPDATE workspaces SET organization_type = ?, website = ?, country = ?, timezone = ?, currency = ?
        WHERE id = ?`, [type, website, country, timezone, currency, id]);
      if (field(form, "additional") === "true") {
        await db.execute(`INSERT INTO user_workspace_preferences (user_id, workspace_id) VALUES (?, ?)
          ON DUPLICATE KEY UPDATE workspace_id = ?, client_id = NULL, project_id = NULL`, [user.id, id, id]);
      }
      return id;
    });
    await selectWorkspace(workspace);
    return { error: "" };
  } catch (error) {
    return actionError(error);
  }
}
