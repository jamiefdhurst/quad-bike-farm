# The debug tools

Three tools look inside the running game: the **debug panel** (backtick), the **console** (backslash) and **scenes**, which set something up to be looked at. They all call the game's own methods, so what you see through them is what the game does. How to use them is in [docs/console-and-panel.md](../console-and-panel.md); this page is how they are built. They sit in the top layer (`src/debug/`, `src/console/`), so they may reach anything, and nothing in the game reaches them. `.claude/rules/debug-panel.md` has the rules for adding to them: anything new that can be tuned, watched, set or started goes in both the panel and the console.

```mermaid
flowchart LR
  game[the game's state and methods] --> panel[debug panel<br/>debug/debugGui.ts]
  game --> tree[console tree<br/>console/gameTree.ts, tree/]
  game --> host[console host<br/>console/gameHost.ts]
  tuning[core/tuning.ts<br/>every tuning group] --> panel
  tuning --> tree
  tree --> shell[console/shell.ts<br/>paths and values]
  host --> cmds[console/commands.ts<br/>tp, scene, perf, save...]
  scenes[debug/scenes/<br/>console lines and a setup] --> cmds
  scenes --> panel
```

## The debug panel: `src/debug/debugGui.ts`

A lil-gui panel with three tabs (`this.tabs`), each with one job:

- **Vehicles** (`src/debug/vehicleDebug.ts`): the vehicle picked, or whichever you are on or looking at: actions, what it is doing, what can go wrong with it (each settable and clearable), its quirks and tyres, and every vehicle's own tuning.
- **Girls** (`src/debug/girlsTab.ts`): one folder for each girl, saying what she is doing and why, with a "Make her do" folder of actions (`src/debug/girlActions.ts`), her favour, romance and skills, and a "Both girls and the farm" folder for what they do together and, until the panel has a Farm tab, for everything that is neither a vehicle nor a girl: the day and weather, jobs (`src/debug/jobActions.ts`), animals, the barn and shop, places. The Wardrobe (`src/debug/wardrobe.ts`) puts any outfit on her, and the Scenes folder runs a scene.
- **Tune**: every tuning group, under its category (`src/debug/tuneCategories.ts`), with a search. A group is registered once, where its numbers live, with `registerTuning(TUNE.world, 'Dust', params, ranges)` or a feature's `tuningGroup`, and appears here and in the console's `tune` folder with no more wiring (`src/core/tuning.ts`). Its "Frame time" folder (`src/debug/frameTimeFolder.ts`) shows where the frame's time goes.

Nothing in the panel is saved: a reload puts every value back.

## The console: `src/console/`

A line at the bottom of the screen. It has two halves:

- **The tree** (`src/console/gameTree.ts`, with each area's branch in `src/console/tree/`): the game as a tree of values you read and set by path. Its top level is meant to mirror the panel's tabs (`vehicle`, `girl`, `farm`, `you` and `tune`); until #412 moves them it also has older folders beside those (`player`, `girls`, `weather`, `lane`, `pit` and the rest), and `tests/consoleTopLevel.test.js` fails a new one. Each value is made with the small makers in `src/console/tree/values.ts` (`num`, `flag`, `text`, `choice`), each with a getter and a setter onto the game. `tune` is built from the registered tuning groups, each by its name made into a slug: `tune.tea-on-the-rack.weight`.
- **The commands** (`src/console/commands.ts`): what acts rather than holds a value, listed by `help`: `tp` to move you or anything to a place, `scene` to set one up, `perf` for the frame's time, `save` to save, copy or wipe the farm, and the rest. They reach the game through `src/console/gameHost.ts`, a small set of calls, which also holds the named places `tp` knows. Because they go through the host, they are tested against a stand-in host in `tests/consoleShell.test.js`.

Whether a look can reach each part of a job by hand (`byhand targets`, `flash` and `aim`, #2117) is worked out in `src/workshop/partReach.ts`, pure of drawing: where you could stand (`placesToStand`), where a look at a part is aimed (`aimsAt`) and what the game's own `Interaction` picks for it (`partReport`), so a test can ask the same as the console. `src/workshop/partFlash.ts` draws the flash with a ball `src/workshop/handJobHost.ts` makes at load.

`src/console/shell.ts` is the language both use: parsing a line, resolving a path, completing with Tab. `src/console/gameConsole.ts` is the line on screen. `tools/consolePath.sh '<line>'` runs a console line against the real tree and commands without opening the game, which is how a line in a doc or an issue is checked before anyone is given it.

## Scenes: `src/debug/scenes/`

A scene sets a feature up in one go, so it can be judged by eye or ear in half a minute: a list of console `lines` (the weather, the time, where you are) and, where it has to place or dress a girl or move a flock, a `setup` from `src/debug/sceneSetups.ts` that uses the game's own methods. Each area has its file (`src/debug/scenes/vehicles.ts`, `src/debug/scenes/workshop.ts`, `src/debug/scenes/world.ts` and `src/debug/scenes/girls.ts`), which `src/debug/scenes.ts` gathers into `SCENES`. The console's `scene <name>` and the Girls tab's Scenes folder run the same list, and the smoke test runs every one of them (see [The checks](checks.md)).

## The look bench: `bench.html`

Every round of a look is shot here (#2155, `.claude/rules/looks.md`, "Checking the look"), and `tools/shot.mjs` once at the end, in place. `bench.html` (on the dev server only: the build's `input` leaves it out) runs `src/debug/bench.ts`, which builds one piece alone on a patch of the verge's grass, lit by the game's own `Sky` (`src/world/sky.ts`) with `skyAt` and `sunAt` (`src/world/daylight.ts`) at `?time=` and `?weather=`, and nothing else of the game: no `Game`, physics world, start card or farm. `src/debug/benchLookup.ts` finds the piece by name: the shared list in `src/debug/benchPieces.ts` (which `tests/helpers/worldModels.js` builds by name for the bare-block test), a kit piece from `src/debug/kitList.ts`, a vehicle's id, or a person from `src/debug/benchFigures.ts` (Bev in each uniform, and beside Amy), for whom the girls' model is loaded first; `?pose=` runs one of the `BENCH_POSES` its module exports. `src/debug/benchViews.ts` frames the five shots as `tools/shot.mjs` does, and `node tools/bench.mjs --piece <name>` takes them in seconds. Open by hand, the page turns with the mouse and Vite rebuilds the piece in place when its source changes.

## The frame report

`?report` in the address (`src/debug/frameReport.ts`, `src/debug/frameReportRun.ts`) measures the game at the frame budget's spots on whatever machine opened it, and shows the result as text to copy, so a real laptop's numbers can come from anyone; `node tools/perfReport.mjs <file>` reads it back.

## Where to start reading

- **To make something new tunable:** its `DEFAULT_*_PARAMS` and ranges, and one `registerTuning` with its category; it then shows in the Tune tab and under `tune` in the console.
- **To add a value to watch or set:** its area's file in `src/console/tree/`, and the matching tab of the panel.
- **To add a button that starts something:** `src/debug/girlActions.ts` for a girl's, `src/debug/jobActions.ts` for a job's, `src/debug/vehicleDebug.ts` for a vehicle's, and a console command in `src/console/commands.ts` that calls the same method.
- **To add a place `tp` can go:** one entry in `places` in `src/console/gameHost.ts`.
- **To add a scene:** an entry in its area's file in `src/debug/scenes/`, with a `setup` in `src/debug/sceneSetups.ts` only if console lines can't do it.
