# Roadmap

- **Status:** Approved (2026-12-18, product owner). Product decisions are recorded in DECISIONS.md Part B.
- **Related:** [ARCHITECTURE.md](ARCHITECTURE.md) · [DATA_MODEL.md](DATA_MODEL.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) · [DECISIONS.md](DECISIONS.md)

Each milestone is one vertical slice: migration + RLS + RPC + service + UI + tests. It is merged only when the Definition of Done (PRD §20) is met. "Decided" lists the approved answers (DECISIONS.md B.1) the milestone must implement; "Still open" and "Blocked by" list what must be answered before it starts. Milestones can be split further into GitHub issues, but no milestone should take more than about a week of solo work.

Every milestone also includes:
- Lint, typecheck and the relevant test suites pass in CI, and the exact commands are reported.
- Empty, loading, success and error states exist.
- Docs are updated if the design changed.
- `security-reviewer` runs on any milestone that touches auth, RLS, location, messaging or matching.

---

## Phase 0: Design (this milestone)

### M0: Architecture and threat model ✅ approved 2026-12-18
Deliver the five `docs/` files. **Exit:** the product owner approves ADR-1…ADR-12 (DECISIONS.md) and answers the open questions that block M1–M3.

## Phase 1: Foundation

### M1: Scaffold and CI
- Next.js + TS strict, Tailwind, shadcn base, ESLint (with import-boundary rules), Prettier, Vitest, Playwright, Supabase CLI config, `.env.example`, GitHub Actions pipeline (ARCHITECTURE §10), a responsive app shell with id-ID dictionary scaffolding.
- **Acceptance:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and a smoke `pnpm test:e2e` pass locally and in CI. `CLAUDE.md` Commands section is updated.
- **Tests:** 1 unit (money formatter), 1 e2e (home page renders).

### M2: Database foundation ✅ implemented (PR pending)
- Migrations: `extensions` schema + PostGIS + pg_trgm, `private` schema, `staff_roles`, helper functions (`is_moderator`, `is_admin`; `current_profile_id` moved to M3 because it needs `profiles`), default privilege revokes, `updated_at` trigger, `app_config`, the `rate_limits` table and `check_rate_limit` RPC. pgTAP harness with helpers to act as anon, user A, user B and moderator.
- **Acceptance:** `supabase db reset` applies cleanly; `supabase test db` passes.
- **Tests:** anon cannot execute private functions; authenticated cannot insert into `staff_roles`; JWT metadata role spoofing does not grant moderator; rate-limit counter works.

### M3: Auth, onboarding, capabilities (ID-01…06) (implemented: PR A auth, PR B profiles, PR C avatars)
- Sign up, sign in, sign out, recover; email verification (PRD-4: email only); `private.current_profile_id()` helper (moved from M2); `complete_onboarding` RPC (account type, display name, 18+ attestation, terms version); `profiles`, `profile_private`, `business_details`; capability toggles; public profile page; contact-verified badge.
- **Decided:** PRD-4 email only; OQ-11 attestation only, no DOB; OQ-18 account type fixed. **Security review note (M2):** local `supabase/config.jsonc` has email confirmations off; M3 must turn them on (and on staging/production), and RPCs that publish or invite must check `contact_verified_at`, with a test.
- **Acceptance:** PRD §15.1 and §15.2.
- **Avatars (ID-05, PR C):** server-side re-encoding removes photo metadata; only the server writes files (ADR-3 amendment).
- **Tests:** pgTAP RLS for the three tables; e2e register → onboard → enable both capabilities; onboarding is impossible without attestation; the business badge shows "unverified" by default.

## Phase 2: Worker marketplace

### M4: Skills taxonomy (SK-01, SK-02) (implemented)
- `categories` (with `policy_status`), `skills`, `skill_aliases`, seed taxonomy, alias/trigram search, `profile_skills` editor.
- **Decided:** PRD-6 groups (Home & repair, Digital & creative, Errands & delivery, Lessons & tutoring), Balikpapan focus. **Still open:** prohibited/restricted categories (legal).
- **Tests:** alias maps to the canonical skill; inactive skills are not selectable; RLS on `profile_skills`.

### M5: Worker settings and private location (SK-07, MAT-06/07/08) (implemented)
- **Decided (2026-12-18):** neighbourhood picker + optional GPS snap (no map, no geocoder); public label = district only; availability = toggle (date ranges move to M10); area data from Kemendagri names + OSM centres.
- `worker_settings`, `worker_locations`, `availability_windows` (simple). Location picker (manual pin/area; GPS button optional). `GeocodingProvider` interface with a stub adapter. Delete location.
- **Tests:** pgTAP: another user and anon cannot select `worker_locations`; `public_profiles` exposes no geography column; settings check (≥1 mode); e2e: set location without granting GPS.

### M6: Service listings (SK-03/04/05) (implemented)
- **Decided (2026-12-18):** in-person listings need a service area (auto-pause otherwise); 1–5 skills from the listing's category; ≤ 20 non-archived listings, Rp1.000–Rp100.000.000; archive is final, duplicate makes a draft.
- CRUD, pause, archive; price-type ↔ price checks; publish requires worker-enabled + verified + allowed category.
- **Tests:** IDR integer validation; `quote` has null price; another user cannot edit; publishing in a restricted category is denied.

### M7: Listing browse (PRD §5.7, part of GIG-03) (implemented)
- **Decided (2026-12-18):** anyone may browse (confirms C.4); searcher picks a kelurahan or snaps by GPS (URL only, not stored); both-radii rule; bands ≤5 / 5–10 / 10–25 / 25–50 km.
- `search_public_listings` RPC: category, skill, delivery mode, price type, and a distance band from a client-chosen point for physical listings. Listing detail page. Cursor pagination.
- **Tests:** hidden/paused listings are excluded; response contains no coordinates; remote listings are shown regardless of point.

## Phase 3: Gig requests and manual discovery

### M8: Blocks, data layer (MOD-02, part) (implemented)
- **Decided (2026-12-19):** a block hides both people from each other while signed in (profiles, listings, search); signed-out visitors are unaffected; the blocked person is never told; "Blokir" on profiles, unblock from `/dashboard/blocks`; 30 actions/hour, 500 blocks max.
- `blocks` table + `block_profile`/`unblock_profile`/`get_my_blocks` RPCs + `private.is_blocked(a,b)` (for M10–M12) and `private.block_peer_ids()` (used by the profiles RLS policy; listings, skills, settings and `public_profiles` follow through RLS). It comes early because it is a hard matching filter.
- **Later milestones must:** close pending invitations and lock conversations on block (M11/M12), skip blocked pairs in eligibility (M10), and decide what a block does to a confirmed engagement (OQ-24, M13/M14).
- **Tests:** block in either direction hides both ways; the blocked user cannot see who blocked them; anon and moderators unaffected; caps and rate limit; e2e block → hidden both ways → unblock.

### M9: Gig requests (GIG-01, GIG-02) (implemented)
- `gig_requests`, `gig_locations`, `gig_request_skills`; create/edit form; physical vs remote validation; radius choices 5/10/25/50 km; `save_gig` / `set_gig_status` / `delete_gig_draft` / `get_my_gigs` RPCs; "Kebutuhan saya" on the dashboard.
- **Decided:** OQ-16 strict-budget checkbox; OQ-17 text-only edits while invitations are active (check in place, wired in M11); OQ-12 expiry at deadline or 30 days, applied lazily until the M16 job. **M9-GIGS (2026-12-19):** kelurahan (or GPS snap) + optional private address text, no geocoding provider; owner-only until M11; manual mode only until M16; no attachments; 10 open gigs, 60 changes/hour, budgets Rp1.000–Rp100 juta.
- **Acceptance:** PRD §15.4, §15.5.
- **Tests:** remote gig needs no location; physical gig cannot publish without one; another user cannot read `gig_locations`; budget checks; state edges draft → open → cancelled.

### M10: Eligibility + scoring + manual discovery (GIG-03, MAT-01…05, MAT-09) (implemented)
- `search_eligible_workers` RPC (hard filters in SQL, distance bands only), `scoring v1` TS module (`modules/matching/domain/score.ts`), reason codes, "Cari pekerja" results page; private `worker_unavailability` ranges with `add_my_unavailability` / `remove_my_unavailability`.
- **Decided:** OQ-1 within both radii; OQ-15 at least one skill; OQ-16 strict budget. **M10-MATCHING (2026-12-19):** v1 weights 40/20/15/15/10 approved; unavailable date ranges added now; budget uses the cheapest matching listing with a fixed or starting price; 200 ranked, best 50 shown, 10 per page.
- **Acceptance:** PRD §15.6, §15.7.
- **Tests:** unit: scoring determinism, new worker neutral, remote re-normalisation, tie-break; pgTAP: 4 999 / 5 000 / 5 001 m boundary, worker radius < client radius excludes, remote ignores distance, blocked/suspended/unavailable/self excluded, no coordinates in output.

### M11: Invitations, manual (GIG-04, GIG-05, GIG-08) (implemented)
- `invitations`, `invitation_events` (append-only, trigger-written), `create_invitation`, `respond_invitation`, `withdraw_invitation`, `release_invitation`, `get_gig_invitations`, `get_my_invitations`, `get_invitation`, lazy expiry; eligibility shared with the M10 search (`private.eligible_workers`). Worker inbox ("Undangan untuk saya"), invitations section on each gig, "Undang" in Cari pekerja, "Undang dengan layanan ini" (prefilled gig, invite on publish). OQ-17 lock wired.
- **Decided:** OQ-2 address after acceptance; OQ-3 up to 3 active invitations; OQ-9 via prefilled gig; PRD-7 2 h expiry (automatic matching). **M11-INVITATIONS (2026-12-19):** manual invitations expire after **24 h** until notifications (M15); optional note (≤ 500) and proposed price; optional decline reason shown to the client; invite from results and listings (not from profiles).
- **Acceptance:** PRD §15.8.
- **Tests:** pgTAP: worker B cannot accept worker A's invitation; duplicate active invite rejected; accept after `expires_at` rejected; blocked pair cannot invite; client cannot accept their own invite.

### M12: Conversations on invitations (MSG-01, MSG-02) (implemented)
- Conversation created with each invitation (trigger, plus backfill); `send_message`, `mark_conversation_read`, `get_my_conversations` RPCs; participants read `messages` directly (RLS) for Realtime; "Pesan saya" list with unread marks and a chat page linked from invitations and gigs; read-only once the invitation ends; hidden for both after a block.
- **M12-MESSAGES (2026-12-19):** chat from the invitation on; read-only but kept after it ends; live via Supabase Realtime; plain text with contact details allowed and a safety reminder (draft wording, B.3).
- **Tests:** a non-participant cannot select messages or subscribe; a blocked pair cannot send; rate limit.

## Phase 4: Agreement, engagement, automatic matching

### M13: Terms confirmation + engagement creation (ENG-01, ENG-02, ENG-05) (implemented)
- **As built:** `agreement_terms` (versions), `engagements` (frozen terms), `engagement_events`; `propose_terms`, `confirm_terms`, `get_agreement`, `get_my_engagements` (RPC only); agreement page with disclaimers, engagement list and detail. Abandoning terms is `release_invitation` (M11). **M13-ENGAGEMENTS (recommended overnight, please confirm):** a proposal counts as the proposer's confirmation; OQ-24: a block cancels the pair's active engagements; the due date is required.
- `agreement_terms` versions, `propose_terms`, `confirm_terms` (creates the engagement), `abandon_terms`; payment disclaimer; in-person safety reminder; gig → `filled`; other pending invitations handled per OQ-3.
- **Decided:** OQ-6 24 h timeout then pause; OQ-19 fixed or hourly + estimated hours; OQ-21 draft wording in DECISIONS B.3 (needs final approval).
- **Acceptance:** PRD §15.10.
- **Tests:** confirming a stale version fails; one confirmation never creates an engagement; a direct insert into `engagements` is denied; a second engagement for the same gig is rejected.

### M14: Engagement lifecycle (ENG-03, ENG-08) (implemented)
- **As built:** `transition_engagement` (start, submit completion, confirm completion, request changes, cancel with reason), `resolve_cancelled_gig` (reopen or close, PRD-8), `get_engagement_timeline`; the transition table lives in SQL (`private.engagement_transitions()`) and TS (`domain/transitions.ts`) with parity tests. **M14-LIFECYCLE (recommended overnight, please confirm):** who does what, the cancellation reasons, reopening only before the gig's date, chat open after completion and closed after cancellation.
- `transition_engagement`: start, submit completion, confirm completion, cancel with a structured reason; timeline UI from `engagement_events`.
- **Decided:** OQ-7 request changes, no auto-complete; PRD-8 client chooses reopen or close.
- **Acceptance:** PRD §15.11, §15.12.
- **Tests:** full TS ↔ SQL edge-table parity test; a worker cannot confirm completion; an unrelated user cannot read the engagement.

### M15: Notifications (MSG-04, MSG-05) (implemented)
- **As built:** `notifications` (ids and a type only) written by triggers on invitations, terms and engagements; `get_my_notifications`, `count_my_unread_notifications`, `mark_notifications_read`; a live bell in the header (Realtime) and a "Notifikasi" page. **M15-NOTIFICATIONS (recommended overnight, please confirm):** in-app only; no notifications for chat messages or system cancellations; expiry notifications with the M16 job.
- `notifications` written inside transition RPCs; bell + history page; Realtime.
- **Tests:** each transition notifies the right party; notification payloads contain no private location or contact data.

### M16: Automatic matching + jobs (GIG-06, GIG-07, PRD §7.4) (implemented)
- **As built:** `match_runs`, `match_candidates`, `invitations.match_run_id`; `start_match_run` (app-ranked snapshot), `stop_match_run`, `resume_match_run`, `get_match_run`; run advancement by triggers; `private.process_due_work()` on `pg_cron` every minute; "Cari otomatis" panel on the gig page. **M16-AUTO (recommended overnight, please confirm):** due work inside the database (ADR-5 amended), runs start only without manual invitations, the client is notified of expiries.
- `match_runs`, `match_candidates` snapshot, `start_match_run`, `stop_match_run`, `process_due_work`, `/api/jobs/tick`, pg_cron trigger, match status view; gig expiry job.
- **Decided:** OQ-4 one mode at a time; OQ-5 withdraw on stop; OQ-6 pause after 24 h; PRD-7 2 h / 5 attempts; OQ-12 gig expiry.
- **Acceptance:** PRD §15.9, §15.10.
- **Tests:** integration with an injected clock: decline → next candidate; expiry → next; max attempts → exhausted; stop → no further invites; candidate blocked mid-run → skipped; never more than one pending invite per run; the processor is idempotent (run twice, same result); e2e automatic journey.

## Phase 5: Trust and moderation

### M17: Reviews (ENG-06) (implemented)
- **As built:** `reviews` (RPC only), `submit_review`, `get_engagement_reviews`, `get_profile_reviews` and `get_rating_summaries` (public), reveal by both-submitted or due work after 14 days, `review_requested` / `review_revealed` notifications, scoring v1.1 (reliability from ≥ 3 visible reviews). **M17-REVIEWS (2026-12-20, product owner):** 14-day window, "Baru" below 3 reviews, reviews feed reliability, profile summary + list per role.
- `submit_review`, public reputation summary, new-worker display (no stars, "Baru").
- **Decided:** OQ-10 1–5 stars, simultaneous reveal (both or 14 days), not editable.
- **Tests:** review only when `completed`; one per party; reviewee is the counterparty; hidden reviews excluded from the summary.

### M18: Reports, moderation queue, audit (ENG-07, MOD-01, MOD-03…05)
- **Part A (implemented):** staff rights need a two-factor session (OQ-22) and a staff security page enrols an authenticator app; `create_report` on profiles, listings, gigs, messages, engagements and reviews; "Laporan saya"; safety and payment-dispute reports freeze engagements (OQ-8). **Part B (implemented):** the moderation queue (`/dashboard/moderation`, two-factor staff only), hide/unhide, suspend/reinstate (closes and freezes), OQ-8 exits for frozen engagements, logged chat reads (OQ-20), the append-only audit log and notices to reporters and owners.
- `create_report` on all target types; engagement report → `under_review`; admin dashboard (queue, notes, hide/unhide, suspend/unsuspend, resolve under_review, business verification); `moderation_actions` append-only; reversals.
- **Decided:** OQ-8 dispute/safety reports freeze; OQ-20 report-linked, logged access. **Still open:** PRD-5 (business badge), PRD-11 (staffing).
- **Acceptance:** PRD §15.13.
- **Tests:** non-staff cannot reach admin routes or RPCs; every action writes an audit row; suspension closes invitations and hides content; reporter identity is not visible to the reported user.

### M19: Policy pages and disclaimers (MOD-06, ENG-05)
- Terms, privacy notice, safety guidelines, prohibited-gig policy (content from the product owner/legal); acceptance version recorded at onboarding.
- **Implemented (draft text):** `/terms`, `/privacy`, `/safety`, `/prohibited-services` with a draft banner; acceptance recorded at onboarding and asked again on a new `legal_version`. Final legal text still depends on PRD-12.
- **Acceptance:** PRD §15.16.

## Phase 6: Hardening and private beta

### M20: Hardening
- **Auth abuse controls (SECURITY_AND_PRIVACY §8.1 known gap):** per-email/per-IP limits on auth Server Actions, CAPTCHA, hosted email cooldown, current-password requirement.
- Full `security-reviewer` pass; RLS matrix completeness audit; account deactivation/deletion workflow (DATA_MODEL §6); security headers; error reporting; backup + restore test on staging; load test on search with seeded data; accessibility pass; P1 items as prioritised.
- **Acceptance:** PRD §15.14, §15.15; all of PRD §15 demonstrated on staging.

---

## P1 / later (not scheduled)
SK-06 portfolio uploads · SK-08 weekly calendar · GIG-09 open gig board · GIG-10 drafts/duplicate · MAT-10 city/province filters · MSG-03 attachments · MSG-06 email/push preferences · ENG-04 payment self-report · English UI · axe accessibility checks in CI.

---

## Traceability: PRD P0 requirements → milestone

| Req | Milestone | Req | Milestone |
|---|---|---|---|
| ID-01 | M3 | MAT-01 | M10 |
| ID-02 | M3 (enforced in M6, M11) | MAT-02 | M10 |
| ID-03 | M3 | MAT-03 | M10 |
| ID-04 | M3 | MAT-04 | M9, M10 |
| ID-05 | M3 | MAT-05 | M10 |
| ID-06 | M3, M18 | MAT-06 | M5 |
| SK-01 | M4 | MAT-07 | M5, M9 |
| SK-02 | M4 | MAT-08 | M2, M5, M9 |
| SK-03 | M6 | MAT-09 | M5, M7, M10 |
| SK-04 | M6 | MSG-01 | M12 |
| SK-05 | M6 | MSG-02 | M12 |
| SK-07 | M5 | MSG-04 | M15 |
| GIG-01 | M9, M16 (expire) | MSG-05 | M15 |
| GIG-02 | M9 | ENG-01 | M13 |
| GIG-03 | M7, M10 | ENG-02 | M13 |
| GIG-04 | M11 | ENG-03 | M14, M18 (under_review) |
| GIG-05 | M11 | ENG-05 | M13, M19 |
| GIG-06 | M16 | ENG-06 | M17 |
| GIG-07 | M16 | ENG-07 | M18 |
| GIG-08 | M11 | MOD-01 | M18 |
| | | MOD-02 | M8, M12 |
| | | MOD-03 | M18 |
| | | MOD-04 | M18 |
| | | MOD-05 | M18 |
| | | MOD-06 | M19 |

PRD §15 acceptance criteria: 1–2 → M3 · 3 → M4–M6 · 4–5 → M9 · 6–7 → M10 · 8 → M11 · 9 → M16 · 10 → M13/M16 · 11 → M12–M14 · 12 → M14/M17 · 13 → M18 · 14 → every milestone, audited in M20 · 15 → M1 onward · 16 → M19.
