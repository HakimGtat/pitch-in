# Pitch In: Build Plan

Pitch In lets a coordinator Claude run a project the way a normal Claude project runs, except the work it would hand to a thread or subagent goes to a coworker's Claude instead. The coordinator does the thinking: it plans, asks the owner questions, and writes a self-contained **hand-off** for each piece of work. Any coworker picks a hand-off from the board, presses **Run in Claude**, and their own Claude does the work and pushes the result to GitHub. The coordinator reads the result, the way it reads a subagent's answer, and carries on.

The coordinator is the brain, coworkers' Claudes are the hands, and the board is the inbox and outbox between them.

This plan replaces the earlier Pitch In build (task forms, a brief checker, seven PR checks, adoption locks, milestones, review packets). That version is tagged `pitch-in-v1` in git. It lost the goal under its own machinery, so this one stays small on purpose.

Concept doc: https://claude.ai/artifact/QDZaGyavBmnQaPw3fGApWS. Build plan doc: https://claude.ai/artifact/T6kHyeNgXmWFi65RRcFp3T. Cost research: https://claude.ai/artifact/D6hnWv9vdsxZm5NEfQofmb.

## Hard rules

- **No upfront costs.** Everything runs locally with `docker compose` (web app and Postgres). Paid upgrades wait.
- **One install per company.**
- **The site never holds Claude logins and never starts a run.** It builds a link; a person presses Enter in their own Claude.
- **GitHub is the only return channel.** Every coworker has a GitHub account.
- **Permissions come from GitHub.** Sign-in is limited to one GitHub team. Posting hand-offs and pushing results need write access to the workspace repo. The site only adds a main admin and a block list.
- **A coworker's part ends when they push.** Nobody asks them anything afterwards. Their Claude decides anything unclear, notes it in RESULT.md, and never waits for an answer.
- **No limits on hand-offs.** No line caps, word limits or required file lists. One hand-off is something one session can finish.
- **All config is environment variables**, with a `.env.example` of fake values.
- **Wording:** contributors "take on" or "run" work. Never say donate, share or transfer usage.

## Decisions

| Topic | Choice |
| --- | --- |
| Where the coordinator runs | The owner's own Claude Code session, with the project's workspace repo attached |
| How hand-offs reach the board | The coordinator commits `handoffs/<id>/HANDOFF.md` to the workspace repo. The repo is the board's database |
| Owner approval | A per-project setting in `COORDINATOR.md`. On: the coordinator shows the owner each hand-off and commits only after a yes. Off: it commits as it plans |
| Usage estimate | Three bands: Light (under 20 minutes), Medium (20 to 60 minutes), Heavy (one long session) |
| Run in Claude | Claude Code on the web (`claude.ai/code?prompt=...&repositories=...`), workspace repo selected, prompt `/handoff <id>` or its haiku or opus variant ([pre-fill docs](https://code.claude.com/docs/en/web-quickstart#pre-fill-sessions)) |
| Results | A pull request into the workspace repo whose body starts with `Hand-off: <id>` and adds `handoffs/<id>/RESULT.md` next to the deliverable. Code for a product repo also opens a PR there, linked from RESULT.md. Not a fixed branch name: cloud sessions push to a branch they name themselves, and a PR works with any branch. The coordinator merges accepted results, so later hand-offs can point at them |
| Status | Read from GitHub when the page loads. No webhooks, no worker |
| Two people on one hand-off | Never. Once someone presses Run in Claude, the hand-off is hidden from everyone else. If no result PR arrives within 24 hours, it goes back on the board |
| Who can see what | Everything is public inside the company for now |
| Team | One GitHub team with write access to every workspace repo |
| Standing run rules | In the workspace repo's `CLAUDE.md`, which every run loads. Each hand-off carries only what is specific to it, so the coordinator never writes the same rules twice |
| Model | `Model: haiku | sonnet | opus` in the hand-off header, sonnet by default. Run in Claude's prompt is `/handoff <id>`, `/handoff-haiku <id>` or `/handoff-opus <id>`: three skills in the workspace template, each pinning its model and effort for the run's first turn ([skills docs](https://code.claude.com/docs/en/skills)). The template's `.claude/settings.json` also sets sonnet at medium effort, which single-repo cloud sessions read ([settings docs](https://code.claude.com/docs/en/settings#settings-in-cloud-sessions)). Cloud sessions otherwise start on Opus. In the cost test, Haiku and Sonnet passed the same 17 hidden tests as Opus at about 3% and 47% of its cost. Anthropic also found an Opus lead with Sonnet workers beat a single Opus agent by 90% ([source](https://www.anthropic.com/engineering/multi-agent-research-system)). Never Fable |
| Checking results | The coordinator reads RESULT.md, not the diff. Done when checks are runnable where possible, and each carries its own evidence. For code, a few hidden acceptance checks in `handoffs/<id>/checks/` (which the run is told not to read) run by script first. The run does the checking work; the owner's session only confirms it |

## The hand-off

Every hand-off has the same six parts, so any Claude can run it and the coordinator can read any result. The test for a good one: could a capable stranger do it with only this page?

```markdown
# <Hand-off title>
Kind: research | code | website | backend | map | document
Estimate: Light | Medium | Heavy
Model: haiku | sonnet | opus   (optional, sonnet by default)
After: <ids of hand-offs that must return first, or nothing>
Repos: <other owner/repo slugs the run needs, or nothing>

## Goal
## Context
## Deliverable
## Done when
## Ground rules   (optional)
```

Context is attached, not referenced: the coworker's Claude never sees the coordinator's chat. Shared facts live in `FACTS.md` in the workspace repo (decisions, exact interfaces and data shapes, conventions), bulky material in `context/`, and hand-offs point to their sections. Done when is a list of yes/no checks; the run copies them into RESULT.md with evidence for each. RESULT.md also says what was done, where it is, what was assumed, what is left, and how long the run took. How to return a result is a standing rule in the workspace `CLAUDE.md`, so it isn't a section of every hand-off.

The templates are in `templates/workspace/`: `CLAUDE.md` (rules for every run), `COORDINATOR.md` (instructions for the owner's coordinator), `.claude/skills/handoff*` (one skill per model), `.claude/settings.json` (sonnet, medium effort), `FACTS.md`, `context/` and an example hand-off. RESULT.md also states the model the run used. `src/lib/handoff.ts` parses hand-offs and results.

## Data model

Hand-offs and results live in GitHub. Postgres holds only:

- `users`: people who signed in, the main admin, org owners and the block list
- `audit_log`: role changes, blocks and admin actions
- From step 3: `workspace_repos` (repo, coordinator)
- From step 4: `starts` (hand-off, who pressed Run in Claude, when, and when the result PR's first commit landed, so estimates can be compared with real run times)

## Build steps

Build one step at a time, each as a PR that leaves the app running.

### Step 1: Strip it down

Delete the checks, worker, relay, webhooks, locks, forms, plan import, review packet and profiles. Start a clean schema. Rewrite this plan and `CLAUDE.md`.

Done when: sign-in, the admin page and an empty board work, and the remaining tests pass.

### Step 2: The hand-off template and the coordinator's instructions

Write the workspace templates in `templates/workspace/`: `CLAUDE.md` with the rules every run follows, `COORDINATOR.md` telling the owner's Claude how to split work, when to do it itself, how to write and commit a hand-off, how to read results back and how the approval setting works, and an example hand-off. Add a parser for hand-offs and results, with tests. (Built 2026-12-05.)

Done when: a hand-off written from the template parses, and a malformed one gives a clear error.

### Step 3: The board

The admin connects a workspace repo and names its coordinator. The board reads `handoffs/` from each repo and lists hand-offs by project, with kind, band and status: open, waiting (its After hand-offs aren't back), started (hidden from others), returned (a PR whose body starts with `Hand-off: <id>` is open), or done (that PR is merged). A filter picks Light, Medium or Heavy.

Done when: hand-offs committed to a test workspace repo show on the board with the right status.

Built 2026-12-05. Status rules are in `src/lib/board.ts`: a merged result PR means done, an open one means returned, a start in the last 24 hours means started, an After hand-off that isn't merged means waiting, and anything else is open. A result PR closed without merging reopens the hand-off. Ids starting `000-` are examples and are skipped. Hand-offs that don't parse show their problems to the coordinator and admins only. The GitHub App now also needs `pull_requests: read` to list result PRs. Checked locally against a faked GitHub; the check against a real repo happens in step 5.

### Step 4: Run in Claude

One button opens Claude Code on the web with the workspace repo and the one-line prompt. The site records who pressed it and hides the hand-off from everyone else. It comes back after 24 hours without a result PR.

Done when: pressing the button opens a working session with `/handoff <id>` filled in, and a second account no longer sees that hand-off.

Built 2026-12-05 (`src/lib/starts.ts`). Pressing Run in Claude checks fresh on GitHub that the person has write access to the workspace repo (their Claude must push the result), re-reads the hand-off's status, records the start with the hand-off's estimate and model, and redirects to `claude.ai/code?prompt=/handoff-<model> <id>&repositories=<workspace>,<Repos>`. Starts on one workspace are serialized with a row lock, so two clicks can't both win. The starter can open the link again without a second start. The board notes when each started run's result PR first appears (`starts.result_at`). Checked locally with a faked GitHub and three accounts: the first account was sent to the right link, and the second no longer saw the hand-off.

### Step 5: End-to-end run

Hakim runs a coordinator on a small real project in `PromptIn-test`. It posts at least three hand-offs (one research, one code, one document). A second account runs them. The board shows each as returned, and the coordinator reads the results and posts a follow-up.

It must also confirm that `/handoff-haiku` really runs on Haiku in a web session opened from the link (check `/status`). The docs say a skill's model can be ignored in auto mode, so this is the riskiest assumption in the plan. If it fails, fall back to telling the coworker which model to pick on the board.

Done when: that whole loop works without anyone editing the database or a hand-off by hand, and the model check is recorded in this plan.

Prototype run, 2026-12-05, on `PromptIn-test/pitch-in-sample-site` (an invented bakery site). The coordinator posted four hand-offs: 001 research (Sonnet), 002 menu page (Haiku, with hidden checks), 003 printable price list (Haiku), and 004 order form (Sonnet, After 001). Coworker runs were simulated: separate Claude runs on the model each hand-off names, each given only the repo and the skill text. All four opened result PRs in one to two minutes, with RESULT.md in the right shape. The coordinator checked them by the rules in COORDINATOR.md. The hidden checks passed 6 of 6 on the Haiku menu page. The price list printed on one Letter page, the pages had no sideways scroll at 375px, and the research facts were spot-checked on the provider's own page. All four were merged. Sonnet caught a duplicate id that the 001 snippet would have caused, and noted the decision. The coordinator then posted follow-ups 005 and 006.

The board ran locally (`next dev`, with `DEV_GITHUB_TOKEN` standing in for the App) against the real repo. It showed 001 to 003 done, 004 returned, 005 waiting and then open. Run in Claude sent a writer to `claude.ai/code?prompt=/handoff 006-accessibility-pass&repositories=PromptIn-test/pitch-in-sample-site`, and 006 then disappeared for the other account. An account without write access was refused with a clear message.

Still open: one run from a real second account in a real web session, and the `/status` check that `/handoff-haiku` runs on Haiku there. The simulated runs set the model directly, so they don't prove that.

### Cost rules from the head-to-head test (2026-12-05)

A test on a small site found that handing off every piece matched one Opus session on quality but cost the owner about 1.9 times as much. Every session pays about 50k tokens to start, and the coordinator paid twice: once to plan and once for an Opus review that read everything. The templates now say:
- Hand off only Medium and Heavy work, expected to cost at least five times what writing and checking the hand-off costs. Do Light work in the coordinator's session or bundle it.
- Review by script: run the Done when checks and the hidden checks, and read code only where one fails. Work that needs judgement gets a Sonnet review hand-off.
- Each workspace has a `FACTS.md` (decisions, interfaces and data shapes, conventions). Hand-offs stay short and point to its sections. A 142-word packet scored the same on Haiku as a 774-word one.
- Every hand-off gives the exact interface and output shape. A run without it scored 0 of 17.
- Runs use no messaging or chat tools.

The test workspace `PromptIn-test/pitch-in-sample-site` still uses the older `context/decisions.md` layout.

## Later

- A board connector, so the coordinator can post and read through tools instead of git
- Webhooks for instant status
- An Approve button on the board
- Private projects
- Better estimates from the run times in RESULT.md
