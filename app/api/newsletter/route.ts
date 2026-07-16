import { NextResponse } from "next/server";
import { newsletterFormSchema } from "@/lib/validations/newsletter";
import { corsHeaders } from "@/lib/cors";
import { env } from "@/lib/env";
import { resend } from "@/lib/resend";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { readBodyWithLimit, PayloadTooLargeError } from "@/lib/read-body";

// Generous for an email address plus the honeypot field.
const MAX_BODY_BYTES = 2_000;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (isRateLimited(`newsletter:${ip}`)) {
    return NextResponse.json(
      { ok: false, error: { message: "Too many requests. Please wait a minute and try again." } },
      { status: 429, headers: corsHeaders() },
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
  const toEmail = env.EMAIL_CONFIG.CONTACT_TO_EMAIL;

  // There's no subscriber list/storage in this project yet — this notifies
  // the site owner of each new subscriber by email, the same way a contact
  // form submission does, so they can add it to whatever mailing tool they
  // use. If subscriber volume grows, swap this for a real list provider
  // (Resend Audiences, Mailchimp, etc.) instead of manual notifications.
  if (!resend || !toEmail) {
    if (env.IS_PRODUCTION) {
      const missing = [
        !env.EMAIL_CONFIG.RESEND_API_KEY && "RESEND_API_KEY",
        !toEmail && "CONTACT_TO_EMAIL",
      ].filter((name): name is string => Boolean(name));
      console.error(`[newsletter] Missing required config in production: ${missing.join(", ")}`);
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "EMAIL_NOT_CONFIGURED",
            message: `Email service not configured: missing ${missing.join(", ")}`,
          },
        },
        { status: 500, headers: corsHeaders() },
      );
    }

    console.info("[newsletter] RESEND_API_KEY/CONTACT_TO_EMAIL not set — subscription logged only:", { email });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  }

  try {
    await resend.emails.send({
      from: "Website Newsletter <onboarding@resend.dev>",
      to: toEmail,
      replyTo: email,
      subject: "New newsletter subscriber",
      text: `New newsletter subscription:\n${email}`,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  } catch (error) {
    console.error("[newsletter] Failed to send notification email:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to process subscription" },
      { status: 502, headers: corsHeaders() },
    );
  }
}
