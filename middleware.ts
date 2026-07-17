import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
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