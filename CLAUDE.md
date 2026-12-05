# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

**Pitch In** is being rebuilt as a simple hand-off board. A coordinator Claude (the owner's own Claude Code session) plans a project and, wherever it would spawn a thread or subagent, commits a self-contained hand-off to the project's workspace repo. A coworker presses Run in Claude on the board, their Claude does the work and opens a PR on the workspace repo (body starts `Hand-off: <id>`) with a RESULT.md, and the coordinator reads it back. Steps 1 (strip-down), 2 (workspace templates in `templates/workspace/`, parser in `src/lib/handoff.ts`) 3 (the board: `src/lib/board.ts`, `src/lib/workspaces.ts`) and 4 (Run in Claude: `src/lib/starts.ts`) are done. Step 5 ran as a prototype on `PromptIn-test/pitch-in-sample-site` with simulated coworkers; a real second account and the Haiku `/status` check are still open. For local runs without the App, set `DEV_GITHUB_TOKEN` and use `next dev` (it is ignored in production).

- `plan.md` is the source of truth: rules, decisions, the hand-off format, data model and build steps.
- The previous build (checks, locks, milestones, review packets) is tagged `pitch-in-v1`. Use it only as reference; never bring its machinery back.
- `plan-v1.md` is an even older version, kept locally and ignored by git. Never build from it or commit it.
- The repo is public at https://github.com/HakimGtat/pitch-in (branch `main`). Commits use this repo's local identity `HakimGtat <71414445+HakimGtat@users.noreply.github.com>`.
- `PromptIn-test/pitch-in` is a public test copy used for end-to-end runs. It only gets new commits when they're pushed there on purpose.
- `AGENTS.md` is written by `next dev` (Next.js 16.4 agent rules). Next 16 differs from older versions: check `node_modules/next/dist/docs/` before using an API you are unsure of.

Build one step at a time, in the order `plan.md` lists them, and stop when that step's "Done when" is met.

## Commands

- Run everything: `docker compose up -d --build` (needs `.env`, copied from `.env.example`), then http://localhost:3000/setup
- All tests: `npm test` (Vitest; database tests use PGlite in memory, no Docker needed)
- One file: `npx vitest run tests/signin.test.ts`; one test: add `-t "name substring"`
- Typecheck and lint: `npm run typecheck`, `npm run lint`
- Build: `npm run build` (Next.js standalone build, then esbuild bundles `dist/migrate.mjs`)
- After changing `src/lib/db/schema.ts`: `npm run db:generate` writes a new SQL migration in `drizzle/`. Never edit applied migrations.
- Docker isn't on the Bash tool's PATH on this machine. Run `docker` from PowerShell after refreshing PATH from the Machine and User environment variables.
- Lockfile gotcha: npm 11.6 on Windows drops the optional `node_modules/@emnapi/runtime` entry whenever it rewrites `package-lock.json`, and then `npm ci` in the Docker build fails ("Missing: @emnapi/runtime from lock file"). Fix: copy `package.json` into an empty folder, run `npm install --package-lock-only --ignore-scripts` there, and copy the fresh lockfile back without running `npm install` in the project afterwards.

## Code conventions

- Core rules are pure functions or take a `Db` (works with node-postgres and PGlite) plus an injectable `now`, so tests run without Docker or a real clock. GitHub calls go through small interfaces (e.g. `SignInGitHub`) that tests fake.
- Next.js runs with Cache Components off and `dynamic = "force-dynamic"` in the root layout: every page reads the session.
- Server actions that change roles or blocks call `revalidatePath("/", "layout")` so the header updates.
- Every role change, block and admin action writes `audit_log` (`src/lib/audit.ts`).

## Hard rules

- **No upfront costs.** Everything runs locally with `docker compose` (web app and Postgres). No paid services, no hosted dependencies.
- **One install per company.** No multi-company or tenant support.
- **The site never holds Claude logins and never starts runs.** It only builds Run in Claude links (`https://claude.ai/code?prompt=...&repositories=owner/repo`) that a person opens in their own session.
- **GitHub is the only return channel, and the workspace repo is the board's database.** Hand-offs, results and their status live there. Templates for a workspace repo are in `templates/workspace/`. Postgres only holds people, the audit log, workspace repos and who started what.
- **Permissions come from GitHub.** Sign-in is limited to one GitHub team; posting hand-offs and pushing results need write access to the workspace repo. The only site-side controls are the main admin (seeded from `MAIN_ADMIN_GITHUB_LOGIN`) and a block list.
- **A coworker's part ends when they push.** Never add a step that asks them to come back. Their Claude decides anything unclear and notes it in RESULT.md.
- **No limits on hand-offs.** No line caps, word limits, size checks or required file lists. Don't add checks the coordinator can do itself.
- **All config is environment variables** with a `.env.example` of fake values.
- **Wording:** the product is "Pitch In". Contributors "take on" or "run" work; never say donate, share or transfer usage.
