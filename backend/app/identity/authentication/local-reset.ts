import { loadEnvFile } from "node:process";
import type { RowDataPacket } from "mysql2/promise";
import { database } from "@api/core/database/pool";
import { emailAddress } from "@api/shared/validators/input";
import { issueUserToken } from "./account-tokens";

async function main() {
  loadEnvFile(".env.local");
  const host = process.env.MYSQL_HOST ?? "127.0.0.1";
  if (process.env.NODE_ENV === "production" || !["127.0.0.1", "localhost", "::1"].includes(host)) {
    throw new Error("Recovery codes from this command are for the local development database.");
  }
  const form = new FormData();
  form.set("email", process.argv[2] ?? "");
  const email = emailAddress(form);
  const db = database();
  try {
    const [rows] = await db.execute<(RowDataPacket & { id: string })[]>(
      "SELECT id FROM users WHERE email = ?", [email]);
    if (!rows[0]) throw new Error("No local account found for that email address.");
    console.log(await issueUserToken(rows[0].id, "reset"));
  } finally {
    await db.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Could not issue a recovery code.");
  process.exitCode = 1;
});
