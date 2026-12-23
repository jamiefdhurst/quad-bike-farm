# The checks

What tells you a change hasn't broken anything, from the quickest to the slowest, and the tools that run the to-do list. `.claude/rules/checking.md` has the detail and the rules for each.

```mermaid
flowchart LR
  edit[a change] --> related[npx vitest related<br/>while building]
  related --> certify[tools/certify.mjs<br/>lint, type check, npm test, build, smoke, frame]
  certify --> push[push and post the certificate]
  push --> ci[CI: Changes, then Unit and Smoke<br/>where not certified]
  ci --> merge[merge, and a release]
```

## The unit tests: `tests/`

Vitest, about 900 files, `npm test`. Each file runs in its own worker on every core, about 25 s in all. While building, `npx vitest related --run <changed files>` runs only the tests that import what you changed.

They test the pure modules directly: most of the game's logic is in modules with no Three.js and no DOM (`src/npc/tea.ts`, `src/engine/engineModel.ts`, `src/world/roads.ts`), so a test builds one and asks it questions. Where code lives on a host or the game, a stand-in game stands for it: `tests/helpers/standInGame.js` makes one from a feature's `needs` and throws on anything else it reads, and `tests/villageHost.test.js` shows the pattern. Other helpers build the models in node (`tests/helpers/worldModels.js`, `tests/helpers/vehicleModels.js`), so a test can check a model has no bare blocks (`tests/bareBlocks.test.js`).

Some tests hold the whole game to a rule rather than test one module: no undefined names in `src` (`tests/undefinedNames.test.js`), no name a host asks of the game that it doesn't have (`tests/gameNames.test.js`), every feature's `needs` matching what it reads (`tests/featureList.test.js`), `src/game.ts` not growing (`tests/gameSize.test.js`), the layout not moving unannounced (`tests/layoutSame.test.js`), every tuning group having a category (`tests/tuneCategories.test.js`), no real make named outside its line (`tests/noRealMakes.test.js`), and these pages matching the code (`tests/architectureDocs.test.js`). No test makes a sound: `speechSynthesis.speak` is stubbed and the audio muted.

## The lint: `npm run lint`

`tools/lint.mjs` runs ESLint for correctness only (unused names, undefined names, unreachable code, a promise left unhandled), the import layers and cycles (`LAYERS` and `KNOWN_CYCLES` in `eslint.config.js`), `Math.random`, `Date.now` and timers refused in `src`, and a ceiling on repeated code (`.jscpd.json`). What was there before is on lists that only shrink. About 5 s.

## The type check: `npm run typecheck`

The TypeScript compiler over every `.ts` file in `src` (`tsconfig.json`), strictly and writing nothing; there is no JavaScript in `src`, and `allowJs` is off, so none can come back (#1891). The one tool src imports, the frame budget, is read through its declarations (`tools/frameBudget.d.mts`). Everywhere in `src` (every folder is on `CONVERTED` in `tools/sourceFiles.mjs`, and the files at its top) the lint also fails `any`, a type assertion and an exported function without its types, and `tests/typescriptFolders.test.js` keeps every source file TypeScript. About a second.

## The smoke test: `npm run smoke`

`tools/smoke.mjs` builds the game, opens it in headless Chrome (on the Mac's GPU outside CI, in software in CI or with `SMOKE_GL=software`, as `smokeGL` in `tools/frameBudgetRun.mjs` decides; its first line names what drew it), clears the start card and plays it, in two parts:

- **Load**: a farm loaded, the weather and time changed, and the **frame budget** measured: you stood at fixed spots, looking each way, and the draw calls and triangles counted (`tools/frameBudget.mjs`), compared with the newest merge's numbers.
- **Play**: on the dev server, the girls made to choose, the sound run silently, and every girl action, vehicle verb, prompt, ride and scene done (`tools/smokeActions.mjs`). It fails on any `console.error`, page error, NaN, error caught by the frame guard, an audio context's own error (named with what the run was doing and whether the context came back, `tools/smokeSound.mjs`), or anything built in a frame of play that should have been built ahead (`tools/builtInPlay.mjs`), and on the share of the code it reaches falling under its floor or, on the Mac, coming within a point of it (`tools/smokeCoverage.mjs`).

Because the frame guard hides an error from the player, the smoke test is the only alarm for one: a smoke failure is never a flake.

## Measuring

- `node tools/perf.mjs` builds the checkout and loads it in Chrome on the Mac's own GPU: frame time, load time, each load step (`--steps`) and what the game allocates (`--alloc`). The console's `perf` gives the same in a running game.
- `node tools/cost.mjs <name>` builds one piece of the world or one vehicle in node and counts its draw calls, triangles and materials, to measure a new thing against its issue's `Cost:` line.
- `node tools/bench.mjs` photographs one piece alone under the game's light from four sides and close up in seconds, for every round of a look, and `node tools/shot.mjs` the same in the running game once at the end, for how it sits in place (`.claude/rules/looks.md`).
- `node tools/codeHealth.mjs` measures the code's shape (folder sizes, cycles, the biggest classes, imports against the layers), kept in `docs/code-health.json` between checks.

## The certified run: `node tools/certify.mjs`

Before a push, with everything committed, `node tools/certify.mjs` runs what CI would for the branch's changes, stopping at the first step that fails: the lint and the type check, which fail in seconds, then `npm test`, and where the change can reach the game the build, the smoke test's two parts side by side as CI's two jobs are (one that fails lets the other end, #2064) and the frame: main's build and the branch's timed on the Mac's GPU as the laptop (`node tools/perf.mjs --short`), the branch held to `tools/frameCheck.mjs`, which fails it over the laptop's 33 ms where main is under or slower than main beyond the measured noise (#1899). Its unit step leaves out the test files that dress a girl when the change can't reach them, which `tools/testReach.mjs` works out from the imports (#2065). A run that fails keeps the steps that passed, so the next run on the same commit starts at the one that failed, building again first if `dist/` has changed since the build passed (#1987). Only one runs on the Mac at a time; the rest wait their turn, and every run that took one adds a line to a log that `node tools/certify.mjs log` sums up (#2064). After the push, `node tools/certify.mjs post` puts the result on the commit, so CI skips the jobs it covers.

## CI: `.github/workflows/`

`test.yml` runs on every pull request. Its `Changes` job decides what is needed (`tools/ciChanges.mjs`: prose alone needs nothing, prose a test reads or tests alone need no smoke) and runs the issue check; then `Unit 1/3` to `3/3`, `Smoke load` and `Smoke play` run side by side unless a certificate covers them, and the `Test` gate waits for them all. `version-label.yml` checks the PR has one type label, and `release.yml` releases each merge that changes what ships as `vX.Y.Z`, the bump from the labels (`tools/nextVersion.mjs`).

## The issue tools: `tools/`

The to-do list is the GitHub issues, and these tools run it:

- `tools/nextTodo.mjs`: the next eligible issue, by milestone, leaving out what is held, taken or waiting on another.
- `tools/issueLint.mjs`: fails an issue that isn't ready (questions left, too big, no **Done when**, a claim about all of something with no `Every:` line to count it, a wrong path or console line).
- `tools/fileIssue.mjs`: files a new issue, linting it first.
- `tools/issueCheck.mjs`: lists every line of an issue, posts the answers, and says whether a PR may close it; CI fails one that would close it with a line unanswered. Posting runs the commands its ticks name, and CI counts again what an `Every:` line says is gone.
- `tools/proof/`: those counts and runs, with nothing of this game's in them, so another project can take the folder (its README). `proof.config.json` says where the code is and what may be run.
- `tools/worktree.sh`: a worktree for each issue, so sessions don't work in each other's checkout.
- `tools/waitMerged.mjs`: waits for a PR to merge, or says why it didn't, giving up after 45 minutes.
- `tools/limit.mjs`: runs a command with a hard time limit, stopping it and everything it started at the limit, and any Chrome crash reporter the run left behind once it ends (#2153); `tools/certify.mjs` runs each step under it.
- `tools/strays.mjs`: counts the Chrome crash reporters left on the Mac by folder and, with `--stop`, stops those of worktrees that have gone (#2161); every command runs it at its start and `tools/certify.mjs` before each run.
- `tools/testReach.mjs`: the test files that dress a girl, and whether a change reaches them; `tools/certify.mjs` leaves them out when it doesn't.
- `tools/walkIssue.mjs`: adds what only eyes and ears can judge to the walk for its place.
- `tools/consolePath.sh`: runs a console line against the real tree, so no line is given out untried.
- `tools/reviewPack.mjs`, `tools/recheckRate.mjs` and `tools/issueCount.mjs`: a review's reading, the rechecks' rate, and what is left in each milestone.
- `tools/stepCount.mjs`: where a session's steps went, its tool calls counted from its transcript by kind, with the time after each and the context at its peak.

`.claude/commands/todo.md` is how they fit together for one issue.

## Where to start reading

- **To test a pure module:** a test beside one like it, such as `tests/tea.test.js`.
- **To test code on a host or the game:** `tests/helpers/standInGame.js` and `tests/villageHost.test.js`.
- **To find why the smoke test failed:** its output names the error and the feature; `tools/smoke.mjs` and `tools/smokeActions.mjs` say what it did.
- **To find why a frame is slow:** `perf` in the console, then `node tools/perf.mjs`.
- **To see what CI will run for a change:** `tools/ciChanges.mjs`, or `node tools/certify.mjs`.
