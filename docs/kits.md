# The kits

What every kit holds: look here before building anything you will see, and take it from its kit (the looks rules, "Reuse the kits").
Written by `node tools/kitCatalogue.mjs` from each kit module's `KIT` list (`src/world/kits/catalogue.ts`, #1895), so don't edit it by hand: `tests/kitCatalogue.test.js` fails when it is behind the kits.
`scene kits` stands every piece in the game in rows by kit, its name beside it.

Each piece is priced as `node tools/cost.mjs` prices a piece of the world: the draw calls, triangles and materials of one, built as its sample (of its first kind, if it has kinds). **Files** is how many files in `src` import the kit and name the piece. A texture or a material is priced as it is shown, on a panel or a ball, so its triangles are the display's, not its own.

A piece placed in numbers goes through `placeInNumbers` (`src/world/kits/inNumbers.ts`, #2029), which draws it as one instanced mesh a tile, so the hundredth costs no draw call. **Far version** names the plain one a piece carries, which the far detail draws instead beyond `pieceFullDistance` (Graphics) when it is placed that way, so the piece can be detailed close up and cost little far off.
9 pieces carry a far version: `birchModel`, `hedgeAshModel`, `ashModel`, `beechModel`, `hazelModel`, `hollyModel`, `snagModel`, `crackWillowModel`, `pollardModel`.

72 kit modules, 384 pieces.

## Kits by thing

### Concrete

`src/world/kits/concrete.ts`: Poured, precast and slab concrete textures, by kind.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `concreteTexture` | A concrete texture of a kind, drawn from a random stream | random, kind, { repeat, metres, wear } | floor, slab, poured, precast, scraped, panel, hardstanding, shuttered, bays |  | 1 | 2 | 1 | 17 |
| `castConcreteTexture` | Concrete cast round a tank, seamless across: a damp green foot and a plain face above it (`CAST_BANDS`), with no crack to repeat | random |  |  | 1 | 2 | 1 | 1 |
| `sillMaterial` | A farm doorway's poured sill, scuffed by tyres and muddy at the doors, the whole sill a page (`SILL_PAGE`), one shared material | nothing |  |  | 1 | 2 | 1 | 1 |
| `laidYardMaterial` | A whole yard's concrete as it was laid (`layYard`, laidYard.ts): bays of their own tone, cracks, patches, oil, tyre marks and mud, painted over it once so none repeats | the laid yard, where its joints' tar is painted |  |  | 1 | 2 | 1 | 1 |

### Concrete paint

`src/world/kits/concretePaint.ts`: The brush work under the concrete textures.

No pieces of its own: Only paints onto a canvas context that concrete.ts hands it: the piece is `concreteTexture` in the Concrete kit.

### Farm animals

`src/world/kits/farmAnimals.ts`: The farm's animals built one way, each a few moving parts on one painted atlas: the hens (the pig, #1398, is pig.ts, from the same animal parts; the sheep, #885, join them).

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `henModel` | A British backyard hen about 40 cm tall, facing +z: round body tipped forward, tail up, layered feathers, red comb and wattles, yellow beak, scaly legs with three toes forward; posed with henPose and poseHen | breed | hybrid, speckled, sussex |  | 7 | 6,268 | 1 | 2 |
| `henTexture` | A hen breed's painted atlas: layered body feathers, wing, tail, neck hackles, head, fluff, comb, scaly legs, beak and eye | breed | hybrid, speckled, sussex |  | 1 | 2 | 1 | 0 |

### Farm animals: the pig

`src/world/kits/pig.ts`: The orchard's pig, built as the hens are (farmAnimals.ts) from the animal parts: a Gloucestershire Old Spot sow on one painted atlas.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `pigModel` | A Gloucestershire Old Spot sow about 1.5 m long and 0.8 m high, facing +z: deep round body, lop ears over her eyes, a short broad snout with a flat wet disc, short legs on cloven trotters, a curled tail, mud on her legs and belly; posed with pigPose and posePig | nothing |  |  | 9 | 9,592 | 1 | 2 |
| `pigTexture` | The pig's painted atlas: pinkish white skin, white bristles, black spots, mud, pink ears, the snout's disc and nostrils, horn trotters, the tail's tassel | nothing |  |  | 1 | 2 | 1 | 0 |

### Stock gear

`src/world/kits/stockGear.ts`: What a farm's animals eat and drink from, and the churns their milk went in: troughs and the mud at their feet, ring feeders and milk churns.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `troughModel` | A galvanised trough: the neighbour's water trough with its ball cock, or the pig's round-bottomed feed trough with a rolled rim, cross-bars and pellets that go down | { kind: 'water', P, hx, m: { galv, glass, rubber }, finished, piped } or { kind: 'feed', random } | feed, water, piped |  | 2 | 2,520 | 2 | 3 |
| `milkChurn` | An old ten-gallon milk churn with a foot ring, a hoop, a rolled rim, a domed lid and three handles, dented, its geometries for dull galvanised steel | random |  |  | 3 | 2,952 | 1 | 2 |
| `troughMud` | The mud at a trough's foot on concrete, wet by it and trodden thin, with cattle's hoof prints through it | nothing |  |  | 1 | 2 | 1 | 1 |
| `scummedWaterMaterial` | Water that has stood in a trough, scum along its edges and straw on it, one sheet the trough's length | nothing |  |  | 1 | 2 | 1 | 0 |
| `ringFeederModel` | A steel ring feeder round a round bale: the neighbour's yard's in bars, or a field's with a sheet round its foot and a slumped, pulled-at bale | { P, m: { galv, hay }, kind, random } | sheeted, bars |  | 262 | 8,124 | 2 | 2 |
| `fieldGearMaterials` | What a trough or a ring feeder out in a field is made of: dull galvanised steel, dark water, rubber and hay, shared | nothing |  |  | 2 | 576 | 2 | 2 |

### Street furniture

`src/world/kits/streetFurniture.ts`: Wheelie bins and recycling boxes, in one material with their colours in the vertices, a private letter box and a name board for a wall, and a village street's castings in one material: a pillar box, a lamp post and a bench. And a bus stop flag.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `wheelieBin` | A moulded wheelie bin with its lid, handle, wheels and painted number, the handle side +z | colours of its body, lid and dirt, its house number |  |  | 1 | 704 | 1 | 4 |
| `recyclingBox` | A kerbside recycling box with its rim, what is in it and a net over it | colours of the box and its net, random |  |  | 1 | 560 | 1 | 1 |
| `letterBox` | A private letter box for a gatepost or a post: dark green steel, a lid, a flap over its slot, POST in white, rust at the hinge, on a black plate, the face +z | random, its paint |  |  | 3 | 348 | 3 | 1 |
| `nameBoard` | A farm's name board for a wall: cream letters on a raised dark green panel, a bare timber backing board screwed at its corners, the face +z | random, its name, its size, a place's own timber and paint for the back and edges |  |  | 3 | 152 | 3 | 2 |
| `binBrick` | A brick to lie on a bin's lid against the wind | nothing |  |  | 1 | 12 | 1 | 1 |
| `binTexture` | A wheelie bin's ribbed side in greyscale with a painted house number, tinted by its material or its vertices | random |  |  | 1 | 2 | 1 | 1 |
| `wheelieBinMaterial` | The one material every bin and box is drawn in | nothing |  |  | 1 | 288 | 1 | 5 |
| `pillarBox` | A British pillar box: a black plinth, a red body, a domed cap with a fluted lip, a hooded slot, an enamel collection plate, and a crown and POST OFFICE in relief on its door, the slot +z | nothing |  |  | 2 | 1,282 | 1 | 1 |
| `streetLamp` | A cast iron street lamp: a fluted foot with a door, collars and a ladder bar, a scrolled bracket and a glazed lantern hung from it towards +z, its number on a plate | its number, 1 to 24 |  |  | 4 | 820 | 2 | 1 |
| `busStopFlag` | A bus stop flag (diagram 970) on its own post: the plate held out to -x on clips, lettered on both faces, the stop's name under it, its face +z | its name, village or road, { times } for a timetable on the post |  |  | 2 | 626 | 1 | 2 |
| `streetBench` | A street bench with cast iron ends and weathered slats bolted through them, its seat facing +z | nothing |  |  | 2 | 1,266 | 1 | 4 |

### Safety signs

`src/world/kits/safetySigns.ts`: Danger boards, drawn with their lettering inside them, by kind.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `dangerSignTexture` | A danger sign's face: a black on yellow board with a galvanised strip for its back, or a warning triangle over a lettered panel | random, kind, heading, lines | board, triangle |  | 1 | 2 | 1 | 2 |

### Animal parts

`src/world/kits/animalParts.ts`: The shapes the farm animals are built from, shared by the hens (farmAnimals.ts) and the pig (pig.ts).

No pieces of its own: only shapes: each animal is a piece of its own kit.

### Fencing

`src/world/kits/fencing.ts`: Fence posts, rails and the post-and-wire fence with its barbed wire, by kind.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `addPost` | A line post of a post-and-wire fence, put into a `Parts` standing at (x, y, z) | parts, mats, x, y, z, { lean, slant, ... } |  |  | 1 | 12 | 1 | 1 |
| `addSpan` | The three strands of barbed wire from one post to the next, put into a `Parts` | parts, mats, a, b, random, slack |  |  | 1 | 12 | 1 | 1 |
| `fencePostPieces` | A fence post as pieces for `addPieces`, standing at its origin | kind, { lean, slant, ... } (FencePostOpts) | line, capped, rail, short |  | 1 | 12 | 1 | 5 |
| `fenceRailGeometry` | One rail of a post-and-rail fence, `span` m long | span, kind | sawn, board, heavy, stout |  | 1 | 12 | 1 | 4 |
| `wireFenceRun` | A line of post-and-wire fence: strainers and struts at the ends and corners, line posts every 3 m, three slack strands of barbed wire, or a stock fence's round posts with four taut plain strands under a barbed one | { parts, mats, points, gaps, groundY, fixedBox, random, kind } | barbed, stock |  | 3 | 108 | 3 | 2 |
| `addStrainer` | A strainer post with its strut, put into a `Parts` | parts, mats, x, y, z, the way the wire pulls |  |  | 1 | 36 | 1 | 0 |
| `barbedStrand` | One strand of barbed wire between two points, sagging | a, b, sag |  |  | 1 | 4 | 1 | 0 |
| `roundPostGeometry` | A round treated post with its sawn end, for the stock fence's timber, its foot in the ground | radius, height, sides, which sawn end |  |  | 1 | 30 | 1 | 0 |
| `plainStrand` | One strand of plain wire pulled straight between two points | a, b, radius |  |  | 1 | 6 | 1 | 0 |
| `stockFenceMaterials` | The stock fence's materials: weathered treated timber, galvanised plain wire and its bright barbed strand | nothing |  |  | 3 | 864 | 3 | 1 |
| `brightBarbedTexture` | A stock fence's barbed wire on its ribbon, finer and still galvanised | nothing |  |  | 1 | 2 | 1 | 0 |
| `barbedWireTexture` | The barbed wire drawn on a ribbon, rust and all | nothing |  |  | 1 | 2 | 1 | 0 |
| `hexNettingTexture` | Galvanised hexagonal netting (chicken wire, about 38 mm mesh) on a clear ground, a tile 15 cm each way | nothing |  |  | 1 | 2 | 1 | 0 |
| `hexNettingMaterial` | The hexagonal netting as a cut-out, both sides, its mesh kept in the small mipmaps; one shared, uvs in tiles of HEX_NETTING | nothing |  |  | 1 | 2 | 1 | 2 |
| `treadInPostGeometry` | An electric fence's tread-in plastic post: a ribbed stem, the tread and a clip at each tape height | height, clip heights |  |  | 1 | 116 | 1 | 1 |
| `treadInSpikeGeometry` | A tread-in post's steel spike, the few centimetres of it showing between the plastic and the grass | nothing |  |  | 1 | 12 | 1 | 1 |
| `polytapeTexture` | White electric fence tape, woven, its conductors as dark flecks | nothing |  |  | 1 | 2 | 1 | 0 |
| `electricFenceMaterials` | An electric fence's materials: faded plastic posts, the tape, black insulators, stout timber posts and steel | nothing |  |  | 5 | 1,440 | 5 | 1 |
| `wireFenceMaterials` | The wire fence's materials: weathered line posts, the strainers and the wire | random |  |  | 3 | 864 | 3 | 1 |

### Gates

`src/world/kits/gates.ts`: Gate posts and gate leaves by kind, the bridle gate, and the twine that ties one open.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `twineTie` | Baler twine wound twice round a gate's stile and its stake, its ends hanging from the knot | parts, material, x, y, z, how long and deep what it goes round is |  |  | 1 | 816 | 1 | 2 |
| `gatePostPieces` | A gate post as pieces for `addPieces`, standing at its origin | kind, { w, h, sink, mid, tile, cap, side } | precast, stone, timber, gritstone, bridle, square, capped, pier |  | 3 | 76 | 1 | 9 |
| `gateLeafPieces` | A gate leaf as pieces for `addPieces`, its hinge end at the origin and running along +x | kind, len, { dir, latch } | five-bar, field, yard, steel, garden |  | 11 | 132 | 1 | 7 |
| `gateStrapPieces` | A leaf's two strap hinges, bolted through, for one held shut without a latch (a latched leaf has its own), as pieces for `addPieces` | the leaf's kind | five-bar, field, garden |  | 1 | 1,048 | 1 | 1 |
| `gateHookPieces` | The two hooks out of a hinge post that a latched leaf's straps hang on, as pieces for `addPieces` | the leaf's kind, how far its hinge line is off the post | five-bar, field, garden |  | 1 | 112 | 1 | 6 |
| `gateCatchPieces` | The catch on a shutting post that a latched leaf's bolt shuts into, wrapped round the post's corner, as pieces for `addPieces` | the leaf's kind, { post, side } | five-bar, field, garden |  | 3 | 1,676 | 3 | 5 |
| `addPieces` | Puts gate pieces into a `Parts` (or anything with `add`), each in its role's material, turned and moved into place | target, mats, pieces, x, y, z, yaw |  |  | 1 | 36 | 1 | 10 |
| `gatePost` | A gate post as a group of meshes, standing at its origin | kind, mats, { w, h, sink, mid, tile, cap, side } | precast, stone, timber, gritstone, bridle, square, capped, pier |  | 3 | 76 | 1 | 3 |
| `gateLeaf` | A gate leaf as a group of meshes, its hinge end at the origin and running along +x | kind, len, mats, { dir, latch } | five-bar, field, yard, steel, garden |  | 11 | 132 | 1 | 5 |
| `chamferedPostGeometry` | A square post with chamfered edges, its texture to scale | w, h, chamfer, tile |  |  | 1 | 28 | 1 | 3 |
| `buildBridleGate` | A bridle gate between two iron-capped timber posts, swung shut, its length along z | random, fall |  |  | 6 | 1,824 | 2 | 2 |

### Ground

`src/world/kits/ground.ts`: Oil stains, drain grates, cattle grids and gravel ends for yards and roads, by kind.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `gravelEnd` | The bed of gravel a pavement or a footway ends in, as rows of places, and the loose chips over its ragged edge (shown here) | { from, to, step, clear, chips, at, sunk, heightAt }, random |  |  | 1 | 1,200 | 1 | 1 |
| `oilStainTexture` | An oil stain on a transparent ground, laid flat on the yard | random, kind | pool, blot |  | 1 | 2 | 1 | 4 |
| `slurrySpillTexture` | Slurry spilt on hard ground and dried, on a transparent ground: a ragged pool with drops thrown out | random |  |  | 1 | 2 | 1 | 1 |
| `gratePieces` | A drain grate as pieces by role (frame, sump and bars, or kerb, sump and bars), lying flat with its slots across +x | kind | road, gully, trap |  | 96 | 1,914 | 1 | 3 |
| `cattleGridPieces` | A cattle grid over its pit by role (kerb, wall, floor, steel, bearer, silt, leaves): bars across z kerb to kerb on bearers, the pit as deep as GRID_PIT_DEPTH | size, random |  |  | 9 | 2,412 | 1 | 2 |
| `pitMaterial` | A cattle grid pit's leaves, coloured in their vertices | nothing |  |  | 1 | 288 | 1 | 0 |
| `buildDrainGrate` | A road drain let into the road: iron bars in a frame, in a ring of newer tarmac over its well, with silt, leaves, a twig and grit | { id, surface, ground, verge, down } |  |  | 5 | 1,950 | 3 | 2 |
| `earthTexture` | Earth by kind: a jump's packed face with its tyre tracks and hard lip, a bank's rough side, the tracks alone, or wet mud | kind | ramp, bank, ruts, wet, cut |  | 1 | 2 | 1 | 0 |
| `wetEarthMaterial` | Wet mud for the water's edge, darkened and faded into the ground by its vertices, one shared material | nothing |  |  | 1 | 288 | 1 | 2 |
| `cutBankMaterial` | A river's cut bank, wet at the foot with the turf hanging over it, cut out along its lip, one shared material | nothing |  |  | 1 | 288 | 1 | 1 |
| `earthMaterial` | Earth's shared material of a kind, the tracks alone see-through | kind |  |  | 1 | 288 | 1 | 1 |
| `grassMaterial` | The verge's grass as a ground of its own, a tile every 1.5 m: the look bench stands a piece on it, and the small farmhouse's lawns are it | across, tile, size |  |  | 1 | 288 | 1 | 2 |
| `yellowMarkingMaterial` | The yellow of a road's markings, one shared material (the bus stops' boxes) | nothing |  |  | 1 | 288 | 1 | 2 |
| `stripedGrass` | `grassMaterial` with the mesh's own colours over it, for a lawn's mown stripes (the village street's gardens) | grass |  |  | 1 | 288 | 1 | 1 |

### Metal

`src/world/kits/metal.ts`: Galvanised and painted steel, new and rusted.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `galvanisedTexture` | A galvanised steel texture of a kind | random, kind | spangle, plain, bright, dull, field, weathered |  | 1 | 2 | 1 | 13 |
| `ribbedWall` | A site cabin's ribbed steel wall, whole, rusting from its screws, its laps and its foot (`RIBBED_WALL` is its size) | random, base colour |  |  | 1 | 2 | 1 | 1 |
| `paintedSteelTexture` | Painted steel gone to rust from the foot, one tile that stretches to the wall's height | random, base colour, rustAmount, { wear, chalk, rust, grime } |  |  | 1 | 2 | 1 | 7 |
| `dentIn` | A dent pushed into a round side, deepest at its middle and easing out, as a tin dropped on its side keeps | geometry, angle, y, depth, reach |  |  | 1 | 1,728 | 1 | 2 |
| `galvanised` | Hot-dip galvanised steel for the trailers' metalwork, one shared material | nothing |  |  | 1 | 288 | 1 | 18 |
| `rustedGalvanised` | Galvanised steel left out, with rust blooming from the low edges | rust 0 to 1, seed |  |  | 1 | 288 | 1 | 3 |
| `chequerPlate` | Aluminium chequer plate, raised bars tiling every 12 cm in metre UVs, one shared material (a walking face, a pit cover) | nothing |  |  | 1 | 288 | 1 | 5 |
| `rustRunsMaterial` | Rust at a painted side's seam and foot, see-through between, for a plane laid off the side | nothing |  |  | 1 | 2 | 1 | 1 |

### The bale spike

`src/world/kits/baleSpike.ts`: The tractor's bale spike on its carriage, and a spare of it parked on a stand.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `spikeSteelTexture` | A bale spike's clean matt black steel, mottled and scuffed along it | random |  |  | 1 | 2 | 1 | 0 |
| `baleSpikeCarriage` | The spike and its carriage plate, built into a group in the tractor's frame: the tractor's mast and the spare both use it | parent, materials |  |  | 5 | 996 | 4 | 1 |
| `spareBaleSpike` | A spare of the tractor's bale spike parked on a stand of two legs and a foot, for the stackyard | materials |  |  | 16 | 2,720 | 4 | 1 |

### Nature

`src/world/kits/nature.ts`: Reeds, rushes, thistles, birch, rocks and the other plants and lumps of ground a place scatters, from one plant atlas.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `plantAtlas` | The one texture every plant is cut from: blades, plumes, rushes, thistles, docks, bark and birch leaves, the wood's barks and leaves (#848), and the landmark oaks' and alders' leaves (#955) | nothing |  |  | 1 | 2 | 1 | 0 |
| `treeLeafMaterial` | One kind of tree's leaves: the plants' material on its own so the season tints it, lit by the crown's shape from both faces | kind | oak, ash, alder |  | 1 | 288 | 1 | 5 |
| `leafCrown` | A tree's crown of leaf sprays filling clumps round its boughs' ends, lit as the crown's outside, darker within, with no solid mass in it (the ash's and the alders') | random, kind, clumps, { cards, size, flat, leaf } | ash, alder |  | 1 | 640 | 1 | 1 |
| `twigSprays` | Leaf sprays growing from a tree's twigs, each with its foot on one and reaching out of the crown, lit as the crown's outside (the oaks') | random, kind, twigs, { cards, size, leaf } |  |  | 1 | 240 | 1 | 2 |
| `plantMaterial` | The plants' material: the atlas cut out, both faces, tinted by vertex colour | nothing |  |  | 1 | 288 | 1 | 18 |
| `strip` | One textured strip of a plant, bowing over, from its foot at the origin | { x, z, y, yaw, len, width, lean, droop, segs, col, taper, shade, face, root } |  |  | 1 | 8 | 1 | 16 |
| `reedModel` | A clump of common reed with plumes and dead stalks, about 1.6 m | random, { height, blades, seeds, dead } |  |  | 1 | 264 | 1 | 3 |
| `rushModel` | A clump of rushes, the Moor's with its flowers on its stems | random, { height, stems, onStem } | river, moor |  | 1 | 438 | 1 | 4 |
| `sedgeModel` | A clump of sedge | random, { height, blades } |  |  | 1 | 252 | 1 | 3 |
| `tussockModel` | A low tussock of grass, or the Moor's with fine blades, a straw skirt and a raised base | random, { height, blades, width, straw, base, root } | meadow, moor |  | 1 | 192 | 1 | 8 |
| `moorPlantAtlas` | The Moor's page of the plants' atlas: a cotton grass head (#1430) | nothing |  |  | 1 | 2 | 1 | 0 |
| `cottonHeadModel` | A cotton grass head: a soft tuft of white hairs on crossed cards, the Moor's in June | nothing |  |  | 1 | 8 | 1 | 1 |
| `moorPlantMaterial` | The plants' material on the Moor's page, for the cotton grass | nothing |  |  | 1 | 288 | 1 | 1 |
| `heatherModel` | A clump of ling heather, about 3 m across and knee high: fine-shooted sprigs standing on low bare branches, young, middling or old and leggy | random, one of HEATHER_SHAPES | young, middling, old |  | 1 | 80 | 1 | 2 |
| `heatherMaterial` | The heather's material on its own page: dark wood, the day's leaf colour and the day's colour on the shoots' tops | nothing |  |  | 1 | 288 | 1 | 2 |
| `brackenModel` | A patch of a bracken bed, about 4 m across and waist high: overlapping fronds held near flat over their stalks, with where each lies once the bed has gone down | random |  |  | 1 | 64 | 1 | 3 |
| `brackenMaterial` | The bracken's one material on its own page, shared by every bed: green, turning or a brown mat as `dressBracken` has it for the day | nothing |  |  | 1 | 288 | 1 | 3 |
| `gorseModel` | A clump of gorse, about 1.9 m across and 1.3 m high: billows of spiny sprays over old stems in the shade, closed at the ground with the grass grown into it, filling GORSE_BOX | random |  |  | 1 | 200 | 1 | 2 |
| `gorseMaterial` | The gorse's one material on its own page: each spray flowers by how far it faces south where its clump stands | nothing |  |  | 1 | 288 | 1 | 2 |
| `beddingMaterial` | The village tubs' and window boxes' planting, one shared material with their clay, staves and soil on the same page (#1511); flowerClump and flowerTub plant with it | nothing |  |  | 1 | 288 | 1 | 1 |
| `thistleModel` | A thistle with its flower | random, { height } |  |  | 1 | 232 | 1 | 1 |
| `dockModel` | A dock plant with its broad leaves and seed spike | random, { height } |  |  | 1 | 696 | 1 | 0 |
| `weedModel` | Any of the weeds every place grows (nettle, dock, grass, thistle, parsley), as the places make them (#1422) | kind, random, { light, top } | nettle, dock, grass, thistle, parsley |  | 1 | 48 | 1 | 8 |
| `cowpatModel` | A cowpat with grass at its rim: fresh, wet and slumped in folds, crusted over, or an old flat crust, pale and cracked, with the grass grown up round it | random, age | fresh, crusted, old |  | 1 | 1,650 | 1 | 2 |
| `rockGeometry` | A rock about 1 m across, base near y = 0, in one of four shapes, soil at its foot: the shape alone, for a place that sizes it and then lays its stone on with `layStoneUvs` | random, detail, shape | boulder, slab, long, block |  | 1 | 320 | 1 | 2 |
| `laidRock` | The same rock with its stone texture laid on, a tile a metre from the side each face looks, ready to be drawn | random, detail, shape | boulder, slab, long, block |  | 1 | 320 | 1 | 6 |
| `rockMaterial` | The rocks' material: a stone texture under each rock's own tint, with moss on its north side | random, kind |  |  | 1 | 288 | 1 | 0 |
| `pitStoneMaterial` | The Old Pit's one stone material: flint and gravel set in sand, moss to the north | nothing |  |  | 1 | 288 | 1 | 2 |
| `riverStoneMaterial` | The river cobbles' material: stone worn clean by water under each one's own tint, with no moss, and glossy where its tint is dark with wet | random |  |  | 1 | 288 | 1 | 2 |
| `fieldStoneMaterial` | The field stones' one material: thin beds, grain and lichen, moss to the north | nothing |  |  | 1 | 288 | 1 | 8 |
| `chippingGeometry` | A chip of stone or gravel a metre across, scaled down by its instance | nothing |  |  | 1 | 20 | 1 | 7 |
| `cobbleGeometry` | A river cobble: a rock worn round, flattened and longer than it is wide, about a metre each way from its middle, in `riverStoneMaterial` | random, one of COBBLE_SHAPES |  |  | 1 | 180 | 1 | 2 |
| `stoneModel` | A loose stone or cobble, flattened | nothing |  |  | 1 | 80 | 1 | 2 |
| `birchModel` | A young birch with its white stem and sprays of leaves, its foot at the origin, or with `mature` a grown silver birch of the wood (the wood places that one with its far version) | random, { height, branches, facing, mature, leaf } | young, grown | farTreeModel | 1 | 252 | 1 | 3 |
| `hedgeAshModel` | An ash standing in a hedge, about 15 m: a short trunk and a full domed crown of the lone ash's leaves | random, { height } |  | farTreeModel | 1 | 4,394 | 1 | 2 |
| `ashModel` | An ash of the wood, about 15 m: a pale straight trunk and an open crown of compound leaves and keys | random, { height, leaf } |  | farTreeModel | 1 | 1,718 | 1 | 1 |
| `beechModel` | A beech of the wood, about 18 m: a smooth grey trunk, spreading limbs and a dense crown of dark glossy leaves | random, { height, leaf } |  | farTreeModel | 1 | 3,242 | 1 | 1 |
| `hazelModel` | A coppiced hazel, about 4.5 m: a stool of brown stems, round toothed leaves and catkins | random, { height, leaf } |  | farShrubModel | 1 | 899 | 1 | 1 |
| `appleModel` | A cottage garden's apple tree: a short trunk, a low round crown and red apples in it | random, { height, leaf } |  |  | 1 | 1,678 | 1 | 1 |
| `gardenShrubModel` | A garden shrub: a dome of leaves from the ground up, in flower or not | random, { height, leaf, flower, column } | flowering, green |  | 1 | 278 | 1 | 3 |
| `hollyModel` | A holly, about 5 m: a grey stem and a dense dark cone of spined glossy leaves with berries | random, { height, leaf } |  | farShrubModel | 1 | 1,232 | 1 | 1 |
| `snagModel` | A dead standing oak, about 8 m: bleached wood, a snapped top, broken limbs, bracket fungus and a woodpecker hole facing +x | random, { height } |  | farTreeModel | 1 | 778 | 1 | 1 |
| `rootTangleModel` | Roots hanging from a cut bank's edge, x along the edge and +z down the face | random, { roots, length, steps } |  |  | 1 | 142 | 1 | 1 |

### Oak

`src/world/kits/oak.ts`: An old open-grown British oak: great limbs off a short bole, branches, twigs and clumps of lobed leaves.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `oakModel` | A whole oak as two geometries, its bark and its leaves: a broad domed crown on low spreading limbs, its bole as high as it is asked | random, { s, bole, cards, shoots, wood, spray, girth } |  |  | 2 | 2,786 | 2 | 1 |
| `fieldOakModel` | One of the farm's own oaks, near and far, about 7 m at a scale of 1: a stout grey-brown trunk, crooked limbs and an uneven dome of lobed leaves (handed out by `Scatter.oaks`) | random, which shape, { leaf } | spreading, twisted, domed, open |  | 1 | 5,752 | 1 | 1 |
| `fieldOakMaterial` | Their one material, bark and leaves together | nothing |  |  | 1 | 5,296 | 1 | 1 |

### Willow

`src/world/kits/willow.ts`: The riverbank's willows: the crack willow, heavy-limbed and loose-crowned, and the willow pollard, each one geometry in one material.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `crackWillowModel` | A crack willow, about 7.5 m: a short leaning trunk forking low into heavy limbs, and a loose silvery-green crown of narrow leaves | random, { leaf } | first, second, third | farWillowModel | 1 | 5,938 | 1 | 2 |
| `pollardModel` | A willow pollard, about 5 m: a stout trunk, a knobbled head and a brush of straight leafy shoots growing out of it | random, { leaf } |  | farWillowModel | 1 | 3,826 | 1 | 2 |
| `willowMaterial` | The willows' one material, bark and leaves together | nothing |  |  | 1 | 5,938 | 1 | 2 |

### Palette

`src/world/kits/palette.ts`: The farm's stuff by name, each one shared material with its colour and wear as settings: take a material from here, never make one.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `paletteMaterial` | One stuff's shared material, the same one for the same settings | stuff, { colour, wear } | paintedSteel, galvanised, rust, castIron, timber, paintedTimber, stone, rubble, dressedStone, gravel, brick, slate, concrete, rubber, glass, plastic |  | 1 | 288 | 1 | 78 |

### Stone

`src/world/kits/stone.ts`: Stone textures for walls, buildings and the pit, by kind.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `stoneTexture` | A stone texture of a kind, drawn from a random stream | random, kind, { damp, long } | rubble, dressed, tooled, old, new, slate, gritstone, pit, gravel, field, hardcore, pebble |  | 1 | 2 | 1 | 15 |
| `wornStoneTexture` | A river cobble's surface: one stone worn smooth, its grain and bands faint, a thin vein or two and a few pits | random |  |  | 1 | 2 | 1 | 1 |
| `roadGritMaterial` | Loose chippings and crumbs of earth gathered along a road's edge with the verge's turf creeping in over it, see-through between them, one shared material | nothing |  |  | 1 | 288 | 1 | 1 |

### Roads

`src/world/kits/roads.ts`: The farm's tarmac by kind, for the roads laid as meshes and the ones painted into the ground.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `tarmacTexture` | A tarmac texture of a kind: the village street's seeded carriageway, the drive's chippings in a worn binder, or the Old Pit's broken lumps | random, kind, look, { halfWidth } | lane, drive, pit |  | 1 | 2 | 1 | 3 |
| `plainTarmacTexture` | The roads' tarmac: plain stone and binder that tiles with nothing in it to show where, for a road whose own mesh carries its wear and repairs | random |  |  | 1 | 2 | 1 | 1 |

### Detail layer

`src/world/kits/detailLayer.ts`: The layer that sharpens ground painted into the ground's texture, by lightening and darkening its paint.

No pieces of its own: A look over the ground, not a thing: the stone kit's hardcore and the roads kit's drive tarmac show it.

### Heap stone

`src/world/kits/heapStone.ts`: What an old heap of gravel or sand is made of close to, as pages for the detail layer.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `heapGravel` | Graded gravel that has stood for years: packed stones of 5 to 40 mm over grit and silt, 2.4 m a tile | random |  |  | 1 | 2 | 1 | 1 |
| `heapSand` | Old sand, pocked by rain and cut by fine rills, a few small stones standing out of it, 2.4 m a tile | random |  |  | 1 | 2 | 1 | 1 |
| `heapTurf` | Short turf and moss as it creeps over an old heap, 1.2 m a tile | random |  |  | 1 | 2 | 1 | 1 |

### Timber

`src/world/kits/timber.ts`: Timber textures, planks and the boards over a window.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `addBoards` | A boarded window's boards and screws (`boardedWindow`), put into a `Parts` where the matrix places them | parts, { fixing }, boards, matrix |  |  | 1 | 240 | 1 | 1 |
| `timberTexture` | Bare, painted, boarded or round treated timber, drawn from a random stream | random, kind, colour, { repeat } | bare, painted, boards, bark, treated |  | 1 | 2 | 1 | 31 |
| `plyTexture` | A whole sheet of weathered ply, one tile the sheet | random |  |  | 1 | 2 | 1 | 1 |
| `addPallet` | An old pallet's bearers and boards into a `Parts`: one split, one gone and one sprung loose | parts, wood, random, nail, { sprung } |  |  | 1 | 156 | 1 | 3 |
| `usedPallet` | A pallet left out in a yard, each board weathered its own shade, for `shadedTimberMaterial` | random, { sprung } |  |  | 1 | 156 | 1 | 1 |
| `shadedTimberMaterial` | Bare timber with each board's shade in its vertices, for many boards in one mesh | random, colour |  |  | 1 | 12 | 1 | 4 |
| `silveredTimberMaterial` | An old field gate's bare oak gone silver-grey, the leaf or its darker posts, one shared material a kind | kind | leaf, post |  | 1 | 12 | 1 | 3 |
| `sawnTimber` | A piece of sawn timber, a beam, a rail or a slat, its grain along whichever side is longest | w, h, d, tile |  |  | 1 | 12 | 1 | 4 |
| `plank` | A plank or board with its grain to scale | w, h, d, tile |  |  | 1 | 12 | 1 | 17 |
| `barkMaterial` | Bark for sticks and branches, one shared material | nothing |  |  | 1 | 48 | 1 | 1 |
| `cutEndMaterial` | A stick's fresh cut end, pale wood ringed with bark, one shared material | nothing |  |  | 1 | 16 | 1 | 1 |
| `paintedDoorMaterial` | A working barn door's boards, faded green flaking to the wood and muddy at the foot, a leaf a page, one shared material | nothing |  |  | 1 | 12 | 1 | 1 |
| `cladMaterial` | A shed's overlap boards, weathered grey, a metre a tile, one shared material | nothing |  |  | 1 | 12 | 1 | 1 |
| `feltMaterial` | A shed's mineral roofing felt in lapped, nailed strips, a metre a tile, one shared material | nothing |  |  | 1 | 12 | 1 | 2 |
| `boardedWindow` | Ply or planks over a window opening, in the wall plane at z = 0 facing +z, with its screws put in by `addBoards` | { ply, plank, fixing }, w, h, random, { kind, out } | ply, planks |  | 1 | 252 | 1 | 1 |

### Walls

`src/world/kits/walls.ts`: Drystone walls that follow the ground, and block walls.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `drystoneWall` | A run of drystone wall with its coping and a collider a piece, along the sides given, laid as the garden's or by its look | { sides, heights, fixedBox, random, look?, stone?, cap?, collider? } |  |  | 2 | 216 | 2 | 6 |
| `blockTexture` | Concrete blocks in stretcher bond, one tile 1.8 m by 1.2 m; `coursed` is the stained ones in whole courses, a tile 1.8 m by 1.35 m | random, kind | plain, stained, coursed |  | 1 | 2 | 1 | 3 |
| `blockWallGeometry` | A run of block wall centred on its origin, the blocks to scale | len, h, thick |  |  | 1 | 12 | 1 | 1 |
| `renderWeatherMaterial` | Grime streaked down a rendered wall from under its roof and green at its foot, see-through, for a plane off the wall | nothing |  |  | 1 | 2 | 1 | 1 |

### Coped walls

`src/world/kits/copedWall.ts`: Low village walls of drystone with a coping of stones on edge.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `copedWall` | A run of low drystone wall under stones set on edge, in pieces that follow the ground, for a garden front or a car park | { sides, heights, random, stone, h, thick, piece?, stones?, core? } |  |  | 2 | 486 | 1 | 2 |

### Workshop

`src/world/kits/workshop.ts`: The barn's machines' and racks' worn paint, bare and heated steel, rubber, plastic, a cone's orange, mesh, hand-written labels, a course's signs and tyre walls.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `workshopMaterial` | One workshop stuff's shared material, worn by its settings, its texture a quarter of a metre a tile | stuff, { colour, chips, oil, dust } | paint, steel, heat, rubber, plastic, cone, mesh |  | 1 | 288 | 1 | 20 |
| `handLabelTexture` | A label written by hand on card, tape or a tag, a little crooked and smudged | text, { ground, ink, aspect } | card, tape, tag |  | 1 | 2 | 1 | 1 |
| `tyreWallTexture` | A tyre's sidewall square on, its size moulded round it, for a ring | text, { inner, dust } |  |  | 1 | 2 | 1 | 1 |
| `labelMaterial` | A hand-written label's material, shared for the same text and look | text, { ground, ink, aspect } |  |  | 1 | 2 | 1 | 3 |
| `tyreWallMaterial` | A tyre's sidewall material, for a ring laid on the tyre's face | text, { inner, dust } |  |  | 1 | 64 | 1 | 1 |
| `paintedBoardMaterial` | A painted board worn at its edges, with a darker rubbed patch where each thing hangs | colour, rubs, length, height |  |  | 1 | 12 | 1 | 1 |
| `courseSignsMaterial` | A course's signs in one sheet: a rules board lettered by hand, six numbered plates and a striped flag | colour, board, ink, lines |  |  | 1 | 2 | 1 | 1 |
| `slottedAngleMaterial` | A leg of slotted steel angle in chipped paint, punched along with slots and round holes | colour |  |  | 1 | 12 | 1 | 1 |
| `ventedGuardMaterial` | A perforated guard's heat-darkened steel, see-through at its staggered holes | nothing |  |  | 1 | 48 | 1 | 1 |
| `stainMaterial` | A fuel or oil spill's stain with a tide line and runs, or feed spilt round a bin's foot, see-through round it | kind | fuel, oil, feed |  | 1 | 2 | 1 | 5 |
| `drumPaintMaterial` | An old oil drum's side: a made-up maker's colour faded by the sun, the ghost of its label, rust from the foot | colour, labelU |  |  | 1 | 64 | 1 | 1 |
| `footRingMaterial` | The dark ring of old oil on the floor round a drum's foot, see-through round it | nothing |  |  | 1 | 2 | 1 | 1 |
| `ragMesh` | A workshop rag: grey-brown cotton, or cut from an old checked shirt, with broad soft oil stains and rounded corners, laid flat, crumpled or draped as its caller lays it | lay(u, s, out), { across, along, colour, pattern, part } | plain, check |  | 1 | 960 | 1 | 7 |
| `sparkPlug` | A spark plug standing up: the thread and its electrode, the hex, the insulator and the terminal, a mesh for each material | { steel, ceramic, terminal } |  |  | 3 | 132 | 3 | 2 |
| `oilDribbleMaterial` | Old oil run straight down a side, glossy and see-through, beaded along each ridge it met | pools |  |  | 1 | 2 | 1 | 1 |
| `dripsMaterial` | Solvent run down a painted side from the rim above it: a dark tide under the edge and drips | nothing |  |  | 1 | 2 | 1 | 1 |
| `gardenHoseMaterial` | A green garden hose, ribbed, with a yellow maker's stripe along it, for a tube whose u runs along it | nothing |  |  | 1 | 640 | 1 | 2 |
| `crocClamp` | A crocodile clamp lying on its side: copper jaws with teeth, moulded handles, a pivot and its spring, into a set of parts | parts, handle, { x, y, z, ry }, size, open |  |  | 2 | 712 | 2 | 3 |
| `wetOilMaterial` | Oil run down a side: dark amber, wet and glossy, a little see-through | nothing |  |  | 1 | 288 | 1 | 2 |
| `oilRunGeometry` | A run of oil down a surface: a flat wet bead along a path, narrowing to its end, for wetOilMaterial | path of [point, normal], wide, narrow |  |  | 1 | 20 | 1 | 2 |
| `brassMaterial` | Brass fittings, tarnished and worn bright where they are handled | nothing |  |  | 1 | 288 | 1 | 3 |
| `mouldedPlasticMaterial` | A big matt polyethylene moulding, sun-faded at the top and scuffed low down, dusty if asked | colour, dust |  |  | 1 | 128 | 1 | 4 |
| `sleeveMaterial` | A road cone's reflective sleeve, white tape scuffed at its edges, a word on it or none | word |  |  | 1 | 40 | 1 | 1 |

### Cables

`src/world/kits/cables.ts`: Throttle and brake cables, wiring looms, hoses and flat ribbons run through points, as geometry for the model's own materials.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `cableGeometry` | A cable of radius `r` sagging through its anchors | anchors, r, { sag, steps, radial } |  |  | 1 | 300 | 1 | 34 |
| `hoseGeometry` | A hose through its anchors, optionally ribbed, with a clamp at each end: rubber and steel in one group | anchors, r, { sag, steps, radial, ribbed, clamps, uvs } |  |  | 2 | 1,900 | 1 | 21 |
| `ribbonGeometry` | A flat ribbon (webbing, a strap, a conveyor's belt) along a path, its face turned towards `face`, optionally with UVs for the weave | points, width, thick, face, { uv } |  |  | 1 | 16 | 1 | 3 |

### Water

`src/world/kits/water.ts`: The one surface the river, the brook, the stream and the ponds are drawn with, and the order what lies under and over it is drawn in.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `waterMaterial` | Water: clear and green-brown over a shallow bed, dark where it is deep, pale at its edge, rippled along its flow or still, with the sky in it | { map, shaded, still } |  |  | 1 | 24 | 1 | 3 |
| `foamMaterial` | The broken water of a riffle, from a picture of its flecks: more of it shows the lower it is seen | map |  |  | 1 | 24 | 1 | 1 |

### Worn steel

`src/world/kits/wornSteel.ts`: Painted steel left out for years, each big face on a part of a page of its own, and the bare rust, greyed black and rust runs that go with it.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `paintPage` | A page of faded paint worn to primer and rust along each part's own edges | random, page, colour, wear |  |  | 1 | 12 | 1 | 3 |
| `scaledRust` | Bare steel long gone to rust, one tile 1.2 m square | random |  |  | 1 | 2 | 1 | 3 |
| `greyedBlack` | Black paint or perished rubber gone grey and dusty, one tile 1 m square | random |  |  | 1 | 2 | 1 | 3 |
| `runsPage` | Rust run down from a pin, see-through between, `RUNS` different ones side by side | random |  |  | 1 | 2 | 1 | 1 |

### Number plates

`src/world/kits/numberPlates.ts`: British registration plates in the real lettering, coloured and edged by the age the registration says.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `numberPlate` | A plate with its registration on it, on its back with two screws, for the front or the rear, long, square or a bike's, bent to a bumper if asked | reg, { end, shape, bend, plain } | suffix, rear, suffix, front, prefix, rear, prefix, front, before 1973, since 2001, square, a bike's, going by |  | 3 | 92 | 3 | 11 |
| `curvedPlate` | One of the pair of curved plates along the sides of an old motorbike's front mudguard, its registration bent round with it | reg, { inner, outer, from, to, side } |  |  | 1 | 64 | 1 | 1 |

### Fixings

`src/world/kits/fixings.ts`: Bolts, nuts and washers, singly or in a row or circle, for flanges, brackets and panels, and the round bar between two points.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `bar` | A round bar from one point to another, for a stay, a leg or a rung | a, b, r, sides, ends |  |  | 1 | 32 | 1 | 24 |
| `boltGeometry` | One bolt head, its axis along +y, of `kind`, with a washer if asked | { size, kind, washer } | hex, flange, dome, rivet, nut, allen |  | 1 | 72 | 1 | 5 |
| `boltsMesh` | One mesh of bolts at points, each head facing a normal and each hex turned its own way | points, normal, material, { size, kind, washer, name } |  |  | 1 | 432 | 1 | 28 |

### Link chain

`src/world/kits/linkChain.ts`: A chain of oval steel links laid along a path as one geometry: snow chains, a tow chain, a gate chain.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `linkChainGeometry` | The links along a polyline as one geometry, each turned a quarter from the one before | points, { link, wire, normal } |  |  | 1 | 552 | 1 | 3 |
| `forgedHook` | A forged eye hook with a sprung safety latch, its finish worn to steel at the saddle and tip, the eye at its origin | { paint, steel }, { size } |  |  | 5 | 988 | 1 | 2 |

## Buildings

### Buildings

`src/world/villageKit.ts`: The village's house parts, built in a building's own frame (+z the front): the shell and roof, chimneys, windows, doors, porches, dormers.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `shellAndRoof` | The walls on a stone plinth and a gabled roof with eaves, fascia, barge boards, ridge tiles, gutters and downpipes | frame, { halfX, halfZ, wallHeight, ridge }, materials, { eave, verge, plinth, gutters, gap, pipes, ground } |  |  | 125 | 2,020 | 7 | 3 |
| `eavesGutter` | A half-round iron gutter along a fascia on straps, with stop ends and an outlet for each downpipe | frame, materials, { y, fascia, under, wall }, x0, x1, outlets |  |  | 13 | 224 | 1 | 1 |
| `downpipe` | A downpipe from a gutter's outlet: a swan neck in to the wall, clips down it and a shoe over a gully | frame, materials, { y, fascia, under, wall }, x, foot |  |  | 14 | 242 | 3 | 2 |
| `gableGeometry` | A gable end: a triangle standing on y = 0 facing along x, its uvs tiled | width, rise, depth, tile, vOffset |  |  | 1 | 8 | 1 | 1 |
| `chimney` | A chimney stack on the roof with a drip course, a cap, lead flashing and clay pots | frame, { wallHeight, ridge }, materials, x, { pots, rise, w, d } |  |  | 133 | 2,228 | 9 | 2 |
| `louvre` | A louvred vent in a wall: a steel frame with sloping blades, for a workshop or a plant room | frame, materials, { x, y, w, h, wallZ, face } |  |  | 11 | 132 | 3 | 1 |
| `windowAt` | A sash window in a wall with its frame, cill and lintel, lit after dark, with shutters or a flower box if asked | frame, materials, { x, y, w, h, face, lit, shutters, flowers, bed, wallZ, lintel, room } |  |  | 17 | 280 | 7 | 2 |
| `flowerBox` | A window box of flowers: a timber trough on iron brackets, planted thick and trailing over its front | frame, materials, x, y, z, w, face, index |  |  | 6 | 156 | 3 | 0 |
| `flowerClump` | A clump of summer bedding for a pot or a trough, one mesh of painted sprigs at different heights, trailing over the edge, for the bedding material | random, { r, along, index, size, trails } |  |  | 1 | 72 | 1 | 7 |
| `flowerTub` | A tub or pot of flowers, its pot, soil and planting one mesh | frame, materials, { x, z, y, kind, index } | terracotta, small, barrel |  | 1 | 240 | 1 | 2 |
| `coirMat` | A coir doormat with a rubber edge, on a door's step | frame, materials, x, z |  |  | 2 | 24 | 2 | 1 |
| `bootScraper` | An iron boot scraper let into a block of stone | frame, materials, x, z, y |  |  | 6 | 208 | 2 | 1 |
| `bayWindow` | A three-sided bay window on a stone base under a lead hood | frame, materials, { x, w, depth, h, base, wallZ, face, lit } |  |  | 22 | 264 | 5 | 2 |
| `doorAt` | A six-panel front door in its frame with black iron furniture, a stone surround and step, a house number and a lamp, and a fanlight if asked | frame, materials, { x, w, h, face, wallZ, colour, number, doorMat, fanlight, lamp, porch } |  |  | 25 | 664 | 7 | 2 |
| `porch` | A gabled porch over a door: two posts on stone bases, beams to the wall and a tiled roof | frame, materials, { x, w, depth, height, rise, wallZ, face, roofMat } |  |  | 12 | 140 | 4 | 2 |
| `dormer` | A dormer in the front slope: cheeks, a little gabled roof and a window in its face | frame, materials, { x, b, roofInfo, lit, roofMat } |  |  | 134 | 2,124 | 9 | 2 |
| `crossGable` | A gabled wing standing out of the front wall with its own pitched roof sunk into the main slope | frame, materials, { x, w, projection, wallZ, wallHeight, ridge, roofMat, mainRidge, roofInfo } |  |  | 132 | 2,136 | 7 | 1 |

### Outbuilding props

`src/world/outbuildingProps.ts`: The tin sheet and the world-scaled box the farm's outbuildings, sheds and the village are made from.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `canvasTexture` | A repeating texture drawn by the function handed in, the start of every canvas texture the kits make | w, h, draw(ctx, w, h) |  |  | 1 | 2 | 1 | 56 |
| `corrugatedTexture` | Corrugated sheet, rust running down from the laps and fixings; a tile is 1.2 m across and 3 m down | random, base colour, rust 0..1, and how strong the rust band at the foot is (0.6 of rust by default) |  |  | 1 | 2 | 1 | 6 |
| `worldBox` | A box whose texture coordinates are in metres, so a texture repeats evenly on every face | w, h, d, tileU, tileV |  |  | 1 | 12 | 1 | 56 |

### Village textures

`src/world/villageTextures.ts`: The village's drawn textures: brick, tiles and thatch, signwriting and road signs, the pumps, the shop and the garage.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `brickTexture` | Red brick in stretcher bond for the houses and walls | random |  |  | 1 | 2 | 1 | 2 |
| `clayTileTexture` | Clay roof tiles in courses | random |  |  | 1 | 2 | 1 | 1 |
| `thatchTexture` | Straw thatch for the cottage roofs | random |  |  | 1 | 2 | 1 | 1 |
| `pavingTexture` | Paving slabs for the village footways | random |  |  | 1 | 2 | 1 | 1 |
| `carParkTexture` | The pub car park's tarmac, worn and stained, with its disabled bay's blue, one texture over the whole car park | random, width m, depth m, entry |  |  | 1 | 2 | 1 | 1 |
| `hedgeTexture` | A clipped hedge's leafy face | random |  |  | 1 | 2 | 1 | 1 |
| `fasciaTexture` | A painted shop or pub fascia board: signwriter's lettering on a coloured ground, a rule and a border, one texture over the board | random, { text, sub, bg, fg, accent, width, height, font, along } |  |  | 1 | 2 | 1 | 2 |
| `pubSignTexture` | The pub's hanging sign, painted in one picture | random, name |  |  | 1 | 2 | 1 | 2 |
| `villageSignTexture` | The village's name sign on its post | random, name |  |  | 1 | 2 | 1 | 1 |
| `limitSignTexture` | A round speed limit sign | mph |  |  | 1 | 2 | 1 | 1 |
| `roadClosedTexture` | A road closed sign | nothing |  |  | 1 | 2 | 1 | 1 |
| `pumpFaceTexture` | A fuel pump's face: the grade, its price and the colour band | grade, band colour, price |  |  | 1 | 2 | 1 | 1 |
| `pumpSideTexture` | A fuel pump's side panel, grubby | random, band colour |  |  | 1 | 2 | 1 | 1 |
| `pumpHeaderTexture` | The top of a fuel pump, its coloured band | band colour |  |  | 1 | 2 | 1 | 1 |
| `bollardTexture` | A painted bollard | random |  |  | 1 | 2 | 1 | 1 |
| `partPacketTexture` | A packet off the garage's parts rack: the part's colour, a white label and a picture of it (plug, tube or belt) | label, colour, kind |  |  | 1 | 2 | 1 | 1 |
| `priceBoardTexture` | The garage's price board: its name, the grades and today's prices | random, name, rows |  |  | 1 | 2 | 1 | 1 |
| `awningTexture` | The shop's striped awning | nothing |  |  | 1 | 2 | 1 | 1 |
| `shopInteriorTexture` | The shop seen through its window: shelves and goods, bright when lit | random, lit |  |  | 1 | 2 | 1 | 1 |
| `chalkBoardTexture` | A chalked pavement board | random, lines |  |  | 1 | 2 | 1 | 2 |
| `parasolTexture` | A parasol's canvas in the pub's green and cream, a panel to each half | random |  |  | 1 | 2 | 1 | 2 |
| `rollerDoorTexture` | The garage's roller shutter door | random |  |  | 1 | 2 | 1 | 1 |
| `noticeTexture` | A notice board's pinned papers under a heading | random, heading, lines |  |  | 1 | 2 | 1 | 1 |
| `cattleGridSignTexture` | A cattle grid warning sign | nothing |  |  | 1 | 2 | 1 | 1 |
| `reflectorPostTexture` | A roadside reflector post | random |  |  | 1 | 2 | 1 | 1 |
| `shopGoodsMaterial` | What the shop sells outside, off one sheet, tinted by its vertices | the sheet |  |  | 1 | 2 | 1 | 2 |
| `reflectiveTapeTexture` | Reflective tape, red and white hazard bars or plain white, one tile 0.4 m along | kind (hazard or white) |  |  | 1 | 2 | 1 | 2 |
| `hazardTapeMaterial` | The red and white tape as one shared material | nothing |  |  | 1 | 288 | 1 | 2 |
| `depthScaleTexture` | A ford post's depth scale, 0.25 to 1.0 m, and the grime, flakes and algae on it, see-through over the post's own paint | random |  |  | 1 | 2 | 1 | 0 |
| `depthScaleMaterial` | The depth scale and grime as one shared material | nothing |  |  | 1 | 288 | 1 | 1 |
| `worksSignTexture` | A works sign: the operator's name and notices on a board | random, operator, lines |  |  | 1 | 2 | 1 | 1 |
| `privatePlateTexture` | A small private plate for a gate | random, lines |  |  | 1 | 2 | 1 | 1 |
| `postboxTexture` | A postbox face, the whole face one tile: a lamp box on a post at a drive end, red cast iron with its slot, plate and cast lettering | random |  |  | 1 | 2 | 1 | 1 |
| `heightPlateTexture` | A height barrier's plate with its limit | text |  |  | 1 | 2 | 1 | 1 |

## Places

### The yard

`src/world/yardKit.ts`: What the farmstead's yard and stackyard are dressed with: the barn wall's gear, pallets and tyres, the steel gates, bales and straw, nettles.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `ironTexture` | Black wrought iron, hammered and pitted, with a brown rust bloom | random |  |  | 1 | 2 | 1 | 2 |
| `rubberTexture` | Worn black rubber for tyres and hose | random |  |  | 1 | 2 | 1 | 0 |
| `strawTexture` | Straw stalks for bales and loose straw | random |  |  | 1 | 2 | 1 | 1 |
| `buildYardGates` | The posts of the steel field gates at the yard's ways out, stone or timber with their hinge pins; set down at its middle on the real farm's ground | { scene, layout, heights, fixedBox, random } |  |  | 4 | 504 | 4 | 1 |
| `buildYardFurniture` | The barn wall's gear (hose reel, brush, shovel, bucket), the pallets and tyres, the gully grate, nettles and standing water | { scene, layout, heights, fixedBox, random, drawDistance } |  |  | 39 | 30,980 | 17 | 1 |
| `buildStackyardKit` | The stackyard's square bales stacked in bond, two round bales, loose straw and the bale spike | { scene, layout, heights, fixedBox, random } |  |  | 8 | 4,796 | 8 | 1 |

### The dairy farm

`src/world/dairyKit.ts`: A small British dairy farm's yard, built from boxes and tubes: the milking parlour, collecting yard, bulk tank room and slurry store.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `dairyMaterials` | The materials every dairy piece shares: block, fibre-cement, galvanised and stainless steel, scraped concrete, paint, rubber, signs | random, the yard's concrete |  |  | 42 | 12,096 | 42 | 3 |
| `buildParlour` | The milking parlour: block and fibre-cement, high windows down both sides, cow gates, a roller shutter, an extractor fan and a pressure washer; its south side faces the collecting yard | { x, z, halfX, halfZ, wallHeight, ridge }, ground y0, materials, { fixedBox } |  |  | 1083 | 9,088 | 27 | 1 |
| `buildCollectingYard` | The collecting yard south of the parlour: a scraped slab with a kerb, galvanised rails, a muck channel, a backing gate and a hosepipe on a reel | { minX, maxX, maxZ, gap }, { outer: { maxZ } } of the parlour, ground y0, materials, { fixedBox } |  |  | 120 | 3,060 | 5 | 1 |
| `buildTankRoom` | The bulk milk tank's block room with a lean-to roof, the stainless tank through its door and the tanker's pipe stub; its door faces south | { x, z, halfX, halfZ, wallHeight }, { x, halfX } of the parlour, ground y0, materials, { fixedBox } |  |  | 47 | 1,876 | 10 | 1 |
| `buildSlurryStore` | The slurry store: a round tank of precast panels under a ring beam, a hooped steel ladder, a danger sign on its wall, a valved loading pipe and the dark crust inside | { x, z, r, height }, ground y0, materials, { fixedBox } |  |  | 42 | 13,994 | 10 | 1 |

### The orchard

`src/world/orchardKit.ts`: The orchard's two houses, each in its fenced run: the hens' house and the pig's ark, both facing +x, and the feed.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildHenHouse` | The hens' house: a boarded box on four short legs under a felt apex roof, pop-hole, slide and one ramp, nest box with its lid hinged at the wall, netted vents, and a feeder; facing +x, 1.0 by 1.4 m | random, merge |  |  | 8 | 1,856 | 8 | 2 |
| `buildPigArk` | The pig's ark: three curved galvanised sheets lapped on two timber runners, capped ends, a boarded back, a boarded front with a low doorway, straw inside; facing +x, 2.4 m long | random, merge |  |  | 6 | 2,084 | 6 | 2 |
| `feedTexture` | Layers pellets and mixed corn, a tile every 10 cm | random |  |  | 1 | 2 | 1 | 0 |
| `feedMaterial` | The feed as one shared material: the hens' feeder and the feed bucket | nothing |  |  | 1 | 288 | 1 | 1 |

### The entrance

`src/world/entranceKit.ts`: The way into a yard or a works off a lane: chain and padlock, hinges, concrete blocks, a height barrier, a works sign, buddleia, litter, tarmac.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `lockMaterials` | A chain's and a padlock's materials: chain gone brown, the lock's steel, its dark keyway | nothing |  |  | 3 | 864 | 3 | 0 |
| `entranceMaterials` | The kit's materials, all lit: dull galvanising, precast concrete, rusty yellow paint, reflective tape, chain and lock steel, earth | random |  |  | 10 | 2,880 | 10 | 1 |
| `rustyPaintTexture` | Old paint on steel gone mostly to rust, one tile 0.6 m, for a barrier or a post left out for years | random, base colour |  |  | 1 | 2 | 1 | 0 |
| `addBolts` | Hex bolt heads with washers at some points, each facing along a normal, put into a `Parts` | parts, material, points, normal, size, { washer } |  |  | 1 | 216 | 1 | 13 |
| `addHinges` | The hinges that hang a gate leaf on a post: a strap through the post's face and a collar round the leaf's stile at each height | parts, materials, postFace x, stileX, heights, y0 |  |  | 2 | 248 | 2 | 1 |
| `addChainAndLock` | A chain wrapped round two upright bars, its two ends joined in the shackle of the padlock that hangs from them | parts, lock materials, height y, how far apart the bars are, { bar } |  |  | 3 | 10,316 | 3 | 2 |
| `chainAlong` | A chain of real links laid along any line, alternate links on edge | parts, material, a point for each t from 0 to 1, how many metres long |  |  | 1 | 3,000 | 1 | 2 |
| `addPadlock` | A laminated padlock of thin plates with a keyway and shackle, its face towards +z | parts, lock materials, x, y, z |  |  | 2 | 172 | 2 | 4 |
| `addConcreteBlock` | An interlocking concrete block, 1.6 by 0.8 by 0.8 m, chamfered with two studs and a rusty lifting eye, a few centimetres sunk | parts, materials, x, y, z, yaw, tilt, { l, w } |  |  | 2 | 284 | 2 | 1 |
| `addHeightBarrier` | A height barrier across a way: two square posts, a beam on angle cleats with reflective bands and a limit plate, along x facing +z | parts, materials, span, groundL, groundR, { clear, post, beam } |  |  | 6 | 690 | 6 | 1 |
| `addSignBoard` | A works sign: a galvanised board with folded edges and a reflective edge round its face, on two square posts, facing +z | parts, materials, face material, { w, h, bottom, post }, groundL, groundR |  |  | 5 | 846 | 5 | 1 |
| `buddleiaMaterials` | A buddleia's one material: the page its leafy shoots, purple flower heads, brown seed heads and bark are painted on | nothing |  |  | 1 | 288 | 1 | 1 |
| `addBuddleia` | A buddleia bush: arching canes thick with shoots of long grey-green leaves, purple flower heads at their ends and some gone over to brown | parts, materials, x, y, z, height, random |  |  | 1 | 1,606 | 1 | 1 |
| `litterMaterials` | The litter's one material: the page its cans, packets, bags and bottles are all painted on | nothing |  |  | 1 | 2 | 1 | 1 |
| `litterGeometry` | One bit of litter about its own origin, painted from `litterMaterials`: a can or a bottle on its side, a crisp packet lying, a carrier bag hung by its handles | kind, seed, { flat: a can trodden, print: which of two packets, front: the leaves a bag lies over } | can, packet, bag, bottle |  | 1 | 294 | 1 | 1 |
| `drapeGeometry` | A drape over the ground along a way, with a skirt down into the ground along its edges, for a broken surface; here 6 m long and 4 m wide | rows [{ u, left, right }], { frame, groundY, lift, dip, cols, uvOf, skirt, endSkirt } |  |  | 1 | 200 | 1 | 1 |
| `tarmacChunkGeometry` | A loose lump of broken tarmac with a ragged outline, about `size` m across and 4 cm thick | size, shape 0..1 |  |  | 1 | 52 | 1 | 1 |

### The bays

`src/world/bayKit.ts`: The barn's working bays marked the way a farm would: hazard-striped wheel stops and corner kerbs, an oil stain and a drip tray, and the floor's gully.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `hazardTexture` | Concrete with diagonal yellow and black hazard stripes, worn through at the corners and the top | random |  |  | 1 | 2 | 1 | 0 |
| `oilSheenTexture` | Oil lying in a tray: near black, with a rainbow sheen in soft rings | random |  |  | 1 | 2 | 1 | 0 |
| `buildGully` | The barn floor's gully: the ground kit's grate with silt under its slots, let into the slab | { x, z, groundY } |  |  | 2 | 132 | 2 | 1 |
| `buildBayKit` | The kit for each bay: a wheel stop at the back, a kerb at each corner, an oil stain and a drip tray, in the barn's frame (x along the barn) | { bays: [{ x, z, halfX, halfZ }], floorY, random } |  |  | 5 | 434 | 5 | 1 |

### The relics

`src/world/relicKit.ts`: Things left to go to ruin: rust streaks, broken panes and their shards, a weathered folding table and a plastic chair.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `streakMaterial` | The rust streaks' material: see-through, drawn over the face it hangs on | random |  |  | 1 | 288 | 1 | 4 |
| `relicMaterials` | The kit's materials: rust streaks, weathered ply and planks, rusty steel, dark fixings, weathered plastic | random |  |  | 6 | 1,728 | 6 | 1 |
| `addRustStreaks` | Rust streaks hanging from a pin or bolt down a face, as decals just off it; here down a plain wall facing +z | parts, material, streaks |  |  | 2 | 16 | 2 | 5 |
| `brokenPaneGeometry` | A pane broken through with a jagged hole, the glass left round it, flat in x-y facing +z with uvs 0..1 | w, h, random, { hole, size } |  |  | 1 | 18 | 1 | 1 |
| `shardsGeometry` | A scatter of glass shards lying flat | random, count, spread |  |  | 1 | 8 | 1 | 1 |
| `addFoldingTable` | A steel-legged folding table left out, 0.8 by 0.6 m: a swollen grey chipboard top and rusty tube legs | parts, materials, x, y, z, yaw, tilt |  |  | 2 | 204 | 2 | 1 |
| `addPlasticChair` | A moulded plastic garden chair with a slatted back and arms, upright or tipped on its back (both shown) | parts, material, x, y, z, yaw, { tipped } |  |  | 2 | 496 | 1 | 2 |

## Vehicle detail

### Belt fit

`src/vehicle/detail/beltFit.ts`: Lays a seat belt over whoever sits in it: guides, a triangle soup of the body and the path laid across it.

No pieces of its own: Pure fitting maths for laying belt webbing over a body: guides, spatial hashing and ray tests, nothing a place builds or sees.

### Belts

`src/vehicle/detail/belts.ts`: Seat belts for the vehicles: webbing ribbons, the tongue, a stowed and a worn belt with its loop, reel and buckle.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildSeatBelt` | A plain lap-and-diagonal belt with `stowed` and `worn` children (the worn one hidden) and its fixed loop, reel and buckle | name, { top, low, buckle, hip, lapOnly, mats } |  |  | 8 | 472 | 4 | 5 |
| `buildBuckledBelt` | A three-point belt with woven stitched webbing, a steel tongue, D-loop, inertia reel and a buckle with its red button | name, { top, low, buckle, hip, faceZ, stowedRun, mats } |  |  | 19 | 2,505 | 7 | 1 |
| `seatBeltWornGeometry` | The worn webbing of a seat belt in the seat's own shape, before anyone is laid in it | { top, low, buckle, hip, lapOnly } |  |  | 1 | 224 | 1 | 1 |
| `webbingMaterial` | The belt webbing's material: a dark grey twill with stitched edges, u across the strip and v along it | base colour |  |  | 1 | 2 | 1 | 6 |
| `tongueGeometry` | The steel tongue plate with its webbing slot and latch hole, its top at y 0 and the plate hanging down | { w, h, t } |  |  | 2 | 548 | 1 | 0 |

### Brakes

`src/vehicle/detail/brakes.ts`: Discs, calipers and drums for the vehicles' wheels, each as geometry to take a steel, painted or dark material.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `discGeometry` | A brake disc with its drilled holes and hat, optionally with a wavy edge, and the dark spots that stand for the holes; axle along x | { r, thick, holes, wave, hat } |  |  | 2 | 688 | 2 | 1 |
| `caliperGeometry` | A caliper gripping the edge of a disc, with one or two pistons and a bleed nipple, in the disc's own frame | { r, thick, angle, pistons, side } |  |  | 1 | 156 | 1 | 1 |
| `drumGeometry` | A finned drum brake and its backing plate with the brake arm and cable stop; axle along x | { r, width, fins, side } |  |  | 2 | 1,228 | 2 | 1 |

### Vehicle budgets

`src/vehicle/detail/budgets.ts`: The triangle budget each class of vehicle model is held to.

No pieces of its own: Numbers only: the triangle budgets and the lookup that picks one for a vehicle spec.

### Cab controls

`src/vehicle/detail/cabControls.ts`: Knobs, floor levers, handbrakes and pedals for the cabs, each pivoting at its group's origin for a poser to swing.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `knobGeometry` | A gear or lever knob of `kind`, sitting on the origin | kind, size, round | ball, pear, mushroom, tHandle, billet |  | 1 | 252 | 1 | 0 |
| `buildLever` | A floor lever (steel rod with a knob) and its rubber gaiter, which stays on the floor beside the pivot | { length, crank, knob, knobSize, round, gaiter, mats } |  |  | 4 | 732 | 3 | 2 |
| `buildHandbrake` | A handbrake pivoting at its origin, the lever running forward (+z) and up: a centre lever, a slim one, a flat upright one, a pistol grip or a ratchet with its quadrant | kind (centre, slim, flat, pistol, ratchet), { mats } |  |  | 14 | 2,560 | 7 | 5 |
| `buildPedal` | A pedal hanging from its pivot with the pad facing back (-z): a ribbed rubber pad, an organ throttle or a steel tractor pad | kind (pad, organ, tractor), { drop, mats } |  |  | 6 | 1,676 | 2 | 0 |

### Car seats

`src/vehicle/detail/carSeats.ts`: A car's upholstered front seat and back bench, curved, bordered and piped, from its own numbers.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildFrontSeat` | A front seat: its cushion with its frame, runners and knob, and its back, which tips about its own origin | numbers, { mats, door, fine } |  |  | 12 | 2,568 | 5 | 3 |
| `buildBoxSeat` | A truck's front seat, on a box: its cushion, and its back with a headrest on two posts, which tips about its own origin | numbers, { mats, fine } |  |  | 13 | 2,752 | 5 | 2 |
| `buildRearBench` | A back bench, shaped for as many as it has bands of cloth | { cushion, back, lean }, { mats, fine } |  |  | 8 | 2,176 | 4 | 4 |

### Door cards

`src/vehicle/detail/doorCards.ts`: Vinyl trim panels for a car's doors and sides, with their armrest, pocket, winder and catch, from its own numbers.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildDoorCard` | A door card with what is on it, for the car's left side or its right | numbers, { mats, side, fine } |  |  | 6 | 1,746 | 3 | 4 |

### Mouldings

`src/vehicle/detail/moulded.ts`: A car's dash and the hood over its dials, each one moulding from its own numbers, with UVs in metres.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildDashMoulding` | A dash across the car, its section given at each place along it | stations, material |  |  | 1 | 26 | 1 | 5 |
| `buildDashBlock` | A solid part of a dash (an end, the middle), its long edges eased | { x0, x1, section, ease }, material |  |  | 1 | 82 | 1 | 3 |
| `buildDashHood` | The hood round a cluster of dials, with its rolled lip | rings, material |  |  | 1 | 80 | 1 | 4 |

### Cable ties

`src/vehicle/detail/cableTies.ts`: Black cable ties laid across a crack or round a harness, each a strap, a head and sometimes a cut tail.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `TIE_MATERIAL` | The ties' black nylon | nothing |  |  | 1 | 288 | 1 | 1 |
| `cableTies` | Ties added to a parent, each lying on the surface with the strap across it (strap along x, out of the surface +y) | parent, [{ at, along, normal, length, tail }], { material, name } |  |  | 5 | 1,308 | 1 | 2 |

### Chain drive

`src/vehicle/detail/chainDrive.ts`: The chain and sprockets on a chain-driven model, worn and spun by the quad's own code.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildChainDrive` | A chain drive between two sprockets with the job marks on it, added to a parent: sprockets, one mesh of chain, `set` and `spin` | parent, { x, front, rear, width, sprocketColour, guard, shut } |  |  | 3 | 2,212 | 2 | 5 |
| `sprocketGeometry` | A toothed sprocket with its axis along x about the origin, its teeth worn by `hook` | r, hook, width |  |  | 1 | 588 | 1 | 0 |

### Decals

`src/vehicle/detail/decals.ts`: Maker badges, stripes, warning labels, chassis plates, race numbers and the dealer's sticker, drawn on a canvas, never with a real maker's name.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `decalTexture` | A decal's texture of `kind` (badge, crest, stripes, warning, chassis, number, dealer, lettering, flash, sign), drawn once and shared | kind, { maker, model, colours, text, ink, ground, seed, year } |  |  | 1 | 2 | 1 | 0 |
| `decalMesh` | A decal on a plane facing +z, to sit a millimetre off its surface; the kinds are badge, crest, stripes, warning, chassis, number, dealer, lettering, flash and sign | kind, { maker, model, colours, text, ink, ground, seed, year }, { width, roughness, name } |  |  | 9 | 18 | 9 | 20 |

### Fittings

`src/vehicle/detail/fittings.ts`: Door handles, grab handles, bonnet catches, hinges, grilles, wipers and window seals for the cabs and bodies.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildDoorHandle` | A door handle of `kind`, facing +z | kind, { mats } | push, pull, lever, flap |  | 2 | 940 | 1 | 2 |
| `buildGrabHandle` | A grab handle on two stands, running along x | { len, stand, r, mats } |  |  | 1 | 64 | 1 | 2 |
| `buildBonnetCatch` | A bonnet catch, shut or open | { open, mats } |  |  | 2 | 296 | 1 | 1 |
| `buildHinge` | A door or bonnet hinge with its pin | { len, w, mats } |  |  | 3 | 196 | 1 | 1 |
| `buildGrille` | A radiator grille in a frame, of slats or other bars, facing +z | { w, h, kind, n, mats } |  |  | 3 | 1,190 | 2 | 2 |
| `buildWiper` | A windscreen wiper: arm and blade, pivoting at its origin | { len, mats } |  |  | 2 | 364 | 2 | 7 |
| `buildWindowSeal` | A rubber seal round a window opening, facing +z, as one mesh | { w, h, r, thick, mats } |  |  | 1 | 240 | 1 | 0 |

### Lamps

`src/vehicle/detail/lamps.ts`: Head, tail, indicator and work lamps for the vehicles, each lens named for the light code.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildLamp` | A lamp facing +z, its lens named `lens` (or `lens_<part>` on a tail cluster) for the light code | kind, { r, w, h, mats } | round, rect, indicator, tail, work |  | 4 | 936 | 4 | 4 |

### Mirrors

`src/vehicle/detail/mirrors.ts`: Door, arm, wing and interior mirrors for the cabs.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildMirror` | A mirror of `kind`, its glass facing +z, mounted at its origin | kind, { side, w, h, mats } | door, arm, wing, interior |  | 3 | 1,200 | 2 | 3 |

### Paint surface

`src/vehicle/detail/paintSurface.ts`: The worn paint, painted steel, engine paint and grime textures for a vehicle's big panels.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `paintSurface` | A small tiling canvas texture of a worn surface, multiplied by the material's colour (needs UVs): paint, steel, engine or grime | kind (paint, steel, engine, grime) |  |  | 1 | 2 | 1 | 5 |

### Parts

`src/vehicle/detail/parts.ts`: The cab and interior kit's default materials and the rounded box its small parts are made of.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `cabMats` | The kit's default materials by name (plastic, vinyl, chrome, steel, alloy, glass, lenses and so on), made once and shared | nothing |  |  | 6 | 1,728 | 6 | 19 |
| `rounded` | A rounded box geometry with no UVs, the corner radius kept inside the box | w, h, d, r, segments |  |  | 1 | 300 | 1 | 33 |

### Moulded plastics

`src/vehicle/detail/plastics.ts`: A quad's mudguards, nose, covers and seat drawn through points measured off photos, with a thickness at their edges.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `netSkin` | The skin over a net of points, crisp where it turns hard | net, { crease, gap, flip } |  |  | 1 | 32 | 1 | 26 |
| `turnedEdge` | The plastic's thickness along a free edge, with the lip turned in under it | net, side, { thick, back, from, to } |  |  | 1 | 16 | 1 | 15 |
| `thinPanel` | A bike's thin panel, seen from both sides, all its edges turned in by one thickness | net, { edges, thick, back, crease } |  |  | 1 | 96 | 1 | 7 |
| `gapPlate` | A plate over a gap in a net, with holes through it for lamps and a grille | net, gap, holes, deep |  |  | 1 | 54 | 1 | 2 |

### Radios

`src/vehicle/detail/radios.ts`: Radio head units for a dash, with a face drawn on a canvas that lights when it is switched on.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildRadio` | A radio head unit facing +z, its face a plane with `userData.setPower` to light it | style, { w, h } | dab, cassette, headunit |  | 1 | 2 | 1 | 5 |

### Real sizes

`src/vehicle/detail/realSizes.ts`: How big each vehicle's real counterpart is, and the measures that check a model against it.

No pieces of its own: Only measures: the real sizes, a model's measurement and its proportion errors. Nothing here is built to be seen.

### Road wheels

`src/vehicle/detail/roadWheels.ts`: Road wheels for the vehicles: pressed steel, slotted, holed, hubcapped, trimmed and alloy, each with its nuts.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildRoadWheel` | A road wheel with its axle along x, its face on the +x side (`side` flips it), without the tyre | kind, { rimR, width, side, nuts, style, spokes, mats } | steel, slots, holes, hubcap, trim, alloy |  | 3 | 1,312 | 2 | 5 |

### Seats

`src/vehicle/detail/seats.ts`: Seats for the cab: pleated buckets, benches, singles and bare pans.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildSeat` | A seat facing +z with its 'cushion' and 'back' groups, pleated with piping and a frame under it | kind, { mats, lean, headrest, ...dimensions } | bucket, bench, single, pan |  | 5 | 2,336 | 2 | 1 |

### Sports quad pieces

`src/vehicle/detail/sports.ts`: What shows on a sports quad with an open frame: its exhaust, fins, pegs, wheels and pierced sheet.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `diamondMesh` | A moulded diamond mesh across a four-cornered opening | [four corners], pitch, r |  |  | 1 | 480 | 1 | 3 |
| `expansionChamber` | A two-stroke's exhaust, swelling and narrowing along its way | points, radii, { steps, radial } |  |  | 1 | 1,372 | 1 | 3 |
| `toothedPeg` | A foot peg of two toothed rails | w, d, teeth |  |  | 1 | 348 | 1 | 3 |
| `finStack` | Cooling fins round a barrel or a head | [[y, w, d]...], thick, corner |  |  | 1 | 176 | 1 | 3 |
| `piercedSheet` | A flat pressed sheet with holes through it | outline, holes, thick |  |  | 1 | 82 | 1 | 6 |
| `spunRim` | A sports quad's spun aluminium wheel, shallow at the front and a deep bowl at the back | rimR, width, side, front |  |  | 1 | 900 | 1 | 1 |

### Steering wheels

`src/vehicle/detail/steeringWheel.ts`: Steering wheels for the cab, each with its spokes and where the hands go.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildSteeringWheel` | A steering wheel at its own centre, its `userData.grips` marking where the hands go, to go on the column | { r, style, worn, mats } | bakelite, banjo, flat, broad, gable, utility, square, hatch, sport |  | 4 | 1,700 | 3 | 5 |

### Switchgear

`src/vehicle/detail/switchgear.ts`: Switches, knobs, lamp lenses, gauge bezels, vents and a glovebox for a dash.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildToggle` | A toggle switch, on or off | { on, mats } |  |  | 4 | 208 | 1 | 3 |
| `buildRocker` | A rocker switch, on or off | { on, w, h, plain, mats } |  |  | 6 | 648 | 3 | 1 |
| `buildPullKnob` | A pull knob (choke, lights), pulled out by `out` m | { out, mats } |  |  | 6 | 384 | 2 | 1 |
| `buildRotaryKnob` | A rotary knob turned by `turn` radians | { r, turn, mats } |  |  | 2 | 1,476 | 2 | 2 |
| `buildLampLens` | A warning lamp: a small lens in a bezel, its colour a name from the palette or a material | { r, colour, bezel, mats } |  |  | 2 | 324 | 2 | 3 |
| `buildGaugeBezel` | The ring and glass a dial sits in, facing +z | { r, depth, mats } |  |  | 2 | 284 | 2 | 2 |
| `buildVent` | An air vent with slats, rectangular or round, facing +z | { w, h, slats, round, mats } |  |  | 6 | 1,558 | 2 | 1 |
| `buildGlovebox` | A glovebox lid with its catch, facing +z | { w, h, mats } |  |  | 3 | 90 | 3 | 1 |

### Touch wear

`src/vehicle/detail/touchWear.ts`: Where hands, feet and knees wear a vehicle's paint, found from the names of its parts.

No pieces of its own: Only finders and packers of numbers: the touch points a model's named parts give. Nothing here is built to be seen.

### Tread

`src/vehicle/detail/tread.ts`: Tyres with their tread drawn the way the real ones are: chevrons, knobs and bar lugs, new or worn.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `treadTyre` | A whole tyre, carcass and every tread block in one geometry with the axle along x, the tread tops exactly on `radius` | kind, { radius, width, rimR, count, segments } | atv, farm, chunky, knobbly, scrambler, balloon, sport, trike, trikeKnob, roadster, turf, tractor, bars, rib, ribbed, allTerrain, trail, road |  | 1 | 2,544 | 1 | 18 |
| `wornTyre` | The same tyre as one `treadTyre` made, with the tread worn down to a look (0 new, 3 bald), built once and shared | geometry, look |  |  | 1 | 2,544 | 1 | 4 |

### Trim

`src/vehicle/detail/trim.ts`: Interior trim drawn in code: vinyl, cloth, carpet, rubber mats, headlining and door cards.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `trimTexture` | A small tiling canvas of a trim, used as both colour map and bump map, drawn once per kind and shared | kind | vinyl, cloth, houndstooth, stripeCloth, carpet, rubberMat, headlining, doorCard, pleats, plastic, knit, wax |  | 1 | 2 | 1 | 0 |
| `trimMaterial` | A material of a trim in a colour, the pattern as its map and its bump (needs UVs on the geometry) | kind, colour, { roughness } | vinyl, cloth, houndstooth, stripeCloth, carpet, rubberMat, headlining, doorCard, pleats, plastic, knit, wax |  | 1 | 288 | 1 | 13 |

### Wear

`src/vehicle/detail/wear.ts`: Baking the wear of edges and nooks into a vehicle's geometry, for the paint to wear through.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `bakeWear` | The wear attributes for one geometry: each crease's wear, and a zeroed nook for the nook bake | geometry, params |  |  | 1 | 12 | 1 | 0 |

### Winches

`src/vehicle/detail/winches.ts`: A winch for a quad or trailer: drum, rope, housing, motor and solenoid, and the hook on the rope's end.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `buildWinchUnit` | The winch laid along x with the drum's axis through the origin, +z the way the rope pays out, in one mesh per material | { mats, drumR, drumW, layers } |  |  | 13 | 2,912 | 6 | 3 |
| `addWinchHook` | The rope's end: a rope from `a` to `b`, a hook stop and a latched hook hanging at `b`, added to a parent | parent, a, b, { steel }, hookName |  |  | 3 | 342 | 2 | 4 |

## Effects

### Puffs

`src/effects/puffKit.ts`: One pool of soft particles that rise, spread, fade and take a colour, kept off the ground: a new smoke, steam or dust is a pool of these.

| Piece | What it is | Takes | Kinds | Far version | Draw calls | Triangles | Materials | Files |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `PuffPool` | A pool of puffs drawn as one set of points, by shape: the smoke's (steam, fires and breath too) or the dust's | scene, groundAt, params, random, shape | smoke, dust |  | 1 | 0 | 1 | 2 |

## Sound

### Sounds

`src/audio/soundKit.ts`: A place's bed of sounds, the way out for a creature's call, and the calls more than one place makes: a new place's sound is settings for these.

Heard, not seen: not stood in the line-up or priced.

| Piece | What it is | Files |
| --- | --- | ---: |
| `PlaceBed` | A place's bed: looped layers of filtered noise (or a source of their own), each from a panner or all round, and one-off calls on their own clocks, played from what its heard function says | 3 |
| `WorldCaller` | The way out for a call from a point in the world: heard within so far, through a panner there, duller the further off (the sheep's, the wildlife's) | 2 |
| `noiseBuffer` | Seconds of white noise, looped by a bed and cut from for knocks and washes | 3 |
| `owlKewick` | The female tawny owl's sharp "ke-wick" | 2 |
| `owlHoot` | The male tawny owl's hoot, the long "hoo", a pause, and the wavering "hoo-oo-oo-oo" | 2 |
| `pondDrip` | A drop into a pond, a quick falling plink | 2 |
| `frogCroak` | A common frog's low purring croak or two | 2 |
| `rookCaw` | A rook's hoarse, drawn-out "kaah" or two | 3 |
| `carPassing` | A car passing on a lane, a low wash of tyres that swells and dies | 2 |
