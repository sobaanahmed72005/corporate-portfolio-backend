import { z } from "zod";

/**
 * Authoritative copy — the frontend's lib/validations/newsletter.ts
 * mirrors this for instant client-side feedback, but this repo re-validates
 * server-side as the source of truth (never trust the client).
 */
export const newsletterFormSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;
