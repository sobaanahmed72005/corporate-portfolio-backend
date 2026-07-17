import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { corsHeaders } from "@/lib/cors";

export function proxy(request: NextRequest) {
  const { pathname, method } = { pathname: request.nextUrl.pathname, method: request.method };

  // Only API routes exist in this project
  if (!pathname.startsWith("/api/")) {
    return NextResponse.json({ error: { message: "Not found." } }, { status: 404 });
  }

  // Allow preflight CORS
  if (method === "OPTIONS") {
    return NextResponse.next();
  }

  // Only POST is accepted on our API routes
  if (method !== "POST") {
    return NextResponse.json(
      { error: { message: "Method not allowed." } },
      { status: 405, headers: { Allow: "POST, OPTIONS" } },
    );
  }

  // Reject cross-site browser requests before they reach route logic. A
  // browser always sets Origin on a cross-origin POST; a same-origin request
  // (our own frontend) or a non-browser caller either sends the allowed
  // origin or omits the header entirely, so only a *present-but-mismatched*
  // Origin is blocked here. This closes the gap where the CORS headers only
  // stopped a foreign site's JS from *reading* the response while the
  // side effect (email send / CMS write) still fired.
  const origin = request.headers.get("origin");
  if (origin && origin !== env.CORS_CONFIG.ALLOWED_ORIGIN) {
    return NextResponse.json(
      { error: { message: "Request origin not allowed." } },
      { status: 403, headers: corsHeaders() },
    );
  }

  // Enforce Content-Type for POST requests
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json(
      { error: { message: "Content-Type must be application/json." } },
      { status: 415 },
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/:path*",
};