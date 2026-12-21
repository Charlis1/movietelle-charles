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

| Variable       | Default | Description                                                        |
| -------------- | ------- | ------------------------------------------------------------------ |
| `PORT`         | `3001`  | HTTP listen port                                                   |
| `DATABASE_URL` | —       | Neon Postgres (from `neon deploy`)                                 |
| `NEON_AUTH_*`  | —       | From `neon deploy`; JWKS used to verify staff JWTs on admin routes |

See root [`README.md`](../README.md) and [`docs/PRODUCTION_AUTH.md`](../docs/PRODUCTION_AUTH.md) for Neon Auth and production defaults.

## HTTP surface (summary)

| Prefix                      | Purpose                                                             |
| --------------------------- | ------------------------------------------------------------------- |
| `/api/guest/*`              | Check-in context, registration, booking verify, checkout, ID upload |
| `/api/public/booking/*`     | Public booking begin, payment, confirmation                         |
| `/api/snapshot`             | Admin read model (Postgres rows only; no seed overlay)              |
| `/api/admin/lists/*`        | Paginated reservations, guests, payments                            |
| `/api/admin/*`              | CRUD + `PATCH` reservations (including stay edits)                  |
| `/api/staff/reservations/*` | Desk lifecycle, ID download, approve/reject/release                 |
| `/api/neon/*`               | Config and service smoke tests                                      |
| `/health`                   | Liveness probe                                                      |

Neon IaC lives in `neon.ts`; run `neon deploy` only from `server/`.
