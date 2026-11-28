import { createPool, type Pool, type PoolConnection } from "mysql2/promise";

const globalDatabase = globalThis as typeof globalThis & { orbitPool?: Pool };

export function database() {
  if (!process.env.MYSQL_PASSWORD) throw new Error("Set MYSQL_PASSWORD before starting Orbit.");
  return globalDatabase.orbitPool ??= createPool({
    host: process.env.MYSQL_HOST ?? "127.0.0.1",
    port: Number(process.env.MYSQL_PORT ?? 3307),
    database: process.env.MYSQL_DATABASE ?? "orbit",
    user: process.env.MYSQL_USER ?? "orbit",
    password: process.env.MYSQL_PASSWORD,
    ssl: process.env.MYSQL_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    connectionLimit: 10,
    dateStrings: true,
  });
}

export async function transaction<T>(run: (connection: PoolConnection) => Promise<T>) {
  const connection = await database().getConnection();
  try {
    await connection.beginTransaction();
    const result = await run(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
