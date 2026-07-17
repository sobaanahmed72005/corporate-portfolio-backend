import { env } from "./env";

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

// This limiter's counts are only correct within a single Node process. Warn
// loudly at boot if the platform's own concurrency knobs suggest more than
// one instance/worker will run, since that silently defeats the limit
// (each instance gets its own independent counters).
(() => {
  const concurrencyHints = ["WEB_CONCURRENCY", "INSTANCE_COUNT", "RAILWAY_REPLICA_COUNT"];
  for (const name of concurrencyHints) {
    const raw = process.env[name];
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    if (Number.isFinite(parsed) && parsed > 1) {
      console.warn(
        `[rate-limit] ${name}=${raw} suggests multiple instances/workers. ` +
          "This rate limiter keeps counts in-memory per process, so limits " +
          "will be effectively multiplied by the instance count. Replace " +
          "with a shared store (Redis/Upstash) before scaling horizontally.",
      );
    }
  }
})();

const IPV4_RE = /^(\d{1,3}\.){3}\d{1,3}$/;
const IPV6_RE = /^[0-9a-fA-F:]+$/;

function isPlausibleIp(candidate: string): boolean {
  return IPV4_RE.test(candidate) || (candidate.includes(":") && IPV6_RE.test(candidate));
}

// Sweep expired buckets periodically so memory doesn't grow unbounded.
setInterval(() => {
  const now = Date.now();
  buckets.forEach((bucket, key) => {
    if (now > bucket.resetAt) buckets.delete(key);
  });
}, 5 * 60_000).unref();

// Reverse proxies APPEND the real client IP as they forward a request, so
// the entry closest to us is the one our own infrastructure added and can
// trust — entries before that are whatever the client sent and are
// trivially spoofable (confirmed: a raw request with a fake
// X-Forwarded-For sailed straight through the old first-entry logic).
// RATE_LIMIT_TRUSTED_PROXY_HOPS (lib/env.ts) controls how many trusted hops
// sit in front of this app — default 1, matching Railway's default setup of
// appending the real connecting IP to the end of the chain rather than
// stripping/replacing client-supplied values. If this ever moves to a
// different host or gains an extra proxy/CDN hop, update that env var
// rather than trusting a hardcoded position blindly.
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const hops = forwardedFor.split(",").map((ip) => ip.trim());
    const trustedIndex = hops.length - env.RATE_LIMIT_TRUSTED_PROXY_HOPS;
    const candidate = hops[Math.max(trustedIndex, 0)];
    if (candidate && isPlausibleIp(candidate)) return candidate;
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp && isPlausibleIp(realIp)) return realIp;
  return "unknown";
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
