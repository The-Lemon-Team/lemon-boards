# Commit Granularity & Separation Rule

## Core Rule: Separate Big Commits by Logical Boundary

- **No Monolithic `git add -A` Commits**: never bundle schema, API, UI, docs and assets
  into one commit.
- **One Logical Concern per Commit**: every commit must be focused, self-contained and
  compile/pass the relevant checks.
- **Commit Early, Commit Incrementally**: commit a verified unit as soon as it is green.

## Suggested Order for Lemon Boards

1. `chore(infra): scaffold repo, env, docker, projectarium manifest`
2. `feat(sdk): shared geometry, theme presets and privacy guardrails`
3. `feat(api): boards, notes, members and PostgreSQL schema`
4. `feat(integrations): media hub proxy, seasons neurons binding and seed media`
5. `feat(mcp): boards JSON-RPC tools with allowAgents guardrails`
6. `feat(web): directory, canvas, composer and notes UI`
7. `feat(web): player, todo progress, pinned tray and board settings`
8. `test: sdk and API integration suites`
9. `docs: adapted architecture and onboarding`

## Conventional Commit Format

`<type>(<scope>): <summary>` — `feat`, `fix`, `refactor`, `chore`, `docs`, `test`.
Never mix UI work and schema changes in one commit.
