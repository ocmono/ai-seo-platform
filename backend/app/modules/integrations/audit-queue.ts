import Redis from "ioredis";

export const auditQueue = "orbit:seo-audit:wake";
const workerHeartbeat = "orbit:seo-audit:worker-heartbeat";

export function auditRedis() {
  return new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", {
    lazyConnect: true, connectTimeout: 750, commandTimeout: 3500, retryStrategy: () => null,
  });
}

export async function publishAuditWorkerHeartbeat() {
  const redis = auditRedis();
  try {
    await redis.set(workerHeartbeat, "online", "EX", 25);
  } catch {
    // Redis is optional for processing the MySQL queue.
  } finally {
    redis.disconnect();
  }
}

export async function auditWorkerStatus(): Promise<"Online" | "Offline" | "Unavailable"> {
  const redis = auditRedis();
  try {
    return await redis.exists(workerHeartbeat) ? "Online" : "Offline";
  } catch {
    return "Unavailable";
  } finally {
    redis.disconnect();
  }
}

export async function wakeAuditWorker() {
  const redis = auditRedis();
  try {
    await redis.multi().lpush(auditQueue, "ready").ltrim(auditQueue, 0, 0).exec();
  } catch {
    // The worker also checks MySQL when no notification arrives.
  } finally {
    redis.disconnect();
  }
}
