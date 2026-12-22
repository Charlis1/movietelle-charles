# Development report

Date: 22 December 2026

Status: Multi-tenant host marketplace platform with host-scoped desks and platform
listing review; Neon-backed Express API with HTTP-only client; Postgres-only admin
snapshot; paginated lists, staff ID review, stay edits; Blush Atelier public brand
and hero; shared empty/error states; session-gated staff workspace; server unit and
DB integration tests in `npm run check`. Commits through `adf730f` (see
`DEVELOPMENT_STATUS.md`).

This report is organized as an A–W handoff: project context, implementation,
shared architecture, verification, limitations, the public booking milestone,
the Neon/API milestone, the complete commit trail, and the host/marketplace and
session-gating milestones. Milestone-level progress is kept separately in
`DEVELOPMENT_STATUS.md`.

## A. Project overview

Movietelle Self Check-in is a production-quality frontend prototype for a
short-term rental management platform. It centers on guest self-service while
giving staff clear operational visibility.

The delivered prototype includes:

- A customer-facing booking website with property browsing, availability search,
  room-type comparison, simulated checkout, holds, payment outcomes, and
  confirmation.
- A public guest portal for booking lookup, five-step registration, and self
  check-out.
- A desktop-first administrator workspace with every requested navigation
  destination implemented.
- A foundation for staff operations through dashboard readiness, check-in and
  check-out desks, tasks, and confirmation records.
- Philippine locale formatting (PHP, `en-PH`, `Asia/Manila`) and Neon-backed
  persistence from Postgres (no bundled demo seed on deploy).
- One shared shell per audience, a single custom primitive library, and no
  duplicated page chrome or ad-hoc loading/stat/button styling.

The Express workspace now implements a Neon-backed, multi-tenant API for guest
check-in, registration, booking lookup, guest check-out, admin snapshot
hydration, staff queue actions, marketplace listings, organization membership,
and JWT-protected admin routes. The Next.js client uses
HTTP via `NEXT_PUBLIC_API_URL` (default `http://localhost:3001`). Public
booking checkout, guest flows, staff desks, and admin CRUD persist through the
Express API.

## B. Scope and deliverables

Delivered routes:

| Route                            | Purpose                                                     |
| -------------------------------- | ----------------------------------------------------------- |
| `/`                              | Public booking landing page and availability search         |
| `/explore`                       | Marketplace host directory                                  |
| `/explore/search`                | Cross-host availability search                              |
| `/hosts/[slug]`                  | Host storefront: brand, rating, reviews, properties         |
| `/hosts/[slug]/properties`       | Host-scoped property collection and detail                  |
| `/hosts/[slug]/search`           | Host-scoped availability results                            |
| `/hosts/[slug]/book/[roomId]`    | Host-scoped checkout                                        |
| `/become-a-host`                 | Self-serve host onboarding                                  |
| `/properties`                    | Public property collection                                  |
| `/properties/[slug]`             | Public property detail, room types, rules, and contact      |
| `/search`                        | Availability search results with pricing                    |
| `/book/[roomId]`                 | Guest details, hold, and simulated checkout                 |
| `/booking/confirmation/[token]`  | Booking confirmation, snapshots, and guest portal link      |
| `/check-in`                      | Guest booking-token and email lookup                        |
| `/check-in/[token]`              | Five-step registration with save/resume                     |
| `/check-out`                     | Guest departure lookup                                      |
| `/check-out/[token]`             | Departure checklist and confirmation                        |
| `/dashboard`                     | Operational overview                                        |
| `/reservations`                  | Server-paginated list, filters, stay edit, cancellation     |
| `/admin/check-in`                | Registration review and arrival desk                        |
| `/admin/check-out`               | Departure desk and staff completion                         |
| `/calendar`                      | Occupancy calendar and conflict detection                   |
| `/admin/properties`              | Property cards and portfolio access                         |
| `/admin/properties/[propertyId]` | Property details, rules, release conditions                 |
| `/rooms`                         | Room readiness, filters, and status changes                 |
| `/guests`                        | Guest directory, profiles, and contact edits                |
| `/payments`                      | Payment ledger, refunds, balances, transaction ledger       |
| `/settings`                      | Workspace, booking, deposit, host brand/team, notifications |
| `/hosts/[slug]/…`                | Host-scoped equivalents of every staff desk                 |
| `/platform/listings`             | Platform host and property listing review                   |

Staff property management now lives under `/admin/properties` so the required
public `/properties` route can coexist with it. Guest registration and arrival
remain intentionally separate events. Submission never checks in a guest;
manual access remains conditional on registration, identity review, payment
status, property release windows, and staff review. Guests reach check-in only
through booking lookup or token links—not via removed QR landing routes.

## C. Repository and workspace layout

The existing npm workspaces monorepo was preserved:

```text
client/   Next.js App Router frontend (API-backed via AppDataProvider)
server/   Express API, migrations, Neon IaC, optional admin JWT middleware
```

The client is organized as:

```text
app/
  (public)/       Customer booking website with public shell layout
  (admin)/        Staff routes with shared admin shell layout
  (guest)/        Guest self check-in and check-out portal
  globals.css     Design tokens and global styles
  layout.tsx      Root layout and providers
components/
  layout/
    admin/        Shell composition, sidebar, navigation, header,
                  user menu, property switcher, mobile navigation
    public/       Public shell composition, header, content, footer
    guest/        Shell composition, header, content, footer
    nav-config.ts Shared navigation metadata
    header-search.tsx, page-header.tsx, brand.tsx
  providers/      Query, toast, today, app data, property scope
  public/         Booking search, cards, checkout, confirmation
  ui/             Custom primitives (see section L)
  ...             Feature-specific dashboard, guest, and admin views
hooks/            useToday, useNow, useHoldCountdown, pagination, useServerList
lib/              Dates, formatting, class utility
services/
  booking/        Availability, pricing, payment boundary, record helpers
  contracts.ts    MovietelleApi contract (guest, staff, snapshot)
  http/           movietelle-api, admin-lists-api, admin Bearer helper, ID upload
  app-data/       Client reducer cache over API snapshot
lib/auth/         Neon Auth (staff sign-in proxy and client)
types/domain.ts   Canonical domain interfaces

server/
  neon.ts         Neon service declarations (deploy from server/)
  migrations/     Postgres schema for guests, reservations, registrations
  src/routes/     Guest, snapshot, staff, admin lists, admin CRUD
  src/admin/      List queries, reservation stay patch merge
  snapshot/       buildAppSnapshot — Postgres rows → AppData JSON
```

All pages under `client/app` remain Server Components; interactivity lives in
imported Client Components.

## D. Technology stack

- Next.js 16.4.6 App Router with Cache Components and partial prefetching enabled
- React 19.3.0 and strict TypeScript
- Tailwind CSS v4 with Turbopack
- Lucide React icons
- Recharts for the dashboard occupancy/revenue chart
- React Hook Form, Zod, and `@hookform/resolvers`
- TanStack Query for server-paginated lists and API-backed queries
- oxlint for linting and Biome for formatting

No shadcn/ui, MUI, Ant Design, Chakra, Mantine, DaisyUI, or other component
library is used. Every UI primitive was implemented in `client/components/ui/`.

## E. Design system

Design tokens are defined in `client/app/globals.css` and exposed as Tailwind
utilities:

| Token     | Value     | Example                             |
| --------- | --------- | ----------------------------------- |
| Primary   | `#D2A09F` | `bg-primary`, `text-primary` (rose) |
| Secondary | `#B88E8D` | `text-secondary` (rose deep)        |
| Canvas    | `#FAF7F2` | `bg-canvas`                         |
| Surface   | `#FFFFFF` | `bg-surface`                        |
| Ink       | `#1C1717` | `text-ink`                          |
| Muted     | `#6E6260` | `text-muted`                        |
| Line      | `#E8E0DC` | `border-line`                       |
| Success   | `#38845B` | `text-success`                      |
| Warning   | `#C28A3D` | `text-warning`                      |
| Danger    | `#C45D55` | `text-danger`                       |

Typography uses Montserrat (brand), Playfair Display (headings), and Inter
(body) on the public site; admin views retain the shared `--m-*` token mapping.
The visual language uses
subtle borders, restrained shadows, 8px control radii, 12px card radii, and a
consistent 4px spacing rhythm. The guest portal is mobile-first; the admin
workspace is desktop-first with a responsive mobile navigation drawer.

The Recharts chart previously bypassed these tokens with literal hex colors. It
now consumes the CSS custom properties (`--m-primary`, `--m-line`, `--m-muted`,
`--m-surface`, `--m-shadow-raised`) for strokes, ticks, gradient stops, active
dots, and tooltip styling.

## F. Domain model and data

`client/types/domain.ts` defines properties, rooms, guests, occupants,
registrations, reservations, payments, check-in/out records, activities, staff
tasks, and workspace settings. **`GET /api/snapshot`** assembles live `AppData`
from Postgres via `server/src/snapshot/build-app-snapshot.ts` with no bundled
seed overlay—create properties, rooms, and reservations through the admin API
first.

Shared selectors in `client/services/selectors.ts` provide:

- Reservation filtering and enrichment
- Registration progress
- Access eligibility evaluation
- Occupancy/revenue series
- Room overlap detection
- Guest directory enrichment
- Payment ledger enrichment

`client/services/http/movietelle-api.ts` implements the API contract.
`movietelleApi` in `services/api.ts` re-exports that client.
`AppDataProvider` hydrates from `GET /api/snapshot` and delegates persisted
guest, staff, booking, and admin actions to the HTTP layer.

Operational chrome is derived from live app state: the navigation badge comes
from the property-scoped `needs_attention` count and the notification feed from
recent activity. Guest lookup forms no longer ship hardcoded demo booking hints.

## G. Guest workflows

`/check-in` validates a booking reference and email through TanStack Query
before revealing any booking details. `/check-in/[token]` runs five validated
steps:

1. Primary guest details
2. Occupants
3. Identification metadata
4. Agreements and privacy consent
5. Review and submit

Drafts are saved per token in `localStorage` and can be resumed. Submitted
registrations show a confirmation state but do not activate access.

`/check-out` and `/check-out/[token]` support departure lookup, a two-item
checklist, and confirmation. Guest check-out is only available after a
reservation is `checked_in`. The lookup form adapts its submit label and demo
hint to the selected registration or check-out flow.

## H. Administrator workflows

The responsive shell provides global search, property scoping, notifications,
and a user menu. All requested navigation destinations are implemented.

Key flows:

- Dashboard metrics, 14-day occupancy/revenue chart, arrivals, departures,
  activity, staff readiness, and an operations queue.
- Reservations with filters, detail dialog, guest-link copying, and
  cancellation confirmation.
- Check-in desk following a `submitted` → `under_review` →
  `ready_for_arrival` → `checked_in` sequence.
- Check-out desk with departure records and staff completion.
- Calendar with month navigation, movement markers, date detail dialog, and
  room overlap detection.
- Property detail editing for manager details, house rules, and access release
  conditions.
- Room list with status counts, filters, editing, and quick status changes.
- Guest directory with identity filters, booking history, and profile edits
  that never expose registration documents.
- Payment ledger with status/method filters, record edits, quick updates,
  refunds, and reservation balance recalculation.
- Settings with Zod-validated save/reset flows, notification preferences, and
  policy messaging (reset restores the last saved workspace snapshot).

## I. State, services, and persistence

App state is separated from UI in `AppDataProvider` (reducer + API hydration).
Client persistence keys:

- `movietelle:selected-property:v1` — global property scope
- `movietelle:registration-draft:${token}` — per-booking registration draft

The provider exposes typed actions for registration submission, review,
approval, access release, arrival confirmation, check-out, cancellation,
guest/profile edits, property and room edits, payment updates, task updates,
settings updates, and stay reassignment (with list query invalidation).
Payment updates also synchronize the linked reservation balance and payment
status. Reservations, guests, and payments tables can page against
`GET /api/admin/lists/*` while desks still use the snapshot cache.

Hydration and time reads happen after mount to keep prerendering safe.

## J. Security and prototype boundaries

- Staff Neon Auth and Bearer JWT verification on admin API routes are
  **required**, followed by organization membership and role checks
  (`owner`/`admin`/`staff`; `PLATFORM_ADMIN_USER_IDS` for platform operators).
  Guest and public marketplace routes stay public; token-in-URL guest flows are
  not end-user login.
- Frontend validation is illustrative and must not replace server-side
  authorization.
- Manual access instructions require `accessReleasedAt` and satisfied release
  conditions.
- Registration, identity approval, access release, arrival confirmation, and
  check-out are separate events.
- There is no QR landing route; lookup never grants access by itself.
- ID files upload to Neon object storage via presigned URLs; registration stores
  `documentKey`. Staff fetch a presigned download via
  `GET /api/staff/reservations/:id/id-document` and approve, reject, or release
  access through separate desk actions (identity approval no longer implies access
  release).
- No real payments, smart locks, email, or SMS delivery are connected.
- `autoReleaseAccess` is persisted in workspace settings but has no consuming
  logic. It is labeled as a saved preference only; the prototype always
  requires staff confirmation. It is not presented as a working feature.

These boundaries are surfaced in the UI and documented in `README.md`.

## K. Shared application shells

Two shell families replace page-owned chrome. Each audience now renders one
consistent structure.

**Admin shell** (`components/layout/admin/`): `admin-shell.tsx` composes
`admin-sidebar.tsx`, `admin-navigation.tsx`, `admin-header.tsx`,
`admin-user-menu.tsx`, `property-switcher.tsx`, and `mobile-navigation.tsx`.
Navigation metadata lives in `nav-config.ts`. The previously hardcoded
check-in badge (`9`) is derived from the property-scoped `needs_attention`
reservation count, hardcoded notifications are replaced by the three most
recent activity records, and the fixed administrator identity is replaced
by the configured workspace name plus an explicit "Demo workspace" label. The
header queue action now opens `/admin/check-in` rather than the guest portal,
and a skip link was added for keyboard users.

**Guest shell** (`components/layout/guest/`): `guest-shell.tsx` composes
`guest-header.tsx`, `guest-content.tsx`, and `guest-footer.tsx`. `/` was moved
into `(guest)` so every public route inherits the same header, content
container, and footer. Page-level `<header>`, `<main>`, and `<footer>` markup
was removed from all guest pages and flow components. The dead
`/booking/mv-7c4a91e38b2d` link was replaced with a working booking-lookup
link, and the footer now carries one honest prototype disclosure.
`GuestShell` accepts `showHeader`/`showFooter` flags for future layout variants.

`PageHeader` remains the single heading component for all admin views.

## L. Shared UI primitives

`components/ui/` is the only source of interface primitives. The refinement
pass strengthened the existing set and added reusable patterns so views no
longer restyle them locally:

- `Button` and `buttonStyles` — six variants, four sizes, loading state with
  `aria-busy`, and reusable classes for `<Link>` elements. Seven local
  link-button constants and all remaining ad-hoc `h-8`/`h-9`/`h-11` button
  markup were removed.
- `StatCard` — six tones, KPI and `compact` layouts, optional click-to-filter
  with `aria-pressed`, and `aria-hidden` icons. It replaced seven hand-rolled
  stat layouts and the deleted duplicate `dashboard/metric-card.tsx`.
- `Skeleton` / `PageSkeleton` — accessible loading placeholders with
  `contentClassName` for layout-specific fallbacks. All 37 inline
  `animate-pulse` blocks, including Server Component Suspense fallbacks, now
  use them.
- Overlays: `Dialog`, `Drawer`, `Dropdown`, `Tabs`, `Tooltip`, and a shared
  `useOverlayFocus` hook.
- Forms and feedback: `Field`, `FormControls`, `Input`/`SearchInput`/`Select`/
  `Textarea`, `FileDropzone`, `Progress`, `Toast`, `Badge`/`StatusBadge`,
  `Card`, `Table`, `Avatar`, `EmptyState`, `DataEmptyState`, and
  `ListErrorState`.
- `StatCardGroup` for aligned KPI rows; `Dialog`/`Drawer` render through a portal
  on `document.body` with `useOverlayFocus`.

Content that used to be embedded in views is now derived or explicitly labeled
as prototype data, including search hints, notification events, navigation
counts, and empty states.

## M. Accessibility and responsive behavior

Accessibility improvements made during refinement:

- `useOverlayFocus` moves focus into `Dialog`/`Drawer`, traps Tab, closes on
  Escape, locks body scroll, and restores focus to the trigger. `Drawer` also
  wires `aria-describedby`.
- `Tabs` and `Dropdown` support arrow, Home, and End keys with roving tabindex
  and `aria-expanded`/`aria-controls` linkage; icon-only dropdown triggers
  accept `ariaLabel`.
- `Switch` exposes `role="switch"`, `aria-checked`, and disabled styling;
  `SearchInput` uses `type="search"` with a default label; error and warning
  toasts are assertive; `Button` exposes `aria-busy`; the file dropzone has
  programmatic descriptions and alert semantics; and tooltip visibility is
  consistent for hover and focus.
- Filterable `StatCard`s expose `aria-pressed`; skeletons and decorative icons
  are hidden from assistive technology; the admin shell adds a skip link.

Responsive improvements:

- Guest portal is mobile-first; the admin workspace is desktop-first with a
  mobile navigation drawer.
- Tables use horizontal overflow containers; the calendar month grid is
  wrapped in a scroll container with a minimum width so narrow viewports no
  longer compress day cells.
- Loading, empty, and error states share the same primitives across views.

Milestone 7 added a Playwright acceptance suite (section N.2, historical).
Milestone 12 removed it; keyboard and ARIA behavior are no longer exercised in
CI. Manual browser QA and a formal assistive-technology audit remain outstanding.

## N. Verification and QA

### N.1 Commands and results (current)

| Command                           | Result (20 December 2026)                          |
| --------------------------------- | -------------------------------------------------- |
| `npm run check`                   | pass — lint, `biome format` (223 files), typecheck |
| `npm run build` (both workspaces) | pass when API/auth env is configured for client    |
| `GET /api/neon/smoke`             | manual on deployed branch                          |
| Guest/staff/public booking (HTTP) | manual/curl with populated Postgres                |

Lint runs per workspace via `client/.oxlintrc.json` and
`server/.oxlintrc.json` extending root `oxlint.base.json`. Format runs once at
the repo root with Biome (`biome.json`, 80-column width).

Next.js 16 constraints handled during implementation:

- Dynamic route `params` values are promises and are awaited behind
  `<Suspense>`.
- URL reads in the admin shell and the new guest deep link were placed behind
  `<Suspense>` so static shells can prerender.
- Time is read only after mount through `TodayProvider`.
- Stale `.next/types` from route moves required clearing `client/.next` before
  verification.

### N.2 Historical Playwright acceptance (removed in `56a313b`)

Before removal, `playwright.acceptance.config.ts` ran **98 tests** (49 desktop +
49 mobile) against `next start` on port 3100 with the API on 3001. Coverage
included guest registration and check-out, administrator desks and paginated
lists, payments, public booking checkout, shared UI keyboard behavior, and all
routed paths except the later-removed `/qr/[propertyId]` route.

That suite is **not** part of the current repo. Reintroducing browser automation
would need fresh configs, seed strategy (Postgres-only), and updated selectors
for the Blush Atelier public shell.

### N.3 Confirmed defects and fixes

Severity reflects user impact in the prototype. Each item was reproduced in the
browser before a source change was made.

1. **High — registration could submit early or swallow the final Continue
   click.** After an agreements validation failure, correcting the checkboxes
   cleared errors on blur, moving the button under the pointer; swapping the
   button from `type="button"` to `type="submit"` also allowed native form
   submission. Fixed by validating on change and keeping one stable button type
   that calls the React Hook Form handler directly on the final step. Regression:
   `registration validates every step, preserves data, and submits once`.
2. **High — draft step was lost on immediate reload.** The draft contained only
   values, so a saved step 2 resumed at step 1. Fixed by persisting
   `{ values, step }`, restoring clamped steps, and retaining backward
   compatibility with plain-value drafts. Regression: `draft survives immediate
   reload and later edits are restored`.
3. **High — guest verification ignored persisted staff changes.** The mock API
   read seed data instead of the provider's persisted state. Fixed with a
   runtime-state bridge read by verification, token lookup, and snapshots.
   Regressions: `guest verification uses persisted staff changes`,
   `refunding a payment restores the reservation balance and blocks access release`.
4. **High — refunds did not restore reservation balance.** Payment balance
   math kept the charged amount after refund and the access gate relied on the
   wrong payment condition. Fixed by recomputing balances from non-refunded
   amounts and requiring `paid` for the payment gate. Regressions:
   `refunding a payment restores the reservation balance and blocks access release`,
   `marking a partial payment paid collects the full reservation total`.
5. **Medium — `Mark paid` used the recorded partial amount.** A partial payment
   settled only its own amount instead of the reservation total. Fixed by using
   `reservation.totalAmount` with the payment amount as fallback. Regression:
   `marking a partial payment paid collects the full reservation total`.
6. **Medium — approval could release access without eligibility.** Approval
   ignored the required payment and arrival-window conditions. Fixed with a
   provider guard and a disabled drawer action that explains the blocking
   reasons. Regression: `staff approval shows property release conditions and
   stays manual`.
7. **Medium — drawer footer actions were off-screen at 1440×900.** `Mark under
   review` sat at y=1011 in a 900px viewport. Fixed with a full-height drawer
   and a `min-h-0` scroll body. Regression: `staff check-in lifecycle keeps
   registration and arrival separate`.
8. **Medium — global search guest deep link did not open the profile.**
   `/guests?guest=…` ignored the query parameter. Fixed by passing the ID from
   the server page, keying the view on it, and resolving the profile from the
   property-scoped directory. Regression: `global search opens the matching
   guest profile`.
9. **Medium — invalid ID uploads were accepted silently.** The dropzone did not
   validate type, extension, or size. Fixed with visible validation and clearing
   the invalid file. Regression: `registration validates every step…`.
10. **Medium — horizontal overflow at narrow widths.** Dashboard chart/cards,
    readiness row, reservation tabs, and a fixed-width skeleton overflowed at
    320/390px. Fixed with `min-w-0`, `ResponsiveContainer minWidth={0}`,
    scrollable tabs, wrapping staff row, and a responsive skeleton.
    Regression: `no horizontal document overflow at 1440/768/390/320px`.
11. **Low — switches reported `aria-checked="true"` when off.** The switch kept
    independent state from the controlled prop. Fixed by deriving the ARIA value
    from `checked`. Regression: `switches expose their real checked state`.
12. **Low — dropdown Home/End did not move focus.** Fixed in the shared dropdown
    keyboard handler. Regression: `dropdown supports Home and End on the first
    and last items`.
13. **Low — mobile navigation Escape and skip-link focus were unreliable.**
    Fixed the Escape handler/focus trap and made the skip-link target
    programmatically focusable. Regressions: `mobile navigation closes on Escape
    and traps focus`, `skip link moves focus into main content`.
14. **Low — uppercase booking tokens were rejected.** Fixed normalization with
    `trim().toLowerCase()` in lookup and check-out. Regression: `accepts a valid
    token in upper case`.

### N.4 Test status classification

| Classification    | Scope                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| Tested and passed | `npm run check`; historical 98/98 Playwright acceptance (pre-`56a313b`)                                       |
| Tested and failed | 0 in the final historical Playwright run                                                                      |
| Not tested        | Current browser regressions, assistive-technology audit, multi-user concurrency, empty-database onboarding UX |
| Not applicable    | Real payment gateway, smart locks, production email/SMS (still out of scope)                                  |

## O. Known limitations and next steps

Current limitations:

- Auth is staff-only and required (Neon Auth JWT + organization membership).
  Roles are `owner`, `admin`, and `staff`. `PLATFORM_ADMIN_USER_IDS` gates the
  platform listing-review desk, but tenant routes still require membership.
  There is no end-user login for guests.
- No real payment processing, smart locks, or transactional notifications.
- `autoReleaseAccess` is a saved preference with no automation behind it.
- Bulk operations are not implemented; some list views still rely on the full
  snapshot for detail drawers while tables page via `/api/admin/lists`.
- Staff task assignment beyond dashboard visibility is not implemented.
- Registration drafts and property scope persist in `localStorage`; authoritative
  records live in Postgres via the API.
- No automated browser suite (removed in milestone 12); formal
  assistive-technology audit still outstanding.
- Empty Neon branches show blank admin/public data until records are created.

Recommended next steps:

1. Confirm Neon Auth env and trusted domains; add custom SMTP per Neon production checklist.
2. Expand Neon Realtime usage beyond admin queue sync where live updates help.
3. Run a formal accessibility audit with assistive technology.
4. Add bulk staff actions and tighten list-cache invalidation after admin edits.
5. Add CI with `npm run check` and optional Neon branch-per-PR; restore targeted
   Playwright or component tests if browser regression risk grows.

## P. Handoff and commit history

Each refinement milestone was committed independently after its own verification
pass. The complete commit trail is:

```text
c506ad3 chore: scaffold Next.js client app
64c1ef8 chore: scaffold Express + TypeScript server
56a4a4a refactor: restructure project as npm workspaces
321cf74 chore: adopt oxlint and Biome across workspaces
5196e92 chore(client): install frontend dependencies and add typecheck script
995b789 feat(ui): establish custom design system and mock data foundation
2879e7f feat(layout): implement responsive admin shell and public entry
71d3f41 feat(dashboard): add operational overview and check-in queue
bae36ca feat(guest): add registration and self-checkout flows
5b2ac24 feat(admin): add reservations and operations desks
00dc7f8 feat(calendar): add occupancy calendar and overlap detection
55fb9fe feat(portfolio): add property and room management
fb55800 feat(guests): add guest directory and profile editing
7c65d11 feat(payments): add payment ledger and balance sync
450df46 feat(settings): add workspace settings and demo data restore
062d46a docs: add frontend development handoff report
d324150 docs: audit frontend architecture for refinement
2b1fd78 refactor(layout): modularize admin application shell
963f483 refactor(layout): modularize guest application shell
df22785 refactor(ui): standardize shared interface components
590dc18 refactor(features): apply shared interface primitives
1985b6c style(ui): refine application visual consistency
4d8fedb docs: expand frontend development report and finalize verification
```

Milestone 7 additions were committed independently in Conventional Commits:

```text
53ea780 fix(mock): align verification, payments, and access gating with persisted state
ede9d33 fix(guest): normalize tokens and preserve registration draft progress
d19d088 fix(ui): repair shared interactions and narrow-viewport layout
92d9a5c test(acceptance): cover production guest and admin workflows
8b316f6 chore(test): add Playwright configuration and dependencies
```

Neon and API milestone (`42c0114`…`30f7916`):

```text
42c0114 feat(server): wire Express API to Neon backend services
cd51090 feat(api): add check-in context endpoint and wire guest wizard
08cdb6a feat(api): persist guest registration submissions on check-in
5da6b95 feat(api): add booking verify endpoint and wire guest lookup flows
66e6462 feat(api): expose admin snapshot and hydrate client from HTTP
aa95de0 feat(api): persist guest checkout and ID uploads on Neon
abdd6e3 feat(api): persist staff check-in and check-out queue actions
9def40b feat(auth): wire Neon Auth for admin sign-in and API JWTs
30f7916 chore(client): track .env.example for Neon Auth setup docs
```

Post–milestone 11 additions (`123b97b`…`ba47f50`):

```text
123b97b refactor(client): remove in-browser mock API and local prototype store
1ce0e49 feat(check-in): add staff ID approve, reject, and separate access release
55699ef feat(api): add paginated admin list endpoints for reservations, guests, and payments
ba47f50 feat(admin): reassign reservation stays with availability and pricing checks
```

Milestone 12 additions (`56a313b`…`abbf85f`):

```text
56a313b refactor: remove demo seed data and Playwright acceptance suite
de48c2c feat(client): apply Blush Atelier brand kit, typography, and property photos
4d013d1 feat(client): overhaul hero section, notch navbar, and location schedule drawer
a9fbc7f fix(booking): load room types and exclude blocked rooms from availability
835ff01 fix(booking): enforce scheduled room blocks
fb58af9 refactor(client): unify StatCardGroup, DataEmptyState, and ListErrorState
1e5b85a fix(client): portal Dialog and Drawer to document.body
d1b5ada chore(client): update UI components, pages, and remove QR landing
e7533d5 chore(tooling): split oxlint by workspace and centralize Biome format
abbf85f docs: add contribution guide and agent commit conventions
```

This documentation update records milestones 9–12.

Start the prototype with `npm run dev:client` and open
<http://localhost:3000>. The root page is the customer-facing booking website;
staff tools are reachable from the dashboard, and guest self check-in remains at
`/check-in`. Use `DEVELOPMENT_STATUS.md` for milestone-level status and this
report for the final handoff.

## Q. Public booking website milestone

### Q.1 Customer routes and shell

The new `(public)` route group owns `/`, `/properties`, `/properties/[slug]`,
`/search`, `/book/[roomId]`, and `/booking/confirmation/[token]`. It composes a
dedicated `PublicShell` with the existing brand, custom typography, and design
tokens. The guest self check-in portal at `/check-in` and the staff workspace
under `/admin` are unchanged in purpose. Staff property routes moved from
`/properties` to `/admin/properties` to resolve the URL collision.

Milestone 12 (Blush Atelier) added property photography on the public storefront
alongside rose/cream tokens and boutique typography in `PublicShell`.

### Q.2 Domain and state model

The booking domain distinguishes:

- `RoomType`: sellable room configuration, capacity, base rate, amenities, and
  descriptive metadata.
- `Room`: a physical room assigned at confirmation.
- `BookingHold`: a time-bound inventory reservation created before payment.
- `BookingAttempt`: guest details, selected dates, payment option, pricing
  snapshot, and lifecycle for one checkout session.
- `PaymentTransaction`: immutable charge/refund records independent of the
  reservation payment summary.
- `ReservationLifecycleStatus` and `PaymentState`: separate reservation and
  payment lifecycles.
- `RoomBlock`: date-based maintenance/owner blocks.
- Pricing, payment, and deposit snapshots stored on confirmed reservations.

All new records live in the existing `AppData` shape and reducer. There is no
parallel reservation store, so public bookings appear immediately in staff
reservations, calendar, payment ledger, and transaction list.

### Q.3 Availability, pricing, and holds

`services/booking/availability.ts` is the single availability source. It uses
half-open date overlap (`checkIn < otherCheckOut && otherCheckIn < checkOut`) so
a departure day is free for the next arrival. It accounts for confirmed and
active reservations, active holds, date blocks, room capacity, cancellation,
expiration, and party size. Holds are persisted with `expiresAt` and revalidated
at every availability and payment operation; a coarse browser clock updates the
UI while mutations still compare real timestamps.

`services/booking/pricing.ts` computes nights, subtotal, tax, total, configured
deposit (percentage or fixed), due-now, and remaining balance. Confirmed
reservations keep the captured snapshot even if settings change later.

### Q.4 Checkout and simulated payment

Checkout collects the lead guest, optional additional guests, requests, payment
option, and payment method. Submitting guest details creates an attempt and a
hold, then shows a persisted countdown. `services/booking/payment.ts` defines
the payment-provider boundary and a simulated implementation with success,
failure, and cancellation outcomes.

The reducer's `booking/confirm` action is idempotent and rechecks hold validity
and physical-room availability inside the state transition. A reservation,
guest, payment, and successful transaction are written together only after
successful payment. Failures and cancellations write a failed/cancelled
transaction and release the hold without creating a reservation. Refresh
resumes the same pending attempt; duplicate clicks are blocked in the UI and by
the state guards.

Successful confirmation generates a unique `MTL-#####` booking reference, a
guest portal token, and a confirmation token, and assigns a physical room. The
confirmation page shows the property contact, assigned room, pricing and payment
snapshots, remaining balance, cancellation policy, and guest portal link.

### Q.5 Settings and staff integration

`/settings` now configures deposit policy/value, hold minutes, tax rate, and the
cancellation policy. Staff see the new lifecycle badge, confirmation link,
pricing snapshot, special requests, additional guests, and remaining balance in
reservation details. Payments include the new records and a charge/refund
transaction ledger; admin refunds append refund transactions while preserving
the existing balance recalculation rules.

### Q.6 Acceptance coverage (historical)

Milestone 8 extended the Playwright suite (`tests/acceptance/public.spec.ts`,
`ui.spec.ts`) with public browsing, checkout outcomes, hold expiry, and admin
integration. Those specs were removed in `56a313b` (milestone 12). Validate
public booking changes with `npm run check` and manual browser QA.

## R. Express API and Neon integration

### R.1 Platform (`42c0114`)

Neon is scoped to `server/` only: `neon.ts`, `hello.ts`, `.neon`, and
`server/.env.local` after `neon deploy`. The Express app loads env via
`load-env.ts`, uses `parseEnv(neon.ts)` for typed credentials, runs SQL
migrations on startup, and exposes `GET /api/neon/config` and
`GET /api/neon/smoke` to verify Postgres, Auth JWKS, object storage round-trip,
deployed Functions, AI Gateway model catalog, and Realtime subscribe.

### R.2 Guest persistence (`cd51090` … `aa95de0`)

| Endpoint                          | Purpose                                      |
| --------------------------------- | -------------------------------------------- |
| `GET /api/guest/check-in/:token`  | Stay context (+ registration when present)   |
| `POST …/registration`             | Upsert registration; reservation `submitted` |
| `POST /api/guest/bookings/verify` | Reference + email → reservation              |
| `POST …/checkout`                 | Guest check-out when `checked_in`            |
| `POST …/id-upload`                | Presigned PUT to Neon `uploads` bucket       |

Postgres tables: `guests`, `properties`, `rooms`, `reservations`, `registrations`
(JSON payloads + operational columns). Create reservations via admin or public
booking; guest tokens come from confirmed stays (no bundled demo seed).

The client wires the registration wizard, booking lookup, check-out flow, and
ID upload path through `httpMovietelleApi`.

### R.3 Admin read model and staff writes (`66e6462`, `abdd6e3`)

- `GET /api/snapshot` returns `buildAppSnapshot()` JSON from Postgres rows only
  (no static seed file overlay).
- `POST /api/staff/reservations/:id/{under-review,approve,reject-identity,release-access,confirm-arrival,checkout}`
  mirrors the check-in desk lifecycle with 409 guards matching the UI.
- `GET /api/staff/reservations/:id/id-document` returns a presigned download for
  uploaded identification.

`AppDataProvider` hydrates from the snapshot API on mount and calls staff
endpoints before updating local activities and check-in/out records.

### R.4 Neon Auth (`9def40b`, `30f7916`)

- Next.js: `createNeonAuth` proxy at `/api/auth/*`, `proxy.ts` protecting staff
  routes while keeping public booking and guest portal paths open.
- `GET /api/admin/access-token` mints a JWT for the Express API via `auth.token()`.
- `adminApiFetch` attaches `Authorization: Bearer` on snapshot and staff calls.
- Express `requireAdminAuth` verifies JWTs with JWKS; **issuer and audience** are
  the Managed Auth URL **origin** (not the `/neondb/...` path suffix).

Required: client `NEON_AUTH_BASE_URL` + `NEON_AUTH_COOKIE_SECRET`; server
`NEON_AUTH_*` from `neon deploy` (JWKS for API verification).

### R.5 Verification notes

- `npm run build` succeeds for client and server workspaces after milestone 9.
- With a deployed branch, `GET /api/neon/smoke` reports all services healthy;
  AI Gateway may list zero billable models until credits are added (catalog
  still returns 200).
- Manual HTTP checks confirmed registration persistence, booking verify, guest
  checkout, staff queue transitions, and JWT-gated snapshot when auth is required.

### R.6 Admin lists and stay edits (`55699ef`, `ba47f50`)

- `GET /api/admin/lists/reservations|guests|payments` — paginated, filterable
  list rows for staff tables (staff Bearer JWT).
- `PATCH /api/admin/reservations/:id` — guest/profile/payment fields as before;
  when `checkIn`, `checkOut`, or `roomId` change, `mergeReservationStayPatch`
  re-checks availability (ignoring the current reservation), holds, blocks,
  and recalculates totals before persisting Postgres + JSON payload.

Client: `admin-lists-api.ts`, `useServerList`, reservations **Edit stay** dialog,
`reassignReservationStay` on `AppDataProvider`.

### R.7 HTTP-only client (`123b97b`)

- Removed `NEXT_PUBLIC_API_URL=mock`, `services/mock/*`, and prototype
  `localStorage`; `movietelleApi` is always `httpMovietelleApi`.
- Historical Playwright config (removed in `56a313b`) started server `:3001` and
  client `:3100` with acceptance hooks for seeded API data.

## S. Production polish milestone (12)

### S.1 Data and QA

- Removed server demo seed and Playwright acceptance assets; snapshot, lists,
  and booking flows assume operators create data through admin/public APIs.
- **`npm run check`** is the automated quality gate (`CONTRIBUTING.md` documents
  contributor workflow and Conventional Commits).

### S.2 Public brand and UX

- **Blush Atelier** theme: rose/cream palette, boutique typography, property
  photos, MovieTelle wordmark.
- Landing hero, morphing public header, carousel section, and schedule
  drawer/modal; performance pass on hero loading and iOS header behavior.

### S.3 Booking and client fixes

- Availability loads room types, excludes blocked inventory, and enforces
  scheduled blocks at checkout; search UI guards invalid date ranges.
- `AppDataProvider` persists property scope and surfaces snapshot load failures.
- Staff desk access-release window matches server `accessEligibility`.

### S.4 Routes and primitives

- Removed `/qr/[propertyId]`; guest entry remains `/check-in` lookup and token
  URLs.
- Shared `DataEmptyState` / `ListErrorState` / `StatCardGroup`; overlays
  portaled to `document.body`.

## T. Backend hardening milestone (13)

Date: 22 December 2026. Focus: authentication/authorization and tenant
isolation, booking/inventory concurrency, transaction integrity, input
validation, error handling, and HTTP integration coverage. Payments,
commissions, and payouts were intentionally out of scope.

### T.1 Tenant isolation and authorization

- **Room writes:** `PUT /api/admin/rooms/:id` upserted on `id` without an
  organization predicate on the conflict branch, so a host admin who supplied
  their own property/room-type IDs could take over another host's room row.
  The conflict update is now restricted to `rooms.property_id =
  EXCLUDED.property_id` (and the insert already requires the property to belong
  to the caller's organization). Covered by a cross-tenant HTTP case.
- **Team management:** `PATCH`/`DELETE /api/admin/organization/members/:userId`
  previously let any admin demote or remove an owner or another admin.
  `canManageMember` now requires an owner to manage owner/admin rows; admins
  keep staff management. The last-owner guard remains.

### T.2 Booking, inventory, and transaction integrity

- **Stay edits:** `PATCH /api/admin/reservations/:id` now writes the reservation
  row and its `room_stay_locks` reservation lock inside one transaction via
  `syncReservationStayLock`. Cancelling or expiring a stay releases the lock,
  reassigning dates/room refreshes it, and an exclusion-constraint conflict
  rolls back with `409` instead of leaving stale or missing inventory locks.
- **Advisory checks:** snapshot availability checks still run first for
  friendly errors; the Postgres exclusion constraint is the authoritative
  concurrency guard.

### T.3 Guest lifecycle and input validation

- **Registration:** `POST /api/guest/check-in/:token/registration` rejects
  edits once the registration is `submitted`, `under_review`, or `approved`, or
  the stay is past arrival (`409`), preventing a guest token from resetting
  staff-reviewed state. Staff rejection sets `in_progress`, which remains
  editable.
- **Public booking:** `parseBeginBookingInput` validates adults/children as
  bounded integers, guest name and email, payment option/method, additional
  guest names, special-request length, and overall guest caps before pricing,
  inventory, or persistence.

### T.4 Error handling

- The Express error middleware maps body-parser `4xx` failures to `400`
  (`413` for oversized bodies) instead of logging them as `500`. Genuine server
  errors still return a generic `500`.

### T.5 Verification

- `npm run lint`, `npm run format:check`, and `npm run typecheck` pass.
- Unit tests: 18 pass, including the new `parseBeginBookingInput` cases.
- HTTP integration suites, run individually against the configured Neon
  database: tenancy security 20/20, organization team 5/5, guest booking 10/10,
  staff lifecycle 8/8, room stay locks 4/4, resource ownership 3/3.
- The full `npm run check` (which also runs the DB suite) hit a transient Neon
  `read ETIMEDOUT`; the affected suites passed individually afterwards.

### T.6 Remaining risks

- Concurrent finalization of one booking attempt is not fully idempotent, and
  an attempt stuck in `PROCESSING` needs operator cleanup.
- `guests` rows are shared across organizations, so profile fields can be
  overwritten by any host linked to that guest.
- Invite acceptance trusts the email in the verified JWT; Neon Auth email
  verification semantics are assumed.
- Migration inventory suites were not re-run after this change set (no
  migrations changed), and the full suite remains dependent on a reachable
  shared database.

## U. Booking reliability and guest isolation milestone (14)

Date: 22 December 2026. Focus: idempotent booking-attempt finalization,
tenant-owned guest profiles, and verified-email invite acceptance. Payments,
commissions, and payouts were out of scope.

### U.1 Booking attempt finalization

- **Atomic claim:** `booking_attempts` is claimed with a conditional
  `UPDATE ... WHERE status = 'PENDING_PAYMENT'` before simulated payment. The
  claim writes `paymentState = 'PROCESSING'`, `processingStartedAt`, and a
  unique `processingToken`.
- **Guarded finalization:** success, failure, expiry, and inventory-conflict
  writes are conditional on the processing token. A superseded request rolls
  back its reservation/hold conversion instead of overwriting a committed
  booking.
- **Retries:** an attempt already confirmed returns the original reservation
  and confirmation token; a retry cannot create a second reservation.
- **Stuck processing:** a claim older than two minutes is reclaimable after a
  crash. A fresh claim returns `409` so the same attempt cannot be paid twice.

### U.2 Tenant-owned guest profiles

- Migration `018_guest_organization_ownership` adds `guests.organization_id`,
  assigns legacy rows, duplicates guests shared by multiple organizations, and
  moves each organization's reservations and `guestId` payload references to
  its own copy.
- A `reservations` trigger rejects any guest/property organization mismatch.
- Admin guest upserts, checkout guest writes, registration profile updates,
  snapshot and list queries, check-in lookup, booking verification, and
  confirmation lookup all enforce the same organization relationship.
- Same-email guests booked with two hosts now resolve to two independent rows.

### U.3 Verified-email invites

- Neon Auth JWT user claims include Better Auth's `emailVerified`. The API now
  reads that claim into `VerifiedAdminUser`.
- Pending organization invites are applied only when `emailVerified === true`.
  Unverified users keep existing memberships but cannot claim new invites.
- `docs/PRODUCTION_AUTH.md` documents the requirement and SMTP dependency.

### U.4 Verification

- `npm run lint`, `npm run format:check`, and `npm run typecheck` pass.
- Unit suite: 18 pass.
- HTTP integration suites, run individually against the configured Neon
  database: guest booking 14/14, organization team 6/6, tenancy security 20/20
  (one transient `ECONNRESET` re-ran successfully), staff lifecycle 8/8, room
  stay locks 4/4, resource ownership 4/4, migration inventory compat 4/4,
  migration inventory recovery 2/2.
- Migration 018 applied successfully to the configured database, including
  legacy guest rows without reservations.

### U.5 Remaining risks

- The two-minute stale-claim window is a liveness tradeoff. A real payment
  provider also needs an idempotency key; the simulated provider has none.
- Legacy guests with no reservation were assigned to the default or first
  organization and may need operator re-homing.
- Invite acceptance trusts the primary email and `emailVerified` claim in the
  JWT; multi-email accounts are not considered.
- The full `npm run check` still depends on a reachable shared database and can
  fail on transient Neon connection resets.

## V. Host platform, marketplace, and multi-tenancy (21 December 2026)

This milestone (undocumented at the time and recorded here) turned the single-workspace
app into a multi-tenant host marketplace.

### V.1 Tenancy, membership, and roles

- Migrations `007_organizations` and `008_organization_members` add
  `organizations` (slug + JSON payload), `properties.organization_id`, and
  `organization_members` with roles `owner` > `admin` > `staff`.
  `017_organization_member_invites` adds email invites; `006_staff_profiles`
  supplies member display names.
- `server/src/tenancy/organization.ts` resolves the tenant from
  `X-Organization-Slug`, falling back to `DEFAULT_ORGANIZATION_SLUG` (`default`).
  The client derives the slug from `/hosts/[slug]` and sends the header
  (`client/services/http/organization-headers.ts`).
- Middleware order: `requireAdminAuth` → `requireOrganization` →
  `requireOrganizationMembership` → `requireOrganizationRole`. Pending invites
  are applied on first authorized request only for verified emails.
- Platform administrators are an env allowlist (`PLATFORM_ADMIN_USER_IDS`), not a
  database role, and use the cross-host listing review desk. They still need an
  organization membership for tenant-scoped routes.

### V.2 Host-scoped staff desks

- `/hosts/[slug]/…` mirrors every staff desk (dashboard, reservations,
  check-in/out, calendar, properties, rooms, guests, payments, settings).
- The legacy global paths render `HostDeskRedirect`: a single membership
  redirects straight to its desk, multiple memberships show a picker, and the
  header switcher moves between workspaces.
- `AdminShell` derives its navigation base from the active host path; the
  admin layout requires a session (section W).

### V.3 Marketplace and storefronts

- Public `/explore` lists marketplace-visible hosts (property count, starting
  rate, review summary, verified flag); `/explore/search` searches stays across
  hosts with dates, party size, text, and max total.
- `/hosts/[slug]` is the host storefront, with host-scoped property, search, and
  booking routes. `/become-a-host` creates a new host workspace.
- `GET /api/public/marketplace/*`, `/api/public/tenant`, and `/api/public/catalog`
  serve the catalog; `HostSlugScope` sets the tenant header on storefront routes.

### V.4 Listing workflow

- Host listings are `pending` → `approved`/`rejected` (rejected hosts may
  resubmit). Property listings add `draft` and move `draft`/`rejected` →
  `pending` → `approved`/`rejected`.
- Listing state lives in the organization/property JSON payloads, not a separate
  table. `server/src/tenancy/listing-status.ts` defines the states and SQL
  visibility clauses.
- Publication readiness (`property-publication-readiness.ts`) checks identity,
  location, description, manager contact, check-in/out times, amenities, and
  bookable room types/rooms before submission.
- Platform review is at `/platform/listings`
  (`GET/PATCH /api/admin/marketplace/{listings,property-listings}`); hosts and
  admins submit from property settings. Booking checkout enforces that both host
  and property are approved.

### V.5 Reviews and trust

- `009_host_reviews.sql` stores one optional guest review per reservation
  (rating 1–5, comment). Guests can review at check-out.
- Storefronts and marketplace cards show rating summaries; the verified-host
  badge is computed (at least three reviews and average rating ≥ 4) in
  `server/src/public/list-marketplace-hosts.ts`.

### V.6 Coverage

- New HTTP integration suites cover tenancy security, organization team
  management, staff lifecycle, guest booking, room stay locks, and resource
  ownership; unit tests cover role ranking, ownership, and snapshot filtering.

## W. Session-gated staff workspace (22 December 2026)

Committed as `a933061`, `260c792`, `3a6f73e`, and `adf730f`.

- `client/app/(admin)/layout.tsx` is an async Server Component with
  `instant = false`: it reads the Neon Auth session and redirects to
  `/auth/sign-in` when absent, so protected UI is never rendered first.
- A shared `useMounted` hook (`client/lib/use-mounted.ts`) keeps the first client
  render identical to the server output, then swaps in session state. It
  replaced server-only `isNeonAuthConfigured()` checks in the staff header, host
  onboarding, and staff profile settings.
- The admin shell scopes navigation to the active `/hosts/[slug]` workspace
  rather than global paths.

Verification: lint, format, and typecheck are covered by `npm run check`; the
four fixes were committed individually. Browser behavior is covered by manual
QA.
