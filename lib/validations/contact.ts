import { z } from "zod";

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(100),
  // 254 is RFC 5321's max total email length — .email() alone doesn't cap
  // length, so without this an absurdly long "local-part@example.com" still
  // passes format validation.
  email: z.string().trim().email("Please enter a valid email address.").max(254),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number.")
    .max(20)
    .optional()
    .or(z.literal(""))
    .default(""),
  subject: z.string().trim().max(100).optional().or(z.literal("")).default(""),
  message: z
    .string()
    .trim()
    .min(10, "Message must be at least 10 characters.")
    .max(2000, "Message must be under 2000 characters."),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;