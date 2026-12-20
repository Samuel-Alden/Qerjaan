# Data model

- **Status:** Approved (2026-12-18, product owner). Product decisions are recorded in DECISIONS.md Part B.
- **Related:** [ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) · [DECISIONS.md](DECISIONS.md)

SQL fragments are illustrative only.

---

## 1. Conventions

- **Schemas:** `public` holds the tables (exposed through PostgREST, so all are RLS-enabled). `private` holds helper functions and internal tables that are not exposed. `extensions` holds PostGIS, pg_cron and pg_net.
- **Keys:** `uuid` primary keys (`gen_random_uuid()`), except where noted.
- **Timestamps:** `timestamptz`, stored in UTC. Every table has `created_at default now()`, and mutable tables also have `updated_at` (maintained by trigger).
- **Money:** `bigint` whole rupiah, with the column suffix `_idr`. Wherever money appears, a `currency text not null default 'IDR' check (currency = 'IDR')` column sits next to it. No `float`, `real`, `double precision` or `numeric` arithmetic happens in app code.
- **Enums:** Postgres `enum` types for states (for example, `invitation_status`). Values can be added in migrations, never removed.
- **Geography:** `extensions.geography(Point, 4326)`, with a GiST index on every geography column. Radii are stored as `integer` metres, with a `check (radius_m between 1000 and 100000)` (the upper bound is a proposal).
- **Soft delete:** rows that other records reference are deactivated (`status`, `archived_at`) instead of deleted. See §6.
- **Naming:** `profile_id` always means `profiles.id`, never `auth.users.id`.

---

## 2. Entity-relationship overview

```mermaid
erDiagram
  auth_users ||--|| profiles : owns
  profiles ||--o| profile_private : has
  profiles ||--o| business_details : "if business"
  profiles ||--o| worker_settings : "if worker"
  profiles ||--o| worker_locations : "private"
  profiles ||--o{ worker_unavailability : has
  profiles ||--o{ profile_skills : has
  skills ||--o{ profile_skills : ""
  categories ||--o{ skills : groups
  skills ||--o{ skill_aliases : ""
  profiles ||--o{ service_listings : publishes
  service_listings ||--o{ service_listing_skills : ""
  profiles ||--o{ gig_requests : "creates (client)"
  gig_requests ||--o| gig_locations : "private"
  gig_requests ||--o{ gig_request_skills : ""
  gig_requests ||--o{ match_runs : ""
  match_runs ||--o{ match_candidates : snapshot
  gig_requests ||--o{ invitations : ""
  match_runs ||--o{ invitations : "auto only"
  invitations ||--o{ agreement_terms : versions
  invitations ||--o| engagements : "converts to"
  engagements ||--o{ engagement_events : log
  engagements ||--o{ reviews : "max 2"
  invitations ||--o| conversations : ""
  conversations ||--o{ conversation_participants : ""
  conversations ||--o{ messages : ""
  profiles ||--o{ blocks : ""
  profiles ||--o{ reports : files
  reports ||--o{ moderation_actions : ""
  profiles ||--o{ notifications : receives
  auth_users ||--o{ staff_roles : ""
```

---

## 3. Tables

### 3.1 Identity and profiles

**`profiles`**: public identity. One per auth user in the MVP. Created only by `complete_onboarding()` (M3). Privacy inside this table uses **column-level grants**: `anon`/`authenticated` can SELECT only the public columns (not `owner_user_id`, `contact_verified_at`, `timezone`, `created_at`, `updated_at`), and the owner can UPDATE only `display_name`, `bio`, `timezone`, `is_client_enabled`, `is_worker_enabled`. The owner reads their full row through the `get_my_profile()` RPC.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | Kept separate from the auth user id (ADR-6) |
| owner_user_id | uuid unique FK → auth.users on delete restrict | Unique in the MVP. Becomes a membership table in P2 (ID-07) |
| account_type | enum `individual` \| `business` | Immutable after onboarding (OQ-18, approved) |
| display_name | text, 2–80 chars | |
| bio | text ≤ 2 000 | |
| avatar_path | text null | Object path `{profile_id}/{uuid}.webp` in the `avatars` bucket, not a URL. Set only through `set_my_avatar()` (checks the folder and that the file exists) |
| area_label | text null | Public city/area, for example "Bandung – Coblong". Never derived from an exact point at read time |
| timezone | text default 'Asia/Makassar' | IANA name, validated by trigger (`INVALID_TIMEZONE`, 22023). Default WITA, the pilot's zone (OQ-23) |
| status | enum `active` \| `deactivated` \| `suspended` default `active` | Not user-writable. Only moderation sets `suspended`. (No `pending_onboarding`: a profile row exists only after onboarding succeeds.) |
| is_client_enabled | bool default false | Capability (ID-04). Replaces PRD's `profile_capabilities` (ADR-6) |
| is_worker_enabled | bool default false | |
| contact_verified_at | timestamptz null | Set by `complete_onboarding()` and kept in sync by a trigger on `auth.users.email_confirmed_at` (ID-02). Not identity verification. Not publicly readable |
| is_contact_verified | bool, generated (stored) | `contact_verified_at is not null`. The public form of the flag |
| member_since | timestamptz, generated (stored) | Start of the UTC month of `created_at`. The public form of the signup time (`created_at` is not publicly readable) |
| completed_engagements_count | int default 0 | Maintained by the engagement RPC. A trust signal |

**`profile_private`**: owner-only data, kept in a separate table because RLS cannot hide individual columns.

| Column | Type | Notes |
|---|---|---|
| profile_id | uuid PK FK → profiles | |
| age_attested_at | timestamptz not null | 18+ attestation time (PRD §3.3) |
| age_policy_version | text not null | For example `18plus-v1` |
| terms_accepted_version / at | text / timestamptz null | Policy acceptance record. Both null until the policy pages exist (M19); a check keeps them null together |

No phone column yet: PRD-4 approved email-only verification. A `contact_phone` column will be added by the milestone that needs it.

**`business_details`**: 1:1 with business profiles.

| Column | Type | Notes |
|---|---|---|
| profile_id | uuid PK FK → profiles | Only `complete_onboarding()` inserts rows (no direct INSERT grant); a trigger rejects rows for non-business profiles (`NOT_A_BUSINESS_PROFILE`) |
| verification_state | enum `unverified` \| `pending` \| `verified` \| `rejected` default `unverified` | Not user-writable (no UPDATE grant). Staff tools arrive in M18. The badge wording depends on PRD open decision #5 |
| verification_method | text null | What was actually checked (PRD §5.1.7). Not publicly readable |
| verified_at | timestamptz null | A check keeps it set exactly when the state is `verified`. Not publicly readable |

Created by `complete_onboarding()` for business accounts. M3 stores no extra business fields: the business name is `profiles.display_name`. `legal_name` and `verified_by` wait for PRD-5 and M18.

**`staff_roles`**

| Column | Type | Notes |
|---|---|---|
| user_id | uuid FK → auth.users | |
| role | enum `moderator` \| `admin` | |
| granted_by / granted_at | uuid / timestamptz | Granted only through a migration or an admin. Never from JWT `user_metadata`, because users can edit that |
| PK | (user_id, role) | |

### 3.2 Skills and taxonomy

Implemented in M4. A skill is **usable** when the skill and its category are both `is_active` and `policy_status = 'allowed'`. Only usable rows are visible through the API (RLS), searchable or selectable. `policy_status` and `is_active` are not readable through the API.

**`categories`**: `id`, `slug` unique, `name_id`, `name_en`, `sort_order`, `policy_status` enum `allowed` | `restricted` | `prohibited` default **`restricted`** (fail closed; PRD §9.2, PRD-6), `is_active`. Flat (no `parent_id` in the MVP).

**`skills`**: `id`, `category_id`, `slug` unique, `name_id`, `name_en`, `sort_order`, `policy_status` (same enum and default: some rules apply to single skills, for example licensed work inside an allowed group), `is_active`.

**`skill_aliases`**: `id`, `skill_id`, `alias` (lower-case, 2–60 chars), unique `(alias)`. `pg_trgm` GIN indexes on aliases and lower-case skill names. `pg_trgm` is a built-in Postgres extension, not an npm dependency.

**`profile_skills`**: PK `(profile_id, skill_id)`, `created_at`. Written only by `set_my_skills(skill_ids)` (replaces the whole set; own active, worker-enabled profile; at most 20 usable skills). Public only for active, worker-enabled profiles and usable skills. `years_experience` and `keywords` are deferred until a milestone needs them.

**`search_skills(query, limit)`** (SK-02): matches names (Indonesian and English) and synonyms by substring or trigram word similarity (> 0.5), returns usable skills with the matched synonym, at most 20. Invoker rights, so RLS decides usability. Signed-in users only until M7.

The starting taxonomy (4 groups, 26 skills, 87 synonyms) is a data migration (`skills_seed_taxonomy`), so every environment gets it. It is a draft pending legal review (DECISIONS PRD-6).

### 3.3 Worker settings and location

Implemented in M5 with the product owner's location decisions (2026-12-18): workers pick a **neighbourhood** (kelurahan); the stored point is always that neighbourhood's centre; an optional GPS button only finds the nearest neighbourhood (coordinates are never stored or logged); publicly only the **district** (kecamatan) is shown. No API role can read any coordinate column (guard test 13).

**`service_areas`**: `id`, `slug` unique, `city`, `district` (kecamatan), `name` (kelurahan), `centre geography(Point,4326)` (GiST), `sort_order`, `is_active`. Seeded for Balikpapan (6 kecamatan, 34 kelurahan): names from Kemendagri codes, centres from OpenStreetMap village boundaries (ODbL; attribution in the footer). Names are public; `centre` is not granted to any API role.

**`worker_settings`**: 1:1 with worker profiles, written only by `set_my_worker_settings()`.

| Column | Type | Notes |
|---|---|---|
| profile_id | uuid PK FK → profiles (cascade) | |
| is_available | bool default true | "Taking work" toggle (SK-07). Public |
| accepts_physical | bool default false | Requires a `worker_locations` row (`LOCATION_REQUIRED`). Public |
| accepts_remote | bool default true | Public |
| | check | `not is_available or accepts_physical or accepts_remote` (a worker who is not taking work may accept nothing) |

`experience_summary` was dropped: `profiles.bio` covers it.

**`worker_locations`**: **private**. Owner-readable **without** the point; matching (M10) reads it through definer functions. Written only by `set_my_service_area()` / `delete_my_location()`.

| Column | Type | Notes |
|---|---|---|
| profile_id | uuid PK FK → profiles (cascade) | |
| service_area_id | uuid FK → service_areas | The chosen kelurahan |
| service_point | geography(Point,4326) not null | Always the area's centre (copied). GiST index. Never granted to API roles |
| travel_radius_m | int | One of 5 000, 10 000, 25 000, 50 000 (MAT-06, PRD §8) |
| updated_at | timestamptz | |

`set_my_service_area()` also sets `profiles.area_label` to the district. `delete_my_location()` (PRD §8) deletes the row, switches off `accepts_physical`, sets `is_available = false` if no kind of work remains, and clears `area_label`; it works for any own profile, including suspended ones. `find_nearest_service_area(lat, lng)` (active worker profiles only) rounds the position to 2 decimals and returns the nearest active area within 15 km, or nothing. A trigger deletes the location, switches off in-person work and clears `area_label` when a profile turns off `is_worker_enabled`.

**`worker_unavailability`** (as built, M10; replaces the planned `availability_windows`): `id`, `profile_id` → profiles (cascade), `starts_on date`, `ends_on date` (inclusive, check `ends_on >= starts_on`), `created_at`. Dates are in the worker's own `profiles.timezone`; a later timezone change shifts them (accepted, §4.9 of SECURITY_AND_PRIVACY). Owner-readable only; writes via `add_my_unavailability` (past starts trimmed to today; ends at most `unavailability_max_days_ahead` 365 days ahead; at most `unavailability_max_per_worker` 20 current ranges; `unavailability_writes_per_hour` 30) and `remove_my_unavailability`. Deleted when the profile stops offering services. Matching only uses them as a yes/no check: a range covering the gig's whole period excludes the worker. A recurring weekly calendar (SK-08) is P1.

**`search_eligible_workers(p_gig_id)`** (M10): the gig owner's open gig only; returns at most `match_max_candidates` (200) rows of public profile fields, `skills_matched` / `skills_required`, `distance_band`, `availability` (`free` | `unknown`), and the cheapest matching listing (`listing_id`, `listing_title`, `price_type`, `price_idr`). Never metres or coordinates. Rate limited by `match_searches_per_hour` (60). Workers without a `worker_settings` row count as the table defaults (available, remote only).

### 3.4 Service listings

Implemented in M6 with the product owner's decisions (2026-12-18). All writes go through `save_listing`, `set_listing_status` and `duplicate_listing` (ADR-3).

**`service_listings`**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| owner_profile_id | uuid FK → profiles (cascade) | Only worker-enabled profiles create listings; publishing also needs a confirmed email (ID-02) |
| category_id | uuid FK → categories | Must be usable (active + `allowed`) to save or publish (T14) |
| title | text, trimmed, 5–100 | |
| description | text, trimmed, 20–4 000 | Plain text |
| delivery_mode | enum `physical` \| `remote` \| `either` | SK-04. `physical`/`either` can be active only with a service area and `accepts_physical` |
| price_type | enum `fixed` \| `starting` \| `hourly` \| `quote` | SK-05 |
| price_idr | bigint null | Whole rupiah. Null iff `quote`; otherwise between `listing_price_min_idr` and `listing_price_max_idr` (app_config: Rp1.000–Rp100.000.000) |
| currency | text `'IDR'` | |
| lead_time_text | text null, ≤ 100 | MVP free text |
| status | enum `draft` \| `active` \| `paused` \| `archived` | SK-03. Transitions: draft/paused → active (publish checks), active → paused, any non-archived → archived (final) |
| pause_reason | text null | `physical_unavailable` when the system paused it; cleared on manual changes |
| is_hidden | bool default false | Moderation (MOD-04); no write path until M18 |
| published_at / archived_at | timestamptz null | `archived_at` set iff archived |

At most `listing_max_per_worker` (20) non-archived listings per worker, and `listing_writes_per_hour` (60) writes per worker. Missing settings make writes fail (`CONFIG_MISSING`), never unlimited. Titles and lead times reject control, zero-width and text-direction characters (descriptions may contain line breaks). `pause_reason`, `is_hidden` and `archived_at` are readable by signed-in users only (owner and moderator views). Hidden listings cannot be duplicated (`LISTING_HIDDEN`). Editing an active listing re-checks the service-area rule only when the delivery mode changes. Triggers pause active **physical-only** listings when the worker's location is deleted or `accepts_physical` is turned off (`either` listings stay active). Indexes: `(owner_profile_id)`, `(status, category_id)`. Physical discovery (M7/M10) uses the owner's `worker_locations`; listings have no point of their own.

**`service_listing_skills`**: PK `(listing_id, skill_id)`. 1–5 usable skills, all from the listing's category (independent of the profile's skills).

**`listing_media`** (P1, SK-06): `id`, `listing_id`, `storage_path`, `mime`, `bytes`, `sort`.

### 3.5 Gig requests

**`gig_requests`**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| client_profile_id | uuid FK → profiles | Must be client-enabled |
| title / description / deliverables | text | |
| category_id | uuid FK | |
| delivery_mode | enum `physical` \| `remote` | |
| budget_type | enum `fixed` \| `range` \| `negotiable` | |
| budget_min_idr / budget_max_idr | bigint null | Check: fixed → min = max not null; range → min ≤ max; negotiable → both null |
| budget_is_strict | bool default false | OQ-16 (approved): excludes workers priced above max |
| currency | 'IDR' | |
| schedule_type | enum `at` \| `window` \| `deadline` \| `flexible` | `flexible` = no date; expires 30 days after publishing (OQ-12) |
| starts_at / ends_at / deadline_at | timestamptz null | Check per schedule_type; publishing needs the date in the future |
| matching_mode | enum `manual` \| `auto` | |
| status | enum `draft` \| `open` \| `filled` \| `cancelled` \| `expired` | ARCHITECTURE §8.1. RPC-only transitions |
| is_hidden | bool | Moderation |
| area_label | text null | Public approximate area for physical gigs |
| cancel_reason | enum + text null | ENG-08-style structured reason |
| published_at / closed_at | timestamptz | |

Indexes: `(client_profile_id, status)`, `(status, category_id) where not is_hidden`.

**As built (M9):** `deliverables` text null (≤ 2 000); `matching_mode` checked to `manual` until M16; `cancel_reason` one of `no_longer_needed` / `found_someone` / `changed_plans` / `other`; `area_label` = the kecamatan of an in-person gig's area. Rows are readable by their client and moderators only (M9); writes only via `save_gig`, `set_gig_status` (draft → open, open → cancelled) and `delete_gig_draft`. `get_my_gigs(p_gig_id)` returns the caller's gigs with `effective_status`: `private.gig_is_expired()` applies lazy expiry until the M16 job. `private.gig_has_active_invitations()` (stub returning false) is where M11 enforces OQ-17. `app_config`: `gig_max_open_per_client` 10, `gig_max_drafts_per_client` 20, `gig_writes_per_hour` 60, `gig_budget_min_idr` 1 000, `gig_budget_max_idr` 100 000 000, `gig_max_schedule_days` 365 (dates further ahead cannot be published, so lazy expiry stays meaningful). An open gig being edited only has to be not over yet (a started window can still be edited until it ends).

**`gig_locations`**: **private**. 1:1, only for physical gigs.

| Column | Type | Notes |
|---|---|---|
| gig_id | uuid PK FK | |
| service_area_id | uuid FK → service_areas | The chosen kelurahan (M9: no geocoding provider) |
| task_point | geography(Point,4326) not null | GiST. Always the kelurahan's centre (copied); not readable by any API role |
| search_radius_m | int not null | 5 000 / 10 000 / 25 000 / 50 000, or custom (MAT-04) |
| address_text | text null | Exact address. Readable by the owner, and by the counterparty only after the release point (OQ-2) |

Constraint (deferred trigger): `gig_requests.delivery_mode = 'physical'` ⇔ the `gig_locations` row exists when publishing.

**`gig_request_skills`**: PK `(gig_id, skill_id)`, `is_required bool default true`.

### 3.6 Matching

**`app_config`**: `key text PK` (snake_case check), `value jsonb`, `description text`, `created_at`, `updated_at` (shared `private.set_updated_at()` trigger). Signed-in users can read it; nobody can write through the API (M2). Keys and approved defaults: `invitation_expiry_minutes` = 120, `auto_match_max_attempts` = 5, `manual_max_active_invitations` = 3, `terms_confirmation_timeout_hours` = 24, `undated_gig_expiry_days` = 30, `review_reveal_days` = 14, `scoring_version` = `v1`. Only admins can change them, and each change is audited in `moderation_actions` (M18). There is deliberately no `updated_by` column: the table is readable by every signed-in user and must not reveal staff ids.

**`match_runs`** (as built, M16: `status` running | awaiting_terms | paused | succeeded | exhausted | stopped | cancelled; `invitation_expiry_minutes`, `max_attempts` snapshotted; one active run per gig. `match_candidates`: `rank`, `score` (basis points), `components` jsonb, `outcome` incl. `skipped_ineligible`; `auto_match_max_candidates` 50. Planned shape below.)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| gig_id | uuid FK | Partial unique index on `(gig_id) where status in ('running','awaiting_terms','paused')` |
| status | enum `running` \| `awaiting_terms` \| `paused` \| `succeeded` \| `exhausted` \| `stopped` \| `cancelled` | |
| scoring_version | text not null | PRD §12.1 |
| invitation_expiry_minutes / max_attempts | int not null | Snapshotted from app_config |
| attempts | int default 0 | Check ≤ max_attempts |
| started_by | uuid FK profiles | |
| started_at / ended_at | timestamptz | |

**`match_candidates`**

| Column | Type | Notes |
|---|---|---|
| run_id | uuid FK | PK `(run_id, rank)`, unique `(run_id, worker_profile_id)` |
| worker_profile_id | uuid | |
| rank | int | |
| score_total | int | Basis points (0–10 000), an integer to keep it deterministic |
| score_components | jsonb | `{skill, availability, distance, budget, reliability}` in basis points |
| reason_codes | jsonb | Structured, translated in the UI |
| distance_band | text null | `"<5km"`, `"5–10km"` … (never metres) |
| outcome | enum `not_invited` \| `invited` \| `skipped_ineligible` \| `declined` \| `expired` \| `accepted` | |

Readable by the gig owner (components and reasons only) and by staff. Workers cannot read candidate rows.

### 3.7 Invitations, terms, engagements

**`invitations`** (as built, M11: `note` ≤ 500, `proposed_price_idr` within the gig budget bounds, `currency` 'IDR', `closed_reason` `gig_closed` | `blocked`, `decline_reason` enum `too_far` | `not_available` | `price_too_low` | `not_my_skill` | `other`, `updated_at`; no `match_run_id` until M16. No direct API access (security review): parties read through `get_gig_invitations`, `get_my_invitations` and `get_invitation`; written only by the RPCs (`create_invitation`, which returns null for an ineligible worker, `withdraw_invitation`, `release_invitation` accepted → `abandoned`, `respond_invitation`) and the closing triggers. Re-invite cooldown `invitation_cooldown_hours` 24; ineligible attempts `invitation_ineligible_per_hour` 10. `invitation_events` (`from_status`, `to_status`, `actor_profile_id`, `created_at`) is written by a trigger on every status change and has no API access. Manual expiry `manual_invitation_expiry_hours` 24; limits `invitation_writes_per_hour` 20, `invitation_responses_per_hour` 60. Lazy expiry: `private.invitation_effective_status()`; stale rows are rewritten to `expired` when the gig is next used. Planned shape below.)


| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| gig_id | uuid FK | |
| client_profile_id | uuid | Denormalised from the gig for RLS. Checked by the RPC |
| worker_profile_id | uuid | Check ≠ client_profile_id |
| listing_id | uuid null FK | When the invite came from a listing (PRD §5.7) |
| match_run_id | uuid null FK | Set for automatic invites |
| status | enum `pending` \| `accepted` \| `declined` \| `expired` \| `withdrawn` \| `closed` \| `converted` \| `abandoned` | ARCHITECTURE §8.2 |
| message | text ≤ 1 000 | Client's note |
| proposed_price_idr | bigint null | Initial proposed terms |
| expires_at | timestamptz not null | |
| responded_at | timestamptz null | |
| decline_reason | enum null | |

Indexes and constraints:
- `unique (gig_id, worker_profile_id) where status in ('pending','accepted')` → GIG-08.
- `unique (match_run_id) where status = 'pending'` → one pending invite at a time per auto run (PRD §7.4).
- `(worker_profile_id, status)` for the inbox. `(status, expires_at) where status = 'pending'` for the job.

**`agreement_terms`**: versioned negotiation (ADR-7). **As built (M13):** `id` PK plus `unique (invitation_id, version)`; `scope` 20–4 000; `deliverables` ≤ 2 000; `price_type` `fixed` | `hourly` (`agreement_price_type`); `price_idr` (total, or rate per hour) and `estimated_hours` (hourly only, ≤ `terms_max_estimated_hours` 1 000; estimated total within the budget bounds); `due_at` required and in the future; `delivery_mode` copied from the gig; `payment_arrangement` ≤ 500 (a note, never processed). The proposer's own confirmation is set on insert. No API access (RPCs `propose_terms`, `confirm_terms`, `get_agreement`; `terms_writes_per_hour` 30). **`engagements`** as built: the frozen terms as columns (no jsonb snapshot), `status` `engagement_status`, `confirmed_at`, `cancelled_at`, `cancel_reason` (`blocked` so far); lifecycle columns `started_at`, `completion_submitted_at`, `completed_at`, `cancelled_by_profile_id`, `cancel_note` added in M14 (`cancel_reason` one of `schedule_conflict`, `price_disagreement`, `no_show`, `other_party_request`, `safety`, `other`, `blocked`; `engagement_writes_per_hour` 60); payment self-reports are P1. **`engagement_events`**: trigger-written, no API access.

| Column | Type | Notes |
|---|---|---|
| invitation_id | uuid FK | PK `(invitation_id, version)` |
| version | int | |
| proposed_by_profile_id | uuid | |
| scope / deliverables | text | |
| price_type | enum `fixed` \| `hourly` | **OQ-19:** which price types an agreement allows |
| price_idr | bigint not null, > 0 | |
| currency | 'IDR' | |
| due_at | timestamptz | |
| delivery_mode | enum `physical` \| `remote` | |
| payment_arrangement | text ≤ 500 | Free text such as "Cash on completion". It is not processed (PRD §10) |
| client_confirmed_at / worker_confirmed_at | timestamptz null | Only valid on the latest version |

**`engagements`**

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| invitation_id | uuid unique FK | |
| gig_id | uuid FK | Partial unique `(gig_id) where status <> 'cancelled'` → one live engagement per gig |
| client_profile_id / worker_profile_id | uuid | |
| terms_version | int | Points to `agreement_terms` |
| terms_snapshot | jsonb not null | Frozen copy (ENG-02) |
| agreed_price_idr | bigint, currency 'IDR' | Also kept in columns for querying |
| due_at | timestamptz | |
| status | enum `confirmed` \| `in_progress` \| `completion_submitted` \| `completed` \| `cancelled` \| `under_review` | ENG-03 |
| status_before_review | enum null | Used to restore after under_review |
| confirmed_at / started_at / completion_submitted_at / completed_at / cancelled_at | timestamptz | |
| cancelled_by / cancel_reason_code / cancel_reason_text | | ENG-08 |
| client_payment_report | enum `not_recorded` \| `reports_paid` \| `disagreement` default `not_recorded` | P1 ENG-04 (OQ PRD-9) |
| worker_payment_report | enum `not_recorded` \| `confirms_received` \| `disagreement` | P1 |

**`engagement_events`**: append-only. `id`, `engagement_id`, `from_status`, `to_status`, `actor_profile_id` (null = system), `actor_kind` enum `client` | `worker` | `moderator` | `system`, `reason`, `created_at`. There is no UPDATE or DELETE grant for anyone, including the service role in app code. **Invitation history** uses the same pattern (`invitation_events`).

### 3.8 Messaging and notifications

**`conversations`** (as built, M12): `id`, `invitation_id unique FK`, `client_profile_id`, `worker_profile_id` (the two participants, copied from the invitation; replaces the planned `conversation_participants` table), `client_last_read_at`, `worker_last_read_at`, `last_message_at`, `created_at`. Created by a trigger with each invitation (MSG-01). No `locked_at`: whether sending is allowed is derived (`private.conversation_is_open`: invitation pending and not expired, accepted or converted; gig not hidden; both profiles active; no block). `engagement_id` arrives with M13 if needed (the invitation already links them).

**`conversation_participants`**: not built (M12): always exactly two participants, stored on `conversations`.

**`messages`** (as built, M12: `body` 1–2 000 characters, plain text, no control/zero-width/direction characters; `created_at` defaults to `clock_timestamp()`; in the `supabase_realtime` publication; `messages_per_10_minutes` 60): `id`, `conversation_id`, `sender_profile_id`, `body text`, `created_at`, `is_hidden` (moderation), `attachment_path null` (P1, MSG-03, not built). Index `(conversation_id, created_at)`. Insert happens only through the `send_message` RPC (checks participation, block, lock and rate limit). Messages are immutable once sent.

**`notifications`** (as built, M15): `id`, `recipient_profile_id`, `type` (`notification_type`: invitation_received, invitation_accepted, invitation_declined, invitation_withdrawn, invitation_closed, terms_proposed, engagement_confirmed, engagement_started, completion_submitted, changes_requested, engagement_completed, engagement_cancelled), `invitation_id`, `engagement_id`, `read_at`, `created_at`. No payload or free text: what a notification shows (gig title, other person) is joined at read time. Indexes `(recipient_profile_id, created_at desc)` and unread. In the `supabase_realtime` publication; the recipient reads own rows under RLS.

### 3.9 Reviews, safety, moderation

**`reviews`** (as built, M17: `reviewee_role` worker | client, `rating` 1–5, `body` ≤ 1 000, `is_hidden`, `revealed_at`, `unique (engagement_id, reviewer_profile_id)`; no API access; `review_window_days` 14, `review_min_count` 3, `review_writes_per_hour` 30). Planned shape: `id`, `engagement_id`, `reviewer_profile_id`, `reviewee_profile_id`, `rating smallint check (1..5)` (scale per OQ-10), `body text ≤ 2 000`, `is_hidden`, `published_at null` (supports simultaneous reveal if OQ-10 chooses it), `created_at`. **`unique (engagement_id, reviewer_profile_id)`** (ENG-06). RPC guard: engagement `completed`, reviewer is a participant, reviewee is the other participant.

**`blocks`** (M8): PK `(blocker_profile_id, blocked_profile_id)`, check `blocker ≠ blocked`, `created_at`, index on `blocked_profile_id`. Readable only by the blocker (and moderators); writes only via `block_profile` / `unblock_profile` (idempotent; `app_config` `block_max_per_profile` 500, `block_writes_per_hour` 30). `get_my_blocks()` returns the blocked profiles' name and avatar (they are hidden from the blocker under RLS). **Hiding:** the `profiles` SELECT policy for `authenticated` excludes `private.block_peer_ids()` (both directions, evaluated once per statement); every table that checks `profiles` under RLS (business details, worker settings, profile skills, listings, listing skills, `public_profiles`) follows, and `search_public_listings` applies the same filter. `anon` keeps the plain policy. Side effects added later (inside the RPC): close pending or accepted invitations between the pair and lock their conversations (M11/M12, MOD-02).

**`reports`** (M18): `id`, `reporter_profile_id`, `target_type` enum `profile` | `listing` | `gig` | `message` | `engagement` | `review`, `target_id uuid`, `target_profile_id` (the owner, resolved at filing), `category` enum (safety, fraud, prohibited_service, harassment, payment_dispute, other), `description ≤ 2 000` (optional), `snapshot jsonb` (what the content looked like when reported; staff only), `status` enum `open` | `in_review` | `actioned` | `dismissed`, `created_at`, `updated_at`, `resolved_at`. At most one open report per reporter and target. No API grants: `create_report` / `get_my_reports` only. A safety or payment-dispute report on a confirmed, in-progress or completion-submitted engagement moves it to `under_review` and stores the previous state in `engagements.status_before_review` (OQ-8).

**`moderation_notes`**: `id`, `report_id`, `author_user_id`, `body`, `created_at`. Staff only (MOD-03).

**`moderation_actions`** (M18): **append-only audit log** (MOD-05). `id`, `actor_user_id`, `action` enum (`note`, `report_status`, `hide`, `unhide`, `suspend`, `reinstate`, `engagement_resolve`, `conversation_read`), `report_id null`, `target_type null`, `target_id null`, `target_profile_id null`, `reason text not null` (1–2 000), `detail jsonb` (category, from/to, outcome; no secrets), `created_at`. A reversal is a new row (`unhide`, `reinstate`), never an edit (PRD §9.4). A trigger refuses UPDATE, DELETE and TRUNCATE. Business verification and config changes will add action types when those tools are built.

**`moderation_notices`** (M18): what users are told about moderation. `id`, `recipient_profile_id`, `type` enum (`report_reviewed`, `content_hidden`, `content_restored`, `account_suspended`, `account_reinstated`), `target_type null`, `category null` (policy category), `read_at`, `created_at`. Never names the reporter or the moderator. `reports.assigned_to` records who took a report.

### 3.10 Infrastructure

**`rate_limits`** (`private` schema): PK `(bucket, subject, window_start)`, `count int` (> 0). Subject = profile id or hashed IP. `private.check_rate_limit(bucket, subject, limit, window, now)` counts an attempt atomically and raises `QJ429 RATE_LIMITED` above the limit; the raise rolls back the increment, so blocked callers stay blocked for the window. No client access. The job prunes old windows (M16).

---

## 4. Public read models (never expose private tables)

| Object | Exposes | Excludes |
|---|---|---|
| `public_profiles` view (`security_invoker = true`, explicit column list, active profiles only; implemented M3) | id, account_type, display_name, bio, avatar_path, area_label, is_client_enabled, is_worker_enabled, is_contact_verified (boolean), business_verification_state, completed_engagements_count, member_since (month only); rating summary added in M17 | owner_user_id, exact timestamps, status, any private table. Because it runs as the caller, it relies on the column grants and RLS of `profiles` and `business_details` |
| `public_listings` view | Listing public fields + owner public fields | Hidden, draft and archived listings; locations |
| `search_public_listings()` RPC (M7; SECURITY DEFINER, callable by anyone) | Active public listings + owner name/photo/district/availability + `distance_band` (`lte5`, `5_10`, `10_25`, `25_50`) relative to the **searcher's chosen kelurahan**; filters: category, skill, work mode, price type, area + max distance (5/10/25/50 km); sorts: newest, price, nearest; keyset cursor, ≤ 20 per page. In-person listings only within both the searcher's distance and the worker's travel radius (OQ-1); remote always; "either" without a worker area counts as remote | Exact distance, metres, coordinates, the worker's kelurahan |
| `search_eligible_workers()` RPC | Public profile fields + `distance_band` + reason codes | Coordinates, metres, `worker_locations` |

Distance bands are proposed as `< 2 km`, `2–5 km`, `5–10 km`, `10–25 km`, `25–50 km`, `> 50 km`. Bands are coarse and the search point is the client's own, which limits trilateration attacks. Rate limits further reduce the risk (SECURITY_AND_PRIVACY §6).

---

## 5. Key integrity rules (summary)

| Rule | Mechanism |
|---|---|
| No duplicate active invitation per worker per gig (GIG-08) | Partial unique index |
| One pending invitation per auto run | Partial unique index |
| One active match run per gig | Partial unique index |
| One live engagement per gig | Partial unique index |
| An engagement exists only after both confirm terms | Engagement insert only inside `confirm_terms`; no INSERT grant |
| One review per reviewer per engagement (ENG-06) | Unique constraint + RPC guard |
| Valid state edges | Transition RPCs + `before update` trigger that rejects any status change not made through a transition RPC (checked through a transaction-local setting) |
| Money is integer IDR | `bigint` + currency check + Zod int schemas |
| Physical gig has a location; remote gig has none | Deferred constraint trigger |
| Self-invite impossible | Check `worker_profile_id <> client_profile_id` |
| Scoring is auditable | `match_runs.scoring_version` + `match_candidates.score_components` |

---

## 6. Deletion and retention

| Data | On account deactivation | On deletion request | Retention (proposed, OQ-12) |
|---|---|---|---|
| profiles | status `deactivated`, hidden from search, pending invitations closed | display name → "Deleted user", bio/avatar removed, `profile_private` and locations deleted | Shell row kept while references exist |
| worker/gig locations | Kept until deletion | Deleted immediately | — |
| listings / gigs | Paused / cancelled | Content wiped, rows archived | — |
| messages | Kept for the counterparty | Body kept for safety/moderation for N days, then deleted (OQ-12) | Needs legal review (PRD §14 Privacy) |
| engagements, reviews | Kept | Author anonymised | Counterparty history needs it |
| reports, moderation_actions | Kept | Reporter anonymised. Audit kept | Legal review |
| auth.users | Banned | Deleted through the admin API once anonymisation is done | — |

Storage objects (avatars, portfolio) are deleted with the content. These workflows are built in M20, and the policy itself needs Indonesian legal review (UU 27/2022).
