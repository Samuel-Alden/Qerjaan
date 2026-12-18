# Decisions and open questions

- **Status values:** *Proposed* (written by the tech lead and awaiting product-owner approval) · *Approved* (product owner agreed; date recorded) · *Superseded*.
- **Rule (CLAUDE.md):** product policy is never decided here by engineering. This covers age, matching behaviour, location privacy, payment wording and prohibited services. Those items appear only as open questions until the product owner answers them.

---

## Part A: Architecture decisions (ADRs)

### ADR-1: Adopt the PRD §13 stack
- **Status:** Proposed (2026-12-18)
- **Decision:** Next.js App Router, TypeScript strict, Tailwind + shadcn/ui, Supabase (Postgres, Auth, Storage, Realtime), PostGIS in `extensions`, Zod, Vitest + RTL, Playwright, pnpm, Supabase CLI, pgTAP, GitHub Actions.
- **Why:** one TS codebase, relational marketplace data, native RLS, spatial indexes, and low ops overhead for a solo developer.
- **Consequences:** coupled to Supabase Auth/Storage APIs, which are kept behind `lib/supabase`. No ORM (see ARCHITECTURE §2).

### ADR-2: Modular monolith
- **Status:** Proposed
- **Decision:** one Next.js app with `src/modules/<module>` boundaries enforced by lint rules. No microservices.
- **Why:** PRD §13.1, CLAUDE.md.

### ADR-3: Server-only writes; transitions as Postgres RPCs
- **Status:** Proposed. **This is the key trade-off to approve.**
- **Decision:** the browser never writes to tables. Server Actions validate with Zod and call services, which use a user-scoped Supabase client so that RLS applies. Every state transition is a `SECURITY DEFINER` Postgres function that checks the caller, locks the row, validates the edge and writes an event row in one transaction. State columns have no direct UPDATE grant. The service-role client is restricted to jobs and moderation.
- **Why:** this gives atomic, race-safe transitions (no double accept, no engagement without both confirmations); keeps two layers of authorization; and makes the exposed PostgREST endpoint safe even if someone calls it directly.
- **Cost:** business rules live in both SQL (enforcement) and TS (UI affordances and unit tests), so parity tests are required.
- **Alternative rejected:** transitions in TS with the service role. That is simpler to write, but RLS would no longer protect those paths and atomicity would depend on app code.

### ADR-4: Matching split: SQL eligibility, TS scoring, stored snapshot
- **Status:** Proposed
- **Decision:** hard filters and geo run in a SQL function that returns raw features. Scoring and reasons run in a pure, versioned TS module. Automatic runs snapshot ranked candidates in `match_candidates`. Manual and automatic matching share the eligibility function and the invitation RPC.
- **Why:** PRD §13.1 (geo in the DB, matching logic unit-tested on the server); PRD §12.1 (auditable scoring version); AGENTIC_WORKFLOW §5 (reuse between manual and automatic).
- **Note:** the weights start at the PRD §7.2 provisional values. Any change needs product-owner approval.

### ADR-5: Background work: lazy expiry + idempotent processor + pg_cron trigger
- **Status:** Proposed
- **Decision:** RPCs treat a past `expires_at` as expired, so correctness never depends on the scheduler. One idempotent `processDueWork()` handles expiry, auto-match advancement and gig expiry. Supabase `pg_cron` + `pg_net` calls a secret-protected route each minute, and the match-status page also triggers it for its gig.
- **Why:** this works on any hosting provider (OQ-14 is still open) and adds no queue infrastructure.

### ADR-6: Profile identity and capabilities
- **Status:** Proposed
- **Decision:** `profiles.id` is separate from `auth.users.id`, linked by a unique `owner_user_id`. Capabilities are boolean columns on `profiles` (`is_client_enabled`, `is_worker_enabled`) instead of PRD §12's `profile_capabilities` table.
- **Why:** a separate id makes P2 multi-member businesses (ID-07) a non-breaking change. A 1:1 capability table adds joins to every RLS check without adding any information.
- **Deviation from the PRD conceptual model:** flagged here for approval.

### ADR-7: Versioned agreement terms before the engagement exists
- **Status:** Proposed
- **Decision:** after acceptance, terms are negotiated in `agreement_terms` (versioned per invitation). Each confirmation names a version, and any new proposal clears both confirmations. The engagement row is created only when both parties confirm the same version, in the same transaction.
- **Why:** this matches ENG-01 literally (the engagement exists only after acceptance **and** bilateral confirmation), keeps invitations and engagements separate (PRD §4), and prevents confirming terms that changed after they were read.

### ADR-8: Private data in separate tables
- **Status:** Proposed
- **Decision:** worker service points, gig task points and addresses, and private profile data live in their own owner-only tables (`worker_locations`, `gig_locations`, `profile_private`). Public reads use explicit-column views or RPCs that return area labels and distance bands.
- **Why:** RLS is row-level. Keeping private columns in a separate table means a careless `select *` or an embedded PostgREST join cannot leak them (MAT-09, PRD §8).

### ADR-9: Postgres-backed rate limiting
- **Status:** Proposed
- **Decision:** a fixed-window counter table plus an RPC, called inside the sensitive RPCs. Supabase Auth's built-in limits cover authentication.
- **Why:** this adds no new dependency or service. It can be revisited if load requires it.

### ADR-10: Money as `bigint` whole rupiah
- **Status:** Proposed
- **Decision:** `*_idr bigint` plus a `currency = 'IDR'` check. Zod integer schemas. `Intl` formatting with 0 fraction digits. Scores are integer basis points.
- **Why:** CLAUDE.md forbids floating-point currency, and IDR is not used with minor units in practice.

### ADR-11: Staff roles in a table, not in JWT metadata
- **Status:** Proposed
- **Decision:** a `staff_roles` table, read by `is_moderator()`. Roles are granted only by an admin or a migration.
- **Why:** `user_metadata` can be edited by the user, so using it for roles would allow privilege escalation.

### ADR-12: Time and localisation
- **Status:** Proposed
- **Decision:** `timestamptz` everywhere; `profiles.timezone` default `Asia/Jakarta`; `Intl` for formatting; no date library; id-ID first with typed dictionaries.
- **Why:** CLAUDE.md (UTC storage), PRD §14 (Bahasa Indonesia first), and no extra dependencies.

---

## Part B: Open questions

### B.1 Carried from PRD §18 (product-owner decisions)

| ID | Question | Blocks | Tech-lead note |
|---|---|---|---|
| PRD-1 | Product name, identity, domain | M19, beta | — |
| PRD-2 | Pilot city / service area | Seed data, M20 | Affects the default map centre and taxonomy |
| PRD-3 | Minimum age / age-assurance policy | M3 | MVP baseline 18+ (CLAUDE.md). See OQ-11 |
| PRD-4 | Email, phone, or both for verification | M3 | Phone OTP needs an SMS provider (cost, Indonesian delivery) |
| PRD-5 | Business verification method and badge meaning | M18 | Badge hidden until defined |
| PRD-6 | Initial skill taxonomy + prohibited/restricted categories | M4 (placeholder OK), beta | |
| PRD-7 | Invitation expiry time and max auto-match retries | M11, M16 | Stored in `app_config`, not hard-coded |
| PRD-8 | Cancellation rules; when a gig can be reopened | M14 | Related: OQ-7 |
| PRD-9 | Payment-status reporting in MVP or P1 | M14/P1 | Currently scheduled as P1 |
| PRD-10 | Mapping/geocoding provider | M5 (stub OK), beta | Behind the `GeocodingProvider` interface |
| PRD-11 | Moderation staffing and response targets | M18 | |
| PRD-12 | Legal owner, PSE registration, privacy notice, terms | M19, beta | |

### B.2 Raised during architecture review

These are gaps or ambiguities in the PRD. Each has a **proposal** that is *not* adopted until approved.

| ID | Question | Why it matters | Proposal | Blocks |
|---|---|---|---|---|
| OQ-1 | **Physical radius rule.** PRD §7.1 says the worker's area and the client's radius must be "compatible". What exactly does that mean? | Matching behaviour | Eligible iff distance(task, worker service point) ≤ client radius **and** ≤ worker travel radius | M10 |
| OQ-2 | **When is the exact task address revealed** to the worker: at invitation, at acceptance, or at engagement confirmation? | Location privacy | After the worker accepts (they need it to agree terms). Before that: area label + distance band | M11 |
| OQ-3 | **Manual mode:** can a client have several pending invitations for one gig at once? If yes, what happens to the others when one engagement is confirmed? | Matching behaviour, worker experience | Allow up to N (for example 3) at once; the others are auto-`closed` with a notification when one converts | M11, M13 |
| OQ-4 | Can manual invitations and an automatic run be active on the same gig at the same time? | Conflicting invitations | No. Mutually exclusive; switching modes stops the run or withdraws invitations | M16 |
| OQ-5 | When the client **stops** automatic matching, is the currently pending invitation withdrawn? | Worker experience | Yes, with a notification to the worker | M16 |
| OQ-6 | Is there a **deadline for terms confirmation** after acceptance? When terms are abandoned, does the auto run resume or pause? | Stuck gigs | 48 h timeout → `abandoned`; the run pauses and the client chooses to resume | M13, M16 |
| OQ-7 | After `completion_submitted`: auto-complete after X days if the client is silent? A "request changes" path back to `in_progress`? | Stuck engagements, fairness | Allow "request changes". No auto-complete in the MVP | M14 |
| OQ-8 | Who resolves `under_review`, and which exits are allowed? Does a report on any engagement always freeze it? | Moderation load | Moderators only; exits = previous state, `completed`, `cancelled`. Only reports in the categories "dispute"/"safety" freeze it | M18 |
| OQ-9 | Contacting a provider from a listing: does it always require a gig request? | Scope of P0 flows | Yes. "Invite with this listing" opens a pre-filled gig wizard | M11 |
| OQ-10 | Reviews: scale, immediate vs simultaneous reveal, review window, editable? | Reputation fairness | 1–5 stars + text; hidden until both submit or 14 days pass; not editable | M17 |
| OQ-11 | Age data: store attestation only, or the date of birth? Is a stronger age-assurance method required? | Compliance vs data minimisation | Attestation + policy version only, pending legal review | M3 |
| OQ-12 | When does an open gig expire (deadline passed? N days without activity?) Retention periods for messages, reports and deleted accounts? | Data lifecycle, UU 27/2022 | Expire at deadline/end time, or after 30 days without a schedule. Retention pending legal review | M16, M20 |
| OQ-13 | i18n library or in-house dictionaries? | Dependency | Typed in-house dictionaries until English is needed | M1 |
| OQ-14 | Hosting provider and data region | Latency, cost, data transfer law | Decide after M1. Prefer the Supabase region closest to Indonesia (Singapore) unless legal review requires otherwise | M1/M20 |
| OQ-15 | Must an eligible worker have **all** required skills, or at least one? | Matching behaviour | ≥1 to pass the hard filter; coverage ratio drives the 40% skill score | M10 |
| OQ-16 | "Explicitly strict budget ceiling" (PRD §7.1): add a "strict budget" option to the gig form? How is it compared with quote/hourly listings? | Matching behaviour | Add a checkbox; only filters workers whose relevant listing has a fixed/starting price above the max | M9, M10 |
| OQ-17 | Can a client edit an `open` gig while invitations are pending? Which fields? | Invited workers could accept changed terms | Allow text edits only; skills/mode/location/budget locked while invitations are active | M9, M11 |
| OQ-18 | Can a profile change its account type (individual ↔ business) after onboarding? | Trust, reviews history | No in the MVP; contact support | M3 |
| OQ-19 | Which price types can **agreed terms** use (fixed only, or hourly with estimated hours)? | Engagement record (ENG-02) | Fixed total, or hourly rate + estimated hours, both stored in IDR integers | M13 |
| OQ-20 | May moderators read private messages, and under what conditions? | Privacy | Only messages in a conversation linked to a report, and every access is logged | M18 |
| OQ-21 | Exact wording of the external-payment disclaimer and the in-person safety reminder (id-ID) | Payment wording policy | Draft supplied by engineering; final text from the product owner/legal | M13, M19 |

---

## Part C: Assumptions made in the design docs (please confirm)

1. One auth user has exactly one profile in the MVP (PRD §5.1 step 2).
2. A gig is filled by **one** worker (one live engagement per gig). Multi-worker gigs are out of scope.
3. A conversation exists per invitation and continues into the engagement (MSG-01).
4. Worker search (eligible workers) is available only to a signed-in client for a specific gig. Anonymous visitors can browse service listings only.
5. Ratings are not shown until a worker has at least one review; new workers are labelled "Baru" (new).
6. Contact verification (ID-02) is required before publishing a listing, publishing a gig, or sending an invitation.

---

## Decision log

| Date | Item | Decision | By |
|---|---|---|---|
| 2026-12-18 | ADR-1…ADR-12 | Proposed | Tech lead (Claude) |
