# The girls

Amy and Jess are the same code with different settings: one model, one set of behaviours and one voice system, each girl with her own name, look, personality, lines and recorded voice (`src/npc/characters.ts`). Everything about them is in `src/npc/`, which sits above the vehicles and the world in the layers, so a girl can ask about a quad and the world, and neither asks about her. `.claude/rules/girls-minds.md` has the rules for changing what they do.

A girl is four layers, from the bottom up:

```mermaid
flowchart TD
  mind[her mind<br/>needs.ts, chooser.ts, mindsHost.ts<br/>what she wants and chooses] --> body[her body and states<br/>companion.ts, stateMachine.ts<br/>walking, seated, driving...]
  body --> rig[her rig<br/>characterRig.ts, the pose and IK]
  mind --> voice[her voice<br/>companionVoice.ts, chatter.ts<br/>what she says]
  clothes[her clothes<br/>outfits.ts, outfit.ts, fitter.ts] --> rig
```

## The companion and her states: `src/npc/companion.ts`

`Companion` is one girl in the world: her model and rig, where she is, what she is doing and the requests you can make of her. What she is doing is a small state machine (`src/npc/stateMachine.ts`, `this.fsm`): `idle`, `walking`, `pranking`, `starting` (a quad), `mounting`, `seated` and `dismounting`, plus the states for driving, the hay ride, being thrown off and resting, each set brought in from its own module (`src/npc/companionDriving.ts`, `src/npc/companionHayRide.ts`, `src/npc/companionThrown.ts`, `src/npc/companionResting.ts`). The other `companion*.ts` files are her moves, each a mixin on the class: carrying, climbing, waving, warming her hands, shivering.

- **Requests are methods.** You asking her to do something (ride on the back, drive, come here) is a method on `Companion`, and `getActions()` says which ones your wheel shows now. To add one, add a method and an entry in `getActions()`, plus a state if it needs one. The wheel itself, with the slices that aren't hers (come here, the vehicles, the quads), is `src/interaction/girlWheel.ts`; asking her and the girls (a race, "I'll be a minute", a go on a big vehicle, her asking you along) is `src/npc/askingHer.ts`, and the bell's recall and sending them home `src/npc/callingBack.ts`.
- **Whether she is free** (`src/npc/availability.ts`). One answer every feature asks, `companion.availability()`, rather than each checking her state and its own flags.
- **What she looks at** (`src/npc/attention.ts`). Each frame she is handed who and what is about, scores each by how much it would catch a real person's eye, and holds her look on one for a moment. What she can see is `src/npc/sight.ts`.
- **Getting where she walks** (`Companion.walkToward`). Straight at it, steering by probes ahead and round the buildings `World.detour` knows (`src/npc/detour.ts`, the list in `src/world/walkedRound.ts`); a walk that gets her nowhere for a few seconds re-routes, and one of her own that keeps getting her nowhere is given up (`src/npc/walkStuck.ts`, run twice a second by `walkStuckFeature`).
- **Her rig** (`src/npc/characterRig.ts`). The skinned model, its bones posed from her state and moves, arms reached with IK (`src/npc/armIK.ts`).

Each frame, in the "girls" stage, `Game.frame` calls `Companion.update` with what is around her, and then her voice's update.

**Building them** (`src/npc/girlsHost.ts`). `Game.load` builds the girls with five calls, each where its block stood so nothing is dealt in another order: `buildGirls` (each girl, her voice, the Enter that talks to her, and favour, rows, the romance, skills and places), `settleGirls` (where she sits and dozes, the favours, pranks, rev-offs and horns), `girlsWays` (the quads' names and whose is whose, lessons, outings, sights and showing off), `hangGirlsKit` (the jumpers, coats and helmets on the barn's rail and hooks) and `dressGirls` (what each has on today, dealt from the farm's seed).

## Her mind and needs

- **Needs** (`src/npc/needs.ts`). Nine, each 0 (met) to 1 (pressing): `warmth`, `company`, `excitement`, `rest`, `sleep`, `purpose`, `attention`, `hunger` and `dry`. Each builds and is met as she goes about the farm: warmth rises with the chill and is met by an engine, a cab or the barn's roof; company rises with nobody near and is met by you or her friend.
- **Choosing** (`src/npc/chooser.ts`). Features offer what she could do now; each kind of offer says which needs it meets and by how much (`OFFER_KINDS`). Every couple of seconds while she is free she weighs them, the needs each meets times its weight (her taste for it) times a whim, and takes the best if it clears the bar. A new thing a girl decides to do on her own is an offer with an `OFFER_KINDS` entry, never a timer and a random number in its own module.
- **The host** (`src/npc/mindsHost.ts`). A feature on the list (`mindsFeature`, first of the girls' stage of the frame), made as `game.mindsHost`; `MindsHost.updateMinds` moves each girl's needs and mood with her day, gathers every feature's offers, and hands the one she takes back to its feature. [The worked example](worked-example-tea.md) follows one offer through.
- **Her day.** Each girl starts a game with a loose plan (`src/npc/agenda.ts`), and what she feels about you and the other girl carries over days: favour (`src/npc/favour.ts`), friction and falling out, and what she remembers (`src/npc/memory.ts`). What moves each frame of how they feel (favour, sulking, falling out, the romance, the pranks, the dares, banter, the two stood together, the girls on the back) is a feature each on the list (`src/npc/*Feature.ts`, the shapes they read in `src/npc/feelingsGame.ts`). What the chooser reads for an offer and what its event does (falling out and making up, the pair, the romance, the dares, warming up, practising, places, favours, coaching and lessons, pranks, nicking a quad, conkers and helmets) are functions of the game in `src/npc/rowActs.ts`, `romanceActs.ts`, `dareActs.ts`, `warmActs.ts`, `talkActs.ts`, `prankActs.ts` and `helmetActs.ts` (the shapes in `src/npc/actsGame.ts`), each with a one-line method on the game, where the chooser, the wheel, the panel and the console call it.

## What she says, and how a line is chosen

- **The lines** (`src/npc/voiceLines.ts`, gathering every `*Lines.ts` file in `src/npc/`). By situation: each situation (`teaPlace`, `liftThanks`) has a list of lines and a `cooldown`, the least time before the same situation can make her speak again. A line is a string to speak, or `{ sound }` for one of her recorded sounds (a sigh, a laugh). Jess's own lines are in `src/npc/jessLines.ts`.
- **Choosing one** (`src/npc/chatter.ts`, `Chatter.pick`). Whether she says anything and what, so she talks now and then but doesn't babble or repeat herself: a quiet gap after she speaks, each situation's cooldown, her chattiness and a chance, and then a line picked at random from those she hasn't said lately (the last half of the list is kept back). `urgent` skips the quiet gap and `force` skips everything.
- **Saying it** (`src/npc/companionVoice.ts`, `CompanionVoice.say`). Waits its turn if someone else is talking or the girls are bickering, says nothing while she naps, then plays the recorded line from her head in 3D, louder the further off you are, with a caption. A line not yet recorded falls back to the browser's voice.
- **The recordings.** Made by `tools/generate_companion_voice.py` into banks of about a minute each in `public/audio/` (`companion-voice-*.mp3` for Amy, `companion-voice-jess-*.mp3` for Jess, each with a JSON index), fetched and decoded only when a line in one is wanted. `.claude/rules/voice-lines.md` says how to record and commit them.
- **Banter** (`src/npc/banter.ts`, lines in `src/npc/banterLines.ts`). The two girls' exchanges: when one can start, which one, played a line at a time with a beat between speakers.

## Her clothes, and how a change is fitted

- **What she wears** (`src/npc/outfits.ts`). What each girl has on today, dealt from the day: a polo most days, some days a plaid shirt, a second polo, a shirt and tie, a cardigan or a rugby shirt, and the shorts, boots, coat and the rest.
- **Making them** (`src/npc/outfit.ts`, on the pure builders `src/npc/polo.ts`, `src/npc/collar.ts`, `src/npc/shorts.ts`, `src/npc/tie.ts` and `src/npc/garmentMesh.ts`). Each piece is cut from her own body data and skinned to her skeleton, and a refit builds only what changed. A fitting is in four parts: her head and hands (`wearHead`), her body garments (`wearBody`), what goes round her waist, legs and feet (`wearFeet`) and the coat's hood (`wearHood`).
- **A change in play** (`src/npc/fitter.ts`). Putting a coat on mid-game must not stall a frame, so the body garments are fitted in a Web Worker: `src/npc/fittingWorker.ts` (loaded with `new Worker(new URL('./fittingWorker.ts', import.meta.url))`, which the build emits as its own chunk) holds her body data and fits them there (`fitBodyRecorded`, each material a recipe and each step needing the page kept for later), and sends back each new mesh's arrays and what changed in the kept ones. The page makes the meshes out of sight and refits her in one go (`refitWithBody`), fitting the parts that need her posed body or her hair as before. The new meshes are made, their mud and shake weights put on, the coat's hood built (`hoodAhead`) and the swap made as turns in one queue both girls share, a few milliseconds a frame in the frame's "building ahead" stage (`src/npc/swapQueue.ts`), each swap the first of its frame. Loading, a change of hairstyle and everyone else are fitted on the page (`refitOutfit`), and the worker is given her again (`Fitter.adopt`). Tests in `tests/outfit.test.js`.

## Where to start reading

- **To make a girl do something new on her own:** `OFFER_KINDS` in `src/npc/chooser.ts`, a pure module with `offers` and `take` like `src/npc/tea.ts`, and `.claude/rules/girls-minds.md`.
- **To add something you can ask her:** a method and an entry in `getActions()` in `src/npc/companion.ts`.
- **To change what she says:** the `*Lines.ts` file for the situation, then re-record (`.claude/rules/voice-lines.md`).
- **To change why she talks more or less:** `src/npc/chatter.ts` and her `chattiness`.
- **To change what she wears:** `src/npc/outfits.ts` for what is dealt, `src/npc/outfit.ts` for how it is made; the Wardrobe in the panel (`src/debug/wardrobe.ts`) puts any of it on her.
