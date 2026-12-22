# Development status

Last updated: 22 December 2026 — host marketplace platform, booking
idempotency, tenant-owned guest profiles, verified-email invites (milestone 14),
and session-gated staff workspace (milestone 15)

## Current state

Frontend milestones 1–8 remain complete (public booking website, historical
Playwright acceptance since removed, shared shells, and API-backed admin).
**Milestone 9** (commits
`42c0114`…`30f7916`) implements the Express API on Neon and wires the client
guest portal plus staff check-in/check-out queue to HTTP.

Delivered in milestone 9:

- Neon IaC and service wiring in `server/` (Postgres, Auth, object storage,
  Functions smoke, AI Gateway catalog, Realtime smoke).
- Postgres schema for guests, properties, rooms, reservations, and registrations.
- Guest API: check-in context, registration persist, booking verify, guest
  check-out, ID document presigned upload.
- Admin read model: `GET /api/snapshot` (later milestone 12: Postgres rows only).
- Staff API: under-review, approve, confirm arrival, and staff check-out on
  `/api/staff/reservations/:id/*`.
- Neon Auth on the Next.js client (`@neon/auth`), staff route protection,
  Bearer JWTs on admin API calls; Neon Auth required on client and server.
- `client/.env.example` tracked for auth/API setup docs.

Delivered in milestone 10 (commits `3b0de74`…`9e91b0e` on branch; includes step 1
public booking persistence):

- Public booking: `POST /api/public/booking/begin`, payment on
  `/api/public/booking/attempts/:id/payment`, hold release, and
  `GET /api/public/booking/confirmation/:token`; client `AppDataProvider` calls
  `httpBeginBooking` / `httpProcessBookingPayment`.
- Admin writes: `PUT /api/admin/*` for guests, properties, rooms, reservations,
  payments, tasks, and settings (staff Bearer JWT).
- Staff ID document presigned download; production admin JWT defaults;
  Neon Realtime admin queue sync on staff desks.

Delivered in milestone 11 (commits `123b97b`…`ba47f50`):

- **HTTP-only client:** removed in-browser `mockApi`, local prototype
  `localStorage`, and `MockDataProvider`; `AppDataProvider` always hydrates
  from `GET /api/snapshot` (Playwright acceptance removed in milestone 12).
- **Staff ID review:** separate identity **approve** / **reject** (with note)
  and **release access** staff endpoints; server-side `accessEligibility` on
  release; presigned **ID document download** for desk review.
- **Paginated admin lists:** `GET /api/admin/lists/{reservations,guests,payments}`
  with property scope, filters, and query; reservations, guests, and payments
  views load pages through `useServerList` + TanStack Query.
- **Stay reassignment:** `PATCH /api/admin/reservations/:id` validates dates,
  same-property room, holds/blocks/overlaps, and recalculates
  pricing/balance; reservations UI **Edit stay** dialog.

Delivered in milestone 12 (commits `56a313b`…`abbf85f`):

- **Production data model:** removed demo seed overlay and server bootstrap seed;
  `GET /api/snapshot` builds from Postgres rows only (`buildAppSnapshot`). New
  branches start empty until properties/rooms/reservations are created via admin
  API.
- **QA gate:** removed Playwright acceptance (`playwright.acceptance.config.ts`,
  `tests/acceptance/`). **`npm run check`** (oxlint + Biome format + typecheck)
  is the automated gate; browser QA is manual/local.
- **Blush Atelier brand:** MovieTelle wordmark, rose/cream tokens, Montserrat /
  Playfair Display / Inter typography, and property photography on the public
  site (`globals.css`, public shell).
- **Public UX:** hero overhaul, morphing notch header, landing carousel, schedule
  drawer/modal, and mobile performance fixes (no canvas animation loop).
- **Booking correctness:** load room types for availability; exclude blocked
  rooms; enforce scheduled room blocks on server checkout; guard invalid search
  dates in the UI.
- **Shared UI:** `StatCardGroup`, `DataEmptyState`, `ListErrorState`; `Dialog` /
  `Drawer` portaled to `document.body`.
- **Client ops:** persist global property filter; surface snapshot hydration
  errors; align staff access-release window with server eligibility.
- **Removed** static `/qr/[propertyId]` guest route (check-in lookup remains at
  `/check-in`).
- **Tooling/docs:** `CONTRIBUTING.md`, workspace `oxlint` configs +
  `oxlint.base.json`, `AGENTS.md` commit notes.

Delivered on 21 December 2026 (between the milestone 12 and 13 documentation
passes) — host platform, marketplace, and multi-tenancy:

- **Organizations and memberships:** migrations `007`–`008` add organizations,
  property ownership, and `organization_members` with `owner`/`admin`/`staff`
  roles; `017` adds email invites. Requests resolve a tenant from
  `X-Organization-Slug` (or `DEFAULT_ORGANIZATION_SLUG`) and enforce membership
  plus a minimum role. `PLATFORM_ADMIN_USER_IDS` grants cross-tenant platform
  access.
- **Host-scoped desks:** `/hosts/[slug]/…` renders the full operator workspace
  (dashboard, reservations, check-in/out, calendar, properties, rooms, guests,
  payments, settings). Legacy global paths redirect to the user’s membership or
  a workspace picker, and the header has a workspace switcher.
- **Marketplace and storefronts:** public `/explore` host directory and
  cross-host search, `/hosts/[slug]` storefront, and self-serve
  `/become-a-host` onboarding.
- **Listing workflow:** hosts are `pending`/`approved`/`rejected`; properties add
  `draft`. Hosts submit/resubmit properties against a publication-readiness
  checklist, platform admins approve or reject at `/platform/listings`, and
  booking checkout enforces that both host and property are approved.
- **Reviews and trust:** migration `009_host_reviews.sql`, optional guest review
  at check-out, host rating summaries, and a computed verified-host badge.
- **Host settings:** brand (name/tagline) editing and team invite/role/remove
  management.
- **Coverage:** new HTTP integration suites for tenancy security, organization
  team, staff lifecycle, guest booking, room stay locks, and resource
  ownership.

Delivered in milestone 13 (22 December 2026) — backend hardening:

- **Tenant isolation:** `PUT /api/admin/rooms/:id` can no longer reassign a
  room owned by another host; the conflict update is constrained to the same
  property/organization.
- **Team authorization:** admins can no longer demote or remove owners or peer
  admins through `/api/admin/organization/members/:userId`; only owners manage
  owner/admin rows, while admins keep staff management.
- **Inventory integrity:** `PATCH /api/admin/reservations/:id` now persists the
  stay and its `room_stay_locks` reservation lock in one transaction, releases
  the lock on cancellation/expiry, and returns `409` if another active stay or
  hold occupies the dates.
- **Registration lifecycle:** guest registration submissions are rejected with
  `409` once a registration is submitted, under review, approved, or the stay
  is past arrival, so a guest token cannot reset staff-reviewed state.
- **Input validation:** `POST /api/public/booking/begin` validates guest counts,
  guest name/email, payment option/method, additional guests, and request-size
  caps before pricing or inventory writes.
- **Error handling:** malformed JSON bodies return `400` (and oversized bodies
  `413`) instead of a generic `500`.
- **Test coverage:** unit tests for booking input parsing; HTTP integration
  cases for cross-tenant room writes, team-role escalation, registration
  re-submission, malformed JSON, and reservation lock synchronization.

Verification (milestone 13):

- `npm run lint`, `npm run format:check`, `npm run typecheck` — pass.
- Unit suite (`begin-input`, `with-transaction`, `http-test-auth`,
  `filter-snapshot-for-role`, `resource-ownership`, `roles`) — 18 pass.
- HTTP integration suites run individually against the configured Neon
  database: tenancy security (20), organization team (5), guest booking (10),
  staff lifecycle (8), room stay locks (4), resource ownership (3) — all pass.
- Full `npm run check` was not completed in this session: its embedded
  integration run hit a transient Neon `read ETIMEDOUT`; the same suites pass
  when run individually.

Remaining backend risks after milestone 13:

- Concurrent payment finalization for one booking attempt is not fully
  idempotent; an attempt left in `PROCESSING` can require operator cleanup.
- Guest rows are global across organizations; a guest linked to two hosts can
  have shared profile fields overwritten by either host.
- Invite acceptance matches the verified JWT email; it relies on Neon Auth
  email verification semantics.
- In-memory availability checks before the lock insert remain advisory; the
  exclusion constraint is the authoritative guard.

Delivered in milestone 14 (22 December 2026) — booking reliability and guest
isolation:

- **Idempotent attempt finalization:** `processPublicBookingPayment` atomically
  claims an attempt with a processing token before simulating payment. Result
  writes are guarded by that token, so concurrent or retried requests cannot
  overwrite a committed booking. Successful retries return the original
  reservation and confirmation token.
- **Stuck `PROCESSING` recovery:** a claim older than two minutes is
  reclaimable after a crash; a fresh claim returns `409` instead of paying
  twice. A superseded request rolls back its inventory conversion.
- **Tenant-owned guests:** migration `018_guest_organization_ownership` adds
  `guests.organization_id`, duplicates formerly shared guests per organization
  (moving each organization's reservations and payload references), and adds a
  trigger requiring a reservation's guest to belong to the property's
  organization.
- **Scoped guest reads/writes:** admin guest upserts, checkout guest writes,
  registration profile updates, snapshots, lists, check-in lookup, booking
  verification, and confirmation lookup all enforce the guest/property
  organization relationship.
- **Verified-email invites:** invite acceptance uses the Better Auth/Neon Auth
  `emailVerified` JWT claim; unverified emails cannot accept a pending invite,
  while already-verified members keep normal access.
- **Regression coverage:** concurrent payment, stale/fresh `PROCESSING`,
  idempotent retry, same-email guests across organizations, guest-organization
  ownership, and unverified/verified invite acceptance.

Verification (milestone 14):

- `npm run lint`, `npm run format:check`, and `npm run typecheck` pass.
- Unit suite: 18 pass.
- Integration suites run individually against the configured Neon database:
  guest booking (14), organization team (6), tenancy security (20; one
  transient `ECONNRESET` on the first run passed on re-run), staff lifecycle
  (8), room stay locks (4), resource ownership (4), migration inventory compat
  (4), migration inventory recovery (2) — all pass.
- Migration `018_guest_organization_ownership` applied successfully to the
  configured database (including legacy guests without reservations).

Remaining backend risks after milestone 14:

- The two-minute processing timeout is a liveness tradeoff: a genuinely slow
  request can be superseded, though the processing-token guard prevents two
  finalizations. A real payment provider would also need its own idempotency
  key.
- Legacy guests with no reservation were assigned to the default (or first)
  organization during migration; an operator may need to re-home them.
- Invite acceptance trusts the primary email and `emailVerified` claim in the
  JWT; multi-email accounts are not considered.
- The full `npm run check` remains dependent on a reachable shared database and
  can fail on transient Neon connection resets.

Delivered in milestone 15 (22 December 2026) — session-gated staff workspace:

- **Blocking session check:** `client/app/(admin)/layout.tsx` is an async Server
  Component with `instant = false`; it requires a Neon Auth session and
  redirects to `/auth/sign-in`, so protected UI is never flashed before
  authorization.
- **Hydration-safe auth UI:** a shared `useMounted` hook (`lib/use-mounted.ts`)
  keeps the first client render identical to server HTML before swapping in
  session state. It replaced server-only config checks in the staff header,
  host onboarding, and staff profile settings.
- **Workspace-scoped shell:** admin navigation is derived from the active
  `/hosts/[slug]` workspace base instead of hardcoded global paths.

Verification: committed as `a933061`, `260c792`, `3a6f73e`, and `adf730f`; run
`npm run check` locally (browser QA is manual).

Still partial:

- Formal assistive-technology audit; bulk staff operations (multi-select desks).
- Desks/dashboard still hydrate full `GET /api/snapshot`; list mutations do not
  always invalidate paginated queries (payments edits).

Verification (milestone 9):

- `npm run build` — pass (client + server workspaces)
- `GET /api/neon/smoke` — all Neon services `ok: true` on a deployed branch
- Guest/staff HTTP flows exercised with curl and production `next start` +
  `npm run start` (registration, verify, snapshot JWT gate when auth required)

Automated gate (20 December 2026):

- `npm run check` — pass (client + server lint, Biome format on 223 files,
  strict typecheck); it now also runs `npm test` (unit + DB integration suites)
- `npm run build` — pass when last exercised with API env configured

Historical note: milestone 7 recorded **98 passed / 0 failed** Playwright
acceptance tests; the suite was removed in `56a313b` (see milestone 12).

## Milestone 0 — repository audit (complete)

### Architecture findings

- All 17 routes are Server Components in `client/app`; interactivity lives in
  imported Client Components. `cacheComponents` and `partialPrefetching` are
  enabled, so URL reads remain inside `<Suspense>`.
- The 11 admin routes all inherit `app/(admin)/layout.tsx`, but
  `components/layout/admin-shell.tsx` is a 269-line component that owns the
  sidebar, navigation, mobile drawer, header, search, notifications, property
  switcher, user menu, and content container.
- The 6 guest routes inherit `app/(guest)/layout.tsx`, which hand-writes its own
  header and footer. `/` is outside that group and writes a third header.
- `PageHeader` is already shared by all 11 admin views. Guest flows and `/`
  re-implement the eyebrow/title/description pattern inline.
- The guest header links to `/booking/mv-7c4a91e38b2d`, a route that does not
  exist. The admin header's "Open check-in queue" button navigates to the
  guest portal (`/check-in`) rather than `/admin/check-in`.
- `nav-config.ts` hardcodes a `Check-in` badge of `9`; the admin identity,
  role, and three notification entries are also hardcoded in the shell.

### UI findings

- Custom Tailwind v4 tokens live in `app/globals.css`; there is no Tailwind
  config file and no component library.
- The `components/ui/` set covers buttons, fields, inputs, badges, cards,
  dialogs, drawers, dropdowns, tables, tabs, toasts, and more, but pages bypass
  it: seven local button-style constants, seven hand-rolled stat-card layouts,
  37 inline skeletons, and several ad-hoc pills/empty states.
- Accessibility gaps: `Dialog`/`Drawer` lack focus trap and focus restore;
  `Drawer` does not wire `aria-describedby`; `Switch` has no `role="switch"`;
  `Tabs` and `DropdownMenu` lack arrow-key navigation and id linkage;
  `SearchInput` is not `type="search"` and has no default label; error toasts
  are not assertive; `Button` loading state lacks `aria-busy`.
- Design tokens are bypassed by direct hex values in the Recharts chart, by
  `shadow-[var(--m-shadow-raised)]` instead of `shadow-raised`, and by a very
  wide range of ad-hoc font sizes and alpha values.

### Business-rule and data findings

- Selectors are centralized in `services/selectors.ts`; the reducer and
  `AppDataProvider` keep seed data and API-backed state out of presentation.
- Registration submission, access release, and arrival check-in remain
  distinct. Manual release is gated by `accessEligibility` and staff action;
  static property QR codes only start booking lookup.
- Payment balance recalculation is centralized in `services/app-data/store.ts`.
- Some status-bucket logic is duplicated in views, and a few decisions (draft
  persistence, step gating, check-out eligibility) still live in guest
  components. These are presentation-adjacent; they must keep their behavior.
- `autoReleaseAccess` is stored in settings but has no consuming logic. This
  will be reported honestly rather than presented as a working feature.

### Prototype content to address

- Hardcoded admin identity/role, notification events, and the static nav badge
  count should be derived from app state or clearly identified as demo data.
- `/booking/...` dead link must go. Demo booking hints are acceptable when
  visibly labeled as prototype links and centralized in seed data.

## Milestone 1 — admin shell (complete)

- Split `admin-shell.tsx` into `layout/admin/admin-shell.tsx`,
  `admin-sidebar.tsx`, `admin-navigation.tsx`, `admin-header.tsx`,
  `admin-user-menu.tsx`, `property-switcher.tsx`, and
  `mobile-navigation.tsx`. `app/(admin)/layout.tsx` composes only the shell.
- Replaced the hardcoded `9` badge with the property-scoped `needs_attention`
  reservation count from `filterReservations`.
- Replaced fixed notification events with the three most recent records in
  app state; removed the fixed administrator identity and role in favor of
  the workspace name from settings and an explicit "Demo workspace" label.
- Fixed the header action to open `/admin/check-in` instead of the guest
  portal, removed the duplicate wordmark, and added a skip link.
- Added `ariaLabel` support to `DropdownMenu` for icon-only triggers.

Verification: format, typecheck, lint, and production build pass. All 15
static routes and 3 dynamic routes returned HTTP 200 from the built server;
rendered `/dashboard` HTML contains the shell landmarks and none of the
removed hardcoded content.

## Milestone 2 — guest shell (complete)

- Added `layout/guest/guest-shell.tsx`, `guest-header.tsx`,
  `guest-content.tsx`, and `guest-footer.tsx`. `(guest)/layout.tsx` now only
  composes the shell.
- Moved `/` into the guest route group so the entry page uses the same header,
  content container, and footer as every other public route.
- Removed every page-level `<header>`, `<footer>`, and `<main>` from guest
  pages and flow components; they now compose inside `GuestContent`.
- Replaced the dead `/booking/mv-7c4a91e38b2d` link with a working booking
  lookup link and reduced the footer to one honest prototype disclosure.
- `GuestShell` exposes `showHeader`/`showFooter` for future layout variants.

Verification: build, typecheck, lint, and format pass. All six guest routes
returned HTTP 200; rendered HTML has exactly one header, one main, and one
footer per route, with no dead booking link.

## Milestone 3 — shared component standardization (complete)

- Added a shared `useOverlayFocus` hook used by `Dialog` and `Drawer`: focus
  moves into the panel, Tab is trapped, Escape closes, body scroll is locked,
  and focus returns to the trigger. `Drawer` now wires `aria-describedby`.
- Added arrow/Home/End navigation and roving tabindex to `Tabs` and
  `DropdownMenu`, with menu id/expanded/controls linkage.
- Fixed `Switch` (`role="switch"` + `aria-checked` + disabled styling),
  `SearchInput` (`type="search"`, default label), `Button` (`aria-busy`,
  shared `buttonStyles` for link buttons), assertive error/warning toasts,
  `StatusBadge` tone coverage, file-dropzone descriptions/alert, and tooltip
  visibility semantics.
- Added reusable `StatCard` and `PageSkeleton` primitives to replace the
  hand-rolled variants during feature refinement.

Verification: format, typecheck, lint, and production build pass. No lint
suppressions were added.

## Milestone 4 — shared primitives applied to features (complete)

- Removed the duplicate `dashboard/metric-card.tsx` and converted every KPI and
  filterable stat row to `StatCard`, including a `compact` variant for the
  horizontal icon/value rows. Filter rows retain click-to-filter and
  `aria-pressed` state.
- Replaced all seven local link-button style constants and the remaining
  ad-hoc `h-8`/`h-9`/`h-11` button markup with `buttonStyles` from
  `components/ui/button.tsx`.
- Replaced all inline `animate-pulse` blocks with `Skeleton` /
  `PageSkeleton`, including Server Component Suspense fallbacks.
- No business logic, selectors, provider actions, or workflow steps changed.

Verification: format, typecheck, lint, and production build pass. All 17
routes returned HTTP 200 from the built server. No ad-hoc button/skeleton/stat
styles remain outside the shared primitives. Hydrated stat values could not be
visually inspected because no browser tooling is available; SSR correctly
renders the shared skeleton state.

## Milestone 5 — visual consistency (complete)

- Replaced every hardcoded hex color in the Recharts chart with the CSS design
  tokens (`--m-primary`, `--m-line`, `--m-muted`, `--m-surface`,
  `--m-shadow-raised`), including the tooltip background and shadow.
- Derived the global search demo hint from `demoTokens[0]` and labelled it as
  demo data; replaced its two ad-hoc empty messages with `EmptyState`.
- Derived the booking-lookup reference hint/placeholder from `demoTokens[0]`
  and made the submit label match the chosen flow (registration vs check-out).
- Replaced the calendar's ad-hoc arrival pill with `Badge` and made the month
  grid horizontally scrollable on narrow viewports instead of compressing.
- Clarified that `autoReleaseAccess` is a saved preference with no wired
  automation; no behavior changed.

Verification: format, format:check, typecheck, lint, and production build pass.
All 11 sampled routes returned HTTP 200. Hydrated UI details remain visually
unverified because browser tooling is unavailable.

## Milestone 6 — documentation and final verification (complete)

- Expanded `DEVELOPMENT_REPORT.md` from an A–M to an A–P handoff, adding
  sections for the shared application shells, shared UI primitives, and
  accessibility/responsive behavior.
- Updated the report's verification numbers, route inventory, and commit trail
  to match the refined tree.
- Updated `README.md` architecture notes for the two shell families and the new
  shared primitives.
- Refreshed this status document: closed the milestone index, recorded final
  verification, and removed stale baseline references.

Verification: format, format:check, typecheck, lint, and production build pass.
A fresh production smoke check returned HTTP 200 for all 17 routes; no
application code changed in this milestone.

## Milestone 7 — production browser acceptance (complete)

- Added `playwright.acceptance.config.ts` and `tests/acceptance/` with 74 specs
  against the production build (Chromium desktop 1440×900 and touch-enabled
  mobile 390×844, `en-PH`, `Asia/Manila`).
- Covered guest lookup/registration/check-out, administrator dashboards and
  desks, payment ledger actions, settings persistence, global search, and
  shared UI/responsive behavior across the routed app.
- Confirmed defects through browser reproduction, fixed only those defects, and
  added or corrected regression assertions in the acceptance suite.
- Captured 50 screenshots in `artifacts/screenshots/`. Screenshots were not
  visually inspected in this environment; verification used DOM, ARIA,
  computed-layout, and persisted-state assertions instead.

Verification: final fresh production run passed 74/74 tests in 53.1 s. Typecheck,
lint, and production build pass. The `format:check` caveats are documented under
Current state and section N of the report.

## Milestone 8 — public booking website (complete)

- Moved the staff property views from `/properties` to `/admin/properties` so the
  required public `/properties` route could exist without breaking admin links,
  navigation, global search, or acceptance coverage.
- Added a distinct `(public)` route group and `PublicShell` alongside the
  existing admin shell and guest portal shell. The landing page, property
  listing/detail, availability search, checkout, and confirmation all share the
  public navigation, footer, cards, pricing, and state components.
- Added room types separate from physical rooms, property slugs, date-based room
  blocks, booking holds, booking attempts, pricing/payment snapshots, lifecycle
  and payment states, and charge/refund transaction records.
- Centralized availability in `services/booking/availability.ts` with
  half-open overlap logic across confirmed reservations, active holds, date
  blocks, capacity, and cancellation/expiration. Pricing and deposits are
  centralized in `services/booking/pricing.ts`; the simulated payment provider
  boundary lives in `services/booking/payment.ts`.
- Checkout creates a hold and attempt first, shows a persisted countdown, and
  writes the reservation only after simulated payment succeeds. Failures,
  cancellations, expired holds, refreshes, and duplicate submissions are guarded
  in both the UI and reducer.
- Successful bookings receive a unique booking reference, guest portal token,
  confirmation token, assigned physical room, and pricing/payment snapshot. They
  appear in staff reservations, calendar, payments, and the transaction ledger,
  with the remaining balance shown throughout.
- Added `/settings` controls for deposit type/value, hold minutes, tax rate, and
  cancellation policy. Confirmed reservations retain their original snapshots.
- Extended the production acceptance suite with public browsing, search,
  booking, payment success/failure/cancel, hold expiry, refresh resume, admin
  integration, blocked-date availability, responsive overflow, and screenshot
  coverage.

Verification: typecheck, lint, production build, and the full Playwright
acceptance suite pass. New screenshots are in `artifacts/screenshots/` and were
visually inspected during this milestone.

## Milestone 9 — Express API on Neon (complete)

Committed as nine atomic milestones from `42c0114` through `30f7916`:

1. **`42c0114` — `feat(server): wire Express API to Neon backend services`** —
   Neon CLI config under `server/` only; `parseEnv`, Postgres pool, object
   storage client, smoke/config routes, ESM server build.
2. **`cd51090` — `feat(api): add check-in context endpoint and wire guest wizard`** —
   Migrations; `GET /api/guest/check-in/:token`; HTTP client and
   registration wizard hydration.
3. **`08cdb6a` — `feat(api): persist guest registration submissions on check-in`** —
   `registrations` table; `POST …/registration`; GET context includes registration.
4. **`5da6b95` — `feat(api): add booking verify endpoint and wire guest lookup flows`** —
   `POST /api/guest/bookings/verify`; booking lookup and check-out token load.
5. **`66e6462` — `feat(api): expose admin snapshot and hydrate client from HTTP`** —
   `GET /api/snapshot`; `AppDataProvider` hydrates from the API on load.
6. **`aa95de0` — `feat(api): persist guest checkout and ID uploads on Neon`** —
   Guest check-out POST; presigned ID upload to `uploads` bucket; optional admin
   JWT on snapshot.
7. **`abdd6e3` — `feat(api): persist staff check-in and check-out queue actions`** —
   Staff reservation transitions on `/api/staff/…`; provider calls API then
   updates local activity/check-in/out records.
8. **`9def40b` — `feat(auth): wire Neon Auth for admin sign-in and API JWTs`** —
   `@neon/auth`, `proxy.ts`, sign-in/sign-up pages, access-token route,
   `adminApiFetch` Bearer attachment; JWKS verify with auth **origin** as
   `iss`/`aud`.
9. **`30f7916` — `chore(client): track .env.example for Neon Auth setup docs`** —
   `!.env.example` in `client/.gitignore`; committed client env template.

Verification: `npm run build` for both workspaces; Neon smoke endpoint; manual
HTTP checks for guest registration, booking verify, snapshot, staff transitions,
and JWT-gated snapshot (always required).

## Milestone index (all complete)

1. `docs: audit frontend architecture for refinement` — full repository audit.
2. `refactor(layout): modularize admin application shell` — focused shell
   components, derived check-in count, fixed queue link.
3. `refactor(layout): modularize guest application shell` — one shell for all
   public routes, `/` moved into the guest group, dead link removed.
4. `refactor(ui): standardize shared interface components` — accessible
   primitives, `StatCard`, `PageSkeleton`, shared `buttonStyles`.
5. `refactor(features): apply shared interface primitives` — no duplicated
   stat/button/skeleton styles remain.
6. `style(ui): refine application visual consistency` — design tokens, derived
   demo content, responsive calendar.
7. `docs: expand frontend development report and finalize verification` —
   A–P report, status, and README updates.
8. `test(acceptance): verify production guest and admin workflows` — browser
   suite and A–P report/status updates; fixes were committed in three preceding
   `fix(...)` commits.
9. `feat(public): add public booking website` — public shell/pages, room types,
   availability, holds, simulated checkout, confirmation, admin integration,
   settings, tests, and documentation (committed as atomic milestones).
10. `feat(server)` through `chore(client)` — Neon-backed Express API, guest and
    staff HTTP slice, Neon Auth (`42c0114`…`30f7916`; see milestone 9).
11. `refactor(client)` through `feat(admin)` — HTTP-only client, staff ID
    review + access release, paginated admin lists, stay reassignment
    (`123b97b`…`ba47f50`; see milestone 11 in Current state).
12. `refactor` through `docs` — Postgres-only snapshot, brand/public UX, booking
    fixes, shared empty states, Playwright removal, contribution guide
    (`56a313b`…`abbf85f`; see milestone 12 in Current state).
13. `feat(api)`…`fix(client)` — multi-tenant host platform, marketplace,
    storefronts, listing review, and host-scoped desks (21 December 2026).
14. `fix(api)`…`docs` — backend hardening; booking reliability and guest
    isolation (`see milestone 13/14 in Current state`).
15. `fix(client)`… — session-gated staff workspace and hydration-safe auth UI
    (see milestone 15 in Current state).

## Milestone 12 — production polish (complete)

Committed from `56a313b` through `abbf85f` (summary):

1. **`56a313b` — `refactor: remove demo seed data and Playwright acceptance suite`**
2. **`de48c2c` — `feat(client): apply Blush Atelier brand kit, typography, and property photos`**
3. **`4d013d1`…`5261e77` — public hero, header morph, carousel, and shelf styling**
4. **`a9fbc7f`, `835ff01`, `5644c2d` — booking availability, blocks, and search-date guards**
5. **`fb58af9`, `1e5b85a` — `StatCardGroup`, empty/error states, portaled overlays**
6. **`ba1bf9d`, `880e732` — property scope persistence, snapshot errors, access window**
7. **`d1b5ada` — remove QR landing route and refresh admin/public pages**
8. **`e7533d5`, `abbf85f` — oxlint workspace split; `CONTRIBUTING.md`**

Verification: `npm run check` pass; manual HTTP smoke with populated Postgres.

## Preserved business rules

- Guest booking lookup by reference/email and by token.
- Token-based five-step registration with Zod validation and draft save/resume.
- Registration completion is never an arrival; staff confirms arrival and
  check-out separately.
- Manual access release stays gated by registration, identity, payment,
  arrival-window, and staff confirmation conditions.
- Booking lookup by reference/email is the only guest entry path (no QR landing).
- Calendar occupancy and room-overlap detection.
- Payment edits keep reservation balances synchronized.
- Guarded settings save and form reset (persisted via admin API).

## Verification log

| Check                                              | Result                                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run check` (20 December 2026)                 | pass — lint, format:check (223 files), typecheck (both workspaces)              |
| `npm run check` (now)                              | includes `npm test`; DB integration suites need `DATABASE_URL` and run serially |
| `npm run typecheck --workspace=@movietelle/client` | pass — strict TypeScript (included in `check`)                                  |
| `npm run lint`                                     | pass — client and server oxlint (included in `check`)                           |
| `npm run build --workspace=@movietelle/client`     | pass when last run with env configured (auth API routes)                        |
| `npm run build --workspace=@movietelle/server`     | pass — TypeScript compile                                                       |
| Production HTTP smoke check                        | manual — routes require API + populated Postgres                                |
| `GET /api/neon/smoke` (deployed branch)            | manual — postgres, auth, storage, functions, AI catalog, realtime               |
| Guest/staff API (HTTP mode, manual/curl)           | manual — check-in, registration, verify, checkout, snapshot, staff queue        |
| Playwright acceptance (removed in `56a313b`)       | historical — 98 passed / 0 failed before removal (milestone 7)                  |

Milestone 9+ API verification uses build output and HTTP smoke. Milestone 12
drops automated browser coverage; use manual QA for desk, lists, and public UX.
Formal assistive-technology testing remains outstanding.
