"use server";

import { refresh } from "next/cache";
import type { RowDataPacket } from "mysql2/promise";
import { transaction } from "@api/core/database/pool";
import { encryptCredential, getCredential } from "@api/gateways/credentials";
import { parseSearchConsoleConnection, searchPerformance, type SearchConsoleConnection } from "@api/gateways/search-console";
import { requireUser } from "@api/identity/authentication/session";
import { actionError, choice, InputError, recordId, text } from "@api/shared/validators/input";
import { resolveOrganization } from "@api/tenancy/permissions";
import { requireProjectModule } from "@api/tenancy/workspace-scope";
import type { EngineResult } from "@contracts/engines";

export async function configureSearchConsole(form: FormData): Promise<EngineResult> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const operation = choice(form, "operation", ["connect", "disconnect"] as const);
    if (operation === "disconnect") {
      await transaction(async (db) => {
        await resolveOrganization(db, user.id, workspace, "admin");
        await db.execute("DELETE FROM organization_credentials WHERE workspace_id = ? AND provider = 'Search Console'", [workspace]);
      });
      refresh();
      return { error: "", message: "Search Console disconnected." };
    }

    const project = recordId(form, "project");
    const property = text(form, "property", "Search Console property", 2048);
    const account = text(form, "account", "Service account JSON", 10000);
    const target = await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "admin");
      await requireProjectModule(db, workspace, project, "seo", user.id);
      const [[row]] = await db.execute<(RowDataPacket & { url: string })[]>(
        "SELECT url FROM projects WHERE workspace_id = ? AND id = ?", [workspace, project]);
      if (!row?.url) throw new InputError("Add a website URL to this project first.");
      return row.url;
    });
    const connection = parseSearchConsoleConnection(project, property, account, target);
    const secret = encryptCredential(workspace, "Search Console", JSON.stringify(connection));
    if (secret.length > 4096) throw new InputError("This service account key and property exceed the supported size.");
    await searchPerformance(connection, 7);
    await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "admin");
      await requireProjectModule(db, workspace, project, "seo", user.id);
      await db.execute(`INSERT INTO organization_credentials (workspace_id, provider, secret) VALUES (?, 'Search Console', ?)
        ON DUPLICATE KEY UPDATE secret = VALUES(secret)`, [workspace, secret]);
    });
    refresh();
    return { error: "", message: `Connected to ${connection.property}.` };
  } catch (error) {
    return actionError(error);
  }
}

export async function loadSearchConsoleReport(form: FormData): Promise<{
  error: string;
  report?: Awaited<ReturnType<typeof searchPerformance>>;
  property?: string;
}> {
  try {
    const user = await requireUser();
    const workspace = recordId(form, "workspace");
    const project = recordId(form, "project");
    const days = Number(choice(form, "days", ["7", "30", "90"] as const));
    const connection = await transaction(async (db) => {
      await resolveOrganization(db, user.id, workspace, "read");
      await requireProjectModule(db, workspace, project, "seo", user.id);
      const secret = await getCredential(db, workspace, "Search Console", false);
      const config: SearchConsoleConnection | undefined = secret ? JSON.parse(secret) : undefined;
      if (!config || config.project !== project) throw new InputError("Connect a Search Console property for this project in Integrations.");
      return config;
    });
    return { error: "", report: await searchPerformance(connection, days), property: connection.property };
  } catch (error) {
    return actionError(error);
  }
}
