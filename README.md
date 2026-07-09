# Corporate Portfolio API

Standalone backend for the [corporate-portfolio](../corporate-portfolio)
frontend, kept in its own repo/deployment so frontend and backend can be
built, deployed, and scaled independently. Currently handles two endpoints:
contact form submissions and newsletter signups.

## Quick start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Runs on [http://localhost:4000](http://localhost:4000) (the frontend runs on
`:3000` — see `ALLOWED_ORIGIN` below).

## Scripts

```bash
npm run dev         # local dev server, port 4000
npm run build       # production build
npm run lint        # ESLint
npm run typecheck   # TypeScript check
npm run test        # Vitest
npm run format      # Prettier
```

## Endpoints

Route paths are centralized in `lib/endpoints.ts` (`ENDPOINTS.CONTACT`, etc.) —
add new paths there rather than hardcoding strings elsewhere.

### `POST /api/contact`

Validates and forwards a contact form submission (see
`lib/validations/contact.ts` for the schema — kept as a duplicate of the
frontend's copy since the two are separate repos; the frontend validates for
instant UX feedback, this route re-validates as the source of truth). Sends
an email via [Resend](https://resend.com) if `RESEND_API_KEY` and
`CONTACT_TO_EMAIL` are set; otherwise logs the submission to the console so
the endpoint works end-to-end in local dev without an email provider.

### `POST /api/newsletter`

Validates and forwards a newsletter signup (see
`lib/validations/newsletter.ts` for the schema — single `email` field). Same
Resend-or-log-in-dev behavior as `/api/contact`.

## CORS

This API is called cross-origin from the frontend, so every response
includes CORS headers (see `lib/cors.ts`). Set `ALLOWED_ORIGIN` to the
frontend's exact deployed origin in production.

## Environment variables

See `.env.example`:

- `ALLOWED_ORIGIN` — the frontend's origin, for CORS.
- `RESEND_API_KEY` — optional in dev, required in production.
- `CONTACT_TO_EMAIL` — destination address for contact form emails.

## Deployment

Deploy separately from the frontend (e.g. its own Vercel project). Point the
frontend's `NEXT_PUBLIC_API_URL` at this service's deployed URL, and set this
service's `ALLOWED_ORIGIN` to the frontend's deployed URL.