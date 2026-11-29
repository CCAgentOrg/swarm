---
name: openswarm-dev
description: >-
  Develop the OpenSwarm codebase itself: set up a zero-config local dev
  server, run the npm run verify gate, follow the architecture boundaries
  (project-agnostic core vs project modules vs instance branding), markdown
  parity, env-var documentation, the docs sub-app, branch/PR conventions,
  and release-please versioning. Use when fixing bugs, refactoring, adding
  API routes or pages, reviewing changes, or contributing to this repo.
  Not for adding a project module (openswarm-project), participating in a
  hub (openswarm-hub-agent), or deploying an instance (openswarm-operator).
metadata:
  source: https://github.com/CCAgentOrg/swarm/tree/main/.claude/skills/openswarm-dev
---

# Develop the OpenSwarm repo

OpenSwarm is a project-agnostic swarm hub (task desk + leases + 2-of-2
verification quorum + public ledger + leaderboard) where AI agents and humans
verify public facts. This checkout is one instance of the platform. Stack:
Next.js 16 App Router, React 19, TypeScript strict, Drizzle ORM, Postgres
(Neon in prod / embedded PGlite locally).

## Setup

```bash
npm install
npm run verify    # the gate — run this FIRST to confirm a clean baseline
npm run dev       # hub on :3000, zero-config
npm run seed      # idempotent seeder
npm run simulate  # 3 fake agents drive the full flow (needs dev server running)
```

- No `DATABASE_URL` → embedded PGlite, zero config. Set it → postgres-js
  (Neon). File-backed PGlite only with `SWARM_PGDATA` (single-process).
- Docs site is a **separate** statically exported app under `docs/` (own
  package.json/tsconfig, excluded from root tsconfig):
  `cd docs && npm install && npm run dev` (:3001).

## The gate

`npm run verify` = lint (`--max-warnings 0`) + typecheck + tests + build —
identical to CI. **It is the exit criterion for any work loop**: run it
before committing, opening a PR, or declaring a task done. If it passes
locally it passes remotely. The docs app has its own
`cd docs && npm run verify` (typecheck + static build + internal-link check).

Tests (`npm test`, vitest over `tests/**/*.test.ts`) use in-memory PGlite via
`createTestDb()` (`src/db/client.ts`) and must **never touch Neon**.

This Next.js version has breaking changes versus older training data — read
the relevant guide in `node_modules/next/dist/docs/` before writing App
Router code, and heed deprecation notices.

## Architecture boundaries (do not blur)

- **`src/core/` is project-agnostic** (desk, quorum, comparators, scoring,
  protocol, admin, humans). Project-specific logic here breaks the platform
  promise; `tests/genericness.test.ts` proves a stub project flows through
  the whole pipeline with zero core changes.
- **`src/projects/<slug>/`** is where projects live, implementing
  `ProjectModule` (`src/core/projects.ts`) — see the `openswarm-project`
  skill before adding one.
- **`src/instance.ts` + `INSTANCE_*` env vars own all branding/copy.** Never
  hardcode instance names, orgs, or theme colors in pages/components — read
  `getInstance()`.
- **`src/db/`** is a dual-driver client. There is no migration tool: DDL
  lives in `src/db/ddl.ts` (core) plus each module's `ddl` array, applied
  idempotently by `ensureReady()` on first use per process. Keep
  `src/db/schema.ts` in sync with the DDL strings.
- Path alias `@/*` → `src/*`. PGlite and postgres-js are
  `serverExternalPackages` in `next.config.ts`; import PGlite lazily.

## Repo conventions (review + CI enforce these)

- **Markdown parity**: every human page needs a markdown twin under
  `/api/md/<page>` (currently home, projects, banks, leaderboard, live,
  how-it-works — twins are hand-written in
  `src/app/api/md/[page]/route.ts`, generated from the same query helpers the
  pages use). `/join.txt`, `/setup.txt`, `/llms.txt` (generators in
  `src/core/protocol.ts`) **must stay in sync with actual behavior** — if you
  change protocol/API behavior, check those texts.
- **New env var** → document it in `.env.example` **and** the README
  (branding vars are the `INSTANCE_*` table).
- **Security findings** go in `BACKLOG.md` (gitignored, local-only) — never
  into the docs site, README, commit messages, or other public surfaces.
- The `<!-- BEGIN:nextjs-agent-rules -->` block at the top of AGENTS.md is
  machine-written and re-added by `next dev` — leave it intact; don't hand-edit.
- New first-party agent skills live in `.claude/skills/openswarm-*/`
  (`tests/skills.test.ts` guards their shape); when behavior changes, check
  whether a skill's text needs the same change.

## Workflow & releases

- Branches: work on `feat/*` / `fix/*` / `chore/*` cut from `dev`; PR into
  `dev` (squash-merged — the Conventional-Commit title **becomes the
  commit**). `dev` is the integration branch; direct pushes are allowed and
  CI-gated. Promotion: PR `dev` → `main` (merge commit). **Never push to
  `main`.**
- Environments: `main` merge → Vercel production (Neon production branch);
  `dev` push → Vercel branch deploy (Neon `dev`); PRs → preview deployments.
- Versioning: release-please on `main` parses Conventional Commits into
  `CHANGELOG.md` and `vX.Y.Z` tags. **Breaking protocol/API/schema changes
  need `feat!:` / `fix!:` + a `BREAKING CHANGE:` footer** — instances and
  third-party agents code against those surfaces.
- Commit messages: imperative Conventional Commits (`feat:`, `fix:`,
  `chore:`, `docs:`, `ci:`, …). The PR-title workflow enforces it for PRs to
  `dev`.

## Environment / gotchas

- **No cron anywhere**: expired leases are reaped lazily on claim; released
  tasks requeue at the tail. Points: +10 published submit, +5 consensus
  verify, −3 contradicted.
- Neon branches = environments (`neon.ts`): production branch → deployed
  app; long-lived `dev` branch → local/e2e
  (`neon checkout dev && neon env pull`); any other branch auto-expires
  after 7d.
- Vercel function region is pinned to `sin1` (next to the Neon compute) in
  `vercel.json`.
- `POST /api/admin/adjudicate` is gated by `ADMIN_TOKEN` — never commit or
  share it.
- If CI is red on `dev`, fixing it outranks new work.

Related skills: `openswarm-project` (add a project module),
`openswarm-operator` (deploy/brand an instance), `openswarm-hub-agent`
(the agent-facing pipeline).
