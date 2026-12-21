# Ideas turned down

Ideas Jamie said no to, with why, so they are not offered again. `/idea` reads this first and adds each new no at the end.

## Since 2026-10-14

Jamie's answers when asked for new ideas, so they are not offered again.

- Not wanted: an amphibious six-wheeler (an Argocat style). It had been suggested more than once.
- Skipped when offered: a confirm on "New farm" (it exists), tidying the TODO list's cross-references, puddles that stay and dry, a silent electric UTV, a Reliant-style three-wheeler car, a horse rider on the lane, a vet visit, a kite on windy days, a ghost run on the hill climb, an instant replay.
- New characters are women, built on the girls' model and wearing the existing clothes.
- The girls stay on the current base model (the Quaternius "Animated Woman") for now; there is no other base to move to, so improvements work on this one.
- Dropped from the TODO list: a farm hack estate (a Volvo 240 style). There are cars enough (the girls' two and yours, item 335); carrying round the farm is the Tor's and Crag's job, so item 183 is now loading the Tor's tub and the Crag's back.
- Not doing (2026-10-14): item 72, a piggyback over the ford. The girls cross on a quad now, so carrying a girl who won't wade isn't needed. The item keeps its number, marked **Not doing.**

## Performance ideas left for later (2026-10-23)

Offered alongside #372 to #375. Not wanted yet; raise them again only if the reason no longer holds.

- Reusing the sun's shadows between frames (redrawing the shadow map less often): the shadow under a moving quad or girl would lag, and Three.js has one map, so the static and moving shadows can't be split.
- Lowering the drawing resolution when a frame is slow: the cost here is sending draws, not pixels, so it would barely help.

## Bringing the old issues up to date (#422, batch 1, 2026-11-02)

Closed as dropped when the oldest 30 issues were gone through. Raise them again only if the reason no longer holds.

- A moped (a 50cc step-through style), #79: Amy has the Finch for the village. A candidate on #520 (more vehicles to buy) if variety on the cork board needs it.
- A home-made go-kart, #78: the races and the mini moto already cover messing about. Also a candidate on that issue.
- A compact tractor with a front loader, #83: the bale spike on the tractor does the lifting.
- A vehicle spec editor in the debug panel, #89: new vehicles are written as specs by a session, not tuned by hand, so it would pay back little.
- The romance as a slow thread across days (from #85): no clear first step yet. Amy's driving test (#85) and Jess saving for a bike (#519) go first.
- More variety in how far the polos are undone, #307 (dropped in batch 6): Jess is already dealt anything from none to all five, and Amy keeping hers mostly done up is who she is.

## Farm plan (2026-11-08)

- No pheasant shoot or any shooting: too big, and Jamie isn't keen on shooting animals.

## Your own hands (#201, 2026-12-01)

- Drawing your hands or gloves in first person, on the bars, the wheel or round what you carry: Jamie wants them never seen. The gloves and sleeves the quads drew on the bars looked wrong, and a hand is the hardest thing to make look right up close. Instead you see the working end of what you hold, with the grip just out of shot (`src/items/heldView.js`). Raise it again only if a hand could be made to look as good as the rest from your eye.

## The story and a gradual start (2026-12-20)

Offered beside the backstory's issues (#1995 to #2005), when Jamie asked for more story suggestions. His answer: none of them is good enough.

- Ringing a girl again on the barn's phone to tell her not to come tomorrow.
- The girls' wages paid from the tin on Fridays, so that ringing both has a cost.
- The neighbour calling by on your second day to see who is at Ruth's, and mentioning the girls.
- Ruth ringing the barn's phone on a Sunday evening to ask how things are.

## A replay from recorded inputs (#1900, 2026-12-21)

- Recording a session's inputs with its seed so a game can be played back exactly: every feature would have to step at a fixed rate and nothing could run by the real clock, a change across most of `src`, for a game only Jamie plays. Written down for the next game instead (`docs/decisions/process.md`, "A replay from recorded inputs: not for this game (#1900)"). Raise it again only if a bug can't be found without it.
