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

// Reverse proxies APPEND the real client IP as they forward a request, so
// the entry closest to us (the last one) is the one our own infrastructure
// added and can trust — the first entry is whatever the original client
// sent and is trivially spoofable (confirmed: a raw request with a fake
// X-Forwarded-For sailed straight through the old first-entry logic).
// Railway specifically appends the real connecting IP to the end of the
// chain rather than stripping/replacing client-supplied values, so this
// matches this project's planned host. If this ever moves to a different
// host, or a header sent directly through a load balancer without a proxy
// in front, verify actual header values in production logs before trusting
// this blindly — "last entry" is only correct behind exactly one proxy hop
// that appends rather than prepends.
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const hops = forwardedFor.split(",").map((ip) => ip.trim());
    return hops[hops.length - 1] || "unknown";
  }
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
