# Contributing to Movietelle

Thanks for helping improve Movietelle. This guide covers local setup, the
quality gate, and conventions for commits and pull requests. For architecture,
API boundaries, and agent-oriented detail, see [`AGENTS.md`](./AGENTS.md).

## Prerequisites

- **Node.js** ≥ 20.19.0 (Neon packages and Next.js 16)
- **npm** with workspaces (use the repo’s `package-lock.json`; no pnpm/yarn)
- **Neon CLI** when working on the API or database ([install](https://neon.tech/docs/reference/cli-overview))

## Local setup

From the repository root:

```sh
npm install
cp client/.env.example client/.env.local
cp server/.env.example server/.env.local
```

For a working API against Neon Postgres, deploy from the server workspace
(this writes credentials to `server/.env.local`; never commit that file):

```sh
cd server
neon deploy
cd ..
npm run dev
```

- Client: <http://localhost:3000>
- API: <http://localhost:3001> (override with `NEXT_PUBLIC_API_URL` on the client)

Full onboarding (auth, realtime, smoke checks) is in [`README.md`](./README.md).

There is no seed data. After deploy, create properties, rooms, and
reservations through the staff admin UI or admin API before guest flows show
data.

## Development workflow

| Task             | Command (repo root)  |
| ---------------- | -------------------- |
| Both apps        | `npm run dev`        |
| Client only      | `npm run dev:client` |
| Server only      | `npm run dev:server` |
| Production build | `npm run build`      |

**Monorepo layout:** `client/` (Next.js App Router) and `server/` (Express +
TypeScript, ESM). Shared tooling at the root; format with Biome from the root
only.

## Quality gate

Before opening a pull request, run from the repository root:

```sh
npm run check
```

This runs **oxlint** in each workspace, **Biome format** check, **TypeScript**
(`tsc --noEmit`), and the server **test** suites (unit tests plus HTTP/DB
integration tests). Integration tests need `DATABASE_URL` (from
`neon deploy`) and run serially against that database. Fix formatting with:

```sh
npm run format
```

There is no automated browser suite; manually exercise the areas you changed
(guest check-in, staff desk, booking, admin CRUD, host storefront) when behavior
is affected.

**API smoke (optional):** with the server running,

```sh
curl http://localhost:3001/api/neon/smoke
```

## Code conventions

- **Formatting:** Biome at the repo root (`biome.json`: 2 spaces, width 80,
  double quotes).
- **Lint:** `client/.oxlintrc.json` and `server/.oxlintrc.json` extend
  `oxlint.base.json`.
- **Files:** `kebab-case` filenames; React components in PascalCase.
- **Client imports:** `@/*` → `client/*`.
- **Server imports:** ESM with **`.js` extensions** in TypeScript import paths.
- **Next.js:** default to Server Components in `app/**/page.tsx`; add
  `"use client"` only where needed. Follow the generated block in
  `client/AGENTS.md` for Next 16 behavior.
- **API contract:** extend `client/services/contracts.ts` and
  `httpMovietelleApi` together with server routes; domain types live in
  `client/types/domain.ts`.
- **UI:** reuse primitives under `client/components/ui/` (custom components
  only—no shadcn or other component libraries).
- **Staff transitions:** keep client guards aligned with server **409**
  responses in `server/src/routes/staff-reservations.ts`.
- **Schema changes:** add numbered SQL under `server/migrations/` and ensure
  the migration runner picks them up; test against a Neon branch. Apply pending
  migrations with `npm run migrate` from the repo root (or `npm run migrate`
  under `server/`); the API also runs them on startup.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/) style:

```text
type(scope): short imperative summary
```

Examples: `feat(api): …`, `fix(client): …`, `docs: …`, `chore(tooling): …`.

Keep the subject line focused; avoid AI co-author trailers unless your project
policy requires them.

## Pull requests

1. Branch from `main` with a descriptive name.
2. Keep changes scoped to one feature or fix when possible.
3. Run `npm run check` and note manual QA in the PR description.
4. Do not commit secrets, `.env.local`, or Neon branch-specific credentials.
5. For auth or production hosting changes, cross-check
   [`docs/PRODUCTION_AUTH.md`](./docs/PRODUCTION_AUTH.md).

## Editor setup (optional)

[`.vscode/settings.json`](./.vscode/settings.json) and
[`extensions.json`](./.vscode/extensions.json) recommend Biome and the Oxc
extension for format-on-save and lint integration.

## Questions

- Product scope and milestones: [`DEVELOPMENT_STATUS.md`](./DEVELOPMENT_STATUS.md)
- Handoff and API reference notes: [`DEVELOPMENT_REPORT.md`](./DEVELOPMENT_REPORT.md)
