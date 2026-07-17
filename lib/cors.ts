import { env } from "@/lib/env";

export function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": env.CORS_CONFIG.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}