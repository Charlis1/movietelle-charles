# Movietelle client

Next.js 16 App Router frontend for the Movietelle monorepo. All persisted state
goes through the Express API (`NEXT_PUBLIC_API_URL`, default
`http://localhost:3001`).

## Development

From the **repository root**:

```sh
npm run dev:client    # :3000 only
npm run dev           # client :3000 + server :3001
```

Copy `.env.example` → `.env.local` for API URL and optional Neon Auth / Realtime.
See root [`README.md`](../README.md) for architecture, routes, and staff/guest
flows.

## Layout

- `app/(public)/` — booking website (`/`, `/properties`, `/search`, `/book/[roomId]`) and host onboarding (`/become-a-host`)
- `app/(guest)/` — self check-in and check-out
- `app/(admin)/` — staff workspace under `/admin/*` and the platform listing review desk (`/admin/platform/listings`)

`AppDataProvider` hydrates from `GET /api/snapshot`; list views for reservations,
guests, and payments also call `GET /api/admin/lists/*`.

See [`AGENTS.md`](../AGENTS.md) and [`client/AGENTS.md`](./AGENTS.md) for
repo conventions and Next.js 16 agent notes.
