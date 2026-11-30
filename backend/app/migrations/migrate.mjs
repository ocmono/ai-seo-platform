import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";

if (!process.env.MYSQL_PASSWORD) throw new Error("Set MYSQL_PASSWORD before applying the database schema.");
const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
const connection = await mysql.createConnection({
  host: process.env.MYSQL_HOST ?? "127.0.0.1",
  port: Number(process.env.MYSQL_PORT ?? 3307),
  database: process.env.MYSQL_DATABASE ?? "orbit",
  user: process.env.MYSQL_USER ?? "orbit",
  password: process.env.MYSQL_PASSWORD,
  ssl: process.env.MYSQL_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  multipleStatements: true,
});
try {
  await connection.query(schema);
  const columns = [
    ["users", "email_verified_at", "DATETIME NULL"],
    ["users", "policy_version", "VARCHAR(80) NULL"],
    ["users", "policy_accepted_at", "DATETIME NULL"],
    ["workspaces", "organization_type", "VARCHAR(32) NULL"],
    ["workspaces", "website", "VARCHAR(2048) NOT NULL DEFAULT ''"],
    ["workspaces", "country", "CHAR(2) NULL"],
    ["workspaces", "timezone", "VARCHAR(80) NULL"],
    ["workspaces", "currency", "CHAR(3) NULL"],
    ["clients", "country", "CHAR(2) NULL"],
    ["clients", "currency", "CHAR(3) NULL"],
    ["clients", "timezone", "VARCHAR(80) NULL"],
    ["tasks", "category", "VARCHAR(20) NOT NULL DEFAULT 'Task'"],
  ];
  for (const [table, column, definition] of columns) {
    const [found] = await connection.execute(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?",
      [table, column]);
    if (!found.length) await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
  console.log("Orbit database schema applied.");
} finally {
  await connection.end();
}
