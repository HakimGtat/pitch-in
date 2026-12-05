---
name: handoff-opus
description: Run a Pitch In hand-off on opus. Started by the board's Run in Claude button as /handoff-opus <id>.
arguments: [id]
model: opus
effort: high
disable-model-invocation: true
---

Do the hand-off in `handoffs/$id/HANDOFF.md`.

Follow "Running a hand-off" in this repo's CLAUDE.md from start to finish: do the work, check it against every Done when line, write `handoffs/$id/RESULT.md` (with `Model: opus`), and open the pull request whose body starts with `Hand-off: $id`. Don't start subagents or workflows unless the hand-off asks for them.
