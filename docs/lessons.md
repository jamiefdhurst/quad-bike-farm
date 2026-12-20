# Lessons for the next game

What building this game has taught, written so the next one starts with it. Each lesson says what happened, with the numbers, why it happened, what this game is doing about it (the issue) and the rule to take to the next game. It comes from a read of the whole of `src` on 14 December 2026 (`main` at 34bda990: 238,302 lines in 1,181 files, ten weeks after the first commit) and from `docs/decisions/`, where each number's own section is.

Add to it when something is learnt the hard way. A lesson is only worth keeping with its reason and a number.

## What worked

**Rules as plain logic, with a test each.** 835 of the 1,181 files in `src` never import three.js. What a girl decides, how an engine starts and what a field grows are functions of plain data that return what should happen, and a thin layer applies it to the scene. Why it worked: logic that needs no browser is tested in milliseconds, 902 test files run in under a minute, and a session can change a rule without loading the game. The rule: keep it, and hold it with the linter from the first day (a rules module may not import the renderer).

**A kill line before the work.** The yard as one compiled cell (#1775) had to cut drawing by a third or stop. It measured 8.7 ms against 8.6, and was closed the same day with its reason written down. Why it worked: the number was agreed before anyone was attached to the idea. The rule: any change made for speed, or any rebuild of structure, states the number that would stop it.

**Ceilings that only fall.** `tests/gameSize.test.js` stopped `src/game.js` growing on 8 November while the rest of `src` grew by half. Why it worked: a test refuses what an instruction only discourages. Its limit is below, under "Structure added afterwards": a ceiling holds a number, and the number has to be the right one.

**An issue has to be ready, and all of it is the job.** `tools/issueLint.mjs` refuses an issue with a question in it, no **Done when**, or more work than one session holds, and `tools/issueCheck.mjs` refuses a pull request that closes an issue with a line unanswered. Why it worked: sessions stalled or finished short on what an issue left to be guessed, and the fix was a tool on every path (`tools/fileIssue.mjs`, with a hook that refuses the other way in), not a reminder.

**A claim of "every" is counted, and a command decides a tick.** `tools/proof/` counts what an issue claims all of over the whole project, runs what its ticked lines name, and counts again before the merge (#2011). Why it was needed: a session counted one folder, called the job clean, and its reviewer had been told where it looked. Take the folder as it is; its README says how, and what it can't catch.

**Decisions written where they were made.** `docs/decisions/` has about 10,000 lines of what was chosen, why, and what was measured. Why it worked: the performance work could be reread and its wrong turns found, which is where most of the second half of this page comes from.

**One feature's error does not stop the frame, and each is timed.** `FeatureGuard` runs every feature's update, logs an error once and carries on, and times each one. Why it worked: the game kept running while broken, and the slowest feature was always known.

**Assets and names that can be sold.** Every outside asset is CC0 and credited in `ASSETS.md`, and no real make is named in the game, held by `tests/noRealMakes.test.js`. The rule: keep both from the first asset.

## What did not, and what to do about it

### Stand-ins were measured in place of the thing

For six weeks every count CI holds fell (the yard 2,392 draw calls to 1,115, the hilltop 6.8M triangles to 2.2M) while a frame went from about 8 ms to between 12 and 23. Why: CI draws in software and cannot measure time, so it held draw calls and triangles, and the work followed what was held. Each budget was also reset to about 8% over the last measurement, so it followed the game and never held it. Memory was not measured at all.

- Here: the frame's time measured on the real GPU in every certified run (#1899); memory measured and held (#1894); budgets as fixed targets with the room left shown (#1899).
- Next game: the gate is the thing the player feels, in milliseconds and megabytes, on the target machine, from the first week. A count is a clue, never the budget.

### It has only run on the machine it was written on

The game has been played in Chrome on one Apple M4 Max. The "ordinary laptop" target is that Mac with the processor slowed about 2.3 times; the graphics are not slowed. The check on other browsers and machines is #705, in the last milestone. Why: the machine at hand was the only one, and everything measured on it looked like an answer.

- Here: still open. A Windows machine with integrated graphics has to be found, borrowed, rented by the hour or run in CI before any frame number means what it says.
- Next game: name the slowest machine the game is sold for (for Steam, a Windows laptop with integrated graphics and a Steam Deck) and own or rent one before the first feature. Every number that gates work is taken on it.

### Structure was added afterwards

`src/game.js` is 12,395 lines, 598 methods and 545 fields; its `load()` is 1,417 lines and its `frame()` calls 166 features by hand. It is not one tangle: 356 of the 545 fields are read by at most two methods besides `load()` and `frame()`, so it is about 130 small features sharing a class. Why: the first feature was added to the main file because it was there, and so was the hundredth. Hosts (#126) moved code out but each still needs its lines in `load()` and `frame()` and is handed the whole game. The ceiling held the line count, so lines got longer (681 over 140 columns) rather than fewer.

- Here: a feature becomes one module on a list (#1885), the 137 update methods move out a group at a time (#1890), and the lists every feature edits are split by area (#1886).
- Next game: the feature list and its shape exist before the second feature. A feature says what it reads, and is handed only that.

### Every thing in the scene is its own object, and every load builds all of it

The scene holds 17,000 to 21,000 objects, a material is made in 194 files, and three.js works out every object's place on every draw whether it moved or not. Far detail, the specks, the merge and the far tiles are one optimiser built a piece at a time, each working out by watching what the builders knew when they ran. Nothing built is kept: "Ready" took 13.9 s on the Mac and 26.6 s as the laptop with the start card's work counted (#1429). Why: three.js is a renderer, not an engine. Leaving out what is far, drawing like things together, loading as you move and preparing shaders ahead were each built by hand, after the cost showed.

- Here: matrices worked out once a frame and not at all for what stands still (#1887); materials from one palette and repeated pieces drawn as instances (#1895); what a farm builds kept between loads (#1897).
- Next game: builders describe what is there (this piece, this material from the palette, these places) and one layer decides how it is drawn. Content is built once when the game is built, and the player's machine loads files. Decide the engine on purpose: see the last section.

### The simulation writes straight into the scene, and every feature runs every frame

The 166 features each run sixty times a second and reach into scene objects directly, so the simulation cannot move off the main thread and one more feature always costs frame time. "Farm features" went from under 1 ms a frame to between 1.5 and 2.7 in six weeks. Why: calling a feature every frame is the shortest thing to write, and nothing priced it.

- Here: features declare how often they need to run and share a fixed slice (#1892); folders may only import downwards, held by the linter (#1883).
- Next game: the simulation's state is plain data the view reads. A feature has a tier and a price from its first line, and "every frame" needs a reason.

### Chance and time did not come from the game

`Math.random` is written 616 times in 217 files against 158 seeded draws, and 11 files use the browser's timers, which run on through a pause (#256). A seed repeats the layout and little after it, and the seed is shown nowhere but the browser's console. Why: `Math.random` is the default argument in 195 places, so forgetting to pass a seeded one costs nothing.

- Here: every random number from a named stream off the seed, the seed shown in the panel and in every report (#1893); the timers on the game's clock (#256); the linter refuses new ones (#1883). Playing a session back from its inputs is an open question (#1900).
- Next game: one seed, one clock and a fixed step for everything from the first commit, with `Math.random` and the browser's timers refused by the linter, so any session can be recorded and played back.

### The second copy was built, not the kit

The rule of two was written down (#1413) and the kits by thing were filed (#1414, #1415, #1416, #1688), but they were put in a late milestone, and nothing told a session what a kit already held. So a stone was built as a plain lump at the river when the pit had textured ones, and the three cars share over 200 repeated lines each. Why: reading a kit's code to find a piece costs more than building one, and a second copy fails no test.

- Here: the kits by thing brought forward; a catalogue of every piece with a scene to see them, and an issue has to say which pieces it uses (#1895); kits for the places' sounds and the puffs of smoke (#1896); the copy-paste check (#1883).
- Next game: the kit comes first and a place is assembled from it. A piece is built once, to a higher standard than any one place would pay for, and the catalogue is where a brief starts.

### Text and keys were typed into the code

There are 311 toasts and 462 prompt texts written where they are used, and a key's name is typed into a sentence in about fifty places although keys can be moved. No message can be translated without finding it first. Why: the string was written where it was needed, in the one language, for the one keyboard.

- Here: a message names the action and the HUD puts in the key or the pad's button (#1898). A table of every string is not worth building for this game.
- Next game: every string the player reads lives in a table from the first one, with actions named by token, so languages, a gamepad's glyphs and a moved key are settings and not a search.

### Nothing checked what a tool could have

No file is type-checked and there was no linter, by rule. The code is tidy anyway (45 unused imports, 26 unused exports, five import cycles, 1.6% repeated lines) because sessions were careful, and nothing would have said when that stopped. `src/game.js`, the file changed most, has no unit test and no types, so a renamed field is found by the smoke test or on a walk.

- Here: ESLint and a copy-paste check (#1883), TypeScript a folder at a time (#1889, #1891).
- Next game: types, the linter and the copy-paste check are in the first commit, strict, and never loosened for a deadline.

### The code outgrew anyone's reading of it

`src` went from 106,000 lines to 238,000 in two months, at about 400 pull requests a month, and nobody, Jamie included, held its shape. The tour of the code was 73 lines. The rules in `CLAUDE.md` grew to stand in for structure the code did not have, and a rule that is only written is forgotten by the next session.

- Here: a code health check logged on every tidy and run between phases (#1884), and architecture pages held true by a test (#1888).
- Next game: the map of the code is written first and kept by a test. The shape is measured between milestones, and a milestone does not start while it is sliding. A rule that can be a test becomes a test the day it is written.

## To decide before the next game's first commit

- **The engine.** three.js gave a renderer and a fast start in a browser, with logic that tests in Node. It did not give culling beyond the view, levels of detail, batching, streaming, an asset pipeline or shader caching, and each was built here by hand. For a game sold on Steam, run a two-week spike with a kill line against an engine that has them before choosing (Godot keeps its scenes as text, so sessions can work in it). What carries over either way is on this page, not in the code.
- **The machine and the shop.** The slowest machine sold for, and how a browser game reaches Steam (a wrapper and its own costs) if the web stack is kept.
- **What has to be declared.** Steam asks what was generated by AI. The girls' voices are generated, and so is the code: check each voice model's licence for selling, and whose voice any reference clip is, before recording a line.
- **Languages and pads.** Whether the game is translated and played on a Steam Deck decides the strings table and the prompts from the start.
