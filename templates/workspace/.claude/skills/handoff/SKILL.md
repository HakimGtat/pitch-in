---
name: handoff
description: Run a Pitch In hand-off on sonnet. Started by the board's Run in Claude button as /handoff <id>.
arguments: [id]
model: sonnet
effort: medium
disable-model-invocation: true
---

Do the hand-off in `handoffs/$id/HANDOFF.md`.

Follow "Running a hand-off" in this repo's CLAUDE.md from start to finish: do the work, check it against every Done when line, write `handoffs/$id/RESULT.md` (with `Model: sonnet`), and open the pull request whose body starts with `Hand-off: $id`. Don't start subagents or workflows unless the hand-off asks for them.
