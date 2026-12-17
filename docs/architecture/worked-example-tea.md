# Tea on the rack, end to end

A worked example: one small feature followed through every place it touches, so you can see what a feature is made of and where to look for the same parts of any other.

**What the player sees.** Now and then a girl who is stood about fetches a mug of tea and leaves it on the rear rack of a parked quad. Ride off without looking and the mug falls off, and she lets you know. Left alone, she comes back for it after a minute or two and drinks it. On a rough engine the mug creeps to the edge and goes over on its own, and while it is hot it steams.

```mermaid
flowchart LR
  rules[npc/tea.ts<br/>the rules, pure] -->|offers| chooser[npc/chooser.ts<br/>weighed against her needs]
  minds[npc/mindsHost.js<br/>every couple of seconds] --> chooser
  chooser -->|she takes it| game[game.js<br/>handleTeaEvent]
  rules -->|events: collect, fall| game
  game --> girl[npc/companion.js<br/>walk, carry, put down]
  game --> mug[items/mug.ts<br/>the mug, steam, stain]
  game --> voice[npc/teaLines.ts<br/>what she says]
  tune[core/tuning.ts<br/>Tea on the rack] -.-> rules
```

## The rules: `src/npc/tea.ts`

The feature's logic is one pure module, with no Three.js and no DOM, so it can be tested on its own. It doesn't know where anything is: the game tells it.

- `DEFAULT_TEA_PARAMS` holds every number (how soon into the game, how much she cares for tea, how long the mug is left, how fast a quad goes before the mug is off), and `TEA_PARAM_RANGES` a `[min, max, step]` for each, for the panel.
- `offers(ctx)` says where a girl could put a mug down now: a free girl, a parked quad with a rack near her, nobody on it, and her cooldown over. It doesn't decide; it offers.
- `take(offer)` is called when she has chosen one, and returns the event the game acts on.
- `update(dt, ctx)` returns the events that happen on their own: her time to come back for it, or the quad moving off with the mug still on.
- `placed`, `collected`, `shaken` and `cancel` are the game telling it what happened.

The context it is handed is built in `src/game.js` by `teaContext`: each girl's id, whether she is free and where she is, and each of the girls' quads with its speed, its rider and whether it has a rack (`quad.mugAnchor`).

## Choosing to: `src/npc/chooser.ts` and `src/npc/mindsHost.js`

A girl doesn't roll a dice for tea. `OFFER_KINDS` in `src/npc/chooser.ts` says what tea meets: `tea: { label: 'make a cup of tea', satisfies: { warmth: 0.4, rest: 0.3, purpose: 0.5 } }`. Every couple of seconds while she is free, `MindsHost.updateMinds` (`src/npc/mindsHost.js`) gathers every feature's offers (tea's among them: `g.tea.offers(g.teaContext(ridden))`), and the chooser weighs each by the needs it meets (`src/npc/needs.ts`), times its weight (`weight` in the tea's params), times a whim. If tea wins, the host calls `g.handleTeaEvent(g.tea.take(o))`. The same host says where it is done (`tea: 'barn'`), and a girl whose plan for the day is "a proper cup of tea" (`src/npc/agenda.ts`) has it met by tea on the rack or the flask.

`.claude/rules/girls-minds.md` is the rule behind this: anything a girl decides to do on her own is an offer with an `OFFER_KINDS` entry.

## The wiring: `src/game.js`

The game holds the tea's state and acts on its events:

- In `Game.load`: `this.tea = new Tea()`, and `this.mugs = new Mugs(...)` (`src/items/mug.ts`), the mugs you see.
- `handleTeaEvent(e)` does what each event means in the world. For `place`, she takes a mug in her hand (`startCarry`), says a `teaGo` line, walks to the back of the quad (`sneakTo`), puts it on the rack (`putDownCarry`, `Mugs.putMug`) and tells the rules it is there (`tea.placed`). For `collect`, she walks back, lifts it, sips and puts it down. For `fall`, the mug drops with the quad's speed and she says `teaFell` or `teaShaken`.
- Elsewhere it touches other features: the rack can't take a load while a mug is on it (`src/items/rackHost.ts`).

Each frame is three features on the list in `src/features.js` (see [the map](README.md#features-and-hosts)), run in the "farm features" stage inside the frame guard: `updateTea` (`src/npc/teaFeature.ts`: the rules' own events, and the mugs), `updateLooseMugs` (`src/npc/looseMugsFeature.ts`: a mug creeping on a shaking quad, `src/vehicle/looseThings.ts`, until it goes over and `tea.shaken` says so) and `updateSteam` (`src/npc/steamFeature.ts`: steam by how hot the tea still is, `src/npc/steam.ts`). `updateTea` runs only while the girls act on their own, or when the panel has forced a mug. What the chooser asks (`teaContext`, `handleTeaEvent`) stays on the game, and the features call it.

## What she says: `src/npc/teaLines.ts`

Each girl's lines for each moment: `teaGo`, `teaPlace`, `teaCollect`, `teaFell`, `teaShaken`, in `AMY_TEA_LINES` and `JESS_TEA_LINES`, gathered into `src/npc/voiceLines.ts`. A line is chosen and spoken by her voice (`CompanionVoice.say` in `src/npc/companionVoice.js`); the recordings are made by `tools/generate_companion_voice.py` into `public/audio/` (`.claude/rules/voice-lines.md`). See [The girls](girls.md).

## Its tuning

`Game.load` registers the params: `registerTuning(TUNE.girlsMoving, 'Tea on the rack', this.tea.p, TEA_PARAM_RANGES)`. That one line puts them in two places: the panel's Tune tab, under "Girls: moving about", and the console's `tune` folder, where `tune.tea-on-the-rack.weight` reads the weight and `tune.tea-on-the-rack.weight 1.2` sets it. The steam's numbers are their own group, from `src/npc/steam.ts`.

## Its debug panel button and scene

The panel's Girls tab has "A girl leaves her tea on a rack" (`src/debug/girlsTab.js`), which sets `tea.forced`, so a free girl puts one down at her next chance whether or not she would have chosen to.

Tea has no scene of its own. A scene is a list of console lines that sets something up to be judged by eye, in its area's file (`src/debug/scenes/girls.js` for a girl's), and the console has no line that sends a girl for tea, so the button stands in. The nearest scene is `grips` in that file, which has Jess holding a mug of tea. To give tea one, add a console command that sets `tea.forced` (in `src/console/tree/girls.ts`), then a scene that puts a quad in the yard and runs it. See [The debug tools](debug-tools.md).

## What the farm keeps

Nothing: a mug of tea lasts a few minutes and is gone by the next day, so the save doesn't hold it. A feature whose state should last (a girl's skill, a vehicle's wear) is captured and restored in `src/farm/farmState.ts` (`captureGirls` and `restoreGirls` for a girl's), with a test. See [What the farm remembers](farm-memory.md).

## Its FAQ answers

The player's FAQ mentions it where a player would look: the girls' section lists leaving a mug of tea on a rack among what they do on their own (`src/faq/sections/girls.ts`), the fixing section says a mug creeps off a rough engine's rack (`src/faq/sections/fixing.ts`), and the fuel section that a rack takes no load while a mug is on it (`src/faq/sections/fuel.ts`). `.claude/rules/faq.md` says when an answer is needed.

## Its tests

- `tests/tea.test.js`: the rules, with a made-up context, and that both girls have every line the rules ask for.
- `tests/chooser.test.js`: every offer kind meets a need that exists.
- `tests/steam.test.js` and `tests/looseThings.test.js`: the steam and the creep.
- `tests/mindsHost.test.js`: the host weighing a girl's choices on a stand-in game.

Nothing tests `handleTeaEvent` in `src/game.js` directly; the smoke test runs it when it makes the girls act (see [The checks](checks.md)). That is one reason features are moving into modules: a module's wiring can be tested with a stand-in game.

## Where to start reading

- **To change how often or when she does it:** the params in `src/npc/tea.ts`, or her taste for it in `OFFER_KINDS` in `src/npc/chooser.ts`.
- **To change what happens in the world:** `handleTeaEvent` in `src/game.js`.
- **To change what she says:** `src/npc/teaLines.ts`, then re-record (`.claude/rules/voice-lines.md`).
- **To add a feature like it:** copy this shape (pure rules with offers, an `OFFER_KINDS` entry, lines, tuning, a button and a scene, an FAQ answer, tests) as a module on the list in `src/features.js`.
