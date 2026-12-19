# Architecture

- **Status:** Approved (2026-12-18, product owner). Product decisions are recorded in DECISIONS.md Part B.
- **Applies to:** MVP (PRD v0.1)
- **Related:** [DATA_MODEL.md](DATA_MODEL.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) · [ROADMAP.md](ROADMAP.md) · [DECISIONS.md](DECISIONS.md)

> Items marked **(ADR-n)** point to a proposed decision in DECISIONS.md. Items marked **(OQ-n)** point to an open question that the product owner must answer before the affected milestone is built.

---

## 1. Goals that drive the design

1. **Correct state transitions.** A worker must never be hired without accepting, and an engagement must never exist without both parties confirming the terms (PRD §1.4, §5.5, §15.10).
2. **Privacy by construction.** Exact coordinates and addresses must not be reachable through any public read path. The schema is shaped so that a mistake in a query cannot leak them (PRD §8, MAT-09).
3. **Defense in depth.** Server-side authorization is the first layer and RLS is the second. Neither one is trusted alone (PRD §13.1).
4. **Explainable, deterministic matching.** Matching uses no LLM, every run carries a version tag, and outcomes can be audited (PRD §7, §12.1).
5. **Simple to run for a solo developer.** One deployable app, one database and no microservices (PRD §13.1).

---

## 2. Technology stack (ADR-1)

| Layer | Choice | Why it is required |
|---|---|---|
| Web framework | Next.js (App Router) | One TypeScript codebase for UI, Server Components (reads) and Server Actions (mutations) |
| Language | TypeScript, `strict: true` | Shared types between UI, server and DB-generated types |
| UI | Tailwind CSS + shadcn/ui (Radix primitives) | Accessible primitives (focus, keyboard, dialogs) for PRD §14 accessibility; components are copied into the repo rather than pulled in as a runtime dependency |
| Backend platform | Supabase: Postgres, Auth, Storage, Realtime | Managed Postgres with RLS, email/phone auth, private buckets, and Realtime for messages and notifications |
| Geospatial | PostGIS, installed in the `extensions` schema | `geography` type, `ST_DWithin`, GiST indexes (MAT-08) |
| Validation | Zod | One schema validates both form input and server input |
| DB client | `@supabase/supabase-js`, `@supabase/ssr` | Cookie-based sessions in Server Components and Actions |
| Unit/component tests | Vitest + React Testing Library | Fast TS-native tests |
| E2E tests | Playwright | Real browser journeys (PRD §15.15) |
| DB tests | pgTAP via `supabase test db` | Tests RLS and RPCs inside Postgres as different roles; ships with the Supabase CLI |
| Local DB / migrations | Supabase CLI | `supabase start`, `supabase migration new`, generated types |
| Package manager | pnpm | Reproducible installs |
| CI | GitHub Actions | Runs the gates in §10 |

**Packages pulled in by shadcn/ui** (added in M1; part of the UI row above): `radix-ui` (primitives), `class-variance-authority` (component variants), `cn` (class-name merging; shadcn's replacement for `clsx` + `tailwind-merge`, published by the shadcn maintainer with npm provenance), `lucide-react` (icons), `tw-animate-css` (animations). `server-only` (marks server modules) and `zod` were also added in M1. M1 dropped `vite-tsconfig-paths` because Vite resolves tsconfig paths natively.

**Not in the MVP:** an ORM (Supabase client + RPC + generated types is enough, and an ORM would bypass RLS if it connected as a privileged role), Redis, queues, date libraries (`Intl` is used instead), i18n frameworks (OQ-13), LLMs, payment SDKs. Adding any of these needs a new ADR.

**Hosting:** not chosen yet (OQ-14). The design avoids host-specific features. Scheduled work is triggered from the database (§7), so it does not depend on the host's cron.

---

## 3. System context

```mermaid
flowchart LR
  B[Browser<br/>responsive web] -- HTTPS: pages, Server Actions --> N[Next.js server<br/>modular monolith]
  B -- Auth session, Realtime subscribe<br/>publishable key + user JWT --> S[(Supabase<br/>Postgres + PostGIS<br/>Auth / Storage / Realtime)]
  N -- user-scoped client<br/>RLS enforced --> S
  N -- privileged client (secret key)<br/>jobs, moderation, avatar files --> S
  S -- pg_cron + pg_net<br/>every minute --> N
  N -- provider interface --> G[Geocoding provider<br/>TBD]
```

---

## 4. Module layout (modular monolith)

```
src/
  app/                          Routes, layouts, loading/error states. No business logic.
    (public)/                   Landing, listing browse, policy pages
    (auth)/                     Sign up / in / recover, auth callback
    (app)/                      Signed-in dashboard (client + worker sections)
    admin/                      Moderation dashboard (staff only)
    api/jobs/tick/route.ts      Secret-protected job endpoint (§7)
  modules/
    <module>/
      domain/                   Pure TS: types, state machines, scoring, rules. No I/O.
      schemas.ts                Zod input schemas
      service.ts                import 'server-only'. Authorization + orchestration.
      queries.ts                import 'server-only'. Read models for Server Components.
      actions.ts                'use server'. Thin: parse → service → revalidate.
      components/               Module UI
  lib/
    supabase/server.ts          User-scoped client (cookies)
    supabase/browser.ts         Browser client (auth + Realtime only)
    supabase/admin.ts           import 'server-only'. Secret key (bypasses RLS). Only jobs/, moderation/ and profiles/avatar-storage.ts may import it.
    geo/                        GeocodingProvider interface + adapters
    money.ts, time.ts           IDR formatting (integer only), UTC ↔ user timezone
    i18n/                       Typed dictionaries (id-ID first)
supabase/
  migrations/                   Version-controlled SQL (the only way schema changes)
  seed.sql                      Fake local/staging data only
  tests/                        pgTAP tests
tests/
  integration/                  Vitest against local Supabase
  e2e/                          Playwright
```

**Modules:** `identity`, `profiles`, `skills`, `worker-settings`, `listings`, `gigs`, `matching`, `invitations`, `engagements` (includes agreement terms), `messaging`, `notifications`, `reviews`, `safety` (blocks, reports), `moderation`, `jobs`.

**Boundary rules (enforced by ESLint `no-restricted-imports` once scaffolded):**
- A module may import another module's `service.ts` or `domain/` exports only. It may not reach into another module's tables directly.
- `lib/supabase/admin.ts` may be imported only from `modules/jobs`, `modules/moderation` and `modules/profiles/avatar-storage.ts` (ADR-3 amendment), enforced by ESLint.
- `domain/` must not import Next.js, Supabase or anything that does I/O.
- Client components never import `service.ts`, `queries.ts` or `admin.ts`. `import 'server-only'` makes such an import fail the build.

---

## 5. Request and data flow

### 5.1 Reads
Server Components call `modules/*/queries.ts`, which uses the **user-scoped** Supabase client, so RLS applies. Public pages (listing browse, public profiles) read from **public views or RPCs**, which return only public columns: area label, distance band, never coordinates.

### 5.2 Mutations

```mermaid
sequenceDiagram
  participant UI as Client component (form)
  participant A as Server Action
  participant SV as Module service
  participant DB as Postgres (RPC, RLS)
  UI->>A: FormData
  A->>A: Zod parse (reject on failure)
  A->>SV: typed input + session
  SV->>SV: authenticate, check rate limit, check capability/ownership
  SV->>DB: rpc('accept_invitation', {id}) as the user
  DB->>DB: auth.uid() check, SELECT … FOR UPDATE, transition guard, write event row
  DB-->>SV: new state or typed error
  SV-->>A: Result<T, DomainError>
  A-->>UI: revalidate + result
```

**Rules (ADR-3):**
1. **The browser never writes to tables.** The browser Supabase client is used only for auth (sign in/up/out, recovery) and Realtime subscriptions. RLS still denies writes from the browser, so a tampered client cannot bypass this.
2. **The server uses a user-scoped client** for all user actions, so RLS is a second layer under the service-layer checks.
3. **State transitions are Postgres functions** (`SECURITY DEFINER`, `search_path = ''`, `EXECUTE` granted to `authenticated` only). Each one: resolves the caller's profile from `auth.uid()` (it never trusts an id passed in by the client), locks the target row, checks the transition table, checks participation, blocks and suspension, then writes the new state and an append-only event row, all in one transaction. Tables that carry a state column have **no direct UPDATE grant** to `authenticated`.
4. **Plain content edits** (profile bio, listing description, skills) may use ordinary UPDATE under owner-only RLS policies, after server-side Zod validation.
5. **The privileged client** (secret key) is used only for (a) the job processor, (b) moderation actions, and every moderation action writes `moderation_actions` in the same transaction, and (c) writing and deleting avatar files after server-side re-encoding (ADR-3 amendment).

### 5.3 API surface

| Kind | Used for | Notes |
|---|---|---|
| Server Components + `queries.ts` | All page reads | RLS-scoped |
| Server Actions | All user mutations | Zod-validated; CSRF is covered by Next.js action origin checks |
| Postgres RPC | Transitions, eligibility search, public search, rate-limit check | The canonical business rule enforcement |
| Route handler `POST /api/jobs/tick` | Scheduled work | Requires the `JOBS_SECRET` bearer token; idempotent |
| Page `/auth/confirm` + Server Action `confirmEmailLink` | Links in auth emails (confirm sign-up, reset password, email change) | The page only shows a Continue button; the token is verified on the explicit POST (blocks login CSRF and link scanners, M3 security review) |
| Supabase Realtime | New messages, notifications | Postgres changes filtered by RLS |

There is no public REST/GraphQL API in the MVP. The PostgREST endpoint Supabase exposes is reachable with the publishable key (anon role), so **RLS must be correct as if it were the public API**, and it is tested that way.

### 5.4 Service-layer RPC catalogue (initial)

| RPC | Caller | Module |
|---|---|---|
| `complete_onboarding(account_type, display_name, age_attested, …)` | authenticated | profiles |
| `set_capabilities(client bool, worker bool)` | owner | profiles |
| `publish_gig(gig_id)`, `cancel_gig(gig_id, reason)` | gig owner | gigs |
| `search_eligible_workers(gig_id, cursor)` | gig owner | matching |
| `search_public_listings(filters, cursor)` | anon/authenticated | listings |
| `create_invitation(gig_id, worker_profile_id, listing_id?, terms)` | gig owner | invitations |
| `respond_invitation(invitation_id, 'accept'\|'decline')` | invited worker | invitations |
| `withdraw_invitation(invitation_id)` | gig owner | invitations |
| `propose_terms(invitation_id, terms)`, `confirm_terms(invitation_id, version)`, `abandon_terms(invitation_id, reason)` | either participant | engagements |
| `transition_engagement(engagement_id, action, reason?)` | participant per §8.5 | engagements |
| `start_match_run(gig_id)`, `stop_match_run(run_id)` | gig owner | matching |
| `submit_review(engagement_id, rating, text)` | participant | reviews |
| `create_block(profile_id)`, `remove_block(profile_id)` | authenticated | safety |
| `create_report(target_type, target_id, category, text)` | authenticated | safety |
| `moderate(target_type, target_id, action, reason)` | staff | moderation |
| `process_due_work(now)` | service role only | jobs |
| `check_rate_limit(bucket, limit, window)` | internal (called by other RPCs) | safety |

---

## 6. Matching architecture (ADR-4)

The PRD requires both "keep matching logic in a server-side module with unit tests" and "keep geospatial queries in the database". The work is split along those lines.

```mermaid
flowchart LR
  G[gig_request] --> E["SQL: eligible_workers(gig)<br/>hard filters (§7.1 PRD)"]
  E -->|candidate rows + raw features| S["TS: scoreCandidates(features, config)<br/>scoring_version = 'v1'"]
  S --> R[ranked list + reasons]
  R -->|manual| UI[Search results UI]
  R -->|automatic| MR[(match_runs + match_candidates snapshot)]
  MR --> I[create_invitation RPC]
  UI --> I
```

**Hard filters (SQL, `eligible_workers`).** All of these must pass:
- Profile `status = 'active'`, `is_worker_enabled`, contact verified, not suspended.
- Worker has ≥1 required skill, either directly or through a mapped alias. **(OQ-15:** must the worker have *all* required skills, or at least one? PRD §7.1 says "contains the required skill"; §7.3 shows "Matches 3 of your 4". The proposal is ≥1 to pass, with coverage feeding the score.)
- Worker's `accepts_physical` / `accepts_remote` matches the gig delivery mode.
- No block in either direction.
- No confirmed or in-progress engagement overlapping the gig's schedule window (only when the gig has a concrete window).
- Physical only: `ST_DWithin(worker_point, gig_point, LEAST(gig.radius_m, worker.travel_radius_m))` (**OQ-1**). Remote: no distance filter (MAT-05).
- Strict budget ceiling: only applied if the client marks the budget strict **and** the worker has a comparable listing price. (OQ-16, approved: optional "strict budget" checkbox on the gig.)
- Gig category `policy_status = 'allowed'`.
- Excludes the client's own profile, since one profile can be both client and worker.

The function returns **raw features only**: skill coverage, distance in metres (rounded internally and never returned to the client), availability flags, price fit, completed count, response stats. It does not return coordinates.

**Scoring (TS, pure, `modules/matching/domain/score.ts`).**
- Weights come from a versioned config (`v1` = the PRD §7.2 provisional weights: 40/20/15/15/10). Remote gigs re-normalise the distance weight away.
- Missing history gets a neutral score (for example, the reliability component = 0.5), so new workers are not buried (PRD §7.2).
- Ties are broken by a stable key (`hash(run_id, worker_id)`), which spreads ties instead of always favouring the oldest account while staying deterministic and reproducible.
- Each candidate gets 2–4 reason codes (`SKILLS_MATCH {n,m}`, `WITHIN_RADIUS {km}`, `AVAILABLE`, `PRICE_IN_BUDGET`). The UI renders them through i18n. A raw numeric score is not shown to clients (PRD §7.3).
- No sensitive or protected characteristics are inputs. The feature list is closed and reviewed in code review.

**Manual discovery** calls eligibility + scoring on demand with cursor pagination. **Automatic matching** does the same once at run start, snapshots the ranked list into `match_candidates` (with score components and `scoring_version`), and then walks the snapshot. Before each invite it re-checks the hard filters for that one candidate. Changing weights is a product decision and needs human approval (AGENTIC_WORKFLOW §8).

---

## 7. Background work (ADR-5)

**Work items:**
1. Expire pending invitations whose `expires_at ≤ now()`.
2. Advance running match runs whose current invitation is expired or declined (invite the next eligible snapshot candidate, or mark the run `exhausted`).
3. Expire gig requests whose deadline has passed (**OQ-12**).
4. Prune `rate_limits` windows.

**Design:**
- **Lazy correctness.** Every transition RPC treats `status = 'pending' AND expires_at ≤ now()` as expired: it cannot be accepted, and it is shown as expired. A late or missed scheduler run can only delay notifications and auto-advance. It can never allow an invalid acceptance.
- **One idempotent processor (as built, M16).** `private.process_due_work()` handles each item in bounded batches with `FOR UPDATE SKIP LOCKED`. Running it twice is harmless. Run advancement also happens synchronously: declines advance the run inside the same transaction (trigger).
- **Trigger (as built, M16).** `pg_cron` calls `private.process_due_work()` directly inside the database every minute (job `qerjaan-process-due-work`). There is no web route and no shared secret, so it works on any host. The planned `pg_net` → `/api/jobs/tick` design was dropped because all work is SQL.
- **Clock injection.** `now` is a parameter, which makes expiry deterministic in tests.

---

## 8. State machines

Each transition lists: **trigger (actor)** · **guard** (checked inside the RPC). An event row is written on every transition (`*_events` or the `status_history` jsonb, see DATA_MODEL). The same tables live in `modules/*/domain/*-machine.ts` for UI affordances and unit tests. pgTAP tests verify that the SQL allows exactly the same edges.

### 8.1 Gig request

```mermaid
stateDiagram-v2
  [*] --> draft: create (client)
  draft --> open: publish (owner) · required fields valid, category allowed, owner is client-enabled & verified
  draft --> [*]: delete draft (owner)
  open --> filled: system · an engagement for this gig became confirmed
  open --> cancelled: cancel (owner) · closes pending invitations, stops match runs
  open --> expired: system job · deadline passed (OQ-12)
  filled --> open: system · engagement cancelled AND reopen policy allows (OQ-8)
  filled --> cancelled: cancel (owner) · only if engagement cancelled
```

- Moderation `is_hidden` is a separate flag, not a state. Hidden gigs are invisible to everyone except the owner and staff, and they cannot receive new invitations.
- Editing an `open` gig: content edits are allowed. Changes to skills, mode, location or budget restart any running match run? **(OQ-17,** proposal: block material edits while invitations are pending.)

### 8.2 Invitation

```mermaid
stateDiagram-v2
  [*] --> pending: create_invitation (gig owner) · gig open, not hidden; worker eligible; no block; no duplicate active (GIG-08); rate limit
  pending --> accepted: accept (invited worker) · now < expires_at, gig still open
  pending --> declined: decline (invited worker) · optional reason
  pending --> expired: system/lazy · now ≥ expires_at
  pending --> withdrawn: withdraw (gig owner)
  pending --> closed: system · gig filled/cancelled, block created, either party suspended
  accepted --> converted: both confirm same terms version → engagement created
  accepted --> abandoned: abandon_terms (either party) or terms timeout: 24 h (OQ-6)
  accepted --> closed: system · gig cancelled, block, suspension
```

"Active" for the duplicate rule (GIG-08) means `pending` or `accepted`.

### 8.3 Agreement terms (pre-engagement)

```mermaid
stateDiagram-v2
  [*] --> v1_proposed: on accept · seeded from invitation terms
  v1_proposed --> vN_proposed: propose_terms (either) · new version, both confirmations cleared
  v1_proposed --> confirmed_by_one: confirm_terms(version) (either)
  confirmed_by_one --> vN_proposed: propose_terms (either) · clears confirmations
  confirmed_by_one --> engagement_confirmed: confirm_terms(same version) (other party)
```

The confirmation must name the version it confirms, so a party can never confirm terms that changed after they read them. The engagement is created **inside the same transaction** as the second confirmation, with a frozen copy of the terms: scope, deliverables, price (bigint IDR), price type, due date, delivery mode, payment arrangement note. The confirmation UI shows the external-payment disclaimer (ENG-05).

### 8.4 Automatic match run

```mermaid
stateDiagram-v2
  [*] --> running: start_match_run (gig owner) · gig open, matching_mode=auto, no other active run (OQ-4)
  running --> running: system · current invite declined/expired, attempts < max → invite next eligible candidate
  running --> awaiting_terms: system · current invite accepted
  awaiting_terms --> succeeded: engagement confirmed
  awaiting_terms --> paused: terms abandoned or 24 h timeout (OQ-6)
  paused --> running: resume_match_run (gig owner)
  paused --> stopped: stop_match_run (gig owner)
  running --> exhausted: system · no eligible candidates left or attempts = max_attempts
  running --> stopped: stop_match_run (gig owner) · pending invite withdrawn? (OQ-5)
  awaiting_terms --> stopped: stop_match_run (gig owner)
  running --> cancelled: system · gig cancelled/hidden
  awaiting_terms --> cancelled: system · gig cancelled/hidden
```

- At most **one pending invitation per run** at any time (partial unique index, PRD §7.4).
- `invitation_expiry` and `max_attempts` are read from `app_config` and **snapshotted onto the run**, so changing the config later does not affect a run that is already in progress (PRD §5.5: "configurable rather than hard-coded"; values are OQ PRD-7).
- The client is notified of every accept, decline and expiry (MSG-04).

### 8.5 Engagement

```mermaid
stateDiagram-v2
  [*] --> confirmed: created by confirm_terms (both)
  confirmed --> in_progress: mark_started (either party)
  confirmed --> cancelled: cancel (either party) · structured reason (ENG-08)
  in_progress --> completion_submitted: submit_completion (worker)
  in_progress --> cancelled: cancel (either party) · reason
  completion_submitted --> completed: confirm_completion (client)
  completion_submitted --> in_progress: request_changes (client) · OQ-7; no auto-complete
  confirmed --> under_review: report on engagement (either)
  in_progress --> under_review: report on engagement (either)
  completion_submitted --> under_review: dispute/report (either)
  under_review --> confirmed: moderator · restore previous
  under_review --> in_progress: moderator · restore previous
  under_review --> completion_submitted: moderator · restore previous
  under_review --> completed: moderator
  under_review --> cancelled: moderator
```

- Only a moderator can exit `under_review`, and the allowed exits are **OQ-8**. The proposal is: restore the previous state, `completed` or `cancelled`. Every moderator exit writes `moderation_actions`.
- Reviews are allowed only when `status = 'completed'`, one per party (ENG-06).
- Payment self-report (ENG-04, P1) is a **separate column per party** (`client_payment_report`, `worker_payment_report`). It is not an engagement state. The UI never shows "paid" unless the client reports paid **and** the worker confirms received (PRD §10).

---

## 9. Cross-cutting concerns

| Concern | Approach |
|---|---|
| Money | `bigint` whole rupiah in `*_idr` columns; `currency text check (currency = 'IDR')`. Formatting with `Intl.NumberFormat('id-ID', {style:'currency', currency:'IDR', maximumFractionDigits:0})`. Ranges are stored as min/max columns with `CHECK (min <= max)`. Zod schemas accept integers only. |
| Time | All columns are `timestamptz`, and the server runs in UTC. `profiles.timezone` (IANA, default `Asia/Makassar`, WITA: OQ-23) is used for rendering. Dates-only (for example, a due date) are stored as `date` plus a timezone note, or as `timestamptz` end of day in the user's zone (decided per field in DATA_MODEL). |
| i18n | `id-ID` primary. Typed dictionaries in `lib/i18n` (OQ-13). Reason codes and error codes are translated in the UI, never stored as prose. |
| Errors | Services return `Result<T, DomainError>` with stable codes (`INVITATION_EXPIRED`, `NOT_PARTICIPANT`, …). RPCs raise `SQLSTATE` codes mapped to these: standard codes where they fit (`42501` permission denied, `23505` unique violation, `22023` invalid parameter) and custom codes in the `QJ` class for domain errors (`QJ429` = `RATE_LIMITED`; `QJ403` = `EMAIL_NOT_CONFIRMED`; `QJ409` = state conflicts such as `ALREADY_ONBOARDED`, `LISTING_ARCHIVED`, `INVALID_TRANSITION`; `QJ422` = `AGE_ATTESTATION_REQUIRED`; later codes are listed here as they are added). No stack traces reach the client. |
| Observability | Structured server logs with request id, profile id (not email/phone) and error code. Error reporting provider chosen before beta (PRD §14). |
| Notifications | `notifications` rows are written inside the same transition RPC (MSG-04), and Realtime pushes them. Email and push are P1 (MSG-06). |
| Rate limiting | `private.check_rate_limit()` counts inside the caller's transaction, so a call that fails later (validation, permission, not found) rolls its count back. Spam-prone actions (invitations, messages, reports, searches) therefore consume their limit in a **separate, committed step before** the transition RPC runs, and failed attempts still count. The exact mechanism (a dedicated rate-limit RPC called by the service layer, using the caller's profile id as subject) is built with its first caller in M11. |
| Geocoding | `GeocodingProvider` interface (`search(text) → {label, point}`, `reverse(point) → label`). The MVP may launch with manual pin plus area selection only (MAT-07). The vendor is a PRD open decision (#10). |
| Accessibility | shadcn/Radix primitives, a labelled form pattern, status shown with text plus icon (not colour alone), and Playwright with axe checks on core pages (P1, which adds `@axe-core/playwright`, justified in an ADR at that time). |

---

## 10. Testing strategy

| Layer | Tool | What it must cover | Runs |
|---|---|---|---|
| Unit | Vitest | State-machine tables (every allowed and forbidden edge); scoring (weights, neutral new-worker treatment, remote re-normalisation, deterministic tie-break, reason codes); radius maths helpers; money (integer-only, formatting, range validation); time (UTC ↔ WIB/WITA/WIT, DST-free but tested for other zones); Zod schemas | Every commit |
| Component | Vitest + RTL | Forms show validation errors, status badges use text, disclaimers are rendered on terms/payment UI | Every commit |
| Database | pgTAP (`supabase test db`) | **Every cell of the RLS matrix** (SECURITY_AND_PRIVACY §4) as anon, owner, counterparty, unrelated user and moderator; every transition RPC (legal edge succeeds, illegal edge raises, wrong actor raises, expired invitation cannot be accepted); constraints (GIG-08 duplicate index, one review per party, IDR checks); PostGIS boundaries at 4 999 m / 5 000 m / 5 001 m and the min(client, worker) radius rule; remote gigs ignore distance; public views/RPCs return **no** coordinate or address columns (column-list assertion); block in either direction excludes candidates | Every PR |
| Integration | Vitest + local Supabase | Service-layer authorization (IDOR attempts with foreign ids); `processDueWork` with injected clock: expiry → next candidate → exhausted; manual and auto flows reuse the same invitation service; rate limiting | Every PR |
| E2E | Playwright + local Supabase + Mailpit | The six journeys in AGENTIC_WORKFLOW §9 | Every PR (core), nightly (full) |

**Test data:** factories create users through the Supabase Auth admin API on local only, and every test uses unique ids. Fake data only. No production data ever.

**CI pipeline (GitHub Actions):** `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm test` (unit) → `supabase start` → `supabase db reset` (applies migrations + seed) → `supabase test db` → `pnpm test:integration` → `pnpm build` → `pnpm test:e2e`. Script names are proposed. They are added to `CLAUDE.md` only after they exist in `package.json`.

---

## 11. Environments

| Env | Database | Notes |
|---|---|---|
| Local | Supabase CLI (Docker) | Seeded fake data, Mailpit for email |
| Staging | Supabase Cloud `qerjaan-staging` (Singapore) + Vercel `qerjaan.vercel.app` | Acceptance demo (PRD §15); fake/test accounts only. Setup and procedures: `docs/DEPLOYMENT.md` |
| Production | Separate Supabase project | Migrations applied only with explicit human approval; backups + restore test before real data (PRD §14) |

Environment variables (names only, in `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase's replacement for the anon key), `SUPABASE_SECRET_KEY` (server only; Supabase's replacement for the service-role key), `JOBS_SECRET` (server only), `GEOCODING_API_KEY` (server only, later).
