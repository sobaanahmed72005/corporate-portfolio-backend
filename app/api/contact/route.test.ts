import { describe, expect, it, vi, beforeEach } from "vitest";
import { POST, OPTIONS } from "./route";

// Each test uses its own fake IP so the shared in-memory rate limiter
// doesn't let one test's requests count against another's — otherwise
// test order would affect results.
let ipCounter = 0;
function freshIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

function postRequest(body: unknown, ip: string, rawBody?: string) {
  return new Request("http://localhost:4000/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: rawBody ?? JSON.stringify(body),
  });
}

const validPayload = {
  name: "Ali Raza",
  email: "ali@example.com",
  message: "I'd like a quote for a CCTV installation at my shop.",
};

describe("POST /api/contact", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("accepts a valid submission (dev log-only path, no Resend configured)", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await POST(postRequest(validPayload, freshIp()));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true });
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("submission logged only"),
      expect.objectContaining({ email: "ali@example.com" }),
    );
  });

  it("rejects an invalid submission with 400", async () => {
    const res = await POST(postRequest({ ...validPayload, email: "not-an-email" }, freshIp()));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
  });

  it("silently drops a honeypot-tripped submission without logging it", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await POST(postRequest({ ...validPayload, website: "http://spam.example" }, freshIp()));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true });
    expect(infoSpy).not.toHaveBeenCalled();
  });

  it("returns a clean 400 on malformed JSON instead of throwing", async () => {
    const res = await POST(postRequest(undefined, freshIp(), "not valid json{{{"));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
  });

  it("rejects an oversized payload with 413 before fully parsing it", async () => {
    const huge = JSON.stringify({ ...validPayload, message: "x".repeat(30_000) });
    const res = await POST(postRequest(undefined, freshIp(), huge));
    expect(res.status).toBe(413);
  });

  it("strips line breaks from the name before it would reach an email subject", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    await POST(postRequest({ ...validPayload, name: "Evil\r\nBcc: attacker@evil.com" }, freshIp()));
    const loggedName = infoSpy.mock.calls[0]?.[1]?.name;
    expect(loggedName).toBe("Evil Bcc: attacker@evil.com");
  });

  it("rate-limits after 5 requests from the same IP within the window", async () => {
    const ip = freshIp();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await POST(postRequest(validPayload, ip));
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
  });

  it("does not rate-limit a different IP even after another IP is limited", async () => {
    const limitedIp = freshIp();
    for (let i = 0; i < 5; i++) await POST(postRequest(validPayload, limitedIp));
    const limitedRes = await POST(postRequest(validPayload, limitedIp));
    expect(limitedRes.status).toBe(429);

    const otherIp = freshIp();
    const otherRes = await POST(postRequest(validPayload, otherIp));
    expect(otherRes.status).toBe(200);
  });

  it("returns a generic 500 without leaking missing env var names when misconfigured in production", async () => {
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
      const res = await prodPost(postRequest(validPayload, freshIp()));
      expect(res.status).toBe(500);

      const bodyText = JSON.stringify(await res.json());
      expect(bodyText).not.toContain("RESEND_API_KEY");
      expect(bodyText).not.toContain("CONTACT_TO_EMAIL");
      expect(bodyText).toContain("Something went wrong");

      // The specific missing vars should still reach server-side logs.
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("RESEND_API_KEY"));
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("CONTACT_TO_EMAIL"));
    } finally {
      vi.doUnmock("@/lib/env");
      vi.resetModules();
    }
  });
});

describe("OPTIONS /api/contact", () => {
  it("returns 204 with CORS headers for the preflight request", async () => {
    const res = await OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });
});