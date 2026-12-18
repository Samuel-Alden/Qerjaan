# Project instructions

## Product source of truth

- `PRD.md` defines the agreed MVP requirements.
- `docs/ARCHITECTURE.md` defines the approved technical architecture once created.
- `docs/DECISIONS.md` records approved decisions and unresolved questions.
- Do not silently change product policy. Flag contradictions and ask before changing age rules, matching behavior, location privacy, payment wording, or prohibited-service rules.

## Core product constraints

- One profile can act as both client and worker.
- Both individuals and businesses are supported.
- Workers can list skills and publish multiple service listings.
- Gigs may be physical or remote; remote gigs are not distance-filtered by default.
- Physical gigs use radius-based matching.
- Automatic matching sends invitations; it never forces an assignment. Worker acceptance and bilateral agreement confirmation are required.
- Payments are arranged externally. The app does not collect, hold, escrow, or transfer money.
- MVP age policy is 18+ unless a reviewed product/legal decision changes it.
- Never expose private exact home coordinates in public search or profile responses.

## Engineering rules

- Use TypeScript and the approved stack in `docs/ARCHITECTURE.md`.
- Keep the app as a modular monolith unless an approved architecture decision says otherwise.
- Validate untrusted input on the server.
- Enforce authorization server-side and with database RLS where applicable.
- Never expose service-role keys or secrets to browser code.
- Put all database changes in version-controlled migrations.
- Add tests for permissions, state transitions, matching logic, and geospatial behavior.
- Do not use floating-point arithmetic for currency.
- Store timestamps in UTC and render them for the user's timezone.
- Do not introduce a dependency without explaining why it is required.
- Keep changes focused on the current issue; do not perform unrelated refactors.

## Workflow

1. Read the relevant PRD and architecture sections before editing.
2. Propose a short implementation plan before substantial changes.
3. Identify migrations, RLS impact, privacy implications, and tests before coding.
4. Implement one vertical slice at a time.
5. Run focused tests, lint, and typecheck; report exact commands and results.
6. Review `git diff` and do not claim checks passed unless they were actually run.
7. Update documentation when approved architecture or data behavior changes.
8. Never deploy, run destructive production operations, or modify production data without explicit human approval.

## Commands

Requires Node.js ≥ 24.15 and pnpm (version pinned in `package.json` `packageManager`).

- Install: `pnpm install`
- Development server: `pnpm dev`
- Lint: `pnpm lint`
- Typecheck: `pnpm typecheck` (runs `next typegen` first)
- Format: `pnpm format` / check only: `pnpm format:check` (Markdown is excluded)
- Unit tests (Vitest, `src/**/*.test.ts(x)`): `pnpm test` / watch: `pnpm test:watch`
- End-to-end tests (Playwright, `tests/e2e`): needs the local stack running and `.env.local`; `pnpm build` then `pnpm test:e2e` (first time: `pnpm exec playwright install chromium`). Runs on port 3000 because auth email links use `auth.site_url`. Emails are read from Mailpit (http://127.0.0.1:54324).
- Local env: create `.env.local` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `pnpm exec supabase status -o env` (`API_URL`, `PUBLISHABLE_KEY`, `SECRET_KEY`). The secret key is server-only and may be imported only via `src/lib/supabase/admin.ts` from the modules ESLint allows.
- Production build: `pnpm build`
- Local database (Docker must be running): `pnpm db:start` / `pnpm db:status` / `pnpm db:stop`
- Database tests (pgTAP, `supabase/tests`): `pnpm test:db` (needs a running stack; does not apply migrations: run `pnpm exec supabase migration up` first if any are pending)
- Security advisors: `pnpm db:advisors`
- Reset local database from migrations: `pnpm db:reset` (deletes all local data; ask the user first)
- New migration: `pnpm exec supabase migration new <name>` (never create or rename migration files by hand)
- Supabase CLI agent guidance: `pnpm exec supabase skill display [topic]`
- Staging (Vercel + Supabase `qerjaan-staging`): see `docs/DEPLOYMENT.md`. Every hosted change (`db push`, `config push`) needs the product owner's approval first; always run `db push --dry-run` / `config diff` and show the result.

CI (`.github/workflows/ci.yml`) runs format check, lint, typecheck, unit tests, build, database tests with security advisors, and e2e on every PR.

Database rules (enforced by `supabase/tests/002_security_guards.test.sql`): every table in `public`/`private` has RLS; new tables and functions grant nothing by default; every function must `revoke ... from public, anon, authenticated` and grant explicitly; functions executable by `authenticated` are allowlisted in that test; SECURITY DEFINER functions set `search_path = ''`. Custom SQLSTATEs use the `QJ` class (e.g. `QJ429` = RATE_LIMITED).

Not yet available: integration tests (from M3). Do not assume a command exists until it is added to `package.json`.

Next.js 16 note: read the bundled docs in `node_modules/next/dist/docs/` before using Next.js APIs (see `AGENTS.md`). Cache Components and partial prefetching are enabled: anything that reads cookies, `searchParams` or the session must render inside `<Suspense>` (its fallback must not be a working form), and code that reads the clock after request data needs `await connection()` first. Auth: verify the user with `getCurrentUser()`/`requireUser()` (`getClaims()`), never `getSession()`, and re-check inside every Server Action.
