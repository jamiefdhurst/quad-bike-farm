---
description: Work one cohesion issue, or check what has drifted from the game's rules since the last tidy and fix or file it
argument-hint: "[issue number; default: the next 🧩 cohesion issue; 'check' for a check-up] [--solo: no second opinion before a stop]"
---

Cohesion work on $ARGUMENTS: keeping the game pulled together, so it has one way to use things, one look, one name for each thing and one level of detail. It runs alongside feature work, in its own session. `/todo` takes issues by milestone, cohesion ones included; this takes `🧩 cohesion` issues first, but only from the current phase (the earliest open milestone) or the alongside milestones (6 to 12), so a later phase's cohesion pass waits for its phase (#719).

**First, `tools/upToDate.sh`.** These instructions are read from the main checkout, so if it is behind `origin/main` they are old ones. It pulls the checkout itself, fast-forward only, and prints `ok` (Jamie, 26 December 2026: "Don't ask me from now on, just do it"). If it pulled anything, read this file again before going on. Only if it prints something other than `ok` (the checkout won't fast-forward) stop and pass its message on to Jamie before choosing or starting anything (#721). Then `node tools/strays.mjs --stop` (#2161): it stops the Chrome crash reporters left by worktrees that have gone and prints `strays:` with how many are left, by folder. If it exits 1, more than 20 are left: pass its warning on to Jamie in your report, and carry on.

- **A number** works that issue.
- **Nothing** takes the next cohesion issue: the first that `tools/nextTodo.mjs --label "🧩 cohesion"` prints (a `🔜 next` one first, then the current phase and the alongside milestones in run order, with `/todo`'s rules: not `💤 later`, not held by the freeze, no open PR, its `Depends on:` closed). While the freeze holds (#1776) it also prints `Held while #<n> is open: ...`, which is not an issue: take the first line that starts with an issue's `#<number>`, and if there is none it has printed none. If it prints none, do the check-up.
- **`check`** does the check-up.
- **`--solo`** with any of these turns off the second opinion before a stop.

**Before every stop that asks Jamie something** (the audit list in step 1, the proposed issues in step 4 of the check-up, and `/todo`'s own stops), get the second opinion as "Before you stop" at the end of `.claude/commands/todo.md` says, unless `--solo` was given or this session already runs on Opus.

```
tools/nextTodo.mjs --label "🧩 cohesion"
```

The rules are the yardstick; read them all first: `.claude/rules/controls.md` (keys, prompts, feedback, names), `.claude/rules/interface.md` (tokens, the close-up frame, messages), `.claude/rules/debug-panel.md` (four tabs, the console mirroring them), `.claude/rules/looks.md` (detail, light, size), `docs/glossary.md`, and "Where things stand" in `docs/decisions/process.md`.

## Working an issue

Follow `/todo` (`.claude/commands/todo.md`) for everything not said here. The extra steps:

1. **Audit before moving anything.** List what breaks the rule, where, and what it becomes, as a comment on the issue that starts "Counted:", with the `Every:` line that counts it over the whole of `src` in the issue's body where a pattern can (#2011). When it changes what Jamie presses, sees or reads in play (a key, a prompt, a screen's behaviour, a name), stop and ask him to approve the list; a code or panel tidy that doesn't change play can go ahead.
2. **Move the outliers** in small commits, each saying what changed for the player.
3. **Add the test that keeps it there**, as the issue says. A cohesion fix without a test that fails on the next drift is half done.
4. **Update the rule** to what was built, and the FAQ, `docs/game.md`, `src/hud/controls.ts` and the glossary wherever a key, a name or a behaviour changed.
5. **Lines on the walk for its place** (`/todo` step 12) for anything Jamie should feel in play (new keys, a screen that behaves differently).

## The check-up

1. **Since when.** The last tidy is the last line of `docs/tidy.md` (a date and a commit). Read `git log --oneline <commit>..origin/main` and the diff's file list.
2. **Measure the code's shape** (#1884), in the worktree on `origin/main`: `node tools/codeHealth.mjs --compare docs/code-health.json` says what moved since the last check, worst first, and `node tools/codeHealth.mjs` prints the whole table (the folders, the classes over 1,000 lines, the cycles and loose ends, the folders' imports of each other, and what git says changes most). Its headline numbers go in this check's line (step 6): `src` lines, `game.ts` lines, `load()` lines, the `guard.run` lines in `frame()`, the fields on `Game`, the import cycles, the imports up the layers and the median files a pull request changes. Draft an issue (step 5, `🧩 cohesion` and the area it is in) for whatever moved the wrong way most, by its share of what it was: what grew, where, and what would take it back. Anything that fell below its ceiling (`CEILINGS` in `tools/codeHealth.mjs`) has its ceiling lowered to match in this check's PR (step 4).
3. **Look for drift** in what changed, against each rule:
   - new or changed key bindings (`src/core/input.ts`, `game.ts`'s key handling) against `controls.md`; an interactable with no prompt, or no sound or visible change;
   - new top-level folders or loose buttons in the debug panel or console, buttons in the wrong tab, actions written as flags;
   - colours, fonts or sizes written loose in a stylesheet; a close-up screen not using the frame; new toasts against the message rule;
   - names in prompts, toasts, the girls' lines, the FAQ and the console against `docs/glossary.md`, and new things with no entry;
   - new visible things against `looks.md` (bare blocks, unlit materials, wrong sizes);
   - **the layout against the plan**: compare `src/world/layout.ts` with `docs/farm-plan.md`: every place on the plan is where it says (the farmstead's buildings within about 80 m of the yard, each field's landmark, each job on its own field), nothing in the world is on no place in the plan, and the plan's tables still name what is built. List what has drifted; fix the plan or the layout, whichever is wrong, as a small PR, and file the rest;
   - **docs that no longer match**: for each player-facing commit since the last tidy, does the FAQ (`src/faq/sections/`), `docs/game.md` and `src/hud/controls.ts` say what the game now does?
4. **Fix the small drift** (a stray button, a loose colour, a wrong name, a missing FAQ line, a missing prompt) in one PR from a worktree, labelled `🔨 task` and `🧩 cohesion`, as `/todo` does.
5. **Propose issues for the rest**, as `/idea` does (labels `🧩 cohesion` and the area), with the one from step 2 for the code's shape, and ask Jamie before filing; file each yes with `node tools/fileIssue.mjs <draft>`, which lints it first (#1848).
6. **Record it.** Add a line to the end of `docs/tidy.md`: the date, the commit you checked up to, in a few words what was fixed and filed, and the code's headline numbers from step 2. Write `node tools/codeHealth.mjs --json > docs/code-health.json`, so the next check compares with this one. Both go in the same PR.
7. Tell Jamie in a few lines: what had drifted, what the code's numbers did, what you fixed, what you propose.
