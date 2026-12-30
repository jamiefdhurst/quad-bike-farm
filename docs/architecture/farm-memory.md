# What the farm remembers

The game is one farm over many days. Each load is the next day on the same farm: your vehicles with their wear and faults, the money, what the girls feel, what you have found out. What the farm *is* (which vehicles, their plates and quirks, the field names, the gravel pit) is dealt from a seed and stays the same; what varies each day (the weather, where things are parked) is dealt from the day's. The code is in `src/farm/`, with the save in `src/farm/farmSave.ts` and the vehicles' and girls' parts in `src/farm/farmState.ts`.

## The save: `src/farm/farmSave.ts`

One save in the browser's `localStorage`, under `SAVE_KEY`, written as JSON. The module is pure: the storage is passed in (`browserStorage()` in the game, a stand-in in tests).

- **Opening it.** `openFarm` is called twice in `Game.load`: once at the very start, to peek at the farm's seed and day (the season and the layout depend on them), and again for the farm itself. It says what this load is: **seeded** (`?seed=N` in the address: the save is left alone and never written, so a seeded game repeats exactly), **continuing** (there is a save: this is the day after it) or **a new farm** (Day 1, whose farm seed is the game's own seed).
- **Old saves.** `validSave` refuses what isn't a save, and `migrateSave` converts an older one as it is read (`SAVE_VERSION` says which shape it has). When the farm's layout has changed since the save was written (`LAYOUT_VERSION` in `src/world/layout.ts`), `forLayout` drops what was kept by place (the bales, the lane's ruts, things left lying about) and keeps the rest, and the game says so once in a toast.
- **Writing it.** `FarmKeeper` (`src/farm/farmKeeper.ts`, the game's `farmKeeper`) saves every `saveEvery` seconds of play (`update`), and the game saves when the tab is hidden or closed (`saveFarm`, a call to its `save`). Nothing is saved until you have started playing.

## What is captured and where

`captureFarm` in `src/farm/farmKeeper.ts` builds the whole save, one field for each part of the game, each made by that part's own `toJSON` or `capture`:

| Kept | Captured by | Put back by |
| --- | --- | --- |
| The day, the farm's seed, the field names, which vehicles | `captureFarm` itself | `Game.load` |
| Each vehicle: its engine's wear and faults (`ENGINE_KEPT`), fuel, tyres, mud, body wear, attachments, settings, what is on its rack | `captureVehicle`, `captureFleet` (`src/farm/farmState.ts`) | `restoreVehicle`, through `restoreVehicles` (`src/farm/vehicleDeal.ts`), after `overnight` (the battery drains, mud dries off) |
| The girls: favour, falling out, skills, romance, lessons, how they care for the quads, their coats | `captureGirls` (`src/farm/farmState.ts`) | `restoreGirls`, in `restoreDay` (`src/farm/farmKeeper.ts`) |
| The purse, what was bought (each with its registration, `src/farm/registrations.ts`) and sold, the shed kit | `Market.toJSON` (`src/farm/classifieds.ts`), `Shed.toJSON` (`src/farm/shed.ts`) | `restore` on each, as the load deals the fleet (`src/farm/vehicleDeal.ts`) |
| The bucket list, discoveries, records, challenges, photos, show rosettes | each one's `toJSON` | `restoreDay` |
| The logbook, the day's stories, spares (a new part out in your hands, the toolbox or on the ground counted back on the shelf, #2189), keys, tools, bales, logs, hay and the field jobs, lost things, batteries | each one's `toJSON` | where each is built, or `restoreDay` |

Each kept value is turned down overnight where it should be: only part of a quad's mud is still on it in the morning (`mudKept`), and only part of each girl's favour carries over (`favourKept`); those are in `DEFAULT_FARM_PARAMS`, under "Farm that remembers" in the Tune tab.

A vehicle's or a girl's lasting condition (wear, a fault, a level she has learnt) goes in `captureVehicle` and `restoreVehicle` (or `ENGINE_KEPT`) or `captureGirls` and `restoreGirls`, with a test in `tests/farm.test.js`. Changing what the save keeps is a decision, not a routine change: dropping or renaming something without carrying the old value across makes an old farm lose it, which is a breaking release (CLAUDE.md, "Versions and releases"). `tests/saveCompat.test.js` loads older saves.

## The seeds, and what each deals

Chance comes from a named stream off a seed (`stream(seed, 'quirks')` in `src/core/random.ts`), never `Math.random`, which the lint refuses everywhere in `src` but the line in `src/core/random.ts` that makes a new game's seed (#1893). The engine's worklet, which runs on the audio thread and can be handed no function, is given a seed from its voice's stream as its node is made. A stream hangs on its seed and its name alone, so adding one moves no other, and `tests/randomStreams.test.js` fails two kinds of chance with one name. There are three kinds of seed:

```mermaid
flowchart LR
  url["?seed=N, or a new one<br/>startSeed"] --> seed[this.seed<br/>today's]
  save[the save] --> farmSeed[this.farmSeed<br/>the farm's own]
  seed -.new farm.-> farmSeed
  farmSeed --> what[what the farm is:<br/>date, pit, field names,<br/>vehicles, plates, quirks, purse]
  seed --> today[what varies today:<br/>weather, parking, the girls' whims]
  names[a builder's name] --> stream[streamFor<br/>world/propStreams.ts] --> props[where each prop stands]
```

- **Today's seed** (`this.seed`, `startSeed`): from `?seed=N` in the address, or new each load. It deals what varies from day to day: the weather, where vehicles are parked, the girls' agendas and whims. Each use has its own stream, `stream(this.seed, 'flask')`, so one feature drawing more numbers doesn't change what another is dealt. Each girl has a set of her own off it, dealt by name as she asks: `this.chance('fidget')` on `Companion` is the stream `girl/amy/fidget` (`chances` in `src/core/random.ts`, given to her by `makeGirl` in `src/npc/girlsHost.ts`).
- **The farm's seed** (`this.farmSeed`): the first day's seed, kept in the save. It deals what the farm is and keeps it the same day after day: the farm's date and season (`src/world/seasons.ts`), its gravel pit (`dealtLayout` in `src/world/quarry.ts`), the field names (`src/world/fieldNames.ts`), which vehicles it has and their plates, quirks and luck, and the purse a new farm starts with. A new thing about the farm's character dealt at random comes from a `this.farmSeed` stream, not `this.seed`.
- **Which game this is** (`src/core/gameSeeds.ts`): both seeds and the day number, shown at the top of the debug panel, by `seed` in the console and in every report of something wrong. A link with `?seed=`, `&farm=` and `&day=` starts the same farm on the same day, without the save.
- **The props' streams** (`streamFor` in `src/world/propStreams.ts`): each world builder draws from a stream seeded by its own name, so the farm's props stand in the same places on every farm, and adding a builder moves nothing another placed.

## Where to start reading

- **To keep something new between days:** `captureFarm` and `restoreDay` in `src/farm/farmKeeper.ts`, or `src/farm/farmState.ts` for a vehicle's or a girl's, with a test in `tests/farm.test.js`.
- **To deal something new at random:** a new stream with a name no other has, `stream(this.farmSeed, 'name')` for the farm's character or `this.seed` for the day's; what is dealt apart for each day or vehicle gives it after the name. Something a girl does herself draws from `this.chance('name')`.
- **To look at a farm someone else has:** `save copy` in the console copies the save as JSON; `src/farm/farmSave.ts` is how it is read.
- **To start a farm again:** "New farm" on the start card (`src/start/startScreen.ts`), which wipes the save (`wipeSave`), or `save wipe` in the console.
