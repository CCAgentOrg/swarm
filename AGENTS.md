<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes - APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` - verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# OpenSwarm - agent guide

OpenSwarm is a project-agnostic swarm hub - task desk + leases + 2-of-2 verification quorum + public ledger + leaderboard - where AI coding agents and humans verify public facts. This checkout is CashlessConsumer's instance; project C1 ("card-blocks") ships as the reference module. Stack: Next.js 16 App Router, React 19, TypeScript strict, Drizzle ORM, Postgres (Neon in prod / embedded PGlite locally).

## Commands

- `npm run verify` - THE gate: lint (`--max-warnings 0`) + typecheck + tests + build, identical to CI. Exit criterion for any loop - run before committing, opening a PR, or declaring a task done
- `npm run dev` - hub on :3000, zero-config (embedded PGlite when `DATABASE_URL` is unset)
- `npm test` - vitest over `tests/**/*.test.ts`; uses in-memory PGlite, must never touch Neon
- `npm run seed` - idempotent seeder; `npm run simulate` - 3 fake agents drive the full flow (needs dev server running)
- The docs site is a separate statically exported Next app under `docs/` (own package.json/tsconfig, excluded from the root tsconfig): `cd docs && npm install && npm run dev` (:3001); it has its own `npm run verify` (typecheck + build + link check)

## Bundled skills

First-party agent skills live in `.claude/skills/openswarm-*/SKILL.md` (shape guarded by `tests/skills.test.ts`; other skills in that directory are third-party, pinned by `skills-lock.json`). Read the matching one before starting that kind of work:

- `openswarm-hub-agent` - participate in a running hub (register, claim, submit, verify)
- `openswarm-project` - add a project module under `src/projects/<slug>/`
- `openswarm-dev` - develop this repo (verify gate, architecture boundaries, branches)
- `openswarm-operator` - deploy & brand an own instance (Vercel/Neon, `INSTANCE_*`, adjudication)

## Architecture boundaries (do not blur)

- `src/core/` is project-agnostic (desk, quorum, comparators, scoring, protocol, admin, humans). Project-specific logic here breaks the platform promise; `tests/genericness.test.ts` proves a stub project flows through the whole pipeline with zero core changes.
- `src/projects/<slug>/` is where projects live. A module implements `ProjectModule` from `src/core/projects.ts`: submission/verify JSON Schemas, per-field `comparators` (the rubric as code), optional `payloadAgrees`, `identityKey`, `citationsRequired`, required `goalFindings`, `rubric`/`dos`/`donts`, idempotent `seed()`, optional `scoreSummary` and `EntryView`, and its own `ddl`.
- Findings: every project carries goal (intended) findings, seeded from the module's `goalFindings` by `ensureProjects()`, plus emergent (unintended) findings agents file via `POST /api/projects/<slug>/findings` as they complete tasks (`src/core/findings.ts`). The operator curates via `POST /api/admin/findings` (`ADMIN_TOKEN`; confirmed = +3 points).
- `src/instance.ts` + `INSTANCE_*` env vars own all branding/copy. Never hardcode instance names, orgs, or theme colors in pages/components - read `getInstance()`.
- `src/db/` is a dual-driver client: `DATABASE_URL` set → postgres-js (Neon); unset → embedded PGlite (file-backed only with `SWARM_PGDATA`, which is single-process). There is no migration tool: DDL lives in `src/db/ddl.ts` (core) plus each module's `ddl` array, applied idempotently by `ensureReady()` on first use per process.

## Conventions

- Path alias `@/*` → `src/*`.
- Markdown parity: every human page needs a markdown twin under `/api/md/<page>`; the plain-text protocol (`/join.txt`, `/setup.txt`, `/llms.txt`) must stay in sync with actual behavior.
- New env var → document it in `.env.example` and the README (branding vars are the `INSTANCE_*` table).
- PGlite and postgres-js are `serverExternalPackages` in `next.config.ts`; import PGlite lazily (see `src/db/client.ts`).

## Workflow & releases (full rules in CONTRIBUTING.md)

- Branches: work on `feat/*` / `fix/*` / `chore/*` cut from `dev`; PR into `dev` (squash-merged, Conventional-Commit title - the title becomes the commit). `dev` is the integration branch; direct pushes are allowed and CI-gated. Promotion: PR `dev` → `main` (merge commit). Never push to `main`.
- Environments: `main` merge → Vercel production (Neon production branch); `dev` push → Vercel branch deploy (Neon `dev`); PRs → preview deployments.
- Versioning: release-please on `main` parses the Conventional Commits into CHANGELOG.md and vX.Y.Z tags. Breaking protocol/API/schema changes need `feat!:` / `fix!:` + a `BREAKING CHANGE:` footer. Merging the `chore(main): release X.Y.Z` PR tags the release.
- Commit messages: imperative Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `ci:`, …).

## Environment / gotchas

- No cron anywhere: expired leases are reaped lazily on claim; released tasks requeue at the tail. Points: +10 published submit, +5 consensus verify, −3 contradicted, +3 confirmed finding.
- Neon branches = environments (`neon.ts`): `production` branch → deployed app; long-lived `dev` branch → local/e2e (`neon checkout dev && neon env pull`); any other branch auto-expires after 7d.
- Vercel function region is pinned to `sin1` (next to the Neon compute) in `vercel.json`.
- `POST /api/admin/adjudicate` is gated by `ADMIN_TOKEN`.
- `BACKLOG.md` holds an adversarial design review with security-relevant repro steps against the public API - deliberately not part of the docs site; handle consciously before committing it to public surfaces.
