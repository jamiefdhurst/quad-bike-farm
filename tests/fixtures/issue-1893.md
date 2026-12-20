Nothing in the game is dealt by `Math.random`. Every random number comes from a named stream off today's seed or the farm's seed, and the seeds are shown in the debug panel, the console and every report, with a link that starts the same game again.

Why: `Math.random` is written 616 times in 217 files of `src` (404 calls, and 195 places where it is the default for a `random` nobody is made to pass), against 158 uses of the seeded `createRandom`; 111 of those files are in `src/npc`. The seed is printed once to the browser's console and shown nowhere else. So `?seed=` repeats the layout and little after it, and what a girl did in a game that went wrong cannot be had again. Jamie, 14 December 2026: "is there a way for us to ensure things are always tied to the game's seed? And we can make it visible in the debug menu or somewhere so we can easily make things reproducible?" The game already deals 116 streams by hand as `seed ^ 0x…`, 90 of them in `src/game.js`, each a magic number.

Depends on: #1883

## Where it fits

Not placed: how the game deals chance (`src/core/random.js`, `src/game.js`, every module that takes a `random`). An old farm's save still loads; what a seed deals changes once, as each stream gets its name.

## What it does not do

A seed gives the same farm, day and weather, and the same choices for the same play. It is not a replay: the features step by the frame's own time, so two plays of one seed part as soon as their frames differ. Playing a session back needs its inputs recorded as well.

## Progress

Worked in parts, one pull request each. `/todo` takes this issue again until every box is ticked; the last pull request says "Closes".

## What to do

- [ ] `src/core/random.js` gains named streams: a stream is made from a seed and a name, the same name always giving the same sequence, and a new stream never moving another's numbers; tested
- [ ] The game holds two sets, the day's and the farm's, and the 116 `seed ^ 0x…` streams become named ones from them; `tests/layoutSame.test.js` and the saves' tests still pass, with any fixture that moves said in the pull request
- [ ] The debug panel shows the day's seed, the farm's seed and the day number at the top, with a button that copies a link starting the same game; the console prints the same three; `.claude/rules/debug-panel.md` followed
- [ ] The seeds go in the frame report, the play log's notes and the first line the frame guard logs for an error, so every report of something wrong names the game it happened in
- [ ] `src/npc`: every module's `random` is passed in from a named stream and none defaults to `Math.random`, in as many pull requests as it takes, each taking its files off the lint's list
- [ ] `src/world`, `src/vehicle`, `src/items`, `src/workshop`, `src/farm` and `src/effects`, the same way
- [ ] `src/audio`, the same way; the engine's worklet, which runs on its own thread, is seeded once when it starts
- [ ] The smoke test's load part loads one seed twice and compares what was dealt: the fleet, where things stand, the weather, the girls' clothes and their first choices
- [ ] `CLAUDE.md`, "Code": chance comes from a named stream, never `Math.random`; the FAQ says how to have the same game again
- [ ] A section at the end of `docs/decisions/process.md`: the streams' shape, what moved when they were named, and what a seed does and does not repeat

## Done when

- The streams' test passes: the same seed and name give the same numbers, and adding a stream changes no other (test).
- `grep -rn "Math.random" src` finds it only in `src/core/random.js`, where a new game's seed is made (command).
- The smoke test's load part passes with the two loads of one seed dealing the same (command: `node tools/certify.mjs`).
- The panel's seed line and its link start the same farm and day in a new tab (by eye).

