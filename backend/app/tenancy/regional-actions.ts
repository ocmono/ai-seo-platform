import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { requireUser } from "@api/identity/authentication/session";
import { actionError, InputError, recordId } from "@api/shared/validators/input";
import { regionalPreferences } from "@api/shared/validators/regional";
import { resolveOrganization } from "./permissions";

export async function updateRegion(form: FormData, target: "organization" | "client") {
  try {
    const user = await requireUser();
    const organizationId = recordId(form, "organization");
    const { country, currency, timezone } = regionalPreferences(form, target === "organization");
    await transaction(async (db) => {
      const organization = target === "organization";
      await resolveOrganization(db, user.id, organizationId, organization ? "admin" : "write");
      if (organization) {
        await db.execute("UPDATE workspaces SET country = ?, currency = ?, timezone = ? WHERE id = ?",
          [country, currency, timezone, organizationId]);
      } else {
        const client = recordId(form, "client");
        const [rows] = await db.execute<RowDataPacket[]>(
          "SELECT id FROM clients WHERE workspace_id = ? AND id = ? FOR UPDATE", [organizationId, client]);
        if (!rows.length) throw new InputError("Client unavailable in this organization.");
        await db.execute("UPDATE clients SET country = ?, currency = ?, timezone = ? WHERE workspace_id = ? AND id = ?",
          [country, currency, timezone, organizationId, client]);
      }
    });
    refresh();
    return { error: "", message: "Regional preferences saved." };
  } catch (error) {
    return actionError(error);
  }
}
