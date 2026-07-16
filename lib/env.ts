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
  EMAIL_CONFIG: {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL,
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
