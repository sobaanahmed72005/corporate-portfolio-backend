/**
 * This API is called cross-origin from the corporate-portfolio frontend
 * (a separate repo/deployment), so every response needs CORS headers.
 * ALLOWED_ORIGIN should be the frontend's exact origin in production.
 */
import { env } from "@/lib/env";

export function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": env.CORS_CONFIG.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}