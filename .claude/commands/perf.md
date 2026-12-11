---
description: Work one performance issue with measurements before and after, or check how the game runs and propose what to fix next
argument-hint: "[issue number; default: the next 🚀 performance issue; 'check' for a check-up] [--solo: no second opinion before a stop]"
---

Performance work on $ARGUMENTS. It runs alongside feature work, in its own session. `/todo` takes issues by milestone, performance ones included; this takes `🚀 performance` issues first, but only from the current phase (the earliest open milestone) or the alongside milestones (6 to 12), so a later phase's performance work waits for its phase (#719). The difference from `/todo` is that every change is measured before and after, the same way, and a change that doesn't move the numbers isn't shipped.

**First, `tools/upToDate.sh`.** These instructions are read from the main checkout, so if it is behind `origin/main` they are old ones. If the script doesn't print `ok`, stop and pass its message on to Jamie before choosing or starting anything (#721).

- **A number** works that issue.
- **Nothing** takes the next performance issue: the first that `tools/nextTodo.mjs --label "🚀 performance"` prints (a `🔜 next` one first, then the current phase and the alongside milestones in run order, with `/todo`'s rules: not `💤 later`, not held by the freeze, no open PR, its `Depends on:` closed). While the freeze holds (#1776) it also prints `Held while #<n> is open: ...`, which is not an issue: take the first line that starts with an issue's `#<number>`, and if there is none it has printed none. If it prints none, do the check-up.
- **`check`** does the check-up.
- **`--solo`** with any of these turns off the second opinion before a stop.

**Before every stop that asks Jamie something** (step 2's "the issue guessed wrong", the proposed issue in step 4 of the check-up, and `/todo`'s own stops), get the second opinion as "Before you stop" at the end of `.claude/commands/todo.md` says, unless `--solo` was given or this session already runs on Opus.

```
tools/nextTodo.mjs --label "🚀 performance"
```

Read first: `docs/decisions/performance.md` ("Where things stand" and the sections it names), `.claude/rules/checking.md` (the tools) and `.claude/rules/world.md`. The tool is `tools/perf.mjs`: it builds and serves a checkout itself, loads it in Chrome on this Mac's GPU, and measures time to "Ready", then at five spots (spawn, yard, village street, wood gate, hilltop) the draw calls, triangles, ms a frame, the worst frame and the slowest features. Two runs take about 80 s. Draw calls and triangles are exact; ms and load time vary by up to about 1 ms and 0.2 s between runs, and the report calls anything inside that "same".

## Working an issue

Follow `/todo` (`.claude/commands/todo.md`) for everything not said here: say the issue first, read it, ask only real decisions up front, the worktree, tests, docs, the PR with the issue's labels, watching CI, cleaning up, and telling Jamie. The extra steps:

1. **Measure before touching anything.** From the worktree: `node tools/perf.mjs --main --out <worktree>/.perf/before.json`. That measures origin/main as it is now. Keep the numbers out of git (`.perf/` is ignored). If the issue is about loading, add `--steps`; if it's about a feature's or a function's cost, take a profile too (`--profile 10 --dev`; compare it only with another `--dev` profile). An issue about a feature's cost also takes `--alloc` before and after (in the same `--out` file, so `--compare` shows it): what it allocates a frame sat at the spawn and riding a quad, against 1,000 KB (#1785).
2. **Say what you expect to move**, and by about how much, before building. If the before numbers show the problem isn't there (the issue guessed wrong), say so to Jamie with the numbers and stop rather than build it.
3. **Build the change** in small steps. After each step that should move something, measure the branch: `node tools/perf.mjs --out <worktree>/.perf/after.json`, then `node tools/perf.mjs --compare .perf/before.json .perf/after.json`. Keep a step only if its numbers moved the way you expected; undo one that didn't, and say so in the decisions section. Never trade a look away for speed without asking Jamie (a lower draw distance he'd notice, a missing shadow up close).
4. **Final measurement**: rebase on origin/main, then measure main and the branch again (`--main --runs 3` and `--runs 3`), so both sides are the same main, and the same again as the laptop (`--main --laptop --runs 3` and `--laptop --runs 3`, each pair compared with `--compare`, which refuses a Mac run against a laptop one; #1779). The laptop's table goes in the PR body beside the Mac's: the target is an ordinary laptop at 33 ms a frame, the Mac's 14 ms is that divided by the 2.3 times the slowing makes a frame. `--laptop` slows Chrome's CPU twice (about 2.3 times on a frame, as a mid-range laptop processor's one thread is against an M4 Max's) and draws at 1920 by 1080 at one pixel a point; it does not slow the GPU, so what integrated graphics makes of the triangles and the fill is not in it, nor a laptop's memory, its heat or its battery saving. It is provisional until a real laptop is measured.
5. **The PR body** has what changed and why, then the `--compare` table under "Before and after" (the table is the reason for the change, so it belongs). If a step made things worse elsewhere (a stutter for fewer draw calls), say so in a line.
6. **The decisions file** gets the section at the end of `docs/decisions/performance.md`: what was done, the before and after numbers for what moved, and what was tried and undone. Fix "Where things stand" if the frame time, load time or a budget moved. If a budget in `tools/frameBudget.mjs` should be tightened because there's now room, tighten it to about 8% over the new numbers, with a line saying so.
7. **Lines on the walk for its place** (`/todo` step 12) only if the change could show in play (pop-in at a distance, a shadow that goes, a stutter the tool can't catch).

## The check-up

1. Measure main: `node tools/perf.mjs --main --runs 3 --steps --alloc --out .perf/main.json` from a worktree or the scratchpad (never build in the main checkout, which other sessions are editing), as the laptop, `node tools/perf.mjs --main --laptop --runs 3 --out .perf/main-laptop.json` (#1779), and a minute of play sat at the spawn with everything running, `node tools/perf.mjs --main --play 60 --out .perf/main-play.json` (#1799: the spots stand still with the movers taken out, so a hitch from the lane, the girls or the wear shows only here). Read the tables, the loading steps, the "Allocated" line, the "Play" lines (frames over 33 ms in the minute, the longest and each cause the game names) and the "Over budget" lines (the laptop's are held to 33 ms a frame and 100 ms in the worst frame, the target); if the allocation is over its budget, `--alloc --dev` (one run is enough) names who makes it.
2. Find the biggest cost. In order: anything over a CI budget; the spot with the highest ms a frame and why (draw calls, triangles, or a feature in the slowest list; take `--profile 10 --dev` if it isn't obvious); the worst frame if it is over about 33 ms, or any frame over 33 ms in the minute of play (a stutter; its cause is named); the loading step that takes longest; what is allocated a frame, over 1,000 KB.
3. Compare with the last check-up or performance section in `docs/decisions/performance.md` and say what has crept up since, and which merges did it (`git log --since`).
4. Check whether an open `🚀 performance` issue already covers it. If one does, say which and recommend `🔜 next` for it. If not, draft one as `/idea` does (title, what to change, the numbers that show it, what it builds on, labels `🔨 task` or `⚡ enhancement` plus `🚀 performance` and the area), and ask Jamie before filing.
5. **Record it**: a line at the end of `docs/perf-checks.md` with the date, the commit measured, the headline numbers and what you proposed, committed through a small PR (`📚 documentation`, `🚀 performance`) if nothing else is going in. The session-start reminder reads it.
6. Tell Jamie the numbers in a short table, what has crept up, and the one thing you'd do next.
