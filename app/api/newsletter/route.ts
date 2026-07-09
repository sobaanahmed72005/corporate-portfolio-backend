import { NextResponse } from "next/server";
import { newsletterFormSchema } from "@/lib/validations/newsletter";
import { corsHeaders } from "@/lib/cors";
import { env } from "@/lib/env";
import { resend } from "@/lib/resend";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = newsletterFormSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400, headers: corsHeaders() },
    );
  }

  const { email } = parsed.data;
  const toEmail = env.EMAIL_CONFIG.CONTACT_TO_EMAIL;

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

    // Dev-only shortcut: without an API key/destination configured, log the
    // signup instead of failing — lets the API work end-to-end locally
    // before an email provider is wired up.
    console.info("[newsletter] RESEND_API_KEY/CONTACT_TO_EMAIL not set — signup logged only:", {
      email,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  }

  try {
    await resend.emails.send({
      from: "Website Newsletter <onboarding@resend.dev>",
      to: toEmail,
      replyTo: email,
      subject: "New newsletter signup",
      text: `New newsletter signup:\n${email}`,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  } catch (error) {
    console.error("[newsletter] Failed to send email:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to record signup" },
      { status: 502, headers: corsHeaders() },
    );
  }
}
