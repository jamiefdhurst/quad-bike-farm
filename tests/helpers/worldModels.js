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
    scatter: new Scatter(), // the oaks and bushes the builders hand it are never scattered here: they are the farm's models, not the builders'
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
  const add = (kind, name, builder, call = (b) => b()) => {
    const scratch = new THREE.Scene();
    const traced = new Proxy(builder, {
      apply: (target, self, a) => (ran.add(builder.name), Reflect.apply(target, self, a)),
      construct: (target, a) => (ran.add(builder.name), Reflect.construct(target, a)),
    });
    const made = call(traced, scratch);
    const isObject = (o) => o && o.isObject3D;
    const group = isObject(made) ? made : [made?.group, made?.mesh, made?.model, made?.root].find(isObject) ?? (scratch.children.length ? scratch : null);
    if (!group) throw new Error(`${name} was not built`);
    group.updateMatrixWorld(true);
    out.push({ name, kind, group });
  };

  const c = headlessContext();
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
  }
  const { buildNeighbourFarm } = await import('../../src/world/neighbourFarmProps.ts');
  add('setPiece', 'neighbourFarm', buildNeighbourFarm, (b) => (b(c), found('neighbourFarm')));
  // Her farmhouse (#910), built on its own as well as inside the yard's group.
  const { buildFarmhouse } = await import('../../src/world/neighbourFarmProps.ts');
  const { neighbourFarmShape: houseShape } = await import('../../src/world/neighbourFarm.ts');
  add('world', 'farmhouse', buildFarmhouse, (b) => b(houseShape(c.layout), 0, { fixedBox: c.fixedBox, random: c.random }).group);
  const { buildRiverside } = await import('../../src/world/riverProps.ts');
  add('setPiece', 'riverside', buildRiverside, (b) => (b(c), found('riverside')));
  add('setPiece', 'brookFence', buildRiverside, () => found('brookFence')); // made by the same call (#999)
  // The first of the new farm's water gates and the gateway from Hay Meadow, held to the test on their own (#998): the riverside as a whole hides them.
  add('world', 'riverGate', buildRiverside, () => found('riverGate'));
  add('world', 'riverGateway', buildRiverside, () => found('riverGateway'));
  const { buildWoods } = await import('../../src/world/woodsProps.ts');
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
  const wear = seeded(1003);
  const { buildExcavator, excavatorMaterials } = await import('../../src/world/excavatorModel.ts');
  add('world', 'excavator', buildExcavator, (b) => b(excavatorMaterials(c.random, wear)).group);
  const { buildContainer, containerMaterials } = await import('../../src/world/containerModel.ts');
  add('world', 'container', buildContainer, (b) => b(containerMaterials(c.random, wear), c.random).group);
  const { buildCabin, cabinMaterials } = await import('../../src/world/siteCabinModel.ts');
  add('world', 'siteCabin', buildCabin, (b) => b(cabinMaterials(c.random, wear)).group);
  const { buildScreeningPlant, plantMaterials } = await import('../../src/world/screeningPlantModel.ts');
  add('world', 'screeningPlant', buildScreeningPlant, (b) => b(plantMaterials(c.random, wear), { headX: 16, headY: 4.2, ground: () => -0.06, side: 1 }).group);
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
  const { buildHenHouse, buildPigArk } = await import('../../src/world/orchardKit.ts');
  add('world', 'henHouse', buildHenHouse, (b) => b(seeded(61)));
  add('world', 'pigArk', buildPigArk, (b) => b(seeded(127)));
  const { buildFarmQuad } = await import('../../src/vehicle/neighbourVehicles.ts');
  add('world', 'farmQuad', buildFarmQuad, (b) => b(0x4c6a3c)); // the neighbour's quad, worn (#925); her trailer is the tipper's own model, built by tests/vehicleModels.test.js
  const { buildLoaderTractorModel } = await import('../../src/vehicle/loaderTractorModel.ts');
  add('world', 'loaderTractor', buildLoaderTractorModel, (b) => b({ bodyColor: 0x23548f })); // the neighbour's newer tractor with its front loader (#926)
  const { buildTransporter } = await import('../../src/vehicle/transporterModel.ts');
  add('world', 'transporter', buildTransporter); // the vehicle mover's pickup and tilt-bed trailer (#1345)
  const { buildRollingRoadModel } = await import('../../src/visitors/rollingRoadModel.ts');
  add('setPiece', 'rolling-road-trailer', buildRollingRoadModel, (b) => b(seeded(524)));
  const { buildBundle } = await import('../../src/items/brushwood.ts');
  add('setPiece', 'brushwood', buildBundle, (b) => b(c.random));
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
  add('world', 'trigPillar', moor.buildTrigPillar, (b) => b(c.random));
  add('world', 'cairn', moor.buildCairn, (b) => b(c.random));
  add('world', 'moorGrid', moor.buildMoorGrid, (b) => b(c2, 1.6));
  add('world', 'bridleGate', (await import('../../src/world/kits/gates.ts')).buildBridleGate, (b) => b(c.random));
  const signKit = await import('../../src/world/roadSigns.ts');
  add('world', 'ladderStile', signKit.buildLadderStile, (b) => b(c.random));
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
  add('setPiece', 'yardFurniture', yardKit.buildYardFurniture, (b) => b(c2));
  add('setPiece', 'stackyardKit', yardKit.buildStackyardKit, (b) => b(c2));
  const yardLights = await import('../../src/world/yardLights.ts');
  add('setPiece', 'yardLights', yardLights.buildYardLights, (b) => b(c2));
  const vane = await import('../../src/world/weatherVane.ts');
  add('setPiece', 'weatherVane', vane.buildWeatherVane, (b) => b(c2));
  const trim = await import('../../src/world/barnTrim.ts');
  const { barnShape } = await import('../../src/world/barn.ts');
  const barnTwo = { ...two, ...two.barnLocal }; // the farm's one building (#818)
  const { roofOf } = await import('../../src/world/barnWide.ts');
  add('world', 'barnWideTrim', trim.buildWideTrim, (b) => b({ shape: barnShape(barnTwo), floorY: 0, roof: roofOf(barnShape(barnTwo)), random: c.random }));
  const bayKit = await import('../../src/world/bayKit.ts');
  add('world', 'bayKit', bayKit.buildBayKit, (b) => b({ bays: [c.layout.bay, c.layout.bay2], floorY: 0, random: c.random }));

  // The drive's cattle grid and reflector posts (#568): the grid is built with today's layout's and the new farm's, which place it in different gateways.
  const drive = await import('../../src/world/driveProps.ts');
  const { createCattleGrid } = await import('../../src/world/cattleGrid.ts');
  add('setPiece', 'cattleGrid', drive.buildCattleGrid, (b) => b({ ...c2, grid: createCattleGrid(two) }));
  add('setPiece', 'driveReflectors', drive.buildReflectorPosts, (b) => b(c2));

  // The neighbour's land across the lane (#569) and her cows, on the new farm's ground.
  const { buildNeighbourLand } = await import('../../src/world/neighbourLandProps.ts');
  add('setPiece', 'neighbourLand', buildNeighbourLand, (b) => (b(c2), found('neighbourLand')));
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
  const signs = await import('../../src/world/roadSigns.ts');
  add('world', 'passingPlaceSign', signs.buildPassingPlaceSign);
  add('world', 'singleTrackSign', signs.buildSingleTrackSign);
  add('world', 'nationalLimitSign', signs.buildNationalLimitSign);
  add('world', 'bendsSign', signs.buildBendsSign);
  add('world', 'fordSign', signs.buildFordSign);
  add('world', 'chevronBoard', signs.buildChevronBoard);
  add('world', 'signPost', signs.buildSignPost, (b) => b(signs.chevronTexture(), 0.9, 0.56));
  add('world', 'depthGauge', signs.buildDepthGauge, (b) => b(c.random));
  add('world', 'fingerpost', signs.buildFingerpost, (b) => b(c.random));
  // The A-road's junctions and the lane's fittings (#687).
  add('world', 'giveWaySign', signs.buildGiveWaySign);
  add('world', 'fingerpostArms', signs.buildFingerpostArms, (b) => b(c.random, [{ lines: ['Kelby 4'], yaw: 0 }, { lines: ['Ashwell 3'], yaw: Math.PI }]));
  const furniture = await import('../../src/world/roadFurniture.ts');
  add('world', 'gritBin', furniture.buildGritBin);
  add('world', 'gritHeap', furniture.buildGritHeap);
  add('world', 'postbox', furniture.buildPostbox, (b) => b(c.random));
  add('world', 'binStand', furniture.buildBinStand, (b) => b(c.random));
  add('world', 'busStopFlag', furniture.buildBusStopFlag);
  const lorry = await import('../../src/world/lorryModel.ts');
  add('world', 'lorry', lorry.buildLorryModel);
  const ground = await import('../../src/world/kits/ground.ts');
  add('world', 'drainGrate', ground.buildDrainGrate);
  add('world', 'stile', signs.buildStile, (b) => b(c.random));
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
  const cattle = await import('../../src/world/cattleModel.ts');
  add('world', 'cow', cattle.buildCow, (b) => b(0));
  add('world', 'herd', cattle.buildHerd, (b) => b(two.neighbourLand.cows, () => 0));
  add('world', 'driveVerge', drive.buildDriveVerge, (b) => b(c2));

  const { buildTyreRackModel } = await import('../../src/workshop/tyreRackModel.ts');
  add('barnProp', 'tyreRack', buildTyreRackModel);
  const { buildSparesModel } = await import('../../src/workshop/sparesModel.ts');
  add('barnProp', 'sparesRack', buildSparesModel);
  const { buildBottleShelfModel } = await import('../../src/world/bottleShelfModel.ts');
  add('barnProp', 'bottleShelf', buildBottleShelfModel, (b) => b(c.random));
  const { buildKeyBoardModel, buildHungKey } = await import('../../src/workshop/keyBoardModel.ts');
  add('item', 'lyingKey', buildHungKey, (b) => b('twine', 0xc8302c, () => 0.5));
  const { buildToolBoardModel } = await import('../../src/workshop/toolBoardModel.ts');
  add('barnProp', 'toolBoard', buildToolBoardModel);
  const { buildToolModel, buildToolModels } = await import('../../src/items/toolModels.ts');
  add('item', 'toolHammer', buildToolModel, (b) => b('hammer'));
  add('item', 'toolKit', buildToolModels, (b) => {
    const g = new THREE.Group();
    g.name = 'toolKit';
    Object.values(b()).forEach((m, i) => {
      m.position.x = i * 0.35;
      g.add(m);
    });
    return g;
  });
  add('barnProp', 'keyBoard', buildKeyBoardModel, (b) => b(['Farm 300', 'Bruin', 'RB300', 'Hornet', 'Adder', 'Shepherd', 'Asp 50', 'TZ 65', 'T185', 'Clipper 12', 'Ursa 450', 'Plover', 'Hartley 35', 'Yak', 'Tor', 'Crag'], () => 0.5));
  const { buildChargerModel } = await import('../../src/workshop/chargerModel.ts');
  add('barnProp', 'batteryCharger', buildChargerModel);
  const { buildJack, buildAxleStand } = await import('../../src/workshop/jackModel.ts');
  add('barnProp', 'trolley-jack', buildJack);
  add('barnProp', 'axle-stand', buildAxleStand);
  const { JumperRail } = await import('../../src/world/jumperRail.ts');
  add('barnProp', 'jumperRack', JumperRail, (Rail, scene) => new Rail(scene, LAYOUT, heightAt));
  const { HelmetHooks } = await import('../../src/world/helmetHooks.ts');
  add('barnProp', 'helmetHooks', HelmetHooks, (Hooks, scene) => new Hooks(scene, LAYOUT, heightAt));
  const { buildDesk } = await import('../../src/workshop/deskModel.ts');
  add('barnProp', 'barn-desk', buildDesk, (b) => b(c.random));
  const { WallClock } = await import('../../src/world/weatherStation.ts');
  add('barnProp', 'wallClock', WallClock, (Clock, scene) => (new Clock(scene), scene));
  const { BiscuitTinView } = await import('../../src/world/biscuitTinView.ts');
  add('barnProp', 'snackTin', BiscuitTinView, (View, scene) => (new View({ scene, world: { layout: LAYOUT, heightAt } }), scene));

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
  const { buildElectricFence } = await import('../../src/world/electricFenceBuild.ts');
  add('world', 'electricFence', buildElectricFence, (b, scene) => into(b, scene));
  const { buildJumpRamp } = await import('../../src/world/jumpRamp.ts');
  add('world', 'jumpRamp', buildJumpRamp, (b, scene) => into(b, scene));
  const { buildDragStrip } = await import('../../src/world/dragStrip.ts');
  add('world', 'dragStrip', buildDragStrip, (b, scene) => (b(scene, heightAt, LAYOUT.dragStrip), scene));
  const { buildStartLine } = await import('../../src/world/startLine.ts');
  add('world', 'startLine', buildStartLine, (b, scene) => b(scene, heightAt, c.track ?? new Track(LAYOUT.trackPoints), 0.5, 4));
  const { buildTin } = await import('../../src/world/moneyTin.ts');
  add('world', 'moneyTin', buildTin);
  const { buildBiscuitTin, buildPlankShelf } = await import('../../src/world/biscuitTin.ts');
  add('world', 'biscuitTin', buildBiscuitTin);
  add('world', 'biscuitShelf', buildPlankShelf);
  const { buildRosette } = await import('../../src/world/trophyShelf.ts');
  add('world', 'rosette', buildRosette, (b) => b(0xc03030));

  // Carried items and the workshop's fixtures: the builders that need no scene or physics world, then the classes that put their own model in the scene.
  const { buildBoosterModel } = await import('../../src/items/boosterPack.ts');
  add('item', 'boosterPack', buildBoosterModel);
  const { buildBatteryModel } = await import('../../src/items/battery.ts');
  add('item', 'battery small', buildBatteryModel, (b) => b('small', 'Test'));
  add('item', 'battery big', buildBatteryModel, (b) => b('big', 'Test'));
  const { buildLunchBag } = await import('../../src/items/lunchBag.ts');
  add('item', 'lunchBag', buildLunchBag);
  const { buildGeneratorModel } = await import('../../src/items/generatorModel.ts');
  add('item', 'generator', buildGeneratorModel);
  const { buildSlungCoat } = await import('../../src/items/slungCoat.ts');
  add('item', 'slungCoat gate', buildSlungCoat, (b) => b('#4b4a32'));
  add('item', 'slungCoat rack', buildSlungCoat, (b) => b('#5a4630', { flat: 0.3, rise: 0.05, back: 0.46, fronts: 0.34 }));
  const { buildRackStrap } = await import('../../src/items/rackStrap.ts');
  add('item', 'rackStrap', buildRackStrap, (b) => b('can'));
  const { buildRound, buildLog } = await import('../../src/items/woodPieces.ts');
  add('item', 'woodRound', buildRound, (b) => b(c.random));
  add('item', 'woodLog', buildLog);
  const { buildNotebookModel } = await import('../../src/workshop/notebookModel.ts');
  add('item', 'notebook', buildNotebookModel);
  const { buildManualModel } = await import('../../src/workshop/manualModel.ts');
  add('item', 'workshop manual', buildManualModel);
  const shed = await import('../../src/workshop/shedModels.ts');
  add('item', 'compressor', shed.buildCompressor);
  add('item', 'washer', shed.buildWasher);
  add('item', 'pit', shed.buildPit);
  add('item', 'pitCover', shed.buildPitCover); // the pit's roll-up cover, wound over (#329)
  add('item', 'catalogue', shed.buildCatalogue);
  const parts = await import('../../src/workshop/partModels.ts');
  add('item', 'heldPlug', parts.buildPlugPart, (b) => b({ part: 'plug', kind: 'rich', gap: 0.7 }));
  add('item', 'heldFilter', parts.buildFilterPart, (b) => b({ part: 'filter', kind: 'caked', clog: 0.8 }));
  add('item', 'heldPiston', parts.buildPistonPart, (b) => b({ part: 'piston', kind: 'seized' }));
  add('item', 'heldChain', parts.buildChainPart, (b) => b({ part: 'chain', kind: 'slack', dry: true }));
  const dips = await import('../../src/items/dipModels.ts');
  add('item', 'heldDipstick', dips.buildDipstick, (b) => b());
  add('item', 'heldRag', dips.buildDipRag, (b) => b());
  add('item', 'tankNeck', dips.buildTankNeck, (b) => b({ diesel: true }));
  add('item', 'heldTankStick', dips.buildTankStick, (b) => b());
  await addItemClasses(add, c, heightAt);

  return { models: out, ran };
}

/** The classes of src/items that put a model of their own in the scene they are given, each built the way the game builds it (world/props.ts, game.ts). */
async function addItemClasses(add, c, heightAt) {
  const world = { layout: LAYOUT, heights: c.heights, heightAt, groundHeightAt: heightAt };
  const stub = c.physics;
  const here = { position: new THREE.Vector3(0, 0, 0), yaw: 0 };
  const placed = (scene, more = {}) => ({ scene, world, ...here, ...more });
  const from = (file) => import(`../../src/items/${file}.ts`);

  const { AntiGelBottle } = await from('antiGelBottle');
  add('item', 'antiGelBottle', AntiGelBottle, (C, scene) => new C(placed(scene)));
  const { BatteryItem } = await from('battery');
  add('item', 'batteryItem', BatteryItem, (C, scene) => new C({ scene, world, unit: { id: 'test', name: 'Test', quad: { model: new THREE.Group() } } }));
  const { BoosterPack } = await from('boosterPack');
  add('item', 'boosterPackItem', BoosterPack, (C, scene) => new C({ scene, world }));
  const { BrushwoodHeap } = await from('brushwood');
  add('item', 'brushwoodHeap', BrushwoodHeap, (C, scene) => new C({ scene, world, x: 0, z: 0, random: c.random }));
  const { Chain } = await from('chain');
  add('item', 'chain', Chain, (C, scene) => {
    const chain = new C({ scene, tractor: { position: new THREE.Vector3(), model: new THREE.Group() }, anchor: () => new THREE.Vector3() });
    scene.add(chain.handHook); // the hook in your hand: the chain itself is a line
    return scene;
  });
  const { CoolantBottle } = await from('coolantBottle');
  add('item', 'coolantBottle', CoolantBottle, (C, scene) => new C(placed(scene)));
  const { FeedBucket, FeedBin } = await from('feedBucket');
  add('item', 'feedBucket', FeedBucket, (C, scene) => new C(placed(scene)));
  add('item', 'feedBin', FeedBin, (C, scene) => new C(placed(scene)));
  const { FuelTank } = await from('fuelTank');
  add('item', 'fuelTank', FuelTank, (C, scene) => new C(placed(scene, { physics: stub, RAPIER: stub })));
  const { Hose } = await from('hose');
  add('item', 'hose', Hose, (C, scene) => new C(placed(scene)));
  const { JerryCan } = await from('jerryCan');
  add('item', 'jerryCan', JerryCan, (C, scene) => new C(placed(scene)));
  const { JumpLeads } = await from('jumpLeads');
  add('item', 'jumpLeads', JumpLeads, (C, scene) => new C(placed(scene)));
  const { Mugs } = await from('mug');
  add('item', 'mug', Mugs, (C, scene) => new C(scene, heightAt).make(0xaa3333));
  add('item', 'flaskCup', Mugs, (C, scene) => new C(scene, heightAt).makeFlaskCup());
  const { OilBottle } = await from('oilBottle');
  add('item', 'oilBottle', OilBottle, (C, scene) => new C(placed(scene)));
  const { PlugAdditive } = await from('plugAdditive');
  add('item', 'plugAdditive', PlugAdditive, (C, scene) => new C(placed(scene)));
  const { CarriedBottle } = await from('bottle');
  add('item', 'carriedBottle', CarriedBottle, (C, scene) => new C(placed(scene, { name: 'coolantBottle', params: {} })));
  const { buildBottleModel } = await from('bottleModels');
  add('item', 'bottleModel', buildBottleModel, (b) => b('antiGelBottle'));
  const { Toolbox } = await from('toolbox');
  add('item', 'toolbox', Toolbox, (C, scene) => new C(placed(scene)));
  const { TowRope } = await from('towRope');
  add('item', 'towRope', TowRope, (C, scene) => {
    scene.add(new C({ scene }).handHook);
    return scene;
  });
  const { Winch } = await from('winch');
  add('item', 'winch', Winch, (C, scene) => {
    scene.add(new C({ scene, unit: { quad: { model: new THREE.Group() } } }).handHook);
    return scene;
  });
  const { WoodPiece, StackView } = await from('woodPieces');
  add('item', 'woodPiece', WoodPiece, (C, scene) => new C({ scene, world, kind: 'round', random: c.random }));
  add('item', 'woodStack', StackView, (C, scene) => {
    const stack = new C({ scene, heightAt, site: { x: 0, z: 0, yaw: 0 }, capacity: 24 });
    stack.set(24); // a full stack: it is built empty and the logs arrive as you split them
    return stack.group;
  });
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
      if (o.isMesh && g?.attributes?.position) c.triangles += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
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
