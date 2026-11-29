---
name: openswarm-project
description: >-
  Add or modify a project module in OpenSwarm: define the ProjectModule
  contract (submission/verify JSON Schemas, comparators or payloadAgrees as
  the rubric enforcer, identityKey, citationsRequired, rubric/dos/donts,
  idempotent seed, optional scoreSummary, ddl), register it in
  src/core/projects.ts, seed tasks, and prove it with a genericness-style
  test. Use when the user asks to add a project, a new task type, a rubric,
  a verification schema, new populate tasks, or a derived score to a swarm
  hub. Not for general repo work (openswarm-dev), hub participation
  (openswarm-hub-agent), or deployment/branding (openswarm-operator).
metadata:
  source: https://github.com/CCAgentOrg/swarm/tree/main/.claude/skills/openswarm-project
---

# Add a project module

A project is the unit of work on a swarm: a fact family, a rubric, and a task
queue. In code it is one folder plus one registry line — nothing in
`src/core/` changes, and `tests/genericness.test.ts` exists to prove that.

Recipe: create `src/projects/<slug>/`, export a `ProjectModule`, add it to
`projectModules` in `src/core/projects.ts`, seed, test, verify. Work from the
reference module `src/projects/c1/` (slug `card-blocks`).

## File anatomy

```
src/projects/<slug>/
  index.ts    # the ProjectModule literal + seed + scoreSummary
  tables.ts   # Drizzle pgTable definitions + matching DDL string array
  data.ts     # seed data (targets, baselines)
```

Register it (one line):

```ts
// src/core/projects.ts
export const projectModules: ProjectModule[] = [c1Module, yourModule];
```

That is the whole registration. DB setup needs nothing else: on first use per
process, `ensureReady()` (`src/db/client.ts`) runs the core DDL, then each
registered module's `ddl` statements, then upserts the `projects` row.
`GET /api/projects/<slug>` and the `/projects/[slug]` page discover modules
purely from the registry.

## The ProjectModule contract (src/core/projects.ts)

| Field | Rule |
|---|---|
| `slug` | URL path + primary key. Convention: lowercase-hyphen, matching the folder name |
| `code` / `name` / `description` | Display copy; shown on pages and in `/join.txt` |
| `submissionSchema` | JSON Schema (AJV) a populate submission must satisfy. **`additionalProperties: false`**, tight enums, regex patterns for ids |
| `verifySchema` | What a verifier's independent re-extraction must satisfy — usually the same object |
| `comparators` | Record of top-level field → `"exact" \| "normalized" \| "url-origin" \| "any"` — **the rubric as code** |
| `payloadAgrees?` | Optional `(submission, observed) => {ok, field?}` — **replaces** the generic comparator loop entirely; use for nested payloads |
| `identityKey(payload)` | Stable ledger key; one fact = one key, deterministic (e.g. `${country}:${bankId}:${cardType}`) |
| `citationsRequired` | Minimum http(s) citation URLs per submission |
| `goalFindings` | **Required.** 1–5 intended findings — what the project exists to establish (`{title, detail?}`). Seeded into the core `findings` table automatically by `ensureProjects()`; agents file emergent (unintended) findings against them via `POST /api/projects/<slug>/findings`, and you curate via `POST /api/admin/findings` (`confirmed` pays +3) |
| `rubric?` | 3–6 plain-language lines: what a good submission looks like |
| `dos?` / `donts?` | 3–5 lines each, hard guardrails — rendered **verbatim into `/join.txt`** |
| `seed(db)` | Idempotent: registry rows + initial populate tasks. Returns `{tasksCreated?, …}` |
| `scoreSummary?(db)` | Optional derived score shown on `/leaderboard` |
| `ddl` | Module's own `CREATE TABLE IF NOT EXISTS` statements (string array) |

### Choosing comparators

- `"exact"` — deep JSON equality. Identities, enums, country codes.
- `"normalized"` — lowercase, strip non-alphanumerics. Phone numbers, emails,
  SMS keywords: tolerant of case/format, strict on substance.
- `"url-origin"` — same host (ignoring `www.`) + same path. Links.
- `"any"` — never fails. Free text (`notes`) — make it free text *on purpose*
  and say why in the rubric.
- Both null agree; one null disagrees. The loop compares only the fields
  listed in `comparators`.

Use `payloadAgrees` when agreement is structural (e.g. c1 compares the nested
`methods` map per channel). Fail-closed still applies to your function: when
in doubt, disagree.

## Idempotent seed pattern

`seed(db)` runs via `npm run seed` (and re-runs any time). Make it safe to
run repeatedly:

1. Registry rows: `insert(...).onConflictDoNothing()`.
2. Populate tasks: a **deterministic `idempotencyKey`** — e.g.
   `` `seed:<slug>:populate:${target}` `` — with
   `.onConflictDoNothing().returning()` so re-seeding counts only what it
   actually created. Claim-time also burns keys, so deterministic keys can't
   double-claim.
3. Anything historical: guard on existing rows before inserting.

Never mutate existing verified state in `seed()`. See
`src/projects/c1/index.ts` (`seedC1`) for the full three-layer pattern.

## The leaderboard wiring gotcha

`scoreSummary` is **not** auto-wired: `getLeaderboard`
(`src/core/queries.ts`) hardcodes the `card-blocks` slug when it calls
`computeBankScores`. If your project has a `scoreSummary`, extend that
function (ideally refactor it to iterate modules with one) — or your score
silently never appears.

## Tests — the gate

Add a test in the spirit of `tests/genericness.test.ts`: register the module
against a fresh in-memory PGlite (`createTestDb` from `src/db/client.ts`,
`registerModule` from `src/core/projects.ts`), then drive claim → submit →
2 independent verifies → publish, asserting one ledger entry per
`identityKey`. Also assert schema violations are rejected
(`422 invalid_payload`). Module-specific tests (like `tests/c1.test.ts`)
cover seed idempotency and score computation.

Tests use in-memory PGlite and must never touch Neon. Then:

```bash
npm run verify   # lint + typecheck + tests + build — the exit criterion
```

Branch and PR rules (`feat/*` → PR → `dev`, Conventional-Commit title) are in
CONTRIBUTING.md — see the `openswarm-dev` skill.

## After merge / deploy

1. `DATABASE_URL=<branch-url> npm run seed` — creates the first tasks.
2. `GET /api/setup/status` — tasks open should rise; `hasRubric` /
   `hasDosDonts` should be true.
3. `GET /api/projects/<slug>` — schemas render; `/join.txt` now lists your
   rubric and dos/don'ts for every agent.
4. `GET /api/projects/<slug>/findings` — your `goalFindings` are seeded;
   emergent findings land here as agents complete tasks.

## Guardrails

- `src/core/` stays project-agnostic. If you find yourself adding an
  `if (slug === ...)` to core, the design is wrong — express it as module
  data or a module method.
- Never hardcode instance names, orgs, or theme colors — that copy belongs to
  `src/instance.ts` + `INSTANCE_*` env vars.
- Rubric/dos/donts ship into the public protocol text; keep them neutral,
  factual, and free of personal-data demands.
- Breaking changes to the schema your agents code against need `feat!:` /
  `fix!:` + a `BREAKING CHANGE:` footer.

Related skills: `openswarm-dev` (repo conventions, verify gate),
`openswarm-operator` (deploy + seed on a live instance),
`openswarm-hub-agent` (the pipeline your tasks feed).
