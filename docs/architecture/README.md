# How the game is wired together

This folder says how the game is put together: what happens from the page loading to a frame being drawn, where each kind of thing lives, and where to start reading for each kind of change. It is written for someone who hasn't read the code. Why things are the way they are is in [DECISIONS.md](../../DECISIONS.md); the rules for working on the code are in [CLAUDE.md](../../CLAUDE.md) and `.claude/rules/`.

The whole game is TypeScript (#1889, #1891), checked by `npm run typecheck`, with no JavaScript allowed in `src`. The game's own fields are typed in `src/gameFields.ts`, merged into `class Game`, so a module handed the game is checked on what it reads; a value the code takes as there is checked where it is used with `needs` (`src/core/needs.ts`), which throws a `TypeError` naming what is missing.

The pages:

- This one, the map: the start, the load, the frame and every folder of `src`.
- [Tea on the rack, end to end](worked-example-tea.md): one feature followed through every place it touches, as a worked example.
- [The world](world.md): the layout, the ground, the props and what is left out as you move.
- [The vehicles](vehicles.md): a spec, the unit built from it, and how its engine, drivetrain, physics, sound, vibration and smoke read each other.
- [The girls](girls.md): the companion, her mind, what she says and what she wears.
- [What the farm remembers](farm-memory.md): the save, and the seeds that deal everything else.
- [The debug tools](debug-tools.md): the panel, the console and the scenes.
- [The checks](checks.md): the unit tests, the smoke test, the frame budget, the certified run and the issue tools.

A test, `tests/architectureDocs.test.js`, keeps these pages true: every folder of `src` has a row in the table below with its layer as the lint has it, every file a page names exists, and every page ends with "Where to start reading".

## The start

The page is `index.html`: a canvas for the game, a `div` for the HUD and the start card (the logo, "Continue" and "New farm", the tips). It loads two modules. `src/start/startScreen.ts` draws the card straight away, so there is something to look at while the rest loads. `src/main.ts` makes the game:

1. `new Game(RAPIER, canvas)` (`src/game.ts`) makes the renderer, the scene, the camera, the input, the physics world, the HUD (`src/hud/hud.ts`), and the parts that watch the frame: the frame guard (`src/core/featureGuard.ts`), the frame's breakdown into stages (`src/core/frameBreakdown.ts`) and the list of features (`src/features.ts`).
2. `game.load(report)` builds the farm, writing each step on the card ("Loading models…", "Building world…", "Settling…").
3. `game.start()` hands `Game.frame` to the renderer's animation loop at once, so the farm is drawn behind the card, and listens for the click on the card, which takes the pointer and starts the sound.
4. Behind the card, while you read it, `World.buildLater` builds the ground cover, `Game.prepareShaders` compiles every shader and `Game.primeView` builds the ground the first view wants, so play's first seconds build nothing.

## What `Game.load` builds, in order

`Game.load` is long, but its order matters, as each part reads what came before it:

1. **The farm's date and layout.** `openFarm` (`src/farm/farmSave.ts`) peeks at the save for the farm's seed and day; the season follows from them (`setUpDate`, `src/world/dayHost.ts`, which deals the time of day and the weather later in the load too), and the layout (`src/world/layout.ts`) is dealt its field names and the neighbour's vehicles. The ground's 1 m grid starts being worked out in Web Workers (`src/world/groundSampler.ts`).
2. **The models** (`loadModels`), each counted on the card.
3. **The world** (`new World`, `src/world/world.ts`): heights, fields, roads, the ground's tiles, the sky and every prop. See [The world](world.md).
4. **You** (`src/player/player.ts`) and the sound's mixer (`src/audio/engineAudio.ts` and the `AudioHub` it plays through).
5. **The farm's own state**, opened from the save: the purse and the classifieds (`src/farm/classifieds.ts`), the shed kit (`src/farm/shed.ts`), which vehicles the farm has, and each vehicle built as a `QuadUnit` (`src/vehicle/quadUnit.ts`) and given back what the save kept (`restoreVehicles`), dealt a step at a time by `VehicleDeal` (`src/farm/vehicleDeal.ts`). See [The vehicles](vehicles.md) and [What the farm remembers](farm-memory.md).
6. **The girls** (`src/npc/companion.ts`), their minds (`src/npc/mindsHost.ts`) and every feature they take part in.
7. **The features on the list** (`this.features.setUp`), each set up in turn and its tuning registered, then the barn's bench, notebook and parts rack, which read them (`src/workshop/benchHost.ts`). The day's kit and jobs are built around it, each a call where its block was: the cans and tanks (`src/items/fuelHost.ts`), the hose and the tow kit (`src/items/towKitHost.ts`), the bonfire (`src/npc/fireHost.ts`), the board's jobs, the money tin and the other boards (`src/farm/jobsHost.ts`), and calling it a day (`src/farm/endOfDayHost.ts`).
8. **The debug panel and the console** (`src/debug/debugGui.ts`, `src/console/gameConsole.ts`).
9. **Settling.** `restoreDay` (`src/farm/farmKeeper.ts`) puts back what the save kept of the day, `settleVehicles` runs the physics for a couple of seconds so every vehicle lands on its wheels behind the card, and `arriveInCar` (`src/farm/arrivalHost.ts`) sits you in your car with the girls.
10. **The sounds** (`loadSounds`, `src/audio/loadSounds.ts`): the engine worklet and the banks of the engines running or near where you start (the rest load when they are wanted, `src/audio/bankWant.ts`), the ride sounds and the girls' voices, so the game never starts silent.

Every step is timed (`src/core/loadSteps.ts`), and the console's `perf` and `node tools/perf.mjs --steps` show the times.

```mermaid
flowchart LR
  page[index.html] --> card[start/startScreen.ts<br/>the card]
  page --> main[main.ts]
  main --> ctor[new Game]
  ctor --> load[Game.load<br/>date, models, world, you,<br/>farm, vehicles, girls,<br/>features, panel, settle, sounds]
  load --> start[Game.start<br/>animation loop]
  load --> behind[behind the card:<br/>buildLater, prepareShaders, primeView]
  start --> frame[Game.frame, every screen tick]
```

## A frame

`Game.frame` runs once a screen tick (fewer under the graphics' frame cap). When the card is up nothing moves: the frame builds ahead and draws now and then. In play it laps these stages in order, each timed by `FrameBreakdown` (`FRAME_STAGES` in `src/core/frameBreakdown.ts`):

```mermaid
flowchart TD
  a[building ahead<br/>wear baked, traffic stocked, clothes swapped] --> b[input and prompts<br/>keys, what you look at, menus]
  b --> c[physics<br/>fixed 60 Hz steps: Rapier and each vehicle]
  c --> d[vehicles<br/>engine, drivetrain, model, smoke, sound]
  d --> e[farm features<br/>jobs, trailers, the list's features]
  e --> f[girls<br/>minds, bodies, voices]
  f --> g[player and items<br/>you, cans, tools, bench]
  g --> h[audio<br/>the mixer and the wind]
  h --> i[world, weather and effects<br/>daylight, ground tiles, far detail, weather]
  i --> j[hud<br/>achievements, HUD, photos]
  j --> k[drawing<br/>renderer.render]
```

- **Building ahead.** What would otherwise be built in a frame of play is built a little at a time here: the vehicles' wear baked into their textures, the lane's traffic, the girls' changes of clothes (`src/npc/swapQueue.ts`). Its features run behind the start card and the pause card too, each with a `when` that says so (`src/start/startCardFeature.ts` and the rest), and `FrameState.baked` says whether the wear bake ran.
- **Input and prompts.** Keys and the pad (`src/core/input.ts`, `src/input/gamepad.ts`, read at the top of the frame by `src/input/padHost.ts`), then whichever screen is open takes them, or you riding, or you on foot, where `Interaction.update` (`src/interaction/interaction.ts`) finds what you are looking at and shows its prompt: a direct hit by priority, except that a thing naming a near-miss cone of its own (a job by hand's parts, the open toolbox's) takes a look inside it from anything of lower priority (#2118).
- **Physics.** The time since the last frame is spent in fixed steps of 1/60 s (`fixedUpdate`): you, the winch and tow ropes, and every vehicle's physics. What is drawn is interpolated between the last two steps.
- **Vehicles.** Each `QuadUnit.update`: fuel, engine, vibration, the model posed, smoke, mud and sound.
- **Farm features.** Each job, trailer and farm feature that updates every frame, and the first points of the features list.
- **Girls.** Their minds (`MindsHost.updateMinds`), then each girl's body (`Companion.update`) and voice (`CompanionVoice.update`).
- **Player and items.** You, the cans, the hose, the winch, the bench and the shelves.
- **Audio.** The mixer's listener and the wind.
- **World, weather and effects.** Daylight, then `World.update` (the ground's tiles nearest first, the draw distance and the far detail), then the weather (`src/npc/weatherFeature.ts`) and the places' sounds.
- **HUD.** The bucket list, the HUD's lines and the photos.
- **Drawing.** `renderer.render`, then the mirrors from the frame's own matrices.

Most updates in the frame run inside the frame guard, `guard.run(name, fn)`: an error in one is logged and counted and the rest of the frame carries on, and the guard times each by name, which is how `perf` names the slowest. Three things are not guarded: the fixed physics steps (`Game.fixedUpdate`, with each vehicle's `fixedUpdate` and `physics.step()`), each vehicle's `QuadUnit.update`, and the draw. An error in one of those stops the frame.

### Features and hosts

A part of the game that runs each frame is a **feature**: one module made with `defineFeature` (`src/core/feature.ts`) that says its `name`, its `stage` (where in the frame it runs), its `needs` (what it reads from the game), its `tier` and `why` (how often it runs and, in a word, why), its tuning, `setup` and `update`. A feature of the `tenth` or `half` tier runs about ten or two times a second, handed the time since it last ran; `src/core/featureSchedule.ts` spreads them across frames and holds them to a slice of each (`featureSliceMs` in Graphics), longest-waiting first, so one more of them lowers how often they run and never the frame rate. `every` runs each frame, unheld. `src/features.ts` lists them in the order the frame runs them; `Game.load` sets each up and `Game.frame` runs them at their stage through the guard. A new per-frame feature goes there, never as a line in `src/game.ts`; `tests/featureList.test.js` holds each feature's `needs` to what it reads, and `tests/gameSize.test.js` stops `src/game.ts` growing. The rest of `Game.frame` is moving onto the list a group at a time. The list is set up partway through `Game.load`, so a feature that reads something built after that (the tools, the bench, the day's events) checks the game on its first frame instead, with `LateGame` (`src/core/lateGame.ts`).

Before the list there were **hosts**: a module that `src/game.ts` builds and calls in the frame guard, holding one part of the game while its state stays on the game. Where a host is still built in the load, its per-frame part is a feature that calls it (`src/items/chargerFeature.ts` calls the power host's charger). They are still how much of it is organised: `src/world/weatherHost.ts` (the weather, the time of day, the wind and the snow), `src/npc/mindsHost.ts` (each girl's needs and choices), `src/items/powerHost.ts` (batteries, the booster pack, the charger and the generator), `src/items/toolsHost.ts` (hand tools and bottles, the dipstick), `src/npc/girlControlsHost.ts` (wipers, fuel tap and hazards on what the girls drive), `src/npc/tidyUpHost.ts` (the girls tidying up after you), `src/workshop/toolBoard.ts` (the tool board and toolbox, and the oil can, jars and rag it lays on the bench from `src/workshop/benchTopModel.ts`), `src/workshop/yardPick.ts` (the toolbox's jobs on a vehicle, its parts glowing every frame through `src/workshop/yardGlow.ts`, a feature whose host is the yard pick), `src/workshop/manualHost.ts` (the workshop manual), `src/workshop/handJobHost.ts` (a job done by hand on the vehicle) and `src/world/farmBirdsHost.ts` (the birds, the far tractor and the aeroplane). The rolling road is one too: `src/farm/rollingRoad.ts` is its pure part, `src/visitors/rollingRoadHost.ts` the visit and the run.

### Tuning

Every number worth tweaking is in a `DEFAULT_*_PARAMS` object next to the code that uses it, with a `[min, max, step]` range, registered with `registerTuning` (`src/core/tuning.ts`) under a Tune tab category, or as a `tuningGroup` in a feature. Most of what `Game.load` builds and doesn't tune where it builds it is registered in `tuneTheFarm` (`src/debug/farmTuning.ts`), once all of it is made. The panel's Tune tab and the console's `tune` folder both read the same list. See [The debug tools](debug-tools.md).

## The folders of `src`

The lint (`npm run lint`, `LAYERS` in `eslint.config.js`) puts each folder in a layer: a folder may import from its own layer and any layer below it, and never from a layer above, nor from the files at src's top (`src/game.ts`, `src/gameFields.ts`, `src/features.ts`, `src/main.ts`), which sit above everything. So `core` imports nothing of the game's, and `console` may import anything. Beside the folders, `src` holds `src/main.ts` (the start), `src/game.ts` (the wiring), `src/gameFields.ts` (the game's fields and the types its methods are written with), `src/features.ts` (the features list) and `src/style.css`.

| Folder | Layer | What it holds |
| --- | --- | --- |
| `src/core/` | 1 | What everything else stands on: input, tuning, seeded random numbers, the frame guard, the frame's breakdown and stats, the features' definition, the game's clock (`src/core/later.ts`), pause, load timing and shader preparation. |
| `src/engine/` | 2 | The engine model, pure logic with no Three.js: the state machine, mixture, temperatures, wear and each fault an engine can have. |
| `src/vibration/` | 2 | The vibration model: damped oscillators kicked by each firing, and the engine mounts. |
| `src/input/` | 2 | The control map for each context, remappable keys, the gamepad and its rumble, and the keys a message names as they are now (`keysNow.ts`). |
| `src/audio/` | 3 | Every sound: the engine worklet and its recordings, the ride, the girls' voices played back, animals, birds, places, the radio, the cues for using things and the workshop's sounds of a job by hand (`workshopAudio.ts`), which every hold on E plays by the name it gives (`holdSounds.ts`). |
| `src/effects/` | 3 | What the vehicles and weather put in the air and on surfaces: exhaust smoke, dust, mud, rain on glass, snow, breath, lights. |
| `src/world/` | 4 | The farm: the layout, the ground and its tiles, fields, roads, buildings, props, the weather and the day, places and their hosts, the rules of the lane's traffic and its visits (drawn and run from `src/visitors/`) and the village. |
| `src/world/kits/` | 4 | Shared builders the world's props are made from: fencing, gates, timber, stone, walls, safety signs, number plates, and the cables, hoses, bolts and chains the vehicles' models use too. |
| `src/vehicle/` | 5 | Every vehicle: its spec, model, physics, drivetrain, controls, dash, faults, wear and attachments, and the `QuadUnit` that ties them together. |
| `src/vehicle/detail/` | 5 | The detail kit every vehicle model is dressed with: decals, lamps, seats, tread, wear and real sizes. |
| `src/items/` | 5 | What you pick up, carry and use: cans, bottles, tools, batteries, the hose, the winch's kit, keys and the hosts that run them. |
| `src/npc/` | 6 | The girls: the companion and her rig, her states, needs and choices, her lines, her voice, her clothes and how they are fitted, and the other people about the farm. |
| `src/player/` | 6 | You: walking, sitting, looking, the zoom. |
| `src/farm/` | 7 | The farm over days: the save, the market and classifieds, the shed kit, the day's end and its story, the MOT, the rolling road's rules. |
| `src/workshop/` | 7 | The barn's bench and its jobs, the notebook, the manual, the parts rack, the key board, the tool board, the pit and the shed kit's models. |
| `src/visitors/` | 7 | The hosts and views of whoever comes onto the farm, and their vehicles: the lane's traffic drawn and the women who drive it (`laneDrivers.ts`), the post and Bev, the tuner and her rolling road, the vehicle mover, the neighbour, being turned round, and the small ads. The rules each runs on stay below, in `src/world/` and `src/farm/`. |
| `src/interaction/` | 7 | Looking at things and using them: the interaction list, the prompt's shape, feedback, the radial wheel, and what the girls' wheels offer (`src/interaction/girlWheel.ts`). |
| `src/hud/` | 7 | The crosshair, prompts, toasts, help, the farm map and what it marks (`src/hud/mapMarkers.ts`), and the controls list (`src/hud/controls.ts`). |
| `src/photos/` | 7 | The camera, photo mode and the photo wall. |
| `src/achievements/` | 7 | The bucket list, what you have found out, and the snapshot both read. |
| `src/console/` | 8 | The console: its shell and commands, the game as a tree of values, and `src/console/gameHost.ts`, which knows the places `tp` goes. |
| `src/console/tree/` | 8 | The console tree by area: vehicles, girls, farm, animals, the barn, places, weather, you, and what each is built from (`src/console/tree/context.ts`). |
| `src/debug/` | 8 | The debug panel's tabs, the girls' and jobs' action buttons, the frame report and the scenes' setups. |
| `src/debug/scenes/` | 8 | The scenes by area: vehicles, workshop, world, girls. |
| `src/faq/` | 8 | The FAQ page: what is generated from the game and the hand-written answers. |
| `src/faq/sections/` | 8 | The hand-written answers, a file for each section. |
| `src/start/` | 8 | The start card, the logo, the key editor, and what is built ahead behind the card. |

Outside `src`: `tests/` holds the unit tests (Vitest, about 900 files) and their helpers, `tools/` the scripts for checking, measuring, recording and the issue process, and `public/audio/` the recordings. See [The checks](checks.md).

## Where to start reading

- **To add something that runs each frame:** `src/core/feature.ts`, then a feature already on the list, such as `src/world/hutHost.ts`, and `src/features.ts`.
- **To find where something happens in play:** search `src/game.ts` for its name, then follow the module it calls; the stage it runs in is in `Game.frame`.
- **To change something the girls do:** [The girls](girls.md) and [the worked example](worked-example-tea.md).
- **To change the farm itself:** [The world](world.md), and `docs/farm-plan.md` for where things go.
- **To change how a vehicle drives or sounds:** [The vehicles](vehicles.md).
- **To tweak a number:** open the panel with the backtick key, find it in the Tune tab, and follow its group's name to its `registerTuning` line.
