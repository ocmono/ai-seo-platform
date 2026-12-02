import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import mysql from "mysql2/promise";

if (!process.env.MYSQL_PASSWORD) {
  throw new Error("Set MYSQL_PASSWORD in .env.local before granting platform administration.");
}

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error("Usage: npm run platform:grant-admin -- user@example.com");
}

const connection = await mysql.createConnection({
  host: process.env.MYSQL_HOST ?? "127.0.0.1",
  port: Number(process.env.MYSQL_PORT ?? 3307),
  database: process.env.MYSQL_DATABASE ?? "orbit",
  user: process.env.MYSQL_USER ?? "orbit",
  password: process.env.MYSQL_PASSWORD,
  ssl: process.env.MYSQL_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});

try {
  const [users] = await connection.execute(
    "SELECT id, name, email FROM users WHERE email = ?",
    [email],
  );
  const user = users[0];
  if (!user) throw new Error(`No account exists for ${email}. Create the account first, then run this command again.`);

  const prompt = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await prompt.question(
      `Grant Platform Admin access to ${user.name} <${user.email}>? Type GRANT to continue: `,
    );
    if (answer !== "GRANT") {
      console.log("No changes made.");
      process.exitCode = 1;
    } else {
      await connection.execute("INSERT IGNORE INTO platform_admins (user_id) VALUES (?)", [user.id]);
      console.log(`${user.email} now has Platform Admin access. Sign out and back in, then open /platform/dashboard.`);
    }
  } finally {
    prompt.close();
  }
} finally {
  await connection.end();
}
