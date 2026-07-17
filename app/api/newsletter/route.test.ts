import { describe, expect, it, vi, beforeEach } from "vitest";
import { POST, OPTIONS } from "./route";

// Each test uses its own fake IP so the shared in-memory rate limiter
// doesn't let one test's requests count against another's.
let ipCounter = 0;
function freshIp() {
  ipCounter += 1;
  return `198.51.100.${ipCounter}`;
}

function postRequest(body: unknown, ip: string, rawBody?: string) {
  return new Request("http://localhost:4000/api/newsletter", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: rawBody ?? JSON.stringify(body),
  });
}

describe("POST /api/newsletter", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("accepts a valid email (no Resend/Strapi configured — both skipped, still ok:true)", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await POST(postRequest({ email: "subscriber@example.com" }, freshIp()));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    // Both best-effort side effects should have logged "not configured".
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("STRAPI_URL/STRAPI_NEWSLETTER_TOKEN not set"),
      "subscriber@example.com",
    );
  });

  it("rejects an invalid email with 400", async () => {
    const res = await POST(postRequest({ email: "not-an-email" }, freshIp()));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
  });

  it("silently drops a honeypot-tripped submission without attempting storage", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await POST(
      postRequest({ email: "bot@example.com", website: "http://spam.example" }, freshIp()),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(infoSpy).not.toHaveBeenCalled();
  });

  it("returns a clean 400 on malformed JSON instead of throwing", async () => {
    const res = await POST(postRequest(undefined, freshIp(), "not valid json{{{"));
    expect(res.status).toBe(400);
  });

  it("rejects an oversized payload with 413", async () => {
    const huge = JSON.stringify({ email: "x".repeat(5000) + "@example.com" });
    const res = await POST(postRequest(undefined, freshIp(), huge));
    expect(res.status).toBe(413);
  });

  it("rate-limits after 5 requests from the same IP, independently of /api/contact", async () => {
    const ip = freshIp();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await POST(postRequest({ email: `test${i}@example.com` }, ip));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
  });

  it("still responds ok:true with no leaked env var names when misconfigured in production", async () => {
    // notifyOwner is a best-effort side effect (Promise.allSettled) whose
    // outcome never reaches the HTTP response, but this locks that
    // guarantee in as a regression test — see the sibling issue fixed in
    // /api/contact, where the missing-config detail *did* leak into the
    // response body.
    vi.resetModules();
    vi.doMock("@/lib/env", () => ({
      env: {
        IS_PRODUCTION: true,
        CORS_CONFIG: { ALLOWED_ORIGIN: "http://localhost:3000" },
        RATE_LIMIT_TRUSTED_PROXY_HOPS: 1,
        EMAIL_CONFIG: {
          RESEND_API_KEY: undefined,
          CONTACT_TO_EMAIL: undefined,
          FROM_ADDRESS: "Website <onboarding@resend.dev>",
        },
        CMS_CONFIG: { STRAPI_URL: undefined, STRAPI_NEWSLETTER_TOKEN: undefined },
      },
    }));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { POST: prodPost } = await import("./route");
      const res = await prodPost(postRequest({ email: "subscriber@example.com" }, freshIp()));
      expect(res.status).toBe(200);

      const bodyText = JSON.stringify(await res.json());
      expect(bodyText).not.toContain("RESEND_API_KEY");
      expect(bodyText).not.toContain("CONTACT_TO_EMAIL");

      // The specific missing vars should still reach server-side logs.
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("RESEND_API_KEY"));
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("CONTACT_TO_EMAIL"));
    } finally {
      vi.doUnmock("@/lib/env");
      vi.resetModules();
    }
  });
});

describe("OPTIONS /api/newsletter", () => {
  it("returns 204 with CORS headers for the preflight request", async () => {
    const res = await OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });
});