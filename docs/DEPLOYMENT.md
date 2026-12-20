# Deployment

Status: **staging only** (set up 2026-12-19). Production hosting is still open (DECISIONS OQ-14).

## Staging

| Part | Where | Notes |
|---|---|---|
| App | Vercel, project `qerjaan`, <https://qerjaan.vercel.app> | Deploys `main` automatically; every PR gets a preview URL (Vercel login required). Function region Singapore (`sin1`), Node.js 24.x |
| Database, Auth, Storage | Supabase Cloud, project `qerjaan-staging` (`ztiyosvlqhvvglpbpsqe`), Southeast Asia (Singapore) | Free plan: pauses after about a week without activity (resume in the dashboard) |
| Email | Custom SMTP (Brevo, `smtp-relay.brevo.com` port **2525**), configured in the Supabase dashboard only | Sender is a verified address without a domain of our own, so emails may land in spam. Brevo's **Authorized IPs** blocking is **off**: Supabase sends from changing addresses (see troubleshooting below) |

**Test data only.** No real users or personal data until the legal and privacy items are done (PRD §19, DECISIONS B.2). Anyone with the URL can sign up.

### Vercel environment variables (Production and Preview)

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ztiyosvlqhvvglpbpsqe.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys (publishable) |
| `SUPABASE_SECRET_KEY` | Same page, secret key. Marked **Sensitive** in Vercel. Never in the repo or chat |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` (Vercel uses the pnpm version pinned in `package.json`) |

Preview deployments share the staging database.

### Applying database changes

Migrations are **not** applied automatically. After a PR with migrations is merged, and only with the product owner's approval:

```bash
pnpm exec supabase db push --dry-run --remote=ztiyosvlqhvvglpbpsqe   # list what would change
pnpm exec supabase db push --remote=ztiyosvlqhvvglpbpsqe --yes       # after approval
pnpm exec supabase issues --remote=ztiyosvlqhvvglpbpsqe --type security
```

Requires `pnpm exec supabase login` once per machine (run it in your own terminal; it needs a browser). Never `db reset --remote`.

Order matters: apply migrations **before** the app code that needs them reaches `main`, or right after merging (Vercel deploys `main` within minutes, so a page may fail briefly until the migration runs).

### Auth settings

Kept in `supabase/config.jsonc` under `remotes.staging`, which overrides the local settings for this project only (site URL, redirect URL, hosted rate limits, 60 s email cooldown, MFA on). Review, then push with approval:

```bash
pnpm exec supabase config diff --remote=ztiyosvlqhvvglpbpsqe          # read-only
pnpm exec supabase config push --remote=ztiyosvlqhvvglpbpsqe --yes    # after approval
```

SMTP credentials are not in the config file; `config push` leaves them unchanged.

Checklist (SECURITY_AND_PRIVACY §8.1), staging status:

- [x] Site URL and redirect URL: `https://qerjaan.vercel.app` only
- [x] Confirm email on; secure email change on; password ≥ 8 with letters + digits
- [x] Indonesian email templates (links go to `/auth/confirm?token_hash=…`)
- [x] Custom SMTP
- [x] Email cooldown 60 s; hosted auth rate limits (not the local test values)
- [ ] JWT signing keys: confirm asymmetric keys in the dashboard
- [x] CAPTCHA (Cloudflare Turnstile) and app-level auth rate limits (M20); hosted setup below
- [ ] Leaked-password protection (Supabase Pro; upgrade before public launch)
- [ ] Log settings must not record request bodies or statement parameters (§4.4)

### Known differences from local

- Supabase's hosted security advisor flags our user-callable `SECURITY DEFINER` RPCs as warnings (11 after M6: `complete_onboarding`, `get_my_profile`, `set_my_avatar`, `set_my_skills`, `set_my_worker_settings`, `set_my_service_area`, `delete_my_location`, `find_nearest_service_area`, `save_listing`, `set_listing_status`, `duplicate_listing`; M7 adds `search_public_listings`, also callable by anon, and makes `find_nearest_service_area` anon-callable; M8 adds `block_profile`, `unblock_profile` and `get_my_blocks`; M9 adds `save_gig`, `set_gig_status`, `delete_gig_draft` and `get_my_gigs`; M10 adds `search_eligible_workers`, `add_my_unavailability` and `remove_my_unavailability`; M18A adds `am_i_staff`, `create_report` and `get_my_reports`; M19 adds `get_my_legal_status`, `accept_legal_terms`, and `get_policy_categories` (also callable by anon: public policy page); M18B adds `mod_list_reports`, `mod_get_report`, `mod_update_report`, `mod_add_note`, `mod_set_hidden`, `mod_set_suspended`, `mod_resolve_engagement`, `mod_read_conversation` (each refuses anyone but two-factor staff), `get_my_moderation_notices` and `mark_my_moderation_notices_read`; M17 adds `submit_review`, `get_engagement_reviews`, and `get_profile_reviews` and `get_rating_summaries` (also callable by anon: public reputation); M16 adds `start_match_run`, `stop_match_run`, `resume_match_run` and `get_match_run`, and schedules `pg_cron` job `qerjaan-process-due-work` (every minute; check it exists after `db push`); M15 adds `get_my_notifications`, `count_my_unread_notifications` and `mark_notifications_read`; M14 adds `transition_engagement`, `resolve_cancelled_gig` and `get_engagement_timeline`; M13 adds `propose_terms`, `confirm_terms`, `get_agreement` and `get_my_engagements`; M12 adds `send_message`, `mark_conversation_read` and `get_my_conversations`; M11 adds `create_invitation`, `withdraw_invitation`, `release_invitation`, `respond_invitation`, `get_gig_invitations`, `get_my_invitations` and `get_invitation`). They are intentional (ADR-3): each checks the caller or returns only public data, and they are allowlisted and tested in `002_security_guards` (guards 3 and 4). The local CLI does not have this rule yet; if it gains it, CI (`--fail-on warning`) will need an exception for exactly these functions.
- The hosted advisor also reports **leaked-password protection disabled** (already on the before-beta checklist; may require a paid plan).

### Troubleshooting

- **Sign-up fails or times out ("Terjadi kesalahan…") while sign-in works:** the confirmation email could not be sent, and Supabase undoes the sign-up. Read the auth logs: `pnpm exec supabase logs --remote=ztiyosvlqhvvglpbpsqe --service auth --since 1h`. `context deadline exceeded` on `/signup` means the SMTP connection hangs (try port 2525); `525 5.7.1 Unauthorized IP address` means Brevo's Authorized IPs blocking is on (turn it off in Brevo → Security → Authorized IPs). Each failed attempt still counts toward Supabase's sign-up limits. Seen and fixed on 2026-12-19.

### First setup (for reference)

1. Supabase project created in Singapore; `supabase link ztiyosvlqhvvglpbpsqe`; 19 migrations pushed (M2–M5) after approval.
2. Vercel project imported from GitHub with the variables above; region and Node version set; redeployed.
3. Brevo SMTP entered in the Supabase dashboard; auth settings pushed from `remotes.staging` after approval.

## Granting a staff role (M18, OQ-22)

Staff roles are granted by SQL only, with the product owner's approval each time. There is no UI and no self-service path.

1. The person signs up and confirms their email as a normal user.
2. Find their user id. In the Supabase dashboard of the target project go to Authentication → Users, or query `select id from auth.users where email = '<email>';`.
3. Grant the role (`moderator` or `admin`):
   ```sql
   insert into public.staff_roles (user_id, role) values ('<user id>', 'moderator');
   ```
4. They sign in and open `/dashboard/security` to enrol an authenticator app. Until they verify a code in a session, they have **no** staff rights (`private.is_moderator()` requires `aal2`).
5. To revoke: `delete from public.staff_roles where user_id = '<user id>';` (their next request loses the rights).

Authenticator apps (TOTP) must be enabled on the project. This is already true on staging (`supabase/config.jsonc`, `remotes.staging`).

## Cloudflare Turnstile (M20)

Bot protection on sign-up, sign-in, password reset and resend. Supabase Auth verifies each token.

1. In Cloudflare (free account): Turnstile → Add widget → domain `qerjaan.vercel.app`, mode **Managed**. Copy the **site key** and the **secret key**.
2. Vercel → project → Settings → Environment Variables: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = the site key (Production and Preview). Production builds fail without it, on purpose: the fallback is Cloudflare's always-pass test key.
3. Supabase: the staging override in `supabase/config.jsonc` reads the secret from `SUPABASE_AUTH_CAPTCHA_SECRET`. Whoever runs `config push` for staging sets it in their own shell first, for that command only. It is never committed, pasted into chat, or stored in the repo. A unit test fails if the always-pass test secret ever appears in the hosted overrides. Pushing without the variable set leaves CAPTCHA on with an empty secret, so every sign-in fails (fail closed); set it and push again.
4. Locally and in CI, Cloudflare's public test keys are used (always pass).

App-level limits (in `app_config`, changeable without a deploy): failed sign-ins 10 per email and 50 per IP per 15 minutes; sign-ups 20 per IP per hour; reset/resend 5 per email and 20 per IP per hour. Only attempts that got past the CAPTCHA count.
