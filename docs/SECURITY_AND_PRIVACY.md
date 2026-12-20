# Security and privacy

- **Status:** Approved (2026-12-18, product owner). Product decisions are recorded in DECISIONS.md Part B.
- **Related:** [ARCHITECTURE.md](ARCHITECTURE.md) · [DATA_MODEL.md](DATA_MODEL.md) · [DECISIONS.md](DECISIONS.md)

> This is an engineering design, not legal advice. Items that depend on Indonesian law (UU 27/2022 PDP, PSE registration, PP 17/2025, Permenkomdigi 9/2026) are flagged for specialist review (PRD §19).

---

## 1. Assets

| Asset | Sensitivity |
|---|---|
| Exact task addresses and worker service-area points | **High**: physical safety |
| Private contact data (email, phone) | High |
| Messages | High |
| Age attestation / DOB | High (child-safety compliance) |
| Engagement terms, prices, payment self-reports | Medium |
| Reports and moderation notes | High: reporter safety |
| Staff roles and service-role key | **Critical**: full bypass |
| Public profile, listings, reviews | Public by design, but integrity matters |

## 2. Actors

`anon` (signed out) · `authenticated` user (an owner, a counterparty on an invitation or engagement, or unrelated) · `moderator` / `admin` (from `staff_roles`) · `service` (job processor and moderation code path, using the service role) · external attacker with the anon key (assume the attacker has it: it ships to browsers).

## 3. Threat model (abuse cases → mitigations)

| # | Threat | Mitigation | Test |
|---|---|---|---|
| T1 | **IDOR**: reading or mutating another user's gig, invitation, engagement or conversation by changing an id | RPCs derive the caller from `auth.uid()`; RLS on every table; services never accept a profile id from the client as the actor | pgTAP RLS matrix + integration tests with foreign ids |
| T2 | **Location leak** through public queries, embedded joins or error messages | Private location tables (DATA_MODEL §3.3/§3.5); public views have explicit column lists; search returns distance bands only | pgTAP: column lists of public objects have no geography/address; e2e response inspection |
| T3 | **Trilateration**: repeated searches from different points to locate a worker | Coarse bands, searches anchored to the client's own gig location, search rate limits, minimum band of 2 km | Unit test of banding; rate-limit integration test |
| T4 | **Forced or ghost hiring**: an engagement created without the worker's consent | Engagement insert only in `confirm_terms` with both confirmations on the same version; no INSERT grant | pgTAP: direct insert denied; auto run cannot create an engagement |
| T5 | **Invitation spam / harassment** | Rate limit per client; GIG-08 index; blocks close invitations and lock conversations; contact verification required | Integration tests |
| T6 | **Privilege escalation to moderator** | Roles only in `staff_roles` (no self-insert); `is_moderator()` reads the table, never JWT `user_metadata` | pgTAP: authenticated cannot insert into staff_roles; metadata spoof has no effect |
| T7 | **Service-role key exposure** | Only in `lib/supabase/admin.ts` with `import 'server-only'`; never `NEXT_PUBLIC_*`; ESLint import restriction; CI secret scan (P1) | Build fails if imported client-side |
| T8 | **SECURITY DEFINER abuse** (search_path hijack, unchecked caller) | `set search_path = ''`, fully qualified names, functions in the `private` schema, `REVOKE EXECUTE FROM public`, explicit grants, caller check as the first statement | pgTAP: anon cannot execute; review checklist |
| T9 | **Malicious uploads** | Users never write to buckets directly where content is published unchanged: avatars are decoded and re-encoded by the server (format judged by content, pixel and size limits, all metadata including EXIF GPS removed) and stored with the secret key. Other buckets: private, MIME + extension + size allowlist, paths prefixed with the owner's profile id, signed short-lived URLs, no SVG/HTML, `Content-Disposition: attachment` for non-images | Unit tests (metadata stripping, bombs, formats); pgTAP (no user storage rights); e2e (published file has no metadata) |
| T10 | **Stored XSS** in bios, messages, listings | React escaping; no `dangerouslySetInnerHTML`; plain text only (no markdown in the MVP); CSP header | Lint rule + component test |
| T11 | **Misleading trust badges** ("verified") | Separate fields: `contact_verified_at` vs `business_details.verification_state`; badge text fixed in i18n and reviewed; no "identity verified" in the MVP (PRD §9.1) | Component tests on badge text |
| T12 | **Payment misrepresentation** | No "paid" state unless both reports agree; a disclaimer is shown wherever terms or payments appear (ENG-05) | Component + e2e tests |
| T13 | **Underage users** | 18+ attestation at onboarding (policy version recorded); no child accounts. **Attestation alone may not satisfy legal age-assurance duties** (PRD §3.3, OQ-11) | e2e: onboarding blocked without attestation |
| T14 | **Prohibited services** | Category `policy_status`; publishing denied for non-`allowed` categories; reports + hide | pgTAP |
| T15 | **Scraping of profiles** | Pagination caps (search: 20 per page), per-visitor rate limits at the hosting edge before beta (§4.6), anon search limited to listings (worker search requires a signed-in client with a gig) | Integration |
| T16 | **Logging personal data** | Structured logs with ids only; no message bodies, addresses, tokens or passwords; moderation metadata reviewed | Code review checklist |
| T17 | **Account takeover** | Supabase Auth (hashed passwords, email/OTP verification, its built-in rate limits); session cookies `httpOnly`, `secure`, `sameSite=lax` | — |
| T18 | **Race conditions** (double accept, accept after expiry, two engagements per gig) | `SELECT … FOR UPDATE`, partial unique indexes, lazy expiry check inside the transaction | pgTAP concurrency-style tests (two sessions) |

---

## 4. RLS matrix

Legend: **✓** allowed by an RLS policy · **RPC** only through a `SECURITY DEFINER` function (no direct grant) · **–** denied · **own** only rows the caller owns · **party** only rows where the caller is the client or worker · **pub** only public, non-hidden, active rows · **svc** service role (bypasses RLS; used only by jobs/moderation code).

RLS is **enabled on every table in `public`**. Default privileges revoke everything from `anon` and `authenticated`. Grants are added per table.

| Table | anon SELECT | auth SELECT | INSERT | UPDATE | DELETE | Moderator |
|---|---|---|---|---|---|---|
| profiles | active rows, public columns only (column grant; no `owner_user_id`, `contact_verified_at`, `created_at`, `timezone`: the coarse `is_contact_verified` and `member_since` are granted instead); normally via `public_profiles` | own row; full row via `get_my_profile()` RPC; others: active rows, public columns | RPC only (`complete_onboarding`) | own active row: `display_name`, `bio`, `timezone`, `is_client_enabled`, `is_worker_enabled` (column grant); status/verification never | – | SELECT all; status via `moderate` (M18) |
| profile_private | – | own | RPC only (onboarding) | – (no grant in M3) | – | – (break-glass via svc, audited) |
| business_details | rows of visible profiles: `profile_id`, `verification_state` only (column grant) | same | RPC only (onboarding, business accounts) | – (verification is staff-only, M18) | – | SELECT; verification via RPC (M18) |
| staff_roles | – | own row only | – | – | – | admin via svc |
| categories, skills, skill_aliases | usable rows only (active + `allowed`, chained through the parent's RLS); no `policy_status`/`is_active` columns | same | – (migrations; admin tools M18) | – | – | – (M18) |
| profile_skills | active, worker-enabled profiles; usable skills only | same, plus own rows of usable skills | RPC only (`set_my_skills`) | RPC only | RPC only | SELECT |
| service_areas (M5) | names of active areas (no `centre`) | same | – (migrations) | – | – | – |
| worker_settings | active, worker-enabled profiles | same + own | RPC only | RPC only | – | – (M18) |
| **worker_locations** | – (no grant) | **own only, without `service_point`** | RPC only | RPC only | RPC only (`delete_my_location`) | – (svc for investigation, audited) |
| worker_unavailability (M10) | – | own; eligibility RPC reads it as yes/no | RPC | – | RPC | SELECT (own) |
| service_listings | active, not hidden, owner active + worker-enabled, category usable | same + own (any status) | RPC only (`save_listing`, `duplicate_listing`) | RPC only (`save_listing`, `set_listing_status`); `is_hidden` – | – (archive instead) | SELECT all; hide via RPC (M18) |
| service_listing_skills | with a visible listing, usable skills only | same | RPC only | RPC only | RPC only | SELECT |
| listing_media (P1) | metadata of pub listings; files via signed URL | pub + own | own | own | own | SELECT; hide via RPC |
| gig_requests | – | own; party (invited worker sees the gig they're invited to, from M11) | RPC (`save_gig`) | RPC (`save_gig`, `set_gig_status`) | RPC (`delete_gig_draft`, drafts only) | SELECT; hide via RPC |
| **gig_locations** | – | **own** (never the point); invited worker **only after the release point (OQ-2)** via RPC returning address (M11) | RPC | RPC | RPC | none in M9; audited tool later (M18) |
| gig_request_skills | – | as gig_requests | own | own | own | SELECT |
| app_config | – | ✓ (non-secret keys) | – | – | – | admin via RPC (audited) |
| match_runs (M16) | – | RPC only (`get_match_run`, gig owner) | RPC (`start_match_run`) | RPC; triggers | – | – (M18) |
| match_candidates (M16) | – | – (no read path yet) | RPC (snapshot) | triggers | – | – (M18) |
| invitations (M11) | – | RPC only (no table grant; blocked pairs, close reasons and hidden gigs filtered) | RPC | RPC | – | – (M18) |
| invitation_events (M11) | – | – (audit; moderation in M18) | trigger | – | – | – |
| agreement_terms (M13) | – | RPC only (`get_agreement`, both parties, not blocked) | RPC | RPC (confirmations) | – | – (M18) |
| engagements (M13) | – | RPC only (`get_my_engagements`, both parties, not blocked) | RPC (`confirm_terms`) | RPC; block trigger | – | – (M18) |
| engagement_events (M13) | – | – (audit) | trigger | – | – | – (M18) |
| conversations (M12) | – | participant, active, not blocked (`private.can_read_conversation`) | trigger | RPC (`last_read_at`, `last_message_at`) | – | SELECT when linked to a report (audited, M18) |
| conversation_participants | – | not built (participants are columns on `conversations`) | – | – | – | – |
| messages (M12) | – | participant, not hidden, not blocked; also via Realtime under the same policy | RPC (`send_message`) | – | – | SELECT when linked to a report; hide via RPC (M18) |
| notifications (M15) | – | own (active profile; RLS, also via Realtime); display text via `get_my_notifications` (blocks and hidden gigs filtered) | trigger | RPC (`mark_notifications_read`) | – | – |
| reviews (M17) | revealed, not hidden (`get_profile_reviews`, `get_rating_summaries`) | same, plus own and, once revealed, the counterparty's (`get_engagement_reviews`) | RPC (`submit_review`) | – | – | – (hide in M18) |
| blocks | – | own (as blocker only; blocked user cannot see who blocked them) | RPC (`block_profile`, `unblock_profile`, `get_my_blocks`) | – | RPC | SELECT |
| reports (M18) | – | RPC only: the reporter's own (`get_my_reports`, status only); never the reported person | RPC (`create_report`) | – | – | via moderation RPCs with a two-factor session (part B) |
| moderation_notes | – | – | staff | – | – | ✓ |
| moderation_actions (M18) | – | – | – | – | – | written by `mod_*` RPCs (two-factor staff); read only through `mod_get_report`; no API grants; UPDATE/DELETE/TRUNCATE blocked by trigger (append-only) |
| moderation_notices (M18) | – | own, via `get_my_moderation_notices` (also when suspended) | – | – | – | written by `mod_*` RPCs |
| rate_limits (`private`) | not exposed | not exposed | RPC | RPC | svc job | – |

**Storage buckets:**

| Bucket | Public? | Read | Write |
|---|---|---|---|
| `avatars` (M3) | public objects: server re-encoded 512×512 WebP only | anyone by URL; no listing | **server only** (secret key, `avatar-storage.ts`), path `{profile_id}/{uuid}.webp`, bucket allows only `image/webp` ≤ 2 MB. Users upload JPEG/PNG/WebP ≤ 5 MB to the Server Action |
| `listing-media` (P1) | private | signed URL from server for active listings | owner path, size/MIME allowlist |
| `message-attachments` (P1) | private | participants via signed URL | participants, RPC-registered |

**Moderator access** to private content (messages, locations) is limited to targets linked to an open report. Every such read is logged in `moderation_actions` (action `conversation_read`, with the reason). OQ-20 is decided (approved default): only a chat linked to a message or engagement report, read through `mod_read_conversation` (a POST, never on page load).

**Column grants are pinned.** `supabase/tests/002_security_guards.test.sql` (guard 11) lists every column privilege that `anon` and `authenticated` hold in `public`/`private`; guard 12 forbids table-wide DELETE/TRUNCATE/TRIGGER. Any new grant must be added to that allowlist on purpose and reviewed.

### 4.1 Known follow-ups from the M3 security review

| Finding | Risk | Planned in |
|---|---|---|
| `profiles.owner_user_id` references `auth.users` with `on delete restrict`, so an auth user with a profile cannot be deleted directly | Blocks ad-hoc deletion (on purpose, so engagement history is never orphaned); the deactivate-and-anonymise workflow (DATA_MODEL §6) is the only deletion path and must exist before beta | M20 (deletion workflow), retention periods OQ-12 |
| Display names and bios are checked for length only: no control, zero-width or bidi-override characters check, no reserved names ("Admin", "Qerjaan") | Look-alike or impersonating names | Before M7 (first public browse): DB check + reserved-name list |
| Onboarding and profile edits are not rate limited | Spam accounts, edit floods | M11 rate-limit mechanism, then applied here |
| Active public profiles can be paged through the Data API (T15) | Bulk scraping of names/bios/area labels | M7/M10 search caps; revisit whether `profiles` should be readable by `anon` at all |
| A banned auth user keeps a valid JWT until it expires | Short window of continued access | M18: suspension also checks `auth.users.banned_until`; keep JWT expiry short (§8.1) |

### 4.2 Known follow-ups from the avatar security review

| Finding | Risk | Planned in |
|---|---|---|
| Avatar uploads are not rate limited, and image processing is CPU-heavy | Resource exhaustion by repeated uploads (decodes are capped at 2 concurrent and 16 MP) | M11 rate-limit mechanism, then applied here |
| `serverActions.bodySizeLimit` is 6 MB for every Server Action (needed for 5 MB uploads) | Each unauthenticated request can make the server buffer up to 6 MB | Before beta: cap request size at the proxy/host for other routes, or move the upload to a Route Handler with its own limit |
| Deleting a replaced avatar is best effort; failures leave an orphan file in the public bucket | Stale public files | M16: cleanup job for files not referenced by any profile |
| Avatars are cached for a year (new name on every upload); a removed avatar may stay in caches | Removed photo reachable by old URL for a while | Accepted for now; moderation takedown path in M18 |
| A suspended profile's avatar stays reachable by URL | Visibility after suspension | M18: moderation removes it with the privileged client |

### 4.3 Known follow-ups from the skills security review (M4)

| Finding | Risk | Planned in |
|---|---|---|
| `search_skills` is not rate limited and scans every skill and synonym (the trigram indexes are not used by its scoring) | CPU cost grows with the taxonomy; cheap today (26 skills) | M7 (anon search): index-friendly `<%` matching, then the M11 rate limiter |
| Anyone can list `profile_skills` of active workers through the Data API | Bulk scraping of who offers what (no locations) | M7/M10: decide whether worker discovery stays public or moves behind search RPCs (T15) |
| Moderators see skill ids but not restricted taxonomy rows | Moderation tooling gap, not a leak | M18: moderator read path for the taxonomy |
| `search_skills` is signed-in only, but the taxonomy tables are readable by anon | Not a control; a product choice | M7 |

### 4.4 Known follow-ups from the location security review (M5)

| Finding | Risk | Planned in |
|---|---|---|
| The GPS button sends a position (rounded to 2 decimals, about 1 km, in the browser and again on the server) through a Server Action and an RPC | A request-body logger (APM, proxy, Postgres statement logging) could record an approximate position | Before beta: configure observability and Supabase logs not to record request bodies or statement parameters for this path (§8.1 checklist) |
| `find_nearest_service_area` is not rate limited | Scripted calls (it only reveals public neighbourhood names) | M11 rate limiter |
| Matching must not rely on `worker_locations` alone | A stale row could make someone matchable | M10: eligibility requires an active profile with `is_worker_enabled`, `is_available` and `accepts_physical` (a trigger already deletes the location when "offer services" is turned off) |
| Area centres come from OpenStreetMap and were not checked on the ground | A wrong centre skews distances by a few km | Before beta: product owner spot check of the 34 neighbourhoods |

### 4.5 Known follow-ups from the listings security review (M6)

| Finding | Risk | Planned in |
|---|---|---|
| Anyone can page through all active listings through the Data API (T15) | Bulk scraping of offers and prices | M7 added a capped search RPC (20 per page); rate limits and removing anon table grants are before-beta hardening (§4.6) |
| Listing writes are rate limited (`listing_writes_per_hour`, 60) inside the RPC's transaction, so failed attempts are not counted | Repeated failing calls cost some database work | M11 rate-limit mechanism (counted in a separate committed step) |
| An active "either" listing stays active after the worker removes their area (it can still be done remotely) | It could look like in-person work is offered | M10: matching and listing display treat "either" without an area as remote only |
| Concurrent creates are serialised by the profile row lock, but no test runs two sessions | Untested race on the 20-listing limit | M20 hardening (two-session test) |

### 4.6 Listing search (M7): accepted risk and follow-ups

**Accepted (product owner, 2026-12-18):** because search shows distance bands under the both-radii rule, a determined person who repeats searches from many neighbourhoods and distances can infer which **kelurahan** a worker chose (publicly only the kecamatan is shown) and roughly their **travel radius**. Never an address: the stored point is the kelurahan centre. Workers are told this in the service-area section. Mitigation: per-visitor rate limits at the hosting edge before beta.

| Finding | Risk | Planned in |
|---|---|---|
| `search_public_listings` and `find_nearest_service_area` are callable by anyone directly through the Data API without a rate limit | Probing (above), scraping, database load | Before beta: edge rate limits on `/rest/v1/rpc/*` and the browse page (the database sees only the app server's IP), plus an anon statement timeout |
| Search scans all active listings per call (pre-filter avoids most distance calculations) | Cost grows with the number of listings | Revisit with real data (M20 load test) |
| Visibility rules are repeated by hand in the definer function | Future drift from RLS | Guarded by the parity test in `012_listing_search` (results ⊆ RLS-visible); extend it when rules change |
| Direct callers of `find_nearest_service_area` send unrounded coordinates (rounding happens in the database) | Approximate position in request logs | Same log settings as §4.4 |

### 4.7 Blocks (M8): accepted risk and follow-ups

**Accepted (product owner, 2026-12-19):** a blocked person can infer the block, because the blocker's profile is "not found" while signed in but visible signed out (and to anyone else). Inherent to hiding both ways.

Fixed in M8 after the security review: only **active** profiles can be blocked (a non-active one gets the same `PROFILE_NOT_FOUND` as an unknown id), and `get_my_blocks` drops the name and avatar of blocked profiles that are no longer active. `private` is not an exposed API schema (`supabase/config.jsonc` `api.schemas`), so `private.block_peer_ids()` is reachable only through RLS policies.

| Finding | Risk | Planned in |
|---|---|---|
| The 500 cap limits how many people one profile blocks, not how many block one profile. Many (sybil) accounts blocking one person grow that person's `block_peer_ids()` array, slowing their profile and search queries | Targeted slowdown; needs mass account creation | With the sign-up abuse controls before beta (§8.1, CAPTCHA and per-IP limits); revisit the array approach in the M20 load test |
| Avatars are in a public bucket: a blocked person who kept an avatar URL can still load the image | Minor; the URL is no longer shown to them | Accepted; revisit if avatars become private (signed URLs) |
| A suspended blocker cannot unblock (RPCs need an active profile); their blocks stay in force | Design choice, no leak | Revisit with moderation (M18) |
| Failed block attempts (unknown id, cap reached, self) roll back the rate-limit counter (the M2 limiter gap) | Unlimited failed attempts; with the fix above they reveal nothing | Fixed with the limiter redesign (M11) |

### 4.8 Gig requests (M9): follow-ups from the security review

No critical or high findings. Fixed in M9: open window gigs stay editable after they start (until they end); dates more than `gig_max_schedule_days` (365) ahead cannot be published; drafts are capped (`gig_max_drafts_per_client` 20); the form rejects the same control, zero-width and direction characters as the database; status and delete RPCs rate-limit before looking up the gig; more OQ-17 lock tests; the description hint tells clients not to type the exact address there.

| Finding | Risk | Planned in |
|---|---|---|
| Moderators can read every gig's free text (`description`, `deliverables`), where a client might still type an address | Address exposure to staff | Moderator reads audited with the moderation tools (M18); the form hint discourages it |
| `area_label` (kecamatan) of a gig will be visible to invited workers | Approximate area, by design (OQ-2) | M11 |
| A suspended client can still read their own gigs (`get_my_gigs` checks sign-in, not status), like `get_my_profile` | None beyond their own data | Intended; revisit with account deletion (M20) |
| Cancelling a gig that is already past its date stores `cancelled`, not `expired` | Analytics consistency | Intended: the client's explicit action wins; the M16 job only touches gigs still `open` |
| Concurrent publishes against the open-gig cap are serialised by the profile row lock, but pgTAP cannot test concurrency | Cap bypass if the lock were removed | Integration tests (when added) |

### 4.9 Manual discovery (M10): accepted risk and follow-ups

No critical or high findings. Fixed in M10: paging no longer re-runs the rate-limited search (results are paged in the browser); a partial overlap with an unavailable range is not distinguishable from "free" (it would reveal single days off); skills in disabled categories count neither as required nor as matched; the search reads the caller's profile without a row lock.

**Accepted risk (extends M7-RISK):** a client can open gigs at chosen kelurahan and radii and see which **named** workers appear in which distance band, and so infer a worker's kelurahan and, from when they stop appearing, their travel radius. Never an address or a precise point (stored points are kelurahan centres). Mitigations: owner-only, open gigs only, 10 open gigs and 60 gig changes per hour, 60 searches per hour, OQ-17 locks once invitations exist.

| Finding | Risk | Planned in |
|---|---|---|
| Workers are discoverable by name, photo and kecamatan once they offer services, even without a published listing | Wider exposure than listing browse | **Product question for the owner** (keep, or require a listing / an explicit "can be found" opt-in) |
| Unavailable dates are stored as dates in the worker's timezone; changing the timezone later shifts them | Off by up to two hours | Accepted for the pilot (WITA by default) |
| A per-day cap on distinct gig areas searched would slow location probing further | Inference speed | Revisit with the edge rate limits before beta (M20) |
| The rate limiter refunds attempts that fail later in the same call (M2 gap) | Unlimited failing calls, which write nothing | M11 limiter fix |

### 4.10 Invitations (M11): follow-ups from the security review

No critical findings. Fixed in M11:
- **(high) Block leak:** no direct table reads of `invitations`. A participant could otherwise read `closed_reason = 'blocked'`. All reads go through RPCs that leave out blocked pairs.
- **(high) Probing:** an ineligible invite returns `null` instead of raising, so the attempt is counted and committed (`invitation_ineligible_per_hour` 10). This stops probing one worker's area or dates through repeated invites despite the M2 limiter gap.
- **Exact address:** shown only while an accepted invitation is live (gig open, not hidden, not past its date) or converted.
- **Suspended accounts:** read nothing.
- **Hidden gigs:** moderation-hidden gigs drop out of the worker's views.
- **Release:** either party can release an accepted invitation (`release_invitation` → `abandoned`), so slots and the OQ-17 lock cannot be held hostage.
- **Re-invite spam:** a 24 h cooldown (`invitation_cooldown_hours`) after a decline or withdrawal.
- **Client's list:** invitations with a blocked worker are left out of it.
- **Event log:** events record the acting profile only for that party's own actions; expiry, gig close and block are logged as system changes.
- **Locking:** accept locks the gig before the invitation, the same order as the cancel trigger.
- **Worker controls:** the invitation page links to the client's profile to block them.

| Finding | Risk | Planned in |
|---|---|---|
| Free-text notes can carry links or phone numbers | Spam/phishing to workers | Reports (M18); consider link/phone filtering with messaging (M12) |
| No "Laporkan" (report) on invitations | Harassment handling | M18 |
| Moderators cannot read invitations or their events yet | Investigations | M18 (audited reads) |
| A gig that expires lazily keeps `accepted` invitations until the M16 job | Stale status (address is already hidden) | M16 |
| The M2 limiter still refunds other failed calls (only ineligible invites are counted separately) | Unlimited failing calls that write nothing | Revisit with the edge rate limits (M20) |

### 4.11 Conversations (M12): follow-ups from the security review

No critical or high findings. Realtime delivery is filtered per subscriber by the same row rules, so a tampered subscription filter receives nothing. Fixed in M12:
- **Read times:** `*_last_read_at` is no longer readable by the other participant (it acted as a read receipt or presence signal).
- **Hidden gigs:** workers cannot read chats of moderation-hidden gigs, directly or through Realtime.
- **Unread marks:** sending no longer marks the other person's unseen messages as read.
- **Message order:** the sender's own copy uses the database timestamp, so order matches the Realtime copy.
- **Validation first:** malformed messages are rejected before the rate limiter.
- **Realtime join:** the chat joins Realtime with the signed-in user's token. Before this fix it joined anonymously and received nothing.

| Finding | Risk | Planned in |
|---|---|---|
| A message can land milliseconds after the invitation ends (no shared lock with invitation changes) | Negligible | Accepted |
| The limiter is per sender, not per conversation; failed sends are not counted (M2 gap) | A client with several invitations can send 60 messages per 10 minutes to each worker | Revisit with notifications (M15) and the edge limits (M20) |
| An open Realtime channel keeps its token until it expires (about 1 h) | Policies are still checked per event (block and suspension apply) | The ban flow must also suspend the profile (M18) |
| `mark_conversation_read` is not rate limited | Writes only the caller's own row | Accepted |

### 4.13 Engagement lifecycle (M14): follow-ups from the security review

No critical or high findings. Fixed in M14:
- **Block reason:** a block-cancelled engagement reads as a neutral "cancelled by the system" (`cancel_reason` and timeline `system`), so an unblock does not reveal who blocked whom.
- **Re-invite cooldown:** it also applies after a cancelled engagement with the same worker on the same gig.
- **Page crash:** `?done=` values are looked up with `Object.hasOwn`; prototype keys previously crashed the page.
- **Oversized notes:** an oversized cancel note is rejected before any processing.
- **No ranking boost:** reopening keeps a dated gig's original publish time.

| Finding | Risk | Planned in |
|---|---|---|
| After a cancel and reopen, the previous worker's old invitation still shows the live gig text, kecamatan and a distance band (not the address), like a declined invitation | Small, approximate location hints if the client moves the gig | Consider a frozen summary for ended invitations (M18) |
| `completion_submitted` has no exit if the client never responds (OQ-7: no auto-complete) | A stuck engagement | Reports (M18) |
| `no_show` and `safety` reasons are shown to the other party without a dispute path | Reputation | Reports and moderation (M18) |
| An active party can advance an engagement with a suspended counterpart | Intended for now | Revisit with moderation (M18) |
| The reopen expiry check duplicates `gig_is_expired` logic (which needs `status = 'open'`) | Drift | Refactor when the M16 expiry job lands |

### 4.14 Notifications (M15): follow-ups from the security review

No critical or high findings. Fixed in M15:
- **Direct reads:** the row rule on `notifications` applies the same block and hidden-gig filter as the list (`private.can_see_notification`), so a direct read or a Realtime event cannot reveal a block by differing from it.
- **Bell count:** the bell re-fetches the filtered count on each event instead of adding 1.
- **Invite/withdraw spam:** an invitation withdrawn before the worker saw it removes its unread notification instead of adding a second one.
- **Actor check:** only an engagement action by one of its two parties notifies; a stale or system actor does not.
- **Header resilience:** the header survives a failing profile lookup.

| Finding | Risk | Planned in |
|---|---|---|
| A client can still send one notification per invitation to the same worker across many gigs (bounded by `invitation_writes_per_hour` 20) | Nuisance | A per-(client, worker) daily cap if the pilot shows abuse; reports (M18) |
| Notifications have no retention or pruning | Table growth | Retention decision (OQ-12, needs legal review); prune job with M16 |
| Old notifications show the live gig title after an invitation ends | Titles only (hidden gigs filtered) | Frozen summaries (M18) |
| `mark_notifications_read` is not rate limited | Writes only the caller's own rows | Accepted |

### 4.15 Automatic matching and due work (M16): follow-ups from the security review

Two high findings, both fixed in M16:
- **Eligibility probe:** the client-sent snapshot could test whether any worker id passes the hard filters. Now only ids eligible at the start are stored, and every dropped id costs one ineligible attempt (`invitation_ineligible_per_hour` 10). The charge is committed by `private.consume_rate_limit`, which records without raising.
- **Spam limits:** automatic invitations skipped the re-invite cooldown and the write limit. Now runs skip workers in the cooldown (decline, withdrawal, cancelled engagement), cap automatic invitations at **3 per worker per client per day** (`auto_invites_per_worker_per_day`), and starting a run counts as an invitation write.

Also fixed:
- **Lock order:** stop and resume lock the gig first.
- **Error isolation:** due work handles each item in its own subtransaction and skips locked gigs. A failure to advance a run pauses it instead of undoing a worker's decline.
- **Suspended clients:** their runs are cancelled.
- **Manual withdrawal:** withdrawing a run's invitation by hand advances the run.
- **Resume:** it first applies lazy abandonment.
- **Matching mode:** reset when a gig closes.
- **Snapshot validation:** scores and components are validated.
- **Pruning:** rate-limit windows and pg_cron's run log are pruned.
- **Scheduler schema:** API roles have no access to the `cron` schema (tested).

| Finding | Risk | Planned in |
|---|---|---|
| Run progress (attempts, who is invited) can hint that a candidate blocked the client or was suspended | Same class as M8-RISK | Accepted; revisit with moderation (M18) |
| The client controls the order of the snapshot and the stored score components | Audit value of `components` is limited; reach is not (every invite re-checks eligibility and limits) | Server-side ranking if scoring moves into SQL |
| A paused run keeps its old ranking if the client edits the gig's key fields | Stale order (eligibility is re-checked) | Cancel paused runs on key-field edits (later) |
| No limit on how many invitations a popular worker receives from different clients | Inbox flood | Revisit after the pilot |

### 4.19 Policies and acceptance (M19): security and privacy review

No critical or high issues. Fixed in M19:
- **Privacy notice accuracy:** it now covers IP addresses and server logs, which account emails are sent (and that other notifications are in-app only), matching records with scores, the copy of reported content and the reporter identity kept for moderators, and that moderators read the reported message's conversation (newest messages) only while the report is open, with a written reason, and logged.
- **Closing an account** is described as "on request" (no self-service deletion yet).
- **A test fails if the Terms or Privacy text changes without a new `legal_version`.**
- **After accepting**, the dashboard layout re-renders (it previously kept showing the accept screen until a reload).

Notes:
- **The acceptance screen records consent; it is not access control.** Pages, server actions and RPCs keep their own checks, and a signed-in user can still call RPCs directly without accepting. An open tab is asked at its next full load.
- **Earlier versions of the text are not archived** in the app (git history keeps them).

### 4.18 Moderation (M18 part B): security review

No critical issues. Fixed in part B:
- **Frozen jobs had no exit** when a suspension froze them: a report about a person now lists that person's frozen jobs with the restore, complete and cancel actions, and their history.
- **Audit rows blocked deletions:** `moderation_actions` keeps plain ids without foreign keys, so deleting a reporter or content no longer collides with the append-only trigger.
- **Moderation cancellations** showed as the other party's doing; they now show as system cancellations.
- **Own cases:** a moderator can't act on a report, content or job about themselves.
- **Chat reads** (OQ-20) need an open report that points to that chat and return the newest 500 messages.
- **Restoring a job** is refused while either party is suspended.
- **Automatic runs:** suspensions and hidden gigs switch the gig back to manual; a run waiting on a suspended worker pauses.
- **Each action must be filed under a report about the same content or person.**
- **The e2e staff helper** refuses anything but the local stack.

Open, before beta:
- **No second approver or rate limit for moderator actions.** Everything is logged; with one or two pilot moderators (PRD-11) this is accepted for now.
- **A hidden message stays on screen for a participant with the chat open** until they reload (Realtime doesn't deliver rows the reader can no longer see).
- **A deactivated account can't be suspended**, and the newest 20 notices are shown; a lasting "account suspended" banner would help.
- **The reporter's "reviewed" notice and the owner's notice share a timestamp**, so a reporter can infer that something was done.

### 4.17 Reports and staff two-factor (M18 part A): security review

Fixed in part A:
- **A second authenticator could reach two-factor rights with a stolen password.** The staff security page now enrols only when no verified factor exists, and verifies only the caller's own factor.
- **Escalating a report did nothing.** A repeat report on the same engagement in a freezing category now upgrades the open report and freezes the engagement.
- **Blocked pairs** can't report each other's profile, listings, gigs or reviews (same "not found" as everything else).
- **Evidence:** each report stores a snapshot of the reported content.
- **Freezes** are limited to 3 per profile per day, and the other party is told the engagement is under review (never by whom).
- **The report button** no longer appears on your own listing.

Open, for part B or before beta:
- ~~A freeze has no exit until part B ships~~ (resolved in part B).
- **Hosted MFA settings:** keep TOTP enabled and check GoTrue's MFA verification rate limit and `max_enrolled_factors` on each hosted project.
- **A staff session keeps `aal2` until its token expires** after a factor is removed. Revoking a staff role takes effect immediately.
- **Coordinated report spam** from many accounts: part B must never hide content automatically based on report counts.

### 4.16 Reviews (M17): follow-ups from the security review

No critical or high findings. Reviews are readable only through the RPCs, which apply the reveal rule: both reviewed, or the 14-day window ended. Before the reveal, neither party learns whether the other has reviewed. Concurrent submissions serialise on the engagement row lock. Fixed in M17:
- **Block oracle:** the summary and the list both leave out reviews written by, or about, someone the viewer is blocked with. Previously the summary could reveal a block, and a blocker's name and text were shown to the person they blocked.
- **Blocked pairs:** a blocked pair cannot review each other.
- **Blank reviews:** whitespace-only text is refused.
- **Index:** a plain index on the reviewee replaces a partial index the planner could not use.

| Finding | Risk | Planned in |
|---|---|---|
| Reviews cascade-delete with the reviewer's account, so a revealed review can disappear | "Not editable" bypassed through account deletion | Anonymise instead of delete (account deletion, M20) |
| The 3-review threshold also lives in TypeScript | Drift if `review_min_count` changes | Read from config with the admin tools (M18) |
| Collusion between two accounts can inflate ratings | Reliability inflation (10 %) | Distinct-reviewer minimums or repeat-pair down-weighting after the pilot; reports (M18) |
| A public review shows that the reviewer and reviewee worked together | Intended by the "profile list" decision | Accepted |
| `get_profile_reviews` returns at most the newest 50 | Older reviews are not listed (the summary counts them) | Pagination when needed |
| The blank and invisible-character rules miss U+00A0, U+2028/2029 and a few others (shared with gigs) | Odd-looking text | Tighten the shared pattern later |

---

## 5. Server-side authorization rules (first layer)

Every service function, before calling the DB:
1. Resolves the session (`supabase.auth.getUser()`, which verifies the JWT; `getSession()` alone is not trusted on the server).
2. Loads the caller's profile and checks `status = 'active'`.
3. Checks the capability (`is_client_enabled` for gig and invitation actions, `is_worker_enabled` for listing and response actions).
4. Checks contact verification for publishing and inviting (ID-02).
5. Checks the rate limit for spam-prone actions.
6. Calls the RPC, which repeats the ownership and participation checks (second layer).

Error responses never reveal whether a resource exists when the caller is not entitled to see it (return `NOT_FOUND` rather than `FORBIDDEN`).

## 6. Location privacy rules (MAT-07/09, PRD §8)

1. Location is optional for remote use. GPS permission is never required. A manual pin or area pick is always available.
2. The browser geolocation API is used only on an explicit button press, never in the background, and is never stored without a user action.
3. Workers set a **service-area centre** (UI copy encourages choosing a public point or neighbourhood, not home).
4. Public surfaces show `area_label` and a distance band only.
5. The exact task address is stored in `gig_locations.address_text` and released to the counterparty only at the release point (**OQ-2**; the proposal is after the worker accepts). Before that, the worker sees `area_label` + distance band.
6. Users can change or delete their location at any time. Deleting it disables physical matching.
7. Coordinates are never written to logs, analytics, notifications or `match_candidates`. Workers' stored points are neighbourhood centres, never a user position (M5). A browser position (GPS button) is rounded to about 1 km before it leaves the device, is used once to find the nearest neighbourhood, and is never stored.
   Guard tests 13 and 14 ensure no API role can read a coordinate column or call a function that returns coordinates.
8. The in-person safety reminder (PRD §9.1) is shown on physical gig invitations and terms confirmation.

## 7. Rate limits (initial proposals, all configurable)

| Action | Limit (proposal) |
|---|---|
| Invitations created or withdrawn | 20 / hour / client (`invitation_writes_per_hour`), 3 active per gig (`manual_max_active_invitations`) (M11) |
| Invitation responses | 60 / hour / worker (`invitation_responses_per_hour`) (M11) |
| Messages sent | 60 / 10 min / profile (`messages_per_10_minutes`) (M12) |
| Terms proposals and confirmations | 30 / hour / profile (`terms_writes_per_hour`) (M13) |
| Engagement status changes | 60 / hour / profile (`engagement_writes_per_hour`) (M14) |
| Reviews submitted | 30 / hour / profile (`review_writes_per_hour`) (M17) |
| Reports filed | 10 / day / profile (`reports_per_day`); a repeat on the same open target returns the open report (M18) |
| Reports filed | 10 / day / profile |
| Worker search RPC | 60 / hour / client (`match_searches_per_hour`); results are paged in the browser so paging costs nothing (M10) |
| Unavailable ranges | 30 / hour / worker (`unavailability_writes_per_hour`), 20 current ranges max (M10) |
| Gig changes | 60 / hour / client (`gig_writes_per_hour`), 10 open gigs max (`gig_max_open_per_client`) (M9) |
| Block / unblock | 30 / hour / profile (`block_writes_per_hour`), 500 blocks max (`block_max_per_profile`) (M8) |
| Public listing search | 120 / 10 min per visitor IP, **at the hosting edge** (Vercel firewall or equivalent), before beta: the database only sees the app server's IP (§4.6) |
| Sign-up / OTP / recovery | Supabase Auth built-in limits |

## 8. Secrets and environment

- `.env*` is git-ignored. `.env.example` holds names and fake values only.
- `NEXT_PUBLIC_*` may hold only the Supabase URL and the publishable key (which acts as the `anon` role).
- The Supabase secret key (`SUPABASE_SECRET_KEY`), `JOBS_SECRET` and the geocoding key are server-only. They are rotated if they are ever exposed.
- Local, staging and production use separate Supabase projects. No production data is copied to lower environments.

### 8.1 Hosted Supabase auth settings (staging and production)

`supabase/config.jsonc` configures the local stack; per-project overrides live under `remotes` (staging: `remotes.staging`, pushed with a reviewed `config push`; status in `docs/DEPLOYMENT.md`). Nobody changes a hosted project without the product owner's approval (CLAUDE.md).

- **Site URL** and **redirect URLs**: the real domain only (no localhost).
- **Confirm email**: on (PRD-4). Unconfirmed accounts cannot sign in.
- **Secure password change**: on. **Minimum password length** 8, **requirements** letters + digits.
- **Email templates**: copy `supabase/templates/confirmation.html`, `recovery.html` and `email_change.html` (links go to `/auth/confirm?token_hash=…`, required for the server-side flow). Subjects as in `config.jsonc`.
- **Custom SMTP**: required before beta. The built-in email service is limited to a few emails per hour and is best-effort.
- **JWT signing keys**: asymmetric keys (the default for new projects) let `getClaims()` verify sessions locally instead of calling the Auth server.
- **Leaked-password protection** and **CAPTCHA** on sign-up: evaluate before public beta (abuse protection, SECURITY_AND_PRIVACY §3 T5/T17).
- **Email cooldown** (`max_frequency`): about 60 s on hosted projects (local uses 1 s so tests can send several emails).
- **Known gap, must be fixed before beta:** sign-up, sign-in, password reset and resend run as Server Actions, so Supabase Auth sees the **app server's IP**, not the user's. Its per-IP limits would then be shared by all users (easy to exhaust, useless per user). Before beta: app-level limits per email and per client IP on these actions (`private.check_rate_limit`, consumed in its own transaction), CAPTCHA on sign-up and reset, and a check of how the client IP reaches Supabase from the hosting provider.
- **Addressed in M20:** Cloudflare Turnstile on sign-up, sign-in, reset and resend (Supabase verifies the token); app-level limits per email and per visitor IP (`consume_auth_rate_limit`, keyed HMAC hashes, service role only). The app checks before a request and counts only attempts that got past the CAPTCHA (for sign-in only wrong passwords), so a bot cannot lock someone out without solving CAPTCHAs: failed sign-ins 10 per email and 50 per IP per 15 min, sign-ups 20 per IP per hour, reset/resend 5 per email and 20 per IP per hour. A missing IP uses a shared bucket; IPv6 is grouped by /64. Direct calls to Supabase Auth with the publishable key skip the app limits but still need a solved CAPTCHA each time; Supabase's own limits apply. Only a reset link less than 15 minutes old skips the current-password check. The CSP allows inline scripts (no nonces, to keep static rendering), so it limits where data can go more than it stops injected scripts. Changing the password while signed in needs the current one (not after a reset link). Security headers: CSP (inline scripts allowed, no nonces, to keep static rendering), HSTS, `frame-ancestors 'none'`, `nosniff`, referrer and permissions policies.
- **Require current password** for password changes from a normal session (`require_current_password`): planned with the account settings page. Recovery-link sessions are exempt. Other sessions are already signed out after a password change.

## 9. Security headers

CSP (no `unsafe-inline` scripts once the nonce setup is in place), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self)`, `frame-ancestors 'none'`, HSTS on the production domain.

## 10. Privacy-by-design checklist (UU 27/2022, needs legal review)

- [ ] Purpose list per data category (profile, contact, location, messages, reviews, reports).
- [ ] Privacy notice in Bahasa Indonesia before sign-up completes (MOD-06, PRD §15.16).
- [ ] Data minimisation: no DOB (OQ-11 approved: attestation only), no ID documents in the MVP.
- [ ] User rights: access/export, correction (profile edit), deletion workflow (DATA_MODEL §6), withdrawal of location.
- [ ] Processor list (Supabase, hosting, email/SMS, geocoding) and international-transfer assessment, depending on the region choice (OQ-14).
- [ ] Retention schedule (OQ-12).
- [ ] Breach-response contact and procedure before beta.
- [ ] PSE registration assessment (PRD §19).

## 11. Wording rules (product-policy controlled)

- Contact verification badge: "Email terverifikasi" / "Nomor terverifikasi". **Never** "Identitas terverifikasi" in the MVP.
- Business badge: only shown for `verified`. The wording depends on PRD open decision #5.
- Payment disclaimer (ENG-05): the final text needs product-owner approval (ADR wording is listed under OQ-21). It must say that the platform does not process, hold or guarantee payment and is not an escrow service.
- Ratings are never described as proof of safety or identity (PRD §9.3).

Any change to these rules needs explicit product-owner approval (CLAUDE.md).
