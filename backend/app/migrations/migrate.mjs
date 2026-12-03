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
    ["organization_policies", "platform_seo_enabled", "BOOLEAN NOT NULL DEFAULT TRUE"],
    ["organization_policies", "platform_ai_enabled", "BOOLEAN NOT NULL DEFAULT TRUE"],
    ["organization_policies", "platform_engine_limit", "INT UNSIGNED NULL"],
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
    ["clients", "industry", "VARCHAR(120) NOT NULL DEFAULT ''"],
    ["clients", "account_manager_id", "CHAR(36) NULL"],
    ["clients", "services", "JSON NULL"],
    ["clients", "knowledge", "JSON NULL"],
    ["clients", "service_package_id", "CHAR(36) NULL"],
    ["projects", "service_package_id", "CHAR(36) NULL"],
    ["tasks", "category", "VARCHAR(20) NOT NULL DEFAULT 'Task'"],
    ["seo_audit_runs", "attempts", "TINYINT UNSIGNED NOT NULL DEFAULT 0"],
    ["seo_audit_runs", "available_at", "DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)"],
    ["seo_audit_runs", "lease_until", "DATETIME(3) NULL"],
    ["seo_audit_runs", "created_at", "DATETIME(3) NULL"],
    ["seo_audit_runs", "claude_model", "VARCHAR(120) NULL"],
    ["seo_audit_runs", "source_audit_id", "CHAR(36) NULL"],
    ["seo_audit_runs", "recommendations", "JSON NULL"],
    ["seo_audit_runs", "report", "MEDIUMTEXT NULL"],
  ];
  for (const [table, column, definition] of columns) {
    const [found] = await connection.execute(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?",
      [table, column]);
    if (!found.length) await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
  const [[clientStatus]] = await connection.execute(
    "SELECT COLUMN_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'clients' AND column_name = 'status'");
  if (!clientStatus.type.includes("'Archived'")) {
    await connection.query("ALTER TABLE clients MODIFY status ENUM('Active', 'Inactive', 'Onboarding', 'Archived') NOT NULL");
  }
  const [[auditStatus]] = await connection.execute(
    "SELECT COLUMN_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'seo_audit_runs' AND column_name = 'status'");
  if (!auditStatus.type.includes("'Queued'")) {
    await connection.query(`ALTER TABLE seo_audit_runs
      MODIFY status ENUM('Completed', 'Failed', 'Queued', 'Running') NOT NULL,
      MODIFY finished_at DATETIME(3) NULL`);
  }
  console.log("Orbit database schema applied.");
} finally {
  await connection.end();
}
