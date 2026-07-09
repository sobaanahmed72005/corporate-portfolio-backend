/**
 * Single source of truth for this API's route paths. Next.js still requires
 * each handler to live at `app/api/<path>/route.ts` (file-based routing), but
 * every reference to a path elsewhere — README, tests, the frontend client —
 * should read from here instead of hardcoding the string.
 */
export const ENDPOINTS = {
  CONTACT: "/api/contact",
  NEWSLETTER: "/api/newsletter",
} as const;
