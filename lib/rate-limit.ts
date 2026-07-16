/**
 * Small in-memory fixed-window rate limiter, keyed by client IP. No
 * external dependency needed at this project's traffic scale — this repo
 * runs as a persistent Node server (`next start`), not stateless serverless
 * functions, so in-memory state survives between requests. If this ever
 * moves to a multi-instance or serverless deployment, swap the Map for a
 * shared store (e.g. Redis/Upstash) so counts stay consistent.
 */
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

// Sweep expired buckets periodically so memory doesn't grow unbounded.
setInterval(() => {
  const now = Date.now();
  buckets.forEach((bucket, key) => {
    if (now > bucket.resetAt) buckets.delete(key);
  });
}, 5 * 60_000).unref();

export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export function isRateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }

  if (bucket.count >= MAX_REQUESTS) {
    return true;
  }

  bucket.count += 1;
  return false;
}
