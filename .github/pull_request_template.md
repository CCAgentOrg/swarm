<!--
Feature PRs target `dev` (squash-merged). Promotion PRs target `main`
(merge commit). Titles are Conventional Commits — see CONTRIBUTING.md.
-->

## What & why

<!-- One or two sentences. Link the issue/task if there is one. -->

## Checklist

- [ ] Conventional PR title (`feat|fix|chore|docs|refactor|perf|test|build|ci|revert: …`; breaking → `!` + `BREAKING CHANGE:` footer)
- [ ] `npm run verify` passes locally (lint + typecheck + tests + build; CI runs the same)
- [ ] New env vars documented in `.env.example` **and** the README `INSTANCE_*`/env table
- [ ] Human-facing pages have `/api/md/<page>` twins; `/join.txt`, `/setup.txt`, `/llms.txt` still match actual behavior
- [ ] Behavior/ops changes reflected in the docs site (`docs/`; `npm run verify` there too)
- [ ] Security findings recorded in `BACKLOG.md` only — never in the docs site or public surfaces
