---
paths:
  - "src/core/input.ts"
  - "src/hud/**"
  - "src/items/**"
  - "src/workshop/**"
  - "src/game.ts"
---

# Controls: one way to use things

Anything you can use, pick up, hook, switch or talk to follows one rule, so the game feels like one game. docs/decisions/process.md, "Pulling the game together (#417)". #416 audited every binding against this (the audit and Jamie's answers are on the issue). The map is `src/input/controlMap.ts`, held by `tests/controlMap.test.js`. An entry with a fourth part names the piece of #416 still to move it (none now). Follow the rule for anything new and don't copy an outlier.

## The rule

Each context has its own key map, and within a context a key means one thing: **on foot**, **riding** (driving any vehicle), **on the back** (a girl driving), **a close-up screen** (a board, the bench, a shelf, the map) and **photo mode**.

- `E` (press) uses a **thing** you're looking at: pick up, open, read, switch on or off, hook on or off, ring, get off. `Space` on foot gets you **on or in** the vehicle you're looking at (ride it, its back seat, the back or the bench beside her, asking her to pull up); a vehicle's interactable carries it as `board` and its prompt as `{ action, key: 'Space' }`. `Enter` is for **people**: looking at a girl, from anywhere including the seat, it opens her wheel; looking at nobody it opens your own (races and the rest).  On the back `E` gets off once she has stopped and `Enter` talks to her. A girl's interactable carries `person` and an `Enter` prompt (`{ action, key: 'Enter' }`); `E` ignores it.
- Hold `E` does anything that takes time: pour, fill, wash, fork, bleed, strap, tip out. The prompt says "hold".
- `G` puts down what you hold.
- `B` backs out or cancels: close a screen, go back a step, leave photo mode. Riding, `B` is the vehicle's reverse.
- **Getting on is `Space` and getting off is `E`** (#2119). On foot `E` works a vehicle's parts, its seat, its bonnet and what you hold, so a press that missed a part used to put you on it and stop the job; with getting on on a key of its own no press of `E` can. Getting off (and moving to a free seat) stays `E`, because in the seat `Space` is the parking brake, and the press that gets you on is an on-foot frame's, so it never works the brake as well (`pressSpace`, `src/player/getOnOff.ts`).
- Riding, the vehicle's own controls keep their keys (`K` key, `R` crank, `O` pull-start, `P` lights, the choke, gears, 4WD, the horn), and kit worked from the seat (the winch's `X`) is a vehicle control.
- `T` works a vehicle's or trailer's kit (tip, fold, drop a tailgate, right a tipped quad), from the seat or beside it. `J` hooks a trailer on from the seat; on foot it is `E` at the drawbar.
- A close-up screen is closed by `B` and `Esc` only. `E` acts on it, `G` does nothing there. Rows are picked with `W`/`S` or the arrows and pressed with `E`; a page turns with the arrows. No letter shortcuts.
- A new act fits one of these. If none fits, it's a decision: ask Jamie, don't take a free letter.

## Every act

- **A prompt.** Everything you can use shows the prompt (`hud.setPrompt`) when you look at it: the key, "hold" if it is one, and what it does, using the glossary's name for the thing ("E  Pick up the jerry can"). `Interaction.add` refuses a thing with no `prompt()`; `src/interaction/prompt.ts` is the one shape (`{ action, hold, keys }` for an act, `{ info, keys }` for a reason you can't), and the HUD draws every prompt from it. Write new prompts in that shape; a string is an E action and `{ text }` a reason.
- **Feedback.** It makes a sound and shows a change, and a girl reacts where she'd notice. A toast is not feedback for something you can see happen (`interface.md`). `Interaction.add` refuses a thing with no `feedback`: a cue from `src/audio/useAudio.ts` (`pickUp`, `putDown`, `latch`, `paper`; the dispatcher plays it, or a function choosing one), `'own'` when the act already has its own sound and change (say which in a comment if it isn't obvious), or `'hold'` when only holding E works it and the hold has the sound. Putting down with `G` plays `putDown` for everything. A new kind of cue is a new entry in `useAudio.js`, not a one-off oscillator.
- **A message names the action, never the key** (#1898). A prompt, a toast, a status line, a close-up's hint line, a board or a scene's note writes a key as its token, the cap in square brackets (`'Hold [E] to fill the jerry can'`, `'[G] put it down'`), and whatever shows it puts it through `keysIn` (`src/input/keysNow.ts`), which names the key that does it now, or the pad's button. A new place that shows text calls it too. `tests/keyWords.test.js` fails a key typed into a string anywhere in `src` but `src/input` (the key map and the pad's own text), `src/hud/radialPad.ts` (which names the pad's buttons) and the FAQ.
- **Listed.** The key goes in `src/hud/controls.ts` (the help and the FAQ read it) and the FAQ answers how to do it (`faq.md`).
- **Names** come from `docs/glossary.md`: one name for each place, thing and job, in prompts, toasts, the girls' lines, the FAQ, the guide, the console and the panel. A new thing gets its entry there first, and `tests/glossary.test.js` fails on a variant it lists (a girl's line that has one needs re-recording: `voice-lines.md`).
- **The map.** A new key goes in `src/input/controlMap.ts` in its context, with `src/input/keyMap.ts` if it can be remapped.
