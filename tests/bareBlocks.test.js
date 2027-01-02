import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  buildWorldModels, exportedMakers, unbuilt, modelStats, solidBoxes, bigBlocks, isFewBoxes, isThin, isPlain, minTriangles,
  TRIANGLES_PER_M2,
} from './helpers/worldModels.js';
import { SET_PIECE_NAMES, BARN_PROP_NAMES } from '../src/world/farDetail.ts';

// Anything new you'll see has to look like more than a block. This builds every named set piece, barn prop, world builder, carried item and
// fixture, and fails one that is a block (a single solid box with every side 1.5 m or more, wherever it hides in a big group or a merged mesh),
// a few boxes, too few triangles for its size, or large and all one plain colour. The judging is in tests/helpers/worldModels.js, one function
// per check, and the cases at the foot of this file run those same functions on stand-ins to show each one can fail. The limits come from what is
// there now; a new thing that fails needs its detail, not a bigger allowance: read .claude/rules/looks.md.

/** Existing models with a solid box of 1.5 m or more on every side, with what it is; each is for a detail item to fix and then remove. Never add a new thing here. */
const KNOWN_BLOCKS = {};

/** Existing models with too few parts or triangles for their size, with why; each is for a detail item to fix and then remove. Never add a new thing here. */
const KNOWN_THIN = {};

/** Existing models that are plain colour all over, with why; each is for a detail item to fix and then remove. Never add a new thing here. */
const KNOWN_PLAIN = {};

/**
 * Exported builders and classes that are not a model of their own, with why, as `dir/file.js: Name`. A model is built in buildWorldModels
 * (tests/helpers/worldModels.js) instead; this is only for what has none, and a name here must still exist and must not be built there.
 */
const NOT_MODELS = {
  'world/laneGateProps.ts: buildGatewayMud': 'the mud on the tarmac outside Back Lane\'s gates, laid over the road as a strip; no model of its own (its look is tests/laneGateways.test.js and the shots) (#1747)',
  'workshop/newParts.ts: NewParts': 'not a model: a new part off the spares shelf, held, lying or in the toolbox, drawn with clones of the racks\' own units made at load (#2189)',
  'workshop/oldParts.ts: OldParts': 'not a model: where the old parts a job takes off are (on the bench, in your pocket, in the bin), pure, no Three.js (#2190)',
  'workshop/scrapBin.ts: ScrapBin': 'its model is buildScrapBin\'s, built here as scrapBin; the class stands it by the bench in a game with a barn and draws copies of the held parts\' models (#2190)',
  'items/lostThingsFeature.ts: LostLook': 'not a model: the feature\'s look at what lies out in the grass, exported so the game\'s fields can name its type (#1891)',
  'world/neighbourYardProps.ts: buildYardMarks': 'the marks on her yard\'s concrete, one transparent decal plane (a painted texture, not a model: its look is tests/neighbourYard.test.js and the shot) (#911)',
  'world/villageFarm.ts: buildFarm': 'the small farm\'s barn and yard, made inside buildVillage on the new farm ("villageNew")',
  'world/streetGardenProps.ts: buildStreetGarden': 'the village street\'s front and back gardens, made inside buildVillage ("villageNew") (#1528)',
  'world/siteCabinAircon.ts: buildAircon': 'the Old Pit cabin\'s air-conditioning unit, made inside buildCabin ("siteCabin") (#1593)',
  'world/barnWide.ts: buildWideShell': 'the new farm\'s barn shell, made inside buildBarnShed ("barnOne")',
  'world/upperThornby.ts: buildUpperThornby': 'Upper Thornby, a far cluster of roofs and a church tower on the hill that is seen from Back Lane and never reached: it is only ever a far version (farVersion.ts boxes with gabled roofs in flat colours), so it has none of the surface detail a near piece is held to (#686)',
  'world/riverBanks.ts: buildRiverBanks': 'earth and turf laid over the river\'s steep banks as a strip, as the brook\'s edge is; no model of its own (its look is tests/riverBanks.test.js and the shots) (#563)',
  'world/brookEdge.ts: buildBrookEdge': 'wet mud laid over the ground at the brook\'s edge as a strip, like the road; no model of its own (its look is tests/riverPlaces.test.js and the shots) (#1535)',
  'world/roadMesh.ts: buildRoadMesh': 'a road laid over the ground as a strip, the lane and the village street; no model of its own (its look is tests/roadMesh.test.js)',
  'world/props.ts: buildPublicLane': 'the lane, the A-road and the street\'s end laid over the ground by buildRoadMesh; no model of its own (its look is tests/roadWear.test.js and the shots) (#1758)',
  'world/props.ts: buildBackLane': 'Back Lane laid over the ground by buildRoadMesh; no model of its own (its look is tests/roadWear.test.js and the shots) (#1758)',
  'world/autumnView.ts: buildConkers': 'the conkers under the woods\' trees, made inside buildWoods (the "logs" and "trailMarkers" pieces)',
  'world/hillProps.ts: buildPond': 'the hill\'s pond, made inside buildHill ("hill")',
  'world/trailProps.ts: buildTrail': 'the trail markers, made inside buildWoods ("trailMarkers")',
  'world/quarryDebris.ts: buildSign': 'the quarry\'s danger sign, made inside buildQuarry ("quarrySite")',
  'world/villageBuildings.ts: buildCottage': 'a cottage, made inside buildVillage ("village")',
  'world/villageBuildings.ts: buildPub': 'the pub, made inside buildVillage ("village")',
  'world/villageBuildings.ts: buildCarPark': 'the pub\'s car park, made inside buildVillage ("village")',
  'world/carParkProps.ts: buildCarParkEdge': 'the car park\'s wall, strip, steps and board, made inside buildVillage ("village") (#1536)',
  'world/villageBuildings.ts: buildShop': 'the shop, made inside buildVillage ("village")',
  'world/laneGardenProps.ts: buildLaneGarden': 'the gardens of the lane\'s three houses, made inside buildVillage ("village")',
  'world/garageCornerProps.ts: buildLaneFootway': 'the footway past the lane\'s houses, made inside buildVillage ("village")',
  'world/garageCornerProps.ts: buildGarageCorner': 'the footway round the garage and its walls, made inside buildVillage ("village")',
  'world/villageBuildings.ts: buildGarage': 'the garage, made inside buildVillage ("village")',
  'world/hedgeFar.ts: buildFarHedges': 'the hedges\' far strips: plain on purpose, drawn only beyond 150 m, where the leafy blocks of the near version (made inside buildProps) are left out',
  'world/farVersion.ts: buildFarGlow': 'what is lit of a far version after dark (#1518): a window, a strip of light, drawn only from beyond the full one',
  'world/farVersion.ts: buildFarVersion': 'the far version of the village and the neighbour\'s farm: plain boxes on purpose, hung on `userData.farVersion` and never in the scene up close',
  'world/landmarkProps.ts: buildFieldLandmarks': 'calls each field landmark\'s builder in turn; each is built on its own ("loneOak", "oldGateposts", "deadElm", "farPond", "castRoller", "loneAsh", "brookAlders", "bigOaks", "pollardOak")',
  'world/props.ts: buildTrees': 'places the hedges\' oaks and hands them to the scatter; the oaks are the "farmOaks" piece (#2463)',
  'world/props.ts: buildProps': 'calls every world builder above in turn; each of them is built on its own',
  'items/dipView.ts: DipView': 'shows the dipstick, the rag, the tank\'s neck and the stick from dipModels.ts, which are built on their own',
  'workshop/partModels.ts: PartShelf': 'a store of the held parts at every reading, made with the bench (#1806); each is one of the part models built here already',
  'workshop/heldPart.ts: HeldPart': 'logic only: the part you hold up at the bench, between its look step and your choice (its models are partModels.js)',
  'items/baleSpike.ts: SpikeLift': 'logic only: where the spike\'s plate is (the spike is part of the tractor\'s model)',
  'items/baleSpike.ts: BaleYard': 'logic only: where the bales are',
  'items/woodOnTrailers.ts: WoodOnTrailers': 'the prompts for loading the trailers with wood; the pieces are woodPieces.ts and the trailers their own models',
  'items/woodLoad.ts: WoodLoad': 'logic only: where the rounds and logs lie on a trailer (their models are woodPieces.ts)',
  'items/baleSpikeRig.ts: BaleSpikeRig': 'moves the tractor\'s spike and the bales props.js made; no model of its own',
  'items/generator.ts: Generator': 'logic only; its model is buildGeneratorModel ("generator")',
  'items/logSplitter.ts: LogSplitter': 'logic only; the splitter is part of the tractor\'s model',
  'items/logSplitter.ts: LogStack': 'logic only; the stack\'s model is StackView ("woodStack")',
  'items/lostThings.ts: LostThings': 'logic only: which things turn up where',
  'items/keys.ts: Keys': 'logic only: where each vehicle\'s key is (#210)',
  'items/bottlesHost.ts: BottlesHost': 'a host that wires the four bottles and the bottle shelf into game.ts; their models are built above',
  'items/powerHost.ts: PowerHost': 'a host that wires the generator and the charger into game.ts; no model',
  'items/rackHost.ts: RackHost': 'a host that wires the racks into game.ts; their models are in the catalogue',
  'items/toolsHost.ts: ToolsHost': 'a host that wires the tools into game.ts; no model',
  'items/towHost.ts: TowHost': 'a host that wires the tow rope and chain into game.ts; their models are in the catalogue',
  'items/tractorWorkHost.ts: TractorWorkHost': 'a host that wires the tractor\'s work into game.ts; no model',
  'workshop/bench.ts: Bench': 'the bench\'s panel and an invisible box to look at; imports its stylesheet, so it cannot be built here. The bench itself is part of the barn',
  'workshop/benchJobs.ts: BenchJob': 'logic only: the steps of a job',
  'workshop/handJob.ts: HandJob': 'logic only: a bench job done by hand, step by step on the vehicle (#220)',
  'workshop/handJobHost.ts: HandJobHost': 'a job by hand in the running game: proxies on the vehicle and the plug model from partModels.ts (buildPlugPart, built here already); no model of its own (#220)',
  'workshop/partFlash.ts: PartFlash': 'a debug marker: the ball HandJobHost makes at load drawn over each part\'s unseen target in turn by `byhand flash`; no model of its own (#2117)',
  'workshop/charger.ts: Charger': 'logic only; its model is buildChargerModel ("batteryCharger")',
  'workshop/logbook.ts: Logbook': 'logic only: what Amy has written down',
  'workshop/notebook.ts: Notebook': 'wires Amy\'s notebook into game.ts; its model is buildNotebookModel ("notebook")',
  'workshop/manualHost.ts: WorkshopManual': 'puts the workshop manual on the bench and its close-up on screen; its model is buildManualModel ("workshop manual")',
  'workshop/manual.ts: ManualBook': 'which page the workshop manual is open at: no model',
  'workshop/pitBody.ts: PitBody': 'the pit\'s colliders, no model',
  'workshop/pitCover.ts: PitCover': 'logic only: how far the pit\'s cover is wound over; its model is buildPitCover ("pitCover")',
  'workshop/pitHost.ts: PitHost': 'wires the pit\'s cover, colliders and the work from down in it into the game; its models are buildPit and buildPitCover',
  'workshop/service.ts: ServiceJob': 'logic only: the steps of a service',
  'workshop/service.ts: ServiceRun': 'logic only: a service under way',
  'workshop/shedView.ts: ShedView': 'places the shed kit\'s models in the barn; each is built ("catalogue", "compressor", "washer", "pit") and the rest is an invisible box',
  'workshop/spares.ts: Spares': 'logic only: what is in stock',
  'items/toolKit.ts: ToolKit': 'where every tool is, pure logic with no model of its own',
  'workshop/toolBoard.ts: ToolBoard': 'places the tool board over the bench and the tools on it, in the box and lying about; the board is built ("toolBoard") and so is each tool ("toolKit")',
  'workshop/keyBoard.ts: KeyBoard': 'places the key board in the barn and the keys left in the grass; the board is built ("keyBoard") and so is a lying key ("lyingKey")',
  'workshop/sparesShelf.ts: SparesShelf': 'places the spares rack and the tyre rack in the barn; both are built ("sparesRack", "tyreRack") and the rest is invisible boxes',
  'workshop/workshop.ts: Workshop': 'a host that wires the bench, the shelf and the notebook into game.ts; no model',
  'workshop/tyreValves.ts: TyreValves': 'puts invisible targets on a vehicle\'s tyre valves for the foot pump and a thumb (#2121); no model',
  'workshop/yardPick.ts: YardPick': 'puts invisible targets on a vehicle\'s own parts for the toolbox\'s jobs (#1616); no model',
  'workshop/yardGlow.ts: YardGlow': 'swaps the vehicle\'s own part meshes onto glowing copies of their materials from the job by hand\'s pool (#1870); no model',
};

const FIX = 'Read .claude/rules/looks.md: give it a shape (a frame, a lip, parts), a texture from the kits and small detail, then run this again. Do not add it to a KNOWN_ list.';

let models;
let ran;
beforeAll(async () => {
  ({ models, ran } = await buildWorldModels());
}, 120000);

const failing = (check) => models.filter(({ group }) => check(group)).map((m) => m.name);
const staleIn = (known, nowFailing) => Object.keys(known).filter((n) => !nowFailing.includes(n));

describe('the bare-block check on the real models', () => {
  it('has a model for every set piece and barn prop named in farDetail.ts, and none that is not named there', () => {
    const built = (kind) => models.filter((m) => m.kind === kind).map((m) => m.name).sort();
    expect(built('setPiece'), 'SET_PIECE_NAMES: add the new one to buildWorldModels in tests/helpers/worldModels.js').toEqual([...SET_PIECE_NAMES].sort());
    expect(built('barnProp'), 'BARN_PROP_NAMES: add the new one to buildWorldModels in tests/helpers/worldModels.js').toEqual([...BARN_PROP_NAMES].sort());
  });

  it('builds every build function of the items, the workshop and the world, or says in NOT_MODELS why not', () => {
    const missing = unbuilt(exportedMakers().functions, ran, NOT_MODELS);
    expect(missing, `no model was built with these (add the call to buildWorldModels in tests/helpers/worldModels.js, or a line to NOT_MODELS in this file). ${FIX}`).toEqual([]);
  });

  it('builds every model class of the items and the workshop, or says in NOT_MODELS why not', () => {
    const missing = unbuilt(exportedMakers().classes, ran, NOT_MODELS);
    expect(missing, `no model was built with these (add the call to buildWorldModels, or a line to NOT_MODELS in this file). ${FIX}`).toEqual([]);
  });

  it('lists in NOT_MODELS only what is still exported and still not built', () => {
    const { functions, classes } = exportedMakers();
    const gone = Object.keys(NOT_MODELS).filter((e) => ![...functions, ...classes].includes(e));
    const built = Object.keys(NOT_MODELS).filter((e) => ran.has(e.split(': ')[1]));
    expect(gone, 'no longer exported: remove it from NOT_MODELS').toEqual([]);
    expect(built, 'now built in the catalogue: remove it from NOT_MODELS').toEqual([]);
  });

  it('has no solid box of 1.5 m or more on every side, apart from the known ones', () => {
    const blocks = models.filter(({ group }) => bigBlocks(group).length);
    const report = blocks.map((m) => `${m.name} (${bigBlocks(m.group).length}, e.g. ${bigBlocks(m.group)[0].sides.map((s) => s.toFixed(1)).join(' x ')} m)`);
    expect(report.filter((r) => !(r.split(' (')[0] in KNOWN_BLOCKS)), `blocks, textured or not. ${FIX}`).toEqual([]);
    expect(staleIn(KNOWN_BLOCKS, blocks.map((m) => m.name)), 'no longer has a block (or is gone): remove it from KNOWN_BLOCKS').toEqual([]);
  });

  it('has no model that is a block, or a few blocks', () => {
    expect(failing(isFewBoxes), `these are blocks. ${FIX}`).toEqual([]);
  });

  it('has no model of too few parts, or too few triangles for its size, apart from the known ones', () => {
    const thin = failing(isThin);
    const detail = (n) => `${n} (${modelStats(models.find((m) => m.name === n).group).meshes} meshes, ${Math.round(modelStats(models.find((m) => m.name === n).group).triangles)} triangles)`;
    expect(thin.filter((n) => !(n in KNOWN_THIN)).map(detail), `too little to look like the real thing. ${FIX}`).toEqual([]);
    expect(staleIn(KNOWN_THIN, thin), 'no longer thin (or is gone): remove it from KNOWN_THIN').toEqual([]);
  });

  it('has no large model in one plain colour, apart from the known ones', () => {
    const plain = failing(isPlain);
    expect(plain.filter((n) => !(n in KNOWN_PLAIN)), `plain colour all over. ${FIX}`).toEqual([]);
    expect(staleIn(KNOWN_PLAIN, plain), 'now textured (or gone): remove it from KNOWN_PLAIN').toEqual([]);
  });
});

// The same checks on stand-ins, so each is shown to fail. Sizes are width x height x depth in metres.
const plain = new THREE.MeshStandardMaterial({ color: 0x8a8a80 });
const textured = new THREE.MeshStandardMaterial({ color: 0xffffff, map: new THREE.Texture() });
const box = (w, h, d, material = plain, at = [0, 0, 0], turn = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(...at);
  m.rotation.y = turn;
  return m;
};
const group = (...meshes) => {
  const g = new THREE.Group();
  g.add(...meshes);
  g.updateMatrixWorld(true);
  return g;
};
/** Two boxes merged into one mesh of one material, the way neighbourFarmProps.js builds its parts, so their world shape is baked into the vertices. */
const merged = (a, b, material = plain) => {
  const geos = [a, b].map((m) => {
    m.updateMatrix();
    return m.geometry.clone().applyMatrix4(m.matrix);
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), material);
  return mesh;
};
describe('the checks can fail', () => {
  it('fails one plain box of 12 x 6 x 8 m', () => {
    const g = group(box(12, 6, 8));
    expect(bigBlocks(g)).toHaveLength(1);
    expect(isFewBoxes(g)).toBe(true);
  });

  it.each([
    ['village', 12, 6, 8],
    ['neighbourFarm', 20, 8, 10],
  ])('fails a plain block added to %s, which is more than a thousand meshes', (name, w, h, d) => {
    const real = models.find((m) => m.name === name).group;
    const before = bigBlocks(real).length;
    const block = box(w, h, d, plain, [500, 0, 500]);
    real.add(block);
    real.updateMatrixWorld(true);
    try {
      expect(bigBlocks(real)).toHaveLength(before + 1);
    } finally {
      real.remove(block);
    }
  });

  it('fails a textured box of 12 x 6 x 8 m as well as a plain one', () => {
    expect(bigBlocks(group(box(12, 6, 8, textured)))).toHaveLength(1);
  });

  it('fails a 12 x 6 x 8 m building of four textured boxes', () => {
    // Two storeys of two halves: each is a box of 6 x 3 x 8 m.
    const chunky = group(box(6, 3, 8, textured, [-3, 1.5, 0]), box(6, 3, 8, textured, [3, 1.5, 0]), box(6, 3, 8, textured, [-3, 4.5, 0]), box(6, 3, 8, textured, [3, 4.5, 0]));
    expect(bigBlocks(chunky)).toHaveLength(4);
    // Four thin walls round nothing: no box is a block, but 48 triangles cannot cover 500 m2 of building.
    const walls = group(box(12, 6, 0.3, textured, [0, 3, -4]), box(12, 6, 0.3, textured, [0, 3, 4]), box(0.3, 6, 8, textured, [-6, 3, 0]), box(0.3, 6, 8, textured, [6, 3, 0]));
    expect(bigBlocks(walls)).toHaveLength(0);
    expect(isFewBoxes(walls)).toBe(false);
    expect(isThin(walls)).toBe(true);
  });

  it('finds boxes merged into one mesh by material, however they are turned', () => {
    const g = group(merged(box(12, 6, 8, plain, [0, 0, 0], 0.4), box(20, 8, 10, plain, [100, 0, 0], 1.1)));
    const found = solidBoxes(g).map((b) => b.sides.map((s) => Math.round(s)));
    expect(found).toEqual([[6, 8, 12], [8, 10, 20]]);
    expect(bigBlocks(g)).toHaveLength(2);
    // Boxes of any size merged with a model's other parts are still found, and a merged thin plank is not a block.
    const plank = merged(box(2, 0.1, 0.1, plain, [0, 0, 0]), box(3, 0.1, 0.1, plain, [10, 0, 0]));
    expect(bigBlocks(group(plank))).toHaveLength(0);
    expect(solidBoxes(group(plank))).toHaveLength(2);
  });

  it('does not take a model that is not boxes for one', () => {
    const ball = group(new THREE.Mesh(new THREE.IcosahedronGeometry(4, 2), plain));
    expect(solidBoxes(ball)).toHaveLength(0);
  });

  it('does not count a box nobody sees', () => {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 8), new THREE.MeshBasicMaterial({ visible: false }));
    expect(bigBlocks(group(proxy))).toHaveLength(0);
  });

  it('asks for more triangles of a larger model, and more of a barn than of a small item', () => {
    expect(minTriangles(0)).toBe(40);
    expect(TRIANGLES_PER_M2).toBeGreaterThan(0);
    expect(minTriangles(500)).toBeGreaterThan(minTriangles(1) * 10);
    // A hose-sized thing and a barn-sized thing built from the same 300 triangles of sticks: only the small one has enough.
    const sticks = (size) => group(...[0, 1, 2, 3, 4].map((i) => new THREE.Mesh(new THREE.CylinderGeometry(size, size, size * 10, 16), plain)));
    expect(isThin(sticks(0.02))).toBe(false);
    expect(isThin(sticks(8))).toBe(true);
  });

  it('fails a plain model of any size, a barn included, and passes a textured one', () => {
    const wall = (material) => group(new THREE.Mesh(new THREE.SphereGeometry(5, 64, 48), material));
    expect(isPlain(wall(plain))).toBe(true);
    expect(isPlain(wall(textured))).toBe(false);
  });

  it('fails a builder that is named and never built', () => {
    const exported = ['items/zzCrate.js: buildZzCrate', 'items/lunchBag.js: buildLunchBag'];
    expect(unbuilt(exported, new Set(['buildLunchBag']), {})).toEqual(['items/zzCrate.js: buildZzCrate']);
    // Listing it in NOT_MODELS is the one way to leave it out, and it needs a reason.
    expect(unbuilt(exported, new Set(['buildLunchBag']), { 'items/zzCrate.js: buildZzCrate': 'a reason' })).toEqual([]);
    // The catalogue records only what ran, so a name that is merely written down is not enough.
    expect(ran.has('buildLunchBag')).toBe(true);
    expect(ran.has('buildZzCrate')).toBe(false);
  });
});
