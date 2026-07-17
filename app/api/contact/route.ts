import { NextResponse } from "next/server";
import { contactFormSchema } from "@/lib/validations/contact";
import { corsHeaders } from "@/lib/cors";
import { env } from "@/lib/env";
import { resend } from "@/lib/resend";
import { getClientIp, isRateLimited } from "@/lib/rate-limit";
import { readBodyWithLimit, PayloadTooLargeError } from "@/lib/read-body";

// Generous for name/email/phone/subject + a 2000-character message.
const MAX_BODY_BYTES = 20_000;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (isRateLimited(`contact:${ip}`)) {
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

  // Honeypot: a hidden field real visitors never see or fill (the frontend
  // form keeps it empty and visually hidden). Bots that fill every field
  // trip this; we return the same success response a real submission gets,
  // without sending an email, so scrapers get no signal they were caught.
  if (typeof body === "object" && body !== null && Boolean((body as { website?: unknown }).website)) {
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  }

  const parsed = contactFormSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400, headers: corsHeaders() },
    );
  }

  const { name, email, phone, subject, message } = parsed.data;
  // Strip line breaks before this reaches an email subject line — cheap
  // defense-in-depth even though Resend's structured API (not raw SMTP
  // headers built by this code) already prevents true header injection.
  const safeName = name.replace(/[\r\n]+/g, " ").trim();
  const toEmail = env.EMAIL_CONFIG.CONTACT_TO_EMAIL;

  if (!resend || !toEmail) {
    if (env.IS_PRODUCTION) {
      const missing = [
        !env.EMAIL_CONFIG.RESEND_API_KEY && "RESEND_API_KEY",
        !toEmail && "CONTACT_TO_EMAIL",
      ].filter((name): name is string => Boolean(name));
      console.error(`[contact] Missing required config in production: ${missing.join(", ")}`);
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

    // Dev-only shortcut: without an API key/destination configured, log the
    // submission instead of failing — lets the API work end-to-end locally
    // before an email provider is wired up.
    console.info("[contact] RESEND_API_KEY/CONTACT_TO_EMAIL not set — submission logged only:", {
      name: safeName,
      email,
      phone,
      subject,
      message,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  }

  try {
    await resend.emails.send({
      from: "Website Contact Form <onboarding@resend.dev>",
      to: toEmail,
      replyTo: email,
      subject: subject
        ? `New contact form submission: ${subject}`
        : `New contact form submission from ${safeName}`,
      text: `Name: ${safeName}\nEmail: ${email}\nPhone: ${phone}\nSubject: ${subject}\n\nMessage:\n${message}`,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  } catch (error) {
    console.error("[contact] Failed to send email:", error);
    return NextResponse.json(
      { ok: false, error: { message: "Failed to send message." } },
      { status: 502, headers: corsHeaders() },
    );
  }
}