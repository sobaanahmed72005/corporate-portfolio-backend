import { Resend } from "resend";
import { env } from "@/lib/env";

/**
 * Single shared Resend client. Node caches modules, so every importer gets
 * this same instance instead of constructing a new one per file.
 * Null when RESEND_API_KEY isn't set (local dev without email configured).
 */
export const resend = env.EMAIL_CONFIG.RESEND_API_KEY
  ? new Resend(env.EMAIL_CONFIG.RESEND_API_KEY)
  : null;
