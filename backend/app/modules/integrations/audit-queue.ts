import Redis from "ioredis";

export const auditQueue = "orbit:seo-audit:wake";

export function auditRedis() {
  return new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", {
    lazyConnect: true, connectTimeout: 750, commandTimeout: 3500, retryStrategy: () => null,
  });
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
