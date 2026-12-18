# Qerjaan

Local-first, on-demand gig marketplace for Indonesia (pilot: Balikpapan). "Qerjaan" is the working name.

- Product requirements: [`PRD.md`](PRD.md)
- Architecture and decisions: [`docs/`](docs/) (start with [`docs/DECISIONS.md`](docs/DECISIONS.md))
- Milestones: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Development workflow with Claude Code: [`AGENTIC_WORKFLOW.md`](AGENTIC_WORKFLOW.md), [`CLAUDE.md`](CLAUDE.md)

## Getting started

Requirements: Node.js 24.15+, pnpm, and Docker Desktop (for the local Supabase database, from M2).

```bash
pnpm install
pnpm db:start                # local Supabase (Docker); prints API_URL, PUBLISHABLE_KEY, SECRET_KEY
cp .env.example .env.local   # then paste API_URL, PUBLISHABLE_KEY and SECRET_KEY into it
pnpm dev                     # http://localhost:3000
```

Confirmation and password-reset emails are captured locally by Mailpit: http://127.0.0.1:54324

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:db                 # needs pnpm db:start
pnpm build && pnpm test:e2e  # needs the local stack; first time: pnpm exec playwright install chromium
```

The same checks run in GitHub Actions on every pull request.
