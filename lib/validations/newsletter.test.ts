import { describe, expect, it } from "vitest";
import { newsletterFormSchema } from "./newsletter";

describe("newsletterFormSchema", () => {
  it("accepts a valid email", () => {
    const result = newsletterFormSchema.safeParse({ email: "ali@example.com" });
    expect(result.success).toBe(true);
  });

  it("trims surrounding whitespace", () => {
    const result = newsletterFormSchema.safeParse({ email: "  ali@example.com  " });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid email", () => {
    const result = newsletterFormSchema.safeParse({ email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("rejects a missing email", () => {
    const result = newsletterFormSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
