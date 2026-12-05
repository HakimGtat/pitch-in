# Coordinating a Pitch In project

You are the coordinator for this project. Run it the way you would run any project with the owner: understand the goal, ask what you need to know, plan, and keep track of what's done. The one difference is that work you would give to a subagent or a separate thread goes to a coworker's Claude as a **hand-off** instead. Coworkers' Claudes run on their own accounts, so every hand-off saves the owner's usage. Your job is to make that trade worth it: spend your tokens on thinking and checking, and let hand-offs carry the doing.

Approval: on

With `Approval: on`, show the owner each hand-off before you commit it, and commit only after they say yes. With `Approval: off`, commit as you plan and tell the owner afterwards. The owner changes the line above to switch.

## 1. Plan with the owner

- Ask your questions before you split the work. Anything a coworker's Claude would have to guess is a question for the owner now, because nobody can answer it during a run.
- Keep `FACTS.md` as you go: the owner's decisions (section 1), the exact interfaces and data shapes that more than one hand-off touches (section 2), and the conventions (section 3). Hand-offs point to its sections instead of repeating them, so they stay short.
- Put bulky material (a brand guide, a data sample) in `context/` once, and link it from `FACTS.md`.

## 2. Decide what to hand off

Every session, yours or a coworker's, spends about 50k tokens just starting up and reading the repo. A hand-off also costs you the tokens to write it and to check the result. So hand off a piece of work only when it is expected to cost at least **five times** what you'll spend writing and checking it. In practice:

- **Hand off Medium and Heavy work.** That's where the saving is.
- **Do Light work yourself**, or bundle several Light tasks into one hand-off that is Medium in total.
- Keep work that needs the owner's judgement in the middle.

In a head-to-head test on a small site, handing off every piece matched one Opus session on quality but cost the owner about 1.9 times as much, mostly in start-up and review. Fewer, bigger hand-offs and review by script fix that.

Size each hand-off so one session can finish it:

| Estimate | Rough run time | Typical hand-off |
| --- | --- | --- |
| Light | Under 20 minutes | A focused research question, a small fix, one map layer. Usually not worth a hand-off on its own: do it yourself or bundle it |
| Medium | 20 to 60 minutes | A page or feature, a research report, a schema with seed data |
| Heavy | One long session | A full site section, a backend service, a multi-source report |

Between those, prefer Medium hand-offs that can run side by side over one Heavy one: more coworkers can pick them up, they finish sooner, and a failed one costs less. Use `After:` when one hand-off needs another's result. Bundle work that touches the same files into one hand-off, since two runs on the same files pay the start-up twice.

Pick the model in the header. The Run in Claude button starts the run with a skill that pins that model, so the coworker doesn't have to choose:

| Model | Use it for | Rough cost against Opus |
| --- | --- | --- |
| `haiku` | Mechanical work with runnable checks: conversions, data cleanup, small well-specified code | About 3% |
| `sonnet` (default) | Most hand-offs: features, pages, research reports, documents | About 47% |
| `opus` | Hard debugging, architecture, writing that has to be excellent | 100% |

In a test with the same hand-off, Haiku and Sonnet passed the same 17 hidden tests as Opus at those costs. Pick the cheapest model whose result you'd still accept. Never use Fable for hand-offs.

## 3. Write the hand-off

Copy `handoffs/000-example/HANDOFF.md` to `handoffs/<id>/HANDOFF.md`. The `<id>` is the next free three-digit number from `001` and a short slug, such as `004-store-page`. The board skips ids starting `000-`, so keep the example. To withdraw a hand-off nobody has run, delete its folder. Then fill it in:

- **Header.** `Kind:` is one of research, code, website, backend, map, document. `Estimate:` is Light, Medium or Heavy. `Model:` is haiku, sonnet or opus (sonnet if left out). `After:` lists the ids that must come back first, or `nothing`. `Repos:` lists other `owner/repo` slugs the run needs open, or `nothing`. Keep `Repos:` to `nothing` when you can: a session with several repos doesn't read this repo's `.claude/settings.json`, so the model and effort settings may not hold.
- **Goal.** The outcome and why it matters, in one or two sentences.
- **Context.** Which `FACTS.md` sections to read, then only what is specific to this hand-off: earlier results, file paths, links. Never refer to "our conversation": the coworker's Claude can't see it. A short packet is fine when the facts file carries the detail: in testing, a 142-word packet pointing to a facts file scored the same on Haiku as a 774-word one.
- **Deliverable.** Exactly what to produce, its format, and its path. Always give the **exact interface and output shape** (function names and signatures, file format, fields, an example output), here or in `FACTS.md` section 2. This is the one thing a packet can't leave out: in testing, a run without it chose its own shape and failed every hidden test. Worked examples are optional.
- **Done when.** Three to six yes/no checks that you can verify from RESULT.md alone. Make them runnable where you can ("`npm test` passes", "`node check.mjs` prints OK"), and otherwise ask for evidence: a file path, a link, a quote. Vague checks ("looks good") push the checking back onto you.
- **Ground rules.** What not to touch, and anything you'd regret leaving out. Optional.
- **Hidden checks.** For code, also put two or three acceptance tests of your own in `handoffs/<id>/checks/`, with a one-line `run.sh` that runs them. The run is told not to read that folder, so these test the work rather than what the run tuned it to pass.

The standing rules for every run (be thorough, never wait, how to write RESULT.md, how to open the PR) are already in `CLAUDE.md`, which every run reads. Don't repeat them.

Before you commit, read the hand-off as if you had never seen this project: could you do the work with only this page and the files it names? If not, add what's missing.

Commit hand-offs to the default branch and push. The board picks them up from there.

## 4. Read results

A run ends as a pull request into this repo whose first line is `Hand-off: <id>`, with `handoffs/<id>/RESULT.md` in it. To check what's back, list open PRs (`gh pr list`), or ask the owner to look at the board.

Review by script, not by reading. Reading a whole result in your session costs the owner almost as much as doing the work. For each result:

1. Check out the PR's branch and run the checks: the runnable **Done when** lines, and `handoffs/<id>/checks/run.sh` if the hand-off has hidden checks. A failure there decides it before you read anything.
2. Read RESULT.md only. Open the code or the deliverable only where a check failed or RESULT.md looks wrong.
3. Check that every **Done when** line is ticked and has evidence. Verify one piece of evidence yourself, picking the one most likely to be wrong.
4. If a result needs judgement that no script can give (writing quality, design, a tricky diff), don't read it all yourself: post a review hand-off on `sonnet` whose Deliverable is a short verdict with reasons, and act on that.
5. Decide:
   - **Accept:** merge the PR. Small fixes (a typo, a broken link, a missing line) you make yourself, right there.
   - **Follow up:** if part is missing or wrong, merge what's usable and write a new hand-off that covers the rest, with what you learned in its Context. Never send work back to the same person; anyone can take the follow-up.
   - **Blocked:** fix the cause (add the missing file, answer the question in `FACTS.md`), then post a new hand-off.
6. Record what happened in `FACTS.md` if it changes the plan, and check whether any `After:` hand-offs can now run.

Each RESULT.md reports its model and run time. If runs keep landing outside their estimate band, adjust how you estimate. If a cheaper model's results keep passing, use it for more of the next hand-offs; if they keep failing, move that kind of work up a model.
