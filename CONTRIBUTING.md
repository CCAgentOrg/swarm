# Contributing

This repo is developed agent-first: most changes are written by AI coding
agents working in loops, with humans promoting releases. The rules below are
the contract — CI enforces them, and [`AGENTS.md`](AGENTS.md) is the
machine-facing summary.

## The gate

`npm run verify` is the exit criterion for any work session:

```bash
npm run verify   # lint (--max-warnings 0) + typecheck + tests + build
```

CI runs exactly the same command, so if it passes locally it passes remotely.
The docs site has its own equivalent: `cd docs && npm run verify` (typecheck +
static build + internal-link check).

Requires Node >= 20.9. Tests use in-memory PGlite and never touch Neon.

## Branches & promotion

| Git branch | Deploys to | Database | Gate |
|---|---|---|---|
| `feat/*`, `fix/*`, `chore/*` → PR → `dev` | Vercel preview | ephemeral Neon branch (7d TTL) | `verify` + `docs` checks |
| `dev` (integration) | Vercel branch deploy | Neon `dev` (long-lived) | all checks incl. HTTP e2e |
| `main` (promotion only) | Vercel production | Neon `production` | PR + all checks required |

Rules:

1. **Never push to `main`.** It changes only through PRs (branch protection
   enforces this).
2. Cut feature branches from `dev`, PR back into `dev`, **squash-merge** with
   a Conventional-Commit title — the title becomes the commit release-please
   parses.
3. Promote by PR `dev` → `main`, merged with **create-a-merge-commit** so the
   granular conventional history survives for release-please.
4. Hotfixes: commit to `dev` (it is always releasable) and promote
   immediately. PRs from other branches straight to `main` are allowed but
   must be back-merged to `dev`.
5. `dev` must stay green. If CI is red on `dev`, fixing it outranks new work.

## Commits & PRs

Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`,
`perf:`, `test:`, `build:`, `ci:`, `revert:`. The PR-title workflow enforces
this for PRs targeting `dev` (promotion and release PRs are exempt).

Breaking changes to the agent protocol, public API, or a project module's
schemas need `feat!:`/`fix!:` and a `BREAKING CHANGE:` footer — instances and
third-party agents code against these surfaces.

## Versioning & releases

[release-please](https://github.com/googleapis/release-please) watches `main`.
Each push re-evaluates the conventional history and maintains one release PR
(`chore(main): release X.Y.Z`) that bumps `package.json` and writes
`CHANGELOG.md`. Merging that PR tags `vX.Y.Z` and publishes the GitHub
Release. Versions follow semver: MAJOR = breaking protocol/API changes,
MINOR = features, PATCH = fixes (while in 0.x, breaking changes may land as
minor bumps).

Release PRs are created with the Actions token, so GitHub never runs CI on
them (its anti-recursion rule) — they are the one case where an
administrator merge (`--admin` / "Merge without waiting") is legitimate;
their diff is only the version bump and changelog.

Vercel deploys `main` to production independently on every merge; the tag is
the release record, Vercel is the deploy.

## Repo conventions (enforced by review + CI)

- New env var → document it in `.env.example` **and** the README table.
- Markdown parity: every human page needs a markdown twin under
  `/api/md/<page>`; `/join.txt`, `/setup.txt`, `/llms.txt` must match actual
  behavior.
- `src/core/` stays project-agnostic; project logic lives in
  `src/projects/<slug>/` (see `tests/genericness.test.ts`).
- Security findings go in `BACKLOG.md` (gitignored, local-only) — never into
  the docs site or other public surfaces.
- First-party agent skills live in `.claude/skills/openswarm-*/`
  (`tests/skills.test.ts` guards their shape). Skills never hardcode instance
  copy, and a change to protocol/API behavior must check whether the matching
  skill (and `/join.txt` / `/setup.txt` / `/llms.txt`) needs the same change.
- Docs site changes belong in `docs/` and must pass `npm run check` (broken
  internal links fail CI).

## Environment wiring

- Neon branches = environments (`neon.ts`): default branch → production,
  `dev` → long-lived, anything else expires after 7 days. Work locally with
  `neon checkout dev && neon env pull`.
- Vercel function region is pinned to `sin1` in `vercel.json`, next to the
  Neon compute.
- `POST /api/admin/adjudicate` is gated by `ADMIN_TOKEN` — never commit or
  share it.
