# Movietelle

Movietelle is a short-term rental operations platform centered on a public
booking website, digital guest self check-in, and staff operations. This
repository contains a Next.js frontend and an Express + TypeScript API backed
by [Neon](https://neon.tech) (Postgres, Auth, object storage, and related
services). The client reads and writes through the Express API.

## Workspaces

| Workspace                        | Description                                |
| -------------------------------- | ------------------------------------------ |
| [`@movietelle/client`](./client) | Next.js App Router frontend                |
| [`@movietelle/server`](./server) | Express API, Postgres migrations, Neon IaC |

## Getting started

```sh
npm install
npm run dev
```

`npm run dev` starts both workspaces. To run only the frontend:

```sh
npm run dev:client
```

Open <http://localhost:3000> (API default <http://localhost:3001>). The root page
is the customer-facing booking website; staff tools live under the dashboard and
guest self check-in remains at `/check-in`.

### API URL

The client calls the Express API at `http://localhost:3001` via
`NEXT_PUBLIC_API_URL` (see `client/.env.example`).

Copy `client/.env.example` → `client/.env.local` and `server/.env.example` →
`server/.env.local`. Neon branch credentials are written to `server/.env.local`
when you run `neon deploy` from `server/`.

Optional staff sign-in uses Neon Auth on the Next.js app. Copy
`NEON_AUTH_BASE_URL` from `server/.env.local`, generate a
`NEON_AUTH_COOKIE_SECRET` (32+ characters), and set
`NEXT_PUBLIC_NEON_AUTH_ENABLED=true`. Turn on `ADMIN_AUTH_REQUIRED=true` on the
server when admin snapshot and staff routes must reject unauthenticated API
calls. For production domains, SMTP, and env defaults, see
[`docs/PRODUCTION_AUTH.md`](./docs/PRODUCTION_AUTH.md).

With HTTP mode, staff desks can subscribe to live reservation queue changes via
Neon Realtime: set `NEXT_PUBLIC_NEON_REALTIME_URL` in `client/.env.local` to the
same WebSocket URL as `NEON_REALTIME_URL` on the API (from `neon deploy`). The
client calls `POST /api/admin/realtime/admin-queues/seal` with the staff JWT and
refreshes `GET /api/snapshot` when the sealed query changes.

## Root scripts

- `npm run dev` — run both workspaces in development mode
- `npm run dev:client` / `npm run dev:server` — run a single workspace
- `npm run build` — build all workspaces
- `npm run lint` — lint all workspaces with oxlint
- `npm run format` / `npm run format:check` — format or check with Biome
- `npm run typecheck` — type-check all workspaces
- `npm run check` — lint, check formatting, and type-check

## Frontend architecture

```text
client/
├── app/
│   ├── (public)/                # Public booking website (`/`, properties, search, checkout)
│   ├── (guest)/                 # Guest self check-in and check-out portal
│   ├── (admin)/                 # Staff routes + admin shell layout
│   ├── globals.css              # Tailwind v4 theme + global styles
│   └── layout.tsx               # Root layout and providers
├── components/
│   ├── layout/
│   │   ├── admin/               # Sidebar, nav, header, menu, switcher, mobile
│   │   ├── public/              # Public header, content, footer
│   │   ├── guest/               # Header, content, footer
│   │   └── ...                  # Search, page header, brand, nav config
│   ├── providers/               # Toast, app data, property filter, today
│   ├── public/                  # Booking search, property cards, checkout, confirmation
│   ├── ui/                      # Custom UI primitives (no component library)
│   └── ...                      # Feature-specific components
├── hooks/                       # Today, pagination, useServerList, hold countdown
├── lib/                         # Formatting, dates, class utilities
├── services/
│   ├── booking/                 # Availability, pricing, holds/attempts, payment boundary
│   ├── contracts.ts             # MovietelleApi contract (guest + staff + snapshot)
│   ├── http/                    # HTTP client (`movietelle-api`, `admin-lists-api`, JWT, ID upload)
│   ├── app-data/                # Client reducer (cache over API snapshot)
├── lib/auth/                    # Neon Auth client/server helpers (staff sign-in)
├── app/api/auth/                # Neon Auth proxy; app/api/admin/access-token JWT bridge
├── proxy.ts                     # Protects staff routes when Neon Auth is configured
├── types/domain.ts              # Domain interfaces
```

```text
server/
├── neon.ts                      # Neon IaC (postgres, auth, functions, storage, …)
├── migrations/                  # SQL migrations (guest core schema, registrations)
├── src/routes/                  # Guest, snapshot, staff, admin lists, admin CRUD
├── src/admin/                   # Paginated list queries, stay patch merge
├── src/middleware/admin-auth.ts # Optional Bearer JWT verification (Neon Auth JWKS)
└── src/neon-services.ts         # Service smoke helpers used by GET /api/neon/smoke
```

All pages are Server Components; interactivity lives in imported Client
Components. The public booking website uses one `PublicShell`, the guest portal
uses `GuestShell`, and staff routes use `AdminShell`. `PageHeader` is the shared
heading for staff views.

All reusable UI components (buttons, inputs, dialogs, drawers, tables, tabs,
badges, toasts, tooltips, form controls, `StatCard`, and `Skeleton`/
`PageSkeleton`) are built from scratch. Use `buttonStyles` from
`components/ui/button.tsx` for link buttons. No shadcn/ui, Material UI, Ant
Design, Chakra, Mantine, or DaisyUI is used.

## Design system

Tokens are defined in `client/app/globals.css` and exposed through Tailwind v4
utilities:

| Token          | Value     | Utility examples             |
| -------------- | --------- | ---------------------------- |
| Primary        | `#334B3B` | `bg-primary`, `text-primary` |
| Secondary      | `#687D68` | `text-secondary`             |
| Background     | `#F6F5F0` | `bg-canvas`                  |
| Surface        | `#FFFFFF` | `bg-surface`                 |
| Primary text   | `#242B25` | `text-ink`                   |
| Secondary text | `#777D75` | `text-muted`                 |
| Border         | `#E7E7DF` | `border-line`                |
| Success        | `#38845B` | `text-success`               |
| Warning        | `#C28A3D` | `text-warning`               |
| Error          | `#C45D55` | `text-danger`                |

Typography uses Geist Sans with an Inter fallback. Component styles favor
subtle borders, restrained shadows, 8px control radii, 12px card radii, and a
consistent 4px spacing rhythm.

## Prototype behavior

- No seed/demo data ships with the app. `GET /api/snapshot` is built only
  from Postgres rows, so a fresh database starts empty until staff create
  properties, rooms, and reservations through the admin API.
- `AppDataProvider` hydrates from `GET /api/snapshot` and persists guest
  registration, check-out, public booking checkout, staff desk actions, and
  admin CRUD through the Express API (`movietelleApi` → `httpMovietelleApi`).
- Time-dependent values are read after mount through `TodayProvider` because
  Next.js 16 Cache Components rejects `new Date()` during prerendering.
- Registration completion never marks a guest as checked in. Arrival
  confirmation, check-in activation, and check-out are separate staff actions.
- Public checkout is simulated. A `BookingAttempt` and temporary `BookingHold`
  are created before payment; a real `Reservation` is written only after the
  simulated payment succeeds. Failed or cancelled payments release the hold and
  leave no reservation.
- Public availability is calculated from overlapping confirmed reservations,
  active holds, and date-based room blocks. Room status and booking lifecycle
  are separate concepts.
- New public bookings, payments, and refund transactions persist via the API
  and appear in the staff reservations, calendar, and payments views.
- Static property QR codes initiate booking lookup; they do not grant access.
- `autoReleaseAccess` is a saved preference only; release always requires staff
  confirmation in this prototype.

## Public booking workflows

- `/` is the customer-facing landing page with property highlights and a
  date/party availability search.
- `/properties` and `/properties/[slug]` browse the collection, room types,
  amenities, house rules, and property contact details.
- `/search` compares room types for the selected dates and party size, including
  capacity, nightly rate, taxes, deposit, and availability.
- `/book/[roomId]` collects guest details, payment option, and a simulated
  payment method. It shows a persisted hold countdown and supports successful,
  failed, cancelled, and refreshed payment attempts without duplicate bookings.
- `/booking/confirmation/[token]` shows the booking reference, assigned physical
  room, pricing/payment snapshots, remaining balance, cancellation policy, and
  the private guest portal link.
- Deposit policy, hold duration, tax rate, and cancellation policy are editable
  in `/settings`; confirmed reservations keep the snapshot captured at booking
  time.

## Guest workflows

- `/check-in` verifies a booking reference and email before revealing any
  booking details.
- `/check-in/[token]` runs the five-step registration with React Hook Form,
  Zod, save/resume drafts in `localStorage`, and a submission confirmation.
- `/qr/[propertyId]` is a static property QR landing page. It starts a booking
  lookup and never grants access.
- `/check-out/[token]` records departure after a two-item checklist.
- Registration, arrival confirmation, manual access release, and check-out are
  distinct events. UI validation never replaces server authorization.

## Staff routes

- `/dashboard` is the operational overview.
- `/reservations` uses server-paginated lists, status filters, deep links,
  guest-link copying, cancellation, and **Edit stay** (dates/room with availability
  re-check).
- `/admin/check-in` is the registration review desk: approve or reject uploaded
  ID, release access when eligible, then confirm arrival separately. The public
  guest portal remains at `/check-in`.
- `/admin/check-out` tracks departures and records staff-confirmed check-outs.
- `/calendar` shows occupancy, movement markers, and room conflicts.
- `/admin/properties` and `/admin/properties/[propertyId]` manage property
  details and release conditions.
- `/rooms` tracks room readiness and supports status changes.
- `/guests` and `/payments` load server-paginated directories; guests filter by
  identity status and edit contact metadata without exposing documents.
- `/payments` edits amounts and refunds, recalculates reservation balances, and
  shows charge/refund transactions.
- `/settings` saves workspace preferences through the admin API and supports
  form reset to the last saved snapshot values.
- Property scoping in the header applies across the staff views.

## Current limitations

- The in-browser reducer is a cache hydrated from `GET /api/snapshot` (staff
  JWT when auth is required); writes go through the Express API.
- Staff sign-in and API JWT enforcement are optional in local development
  (`NEXT_PUBLIC_NEON_AUTH_ENABLED`, `ADMIN_AUTH_REQUIRED`); production API
  hosts require admin JWTs unless `ALLOW_UNAUTHENTICATED_ADMIN_API=true`.
  Guest routes stay public.
- No real payment processing, smart locks, or email/SMS delivery.
- Property photos are styled placeholders until real imagery is approved.

### Neon operations (server workspace)

```sh
cd server
neon deploy          # provision branch services; refresh server/.env.local
npm run build && npm run start
curl http://localhost:3001/api/neon/smoke   # all services should report ok
```

Run Neon CLI commands from `server/` only (see `server/neon.ts` and `server/.neon`).

See [`DEVELOPMENT_STATUS.md`](./DEVELOPMENT_STATUS.md) for milestone-level
progress and [`DEVELOPMENT_REPORT.md`](./DEVELOPMENT_REPORT.md) for the final
handoff report.
