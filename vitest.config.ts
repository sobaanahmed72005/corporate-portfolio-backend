import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    // ALLOWED_ORIGIN has no dev-default in lib/env.ts (unlike the CMS/site
    // URLs) — it's always required, so route handler tests need a value.
    // RESEND_API_KEY/CONTACT_TO_EMAIL/STRAPI_* are deliberately left unset
    // so tests exercise the real "not configured" fallback paths.
    env: {
      ALLOWED_ORIGIN: "http://localhost:3000",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});