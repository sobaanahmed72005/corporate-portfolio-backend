import { NextResponse } from "next/server";
import { newsletterFormSchema } from "@/lib/validations/newsletter";
import { corsHeaders } from "@/lib/cors";
import { env } from "@/lib/env";
import { resend } from "@/lib/resend";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { readBodyWithLimit, PayloadTooLargeError } from "@/lib/read-body";

// Generous for an email address plus the honeypot field.
const MAX_BODY_BYTES = 2_000;

// Best-effort storage in Strapi. Uses a token scoped to create-only on
// newsletter-subscriber (never the frontend's read-only or a full-access
// token) — see corporate-portfolio-cms's Newsletter Subscriber content
// type. Logs and returns rather than throwing: a storage failure shouldn't
// block the response or the owner-notification email below.
async function storeSubscriber(email: string): Promise<void> {
  const { STRAPI_URL, STRAPI_NEWSLETTER_TOKEN } = env.CMS_CONFIG;
  if (!STRAPI_URL || !STRAPI_NEWSLETTER_TOKEN) {
    console.info("[newsletter] STRAPI_URL/STRAPI_NEWSLETTER_TOKEN not set — subscriber not stored:", email);
    return;
  }

  try {
    const res = await fetch(`${STRAPI_URL}/api/newsletter-subscribers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${STRAPI_NEWSLETTER_TOKEN}`,
      },
      body: JSON.stringify({ data: { email } }),
    });

    if (!res.ok) {
      // A duplicate signup (already subscribed) hits Strapi's unique
      // constraint and comes back as a 400 — expected, not a real failure.
      if (res.status === 400) {
        console.info(`[newsletter] subscriber already exists: ${email}`);
      } else {
        console.error(`[newsletter] failed to store subscriber (${res.status}): ${await res.text()}`);
      }
    }
  } catch (error) {
    console.error("[newsletter] failed to reach CMS to store subscriber:", error);
  }
}

// Best-effort owner notification. Also logs and returns rather than
// throwing, for the same reason as storeSubscriber above.
async function notifyOwner(email: string): Promise<void> {
  const toEmail = env.EMAIL_CONFIG.CONTACT_TO_EMAIL;
  if (!resend || !toEmail) {
    if (env.IS_PRODUCTION) {
      const missing = [
        !env.EMAIL_CONFIG.RESEND_API_KEY && "RESEND_API_KEY",
        !toEmail && "CONTACT_TO_EMAIL",
      ].filter((name): name is string => Boolean(name));
      console.error(`[newsletter] Missing required config in production: ${missing.join(", ")}`);
      return;
    }
    console.info("[newsletter] RESEND_API_KEY/CONTACT_TO_EMAIL not set — notification skipped:", { email });
    return;
  }

  try {
    await resend.emails.send({
      from: "Website Newsletter <onboarding@resend.dev>",
      to: toEmail,
      replyTo: email,
      subject: "New newsletter subscriber",
      text: `New newsletter subscription:\n${email}`,
    });
  } catch (error) {
    console.error("[newsletter] Failed to send notification email:", error);
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (isRateLimited(`newsletter:${ip}`)) {
    return NextResponse.json(
      { ok: false, error: { message: "Too many requests. Please wait a minute and try again." } },
      { status: 429, headers: { ...corsHeaders(), "Retry-After": "60" } },
    );
  }

  let raw: string;
  try {
    raw = await readBodyWithLimit(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json(
        { ok: false, error: { message: "Request body too large." } },
        { status: 413, headers: corsHeaders() },
      );
    }
    throw error;
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { ok: false, error: { message: "Invalid request body." } },
      { status: 400, headers: corsHeaders() },
    );
  }

  // Honeypot — see app/api/contact/route.ts for the full explanation.
  if (typeof body === "object" && body !== null && Boolean((body as { website?: unknown }).website)) {
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  }

  const parsed = newsletterFormSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400, headers: corsHeaders() },
    );
  }

  const { email } = parsed.data;

  // Both are independent, best-effort side effects — a visitor who submits
  // a valid email sees success even if one delivery channel is down;
  // failures are logged server-side (see each function) instead of
  // surfacing to the visitor or blocking on each other.
  await Promise.allSettled([storeSubscriber(email), notifyOwner(email)]);

  return NextResponse.json({ ok: true }, { headers: corsHeaders() });
}
