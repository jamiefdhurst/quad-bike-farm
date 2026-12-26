# The world

Everything on the farm that isn't a vehicle, a girl or you: the ground, the fields, the roads, the buildings, the props, the weather and the day. It lives in `src/world/`, which sits below the vehicles and the girls in the layers (see [the map](README.md#the-folders-of-src)), so a vehicle can ask the world what is under its wheels and the world never asks a vehicle anything.

```mermaid
flowchart TD
  plan[docs/farm-plan.md<br/>the plan] -.-> layout[world/layout.ts<br/>where everything is]
  layout --> heights[terrainHeight.ts<br/>the ground's height]
  layout --> fields[fieldPlan.ts, fields.ts<br/>fields, hedges, tarmac]
  layout --> roads[roads.js<br/>every road]
  heights --> ground[groundTiles.ts, terrain.ts<br/>the drawn ground]
  fields --> paint[groundPaint.ts, groundTexture.ts<br/>the ground's paint]
  layout --> props[props.ts buildProps<br/>every builder]
  props --> far[farDetail.ts, tiledInstances.ts<br/>what is left out far off]
  world[world/world.ts World] --> heights & fields & roads & ground & props
```

## The layout: `src/world/layout.ts`

Where everything on the farm is, in one file. The farm is the one on `docs/farm-plan.md`, and most of it is written in the plan's own metres, as the map has them (`PLAN_ORIGIN` is the middle of the yard, `fromPlan` turns a plan point into a game one): the outline, the corners and fields (each cut to the outline by `intersectPolygons` in `src/world/polygons.ts`), the gateways, the roads, and a `*_PLAN` for each place (`FARMSTEAD_PLAN`, `WOOD_PLAN`, `HILL_PLAN`, `PIT_PLAN`, `VILLAGE_PLAN`, `NEIGHBOUR_PLAN` and the rest), each with a function that lays it in game metres.

What belongs to a building (the barn's bench, the yard's tank) is written as an offset from that building's anchor, inside `at('barn', ...)`, and `resolveLayout` (`src/world/layoutAnchors.ts`) turns it into the absolute numbers every reader of `LAYOUT` uses, so moving a building is changing its anchor. `buildLayout` puts it all together. The barn stands turned a quarter, so its code is written in the barn's own frame: `barnFrame` in `src/world/barn.ts` turns a point into the world's and back, `placeInBarn` hangs something on a wall, and `layout.barnLocal` (`src/world/layoutBarn.ts`) holds the barn's things in that frame.

`src/world/layout.ts` also holds the stewardship strips on the arable and the places kept for the footpaths, troughs and power line, and `layout.budgetSpots` names extra places for the frame budget. Each field's name is dealt to its farm from the seed (`namedLayout` in `src/world/fieldNames.ts`) and kept in the save. `tests/layoutSame.test.js` holds the whole layout to a fixture, so a change that moves something says so.

## How `World` builds the farm: `src/world/world.ts`

`new World({ layout, ... })` in `Game.load` builds the farm in this order, each part timed (`timed` in `src/core/loadSteps.ts`):

1. **Heights** (`createTerrainHeight`, `src/world/terrainHeight.ts`): the ground's height anywhere, from the layout's hills, banks, cuttings and the road levels. The village levels its buildings and car park as pads (`src/world/village.ts`), then the garage's corner, its forecourt and two ramps as one shelf after them (`src/world/garageCorner.ts`, which also says where the wall round it, its kerbs and its signs stand).
2. **Fields** (`createFields`, `src/world/fields.ts`): each field is a clockwise polygon with a kind, each hedge a line with gaps given as metres along it, and a gateway the two points either side of a gap. `src/world/fieldPlan.ts` builds the plan from the layout, `src/world/fieldMap.ts` answers where a point is and how far the hedge is, and `src/world/fields.ts` adds the tarmac, stubble and the rest.
3. **The river and the roads** (`src/world/river.ts`, `roadNetwork` in `src/world/roads.ts`): every road is one entry in `layout.roads`, a centreline, a width, a surface, markings, verges and junctions. `src/world/roads.ts` is the pure part and answers where the tarmac is, the nearest road, how to level the ground across one, and the points along one for traffic and the map. `src/world/roadMesh.ts` draws the lane and the village street, with `src/world/roadMouth.ts` (pure) working out where one stops at the A-road's edge: its corners, kerbs and give-way paint; the farm road is painted into the ground instead, so mud and weather lie on it.
4. **The buildings' shapes**, the sky (`src/world/sky.ts`), the ground's wear (`src/world/wearTiles.ts`) and the mud carried onto the roads (`src/world/roadMud.ts`).
5. **The ground** (`createTerrain`, below) and **the props** (`buildProps`, below).
6. **Ice** on the puddles, ponds and river (`src/world/puddleIce.ts`, `src/world/pondIce.ts`).

After that, `World` is what the rest of the game asks about the farm: `heightAt`, `mudAt`, `tarmacAt`, `surfaceFeelAt` (what a tyre feels), `puddleAt`, `inBarn`, `detour` (a way round the buildings, for the girls; which buildings is `src/world/walkedRound.ts`), and what each place sounds like from where you stand (`riverHeardFrom`, `woodsHeardFrom`, `pitHeardFrom`).

### What is placed, and where it may go: `src/world/farmPlacement.ts`

`farmPlacements` lists everything the builders stand on the farm (every hedge block and solid box, the walls, fences, gates, buildings, trees, props and landmarks), each read from the same function or layout entry its builder uses, and six rules each say why one thing is in the wrong place: in a gateway's opening, in the water, solid across a road or track, out of the field or plot it belongs to, in a reserved place, or solid inside a building. `placementBreaks(thing, layout)` asks all six; `tests/farmPlacement.test.js` runs them over the whole farm. A builder whose places were worked out in its drawing code has them in a pure function it calls and the list reads: the farmstead's kit (the garden's wall, the yard's gates and gear, the stackyard, the floodlight pole) in `src/world/yardPlaces.ts`, a drystone wall's pieces in `src/world/wallLay.ts`, and `tests/farmsteadKitStill.test.js` holds what those five builders stand to the numbers they stood at before. The same goes for Back Lane's and the A-road's hedgerow trees, gates' posts, signs and drains and the lane cottages (`src/world/lanePlaces.ts`), the Moor's fittings (`src/world/moorPlaces.ts`) and the village's street furniture, its buildings' things outside their walls and the small farm (`src/world/villagePlaces.ts`), held by `tests/laneVillageMoorStill.test.js`; and the Old Pit's relics and what grows round them (`src/world/pitPlaces.ts`), the hill's wood, gorse, seat and the hut's steps (`src/world/hillPlaces.ts`), Hollow Wood's trail and woodpile (`src/world/woodPlaces.ts`), the climbs' markers (`src/world/climbCourse.ts`) and the landmarks' posts, roller and trunks (`src/world/fieldLandmarks.ts`), held by `tests/pitHillWoodStill.test.js`. Where a builder deals its places after making textures from the same stream, the list skips those draws by a count its test pins.

## The ground: tiles and paint

`src/world/groundTiles.ts` is the pure part; `src/world/terrain.ts` draws it.

- **The grid.** `layout.ground` is a rectangle of whole metres, sampled once at 1 m into a `GroundGrid` that is both the one Rapier heightfield and what every drawn tile reads. The grid is worked out in Web Workers while the models load (`src/world/groundSampler.ts` shares the columns out, `src/world/groundWorker.ts` is each worker, running the same `src/world/terrainHeight.ts` on a copy of the layout), and on the page if workers can't run.
- **The tiles.** The drawn ground is tiles of about 64 m at 1, 2, 4 or 8 m by distance, built nearest first as you move (`World.update` runs `terrain.update` in the frame guard), each tile's edge laid on its coarser neighbour's line so they meet. The coarse tiles of each 256 m region are merged into one mesh, as a draw call costs more than their triangles. The ring of coarse ground beyond is `layout.outerMargin`.
- **The paint.** The ground is painted a tile at a time as you come near: `src/world/groundPaint.ts` says which tiles, nearest first, a few milliseconds a frame, and `src/world/groundTexture.ts` paints a window of the ground onto a canvas, every random number belonging to its cell or item so windows agree. Under it is one coarse painting of the whole farm. The tarmac map for the shine is made only near roads (`src/world/roadWet.ts`).
- **Nothing made in play.** A tile's mesh comes from a pool of geometries refilled in place, and a painting from a pool of slots (a canvas, its texture and a material), both made at load as many as can be wanted at once (`tilePoolSizes`, `paintPoolSizes`), and shown in the panel's "Ground pools" line.
- **The first view.** After the shaders, `Game.primeView` builds and paints the tiles the first view wants from where the camera is, a slice at a time (`TileSet.primeView`, `PaintSet.primeView`), so play's first seconds build no ground.

Tests: `tests/groundTiles.test.js`, `tests/groundPaint.test.js`, `tests/groundPaintWindows.test.js`, `tests/roads.test.js`, `tests/polygonFields.test.js`.

## The props: `src/world/props.ts`

`buildProps(ctx)` runs every builder in turn: the barn, the hedges, the gates, the lanes, the yard's furniture, the bales, the outbuildings, the neighbour's farm, the Moor, the A-road, the village and the rest. Each is timed by name, and each draws its random numbers from its own stream (`streamFor` in `src/world/propStreams.ts`, from the builder's name), so adding a builder doesn't move anything another builder placed. The trees and bushes every builder asks for are scattered once at the end (`src/world/scatter.ts`).

The shared pieces a builder is made from are the kits in `src/world/kits/` (fencing, gates, timber, stone, walls), so a new prop reuses them rather than starting from boxes (`.claude/rules/looks.md`). Every kit module, there, in `src/vehicle/detail/` and the places' kits, exports `KIT`, the list of its pieces (`src/world/kits/catalogue.ts`), gathered in `src/debug/kitList.ts`: `node tools/kitCatalogue.mjs` writes them into `docs/kits.md` with each piece's price, and `scene kits` (`src/debug/kitLineup.ts`) stands them all in rows (#1895). Materials come from the palette, `paletteMaterial` in `src/world/kits/palette.ts` (the farm's stuff by name, one shared material for each setting), or from a kit: the lint fails one made in any other file (`farm/material-from-kit`, #2028). The barn's machines and racks, the jack and the cones take theirs from the Workshop kit, `workshopMaterial` in `src/world/kits/workshop.ts` (painted, bare and heat-coloured steel, rubber, plastic, worn by setting, #738).

What is only drawn near you and not needed for the first view (the grass, the stubble, the Moor's plants) goes on the props' `later` list, which `World.buildLater` builds behind the start card.

## What is left out or merged as you move

The farm is too big to draw all of it every frame, so six things decide what is drawn, each run in `World.update`:

- **Ground cover by tile** (`src/world/tiledInstances.ts`, `DrawDistance`): anything scattered in numbers is an instanced mesh per tile of 30 m (hedges and trees 60 m), so the renderer leaves out a tile out of view, and the draw distance hides far tiles of grass, stubble, tussocks and bracken. `.claude/rules/world.md` says anything new scattered over the farm goes through it, and a kit's piece through `placeInNumbers` (`src/world/kits/inNumbers.ts`, #2029), which draws it so and can place the plain far version it carries in the same tiles; `tests/kitInNumbersDrift.test.js` fails a kit piece handed to `tiledInstances` or `instanceModel` by hand.
- **Far detail** (`src/world/farDetail.ts`, `FarDetail`): whole set pieces beyond a distance from their nearest edge (`SET_PIECE_NAMES`), the barn's loose props beyond a short one (`BARN_PROP_NAMES`), and for each vehicle its small parts and then its shadow. The village, its approach up the lane, its garage (`src/world/garageFar.ts`) and the neighbour's farm each have a cheap far version (`src/world/farVersion.ts`) swapped for the full one close up, each on its own edge, and so does a kit's piece placed in numbers that carries one, tile by tile beyond `pieceFullDistance` (`pieceSwaps`, found in the scene once the world is built). The distances are in the graphics params (`src/core/graphics.ts`).
- **Merging what stands still** (`src/world/staticMerge.ts`): a parked vehicle, the barn or the animals' pens is hundreds of small meshes, so the ones that have held still for a couple of seconds are merged by material into one mesh each, and one that moves (a wheel, a door) drops out of the merge. The first merges are made behind the start card (`mergeAhead`). A place that never moves at all (the village, its approach, its garage and the cars parked there, `userData.still`) is merged once for good there (`settleStill`) and never looked at again, nor its matrices worked out (`holdMatrices`).
- **Vehicles and scenery that stand still** (`src/world/standStill.ts`, `StandingVehicles`, run from `FarDetail`): the own `updateMatrixWorld` of each vehicle, and of every other child of the scene with six parts or more but the animals and people, is wrapped, so every frame it compares each part with how it was when its matrix was last worked out and works out only what changed, with what hangs on it. Nothing has to say it is about to move a part. What never moves in what it hangs on isn't compared: a tile of `tiledInstances`, and a mesh its builder marks `userData.placed` (the ground's tiles), so moving one of those alone would not show. A part hung on or taken off is told by three.js's `childadded` and `childremoved`, heard once for every object rather than by a listener on each. While the renderer walks the scene (between `scene.onBeforeRender` and `renderer.render` returning) its `children` are only the parts that are drawn: the merge's originals and the specks are out of it, and back before anything else runs. A mirror's picture, which hides things for itself, is drawn with the tree whole. So nothing outside a draw ever sees the short list, and a callback a mesh runs as it is drawn (`onBeforeRender`) must not go looking through a vehicle or a piece of scenery. `standStill` in Graphics switches it off, and `perf` and the Frame time folder count what is walked.
- **Far hedges and trees in big tiles** (`src/world/farBatch.ts`): the far hedge strips, oaks and bushes of many 60 m tiles are drawn as one mesh a big tile, rebuilt only where a tile has swapped between near and far.
- **The ground's tiles**, coarser with distance, above.

## The weather and the day

`src/world/weatherHost.ts` holds the weather switches, the time of day, the wind and the snow coat; `src/world/weather.ts` is the weather itself and `src/world/daylight.ts` the sun and the light by the hour. `World.setWeather` hands it to the ground, the sky and the stream. `Game.load` sets the day up through `src/world/dayHost.ts`, each call where its block was so a seed deals the same day: `setUpDate` before the world is built, `setUpTimeOfDay` once the vehicles' history is dealt, `dealWeather` (the weather, temperature, forecast and wind, from the layout's stream after every vehicle), `setUpSky` (rain, thunder, snow and the snow coat) and `setUpWeatherHost` (the host and the falling leaves). Each frame the day moves on in `src/world/daylightFeature.ts`, and the rain, the snow, the barn's bulb and the dimming of what is drawn in its own light in `src/npc/weatherFeature.ts` (in `npc`, as the girls remark on the stream).

- **Mist and rainbows** (`src/world/mist.ts`, `src/effects/rainbowView.ts`, run by `src/world/mistFeature.ts`, which is `game.mistHost`). About six games in ten have a mist morning: on a cool, still morning a low mist lies in the barley field's hollow, thickest in the first hour after sunrise and burnt off over the next couple, sooner on a warm day; wind or rain clears it, and it doesn't form in snow. After a proper shower, once the sun is out, a rainbow can stand opposite the sun, taller the lower the sun. "Mist" and "Rainbows" in the Tune tab set them; the console has `weather.mist` and `weather.rainbow`.
- **Fumes in the barn** (`src/world/barnFumes.ts`). Running an engine indoors fills the barn with haze; it takes about a minute of idling to get thick and a few minutes to clear.

## Where to start reading

- **To put something new on the farm:** its place on `docs/farm-plan.md`, then its entry in `src/world/layout.ts`, then a builder in `src/world/props.ts` made from the kits in `src/world/kits/`, and `.claude/rules/looks.md` and `.claude/rules/world.md`.
- **To move something:** its anchor or `*_PLAN` in `src/world/layout.ts`; `tests/layoutSame.test.js` will say what moved, and `tests/farmPlacement.test.js` whether it now stands somewhere it shouldn't.
- **To change how the ground looks:** `src/world/groundTexture.ts`; how it is built, `src/world/groundTiles.ts`.
- **To change what a tyre feels:** `surfaceFeelAt` in `src/world/world.ts` and `src/world/surfaces.ts`.
- **To find why something far off is missing:** `src/world/farDetail.ts` and the distances in `src/core/graphics.ts`.
