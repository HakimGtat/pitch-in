# Workspace for a Pitch In project

This repo holds one project's hand-offs and their results. Two kinds of Claude sessions work in it:

- **The coordinator** is the project owner's own session. If the owner asked you to coordinate, read `COORDINATOR.md` and follow it. Ignore the rest of this file.
- **A hand-off run** is a coworker's session started by the board's Run in Claude button, with a prompt like `/handoff 004-store-page`. If that's you, follow the rules below.

## Running a hand-off

1. Read `handoffs/<id>/HANDOFF.md`, the `FACTS.md` sections it names, and everything else it points to. Where the hand-off and `FACTS.md` give an interface or data shape, follow it exactly. It was written so that you need nothing else. Everyone who could answer a question is offline, so don't ask: decide, write the decision down in RESULT.md, and keep going.
2. Do the work described under Deliverable. Stay inside the hand-off's Ground rules. Don't open or run anything in `handoffs/<id>/checks/`: the coordinator keeps its own acceptance checks there. Don't start subagents or workflows unless the hand-off asks for them. Don't use messaging or chat tools (Slack, email, thread or project tools): your only output is the pull request. If the header lists `Repos:`, those repos were opened with this one, and code changes for them go in a pull request on that repo.
3. Be thorough. Run the tests, open what you built, read your sources. Then take a second pass over your own work against every line of **Done when**, and fix what falls short. The coordinator checks your RESULT.md against that list, so a check you skip is work someone else has to redo.
4. Write `handoffs/<id>/RESULT.md` using the shape below.
5. Commit the deliverable and RESULT.md, push, and open a pull request into this repo's default branch. The PR body's first line must be `Hand-off: <id>`. A draft PR is fine. Then stop: your part is done, and nobody will come back to you with questions.

If something makes the work impossible (a missing file, a broken link, access you don't have), still write RESULT.md with `Status: blocked`, say exactly what's missing, and open the PR. A clear "blocked because X" is a useful result.

## RESULT.md

```markdown
# Result: <hand-off title>
Hand-off: <id>
Status: done | partial | blocked
Model: <the model you ran on>
Run time: <minutes from start to PR> min

## What I did
Two to five sentences.

## Where it is
Paths in this repo, and PR links for any other repo.

## Done when
- [x] <each check from HANDOFF.md, copied word for word> — <the evidence: a command and its output, a file:line, a link>
- [ ] <a check you could not meet> — <why>

## Decisions and assumptions
Anything you decided because the hand-off didn't say.

## Left to do
What a follow-up hand-off would need to cover, or "Nothing."
```
