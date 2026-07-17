import { z } from "zod";

/**
 * Authoritative copy — the frontend's lib/validations/newsletter.ts
 * mirrors this for instant client-side feedback, but this repo re-validates
 * server-side as the source of truth (never trust the client).
 */
export const newsletterFormSchema = z.object({
  // 254 is RFC 5321's max total email length — .email() alone doesn't cap
  // length, so without this an absurdly long "local-part@example.com" still
  // passes format validation.
  email: z.string().trim().email("Please enter a valid email address.").max(254),
});

export type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;
