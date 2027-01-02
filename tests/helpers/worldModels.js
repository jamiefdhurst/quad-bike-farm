import * as THREE from 'three';
import { Scatter } from '../../src/world/scatter.ts';
import fs from 'node:fs';
import { vi } from 'vitest';
import { fakeCanvas } from './vehicleModels.js';
import { LAYOUT } from '../../src/world/layout.ts';
import { createTerrainHeight } from '../../src/world/terrainHeight.ts';
import { createFields } from '../../src/world/fields.ts';
import { Track } from '../../src/world/track.ts';
import { isSource } from '../../tools/sourceFiles.mjs';

// Every named set piece (SET_PIECE_NAMES, BARN_PROP_NAMES in world/farDetail.ts) and every carried item's and fixture's model, built in node
// the way the game builds them, for the tests that look at them as a whole (bareBlocks.test.js). The textures draw on canvases, so a canvas that
// accepts every call stands in; the colliders, the physics world and the GLTF models the trees use are stubs, as nothing here reads them (a stand-in model is a small rock
// and not a box, which the bare-block check would take for a block).

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** The context buildProps gives the world builders (world/props.ts), without a physics world or a GLTF model. */
export function headlessContext() {
  const scene = new THREE.Scene();
  const track = new Track(LAYOUT.trackPoints);
  const heights = createTerrainHeight(LAYOUT, track);
  const stub = new Proxy(function () {}, { get: () => stub, apply: () => stub });
  return {
    scene,
    layout: LAYOUT,
    heights,
    fields: createFields(LAYOUT),
    random: seeded(1234),
    fixedBox: () => {},
    anchors: [],
    scatter: new Scatter(), // the oaks and bushes the builders hand it are never scattered here: they are the farm's own, `farmOaks` here, not the builders'
    gateParams: {},
    drawDistance: stub,
    physics: stub,
    RAPIER: stub,
    models: new Proxy({}, { get: () => ({ scene: new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1)), scenes: [], animations: [] }) }),
    laneTexture: () => fakeCanvas(),
  };
}

/**
 * { models: [{ name, kind, group }], ran: Set of names }. `kind` is 'setPiece' (a name in SET_PIECE_NAMES), 'barnProp' (BARN_PROP_NAMES), 'world' (what
 * another world builder makes) or 'item' (carried, or a fixture). `ran` holds the name of every builder function and class that was actually called to make them, which
 * bareBlocks.test.js compares with what the source exports. Call from a beforeAll.
 */
export async function buildWorldModels() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const out = [];
  const ran = new Set();
  /**
   * Builds one model. `builder` is the exported function or class itself and `call` makes the model with it, as `(b) => b()` (the default) or
   * `(Cls, scene) => new Cls({ scene, ... })`: the builder given to `call` records that it ran, so naming one here and never calling it leaves it
   * out of `ran`. A function or `.group` / `.mesh` / `.model` is the model; for a class that only adds to the scene it is given, that scene is.
   */
  const trace = (builder) =>
    new Proxy(builder, {
      apply: (target, self, a) => (ran.add(builder.name), Reflect.apply(target, self, a)),
      construct: (target, a) => (ran.add(builder.name), Reflect.construct(target, a)),
    });
  const keep = (kind, name, made, scratch) => {
    const isObject = (o) => o && o.isObject3D;
    const group = isObject(made) ? made : [made?.group, made?.mesh, made?.model, made?.root].find(isObject) ?? (scratch.children.length ? scratch : null);
    if (!group) throw new Error(`${name} was not built`);
    group.updateMatrixWorld(true);
    out.push({ name, kind, group });
  };
  const add = (kind, name, builder, call = (b) => b()) => {
    const scratch = new THREE.Scene();
    keep(kind, name, call(trace(builder), scratch), scratch);
  };

  const c = headlessContext();
  // The models built from nothing of the farm are on the look bench's list (src/debug/benchPieces.ts, #2155), one list for both. Each is built
  // here by name where it always was, from the same streams, so it draws just what it did; a piece on the list this never builds fails.
  const { BENCH_PIECES } = await import('../../src/debug/benchPieces.ts');
  const kit = { trace, random: c.random, wear: seeded(1003), seeded, layout: LAYOUT, heightAt: c.heights.heightAt }; // `wear` weathers the pit's relics (#1003)
  const sharedNames = new Set();
  const shared = (...names) => {
    for (const name of names) {
      const p = BENCH_PIECES.find((q) => q.name === name);
      if (!p) throw new Error(`${name} is not on the bench's list (src/debug/benchPieces.ts)`);
      sharedNames.add(name);
      keep(p.kind, name, p.build(kit), new THREE.Scene());
    }
  };
  // The stubs (the draw distance's instanced tiles) land in the scene as well, and answer any lookup, so walk it for real objects only.
  const found = (name) => {
    let hit = null;
    const walk = (o) => {
      if (hit || !o || typeof o.type !== 'string') return;
      if (o.name === name) hit = o;
      else o.children?.forEach(walk);
    };
    walk(c.scene);
    return hit;
  };
  const heightAt = c.heights.heightAt;

  const { buildVillage } = await import('../../src/world/villageProps.ts');
  add('setPiece', 'village', buildVillage, (b) => {
    const built = b(c);
    return found('village') ?? built?.root;
  });
  // Nether Thornby on the new farm (#688, #819): its street's houses in their different designs, the lane's three houses and the small farm with its barn and walled yard.
  {
    const layoutVillage = LAYOUT;
    const scene = new THREE.Scene();
    const cNew = { ...c, scene, layout: layoutVillage, heights: createTerrainHeight(layoutVillage, new Track(layoutVillage.trackPoints)) };
    add('world', 'villageNew', buildVillage, (b) => (b(cNew), scene.children.find((o) => o.name === 'village')));
    // The lane's houses and the small farm, built in the same call into a set piece of their own (#1087).
    add('setPiece', 'villageApproach', buildVillage, () => scene.children.find((o) => o.name === 'villageApproach'));
    add('setPiece', 'villageGarage', buildVillage, () => scene.children.find((o) => o.name === 'villageGarage')); // and the garage with its corner (#1518)
  }
  const { buildNeighbourFarm } = await import('../../src/world/neighbourFarmProps.ts');
  add('setPiece', 'neighbourFarm', buildNeighbourFarm, (b) => (b(c), found('neighbourFarm')));
  // Her farmhouse (#910), built on its own as well as inside the yard's group.
  shared('farmhouse');
  const { buildRiverside } = await import('../../src/world/riverProps.ts');
  add('setPiece', 'riverside', buildRiverside, (b) => (b(c), found('riverside')));
  add('setPiece', 'brookFence', buildRiverside, () => found('brookFence')); // made by the same call (#999)
  shared('crossingPosts', 'riverCobbles'); // the crossing's depth posts and the river's cobbles (#1676, #1679)
  shared('pitStones'); // the Old Pit's boulders and loose stones (#1004)
  shared('farmOaks'); // the farm's oaks, near and from far off (#2463)
  shared('riverWillows'); // the river's willows, near and from far off (#564)
  const { buildRiverBars } = await import('../../src/world/riverBars.ts');
  add('world', 'riverBars', buildRiverBars, (b) => new THREE.Group().add(...b(c.heights.brook, (x, z) => c.heights.heightAt(x, z))));
  // The first of the new farm's water gates, held to the test on its own (#998): the riverside as a whole hides it.
  add('world', 'riverGate', buildRiverside, () => found('riverGate'));
  const { buildWoods } = await import('../../src/world/woodsProps.ts');
  shared('pitHawthorns', 'pitHawthornsAutumn', 'pitHawthornFar', 'pitAsh', 'pitBirch', 'pitDeadTrees', 'pitGorseBramble', 'heatherClumps', 'heatherClumpsFlower', 'heatherPatch', 'heatherPatchFlower', 'brackenBed', 'brackenBedOctober', 'brackenBedWinter', 'gorseClumps'); // the pit's trees and scrub (#1569)
  add('setPiece', 'logs', buildWoods, (b) => (b(c), found('logs')));
  add('setPiece', 'trailMarkers', buildWoods, () => found('trailMarkers')); // made by the same call
  add('world', 'woodTrees', buildWoods, () => found('woodTrees')); // the wood's ash, beech, birch, snag, hazel and holly from the nature kit (#848), the same call
  const { buildTrailSign } = await import('../../src/world/trailProps.ts');
  const { createWoods } = await import('../../src/world/woods.ts');
  add('world', 'trailSign', buildTrailSign, (b) => {
    const group = new THREE.Group();
    b({ ...c, scene: new THREE.Scene() }, createWoods(LAYOUT), group);
    return group.children[0];
  });
  const { buildQuarry } = await import('../../src/world/quarryProps.ts');
  add('setPiece', 'quarrySite', buildQuarry, (b) => (b(c), found('quarrySite')));
  // The pit's relics on their own as well, weathered as they stand there (#1003), so each is held to the test and not only the pit as a whole.
  shared('excavator', 'container', 'siteCabin', 'screeningPlant');
  const { buildPitHeaps } = await import('../../src/world/pitHeaps.ts');
  add('world', 'pitHeaps', buildPitHeaps, (b) => b(c, c.fields.quarry)); // the layer over its heaps and the stones at their feet (#1595)
  const { buildPitBoundary } = await import('../../src/world/quarryProps.ts');
  const two = LAYOUT;
  add('setPiece', 'pitFence', buildPitBoundary, (b) => b({ ...c, layout: two })); // the new farm's pit boundary needs the new farm's fields
  const { buildPitEntrance } = await import('../../src/world/quarryProps.ts');
  add('setPiece', 'pitEntrance', buildPitEntrance, (b) => b({ ...c, layout: two, scene: new THREE.Scene() })); // the lane gate dressed and its entrance (#1002)
  const { buildFarmBridge } = await import('../../src/world/farmBridge.ts');
  add('setPiece', 'farmBridge', buildFarmBridge, (b) => b({ ...c, layout: two, heights: createTerrainHeight(two, new Track(two.trackPoints)) })); // on the new farm's river (#689)
  const { buildHut } = await import('../../src/world/hutBuild.ts');
  add('setPiece', 'shepherdsHut', buildHut, (b) => b(c).group);
  const { buildLineUpBays } = await import('../../src/world/lineUpBays.ts');
  add('setPiece', 'lineUpSleepers', buildLineUpBays, (b) => b(c.scene, heightAt, LAYOUT.lineUp ?? { x: 0, z: 0, yaw: 0, length: 6, bays: 3 }).group);
  const { buildClimbCones, buildClimbFlags, buildConeCourse } = await import('../../src/world/startLine.ts');
  const gates = [0, 1, 2].map((i) => ({ x: i * 6, z: 0, tx: 1, tz: 0, half: 2 }));
  add('setPiece', 'climbCones', buildClimbCones, (b) => b(c.scene, heightAt, gates));
  add('setPiece', 'pitFlags', buildClimbFlags, (b) => b(c.scene, heightAt, gates));
  // The real course's shape: its start, six gates and finish, with their numbers, the board and the slalom poles (#831).
  const { coneGates, coneSpots, courseRules, DEFAULT_CONE_PARAMS } = await import('../../src/npc/coneCourse.ts');
  const course = coneGates({ ...LAYOUT.coneCourse, x: 0, z: 0 });
  add('setPiece', 'coneCourse', buildConeCourse, (b) => b(c.scene, heightAt, coneSpots(course), { gates: course, rules: courseRules(course, DEFAULT_CONE_PARAMS) }).group);
  // The orchard's houses, a hen (#1397) and the pig (#1398), the neighbour's quad and tractor (her trailer is the tipper's own model, built by tests/vehicleModels.test.js), the
  // vehicle mover's pickup, the rolling road's trailer and a bundle of brushwood.
  shared('henHouse', 'pigArk', 'hen', 'henSussex', 'henSpeckled', 'pig', 'pigTrough', 'farmQuad', 'loaderTractor', 'transporter', 'rolling-road-trailer', 'brushwood');
  // The field landmarks (#815) stand on the new farm, so they are built on its ground and with its places.
  const c2 = { ...c, layout: two, heights: createTerrainHeight(two, new Track(two.trackPoints)) };
  const spot = (kind) => two.fieldLandmarks.find((l) => l.kind === kind);
  const land = await import('../../src/world/landmarkProps.ts');
  add('setPiece', 'loneOak', land.buildLoneOak, (b) => b(c2, spot('loneOak')));
  add('setPiece', 'oldGateposts', land.buildGateposts, (b) => b(c2, spot('oldGateposts')));
  add('setPiece', 'deadElm', land.buildDeadElm, (b) => b(c2, spot('deadElm')));
  add('setPiece', 'farPond', land.buildFarPond, (b) => b(c2, spot('farPond')));
  add('setPiece', 'castRoller', land.buildRoller, (b) => b(c2, spot('castRoller')));
  add('setPiece', 'loneAsh', land.buildLoneAsh, (b) => b(c2, spot('loneAsh')));
  add('setPiece', 'brookAlders', land.buildAlders, (b) => b(c2, spot('brookAlders')));
  add('setPiece', 'bigOaks', land.buildBigOaks, (b) => b(c2, spot('bigOaks')));
  add('setPiece', 'pollardOak', land.buildPollardOak, (b) => b(c2, spot('pollardOak')));
  // The Moor's set pieces and the models they are made of (#713), on the new farm.
  const moor = await import('../../src/world/moorProps.ts');
  add('setPiece', 'moor', moor.buildMoorProps, (b) => (b(c2), found('moor')));
  shared('trigPillar', 'cairn');
  add('world', 'moorGrid', moor.buildMoorGrid, (b) => b(c2, 1.6));
  add('world', 'moorGridRails', moor.buildGridRails, (b) => b([{ name: 'rails', from: [0, 0], to: [0, 2.5] }, { name: 'ditch rails', from: [0, 2.5], to: [0, 3.6], ditch: true }], (_x, z) => (z > 2.6 && z < 3.5 ? -0.4 : 0)));
  shared('bridleGate', 'ladderStile');
  // Hollow Wood's veteran oak and the woodpile's scenery (#683), on the new farm.
  add('setPiece', 'veteranOak', land.buildVeteranOak, (b) => b(c2, { at: [two.woods.oak.x, two.woods.oak.z] }));
  const { buildLogYardScenery } = await import('../../src/world/logYardProps.ts');
  add('setPiece', 'logYardScenery', buildLogYardScenery, (b) => (b(c2), found('logYardScenery')));

  // The farmstead's garden wall and the rail along Home Ground (#682), on the new farm.
  const farmstead = await import('../../src/world/farmsteadProps.ts');
  add('setPiece', 'gardenWall', farmstead.buildGardenWall, (b) => b(c2));
  add('setPiece', 'homeRails', farmstead.buildHomeRails, (b) => b(c2));
  const yardKit = await import('../../src/world/yardKit.ts');
  add('setPiece', 'yardGates', yardKit.buildYardGates, (b) => b(c2));
  const props = await import('../../src/world/props.ts');
  const { DEFAULT_GATE_PARAMS } = await import('../../src/world/gates.ts');
  // The nine tied-open field gates in the stock gateways (#1448), together, built on a scene of their own.
  add('world', 'fieldGates', props.buildFieldGates, (b) => {
    const scene = new THREE.Scene();
    b({ ...c2, scene, gateParams: { ...DEFAULT_GATE_PARAMS } });
    const all = new THREE.Group();
    all.name = 'fieldGates';
    all.add(...scene.children);
    return all;
  });
  add('world', 'yardLeaves', props.buildYardLeaves, (b) => (b({ ...c2, gateParams: { ...DEFAULT_GATE_PARAMS } }), found('gate:yardHome')));
  add('setPiece', 'yardFurniture', yardKit.buildYardFurniture, (b) => b(c2));
  add('setPiece', 'stackyardKit', yardKit.buildStackyardKit, (b) => b(c2));
  const yardLights = await import('../../src/world/yardLights.ts');
  add('setPiece', 'yardLights', yardLights.buildYardLights, (b) => b(c2));
  shared('barnGear', 'lampPole');
  shared('smallFarmYard'); // its concrete and the farmhouse's front garden (#1513)
  shared('smallFarmBarn'); // the small farm's stone barn alone (#1510)
  shared('speedLimitSigns', 'villageSign'); // the village's signs (#1529)
  shared('smallFarmhouse', 'smallFarmhouseDoor', 'laneBungalow', 'laneGabled', 'villageTerrace'); // the lane's houses and the street's terrace (#1517), and the farmhouse's door on a piece of its wall (#1511)
  const vane = await import('../../src/world/weatherVane.ts');
  add('setPiece', 'weatherVane', vane.buildWeatherVane, (b) => b(c2));
  const trim = await import('../../src/world/barnTrim.ts');
  const { barnShape } = await import('../../src/world/barn.ts');
  const barnTwo = { ...two, ...two.barnLocal }; // the farm's one building (#818)
  const { roofOf } = await import('../../src/world/barnWide.ts');
  add('world', 'barnWideTrim', trim.buildWideTrim, (b) => b({ shape: barnShape(barnTwo), floorY: 0, roof: roofOf(barnShape(barnTwo)), random: c.random }));
  const bayKit = await import('../../src/world/bayKit.ts');
  add('world', 'bayKit', bayKit.buildBayKit, (b) => b({ bays: [c.layout.bay, c.layout.bay2], floorY: 0, random: c.random }));
  add('world', 'barnGully', bayKit.buildGully, (b) => b({ x: 0, z: 0, groundY: 0 }));

  // The drive's cattle grid and reflector posts (#568): the grid is built with today's layout's and the new farm's, which place it in different gateways.
  const drive = await import('../../src/world/driveProps.ts');
  const { createCattleGrid } = await import('../../src/world/cattleGrid.ts');
  add('setPiece', 'cattleGrid', drive.buildCattleGrid, (b) => b({ ...c2, grid: createCattleGrid(two) }));
  add('setPiece', 'driveReflectors', drive.buildReflectorPosts, (b) => b(c2));

  // The neighbour's land across the lane (#569) and her cows, on the new farm's ground.
  const { buildNeighbourLand } = await import('../../src/world/neighbourLandProps.ts');
  add('setPiece', 'neighbourLand', buildNeighbourLand, (b) => (b(c2), found('neighbourLand')));
  // Her fields' gates, troughs and feeders (#1490), whole and a piece at a time.
  const { buildLandDressing } = await import('../../src/world/landDressing.ts');
  add('world', 'landDressing', buildLandDressing, (b) => {
    const { gates, stock } = b({ ...c2, scene: new THREE.Group() });
    return new THREE.Group().add(gates, ...stock);
  });
  shared('landGateShut', 'landGateOpen', 'laneFieldGate', 'fieldGate', 'neighbourStock');
  shared('backLaneGate'); // one of Back Lane's gates on its own (#1747)
  // Back Lane's gates and hedges (#686), on the new farm's ground: its furniture is a group to each stretch of road (#1018), all of them checked as one.
  const { buildBackLaneProps } = await import('../../src/world/backLaneProps.ts');
  add('setPiece', 'backLane', buildBackLaneProps, (b) => {
    const all = new THREE.Group();
    all.name = 'backLane';
    all.add(...b(c2).groups);
    return all;
  });
  // The A-road's hedges, junction furniture and bus stop flag, and the lane's cottages, gateways, bin and postbox (#687), on the new farm's ground.
  const { buildARoadProps } = await import('../../src/world/aRoadProps.ts');
  add('setPiece', 'junctions', buildARoadProps, (b) => (b(c2), found('junctions')));
  const { buildLaneFittings } = await import('../../src/world/laneFittingsProps.ts');
  add('setPiece', 'laneCottages', buildLaneFittings, (b) => (b(c2), found('laneCottages')));
  const { buildVerge } = await import('../../src/world/laneVerge.ts');
  const { roadNetwork } = await import('../../src/world/roads.ts');
  add('world', 'laneVerge', buildVerge, (b) => {
    const g = new THREE.Group();
    for (const x of b({ ...c2, scene: new THREE.Group() }, roadNetwork(two).road('backLane'), () => false)) g.add(x);
    return g;
  });
  // The stone tracks' hardcore, its potholes' water and its loose stones (#1447), on every stone track of the farm, with a real draw distance so
  // the stones and strips it hands over are in the group.
  const { buildHardcoreTracks } = await import('../../src/world/hardcoreTrack.ts');
  const { DrawDistance } = await import('../../src/world/tiledInstances.ts');
  add('world', 'hardcoreTracks', buildHardcoreTracks, (b) => b({ ...c, scene: new THREE.Scene(), roads: roadNetwork(c.layout), drawDistance: new DrawDistance({}) }));
  // The drive's and her track's tarmac (#1471), with its seams, straw and potholes' water, built the same way.
  const { buildTarmacTracks } = await import('../../src/world/tarmacTracks.ts');
  add('world', 'tarmacTracks', buildTarmacTracks, (b) => b({ ...c, scene: new THREE.Scene(), roads: roadNetwork(c.layout), drawDistance: new DrawDistance({}) }));
  // The lanes' signs, the A-road's junctions and the lane's fittings (#687), the lorry, a drain and a stile.
  shared('passingPlaceSign', 'singleTrackSign', 'nationalLimitSign', 'bendSign', 'doubleBendSign', 'summitSign', 'fordSign', 'sheepSign', 'chevronBoard', 'depthGauge', 'fingerpost');
  shared('advanceSignSouth', 'advanceSignNorth', 'townsSign', 'placeFlag'); // the A-road's direction signs (#1532)
  shared('giveWaySign', 'giveWayAheadSign', 'fingerpostArms', 'gritBin', 'gritHeap', 'postbox', 'binStand', 'lorry', 'drainGrate', 'stile', 'cattleGridSign', 'noFootwaySign', 'wayInSign', 'wayOutSign');
  // The neighbour's dairy (#569): the four pieces, each on the new farm's neighbour's own shape and yard ground, with the materials they share.
  const dairy = await import('../../src/world/dairyKit.ts');
  const { neighbourFarmShape } = await import('../../src/world/neighbourFarm.ts');
  const nf = neighbourFarmShape(two);
  const dm = dairy.dairyMaterials(c.random, new THREE.MeshStandardMaterial({ color: 0x9d9b94 }));
  const y0 = c2.heights.heightAt(...[(nf.outline.minX + nf.outline.maxX) / 2, (nf.outline.minZ + nf.outline.maxZ) / 2]);
  add('world', 'parlour', dairy.buildParlour, (b) => b(nf.parlour, y0, dm));
  add('world', 'collectingYard', dairy.buildCollectingYard, (b) => b(nf.collecting, nf.parlour, y0, dm));
  add('world', 'tankRoom', dairy.buildTankRoom, (b) => b(nf.tankRoom, nf.parlour, y0, dm));
  add('world', 'slurryStore', dairy.buildSlurryStore, (b) => b(nf.slurry, y0, dm));
  // What stands about her yard (#911): every piece the layout lists, built together as the yard builds them.
  const yardProps = await import('../../src/world/neighbourYardProps.ts');
  add('world', 'yardFurniture', yardProps.buildYardFurniture, (b) => b(nf, y0, dm, { random: c.random }));
  // Her name board on the wall by the gateway and her letter box on the gatepost (#1481).
  const her = await import('../../src/world/neighbourFarmProps.ts');
  add('world', 'nameBoard', her.buildNameBoard, (b) => b(c.random));
  // The small farm's trough, pallets, churn and name board (#1514).
  shared('pubPicnicTable', 'pubRoundTables', 'pubPostSign', 'pubABoard'); // what stands outside the pub (#1543)
  shared('shopVegetableStand', 'shopCoal', 'shopLogs', 'shopBikeRack', 'shopNewspaperBoard', 'shopLitterBin', 'shopPostOfficeSign'); // and before the shop (#1544)
  shared('villageMemorial', 'greenBench', 'greenNoticeBoard', 'greenDogBin', 'villageOak'); // and on the village green (#1547)
  shared('villageBusStop', 'busStopBox'); // the bus stops, and one's box on the road (#1548)
  shared('phoneKiosk', 'kioskTelephone'); // the telephone kiosk, and the telephone in it (#1545)
  shared('smallFarmTrough', 'smallFarmPallets', 'smallFarmChurn', 'smallFarmNameBoard');
  const street = await import('../../src/world/kits/streetFurniture.ts');
  add('world', 'letterBox', street.letterBox, (b) => b(c.random));
  for (const [name, n] of [['pillarBox'], ['streetLamp', 7], ['streetBench'], ['busStopFlag', 'road']]) add('world', name, street[name], (b) => b(n)); // the village street's castings (#1546)
  const cattle = await import('../../src/world/cattleModel.ts');
  shared('cow');
  add('world', 'herd', cattle.buildHerd, (b) => b(two.neighbourLand.cows, () => 0));
  add('world', 'driveVerge', drive.buildDriveVerge, (b) => b(c2));

  // The barn's props and what hangs or lies on them.
  shared('tyreRack', 'sparesRack', 'bottleShelf', 'lyingKey', 'toolBoard', 'toolHammer', 'toolKit', 'keyBoard', 'batteryCharger', 'trolley-jack', 'axle-stand', 'benchTop', 'scrapBin');
  shared('jumperRack', 'helmetHooks', 'barn-desk', 'wallClock', 'snackTin');

  // The rest of what the world's builders make, each into a scene of its own so the model is what it put there.
  const into = (b, scene, more = {}) => (b({ ...c, scene, ...more }), scene);
  const { buildBarnShed } = await import('../../src/world/barnBuild.ts');
  add('world', 'barn', buildBarnShed, (b, scene) => into(b, scene));
  add('world', 'barnOne', buildBarnShed, (b, scene) => into(b, scene, { layout: LAYOUT, heights: { heightAt: () => 0 } })); // the new farm's one building
  const { buildOutbuildings } = await import('../../src/world/outbuildingProps.ts');
  const bale = { geo: new THREE.CylinderGeometry(0.7, 0.7, 1.2, 12), straw: new THREE.MeshStandardMaterial({ color: 0xc8a850 }) };
  add('world', 'outbuildings', buildOutbuildings, (b, scene) => into(b, scene, { bale }));
  const { buildHill } = await import('../../src/world/hillProps.ts');
  add('world', 'hill', buildHill, (b, scene) => into(b, scene));
  const { buildBrookCulvert } = await import('../../src/world/brookProps.ts');
  add('world', 'brookCulvert', buildBrookCulvert, (b, scene) => into(b, scene));
  // The new farm's lane crosses the brook on the village's bridge (#688): the same builder, on layout 2.
  const layoutTwo = LAYOUT;
  const heightsTwo = createTerrainHeight(layoutTwo, new Track(layoutTwo.trackPoints));
  add('setPiece', 'laneBridge', buildBrookCulvert, (b, scene) => into(b, scene, { layout: layoutTwo, heights: heightsTwo }));
  const { buildBrookPipe } = await import('../../src/world/brookPipe.ts');
  add('setPiece', 'brookPipe', buildBrookPipe, (b, scene) => into(b, scene, { heights: heightsTwo }));
  const { buildElectricFence } = await import('../../src/world/electricFenceBuild.ts');
  add('world', 'electricFence', buildElectricFence, (b, scene) => into(b, scene));
  const { buildJumpRamp } = await import('../../src/world/jumpRamp.ts');
  add('world', 'jumpRamp', buildJumpRamp, (b, scene) => into(b, scene));
  const { buildDragStrip } = await import('../../src/world/dragStrip.ts');
  add('world', 'dragStrip', buildDragStrip, (b, scene) => (b(scene, heightAt, LAYOUT.dragStrip), scene));
  const { buildStartLine } = await import('../../src/world/startLine.ts');
  add('world', 'startLine', buildStartLine, (b, scene) => b(scene, heightAt, c.track ?? new Track(LAYOUT.trackPoints), 0.5, 4));
  shared('moneyTin', 'biscuitTin', 'biscuitShelf', 'rosette');

  // Carried items and the workshop's fixtures: the builders that need no scene or physics world, then the classes that put their own model in the scene.
  shared('boosterPack', 'battery small', 'battery big', 'lunchBag', 'generator', 'slungCoat gate', 'slungCoat rack', 'rackStrap', 'woodRound', 'woodLog');
  shared('notebook', 'workshop manual', 'compressor', 'washer', 'pit', 'pitCover', 'catalogue', 'heldPlug', 'heldFilter', 'heldPiston', 'heldChain');
  shared('heldDipstick', 'heldRag', 'tankNeck', 'heldTankStick');
  await addItemClasses(add, shared, c, heightAt);

  const unbuiltPieces = BENCH_PIECES.filter((p) => !sharedNames.has(p.name)).map((p) => p.name);
  if (unbuiltPieces.length) throw new Error(`on the bench's list but never built here: ${unbuiltPieces.join(', ')}`);
  return { models: out, ran };
}

/**
 * The classes of src/items that put a model of their own in the scene they are given, each built the way the game builds it (world/props.ts,
 * game.ts): those on the bench's list by name (`shared`), and here the ones built with stand-ins the list can't type (a vehicle, a physics world).
 */
async function addItemClasses(add, shared, c, heightAt) {
  const world = { layout: LAYOUT, heights: c.heights, heightAt, groundHeightAt: heightAt };
  const stub = c.physics;
  const here = { position: new THREE.Vector3(0, 0, 0), yaw: 0 };
  const placed = (scene, more = {}) => ({ scene, world, ...here, ...more });
  const from = (file) => import(`../../src/items/${file}.ts`);

  shared('antiGelBottle');
  const { BatteryItem } = await from('battery');
  add('item', 'batteryItem', BatteryItem, (C, scene) => new C({ scene, world, unit: { id: 'test', name: 'Test', quad: { model: new THREE.Group() } } }));
  shared('boosterPackItem', 'brushwoodHeap');
  const { Chain } = await from('chain');
  add('item', 'chain', Chain, (C, scene) => {
    const chain = new C({ scene, tractor: { position: new THREE.Vector3(), model: new THREE.Group() }, anchor: () => new THREE.Vector3() });
    scene.add(chain.handHook); // the hook in your hand: the chain itself is a line
    return scene;
  });
  shared('coolantBottle', 'feedBucket', 'feedBin');
  const { FuelTank } = await from('fuelTank');
  add('item', 'fuelTank', FuelTank, (C, scene) => new C(placed(scene, { physics: stub, RAPIER: stub })));
  const { Hose } = await from('hose');
  add('item', 'hose', Hose, (C, scene) => new C(placed(scene)));
  shared('jerryCan', 'jumpLeads');
  const { Mugs } = await from('mug');
  add('item', 'mug', Mugs, (C, scene) => new C(scene, heightAt).make(0xaa3333));
  add('item', 'flaskCup', Mugs, (C, scene) => new C(scene, heightAt).makeFlaskCup());
  shared('oilBottle', 'plugAdditive', 'carriedBottle', 'bottleModel', 'toolbox', 'towRope');
  const { Winch } = await from('winch');
  add('item', 'winch', Winch, (C, scene) => {
    scene.add(new C({ scene, unit: { quad: { model: new THREE.Group() } } }).handHook);
    return scene;
  });
  shared('woodPiece', 'woodStack');
}

/** A mesh nobody sees: every material invisible (the boxes the player looks at to use something). It is not part of the model. */
const isProxy = (o) => (Array.isArray(o.material) ? o.material : [o.material]).every((m) => m && m.visible === false);

/**
 * What a model is made of: meshes, triangles, whether every mesh is a box (one `BoxGeometry`, or a box's twelve triangles), and the share of its
 * surface (m2, as it stands in the world) that has a texture or vertex colours, against a plain colour.
 */
export function modelStats(group) {
  group.updateMatrixWorld(true);
  const s = { meshes: 0, triangles: 0, boxes: 0, area: 0, texturedArea: 0 };
  const [a, b, c, scale] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  group.traverse((o) => {
    if (!o.isMesh || isProxy(o)) return;
    const g = o.geometry;
    const pos = g.attributes.position;
    const n = g.index ? g.index.count : pos.count;
    const copies = o.isInstancedMesh ? o.count : 1;
    s.meshes++;
    s.triangles += (n / 3) * copies;
    if (g.type === 'BoxGeometry' || n / 3 <= 12) s.boxes++;
    o.matrixWorld.decompose(a, new THREE.Quaternion(), scale);
    const k = Math.cbrt(Math.abs(scale.x * scale.y * scale.z)) ** 2;
    let area = 0;
    for (let i = 0; i < n; i += 3) {
      const at = (j) => (g.index ? g.index.getX(i + j) : i + j);
      a.fromBufferAttribute(pos, at(0));
      b.fromBufferAttribute(pos, at(1));
      c.fromBufferAttribute(pos, at(2));
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    area *= k * copies;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    s.area += area;
    if (m.map || m.vertexColors) s.texturedArea += area;
  });
  s.textured = s.area > 0 ? s.texturedArea / s.area : 1;
  return s;
}

/**
 * What a piece costs to draw, as an issue's Cost: line gives it (#1788): draw calls (one for each visible mesh, line or point cloud, and one for
 * each material group of a mesh with several materials; an instanced mesh is one), triangles (an instanced mesh's times its copies) and the
 * distinct materials. Hidden objects and the invisible boxes you look at to use something are not drawn, so they are left out.
 */
export function pieceCost(group) {
  const c = { drawCalls: 0, triangles: 0, materials: 0 };
  const seen = new Set();
  const walk = (o) => {
    if (!o.visible) return;
    if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !isProxy(o)) {
      const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter((m) => m && m.visible !== false);
      mats.forEach((m) => seen.add(m.uuid));
      const g = o.geometry;
      const groups = Array.isArray(o.material) && g?.groups?.length ? g.groups.filter((gr) => o.material[gr.materialIndex]?.visible !== false).length : 1;
      c.drawCalls += groups;
      const n = g?.index ? g.index.count : g?.attributes?.position?.count;
      if (o.isMesh && typeof n === 'number') c.triangles += (n / 3) * (o.isInstancedMesh && typeof o.count === 'number' ? o.count : 1); // a draw-distance stub answers any lookup with itself, so it counts no triangles
    }
    o.children.forEach(walk);
  };
  walk(group);
  // A field landmark is its group and a body beside it in the scene (its trunk and crown, landmarkProps.ts), which is drawn too (#955).
  if (group.userData?.body?.isObject3D) walk(group.userData.body);
  c.materials = seen.size;
  c.triangles = Math.round(c.triangles);
  return c;
}

// The checks. Each is one function from a model to what it found, which bareBlocks.test.js calls for the real models and for the stand-ins that
// show each check can fail, so the two cannot drift apart.

export const MIN_MESHES = 2;
export const BASE_TRIANGLES = 40; // a model of no surface at all still has this many triangles
export const TRIANGLES_PER_M2 = 1.7; // the most that every model now (bar those in KNOWN_THIN) passes: the drag strip, 1,212 triangles over 680 m2, is the lowest at 1.72
export const BLOCK_MESHES = 3; // this many meshes or fewer, all of them boxes, is a block with a lid
export const BLOCK_SIDE = 1.5; // m: a single solid box with all three sides at least this long is a block, whatever its texture
export const MIN_PLAIN_AREA = 1; // m2: a model with less surface than this, in one plain colour, is a small thing (a bolt, a strap) and not judged on its texture
export const MIN_TEXTURED = 0.1; // of the surface, which must have a texture or vertex colours (the kits' canvas textures) above MIN_PLAIN_AREA

const SNAP = 1e4; // positions are matched to a tenth of a millimetre to find which triangles share a corner
const tolerance = (a, b) => Math.abs(a - b) <= 0.02 * Math.max(a, b) + 1e-6;

const pieces = new WeakMap();
/** The connected pieces of a geometry (triangles that share a corner position), as { triangles, corners: [Vector3, ...] } with each corner once. */
function geometryPieces(g) {
  if (pieces.has(g)) return pieces.get(g);
  const pos = g.attributes.position;
  const n = g.index ? g.index.count : pos.count;
  const keyOf = new Map();
  const corners = [];
  const parent = [];
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const cornerAt = (i) => {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * SNAP)},${Math.round(y * SNAP)},${Math.round(z * SNAP)}`;
    let id = keyOf.get(key);
    if (id === undefined) {
      id = corners.length;
      keyOf.set(key, id);
      corners.push(new THREE.Vector3(x, y, z));
      parent.push(id);
    }
    return id;
  };
  const triangles = [];
  for (let i = 0; i < n; i += 3) {
    const t = [0, 1, 2].map((j) => cornerAt(g.index ? g.index.getX(i + j) : i + j));
    triangles.push(t);
    parent[find(t[1])] = find(t[0]);
    parent[find(t[2])] = find(t[0]);
  }
  const byRoot = new Map();
  for (const t of triangles) {
    const r = find(t[0]);
    if (!byRoot.has(r)) byRoot.set(r, []);
    byRoot.get(r).push(t);
  }
  const out = [];
  for (const tris of byRoot.values()) {
    if (tris.length !== 12) {
      out.push({ triangles: tris.length, box: null });
      continue;
    }
    const ids = [...new Set(tris.flat())];
    // A box is twelve triangles on eight corners, every one a right triangle (a corner of a face cut along its diagonal).
    const right = tris.every((t) => {
      const d = [0, 1, 2].map((j) => corners[t[j]].distanceToSquared(corners[t[(j + 1) % 3]])).sort((a, b) => a - b);
      return tolerance(d[0] + d[1], d[2]);
    });
    out.push({ triangles: 12, box: ids.length === 8 && right ? { corners, tris } : null });
  }
  pieces.set(g, out);
  return out;
}

/** The three side lengths of a box piece after `matrix`, longest last. Each face's two triangles contribute their two shorter edges (the third is the diagonal). */
function boxSides({ corners, tris }, matrix) {
  const world = corners.map((v) => v.clone().applyMatrix4(matrix));
  const edges = [];
  for (const t of tris) {
    const e = [0, 1, 2].map((j) => world[t[j]].distanceTo(world[t[(j + 1) % 3]])).sort((a, b) => a - b);
    edges.push(e[0], e[1]);
  }
  edges.sort((a, b) => a - b);
  const clusters = [];
  for (const e of edges) {
    const last = clusters[clusters.length - 1];
    if (last && tolerance(last[last.length - 1], e)) last.push(e);
    else clusters.push([e]);
  }
  // Each of the three sides is eight of the twenty-four edges: a cluster with sixteen is two sides of the same length.
  const sides = clusters.flatMap((cl) => Array(Math.max(1, Math.round(cl.length / 8))).fill(cl[Math.floor(cl.length / 2)]));
  while (sides.length < 3) sides.push(sides[sides.length - 1]);
  return sides.slice(0, 3);
}

/** Every solid box in the model, however it is made (a box mesh, or twelve triangles of a merged mesh): [{ mesh: the mesh's name, sides: [a, b, c] }] in metres. */
export function solidBoxes(group) {
  group.updateMatrixWorld(true);
  const found = [];
  const matrix = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (isProxy(o)) return;
    for (const p of geometryPieces(o.geometry)) {
      if (!p.box) continue;
      for (let i = 0; i < (o.isInstancedMesh ? Math.min(o.count, 100) : 1); i++) {
        matrix.copy(o.matrixWorld);
        if (o.isInstancedMesh) {
          o.getMatrixAt(i, instance);
          matrix.multiply(instance);
        }
        found.push({ mesh: o.name || o.geometry.type, sides: boxSides(p.box, matrix) });
      }
    }
  });
  return found;
}

/** The solid boxes of the model with all three sides at least BLOCK_SIDE: a block, plain or textured, hidden in a big group or not. */
export function bigBlocks(group) {
  return solidBoxes(group).filter((b) => b.sides[0] >= BLOCK_SIDE);
}

/** Is the whole model a few boxes (BLOCK_MESHES meshes or fewer, all of them box geometry)? */
export function isFewBoxes(group) {
  const s = modelStats(group);
  return s.meshes <= BLOCK_MESHES && s.boxes === s.meshes;
}

/** The triangles a model of this much surface (m2) must have at least. */
export const minTriangles = (area) => BASE_TRIANGLES + TRIANGLES_PER_M2 * area;

/** Does the model have too few parts, or too few triangles for how much surface it has? */
export function isThin(group) {
  const s = modelStats(group);
  return s.meshes < MIN_MESHES || s.triangles < minTriangles(s.area);
}

/** Is the model a large surface in one plain colour? */
export function isPlain(group) {
  const s = modelStats(group);
  return s.area >= MIN_PLAIN_AREA && s.textured < MIN_TEXTURED;
}

/**
 * Every `export function build[A-Z]...` of src/items, src/workshop, src/world and src/visitors (which was the world's until #1933) and every
 * `export class` of src/items and src/workshop, as `dir/file.js: Name`.
 */
export function exportedMakers() {
  const functions = [];
  const classes = [];
  for (const dir of ['items', 'workshop', 'world', 'visitors']) {
    for (const f of fs.readdirSync(new URL(`../../src/${dir}/`, import.meta.url)).filter(isSource)) {
      const src = fs.readFileSync(new URL(`../../src/${dir}/${f}`, import.meta.url), 'utf8');
      for (const m of src.matchAll(/^export function (build[A-Z]\w*)/gm)) functions.push(`${dir}/${f}: ${m[1]}`);
      if (dir !== 'world' && dir !== 'visitors') for (const m of src.matchAll(/^export class (\w+)/gm)) classes.push(`${dir}/${f}: ${m[1]}`);
    }
  }
  return { functions, classes };
}

/**
 * The exported makers (from exportedMakers) that no model was built with: not in `ran` (the names buildWorldModels recorded as called) and not
 * explained in `notModels`. A name in a list that nothing calls does not count, so naming a builder without building it fails.
 */
export function unbuilt(exported, ran, notModels) {
  return exported.filter((e) => !ran.has(e.split(': ')[1]) && !(e in notModels));
}
