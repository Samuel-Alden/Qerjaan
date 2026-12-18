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
cp .env.example .env.local   # not needed until M3
pnpm dev                     # http://localhost:3000
```

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build && pnpm test:e2e  # first time: pnpm exec playwright install chromium
```

The same checks run in GitHub Actions on every pull request.
