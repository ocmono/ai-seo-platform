import { io } from "next/cache";
import { createPool, type Pool, type PoolConnection } from "mysql2/promise";

const globalDatabase = globalThis as typeof globalThis & { orbitPool?: Pool };
type TimedPool = Pool & { orbitRequestTimed?: boolean };

// mysql2 stamps each pooled connection with Date.now(). Cache Components rejects that clock read while prerendering.
function allowCurrentTime(pool: Pool) {
  const timed = pool as TimedPool;
  if (timed.orbitRequestTimed) return pool;
  const execute = pool.execute.bind(pool);
  const query = pool.query.bind(pool);
  const getConnection = pool.getConnection.bind(pool);
  timed.execute = (async (...args: Parameters<Pool["execute"]>) => {
    await io();
    return execute(...args);
  }) as Pool["execute"];
  timed.query = (async (...args: Parameters<Pool["query"]>) => {
    await io();
    return query(...args);
  }) as Pool["query"];
  timed.getConnection = (async () => {
    await io();
    return getConnection();
  }) as Pool["getConnection"];
  timed.orbitRequestTimed = true;
  return pool;
}

export function database() {
  if (!process.env.MYSQL_PASSWORD) throw new Error("Set MYSQL_PASSWORD before starting Orbit.");
  return allowCurrentTime(globalDatabase.orbitPool ??= createPool({
    host: process.env.MYSQL_HOST ?? "127.0.0.1",
    port: Number(process.env.MYSQL_PORT ?? 3307),
    database: process.env.MYSQL_DATABASE ?? "orbit",
    user: process.env.MYSQL_USER ?? "orbit",
    password: process.env.MYSQL_PASSWORD,
    ssl: process.env.MYSQL_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    connectionLimit: 10,
    dateStrings: true,
  }));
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
