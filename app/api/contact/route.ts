import { NextResponse } from "next/server";
import { Resend } from "resend";
import { contactFormSchema } from "@/lib/validations/contact";
import { corsHeaders } from "@/lib/cors";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = contactFormSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.flatten() },
      { status: 400, headers: corsHeaders() },
    );
  }

  const { name, email, phone, subject, message } = parsed.data;
  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.CONTACT_TO_EMAIL;

  // Without an API key/destination configured, log the submission instead of
  // failing the request — lets the API work end-to-end in local/dev before
  // an email provider is wired up. Set both in production (see .env.example).
  if (!apiKey || !toEmail) {
    console.info("[contact] RESEND_API_KEY/CONTACT_TO_EMAIL not set — submission logged only:", {
      name,
      email,
      phone,
      subject,
      message,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  }

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from: "Website Contact Form <onboarding@resend.dev>",
      to: toEmail,
      replyTo: email,
      subject: subject
        ? `New contact form submission: ${subject}`
        : `New contact form submission from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone || "N/A"}\nSubject: ${subject || "General Inquiry"}\n\nMessage:\n${message}`,
    });
    return NextResponse.json({ ok: true }, { headers: corsHeaders() });
  } catch (error) {
    console.error("[contact] Failed to send email:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to send message" },
      { status: 502, headers: corsHeaders() },
    );
  }
}