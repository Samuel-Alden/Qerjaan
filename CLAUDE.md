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

Update this section after the scaffold is created. Expected scripts will likely include:

- Install: `pnpm install`
- Development: `pnpm dev`
- Lint: `pnpm lint`
- Typecheck: `pnpm typecheck`
- Unit/integration tests: `pnpm test`
- End-to-end tests: `pnpm test:e2e`
- Production build: `pnpm build`

Do not assume a command exists until it is added to `package.json`.
