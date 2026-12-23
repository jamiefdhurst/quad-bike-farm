---
paths:
  - "src/world/**"
  - "src/visitors/**"
  - "src/items/**"
  - "src/workshop/**"
  - "src/effects/**"
---

# Making a new thing look right the first time

## Definition of done

The line to check before opening a PR for anything you'll see. Jamie keeps getting plain boxes.

- The issue's **Looks like** list is in the PR, every feature ticked, each one something you saw in the shot, and its **Lived in** list the same way.
- The bare-block test (`tests/bareBlocks.test.js`) passes with nothing added to a `KNOWN_` list. It fails a solid box of 1.5 m or more on every side wherever it hides (a big group, a merged mesh), a few boxes, too few triangles for the surface, and a large plain-colour model. To put a new thing under it, build it in `buildWorldModels` (`tests/helpers/worldModels.js`) with `add(kind, name, builder, call)`, where `builder` is the exported function or class itself and `call` makes the model with it. The test compares what the source exports (every `build...` function of `items`, `workshop` and `world`, every class of `items` and `workshop`) with what was actually called, so a builder that is named and not built fails. Only a thing with no model of its own goes in `NOT_MODELS`, with a line saying why.
- Every piece the change adds or alters is shot close up, its joins cropped at full size, and passes **The bar** below in `.scratch/looks-<n>.md` ("Checking the look").
- The critic's list of what looks unfinished beside the Old Pit is answered on the PR, each one fixed or said why not ("Checking the look").
- `/recheck` has opened those crops and agreed with every pass, `--solo` or not (#1495).


New areas and items used to land as plain blocks, and Jamie had to ask for detail afterwards. These rules hold, in the style `docs/style.md` sets (era, wear, colour, light), for anything new you'll see in the world: a building, a yard, a prop, a thing you carry, a fixture. Vehicles have their own, stricter rules (`vehicle-detail.md`); the girls' clothes and figures are in docs/decisions/girls.md. docs/decisions/process.md, "Making new things look right (#383)".

## Before building

- **The issue's "Looks like" list is the brief.** It names the real thing and the 8 to 15 features you'd know it by. Copy it into your plan and tick each one off before the PR. If the issue has none, write one first from the real thing (a photo if Jamie can give one, or a careful description of a real British example) and add it to the issue with `gh issue comment`.
- **Natural things come from a real British example.** A **Looks like** or **Lived in** list for anything natural (plants, stones, water, ground, a hedge bottom, a pond's edge, birds and insects) is written from a real one found by web search: a photo or a description of that kind of place in Britain (a flooded gravel pit in the Midlands, a lowland river's shingle bar), never from memory. Name the source on the issue (`gh issue comment`) with the list. Jamie found reed cards and speckled strips on Brook Meadow that passed every line of the bar (#1226, #1689).
- **Build the look first**, as its own commit, before the mechanics: it's the part that gets cut when a session runs short.
- **Look in the catalogue first.** `docs/kits.md` lists every piece of every kit (the kits by thing, the buildings', the places' and the vehicles' detail kit) with what it is, what it takes, its kinds, its far version if it carries one and its price, and `scene kits` stands them all in rows to be looked at (#1895). A piece placed in numbers goes through `placeInNumbers` (`src/world/kits/inNumbers.ts`, #2029), so a hundred cost a draw call a tile, and a detailed one can carry a plain far version (`far` on its `KIT` entry, made by its kit) drawn beyond `pieceFullDistance`: a far version changes what you see off in the distance, so it is shot near and far against **The bar** like any piece. A kit's list is its `KIT` export (`src/world/kits/catalogue.ts`): a new piece goes on it and `node tools/kitCatalogue.mjs` writes the page again, or `tests/kitCatalogue.test.js` fails.
- **Reuse the kits** before writing your own, and **the second of anything goes into a kit** (the rule of two, #1413). The catalogue (`docs/kits.md`) is where to look first, and the issue's `Kit:` line names the pieces it takes from there and the piece it adds to which kit (#2030): build from those, and if something you need is in the catalogue under another name, use it rather than the line's guess. There is a kit for every kind of thing (stone, concrete, metal, timber, walls, gates, fencing, ground, nature, the palette's materials, buildings, puffs, sounds, the vehicle detail), and a new kind of thing starts one. The first time a thing is built (a texture, a post, a gate, a wall, a stone) it may live with its building; the second time, it moves into a kit by thing in `src/world/kits/` in the same pull request that builds the second, and both uses take it from there, so no place builds its own copy of something another place already has. `/recheck` reports a piece built by hand that the catalogue already has as one to fix. The kits by thing, each in its own file:
  - **Stone** (`kits/stone.ts`, #1414): `stoneTexture(random, kind)`, the farm's stone by kind (rubble, dressed, old, new, slate, gritstone, pit).
  - **Concrete** (`kits/concrete.ts`, #1414): `concreteTexture(random, kind)`, by kind (floor, slab, poured, precast, scraped, panel, hardstanding), the worn slab's marks painted by `kits/concretePaint.ts`.
  - **Metal** (`kits/metal.ts`, #1414): `galvanisedTexture(random, kind)` (spangle, plain, bright, dull), `paintedSteelTexture`, and the trailers' `galvanised()` and `rustedGalvanised()` materials; rust is still `rustTexture` in `quarryTextures.js`.
  - **The palette** (`kits/palette.ts`, #2028): take every material from it, never make one. `paletteMaterial(stuff, { colour, wear })` is the farm's stuff by name (painted steel, galvanised, rust, cast iron, timber, painted timber, stone, brick, slate, concrete, rubber, glass, plastic), one shared material for each stuff and setting, the textured ones on their kit's texture; colour and wear are only uniforms, so no setting costs a shader program. Never dispose of one or change it after taking it. A stuff it lacks is added to it (or a kit's own material made in its kit), not made beside the place: `npm run lint` fails `new THREE.MeshStandardMaterial` and its kin, a material's `.clone()` and a material's constructor taken as a value anywhere in `src` but a kit module (`farm/material-from-kit`), and the files that made their own before it are on its list that only shrinks.
  - A new look of stone, concrete or galvanised steel is a new kind in its kit, never a texture of its own beside the place. `tests/kitsByThing.test.js` fails an exported function outside the kits whose name has a kit word, unless `tools/kitWords.json` lists it as a one-off (`allowed`, with why) or still to move (`toGo`, with its issue).
  - **Gates** (`kits/gates.ts`, #1415): `gatePostPieces(kind)` (precast, stone, timber, gritstone, bridle, square, capped, pier) and `gateLeafPieces(kind, len)` (five-bar, field, yard, steel) as pieces that `addPieces` puts into a `Parts` or a bag, or `gatePost` and `gateLeaf` as a group; `buildBridleGate` whole.
  - **Fencing** (`kits/fencing.ts`, #1415): `fencePostPieces(kind)` (line, capped, rail, short), `fenceRailGeometry(span, kind)` (sawn, board, heavy, stout), and the post-and-wire run (`wireFenceRun`, `wireFenceMaterials`, `addPost`).
  - A new gate, post or fence is a new kind in its kit, as a new stone is.
  - **Timber** (`kits/timber.ts`, #1416): `timberTexture(random, kind, colour)` (bare, painted, boards), `plank` for a plank or board, and `boardedWindow` with `addBoards` for a window boarded with ply or planks.
  - **Walls** (`kits/walls.ts`, #1416): `drystoneWall({ sides, heights, fixedBox, random })` along any line with a gap for a gate, laid otherwise by `look`, `stone`, `cap` and `collider` (the village's walls, #1906), and `blockTexture` with `blockWallGeometry` for a farm building's block walls.
  - **Ground marks** (`kits/ground.ts`, #1416): `oilStainTexture(random, kind)` (pool, blot) and `gratePieces(kind)` (road, gully) as pieces for `addPieces`, or `buildDrainGrate` for the road grate whole.
  - A new look of timber, a new wall or a new mark on the ground is a new kind or a call in its kit, as a new stone is.
  - **Nature** (`kits/nature.ts`, #1688): rocks, stones, plants, weeds, reeds, heather, gorse, tussocks and dung. `rockGeometry(random, detail)` with `rockMaterial(random, kind)` for a rock or a boulder, `stoneModel` for a loose cobble, `chippingGeometry` for chips and gravel, and the plants' one atlas (`plantAtlas`, `plantMaterial`) with its models (`reedModel`, `rushModel`, `sedgeModel`, `tussockModel`, `thistleModel`, `dockModel`, `birchModel`, `rootTangleModel`, `cowpatModel`). A new stone or plant is a model in this kit drawn from its atlas, never a lump or a texture of its own beside the place. `tests/natureKit.test.js` fails a new `IcosahedronGeometry` outside the kit until it is listed as not a stone or taken from the kit, and fails any other file's plant atlas.
  - **Buildings** stay in `villageKit.ts` (gabled shells, roofs with eaves and gutters, chimneys, sash and bay windows, doors, porches, dormers), with `outbuildingProps.ts` (`worldBox` with tiled UVs, corrugated) and `villageTextures.ts` (brick, clay tile, paving, signs, notices); the vehicle detail kit in `src/vehicle/detail/` (bolts, cables, hoses, lamps, hinges, handles, grilles, decals) works on anything.
  - **Puffs** (`src/effects/puffKit.ts`, #1896): `PuffPool`, one pool of soft particles that rise, spread, fade and take a colour, kept off the ground, in the smoke's shape (`SMOKE_SHAPE`) or the dust's (`DUST_SHAPE`). The exhaust smoke, the engines' steam, the fires' smoke, a breath and the dust are pools of it (the mug's wisps of steam, `src/items/mug.ts`, are still their own, #2032): the next thing that smokes, steams or throws up dust is a pool with its own params (or a new shape), never a particle system of its own.
  - **Sounds** (`src/audio/soundKit.ts`, #1896): heard, not seen, but a place isn't lived in without them. A place's sound is settings for `PlaceBed` (its layers, panners and calls, read from the place's heard function in `src/world`), a creature's call goes out through `WorldCaller`, and the calls more than one place makes (the owls, the pond's drip and frogs, the pit's and the village's rook, a passing car) are taken from the kit, never written again beside the place. The river's and the farm's rooks and the farm's wren still sound different from the kit's and are their own, and the river, the dairy, the yard and the moor still build their own beds (#2032).
  - **A place's kit** (`yardKit.ts`, `dairyKit.ts`, `orchardKit.ts`, `entranceKit.ts`, `bayKit.ts`, `relicKit.ts`) keeps only what is that place's own, built from the kits by thing. Something new that fits none of these starts a kit of its own in `src/world/kits/` when its second use comes, in that use's pull request, with its `KIT` list so the catalogue shows it.

## Lived in

What makes the Old Pit feel finished beside Brook Meadow is not its detail but the small things that say what happens there (#1689). Every issue that builds or reworks a place has a **Lived in** section, under its own heading, listing 5 to 10 of them:

- **What happens there:** what was left by whoever uses it (a feed bag folded under a stone, a rope swing, tyre marks into the gateway, a trough's worn ground, a dumped fridge in the reeds).
- **What moves or sounds there:** birds, insects, water, wind in the grass, animals, something left running (a pump, a radio in a shed).

The build ticks each off as it does the **Looks like** list: a row each in `.scratch/looks-<n>.md`, seen in a shot or heard in the game, and the list in the PR. An issue without one gets one written by the session before it builds, from a real example (above), and added to the issue with `gh issue comment`. `tools/issueLint.mjs` fails a `🌾 world` issue filed from #1700 on that places something with a **Looks like** list and has no **Lived in** section of at least five, unless it says `Lived in: none` and why.

What a new piece costs to draw is settled on its issue before it is built, on a `Cost:` line (draw calls, triangles and materials at most, what runs each frame, when it is built; `.claude/commands/idea.md` step 3, #1788), and the build is measured against it with `node tools/cost.mjs <name>`. Detail spent where you look is what the bar asks; the price says how much of it the frame can carry.

## How detailed

Work in three passes, like a real modeller, and don't stop after the first:

1. **Outline and size.** The real thing's proportions in metres (a door is about 2 m by 0.9 m, a pub sign about 1 m square on a post at 3 m). Get the silhouette right: roof pitch, overhangs, a lean-to, steps.
2. **Trim.** Everything that frames or edges the outline: frames round openings, cills, lintels, fascias, copings, plinths, gutters, posts and rails, rims and lips. Most of "looks like a block" is missing trim.
3. **Small detail.** The things that say someone lives or works there: signs and notices, a bin, a bucket, a hose, a light, a meter box, a doormat, weeds at the foot of a wall, stacked crates. A few in every area, placed where they'd really be.

And these, every time:

- **No visible object is one plain box.** Give it an edge: a bevel, a frame, a lid, a lip, a split into two parts. Something that is truly a box (a crate) gets its planks or battens.
- **No flat single colour on a large surface.** Use a canvas texture with variation (the kits have them), or at least two tones. Rust and dirt go in the texture, not as a separate tint.
- **Nothing floats and nothing has a see-through gap.** Stand things on the ground at the ground's height there (`terrainHeight`), overlap pieces where they meet, and embed attached parts a few millimetres so they don't flicker.
- **Lettering is readable** and on flat faces, never a real brand's name.
- Spend the detail where you'll see it from: walking past and riding by, not the roof's far side or underneath. Name the set piece in `farDetail.ts` (`world.md`) so the detail costs nothing far away.

## The bar

What every piece you can see must pass, near and far. Jamie found each of these missing on the neighbour's yard after it had passed "one look" (#1200, #1495): a hen house roof upside down, balls for hens, pipes that stop short of what they feed, a fan's grille floating off its housing, a gate's leaves that don't meet, a public postbox on a private wall, a street light in a farmyard.

- **Textured.** Its own texture with variation, made for what it is: no flat colour on a surface bigger than a hand, and no texture or part borrowed from something else that it isn't (a house door on a parlour, the lane's tarmac blur on a drive).
- **Joined.** Every part meets what it fixes to or feeds: pipes into the tank or wall, downpipes to the gutter and the ground, gate leaves to their posts and each other with a latch, rails to their posts, a track to the slab it runs onto, a grid to the fence line. No gap you can see light through where the real thing is solid.
- **The right way.** Roofs pitched up, hoops round the climber, signs facing who reads them and on the side they'd be (the left as you drive in), doors hinged on the side that opens.
- **Grounded and whole.** Nothing floats, nothing passes through another (a post through its sign), nothing is cut off by the ground or a wall.
- **Steady.** No flicker or tearing from the seat or across a yard: two surfaces close together get a real gap or one is moved into the other (the coplanar test finds the near ones; distance shows the rest).
- **Readable.** Lettering inside its board, the right size for the board, on a flat face or wrapped to the curve it's on.
- **Natural, not placeholder.** Plants, stones, water and ground are shot side by side with a named reference in the game that passed: the Old Pit's stones and growth (its heaps grown over with birch and buddleia, the reeds round its pond, its walls' beds and scree; the reference shots in "Checking the look"). It fails if any of it is a cross of cards, an untextured lump, a part floating off its stem, a hard-edged strip or a faceted edge, however well it passes the lines above. Name the reference shot in the piece's cell.
- **Belongs.** It is what a real British farm of that kind has there, at that size: a private letter box on a farm's wall, floodlights on a parlour, hens that are hens. If you'd not find it there, it goes.

## Checking the look

Piece by piece, not place by place. A whole yard from four sides hides the coop round the back. A unit test can't tell a shop from a block, so this is the exception to CLAUDE.md's "no screenshot rounds".

- **List the pieces.** Every separate thing the change adds or alters that you'd see (each builder it calls, each part named in the Looks like list: a parlour's door, its fan, its windows, its downpipe), one row each in `.scratch/looks-<n>.md`, with a column for each line of **The bar** and one for the Looks like features it carries.
- **Shoot every round on the bench** (#2155): `node tools/limit.mjs 5 node tools/bench.mjs --piece <name>` builds the piece alone under the game's sky, sun and fog (`--time`, `--weather`, `--pose` for its module's `BENCH_POSES`) without loading the game, and writes four sides, a close-up, any `--crop x,y,w,h` at full size and a contact sheet to `.scratch/shots/<name>/` in seconds. A new piece goes on the list in `src/debug/benchPieces.ts`, or is named as a kit piece or a vehicle's id. `bench.html?piece=<name>` on the dev server, open by hand, rebuilds the piece in place on every edit.
- **Then shoot it once in place, at the end,** for how it sits among its surroundings: in the running game with the overlay cleared and the HUD hidden, in daylight: `node tools/shot.mjs --name <group.name>` for a named group, or `--at <place>` with `--eye`/`--look` (and `--fov` to crop in) for a piece merged into its place's group. It starts its own dev server, clears the overlay and checks it is gone, hides the HUD, hides whatever stands between the camera and the target (it prints what it hid and puts it back; `--keep` leaves it in) and writes the shots and a contact sheet to `.scratch/shots/<name>/`. Then one more from where a player sees it (the saddle on the lane, across the yard) to show what flickers or vanishes at distance, and one at dusk if it has a light.
- **Crop every join** at full size from the originals (never judge from the contact sheet): where it meets the ground, the wall, the post, the pipe, the next piece. Put each crop's path in its cell.
- **Judge each cell** pass or fail against the bar, in a word or two ("pipe stops 10 cm short of the tank"). Fix what fails and shoot that piece again. **A round fixes every failing cell together and shoots once** (Jamie, 23 December 2026: "you can change multiple things at once without needing to validate, to speed things up too. Bunch things together if you can, as long as you know how to fix it if it goes wrong"): several changes at once, one bench run, and each round committed so it can be reverted. Go round until every cell passes, three rounds at most on one approach. **A piece still failing after three means the approach is wrong, not that the rounds ran out** (#955): write in the table why it failed, scrap it, and build the piece again a different way from a real reference (a photograph found by web search, not a tweak of the same build), free to rebuild what it hangs on (a crown's boughs, a bush's core) while its place and collider stay where they are, then up to three rounds on that. Only when a second approach has failed too does it go to Jamie as one of `/todo`'s stops, with both approaches, why each failed and their crops. Nothing failing goes into the PR as done (#1763). Jamie, 23 December 2026: "I don't think we should stop [...] If you need to scrap it and start again then do so".
- **Then the critic.** Once every cell passes, launch a fresh Opus subagent (the Agent tool, `subagent_type: "general-purpose"`, `model: "opus"`, not a fork) and give it only the change's shots and the Old Pit's reference shots: no issue, no table, no code. Ask it to list at least ten things that look unfinished, empty, placeholder or fake beside the pit, each with the shot it is in. Fix each one and shoot it again, or say on the PR why not, a line each. The reference shots, taken fresh in the worktree so they show the pit as it is now, from eye height on its floor (the farm of `shot.mjs`'s default seed; `--at` alone frames the pit from below its rim and treats its growth as in the way and hides it):
  ```
  node tools/shot.mjs --at pitpond --eye 294,-28.3,-265 --look 303.5,-30.3,-275.8 --out ref-oldpit-pond
  node tools/shot.mjs --at pitpond --eye 300,-28.5,-272 --look 276,-26,-245 --out ref-oldpit-wall
  ```
  The first is the pond with its reeds, rushes and drums; the second the walls' beds and scree, the heaps and the relics.
- **Then `/recheck`** (`/todo` step 8), which reads the table and opens the crops. Attach the table and the crops to the item's section of the walk for its place, and say in the PR summary what you looked at. What only the running game can settle (how it feels to ride past) goes on the walk (`/todo` step 12).

## Light and size

- **Lit like the world.** Everything in the world uses a lit material (`MeshStandardMaterial` or the like). Only things that give light (a lamp's lens, fire, a screen) or the sky are unlit; an unlit material on anything else glows at night and in shade. #414 adds a test with the named exceptions.
- **The right size.** Build to real sizes: doors about 2 m by 0.9 m, a step about 18 cm, a bench or worktop about 0.9 m, a seat 0.45 m, things you carry their real size against the player's eye height and the girls' height. #414 adds a table of real sizes for the world (like the vehicles' `REAL_SIZES`) and a test; until then, check against a real example.

## Checked by a test, not by eye

Anything you build from boxes and planks gets two tests before the PR, because a look at one angle will not find these:

- **No alpha fighting.** Build it in a test the way `tests/hutModel.test.js` does and run `coplanarOverlaps` (`tests/helpers/coplanar.js`; pass `textured: true` when its own surfaces are textured) over it: no two faces of the same way may lie within 3 mm of one plane and overlap. The shepherd's hut shipped with 87 of them (its back, roof edge, door and window) because nothing ran this over it. Fix by moving a part a few millimetres into its neighbour or making it a little narrower, never by ignoring the pair.
- **You can get in.** If you can walk onto, into or up it (steps, a doorway, a floor you stand on), put its colliders in a Rapier world with the player's capsule and controller and walk in, as `tests/hutEntry.test.js` does. A capsule has a round bottom and does not autostep a tall riser or a tread narrower than itself.
