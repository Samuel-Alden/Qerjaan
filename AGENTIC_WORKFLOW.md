# Agentic coding workflow

A practical workflow for building this marketplace with Claude Code, Git, and a human developer in the loop.

## 1. Recommended approach

Use **one primary Claude Code session as the implementation lead**, with a small number of narrowly scoped, read-only subagents for review and research. You remain the product owner and final reviewer.

Do not ask an agent to “build the entire app.” Give it one vertical slice at a time, with written acceptance criteria and commands it can run to prove the work is correct.

Claude Code's current documentation describes an agentic loop of gathering context, taking action, and verifying results. It supports project instructions (`CLAUDE.md`), skills, subagents, hooks, and other extensions. Start with the project instructions and add extensions only when a repeated need appears:

- <https://code.claude.com/docs/en/how-claude-code-works>
- <https://code.claude.com/docs/en/best-practices>
- <https://code.claude.com/docs/en/features-overview>
- <https://code.claude.com/docs/en/sub-agents>

## 2. Proposed stack

This is a recommendation, not a decision that cannot be changed:

| Area | Recommendation |
|---|---|
| App | Next.js App Router + TypeScript |
| UI | Tailwind CSS + shadcn/ui |
| Database/backend | Supabase (PostgreSQL, Auth, Storage, Realtime) |
| Geo search | PostGIS in PostgreSQL |
| Validation | Zod |
| Unit/component tests | Vitest + React Testing Library |
| End-to-end tests | Playwright |
| Package manager | pnpm |
| Source control | Git + GitHub |
| Editor | Zed is fine; run Claude Code in a terminal at the repository root |

Why this stack: it keeps the MVP in one TypeScript web application and uses a relational database for marketplace relationships. PostGIS handles distance and radius queries using spatial types and indexes. Supabase's current guide recommends installing PostGIS in a dedicated `extensions` schema rather than `public`: <https://supabase.com/docs/guides/database/extensions/postgis>.

Avoid microservices, a native mobile app, AI matching, and payment integration during the first release.

## 3. Repository setup

Create a GitHub repository, clone it locally, then add the PRD and starter files from this package. A suggested structure:

```text
gig-marketplace/
├── CLAUDE.md
├── PRD.md
├── AGENTIC_WORKFLOW.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATA_MODEL.md
│   ├── DECISIONS.md
│   ├── ROADMAP.md
│   └── SECURITY_AND_PRIVACY.md
├── .claude/
│   └── agents/
│       ├── code-reviewer.md
│       └── security-reviewer.md
├── src/
├── supabase/
│   ├── migrations/
│   └── tests/
├── tests/
│   └── e2e/
├── .env.example
└── README.md
```

Suggested initial Git steps (PowerShell or a terminal):

```bash
git init
git add .
git commit -m "docs: add product requirements and agent workflow"
git branch -M main
```

Create the GitHub repository and connect it as `origin` using the URL GitHub gives you. Keep `main` protected; use a feature branch for each feature.

## 4. First Claude Code session: plan, don't code

Open a terminal in the repository root and start Claude Code:

```bash
claude
```

The first task should be architecture discovery, not implementation. Use this prompt:

```text
Read PRD.md, CLAUDE.md, and AGENTIC_WORKFLOW.md completely.
Do not write application code yet.

Act as the technical lead for this project. Review the PRD for contradictions,
missing requirements, security risks, and unclear state transitions. Then propose:
1. A modular-monolith architecture for the proposed stack.
2. A conceptual database schema with relationships and indexes.
3. RLS policies and server-side authorization boundaries for every sensitive table.
4. The gig, invitation, automatic matching, and engagement state machines.
5. API/server-action boundaries.
6. A testing strategy, including RLS and geospatial tests.
7. An incremental milestone plan with small, independently testable issues.

Write the results into docs/ARCHITECTURE.md, docs/DATA_MODEL.md,
docs/SECURITY_AND_PRIVACY.md, and docs/ROADMAP.md. Record unresolved decisions
in docs/DECISIONS.md. Do not silently invent product decisions; label assumptions
and ask me to approve important trade-offs. Do not add libraries without
explaining why they are needed.
```

Review these documents yourself and with your father/product owner before asking Claude to scaffold the app.

## 5. Implement one vertical slice at a time

A vertical slice includes the UI, server logic, database change, authorization, and tests needed for one user-visible capability. Suggested order:

1. App shell, design tokens, lint/typecheck/test commands, CI.
2. Authentication and individual/business profiles.
3. Client/worker capability toggles.
4. Skills taxonomy and worker profiles.
5. Service listings and portfolio upload.
6. Gig request creation and management.
7. Manual skill-based discovery.
8. PostGIS radius filtering for physical gigs; remote gigs remain location-independent.
9. Invitations and accept/decline lifecycle.
10. Deterministic matching and automatic invitation retries.
11. Engagement confirmation and status flow.
12. Conversations and notifications.
13. Reviews, block/report, and moderation tools.

Do not build the automatic matcher before manual discovery and the invitation lifecycle work. The automatic flow should reuse the same eligibility and invitation services as the manual flow.

## 6. The task loop to use for every issue

For every feature, use this sequence:

1. **Specify:** Create or select a GitHub issue with a short problem statement, out-of-scope items, acceptance criteria, and test expectations.
2. **Plan:** Ask Claude to inspect the relevant code and propose a small plan. Require it to identify files, migrations, permissions, and tests before editing.
3. **Approve:** Read the plan. Correct scope and assumptions before authorizing implementation.
4. **Implement:** Ask Claude to make the smallest complete change on a feature branch.
5. **Verify:** Require lint, typecheck, focused tests, and relevant full tests. For UI work, run the app and inspect the actual screen/browser flow.
6. **Review:** Run the read-only code-reviewer and security-reviewer subagents where relevant. Treat their output as findings, not automatic truth.
7. **Inspect:** Review `git diff`, database migrations, RLS rules, and tests yourself. Do not accept “tests pass” without seeing which commands ran and their results.
8. **Commit:** Commit only after review and verification.
9. **Update docs:** Update API/data model/decision docs if the implementation changed the agreed design.

A useful prompt template:

```text
Implement issue #NN: [short title].

First inspect the relevant code and the matching requirements in PRD.md.
Do not edit files until you have given me a plan covering:
- files/components/services to change;
- database migrations and RLS impact;
- authorization and privacy considerations;
- tests to add or update;
- acceptance criteria you will verify.

After I approve the plan, implement only this issue. Keep the change focused.
Do not change unrelated files or introduce dependencies without explaining why.
Run the focused tests, lint, and typecheck. Report exact commands and results,
then summarize the remaining risks. Do not claim success for checks you did not run.
```

## 7. How to use agents without creating chaos

### Primary agent: implementation lead

Owns the active issue, reads the PRD/architecture, writes code, runs tests, and reports evidence. Keep this as the only code-writing agent for a given feature unless you deliberately isolate work.

### Code reviewer subagent

Read-only. Review the diff for correctness, maintainability, missing edge cases, and test gaps. Do not ask it to rewrite the implementation.

### Security reviewer subagent

Read-only. Focus on authorization, IDOR, RLS, data leakage, input validation, file upload risks, secrets, location privacy, and abusive flows.

### Parallel work

Use parallel agents only for genuinely independent tasks, such as researching map-provider choices while the main agent writes the auth module. Do not have two agents editing the same files or migrations. For parallel code work, use separate Git worktrees/branches and integrate changes deliberately. Claude Code subagents and sessions use additional model usage; use them when the isolation or review value justifies the cost.

The starter `.claude/agents/` files are intentionally read-only and scoped to review. Claude Code supports project-level subagents in `.claude/agents/` using Markdown files with YAML frontmatter; see the official guide linked above.

## 8. Git and safety rules

- Keep `main` stable. Work on short-lived feature branches.
- Commit before a risky refactor or migration.
- Review every diff before merging.
- Never commit `.env`, `.env.local`, API keys, access tokens, service-role keys, production exports, or real user data.
- Keep `.env.example` limited to placeholder variable names and fake sample values.
- Do not let Claude run production migrations, delete production data, alter billing, or deploy publicly without your explicit review.
- Use a separate Supabase project for local development/staging and production.
- Test RLS as different users; a working admin session does not prove user isolation.
- Treat user-submitted text/files as untrusted content.
- Require human approval for changes to matching weights, eligibility rules, age/safety policy, location exposure, and payment wording.

Start with conservative Claude Code permissions. Allow routine read-only commands and known test commands as appropriate, but keep destructive operations and deployment actions behind explicit approval. Do not enable broad auto-approval just to make the workflow faster.

## 9. Tests that matter most for this marketplace

### Unit tests

- Matching eligibility and ranking, including new workers with no reviews.
- Distance/radius boundary behavior.
- Remote gigs not filtered by location.
- Invitation expiry and retry logic.
- Engagement state transitions.
- Currency formatting and exact amount handling.

### Database/integration tests

- RLS: one user cannot read or mutate another user's private records.
- A worker cannot accept another worker's invitation.
- A client cannot edit an unrelated gig request.
- Conversation access is limited to participants.
- Reviews are restricted to completed engagements and one per reviewer.
- PostGIS search uses the intended physical radius.
- Public profile/search responses do not leak exact private coordinates.

### End-to-end tests

- Register → create profile → enable worker capability → add skills → publish service.
- Register another account → create physical gig → manual search → invite → accept → confirm terms.
- Create remote gig → verify distance is not required.
- Automatic match → first candidate declines/expires → next candidate is invited.
- Complete engagement → both parties review.
- Report/block flow → admin moderation action is logged.

## 10. Keep project context useful

- `CLAUDE.md` should stay short: current commands, architecture rules, and non-negotiable constraints. Do not paste the entire PRD into it.
- `PRD.md` is the product source of truth.
- `docs/ARCHITECTURE.md` is the current technical design.
- `docs/DECISIONS.md` records approved decisions and why they were made.
- Use skills for repeatable tasks only after you find yourself repeating the same multi-step prompt.
- Use hooks for deterministic checks only after the commands are stable; for example, formatting or a pre-commit check. Do not create a complicated automation framework on day one.
- Use `/context` to inspect context usage and `/compact` when a long session needs a focused summary. Start a new session for a substantially different milestone and point it to the relevant docs.

## 11. First three tasks to create in GitHub

**Issue 1 — Technical architecture and threat model**

Deliver: architecture, data model, state diagrams, RLS matrix, risks, and open decisions. No application code.

**Issue 2 — Repository and CI foundation**

Deliver: Next.js TypeScript scaffold, lint/typecheck/test scripts, environment example, CI workflow, and responsive app shell.

**Issue 3 — Authentication and profile foundation**

Deliver: Supabase Auth integration, individual/business profile onboarding, worker/client capabilities, database migrations, RLS, and end-to-end tests.

Only move to service listings after Issue 3 is reviewed and stable.
