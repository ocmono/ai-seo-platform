"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { requireUser } from "@api/identity/authentication/session";
import { resolveOrganization } from "@api/tenancy/permissions";
import { recordClientActivity } from "@api/modules/clients/activity";
import { actionError, choice, field, InputError, recordId, text, webUrl } from "@api/shared/validators/input";
import { regionalPreferences } from "@api/shared/validators/regional";
import { knowledgeFields, type ClientKnowledge } from "@contracts/client-profile";

export async function updateClientProfile(_: { error: string; message?: string }, form: FormData) {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const client = recordId(form, "client");
    const operation = choice(form, "operation", ["overview", "profile", "knowledge", "services", "contact", "remove-contact", "archive", "link", "remove-link"] as const);
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "write");
      const [[existing]] = await connection.execute<(RowDataPacket & { status: string })[]>(
        "SELECT status FROM clients WHERE workspace_id = ? AND id = ? FOR UPDATE", [workspace, client]);
      if (!existing) throw new InputError("Client unavailable in this workspace.");
      let description: string;
      switch (operation) {
        case "overview": {
          const manager = field(form, "manager") ? recordId(form, "manager") : null;
          if (manager) {
            const [[member]] = await connection.execute<RowDataPacket[]>(
              "SELECT user_id FROM members WHERE workspace_id = ? AND user_id = ?", [workspace, manager]);
            if (!member) throw new InputError("Choose a workspace member as account manager.");
          }
          const [[row]] = await connection.execute<(RowDataPacket & { knowledge: ClientKnowledge | string | null })[]>(
            "SELECT knowledge FROM clients WHERE workspace_id = ? AND id = ?", [workspace, client]);
          const stored = typeof row?.knowledge === "string" ? JSON.parse(row.knowledge) as ClientKnowledge : row?.knowledge ?? {};
          const knowledge = { ...stored, objectives: text(form, "objectives", "Marketing objectives", 3000, false) };
          const region = regionalPreferences(form, false);
          await connection.execute(
            `UPDATE clients SET industry = ?, account_manager_id = ?, website = ?, knowledge = ?, country = ?, currency = ?, timezone = ?
             WHERE workspace_id = ? AND id = ?`,
            [text(form, "industry", "Industry", 120, false), manager, webUrl(form), JSON.stringify(knowledge),
              region.country, region.currency, region.timezone, workspace, client]);
          description = "Updated client profile.";
          break;
        }
        case "profile": {
          const manager = field(form, "manager") ? recordId(form, "manager") : null;
          if (manager) {
            const [[member]] = await connection.execute<RowDataPacket[]>(
              "SELECT user_id FROM members WHERE workspace_id = ? AND user_id = ?", [workspace, manager]);
            if (!member) throw new InputError("Choose a workspace member as account manager.");
          }
          await connection.execute("UPDATE clients SET industry = ?, account_manager_id = ? WHERE workspace_id = ? AND id = ?",
            [text(form, "industry", "Industry", 120, false), manager, workspace, client]);
          description = "Updated business profile.";
          break;
        }
        case "knowledge": {
          const knowledge = Object.fromEntries(Object.entries(knowledgeFields).map(([key, label]) => [key, text(form, key, label, 3000, false)]));
          await connection.execute("UPDATE clients SET knowledge = ? WHERE workspace_id = ? AND id = ?",
            [JSON.stringify(knowledge), workspace, client]);
          description = "Updated client knowledge base.";
          break;
        }
        case "services": {
          const services = [...new Set(text(form, "services", "Services", 1200, false).split(/[\n,]/).map((service) => service.trim()).filter(Boolean))];
          if (services.length > 20 || services.some((service) => service.length > 80)) throw new InputError("Use up to 20 services with at most 80 characters each.");
          await connection.execute("UPDATE clients SET services = ? WHERE workspace_id = ? AND id = ?",
            [JSON.stringify(services), workspace, client]);
          description = "Updated client services.";
          break;
        }
        case "contact": {
          const email = text(form, "email", "Email", 254, false);
          if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("Enter a valid contact email.");
          const values = [text(form, "name", "Contact name"), email, text(form, "phone", "Phone", 50, false), text(form, "title", "Role", 120, false)];
          if (field(form, "contact")) {
            const id = recordId(form, "contact");
            const [[contact]] = await connection.execute<RowDataPacket[]>(
              "SELECT id FROM client_contacts WHERE workspace_id = ? AND client_id = ? AND id = ?", [workspace, client, id]);
            if (!contact) throw new InputError("Contact unavailable.");
            await connection.execute("UPDATE client_contacts SET name = ?, email = ?, phone = ?, title = ? WHERE workspace_id = ? AND client_id = ? AND id = ?",
              [...values, workspace, client, id]);
            description = "Updated a client contact.";
          } else {
            await connection.execute("INSERT INTO client_contacts (workspace_id, client_id, id, name, email, phone, title) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [workspace, client, randomUUID(), ...values]);
            description = "Added a client contact.";
          }
          break;
        }
        case "remove-contact": {
          const id = recordId(form, "contact");
          const [result] = await connection.execute<import("mysql2/promise").ResultSetHeader>(
            "DELETE FROM client_contacts WHERE workspace_id = ? AND client_id = ? AND id = ?", [workspace, client, id]);
          if (!result.affectedRows) return;
          description = "Removed a client contact.";
          break;
        }
        case "link": {
          const kind = choice(form, "kind", ["asset", "integration"] as const);
          const url = webUrl(form);
          if (!url) throw new InputError("Enter a link URL.");
          await connection.execute("INSERT INTO client_links (workspace_id, client_id, id, kind, name, url) VALUES (?, ?, ?, ?, ?, ?)",
            [workspace, client, randomUUID(), kind, text(form, "name", "Link name"), url]);
          description = "Added a client reference link.";
          break;
        }
        case "remove-link": {
          const [result] = await connection.execute<import("mysql2/promise").ResultSetHeader>(
            "DELETE FROM client_links WHERE workspace_id = ? AND client_id = ? AND id = ?", [workspace, client, recordId(form, "link")]);
          if (!result.affectedRows) return;
          description = "Removed a client reference link.";
          break;
        }
        case "archive":
          if (existing.status === "Archived") return;
          await connection.execute("UPDATE clients SET status = 'Archived' WHERE workspace_id = ? AND id = ?", [workspace, client]);
          description = "Archived client.";
          break;
      }
      await recordClientActivity(connection, workspace, client, user.id, description);
    });
    refresh();
    return { error: "", message: "Changes saved." };
  } catch (error) {
    return actionError(error);
  }
}
