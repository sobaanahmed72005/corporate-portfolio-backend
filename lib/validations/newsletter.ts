import { z } from "zod";

export const newsletterFormSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export type NewsletterFormValues = z.infer<typeof newsletterFormSchema>;
