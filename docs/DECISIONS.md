# Decisions and open questions

- **Status values:** *Proposed* (written by the tech lead and awaiting product-owner approval) · *Approved* (product owner agreed; date recorded) · *Superseded*.
- **Rule (CLAUDE.md):** product policy is never decided here by engineering. This covers age, matching behaviour, location privacy, payment wording and prohibited services. Those items appear only as open questions until the product owner answers them.

---

## Part A: Architecture decisions (ADRs)

### ADR-1: Adopt the PRD §13 stack
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** Next.js App Router, TypeScript strict, Tailwind + shadcn/ui, Supabase (Postgres, Auth, Storage, Realtime), PostGIS in `extensions`, Zod, Vitest + RTL, Playwright, pnpm, Supabase CLI, pgTAP, GitHub Actions.
- **Why:** one TS codebase, relational marketplace data, native RLS, spatial indexes, and low ops overhead for a solo developer.
- **Consequences:** coupled to Supabase Auth/Storage APIs, which are kept behind `lib/supabase`. No ORM (see ARCHITECTURE §2).

### ADR-2: Modular monolith
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** one Next.js app with `src/modules/<module>` boundaries enforced by lint rules. No microservices.
- **Why:** PRD §13.1, CLAUDE.md.

### ADR-3: Server-only writes; transitions as Postgres RPCs
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** the browser never writes to tables. Server Actions validate with Zod and call services, which use a user-scoped Supabase client so that RLS applies. Every state transition is a `SECURITY DEFINER` Postgres function that checks the caller, locks the row, validates the edge and writes an event row in one transaction. State columns have no direct UPDATE grant. The privileged client (Supabase secret key, formerly the service role) is restricted to jobs, moderation and, since the M3 amendment below, avatar file writes.
- **Amendment (2026-12-18, product owner):** avatar files are written and deleted only by `src/modules/profiles/avatar-storage.ts` with the secret key, after the server re-encodes the image. Users have no Storage API rights on the `avatars` bucket. Reason: the M3 security review showed that with user upload rights, anyone could publish unprocessed files (including photo GPS metadata) by calling the Storage API directly. The module may only write inside the signed-in user's own folder, and the profile still points at a file only through the user-scoped `set_my_avatar()` RPC.
- **Amendment (M20, proposed 2026-12-20, please confirm):** `src/modules/identity/rate-limit.ts` calls `public.consume_auth_rate_limit` with the secret key. That function is granted to the service role only, because a limiter anyone could call would let them use up another person's sign-in limit. It stores only keyed hashes of emails and IPs.
- **Why:** this gives atomic, race-safe transitions (no double accept, no engagement without both confirmations); keeps two layers of authorization; and makes the exposed PostgREST endpoint safe even if someone calls it directly.
- **Cost:** business rules live in both SQL (enforcement) and TS (UI affordances and unit tests), so parity tests are required.
- **Alternative rejected:** transitions in TS with the service role. That is simpler to write, but RLS would no longer protect those paths and atomicity would depend on app code.

### ADR-4: Matching split: SQL eligibility, TS scoring, stored snapshot
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** hard filters and geo run in a SQL function that returns raw features. Scoring and reasons run in a pure, versioned TS module. Automatic runs snapshot ranked candidates in `match_candidates`. Manual and automatic matching share the eligibility function and the invitation RPC.
- **Why:** PRD §13.1 (geo in the DB, matching logic unit-tested on the server); PRD §12.1 (auditable scoring version); AGENTIC_WORKFLOW §5 (reuse between manual and automatic).
- **Note:** the weights start at the PRD §7.2 provisional values. Any change needs product-owner approval.

### ADR-5: Background work: lazy expiry + idempotent processor + pg_cron trigger
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** RPCs treat a past `expires_at` as expired, so correctness never depends on the scheduler. One idempotent `processDueWork()` handles expiry, auto-match advancement and gig expiry. Supabase `pg_cron` + `pg_net` calls a secret-protected route each minute, and the match-status page also triggers it for its gig.
- **Why:** this works on any hosting provider (OQ-14 is still open) and adds no queue infrastructure.
- **Amended (M16, recommended overnight, please confirm):** because all due work is SQL, `pg_cron` calls `private.process_due_work()` **directly inside the database** every minute. There is no `pg_net` call, no `/api/jobs/tick` route and no `JOBS_SECRET`. Lazy expiry stays, so correctness still never depends on the schedule.

### ADR-6: Profile identity and capabilities
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** `profiles.id` is separate from `auth.users.id`, linked by a unique `owner_user_id`. Capabilities are boolean columns on `profiles` (`is_client_enabled`, `is_worker_enabled`) instead of PRD §12's `profile_capabilities` table.
- **Why:** a separate id makes P2 multi-member businesses (ID-07) a non-breaking change. A 1:1 capability table adds joins to every RLS check without adding any information.
- **Deviation from the PRD conceptual model:** flagged here for approval.

### ADR-7: Versioned agreement terms before the engagement exists
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** after acceptance, terms are negotiated in `agreement_terms` (versioned per invitation). Each confirmation names a version, and any new proposal clears both confirmations. The engagement row is created only when both parties confirm the same version, in the same transaction.
- **Why:** this matches ENG-01 literally (the engagement exists only after acceptance **and** bilateral confirmation), keeps invitations and engagements separate (PRD §4), and prevents confirming terms that changed after they were read.

### ADR-8: Private data in separate tables
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** worker service points, gig task points and addresses, and private profile data live in their own owner-only tables (`worker_locations`, `gig_locations`, `profile_private`). Public reads use explicit-column views or RPCs that return area labels and distance bands.
- **Why:** RLS is row-level. Keeping private columns in a separate table means a careless `select *` or an embedded PostgREST join cannot leak them (MAT-09, PRD §8).

### ADR-9: Postgres-backed rate limiting
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** a fixed-window counter table plus an RPC, called inside the sensitive RPCs. Supabase Auth's built-in limits cover authentication.
- **Why:** this adds no new dependency or service. It can be revisited if load requires it.

### ADR-10: Money as `bigint` whole rupiah
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** `*_idr bigint` plus a `currency = 'IDR'` check. Zod integer schemas. `Intl` formatting with 0 fraction digits. Scores are integer basis points.
- **Why:** CLAUDE.md forbids floating-point currency, and IDR is not used with minor units in practice.

### ADR-11: Staff roles in a table, not in JWT metadata
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** a `staff_roles` table, read by `is_moderator()`. Roles are granted only by an admin or a migration.
- **Why:** `user_metadata` can be edited by the user, so using it for roles would allow privilege escalation.

### ADR-12: Time and localisation
- **Status:** Approved (2026-12-18, product owner)
- **Decision:** `timestamptz` everywhere; `profiles.timezone` default `Asia/Makassar` (WITA, the pilot's zone; amended by OQ-23, was `Asia/Jakarta`); `Intl` for formatting; no date library; id-ID first with typed dictionaries.
- **Why:** CLAUDE.md (UTC storage), PRD §14 (Bahasa Indonesia first), and no extra dependencies.

---

## Part B: Product decisions

### B.1 Approved (2026-12-18, product owner)

| ID | Question | Decision | Affects |
|---|---|---|---|
| PRD-2 | Pilot city | **Balikpapan** (East Kalimantan). Default map centre, seed data, area labels | Seed data, M5, M20 |
| PRD-3 / OQ-11 | Age check | **18+ checkbox attestation only**: store `age_attested_at` + `age_policy_version`, **no date of birth**. Revisit after legal review (PRD §19) | M3 |
| PRD-4 | Contact verification | **Email only** in the MVP (Supabase Auth built-in). Phone verification can be added later | M3 |
| PRD-6 | Initial taxonomy groups (placeholder) | **Home & repair · Digital & creative · Errands & delivery · Lessons & tutoring**. Prohibited/restricted lists still need legal review (see B.2) | M4 |
| PRD-6 (draft list) | Starting skill list | **Approved as a draft pending legal review (2026-12-18):** the 26 skills in migration `skills_seed_taxonomy`, including school tutoring and goods delivery. Licensed or regulated work is **not seeded**: electrical installation, gas, AC refrigerant installation/refill, passenger transport (ojek), sworn translation, childcare, elder care, medical work | M4 |
| PRD-7 | Auto-match defaults | **Invitation expiry 2 hours; max 5 attempts** per run. Stored in `app_config` and snapshotted per run, never hard-coded | M11, M16 |
| PRD-8 | Reopen after cancellation | **The client chooses**: after a confirmed engagement is cancelled, the client sees "Reopen and find someone else" or "Close gig". `filled → open` only on that explicit action | M14 |
| PRD-9 | Payment self-report | **P1 (after MVP).** The disclaimer is still shown in the MVP. Columns already designed | P1 |
| OQ-1 | Physical radius rule | Eligible iff distance ≤ **client search radius AND** ≤ **worker travel radius** | M10 |
| OQ-2 | Exact address release | Revealed to the worker **after the worker accepts**. Before that: area label + distance band only | M11 |
| OQ-3 | Parallel manual invitations | **Up to 3 active** (pending or accepted) invitations per gig in manual mode. When one engagement is confirmed, the others are auto-`closed` and those workers are notified. The limit is in `app_config` | M11, M13 |
| OQ-4 | Manual + auto together | **No, one mode at a time.** Switching withdraws manual invitations or stops the auto run | M16 |
| OQ-5 | Stopping auto match | The pending invitation is **withdrawn**, and the worker is notified | M16 |
| OQ-6 | Terms confirmation timeout | **24 hours** after acceptance without confirmed terms → invitation `abandoned`; the auto run **pauses** and the client chooses whether to resume | M13, M16 |
| OQ-7 | After completion submitted | The client may **confirm** or **request changes** (→ `in_progress`). **No auto-complete.** A silent client can be reported | M14 |
| OQ-8 | `under_review` | Only **dispute/safety** report categories freeze an engagement. Only moderators exit, to: previous state, `completed` or `cancelled`. Every exit is audited | M18 |
| OQ-9 | Hiring from a listing | **Always via a gig request**, prefilled from the listing ("Invite with this listing") | M11 |
| OQ-10 | Reviews | **1–5 stars + optional text**; hidden until **both** parties submit or **14 days** pass; **not editable** | M17 |
| OQ-12 (part) | Gig expiry | Expires at its date/deadline; gigs without a date expire **30 days** after publishing | M16 |
| OQ-13 | i18n | **In-house typed dictionaries** (id-ID first); no library until English is needed | M1 |
| OQ-15 | Skill coverage | A worker needs **at least one** required skill (direct or alias) to be eligible; coverage ratio drives the skill score and the "Matches n of m skills" reason | M10 |
| OQ-16 | Strict budget | **Optional "strict budget" checkbox** on the gig. When ticked, workers whose relevant listing has a fixed/starting price above the max are excluded; otherwise budget only affects ranking | M9, M10 |
| OQ-17 | Editing open gigs | **Text fields only** (title, description, deliverables) while invitations are active. Skills, mode, location, budget and schedule are locked until the client withdraws them | M9, M11 |
| OQ-18 | Account type change | **Not allowed in the MVP.** Account type is fixed after onboarding | M3 |
| OQ-19 | Agreed price types | **Fixed total**, or **hourly rate + estimated hours** (estimated total shown). All whole-rupiah integers | M13 |
| OQ-20 | Moderator access to messages | **Only for a conversation linked to a report**, and **every access is logged** in `moderation_actions`. Final rule is still subject to privacy review | M18 |
| OQ-21 | Disclaimer and safety wording | **Approved for the pilot by the product owner (2026-12-20)**: the three texts in B.3. Final legal wording before public launch | M13, M19 |
| M7-BROWSE | Listing browse | **Anyone** may browse (C.4); the searcher picks a **kelurahan** (or GPS snap), kept only in the URL; in-person listings only **within both radii** (searcher's 5/10/25/50 km and the worker's travel radius); distance **bands ≤5, 5–10, 10–25, 25–50 km** | M7 |
| M19-POLICIES | Policy pages and acceptance | Approved by the product owner (2026-12-20). Terms, Privacy Notice, Safety guidelines and Prohibited services are **plain-language drafts** with a visible "Draf, menunggu tinjauan hukum" banner until a lawyer approves (PRD-12). The operator's legal entity and a support contact are visible placeholders. New users accept at onboarding; anyone who hasn't accepted the current `legal_version` is asked before the dashboard. The general prohibited-service rules are a draft for the product owner's review | M19 |
| M18-MOD | Reports and moderation | Approved by the product owner (2026-12-20). **OQ-22: staff rights require a two-factor session** (authenticator app, `aal2`). **Staff roles are granted by SQL only** (no UI; procedure in DEPLOYMENT.md). **Notices:** the reporter hears "Laporan Anda sudah ditinjau" with no details; the reported person is told when their content is hidden or account suspended, with the policy category. **Suspension closes and freezes:** listings and gigs disappear, invitations close, automatic runs cancel, confirmed or in-progress engagements move to under review. Applied as approved: OQ-8 (only safety and payment-dispute reports freeze), OQ-20 (report-linked, logged chat reads) | M18 |
| M17-REVIEWS | Reviews | Approved by the product owner (2026-12-20). Reviews can be written for **14 days** after completion; the window closes at the reveal (OQ-10: shown when both reviewed, or after 14 days). Profiles show **"Baru" below 3 visible reviews**, then the average (one decimal) and count. Reviews **feed the 10 % reliability** part of matching from the same threshold (**scoring v1.1**; below it stays neutral). Public profiles show the **summary and the revealed reviews, separately as a worker and as a client** | M17 |
| M16-AUTO | Automatic matching and due work | **Recommended overnight by engineering, please confirm.** Due work runs **inside the database** via `pg_cron` every minute (amends ADR-5): it expires invitations, abandons terms past 24 h, expires gigs, advances runs and prunes rate-limit windows. A client **starts a run from an open gig with no manual invitations** ("Cari otomatis"); the app ranks eligible workers with scoring v1 and the database stores the **snapshot (up to 50)**; **every invitation re-checks eligibility**. The **client is notified when an invitation expires**. Security limits added in review: dropped ineligible ids cost ineligible attempts, the re-invite cooldown applies to runs, and at most **3 automatic invitations per worker per client per day**. Applied as approved: OQ-4, OQ-5, OQ-6, PRD-7 (2 h, 5 attempts, snapshotted per run) | M16 |
| M15-NOTIFICATIONS | Notifications | **Recommended overnight by engineering, please confirm.** **In-app only** (MSG-04/05): a bell with a live unread count in the header and a history page; email and push stay P1 (MSG-06). Sent for: new invitation (worker); accepted or declined (client); withdrawn or closed, e.g. because the gig was filled (worker, OQ-3); a new terms version (the other party); engagement confirmed and each lifecycle step (the party who did not act). **Not** for chat messages (unread marks in the chat list) or system cancellations (a block must not announce itself). Expiry notifications arrive with the M16 job. Rows store ids only; text is joined at read time, so blocks and hidden gigs apply retroactively | M15 |
| M14-LIFECYCLE | Engagement lifecycle | **Recommended overnight by engineering, please confirm.** **Either party** marks the work started; **only the worker** submits completion; **only the client** confirms completion or **requests changes** (OQ-7, no auto-complete); **either party cancels** before completion with a **structured reason**: schedule conflict, price disagreement, no-show, other party's request, safety, other (plus `blocked`, system only), and an optional note (≤ 500). After any cancellation the **client reopens or closes** the gig (PRD-8); **reopening needs the gig's date not to have passed** (undated gigs get a fresh 30-day window). The **chat stays open after completion** and **closes when the engagement is cancelled**. The **24 h re-invite cooldown** also applies after a cancelled engagement with the same worker on the gig. A block-cancelled engagement shows to both as **"cancelled by the system"**. `under_review` comes with reports (M18) | M14 |
| M13-ENGAGEMENTS | Terms and engagements | **Recommended overnight by engineering, please confirm.** (1) **Proposing a version counts as the proposer's confirmation**; the other party confirming that same version creates the engagement (still bilateral, ENG-01; one click each). (2) **OQ-24: a block cancels the two people's active engagements** (system cancellation, reason `blocked`), since the chat is hidden after a block. (3) The **due date is required** and prefilled from the gig's schedule. Approved earlier and applied: OQ-6 (24 h, then abandoned), OQ-19 (fixed or hourly + estimated hours), OQ-3 (other invitations close when the gig is filled) | M13 |
| M12-MESSAGES | Conversations | A chat opens **with every invitation** (the worker can ask before accepting); only invitations create chats (MSG-02). When the invitation ends the chat stays **readable but closed**; it continues into the engagement (M13). A **block hides it entirely for both**. **Live updates via Supabase Realtime** (browser reads messages read-only under RLS; sending is RPC only). **Plain text, contact details and links allowed**, links not clickable, with a **safety reminder** above the chat (draft wording, B.3). 60 messages per 10 minutes, ≤ 2 000 characters | M12 |
| M11-INVITATIONS | Manual invitations | **Manual invitations expire after 24 hours** until notifications exist (M15); automatic matching keeps the approved 2 h (PRD-7). Clients may add an **optional note (≤ 500 characters) and an optional proposed price** (final terms in M13). Workers may decline with an **optional reason from a list** (too far, not available, price too low, not my skill, other), **shown to the client**. Invitations are sent from **Cari pekerja results** and from a **listing** ("Undang dengan layanan ini": prefilled gig, invitation created on publish); not from worker profiles. Ineligible and blocked workers get the **same neutral error** | M11 |
| M10-MATCHING | Manual discovery | **Scoring v1 weights approved: skills 40, availability 20, distance 15 (in-person only; re-normalised away for remote), budget 15, reliability 10** (neutral until reviews exist). Workers get **private unavailable date ranges**; a range covering a gig's whole period excludes them (flexible gigs unaffected; partial overlaps are not revealed). Budget fit and strict budget use the worker's **cheapest matching listing with a fixed or starting price** (quote/hourly/no listing: neutral, never excluded). **Up to 200 eligible workers ranked, best 50 shown, 10 per page.** Only the gig owner, only open gigs, 60 searches/hour; results show distance bands, never figures | M10 |
| M9-GIGS | Gig requests | In-person location: **kelurahan picker or GPS snap** (centre point stored) plus **optional private address text** (released after acceptance, OQ-2); no geocoding provider yet (PRD-10 still open). Gigs are **visible only to their client** until invitations (M11). **Manual mode only** until M16. **No attachments** yet. Limits: **10 open gigs per client, 60 gig changes per hour, budgets Rp1.000–Rp100.000.000**. Schedules: a date and time, a window, a deadline, or flexible | M9 |
| M8-BLOCKS | Blocks | A block **hides both people from each other while signed in** (profiles, listings, search); signed-out visitors are unaffected; the blocked person is **never told** (later invite/message attempts get a neutral refusal); "Blokir" on profiles, unblock from a dashboard list; **30 block/unblock actions per hour, 500 blocks max** | M8 |
| M8-RISK | Block inference | **Accepted:** a blocked person can infer the block (a profile is "not found" signed in but visible signed out). Inherent to hiding both ways (SECURITY_AND_PRIVACY §4.7) | M8 |
| M7-RISK | Search location inference | **Accepted:** search can reveal a worker's kelurahan and rough travel radius to someone probing many areas (never an address); workers are told in the UI; per-visitor rate limits at the hosting edge before beta (SECURITY_AND_PRIVACY §4.6) | M7 |
| M6-LIST | Listing rules | In-person/"either" listings can be active only with a service area and in-person work on (in-person-only ones pause automatically otherwise); **1–5 skills from the listing's category**; **≤ 20 non-archived listings**, prices **Rp1.000–Rp100.000.000** (app_config); **archive is final**, "duplicate" creates a draft | M6 |
| M5-LOC | Worker location input and visibility | **Neighbourhood (kelurahan) picker + optional GPS button** that only snaps to the nearest neighbourhood (coordinates never stored or logged); stored point = neighbourhood centre; **public label = district (kecamatan) only**; availability = on/off toggle (date ranges in M10); Balikpapan areas from Kemendagri names + OpenStreetMap centres, to be spot-checked by the product owner | M5 |
| OQ-23 | Default timezone | **WITA (`Asia/Makassar`)** for now, the zone of the Balikpapan pilot. Amends ADR-12. Users can still pick WIB or WIT; revisit when expanding beyond WITA | M3 (done), M5, M9 |

### B.2 Still open

| ID | Question | Blocks | Note |
|---|---|---|---|
| PRD-1 | Product name, visual identity, domain | M19, beta | "Qerjaan" is the working repo name |
| PRD-5 | Business verification method and badge meaning | M18 | Badge hidden until defined |
| PRD-6 (part) | Prohibited and restricted service categories | Beta | Needs legal review. Until then, only categories marked `allowed` can be published |
| PRD-10 | Mapping/geocoding provider | M9 (task addresses), beta | Not needed for M5 (neighbourhood picker). Behind the `GeocodingProvider` interface (`src/lib/geo/provider.ts`) |
| PRD-11 | Moderation staffing and response targets | M18 | |
| PRD-12 | Legal owner, PSE registration, privacy notice, terms | M19, beta | Start early |
| OQ-12 (part) | Retention periods for messages, reports, deleted accounts | M20 | Needs legal review (UU 27/2022) |
| OQ-14 | Hosting provider (production) | Beta | **Staging decided (2026-12-19, product owner):** Vercel (`sin1`) + Supabase Cloud Singapore + Brevo SMTP, test data only (docs/DEPLOYMENT.md). Production hosting and data region still need the data-transfer legal review |
| OQ-24 | What happens to a **confirmed or in-progress engagement** when one party blocks the other (cancel, move to `under_review`, or continue with messaging locked)? | M13, M14 | **Recommended overnight (M13-ENGAGEMENTS): cancel**, pending product-owner confirmation. Pending invitations are closed on block (M11) |
| OQ-22 | Require two-factor sign-in (MFA, `aal2`) for moderator and admin accounts? | M18 | **Decided 2026-12-20: yes** (see M18-MOD) |

### B.3 Wording (OQ-21), approved for the pilot 2026-12-20

**Payment disclaimer**, shown on terms confirmation, engagement pages and the help page:

> Pembayaran diatur langsung antara Anda dan pihak lain, di luar aplikasi ini. Kami tidak memproses, menyimpan, menahan, atau menjamin pembayaran apa pun, dan kami bukan layanan rekening bersama (escrow). Pastikan harga, waktu, dan cara pembayaran sudah disepakati sebelum Anda mengonfirmasi.

*(English: Payment is arranged directly between you and the other party, outside this app. We do not process, store, hold, or guarantee any payment, and we are not an escrow service. Make sure the price, timing, and payment method are agreed before you confirm.)*

**In-person safety reminder**, shown on physical-gig invitations and terms confirmation:

> Untuk pekerjaan tatap muka, sebisa mungkin bertemu di tempat umum atau profesional, dan beri tahu orang yang Anda percaya tentang rencana Anda (waktu, lokasi, dan dengan siapa Anda bertemu). Jika Anda merasa tidak aman, batalkan dan laporkan melalui aplikasi.

*(English: For in-person work, meet in a public or professional place where possible, and tell someone you trust about your plans: the time, the place, and who you are meeting. If you feel unsafe, cancel and report it through the app.)*

**Chat safety reminder** (M12), shown above every conversation:

> Tetap waspada: jangan membayar atau mengirim uang sebelum syarat pekerjaan disepakati, jangan membuka tautan yang mencurigakan, dan jangan pernah membagikan kode verifikasi (OTP) atau kata sandi. Jika ada yang mencurigakan, Anda dapat memblokir pengguna ini dari profilnya.

*(English: Stay alert: don't pay or send money before the job terms are agreed, don't open suspicious links, and never share a verification code (OTP) or password. If something seems suspicious, you can block this user from their profile.)*

---

## Part C: Assumptions made in the design docs (please confirm)

1. One auth user has exactly one profile in the MVP (PRD §5.1 step 2).
2. A gig is filled by **one** worker (one live engagement per gig). Multi-worker gigs are out of scope.
3. A conversation exists per invitation and continues into the engagement (MSG-01).
4. Worker search (eligible workers) is available only to a signed-in client for a specific gig. Anonymous visitors can browse service listings only. **Confirmed for listings (2026-12-18, M7).**
5. Ratings are not shown until a worker has at least one review; new workers are labelled "Baru" (new).
6. Contact verification (ID-02) is required before publishing a listing, publishing a gig, or sending an invitation.

---

## Decision log

| Date | Item | Decision | By |
|---|---|---|---|
| 2026-12-18 | ADR-1…ADR-12 | Proposed | Tech lead (Claude) |
| 2026-12-18 | ADR-1…ADR-12 | Approved | Product owner |
| 2026-12-18 | PRD-2, 3, 4, 6 (groups), 7, 8, 9; OQ-1…11, 12 (expiry), 13, 15…21 | Approved as recorded in B.1 | Product owner |
