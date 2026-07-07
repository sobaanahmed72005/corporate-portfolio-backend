/**
 * This API is called cross-origin from the corporate-portfolio frontend
 * (a separate repo/deployment), so every response needs CORS headers.
 * ALLOWED_ORIGIN should be the frontend's exact origin in production.
 */
const allowedOrigin = process.env.ALLOWED_ORIGIN ?? "http://localhost:3000";

export function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}