"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { actionError, choice, field, InputError, recordId, text, webUrl } from "@api/shared/validators/input";
import { regionalPreferences } from "@api/shared/validators/regional";
import { lockPolicy } from "@api/tenancy/policies";
import { requirePlatformAdmin } from "@/platform-admin/access";

export async function updatePlatformOrganization(_: { error: string; message?: string }, form: FormData) {
  const actor = await requirePlatformAdmin();
  try {
    const id = recordId(form, "organization");
    const operation = choice(form, "operation", ["details", "member", "access", "budget"] as const);
    await transaction(async (connection) => {
      const [[admin]] = await connection.execute<RowDataPacket[]>(
        "SELECT user_id FROM platform_admins WHERE user_id = ? FOR SHARE", [actor.id]);
      if (!admin) throw new InputError("Platform Admin access is required.");
      // Lock policy first, matching engine operations that may also lock workspace records.
      const [[organization]] = await connection.execute<RowDataPacket[]>("SELECT id FROM workspaces WHERE id = ?", [id]);
      if (!organization) throw new InputError("Organization unavailable.");
      if (operation === "access" || operation === "budget") await lockPolicy(connection, id);
      let description = "";
      if (operation === "details") {
        const type = choice(form, "type", ["", "Marketing agency", "Business / Brand", "Freelancer", "Enterprise"] as const);
        const { country, currency, timezone } = regionalPreferences(form, false);
        await connection.execute(
          "UPDATE workspaces SET name = ?, website = ?, organization_type = ?, country = ?, currency = ?, timezone = ? WHERE id = ?",
          [text(form, "name", "Organization name"), webUrl(form), type || null, country, currency, timezone, id]);
        description = "Updated organization details and regional preferences.";
      } else if (operation === "member") {
        const member = recordId(form, "member");
        const role = choice(form, "role", ["Editor", "Viewer"] as const);
        const [[row]] = await connection.execute<(RowDataPacket & { role: string })[]>(
          "SELECT role FROM members WHERE workspace_id = ? AND user_id = ? FOR UPDATE", [id, member]);
        if (!row || row.role === "Admin") throw new InputError("Only Editor and Viewer memberships can be changed here.");
        if (row.role === role) return;
        await connection.execute("UPDATE members SET role = ? WHERE workspace_id = ? AND user_id = ?", [role, id, member]);
        description = `Changed member ${member} from ${row.role} to ${role}.`;
      } else if (operation === "access") {
        await connection.execute("UPDATE organization_policies SET platform_seo_enabled = ?, platform_ai_enabled = ? WHERE workspace_id = ?",
          [field(form, "seo") === "on", field(form, "ai") === "on", id]);
        description = `Set SEO access to ${field(form, "seo") === "on" ? "enabled" : "disabled"} and AI access to ${field(form, "ai") === "on" ? "enabled" : "disabled"}.`;
      } else {
        const limit = field(form, "limit").trim();
        if (limit && !/^\d{1,7}$/.test(limit)) throw new InputError("Enter a whole-number request limit or leave it blank.");
        await connection.execute("UPDATE organization_policies SET platform_engine_limit = ? WHERE workspace_id = ?", [limit ? Number(limit) : null, id]);
        description = `Set monthly engine request limit to ${limit || "unlimited"}.`;
      }
      await connection.execute(
        "INSERT INTO platform_organization_audit (id, workspace_id, actor_id, description) VALUES (?, ?, ?, ?)",
        [randomUUID(), id, actor.id, description]);
    });
    refresh();
    return { error: "", message: "Changes saved." };
  } catch (error) {
    return actionError(error);
  }
}
