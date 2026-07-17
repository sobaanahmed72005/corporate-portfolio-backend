/**
 * Single source of truth for environment variables. Add new vars here
 * instead of reading `process.env` directly elsewhere in the codebase.
 */
export class MissingEnvError extends Error {
  constructor(public readonly variable: string) {
    super(`Missing required environment variable: ${variable}`);
    this.name = "MissingEnvError";
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new MissingEnvError(name);
  }
  return value;
}

export const env = {
  IS_PRODUCTION: process.env.NODE_ENV === "production",
  CORS_CONFIG: {
    ALLOWED_ORIGIN: requireEnv("ALLOWED_ORIGIN"),
  },
  // Number of reverse-proxy hops in front of this app that append the real
  // client IP to X-Forwarded-For (e.g. 1 on Railway's default setup). Used
  // by lib/rate-limit.ts to pick the trustworthy entry instead of blindly
  // trusting the last one — adjust if the deployment topology changes.
  RATE_LIMIT_TRUSTED_PROXY_HOPS: (() => {
    const raw = process.env.RATE_LIMIT_TRUSTED_PROXY_HOPS;
    const parsed = raw ? Number.parseInt(raw, 10) : 1;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  })(),
  EMAIL_CONFIG: {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL,
    // Falls back to Resend's shared sandbox domain so the app still runs
    // out of the box, but that domain hurts deliverability in production —
    // set a verified sending domain via this env var before going live.
    FROM_ADDRESS: process.env.EMAIL_FROM_ADDRESS || "Website <onboarding@resend.dev>",
  },
  // Optional — without these, newsletter signups still work (still emailed
  // to CONTACT_TO_EMAIL) but aren't stored anywhere. Token is scoped to
  // create-only on the newsletter-subscriber content type; never the
  // frontend's read-only token or a full-access one.
  CMS_CONFIG: {
    STRAPI_URL: process.env.STRAPI_URL,
    STRAPI_NEWSLETTER_TOKEN: process.env.STRAPI_NEWSLETTER_TOKEN,
  },
} as const;
