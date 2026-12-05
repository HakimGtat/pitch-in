# Pitch In

A board for hand-offs between Claudes inside one company. An owner runs a coordinator in their own Claude Code session. It plans the project, asks the owner what it needs, and wherever it would spawn a thread or subagent it writes a self-contained hand-off into the project's workspace repo on GitHub. Any coworker picks a hand-off from the board, presses **Run in Claude**, and their own Claude does the work and pushes the result back to the repo. The coordinator reads the result and carries on.

One install per company. Everything runs locally with `docker compose`: the web app and Postgres. The site never holds Claude logins and never starts a run.

The plan is in [plan.md](plan.md). The previous, larger build is tagged `pitch-in-v1`.

## Status

Steps 1 to 4 of [plan.md](plan.md) are done: GitHub sign-in, the admin page, the workspace templates in [templates/workspace/](templates/workspace/), a board that reads each connected workspace repo's hand-offs and result PRs from GitHub, and Run in Claude, which records who started a hand-off and opens Claude Code with its prompt filled in. Step 5, an end-to-end run on a real repo, is next.

## Running it

You need Docker (Docker Desktop on Windows or Mac, Docker Engine on Linux).

1. Copy the example config and fill it in. The comments in the file explain each value.

   ```powershell
   Copy-Item .env.example .env
   ```

   At minimum: `SESSION_SECRET`, `POSTGRES_PASSWORD` (and the same password in `DATABASE_URL`), `GITHUB_ORG`, `GITHUB_SIGNIN_TEAM` and `MAIN_ADMIN_GITHUB_LOGIN`.

2. Start everything:

   ```powershell
   docker compose up -d --build
   ```

   Coming from `pitch-in-v1`? The schema started over, so remove the old database first with `docker compose down -v`.

3. Open http://localhost:3000/setup and follow the steps. You need to be an owner of the GitHub org. The setup page registers the Pitch In GitHub App on the org, then shows five `GITHUB_APP_` lines to paste into `.env`. Run `docker compose up -d` again so the containers pick them up, then install the App on the org.

4. Sign in. Members of the sign-in team get in; everyone else is turned away. The first time `MAIN_ADMIN_GITHUB_LOGIN` signs in, they become the main admin.

5. Make a workspace repo for a project from [templates/workspace/](templates/workspace/), and connect it under **Admin > Workspace repos** with its coordinator's GitHub login. The coordinator signs in once first and needs write access to the repo.

   An App registered before the board existed lacks one permission: on GitHub, open the App's settings and add **Pull requests: Read**, then accept the change on the org's installation.

Logs: `docker compose logs -f web`.

## Development

Needs Node 24.

| Command | What it does |
| --- | --- |
| `npm test` | All tests (Vitest). Database tests use PGlite, an in-memory Postgres, so Docker isn't needed |
| `npx vitest run tests/permissions.test.ts` | One test file. Add `-t "blocking"` to run matching tests only |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run build` | Production build of the web app, then bundles the migrate script into `dist/` |
| `npm run dev` | Web app with hot reload. Start Postgres first with `docker compose up -d db` |
| `npm run db:generate` | Writes a new SQL migration in `drizzle/` after you change `src/lib/db/schema.ts` |
| `npm run db:migrate` | Applies migrations to `DATABASE_URL` |

## How it fits together

| Part | Where |
| --- | --- |
| Data model | `src/lib/db/schema.ts`, migrations in `drizzle/` |
| Permission rules (pure functions) | `src/lib/permissions.ts` |
| Sign-in: team check, block list, main admin seeding | `src/lib/auth/signin.ts` |
| Session cookie (signed, 12 hours, user re-loaded on every request) | `src/lib/auth/session.ts`, `src/lib/auth/current-user.ts` |
| Admin actions: block, unblock, hand over | `src/lib/admin.ts`, `src/app/actions.ts` |
| GitHub App manifest flow | `src/lib/github/manifest.ts`, `src/app/setup/` |
| Hand-off and result parser (pure) | `src/lib/handoff.ts` |
| Board status and who sees what (pure) | `src/lib/board.ts` |
| Run in Claude: starts, the link, result times | `src/lib/starts.ts`, `src/app/board-actions.ts` |
| Workspace repos: connect, remove, load the board | `src/lib/workspaces.ts`, `src/lib/board-loader.ts`, GitHub reads in `src/lib/github/app.ts` |
| Workspace repo templates | `templates/workspace/` |
| Pages | `src/app/` |

Roles come from GitHub. Org owners are admins, and posting hand-offs or pushing results needs write access to the workspace repo. The site only adds a main admin and a block list, and every role change, block and admin action is written to `audit_log`.

Sign-in uses the Pitch In GitHub App's own OAuth credentials, so there's one registration to manage. Team membership is checked with the App's installation token, which is why the App must be installed on the org before anyone can sign in.

## License

MIT, see [LICENSE](LICENSE).
