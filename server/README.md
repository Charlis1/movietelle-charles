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

| Variable                     | Default | Description                                                                 |
| ---------------------------- | ------- | --------------------------------------------------------------------------- |
| `PORT`                       | `3001`  | HTTP listen port                                                            |
| `CORS_ORIGIN`                | `http://localhost:3000` | Allowed client origin                                           |
| `DATABASE_URL`               | —       | Neon Postgres (from `neon deploy`)                                           |
| `NEON_AUTH_*`                | —       | From `neon deploy`; JWKS used to verify staff JWTs on admin routes           |
| `DEFAULT_ORGANIZATION_SLUG`   | `default` | Tenant used when `X-Organization-Slug` is absent                          |
| `PLATFORM_ADMIN_USER_IDS`     | —       | Comma-separated Auth user IDs allowed into every host workspace             |

See root [`README.md`](../README.md) and [`docs/PRODUCTION_AUTH.md`](../docs/PRODUCTION_AUTH.md) for Neon Auth and production defaults.

## HTTP surface (summary)

| Prefix                           | Purpose                                                              |
| -------------------------------- | -------------------------------------------------------------------- |
| `/api/guest/*`                   | Check-in context, registration, booking verify, checkout, ID upload  |
| `/api/public/booking/*`          | Public booking begin, payment, confirmation                          |
| `/api/public/*`                  | Public marketplace catalog, host storefront, and stay search         |
| `/api/snapshot`                  | Admin read model, scoped by organization (Postgres rows only)        |
| `/api/admin/lists/*`             | Paginated reservations, guests, payments                             |
| `/api/admin/marketplace/*`       | Host marketplace listing create/resubmit workflow                    |
| `/api/admin/organizations/*`     | Organization listing and detail                                     |
| `/api/admin/organization/*`      | Organization profile, members, and invites                           |
| `/api/admin/memberships/*`       | Host memberships / workspace switching                              |
| `/api/admin/staff-profile/*`     | Signed-in staff profile                                              |
| `/api/admin/realtime/*`          | Neon Realtime admin queue sealing                                   |
| `/api/admin/*`                   | Property listing, resource CRUD, `PATCH` reservations (stay edits)   |
| `/api/staff/reservations/*`      | Desk lifecycle, ID download, approve/reject/release                  |
| `/api/neon/*`                    | Config and service smoke tests                                       |
| `/health`                        | Liveness probe                                                       |

Admin routes require a staff Bearer JWT and an organization membership (a
platform admin can access any organization). Neon IaC lives in `neon.ts`; run
`neon deploy` only from `server/`.
