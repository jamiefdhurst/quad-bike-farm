// The pieces the look bench builds alone (bench.html, src/debug/bench.ts, #2155), and that tests/helpers/worldModels.js builds for the bare-block
// test: one list, so a piece is named the same on both and a builder added for one is on the other. Every piece here is built from a random stream, a
// colour, a kind, the farm's plan or the ground's height. What stays in the test helper alone is shot in place with tools/shot.mjs: the set pieces the
// world's builders make with their whole context (a physics world and the draw distance, which can't be stood in for here without type
// assertions), the pieces placed on the neighbour's yard or the farm's courses, and the battery, chain, hose, mug, winch and fuel tank, which the test helper
// builds with stand-ins (a vehicle, a physics world) or with arguments their types refuse.
//
// A module whose piece can be posed (a hen walking or pecking, a lid open) exports `BENCH_POSES`, and its entry here names them as `poses`, so the
// bench takes `?pose=<name>` (tests/lookBench.test.js fails a module that exports them with no entry taking them).

import * as THREE from 'three';
import { buildExcavator, excavatorMaterials } from '../world/excavatorModel.ts';
import { buildContainer, containerMaterials } from '../world/containerModel.ts';
import { buildCabin, cabinMaterials } from '../world/siteCabinModel.ts';
import { buildScreeningPlant, plantMaterials } from '../world/screeningPlantModel.ts';
import { buildHenHouse, buildPigArk } from '../world/orchardKit.ts';
import { buildFarmQuad } from '../vehicle/neighbourVehicles.ts';
import { buildLoaderTractorModel } from '../vehicle/loaderTractorModel.ts';
import { buildTransporter } from '../vehicle/transporterModel.ts';
import { buildRollingRoadModel } from '../visitors/rollingRoadModel.ts';
import { buildBundle } from '../items/brushwood.ts';
import { buildTrigPillar, buildCairn } from '../world/moorProps.ts';
import { buildBridleGate } from '../world/kits/gates.ts';
import { buildLaneGate, laneGateMaterials } from '../world/laneGateProps.ts';
import * as signs from '../world/roadSigns.ts';
import { buildDirectionSign } from '../world/directionSigns.ts';
import { directionSignsOf, placeFlagFaces, PLACE_FLAG_FOOT } from '../world/aRoadFittings.ts';
import { roadNetwork } from '../world/roads.ts';
import * as furniture from '../world/roadFurniture.ts';
import { buildGritBin } from '../world/gritBin.ts';
import { buildFingerpost } from '../world/footpathPost.ts';
import { buildLorryModel } from '../world/lorryModel.ts';
import { buildDrainGrate, yellowMarkingMaterial } from '../world/kits/ground.ts';
import { busBoxSlabs, busStops, BUS_BOX } from '../world/busStops.ts';
import { buildBusStops } from '../world/busStopProps.ts';
import { raisedPaint } from '../world/roadMesh.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { buildCow } from '../world/cattleModel.ts';
import { buildTyreRackModel } from '../workshop/tyreRackModel.ts';
import { buildSparesModel } from '../workshop/sparesModel.ts';
import { buildBottleShelfModel } from '../world/bottleShelfModel.ts';
import { buildKeyBoardModel, buildHungKey } from '../workshop/keyBoardModel.ts';
import { buildToolBoardModel, BENCH_POSES as BOARD_POSES } from '../workshop/toolBoardModel.ts';
import { buildToolModel, buildToolModels } from '../items/toolModels.ts';
import { buildChargerModel } from '../workshop/chargerModel.ts';
import { buildBenchTop } from '../workshop/benchTopModel.ts';
import { buildScrapBin, BENCH_POSES as BIN_POSES } from '../workshop/scrapBinModel.ts';
import { buildJack, buildAxleStand } from '../workshop/jackModel.ts';
import { buildDesk } from '../workshop/deskModel.ts';
import { buildTin } from '../world/moneyTin.ts';
import { buildBiscuitTin, buildPlankShelf, BENCH_POSES as TIN_POSES } from '../world/biscuitTin.ts';
import { henModel, BENCH_POSES as HEN_POSES } from '../world/kits/farmAnimals.ts';
import { pigModel, BENCH_POSES as PIG_POSES } from '../world/kits/pig.ts';
import { feedTroughSample, BENCH_POSES as TROUGH_POSES } from '../world/kits/stockGear.ts';
import { buildRosette } from '../world/trophyShelf.ts';
import { buildBoosterModel } from '../items/boosterPack.ts';
import { buildBatteryModel } from '../items/battery.ts';
import { buildLunchBag } from '../items/lunchBag.ts';
import { buildGeneratorModel } from '../items/generatorModel.ts';
import { buildSlungCoat } from '../items/slungCoat.ts';
import { buildRackStrap } from '../items/rackStrap.ts';
import { buildRound, buildLog } from '../items/woodPieces.ts';
import { buildNotebookModel } from '../workshop/notebookModel.ts';
import { buildManualModel } from '../workshop/manualModel.ts';
import { pitKit } from '../world/quarryProps.ts';
import { deadTreeGeometry, farCrownTree } from '../world/landmarkProps.ts';
import { farSprayTree } from '../world/treeFar.ts';
import { litFromAbove, plantMaterial as plantAtlasMaterial, cobbleGeometry, laidRock, cobbleTint, pitStoneMaterial, riverStoneMaterial, COBBLE_SHAPES, heatherModel, heatherMaterial, HEATHER_SHAPES, brackenModel, brackenMaterial, dressBracken, gorseModel, gorseMaterial } from '../world/kits/nature.ts';
import { brackenStands, moorColours } from '../world/moorCover.ts';
import { fieldOaks } from '../world/fieldOaks.ts';
import { crackWillowModel, farWillowModel, pollardModel, willowMaterial, willowStream } from '../world/kits/willow.ts';
import { buildCrossingPosts } from '../world/riverCrossing.ts';
import { placeInNumbers } from '../world/kits/inNumbers.ts';
import { matrixAt } from '../world/tiledInstances.ts';
import * as shed from '../workshop/shedModels.ts';
import * as parts from '../workshop/partModels.ts';
import * as dips from '../items/dipModels.ts';
import type { CharacterModel } from '../npc/characterRig.ts';
import type { LAYOUT } from '../world/layout.ts';
import { smallFarmYardSpots } from '../world/villagePlaces.ts';
import { texturePanel } from '../world/kits/catalogue.ts';
import { buildKioskTelephone, kioskModel } from '../world/phoneKioskProps.ts';
import { buildPubGarden, picnicTable, pubABoard, PubBoard } from '../world/pubGardenProps.ts';
import { buildGreen, buildGreenBench, buildMemorial, villageOaks } from '../world/villageGreenProps.ts';
import { buildShopFront } from '../world/shopFrontProps.ts';
import { officeSignTexture, shopGoodsTexture } from '../world/shopFrontTextures.ts';
import { chalkBoardTexture, parasolTexture, pubSignTexture, shopGoodsMaterial } from '../world/villageTextures.ts';
import { streamFor } from '../world/propStreams.ts';
import { buildLandGate, buildLandStock } from '../world/landDressing.ts';
import { buildLaneFieldGate, LANE_GATE_POSES } from '../world/neighbourLandProps.ts';
import { buildFiveBarGate } from '../world/props.ts';
import { DEFAULT_GATE_PARAMS } from '../world/gates.ts';
import { buildFarmhouse } from '../world/neighbourFarmProps.ts';
import { neighbourFarmShape } from '../world/neighbourFarm.ts';
import { JumperRail } from '../world/jumperRail.ts';
import { JUMPERS, garmentCloth } from '../npc/jumpers.ts';
import { COATS } from '../npc/coats.ts';
import { HelmetHooks } from '../world/helmetHooks.ts';
import { WallClock } from '../world/weatherStation.ts';
import { BiscuitTinView } from '../world/biscuitTinView.ts';
import { AntiGelBottle } from '../items/antiGelBottle.ts';
import { BoosterPack } from '../items/boosterPack.ts';
import { BrushwoodHeap } from '../items/brushwood.ts';
import { CoolantBottle } from '../items/coolantBottle.ts';
import { FeedBucket, FeedBin } from '../items/feedBucket.ts';
import { JerryCan } from '../items/jerryCan.ts';
import { JumpLeads } from '../items/jumpLeads.ts';
import { OilBottle } from '../items/oilBottle.ts';
import { PlugAdditive } from '../items/plugAdditive.ts';
import { CarriedBottle } from '../items/bottle.ts';
import { buildBottleModel } from '../items/bottleModels.ts';
import { Toolbox } from '../items/toolbox.ts';
import { TowRope } from '../items/towRope.ts';
import { buildBarnGear, buildLampPole } from '../world/yardKit.ts';
import { buildBarn, buildFarmYard, apronTop, laneEndFarmName, standPallets, yardChurn, yardTrough } from '../world/villageFarm.ts';
import { buildHouse } from '../world/villageHouses.ts';
import { worldBox } from '../world/outbuildingProps.ts';
import { mergeInto } from '../world/villageProps.ts';
import { lampPost, limitPost, villageSignAt } from '../world/villageFurniture.ts';
import { villageShape } from '../world/village.ts';
import { makeVillageMaterials } from '../world/villageMaterials.ts';
import { WoodPiece, StackView } from '../items/woodPieces.ts';

/** What a piece is built with: the test helper hands its own streams and a tracer, the bench its own streams and the builder as it is. */
export interface BenchKit {
  /** The builder to call: the test helper's records that it ran (bareBlocks.test.js compares those with what the source exports); the bench's is the builder itself. */
  trace<F extends object>(builder: F): F;
  /** The stream most pieces draw their variety from. */
  random: () => number;
  /** The pit relics' weathering. */
  wear: () => number;
  /** A stream of a piece's own, by number, for a piece the test helper has always built from its own seed. */
  seeded: (seed: number) => () => number;
  /** The farm's plan, for a piece that reads its own spot or shape from it (the barn's rail and hooks, her farmhouse). */
  layout: typeof LAYOUT;
  /** The ground's height: the farm's in the test helper, flat on the bench. */
  heightAt: (x: number, z: number) => number;
  /** The girls' model, loaded for a person (benchFigures.ts) and nothing else. */
  companion?: CharacterModel | null;
}

/** One way to pose a built piece, from its module's `BENCH_POSES`: a hen pecking, a lid open. */
export interface BenchPose { name: string; pose(model: THREE.Object3D): void }

/** Which of the bare-block test's lists the piece is held to: a set piece, a barn prop, another world model or an item. */
export type PieceKind = 'world' | 'setPiece' | 'barnProp' | 'item';

/** A piece of the shared list: its name (the test helper's), its kind and how it is built. */
export interface BenchPiece { kind: PieceKind; name: string; build(k: BenchKit): THREE.Object3D; poses?: readonly BenchPose[] }

const piece = (kind: PieceKind, name: string, build: (k: BenchKit) => THREE.Object3D, poses?: readonly BenchPose[]): BenchPiece => ({ kind, name, build, poses });

/** What a class leaves to look at: itself if it is a model, else its group, mesh, model or root, else what it put in its scene (as the test helper takes it). */
function modelOf(made: unknown, scene: THREE.Object3D): THREE.Object3D {
  if (made instanceof THREE.Object3D) return made;
  if (typeof made === 'object' && made !== null) {
    for (const key of ['group', 'mesh', 'model', 'root']) {
      const part: unknown = Reflect.get(made, key);
      if (part instanceof THREE.Object3D) return part;
    }
  }
  if (scene.children.length) return scene;
  throw new Error('nothing was built');
}

/** A piece a class builds into a scene of its own, as the game places it. */
const inScene = (kind: PieceKind, name: string, make: (k: BenchKit, scene: THREE.Scene) => unknown): BenchPiece =>
  piece(kind, name, (k) => {
    const scene = new THREE.Scene();
    return modelOf(make(k, scene), scene);
  });

/** Flat ground with nothing solid on it, for a piece that stands itself on the farm's. */
const FLAT = { heights: { heightAt: () => 0 }, fixedBox: () => undefined };

/** A drawn picture as a material seen from both sides. */
function sampleSheet(texture: THREE.Texture): THREE.MeshStandardMaterial {
  const { material } = texturePanel(texture);
  if (!(material instanceof THREE.MeshStandardMaterial)) throw new TypeError('a texture\'s panel in another material');
  material.side = THREE.DoubleSide;
  return material;
}

/** The pub's cloth and what the village's things are made of. */
const pubStuff = (k: BenchKit): { M: ReturnType<typeof makeVillageMaterials>, sheet: THREE.MeshStandardMaterial } => ({ M: makeVillageMaterials(k.seeded(1543)), sheet: sampleSheet(parasolTexture(k.seeded(1544))) });

/** One of the things `buildShopFront` stands before the shop or hangs on it, by its group's name, on flat ground about its middle and turned to face +z. */
function shopThing(k: BenchKit, name: string): THREE.Group {
  const root = new THREE.Group();
  const S = villageShape(k.layout);
  if (!S) return root;
  const sheets = { signs: sampleSheet(officeSignTexture()), goods: shopGoodsMaterial(shopGoodsTexture(k.seeded(1545))) };
  k.trace(buildShopFront)({ ...FLAT, root, S, M: makeVillageMaterials(k.seeded(1544)), groups: [] }, sheets);
  const front = root.children[0];
  for (const o of [...front.children]) if (o.name !== name) front.remove(o);
  const mid = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
  for (const o of front.children) o.position.sub(new THREE.Vector3(mid.x, name === 'shop-signs' ? 3 : o.position.y, mid.z));
  root.rotation.y = Math.PI;
  return new THREE.Group().add(root);
}

/** One of the things on the village green (#1547) by its name there, on flat ground about its middle and facing +z, merged as the street merges it. */
function greenThing(k: BenchKit, name: string, build: (ctx: Parameters<typeof buildMemorial>[0]) => void): THREE.Group {
  const S = villageShape(k.layout);
  const root = new THREE.Group();
  if (!S) return root;
  build({ ...FLAT, root, S, M: makeVillageMaterials(k.seeded(1547)), groups: [] });
  for (const o of [...root.children]) if (!name.split(' ').includes(o.name)) root.remove(o);
  const { position, rotation } = root.children[root.children.length - 1];
  root.position.set(-position.x, 0, -position.z);
  const out = new THREE.Group().add(root);
  out.rotation.y = -rotation.y;
  return new THREE.Group().add(out);
}

/** The village's south bus stop on flat ground, its shelter's middle at the bench's and its flag by the kerb in front. */
function busStopOn(k: BenchKit): THREE.Group {
  const S = villageShape(k.layout);
  const root = new THREE.Group();
  if (!S) return root;
  k.trace(buildBusStops)({ ...FLAT, root, furniture: root, S, M: makeVillageMaterials(k.seeded(1548)), groups: [] });
  const [{ x, z, yaw, flag }] = busStops(S);
  for (const o of [...root.children]) {
    const at = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    if (Math.min(Math.hypot(at.x - x, at.z - z), Math.hypot(at.x - flag.x, at.z - flag.z)) > 4) root.remove(o);
  }
  root.position.set(-x, 0, -z);
  const out = new THREE.Group().add(root);
  out.rotation.y = -yaw;
  return new THREE.Group().add(out);
}

/** The south stop's box on a flat piece of tarmac, read as its driver reads it. */
function busBoxOn(k: BenchKit): THREE.Group {
  const S = villageShape(k.layout);
  const g = new THREE.Group();
  if (!S) return g;
  const [stop] = busStops(S);
  const mid = stop.inBox(BUS_BOX.long / 2, BUS_BOX.across / 2);
  const road = new THREE.Mesh(worldBox(2.6, 0.04, 14, 2).translate(0, -0.02, 0), paletteMaterial('concrete', { colour: 0x5a5b5e }));
  const paint = k.trace(raisedPaint)(busBoxSlabs(stop).map((s) => {
    const own = ({ x, z }: { x: number, z: number }): { x: number, z: number } => ({ x: (x - mid.x) * Math.sin(stop.turn) + (z - mid.z) * Math.cos(stop.turn), z: -(x - mid.x) * Math.cos(stop.turn) + (z - mid.z) * Math.sin(stop.turn) });
    return { ...s, left: s.left.map(own), right: s.right.map(own) };
  }), () => 0, yellowMarkingMaterial());
  g.add(road, paint);
  g.rotation.set(Math.PI / 2, 0, Math.PI, 'ZXY'); // stood on its end, as from the driver's seat it is a sliver
  g.position.y = 7;
  return new THREE.Group().add(g);
}

/** What `buildPubGarden` stands that `keep` says to, on flat ground about its middle. */
function pubOutside(k: BenchKit, keep: (o: THREE.Object3D) => boolean): THREE.Group {
  const root = new THREE.Group();
  const S = villageShape(k.layout);
  if (!S) return root;
  const { M, sheet } = pubStuff(k);
  k.trace(buildPubGarden)({ ...FLAT, root, S, M, groups: [] }, { sign: sampleSheet(pubSignTexture(k.seeded(1545))), cloth: sheet });
  for (const o of [...root.children]) if (!keep(o)) root.remove(o);
  const box = new THREE.Box3().setFromObject(root);
  const mid = box.getCenter(new THREE.Vector3());
  const low = root.children[0]?.position.y ?? 0; // the terrace's paving
  for (const o of root.children) o.position.sub(new THREE.Vector3(mid.x, low, mid.z));
  return root;
}

/** The ground a carried item stands on, and where. */
const ground = (k: BenchKit): { layout: typeof LAYOUT, heightAt: (x: number, z: number) => number, groundHeightAt: (x: number, z: number) => number } => (
  { layout: k.layout, heightAt: k.heightAt, groundHeightAt: k.heightAt }
);
const placed = (k: BenchKit, scene: THREE.Scene): { scene: THREE.Scene, world: ReturnType<typeof ground>, position: THREE.Vector3, yaw: number } => (
  { scene, world: ground(k), position: new THREE.Vector3(0, 0, 0), yaw: 0 }
);

/** `things` stood in a row along x, `apart` from each other. */
function inARow(apart: number, things: THREE.Object3D[]): THREE.Group {
  things.forEach((thing, i) => { thing.position.x = (i - (things.length - 1) / 2) * apart; });
  return new THREE.Group().add(...things);
}

/** One of the pit's own trees or bushes as its field has them (quarryProps.ts `pitKit`), near or far. */
function pitTree(k: BenchKit, kind: 'hawthorn' | 'ash' | 'birch' | 'gorse' | 'bramble', shape = 0, { season = null, far = false }: { season?: 'autumn' | null, far?: boolean } = {}): THREE.Object3D {
  const kit = k.trace(pitKit)(season);
  if (kind === 'gorse' || kind === 'bramble') return new THREE.Group().add(new THREE.Mesh(kit[kind].geo, kit[kind].mat));
  if (kind === 'birch') {
    const tree = far ? farCrownTree(kit.birch) : kit.birch;
    tree.scale.setScalar(3);
    return new THREE.Group().add(tree);
  }
  const tree = kind === 'ash' ? kit.ash : kit.hawthorns[shape] ?? kit.ash;
  return far ? (kind === 'ash' ? farCrownTree : farSprayTree)(tree) : tree;
}

/** The heather's material dressed for the middle of `month` (0 January), as the Moor dresses it. */
function heatherOn(month: number): THREE.Material {
  const day = moorColours({ month, dom: 20 });
  const mat = heatherMaterial();
  mat.color.setHex(day.heatherLeaf);
  mat.userData.tops.value.setHex(day.heatherTops);
  return mat;
}

/** Thirty clumps on 8 m square, sized, squashed, turned and shaded as the Moor scatters them (moorProps.ts). */
function heatherPatch(k: BenchKit, month: number): THREE.Group {
  const random = k.seeded(2210);
  const matrices = Array.from({ length: 30 }, () => {
    const s = 0.65 + random() * 0.25;
    return matrixAt((random() - 0.5) * 8, 0, (random() - 0.5) * 8, random() * 6.28, s * 1.2, s * (0.8 + random() * 0.4), s * 1.2);
  });
  return placeInNumbers({ geometry: k.trace(heatherModel)(k.seeded(221)), material: heatherOn(month) }, matrices, { colors: matrices.map(() => new THREE.Color(0.72 + random() * 0.28, 0, 0)) });
}

/** Twenty four patches on 9 m square, as close as in a thick bed on the Moor, dressed for the middle of `month` (0 January). */
function brackenBed(k: BenchKit, month: number): THREE.Group {
  const date = { month, dom: 15 };
  dressBracken(moorColours(date).bracken, brackenStands(date));
  const random = k.seeded(2211);
  const matrices = Array.from({ length: 24 }, () => {
    const s = 0.7 + random() * 0.6;
    return matrixAt((random() - 0.5) * 9, -0.03, (random() - 0.5) * 9, random() * 6.28, s, s * (0.8 + random() * 0.4), s);
  });
  return placeInNumbers({ geometry: k.trace(brackenModel)(k.seeded(222)), material: brackenMaterial() }, matrices, { colors: matrices.map(() => new THREE.Color(0.7 + random() * 0.3, 0, 0)) });
}

/** The barn's key board as the game hangs it, with every key the farm can have. */
/** One of the lane's houses by its design (#1511), on flat ground facing +z: the whole house, or with `door` only what is within 1.9 m of its door, on a piece of its wall. */
function villageHouse(k: BenchKit, design: 'farmhouse' | 'bungalow' | 'gabled' | 'terrace', door = false): THREE.Group {
  const root = new THREE.Group();
  const S = villageShape(k.layout);
  for (const b of [...(S?.laneBuildings ?? []), ...(S?.buildings ?? [])]) {
    if (b.kind === 'barn' || !('design' in b) || b.design !== design || root.children.length) continue;
    const M = makeVillageMaterials(k.seeded(1511), { doorColours: typeof b.door === 'string' ? [b.door] : [], renders: ['paint' in b ? b.paint : undefined] });
    if (!S) continue;
    const { group } = k.trace(buildHouse)({ ...FLAT, root, S, groups: [], M }, { ...b, x: 0, z: 0, yaw: 0, ...('plot' in b ? { plot: undefined } : {}) }, 3); // (its plot is places along the lane, which here would leave its garden no width and its plants no ground)
    if (door) {
      group.updateMatrixWorld(true);
      for (const o of [...group.children]) {
        const at = new THREE.Box3().setFromObject(o);
        if (at.min.x < -1.9 || at.max.x > 1.9 || at.max.y > 3.2 || at.min.z < b.halfZ - 0.2) o.removeFromParent();
      }
      const wall = new THREE.Mesh(worldBox(3.8, 3.1, 0.2, 1.2), M.stone);
      wall.position.set(0, 1.55, b.halfZ - 0.1);
      group.add(wall);
    }
    mergeInto(group);
  }
  return root;
}

const KEY_NAMES = ['Farm 300', 'Bruin', 'RB300', 'Hornet', 'Adder', 'Shepherd', 'Asp 50', 'TZ 65', 'T185', 'Clipper 12', 'Ursa 450', 'Plover', 'Hartley 35', 'Yak', 'Tor', 'Crag'];

/** In the test helper's order; it builds them by name among its own, so each draws from its streams just where it always did. */
export const BENCH_PIECES: readonly BenchPiece[] = [
  // The pit's relics, weathered as they stand there (#1003).
  piece('world', 'excavator', (k) => k.trace(buildExcavator)(excavatorMaterials(k.random, k.wear)).group),
  piece('world', 'container', (k) => k.trace(buildContainer)(containerMaterials(k.random, k.wear), k.random).group),
  piece('world', 'siteCabin', (k) => k.trace(buildCabin)(cabinMaterials(k.random, k.wear)).group),
  piece('world', 'screeningPlant', (k) => k.trace(buildScreeningPlant)(plantMaterials(k.random, k.wear), { headX: 16, headY: 4.2, ground: () => -0.06, side: 1 }).group),
  // The pit's trees and scrub (#1569), in rows, as each is a single mesh: the hawthorns' three shapes, and in autumn; a hawthorn, the ash standard and the
  // birch each beside its far version; two dead trees; the gorse and the bramble.
  piece('world', 'pitHawthorns', (k) => inARow(7, [0, 1, 2].map((i) => pitTree(k, 'hawthorn', i)))),
  piece('world', 'pitHawthornsAutumn', (k) => inARow(7, [0, 1, 2].map((i) => pitTree(k, 'hawthorn', i, { season: 'autumn' })))),
  piece('world', 'pitHawthornFar', (k) => inARow(7, [false, true].map((far) => pitTree(k, 'hawthorn', 0, { far })))),
  piece('world', 'pitAsh', (k) => inARow(16, [false, true].map((far) => pitTree(k, 'ash', 0, { far })))),
  piece('world', 'pitBirch', (k) => inARow(4, [false, true].map((far) => pitTree(k, 'birch', 0, { far })))),
  piece('world', 'pitDeadTrees', (k) => inARow(6, [5.5, 6.4].map((height) => new THREE.Mesh(k.trace(deadTreeGeometry)(k.seeded(height * 10), { height, lean: 0.14 }), litFromAbove(plantAtlasMaterial()))))),
  piece('world', 'pitGorseBramble', (k) => inARow(2.6, [pitTree(k, 'gorse'), pitTree(k, 'bramble')])),
  // The gorse (#2114): a small clump, a middling one and one of the hill's biggest, each turned another way, and the pit's own bush beside them.
  piece('world', 'gorseClumps', (k) => {
    const matrices = [[-5.2, 0.9, 1, 1], [-1.2, 1.45, 1.2, 1.3], [4.4, 2, 1.5, 1.25]].map(([x, s, wx, wz], i) => matrixAt(x, -0.1, 0, 1 + i * 2.1, s * wx, s, s * wz));
    return new THREE.Group().add(placeInNumbers({ geometry: k.trace(gorseModel)(k.seeded(211)), material: gorseMaterial() }, matrices, { castShadow: true }), pitTree(k, 'gorse').translateX(-7.6));
  }),
  // The Moor's heather (#2210): one clump of each shape, and thirty standing as close as in a stand on the Moor, in winter and in flower.
  piece('world', 'heatherClumps', (k) => inARow(3.2, HEATHER_SHAPES.map((s, i) => new THREE.Mesh(k.trace(heatherModel)(k.seeded(221 + i), s), heatherOn(10))))),
  piece('world', 'heatherClumpsFlower', (k) => inARow(3.2, HEATHER_SHAPES.map((s, i) => new THREE.Mesh(k.trace(heatherModel)(k.seeded(221 + i), s), heatherOn(7))))),
  piece('world', 'heatherPatch', (k) => heatherPatch(k, 10)),
  piece('world', 'heatherPatchFlower', (k) => heatherPatch(k, 7)),
  // A bed of bracken (#2210) in high summer, in October and in January.
  piece('world', 'brackenBed', (k) => brackenBed(k, 6)),
  piece('world', 'brackenBedOctober', (k) => brackenBed(k, 9)),
  piece('world', 'brackenBedWinter', (k) => brackenBed(k, 0)),
  // The orchard's houses, the neighbour's vehicles and the rolling road.
  piece('world', 'henHouse', (k) => k.trace(buildHenHouse)(k.seeded(61))),
  piece('world', 'pigArk', (k) => k.trace(buildPigArk)(k.seeded(127))),
  piece('world', 'hen', (k) => k.trace(henModel)('hybrid').group, HEN_POSES), // the hens in the run (#1397): a brown hybrid, a Light Sussex, a speckled one
  piece('world', 'henSussex', (k) => k.trace(henModel)('sussex').group, HEN_POSES),
  piece('world', 'henSpeckled', (k) => k.trace(henModel)('speckled').group, HEN_POSES),
  piece('world', 'pig', (k) => k.trace(pigModel)().group, PIG_POSES), // the orchard's pig (#1398): a Gloucestershire Old Spot sow
  // One of the neighbour's field gates, shut and tied open, and a field's trough and ring feeder with what grows round them (#1490).
  piece('world', 'landGateShut', (k) => k.trace(buildLandGate)(5, false)),
  piece('world', 'landGateOpen', (k) => k.trace(buildLandGate)(5, true)),
  // The latched gates (#1492): hers on the lane, shut or open, and the farm's own field gate, shut.
  piece('world', 'laneFieldGate', (k) => {
    const group = new THREE.Group();
    k.trace(buildLaneFieldGate)({ id: 'laneField', at: { x: 0, z: 0, width: 4.5 }, group, heights: { heightAt: () => 0 }, fixedBox: () => undefined, random: k.seeded(1492) });
    return group;
  }, LANE_GATE_POSES),
  inScene('world', 'fieldGate', (k, scene) => void k.trace(buildFiveBarGate)({ scene, ...FLAT, gateParams: { ...DEFAULT_GATE_PARAMS } }, { id: 'bench', gate: { x: 0, width: 4 }, z: 0, dir: 1, gap: {}, ground: true })),
  piece('setPiece', 'neighbourStock', (k) => k.trace(buildLandStock)({ field: 'yardField', trough: { x: -2.2, z: 0, yaw: 0 }, feeder: { x: 1.6, z: 0 } }, () => 0)),
  piece('world', 'pigTrough', (k) => k.trace(feedTroughSample)(1), TROUGH_POSES), // her galvanised feed trough (#1399), full, half eaten, low and empty
  piece('world', 'farmQuad', (k) => k.trace(buildFarmQuad)(0x4c6a3c)), // the neighbour's quad, worn (#925)
  piece('world', 'loaderTractor', (k) => k.trace(buildLoaderTractorModel)({ bodyColor: 0x23548f })), // her newer tractor with its front loader (#926)
  piece('world', 'transporter', (k) => k.trace(buildTransporter)()), // the vehicle mover's pickup and tilt-bed trailer (#1345)
  piece('setPiece', 'rolling-road-trailer', (k) => k.trace(buildRollingRoadModel)(k.seeded(524))),
  piece('setPiece', 'brushwood', (k) => k.trace(buildBundle)(k.random)),
  // The Moor's (#713).
  piece('world', 'trigPillar', (k) => k.trace(buildTrigPillar)(k.random)),
  piece('world', 'cairn', (k) => k.trace(buildCairn)(k.random)),
  piece('world', 'bridleGate', (k) => k.trace(buildBridleGate)(k.random)),
  piece('world', 'backLaneGate', (k) => k.trace(buildLaneGate)({ id: 'moor', side: 1, ground: () => 0 }, laneGateMaterials())),
  piece('world', 'ladderStile', (k) => k.trace(signs.buildLadderStile)(k.random)),
  // The yard's barn wall gear and the floodlight's pole (#1405).
  piece('world', 'barnGear', (k) => k.trace(buildBarnGear)()),
  piece('world', 'lampPole', (k) => k.trace(buildLampPole)()),
  // The small farm's stone barn (#1510), merged as the village merges it.
  piece('world', 'smallFarmBarn', (k) => {
    const root = new THREE.Group();
    const at = villageShape(k.layout)?.laneBuildings.find((b) => b.kind === 'barn');
    const barn = k.trace(buildBarn)({ ...FLAT, root, groups: [], M: makeVillageMaterials(k.seeded(1510)) }, at && { ...at, x: 0, z: 0, yaw: 0 });
    mergeInto(barn.group);
    return root;
  }),
  // The small farm's yard (#1513): its concrete, its wall and the farmhouse's front garden, with the house standing in it, about the house's door.
  piece('world', 'smallFarmYard', (k) => {
    const root = new THREE.Group();
    const S = villageShape(k.layout);
    const farm = S?.v.approach?.farm;
    if (!S || !farm) return root;
    const M = makeVillageMaterials(k.seeded(1513), { doorColours: typeof farm.house.door === 'string' ? [farm.house.door] : [] });
    const { x, z, halfX, halfZ } = farm.house;
    // Flat, but for the house's own ground, which its floor stands on 16 cm over the concrete.
    const heights = { heightAt: (px: number, pz: number): number => (Math.abs(px - x) < halfX - 1 && Math.abs(pz - z) < halfZ - 1 ? 0.208 : 0) };
    const ctx = { ...FLAT, heights, root, S, M, groups: [], random: k.seeded(1513) };
    k.trace(buildFarmYard)(ctx, farm);
    const b = S.laneBuildings.find((o) => o.kind === 'farmhouse');
    if (b?.kind === 'farmhouse') buildHouse(ctx, b, 3, apronTop(heights, farm));
    root.position.set(-x, 0, -z - halfZ - 2);
    const out = new THREE.Group().add(root);
    mergeInto(out);
    return out;
  }),
  // What stands outside the pub (#1543): a picnic table with its parasol up, the round tables with their chairs and parasols, the sign on its post, and the board by the door.
  piece('world', 'pubPicnicTable', (k) => {
    const { M, sheet } = pubStuff(k);
    return k.trace(picnicTable)({ ...FLAT, M, root: new THREE.Group(), groups: [] }, 0, 0, { parasol: sheet });
  }),
  piece('world', 'pubRoundTables', (k) => pubOutside(k, (o) => o.name !== 'pub-post-sign')),
  piece('world', 'pubPostSign', (k) => pubOutside(k, (o) => o.name === 'pub-post-sign')),
  piece('world', 'pubABoard', (k) => {
    const out = new THREE.Group();
    const board = new PubBoard(k.seeded(1543), sampleSheet(chalkBoardTexture(k.seeded(1542), [])));
    board.setDay(6);
    k.trace(pubABoard)(out, pubStuff(k).M, board.material, 0, 0, () => 0);
    return out;
  }),
  // What stands before the shop (#1544), and the post office's sign and its panel.
  piece('world', 'shopVegetableStand', (k) => shopThing(k, 'shop-vegetable-stand')),
  piece('world', 'shopCoal', (k) => shopThing(k, 'shop-coal')),
  piece('world', 'shopLogs', (k) => shopThing(k, 'shop-logs')),
  piece('world', 'shopBikeRack', (k) => shopThing(k, 'shop-bike-rack')),
  piece('world', 'shopNewspaperBoard', (k) => shopThing(k, 'shop-newspaper-board')),
  piece('world', 'shopLitterBin', (k) => shopThing(k, 'shop-litter-bin')),
  piece('world', 'shopPostOfficeSign', (k) => shopThing(k, 'shop-signs')),
  // What stands on the village green (#1547): its memorial, its bench with the plate on its back, its notice board, its dog bin and its oak in its bed.
  piece('world', 'villageMemorial', (k) => greenThing(k, 'memorial', k.trace(buildMemorial))),
  piece('world', 'greenBench', (k) => greenThing(k, 'street-bench green-flags', k.trace(buildGreenBench))),
  piece('world', 'greenNoticeBoard', (k) => greenThing(k, 'green-notices', (ctx) => k.trace(buildGreen)(ctx, { goods: ctx.M.iron }))),
  piece('world', 'greenDogBin', (k) => greenThing(k, 'green-dog-bin', (ctx) => k.trace(buildGreen)(ctx, { goods: ctx.M.iron }))),
  piece('world', 'villageOak', (k) => {
    const bed = greenThing(k, 'green-bed', (ctx) => buildGreen(ctx, { goods: ctx.M.iron }));
    return bed.add(k.trace(villageOaks)({ v: { trees: [{ x: 0, z: 0 }] } }, () => 0));
  }),
  // The telephone kiosk (#1545), and the telephone in it by itself.
  piece('world', 'phoneKiosk', (k) => k.trace(kioskModel)(makeVillageMaterials(k.seeded(1545)))),
  piece('world', 'kioskTelephone', (k) => k.trace(buildKioskTelephone)(makeVillageMaterials(k.seeded(1545)).kiosk)),
  // What the small farm's yard is worked with (#1514): its trough, its pallets, a milk churn and its name for the wall.
  piece('world', 'smallFarmTrough', (k) => k.trace(yardTrough)()),
  piece('world', 'smallFarmPallets', (k) => {
    const farm = villageShape(k.layout)?.v.approach?.farm;
    const out = new THREE.Group();
    if (!farm) return out;
    const { pallets } = smallFarmYardSpots(farm);
    out.add(...k.trace(standPallets)(streamFor('small farm yard things'), pallets, 0));
    for (const o of out.children) o.position.sub(new THREE.Vector3(pallets.short.x, 0, pallets.short.z));
    return out;
  }),
  piece('world', 'smallFarmChurn', (k) => k.trace(yardChurn)(k.random)),
  piece('world', 'smallFarmNameBoard', (k) => { const b = k.trace(laneEndFarmName)(makeVillageMaterials(k.seeded(1514))); b.position.y = 1; return b; }),
  // The small farm's farmhouse and a lane house (#1511), their doors, pots and window boxes, merged as the village merges them.
  piece('world', 'smallFarmhouse', (k) => villageHouse(k, 'farmhouse')),
  piece('world', 'smallFarmhouseDoor', (k) => villageHouse(k, 'farmhouse', true)),
  piece('world', 'laneBungalow', (k) => villageHouse(k, 'bungalow')),
  piece('world', 'laneGabled', (k) => villageHouse(k, 'gabled')), // a bay under its cross gable (#1517)
  piece('world', 'villageTerrace', (k) => villageHouse(k, 'terrace')),
  // The village's signs (#1529): a 20 and a 30 with the national limit on their backs, a repeater strapped to a lamp post, and the village sign.
  piece('world', 'speedLimitSigns', (k) => {
    const furniture = new THREE.Group();
    const ctx = { ...FLAT, furniture, M: makeVillageMaterials(k.seeded(1529)) };
    k.trace(limitPost)(ctx, { x: -1.4, z: 0, yaw: 0, front: 20, back: 'national' });
    limitPost(ctx, { x: -0.4, z: 0, yaw: 0, front: 30, back: 'national' });
    lampPost(ctx, 1, 0, { x: 5, z: 0 });
    limitPost(ctx, { x: 0.6, z: 0, yaw: 0, front: 20, back: 20, repeater: true, lamp: { x: 1, z: 0 } });
    return furniture;
  }),
  piece('world', 'villageSign', (k) => {
    const root = new THREE.Group();
    const S = villageShape(k.layout);
    if (S) k.trace(villageSignAt)({ ...FLAT, root, S, M: makeVillageMaterials(k.seeded(1529)), groups: [], night: [], random: k.seeded(1530) }, 0, 0, 0);
    return root;
  }),
  // The lanes' signs and furniture (#687).
  piece('world', 'passingPlaceSign', (k) => k.trace(signs.buildPassingPlaceSign)()),
  piece('world', 'singleTrackSign', (k) => k.trace(signs.buildSingleTrackSign)()),
  piece('world', 'nationalLimitSign', (k) => k.trace(signs.buildNationalLimitSign)()),
  // Each warning triangle (#1651): Back Lane's bends, blind summits and ford, and the Moor's sheep.
  piece('world', 'bendSign', (k) => k.trace(signs.buildWarningSign)('bendLeft')),
  piece('world', 'doubleBendSign', (k) => k.trace(signs.buildWarningSign)('doubleRight')),
  piece('world', 'summitSign', (k) => k.trace(signs.buildWarningSign)('summit')),
  piece('world', 'fordSign', (k) => k.trace(signs.buildWarningSign)('ford')),
  piece('world', 'sheepSign', (k) => k.trace(signs.buildWarningSign)('sheep')),
  piece('world', 'chevronBoard', (k) => k.trace(signs.buildChevronBoard)()),
  piece('world', 'depthGauge', (k) => k.trace(signs.buildDepthGauge)(k.random)),
  piece('world', 'fingerpost', (k) => k.trace(buildFingerpost)()),
  piece('world', 'giveWaySign', (k) => k.trace(signs.buildGiveWaySign)()),
  piece('world', 'giveWayAheadSign', (k) => k.trace(signs.buildGiveWayAheadSign)()), // 100 yards before each of Back Lane's lines (#1756)
  piece('world', 'noFootwaySign', (k) => k.trace(signs.buildNoFootwaySign)(15)), // on each way up to the lane's bridge (#1520)
  piece('world', 'wayInSign', (k) => k.trace(signs.buildForecourtSign)([{ face: 'wayIn', yaw: 0 }, { face: 'noEntry', yaw: Math.PI }])), // by the garage's way in, and by its way out (#1533)
  piece('world', 'wayOutSign', (k) => k.trace(signs.buildForecourtSign)([{ face: 'noEntry', yaw: 0 }, { face: 'wayOut', yaw: Math.PI }])),
  piece('world', 'cattleGridSign', (k) => k.trace(signs.buildCattleGridSign)()), // the drive's and the Moor's grids (#1472)
  piece('world', 'fingerpostArms', (k) => k.trace(signs.buildFingerpostArms)(k.random, [{ lines: ['Kelby 4'], yaw: 0 }, { lines: ['Ashwell 3'], yaw: Math.PI }])),
  // The A-road's direction signs (#1532), as the plan gives them: before the turning for who heads south and north, across from the street, and the village's flag.
  piece('world', 'advanceSignSouth', (k) => k.trace(buildDirectionSign)(directionSignsOf(roadNetwork(k.layout), k.layout)[1].faces)),
  piece('world', 'advanceSignNorth', (k) => k.trace(buildDirectionSign)(directionSignsOf(roadNetwork(k.layout), k.layout)[0].faces)),
  piece('world', 'townsSign', (k) => k.trace(buildDirectionSign)(directionSignsOf(roadNetwork(k.layout), k.layout)[2].faces, { foot: 1.1 })),
  piece('world', 'placeFlag', (k) => k.trace(buildDirectionSign)(placeFlagFaces('village', 'Nether Thornby'), { foot: PLACE_FLAG_FOOT, flag: true })),
  piece('world', 'gritBin', (k) => k.trace(buildGritBin)()),
  piece('world', 'gritHeap', (k) => k.trace(furniture.buildGritHeap)()),
  piece('world', 'postbox', (k) => k.trace(furniture.buildPostbox)(k.random)),
  piece('world', 'binStand', (k) => k.trace(furniture.buildBinStand)(k.random)),
  piece('world', 'villageBusStop', (k) => busStopOn(k)), // the village's shelter with its flag by the kerb, on flat ground (#1548)
  piece('world', 'busStopBox', (k) => busBoxOn(k)), // and the box on the road
  piece('world', 'lorry', (k) => k.trace(buildLorryModel)()),
  piece('world', 'drainGrate', (k) => k.trace(buildDrainGrate)()),
  piece('world', 'stile', (k) => k.trace(signs.buildStile)(k.random)),
  piece('world', 'cow', (k) => k.trace(buildCow)(0)),
  // The barn's props and what hangs or lies on them.
  piece('barnProp', 'tyreRack', (k) => k.trace(buildTyreRackModel)()),
  piece('barnProp', 'sparesRack', (k) => k.trace(buildSparesModel)()),
  piece('barnProp', 'bottleShelf', (k) => k.trace(buildBottleShelfModel)(k.random)),
  piece('item', 'lyingKey', (k) => k.trace(buildHungKey)('twine', 0xc8302c, () => 0.5)),
  piece('barnProp', 'toolBoard', (k) => k.trace(buildToolBoardModel)(), BOARD_POSES),
  piece('item', 'toolHammer', (k) => k.trace(buildToolModel)('hammer')),
  piece('item', 'toolKit', (k) => {
    const g = new THREE.Group();
    g.name = 'toolKit';
    Object.values(k.trace(buildToolModels)()).forEach((m, i) => {
      m.position.x = i * 0.35;
      g.add(m);
    });
    return g;
  }),
  piece('barnProp', 'keyBoard', (k) => k.trace(buildKeyBoardModel)(KEY_NAMES, () => 0.5)),
  piece('barnProp', 'batteryCharger', (k) => k.trace(buildChargerModel)().group),
  piece('barnProp', 'benchTop', (k) => k.trace(buildBenchTop)()),
  piece('barnProp', 'scrapBin', (k) => k.trace(buildScrapBin)(), BIN_POSES),
  piece('barnProp', 'trolley-jack', (k) => k.trace(buildJack)()),
  piece('barnProp', 'axle-stand', (k) => k.trace(buildAxleStand)()),
  piece('barnProp', 'barn-desk', (k) => k.trace(buildDesk)(k.random)),
  // The money tin, the snack tin and its shelf, a rosette.
  piece('world', 'moneyTin', (k) => k.trace(buildTin)().group),
  piece('world', 'biscuitTin', (k) => k.trace(buildBiscuitTin)().group, TIN_POSES),
  piece('world', 'biscuitShelf', (k) => k.trace(buildPlankShelf)()),
  piece('world', 'rosette', (k) => k.trace(buildRosette)(0xc03030)),
  // Carried items and the workshop's fixtures that need no scene.
  piece('item', 'boosterPack', (k) => k.trace(buildBoosterModel)()),
  piece('item', 'battery small', (k) => k.trace(buildBatteryModel)('small', 'Test')),
  piece('item', 'battery big', (k) => k.trace(buildBatteryModel)('big', 'Test')),
  piece('item', 'lunchBag', (k) => k.trace(buildLunchBag)()),
  piece('item', 'generator', (k) => k.trace(buildGeneratorModel)().group),
  piece('item', 'slungCoat gate', (k) => k.trace(buildSlungCoat)('#4b4a32')),
  piece('item', 'slungCoat rack', (k) => k.trace(buildSlungCoat)('#5a4630', { flat: 0.3, rise: 0.05, back: 0.46, fronts: 0.34 })),
  piece('item', 'rackStrap', (k) => k.trace(buildRackStrap)('can')),
  piece('item', 'woodRound', (k) => k.trace(buildRound)(k.random)),
  piece('item', 'woodLog', (k) => k.trace(buildLog)()),
  piece('item', 'notebook', (k) => k.trace(buildNotebookModel)()),
  piece('item', 'workshop manual', (k) => k.trace(buildManualModel)()),
  piece('item', 'compressor', (k) => k.trace(shed.buildCompressor)().group),
  piece('item', 'washer', (k) => k.trace(shed.buildWasher)().group),
  piece('item', 'pit', (k) => k.trace(shed.buildPit)().group),
  piece('item', 'pitCover', (k) => k.trace(shed.buildPitCover)().group), // the pit's roll-up cover, wound over (#329)
  piece('item', 'catalogue', (k) => k.trace(shed.buildCatalogue)().group),
  piece('item', 'heldPlug', (k) => k.trace(parts.buildPlugPart)({ part: 'plug', kind: 'rich', gap: 0.7 })),
  piece('item', 'heldFilter', (k) => k.trace(parts.buildFilterPart)({ part: 'filter', kind: 'caked', clog: 0.8 })),
  piece('item', 'heldPiston', (k) => k.trace(parts.buildPistonPart)({ part: 'piston', kind: 'seized' })),
  piece('item', 'heldChain', (k) => k.trace(parts.buildChainPart)({ part: 'chain', kind: 'slack', dry: true })),
  piece('item', 'heldDipstick', (k) => k.trace(dips.buildDipstick)()),
  piece('item', 'heldRag', (k) => k.trace(dips.buildDipRag)()),
  piece('item', 'tankNeck', (k) => k.trace(dips.buildTankNeck)({ diesel: true })),
  piece('item', 'heldTankStick', (k) => k.trace(dips.buildTankStick)()),
  // The farm's oaks (#2463), each near and then as it is from far off.
  piece('world', 'farmOaks', (k) => inARow(7, k.trace(fieldOaks)('green').flatMap(({ near, far }) => [near, far]))),
  // The river's willows (#564), each near and then as it is from far off: the three shapes of crack willow and the pollard.
  piece('world', 'riverWillows', (k) => inARow(13, [
    ...[0, 1, 2].map((i) => ({ near: crackWillowModel(willowStream(i)), keep: 5 })), { near: pollardModel(willowStream('pollard')), keep: 4 },
  ].flatMap(({ near, keep }) => [near, k.trace(farWillowModel)(near, keep)].map((g) => new THREE.Mesh(g, willowMaterial()))))),
  // The river crossing's depth posts (#1676), one in the water and one on the bank, and its cobbles (#1679), dry and wet.
  piece('world', 'crossingPosts', (k) => k.trace(buildCrossingPosts)([
    { x: 0, z: 0, bed: 0, tall: 1.6, water: 0.4, facing: 1, draw: 0.83 }, { x: 0, z: 0.9, bed: 0, tall: 1.2, water: -0.2, facing: 1, draw: 0.31 },
  ], k.random, plantAtlasMaterial())),
  piece('world', 'riverCobbles', (k) => {
    const material = riverStoneMaterial(k.random);
    const g = new THREE.Group();
    COBBLE_SHAPES.forEach((shape, i) => {
      const geometry = k.trace(cobbleGeometry)(k.random, shape);
      const colours: THREE.Color[] = [];
      const at = Array.from({ length: 10 }, (_, n) => {
        const s = 0.06 + ((n * 7 + i * 3) % 10) * 0.014;
        colours.push(cobbleTint(((n * 3 + i) % 10) / 10, ((n * 7) % 10) / 10, n % 2 === 1));
        return matrixAt((n - 4.5) * 0.3, s * 0.3, (i - 1) * 0.4 + (n % 2) * 0.1, n * 2.4, s);
      });
      g.add(placeInNumbers({ geometry, material }, at, { colors: colours, name: 'riverCobbles' }));
    });
    return g;
  }),
  // The Old Pit's stones (#1004) as buildBoulders makes them: two big boulders, and a slab and a long one of the loose stones.
  piece('world', 'pitStones', (k) => {
    const material = pitStoneMaterial();
    return inARow(1.7, ([['boulder', 3], ['boulder', 3], ['slab', 2], ['long', 2]] as const).map(([shape, detail]) => new THREE.Mesh(k.trace(laidRock)(k.random, detail, shape), material)));
  }),
  // Her farmhouse (#910), on its own shape from the farm's plan.
  piece('world', 'farmhouse', (k) => {
    const shape = neighbourFarmShape(k.layout);
    if (!shape) throw new TypeError('the farm\'s plan has no neighbour\'s yard'); // building her house threw
    return k.trace(buildFarmhouse)(shape, 0, { fixedBox: () => {}, random: k.random }).group;
  }),
  // The barn's props a class puts in the scene.
  inScene('barnProp', 'jumperRack', (k, scene) => new (k.trace(JumperRail))(scene, k.layout, k.heightAt, JUMPERS, COATS, garmentCloth)),
  inScene('barnProp', 'helmetHooks', (k, scene) => new (k.trace(HelmetHooks))(scene, k.layout, k.heightAt)),
  inScene('barnProp', 'wallClock', (k, scene) => (new (k.trace(WallClock))(scene), scene)),
  inScene('barnProp', 'snackTin', (k, scene) => (new (k.trace(BiscuitTinView))({ scene, world: ground(k) }), scene)),
  // The carried items' classes, each standing where the game would put it (world/props.ts, game.ts); the fuel tank needs a physics world and isn't here.
  inScene('item', 'antiGelBottle', (k, scene) => new (k.trace(AntiGelBottle))(placed(k, scene))),
  inScene('item', 'boosterPackItem', (k, scene) => new (k.trace(BoosterPack))({ scene, world: ground(k) })),
  inScene('item', 'brushwoodHeap', (k, scene) => new (k.trace(BrushwoodHeap))({ scene, world: ground(k), x: 0, z: 0, random: k.random })),
  inScene('item', 'coolantBottle', (k, scene) => new (k.trace(CoolantBottle))(placed(k, scene))),
  inScene('item', 'feedBucket', (k, scene) => new (k.trace(FeedBucket))(placed(k, scene))),
  inScene('item', 'feedBin', (k, scene) => new (k.trace(FeedBin))(placed(k, scene))),
  inScene('item', 'jerryCan', (k, scene) => new (k.trace(JerryCan))(placed(k, scene))),
  inScene('item', 'jumpLeads', (k, scene) => new (k.trace(JumpLeads))(placed(k, scene))),
  inScene('item', 'oilBottle', (k, scene) => new (k.trace(OilBottle))(placed(k, scene))),
  inScene('item', 'plugAdditive', (k, scene) => new (k.trace(PlugAdditive))(placed(k, scene))),
  inScene('item', 'carriedBottle', (k, scene) => new (k.trace(CarriedBottle))({ ...placed(k, scene), name: 'coolantBottle', params: {} })),
  piece('item', 'bottleModel', (k) => k.trace(buildBottleModel)('antiGelBottle')),
  inScene('item', 'toolbox', (k, scene) => new (k.trace(Toolbox))(placed(k, scene))),
  inScene('item', 'towRope', (k, scene) => (scene.add(new (k.trace(TowRope))({ scene }).handHook), scene)),
  inScene('item', 'woodPiece', (k, scene) => new (k.trace(WoodPiece))({ scene, world: ground(k), kind: 'round', random: k.random })),
  inScene('item', 'woodStack', (k, scene) => {
    const stack = new (k.trace(StackView))({ scene, heightAt: k.heightAt, site: { x: 0, z: 0, yaw: 0 }, capacity: 24 });
    stack.set(24); // a full stack: it is built empty and the logs arrive as you split them
    return stack.group;
  }),
];
