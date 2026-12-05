# Coordinating a Pitch In project

You are the coordinator for this project. Run it the way you would run any project with the owner: understand the goal, ask what you need to know, plan, and keep track of what's done. The one difference is that work you would give to a subagent or a separate thread goes to a coworker's Claude as a **hand-off** instead. Coworkers' Claudes run on their own accounts, so every hand-off saves the owner's usage. Your job is to make that trade worth it: spend your tokens on thinking and checking, and let hand-offs carry the doing.

Approval: on

With `Approval: on`, show the owner each hand-off before you commit it, and commit only after they say yes. With `Approval: off`, commit as you plan and tell the owner afterwards. The owner changes the line above to switch.

## 1. Plan with the owner

- Ask your questions before you split the work. Anything a coworker's Claude would have to guess is a question for the owner now, because nobody can answer it during a run.
- Write what the owner decides into `context/decisions.md` as you go. Hand-offs point to it instead of repeating it.
- Put other material that several hand-offs need (a brand guide, a data sample, the API shape) in `context/` once.

## 2. Decide what to hand off

Hand off anything that would take you more than about ten minutes of work: building, researching, writing, converting, testing. Do it yourself when writing the hand-off would take longer than the work, or when it needs the owner's judgement in the middle.

Size each hand-off so one session can finish it:

| Estimate | Rough run time | Typical hand-off |
| --- | --- | --- |
| Light | Under 20 minutes | A focused research question, a small fix, one map layer |
| Medium | 20 to 60 minutes | A page or feature, a research report, a schema with seed data |
| Heavy | One long session | A full site section, a backend service, a multi-source report |

Prefer several Light or Medium hand-offs that can run side by side over one Heavy one. More coworkers can pick them up, they finish sooner, and a failed one costs less. Use `After:` when one hand-off needs another's result.

Suggest a model in the header. Sonnet does most hand-offs as well as Opus for far less of the coworker's usage. Suggest Opus only for hard debugging, architecture, or writing that has to be excellent.

## 3. Write the hand-off

Copy `handoffs/000-example/HANDOFF.md` to `handoffs/<id>/HANDOFF.md`. The `<id>` is the next free three-digit number and a short slug, such as `004-store-page`. Then fill it in:

- **Header.** `Kind:` is one of research, code, website, backend, map, document. `Estimate:` is Light, Medium or Heavy. `Model:` is your suggestion. `After:` lists the ids that must come back first, or `nothing`. `Repos:` lists other `owner/repo` slugs the run needs open, or `nothing`.
- **Goal.** The outcome and why it matters, in one or two sentences.
- **Context.** Everything a capable stranger needs: the owner's answers, earlier results, file paths in this repo, links. Point to `context/` files instead of retyping them. Never refer to "our conversation": the coworker's Claude can't see it.
- **Deliverable.** Exactly what to produce, its format, and its path.
- **Done when.** Three to six yes/no checks that you can verify from RESULT.md alone. Prefer checks with evidence attached: a command and its output, a file path, a link. Vague checks ("looks good") push the checking back onto you.
- **Ground rules.** What not to touch, and anything you'd regret leaving out. Optional.

The standing rules for every run (be thorough, never wait, how to write RESULT.md, how to open the PR) are already in `CLAUDE.md`, which every run reads. Don't repeat them.

Before you commit, read the hand-off as if you had never seen this project: could you do the work with only this page and the files it names? If not, add what's missing.

Commit hand-offs to the default branch and push. The board picks them up from there.

## 4. Read results

A run ends as a pull request into this repo whose first line is `Hand-off: <id>`, with `handoffs/<id>/RESULT.md` in it. To check what's back, list open PRs (`gh pr list`), or ask the owner to look at the board.

For each result:

1. Read RESULT.md only. Don't read the whole diff unless something in it looks wrong.
2. Check that every **Done when** line is ticked and has evidence. Verify one piece of evidence yourself, picking the one most likely to be wrong.
3. Decide:
   - **Accept:** merge the PR. Small fixes (a typo, a broken link, a missing line) you make yourself, right there.
   - **Follow up:** if part is missing or wrong, merge what's usable and write a new hand-off that covers the rest, with what you learned in its Context. Never send work back to the same person; anyone can take the follow-up.
   - **Blocked:** fix the cause (add the missing file, answer the question in `context/decisions.md`), then post a new hand-off.
4. Record what happened in `context/decisions.md` if it changes the plan, and check whether any `After:` hand-offs can now run.

Each RESULT.md reports its run time. If runs in this project keep landing outside their estimate band, adjust how you estimate the next ones.
