"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { requireUser } from "@api/identity/authentication/session";
import { resolveOrganization } from "@api/tenancy/permissions";
import { actionError, choice, field, hasCode, InputError, recordId, text } from "@api/shared/validators/input";
import { isCurrency } from "@contracts/regional";
import { marketingModules, servicePackagesEnabled } from "@contracts/workspace-scope";

export async function saveServicePackage(_: { error: string; message?: string }, form: FormData) {
  if (!servicePackagesEnabled) return { error: "Service packages are paused." };
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    await transaction(async (connection) => {
      await resolveOrganization(connection, user.id, workspace, "admin");
      const operation = choice(form, "operation", ["save", "assign"] as const);
      if (operation === "save") {
        const id = field(form, "package") ? recordId(form, "package") : null;
        const name = text(form, "name", "Package name");
        const currency = field(form, "currency").trim().toUpperCase();
        const fee = field(form, "fee").trim();
        if (!isCurrency(currency)) throw new InputError("Enter a valid currency code.");
        if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(fee)) throw new InputError("Enter a fee with up to two decimal places.");
        const cycle = choice(form, "cycle", ["Monthly", "Quarterly", "Yearly", "One-time"] as const);
        const selected = form.getAll("module");
        const modules = marketingModules.filter((module) => selected.includes(module));
        if (selected.some((module) => !modules.includes(module as typeof modules[number]))) throw new InputError("Choose available modules.");
        const values = [name, JSON.stringify(modules), Math.round(Number(fee) * 100), currency, cycle];
        if (id) {
          const [result] = await connection.execute<ResultSetHeader>(
            "UPDATE service_packages SET name = ?, modules = ?, fee_minor = ?, currency = ?, cycle = ? WHERE workspace_id = ? AND id = ?",
            [...values, workspace, id]);
          if (!result.affectedRows) throw new InputError("Package unavailable.");
        } else {
          await connection.execute(
            "INSERT INTO service_packages (name, modules, fee_minor, currency, cycle, workspace_id, id) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [...values, workspace, randomUUID()]);
        }
      } else {
        const kind = choice(form, "kind", ["client", "project"] as const);
        const target = recordId(form, "target");
        const id = field(form, "package") ? recordId(form, "package") : null;
        if (id) {
          const [[pkg]] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM service_packages WHERE workspace_id = ? AND id = ?", [workspace, id]);
          if (!pkg) throw new InputError("Package unavailable.");
        }
        const [updated] = await connection.execute<ResultSetHeader>(
          kind === "client" ? "UPDATE clients SET service_package_id = ? WHERE workspace_id = ? AND id = ?"
            : "UPDATE projects SET service_package_id = ? WHERE workspace_id = ? AND id = ?",
          [id, workspace, target]);
        if (!updated.affectedRows) throw new InputError("Assignment target unavailable.");
      }
    });
    refresh();
    return { error: "", message: "Changes saved." };
  } catch (error) {
    if (hasCode(error, "ER_DUP_ENTRY")) return { error: "A package already uses that name." };
    return actionError(error);
  }
}
