# Server

Express + TypeScript API for Movietelle. Runs on port **3001** by default;
the Next.js client uses **3000**.

## Scripts

- `npm run dev` — run the server with hot reload (`tsx watch`)
- `npm run build` — compile TypeScript to `dist/`
- `npm start` — run the compiled server (`node dist/src/index.js`)
- `npm run typecheck` — type-check without emitting files
- `npm run lint` / `npm run format` — lint with oxlint / format with Biome

## Configuration

Copy `.env.example` to `.env.local`. After `neon deploy` from this directory,
Neon writes branch credentials into `.env.local` (never commit it).

| Variable                  | Default                           | Description                                                            |
| ------------------------- | --------------------------------- | ---------------------------------------------------------------------- |
| `PORT`                    | `3001`                            | HTTP listen port                                                       |
| `CORS_ORIGIN`             | `http://localhost:3000`           | Allowed client origin                                                  |
| `DATABASE_URL`            | —                                 | Neon Postgres (from `neon deploy`)                                     |
| `NEON_AUTH_*`             | —                                 | From `neon deploy`; JWKS used to verify staff JWTs on admin routes     |
| `PLATFORM_ADMIN_USER_IDS` | —                                 | Comma-separated Auth user IDs allowed to use the platform listing desk |
| `TTLOCK_API_BASE_URL`     | `https://euapi.ttlock.com`        | TTLock Cloud API base URL (optional)                                   |
| `TTLOCK_CLIENT_ID`        | —                                 | TTLock app client ID                                                   |
| `TTLOCK_CLIENT_SECRET`    | —                                 | TTLock app client secret                                               |
| `TTLOCK_USERNAME`         | —                                 | TTLock account username                                                |
| `TTLOCK_PASSWORD_MD5`     | —                                 | MD5-hashed TTLock account password                                     |
| `HITPAY_API_BASE_URL`     | `https://api.sandbox.hit-pay.com` | HitPay API base URL (optional)                                         |
| `HITPAY_API_KEY`          | —                                 | HitPay API key                                                         |
| `HITPAY_WEBHOOK_SALT`     | —                                 | HitPay webhook HMAC-SHA256 salt                                        |

See root [`README.md`](../README.md) and [`docs/PRODUCTION_AUTH.md`](../docs/PRODUCTION_AUTH.md) for Neon Auth and production defaults.

## HTTP surface (summary)

| Prefix                       | Purpose                                                             |
| ---------------------------- | ------------------------------------------------------------------- |
| `/api/guest/*`               | Check-in context, registration, booking verify, checkout, ID upload |
| `/api/public/booking/*`      | Public booking begin, payment, confirmation                         |
| `/api/public/hitpay/*`       | HitPay payment requests (`gcash`, `qrph`) and webhook verification  |
| `/api/public/*`              | Public marketplace catalog and stay search                          |
| `/api/snapshot`              | Admin read model, scoped by organization (Postgres rows only)       |
| `/api/admin/lists/*`         | Paginated reservations, guests, payments                            |
| `/api/admin/marketplace/*`   | Host marketplace listing create/resubmit workflow                   |
| `/api/admin/organizations/*` | Organization listing and detail                                     |
| `/api/admin/organization/*`  | Organization profile, members, and invites                          |
| `/api/admin/memberships/*`   | Host memberships / workspace switching                              |
| `/api/admin/staff-profile/*` | Signed-in staff profile                                             |
| `/api/admin/realtime/*`      | Neon Realtime admin queue sealing                                   |
| `/api/admin/*`               | Property listing, resource CRUD, `PATCH` reservations (stay edits)  |
| `/api/staff/reservations/*`  | Desk lifecycle, ID download, approve/reject/release                 |
| `/api/neon/*`                | Config (admin JWT) and smoke tests (platform admin JWT)             |
| `/health`                    | Liveness probe                                                      |

Admin routes require a staff Bearer JWT and an organization membership (a
platform admin can access any organization). Neon IaC lives in `neon.ts`; run
`neon deploy` only from `server/`.

## Integrations

- **TTLock** (`src/integrations/ttlock/`): Smart lock integration for
  generating time-bound passcodes and managing lock access (`client.ts`,
  `validity.ts`). Configured via `TTLOCK_*` env vars.
- **HitPay** (`src/integrations/hitpay/`, `src/routes/public-hitpay.ts`):
  Payment request creation for `gcash` and `qrph` and HMAC-SHA256 webhook
  signature verification (`verifyHitpayWebhookSignature`). Configured via
  `HITPAY_*` env vars; returns `503` when unconfigured.
