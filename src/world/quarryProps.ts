// The things in and round the gravel pit (world/quarry.ts): a tumbledown post-and-wire fence round the lip with its danger signs, the site's
// steel container, an old excavator left on the floor and a screening plant (a hopper and crusher on a pad, conveyors and a screen, delivering onto a heap), its cabin and generator, drums and
// tyres by the pond, hawthorn and gorse along the lip, boulders and flints fallen from the walls, dead trees, and the pond with its reeds.
// All procedural, with canvas textures; the big pieces have colliders. The ground itself (the walls, the heaps, the road) is the terrain's.
// And the lane entrance on the new farm (#1002): the shut lane gate dressed, its bellmouth, blocks, barrier, signs, weeds, buddleia, hedge and litter.
// And the relics as years of standing have left them (#1003): weathered from their own stream (`pitRelicWear`), grass, birch and buddleia over the
// heaps, reeds and rushes round the pond, weeds through the tracks, the drums and the plant's footings, and the container on its hardstanding.
// And the field gone to scrub (#1004): hawthorn, gorse, bramble and birch thick along the lip, rough grass and thistles over the rough with a ride
// kept open, a tree line of hawthorn with ash and oak standards on the sides that face arable, roots hanging from the lip's topsoil, scree at the
// walls' foot, textured stones, dead trees with real limbs, tyres with their liners and a pallet built as one is. Each new thing from a stream of its own.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paletteMaterial } from './kits/palette.ts';
import { weedModel, weedModels, weedMaterial } from './kits/nature.ts';
import { skipDraws } from './propStreams.ts';
import { instanceModel, modelBounds, enableShadows } from './assets.ts';
import { matrixAt, buildPond } from './hillProps.ts';
import { timberTexture } from './kits/timber.ts';
import { tiledInstances, MODEL_TILE } from './tiledInstances.ts';
import { quarryPlants } from './quarry.ts';
import { Parts } from './parts.ts';
import { rustTexture, bellmouthTexture, bellmouthUv, tarmacTexture } from './quarryTextures.ts';
import { concreteTexture } from './kits/concrete.ts';
import { hawthornShapeAt, pitCover, pitLip, pitTreeLine, relicScrub, scrubOk } from './pitScrub.ts';
import { HAWTHORN_SHAPES, hawthornModel, ashStandardModel, farCrownTree, deadTreeGeometry } from './landmarkProps.ts';
import { farTree, farSprayTree, growCards, sliceTriangles } from './treeFar.ts';
import { gorseTexture, gorseBushGeometry, brambleSprayTexture, brambleBushGeometry, hawthornTexture, plantMaterial as leafCardMaterial } from './woodPlants.ts';
import { roadNetwork } from './roads.ts';
import { crownAt } from './roadMesh.ts';
import { leafReach } from './hedgeSolid.ts';
import { drawnGround, standLitter } from './pitLitter.ts';
import { standingWater } from './yardKit.ts';
import { gatePostPieces, gateLeafPieces, addPieces, type GateMaterials } from './kits/gates.ts';
import { OLD_VERGE_DRAWS } from './laneVerge.ts';
import { buildFarHedges, HedgeSwap, leafTint, FAR_HEDGE_TOP, FAR_HEDGE_WIDTH, FAR_HEDGE_END } from './hedgeFar.ts';
import { worksSignTexture, privatePlateTexture } from './villageTextures.ts';
import { dangerSignTexture } from './kits/safetySigns.ts';
import { laneGateOf, laneReach, entrancePlan, entranceHedges, rutDip, tarmacAt, intoRoad, hardcoreSink, hardcoreShows, ENTRANCE, SIGN_WORDS } from './pitEntrance.ts';
import {
  entranceMaterials, addHinges, addChainAndLock, addConcreteBlock, addHeightBarrier, addSignBoard, buddleiaMaterials, addBuddleia,
  drapeGeometry, tarmacChunkGeometry,
} from './entranceKit.ts';
import { buildExcavator, excavatorMaterials } from './excavatorModel.ts';
import { buildContainer, containerMaterials } from './containerModel.ts';
import { buildCabin, cabinMaterials } from './siteCabinModel.ts';
import { buildScreeningPlant, plantMaterials } from './screeningPlantModel.ts';
import { plantPoint, inPlantsWay } from './plantSite.ts';
import { buildSign, debrisMaterials, drumGeometry, tyreGeometry, DRUM, TYRE } from './quarryDebris.ts';
import { addPallet } from './kits/timber.ts';
import { pitSiteDeal, FENCE_SPAN_HALF, type PitSiteDeal } from './pitPlaces.ts';
import { needs } from '../core/needs.ts';
import { wireFenceMaterials, wireFenceRun, addPost, addSpan } from './kits/fencing.ts';
import { streamFor } from './propStreams.ts';
import { pitGrowth, excavatorGrowth, drumWeeds, containerDressing, framePoint } from './pitGrowth.ts';
import { litFromAbove, plantMaterial, reedModel, rushModel, sedgeModel, tussockModel, birchModel, thistleModel, rootTangleModel, rockGeometry, rockMaterial, chippingGeometry, type StoneShape } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';

import type { BuildContext } from './buildContext.ts';
import type { Quarry } from './quarry.ts';
import type { PlantSite } from './plantSite.ts';
import type { Growth } from './pitGrowth.ts';
import { snowPlant } from './snowCoat.ts';

const TAU = Math.PI * 2;

type XZ = { x: number; z: number };
type GroundY = (x: number, z: number) => number;
type FixedBox = BuildContext['fixedBox'];

/** The plants `quarryPlants` deals the pit. */
type PitPlants = ReturnType<typeof quarryPlants>;

/** The pit's own plant models and materials (`pitKit`). */
type PitKit = ReturnType<typeof pitKit>;

/** Where buildSite stood each relic, for what grows round them. */
export interface PitRelics {
  container: { at: XZ, turn: number, side: number } | null;
  plant: { site: PlantSite, hardcore: THREE.Material } | null;
  excavator: { at: XZ, turn: number } | null;
  drums: Array<XZ & { r: number }>;
  pallet: (XZ & { r: number }) | null;
  deadTrees: XZ[];
}

/** A kind of plant drawn in tiles: its shape, its material, where each stands and, for some, a colour each. */
interface TiledKind { geo: THREE.BufferGeometry; mat: THREE.Material; list: THREE.Matrix4[]; colour?: () => THREE.Color }

/** Builds the pit's props and their colliders. `c` is the props context (props.ts). Returns the set piece (`userData.treeSwap`: its scrub's near and far). */
export function buildQuarry(c: BuildContext): THREE.Group {
  const quarry = c.fields.quarry;
  if (!quarry) throw new TypeError('The pit\'s props need the pit'); // reading its pit threw
  takeOldPlantDraws(quarry, c.random); // so the relics, dealt from the pit's stream after them, stand where they did (#1004)
  const plants = quarryPlants(quarry); // from the plants' own stream
  // One set piece (farDetail.ts SET_PIECE_NAMES): everything in the pit's field is left out beyond the far-detail distance, so a view from the
  // yard or the village pays nothing for it.
  const site = new THREE.Group();
  site.name = 'quarrySite';
  const kit = pitKit(c.autumn ? 'autumn' : c.winter ? 'winter' : null);
  buildScrub(c, quarry, plants, site, kit);
  buildBoulders(c, quarry, plants, site);
  const relics = buildSite(c, quarry, site);
  buildPitGrowth(c, quarry, site, relics);
  buildFieldCover(c, quarry, site, relics, kit);
  buildLip(c, quarry, plants, site);
  site.userData.relics = relics; // where each relic stands, for the console's places and the scenes
  c.scene.add(site);
  buildPond(c, quarry, () => false, { reeds: false }); // its reeds are the river's, round its edge (buildPitGrowth)
  buildPitBoundary(c);
  buildPitTreeLine(c, quarry, kit);
  return site;
}

/** What the hawthorns' leaves are multiplied by as they turn, yellow-brown in autumn and dulled in winter as the farm's hedges are (autumn.ts). */
const HAWTHORN_TINTS = { autumn: [1.7, 1.05, 0.45], winter: [0.7, 0.62, 0.45] } as const;

/**
 * The pit's own plant models and materials (#1004), made once a build: the field's hawthorns in each of their shapes and its ash standard (#1569), and the gorse,
 * bramble and birch, each from a stream of its own, so one built again leaves the rest as they were. `season` turns the hawthorns' leaves, and hangs haws on them in autumn.
 */
export function pitKit(season: 'autumn' | 'winter' | null = null): {
  hawthorns: THREE.Group[], ash: THREE.Group, gorse: { geo: THREE.BufferGeometry, mat: THREE.Material }, bramble: { geo: THREE.BufferGeometry, mat: THREE.Material }, birch: THREE.Group,
} {
  const thorn = streamFor('pitHawthorns');
  // Lit from either side by its crown's own shape, as every plant here is: a card's back was lit as if it faced the ground, and came out black.
  const twigs = snowPlant(litFromAbove(leafCardMaterial(hawthornTexture(streamFor('pitHawthornTwigs'), { haws: season === 'autumn' }))));
  return {
    hawthorns: HAWTHORN_SHAPES.map((_, shape) => hawthornModel(thorn, twigs, { shape, leaf: season ? HAWTHORN_TINTS[season] : undefined })),
    ash: ashStandardModel(streamFor('pitAsh')),
    gorse: { geo: gorseBushGeometry(streamFor('pitGorse')), mat: snowPlant(litFromAbove(leafCardMaterial(gorseTexture(streamFor('pitGorseSprays'))))) },
    bramble: { geo: brambleBushGeometry(streamFor('pitBramble')), mat: snowPlant(litFromAbove(leafCardMaterial(brambleSprayTexture(streamFor('pitBrambleSprays'))))) },
    birch: birchScrubModel(streamFor('pitBirch')),
  };
}

/** How tall the scrub's birch is grown before it is brought to a metre: about what the field's are, so its stem is as thick as theirs should be. */
const BIRCH_GROWN = 3.6;
/** The triangles of that birch's stem: five stretches of seven sides. */
const BIRCH_STEM_TRIANGLES = 70;

/** A birch of the scrub (#1004): the plant kit's birch (kits/nature.ts `birchModel`), the slender `mature` one whose twigs hang, two stems from one root as they come up in scrub (#1569), a metre tall to be scaled up, in the atlas's material, as a model the scatter places. */
function birchScrubModel(random: () => number): THREE.Group {
  const stems = [{ tall: 1, tip: 0.04, yaw: 0 }, { tall: 0.78, tip: -0.13, yaw: 2.2 }].map(({ tall, tip, yaw }) => {
    const geo = birchModel(random, { height: BIRCH_GROWN * tall, mature: true, leaf: [0.68, 0.8, 0.62] });
    const [solid, spray] = [Number(geo.userData.solid), Number(geo.userData.spray)];
    // Its leaves were sized for a wood's birch of twelve metres and hung as scraps on one of three, so each spray is grown about its middle.
    growCards(geo, solid, spray, 1.75);
    geo.rotateY(yaw).rotateZ(tip);
    return { geo, solid, spray };
  });
  // Both stems first, which are kept whole far off (kits/nature.ts `farTreeModel`), then their boughs, then the sprays.
  const pick = (of: (s: { geo: THREE.BufferGeometry, solid: number }) => [number, number]): THREE.BufferGeometry[] => stems.map((s) => sliceTriangles(s.geo, ...of(s)));
  const geo = mergeGeometries([
    ...pick(() => [0, BIRCH_STEM_TRIANGLES]), ...pick((s) => [BIRCH_STEM_TRIANGLES, s.solid]), ...pick((s) => [s.solid, s.geo.getAttribute('position').count / 3]),
  ]);
  Object.assign(geo.userData, { solid: stems.reduce((n, s) => n + s.solid, 0), spray: stems[0]?.spray, trunk: BIRCH_STEM_TRIANGLES * stems.length });
  const mesh = new THREE.Mesh(geo.scale(1 / BIRCH_GROWN, 1 / BIRCH_GROWN, 1 / BIRCH_GROWN), snowPlant(litFromAbove(plantMaterial())));
  mesh.name = 'birchScrub';
  const group = new THREE.Group();
  group.name = 'birch';
  group.add(mesh);
  return group;
}

/**
 * The draws the pit's plants took from its stream before #1004 (when `quarryPlants` dealt 90 bushes, 6 trees, 64 boulders and 9 big ones from it,
 * and the scrub and boulders drew their turns and shapes from it after), taken again in the same order and number, so everything dealt after them
 * from the pit's stream (the fence, the container, the cabin, the drums and tyres, the dead trees, the signs, the pond and the boundary) stands
 * exactly where it did. The plants now come from a stream of their own, so changing them never moves the relics again.
 */
function takeOldPlantDraws(quarry: Quarry, random: () => number): void {
  const { pit, rect } = quarry;
  const patch = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.07 + z * 0.05 + 0.7) + 0.25 * Math.sin(z * 0.1 - x * 0.045 + 2.1);
  let bushes = 0;
  for (let tries = 0; bushes < 90 && tries < 20000; tries++) {
    const a = random() * TAU;
    let x;
    let z;
    if (random() < 0.65) {
      const p = quarry.frameAt(a, quarry.rimAt(a) + 2 + random() * 9);
      x = p.x;
      z = p.z;
    } else {
      x = rect.minX + 3 + random() * (rect.maxX - rect.minX - 6);
      z = rect.minZ + 3 + random() * (rect.maxZ - rect.minZ - 6);
    }
    if (random() > 0.25 + 0.75 * patch(x, z)) continue;
    if (!quarry.plantOk(x, z)) continue;
    random();
    bushes++;
  }
  const trees: number[][] = [];
  for (let tries = 0; trees.length < 6 && tries < 4000; tries++) {
    const x = rect.minX + 6 + random() * (rect.maxX - rect.minX - 12);
    const z = rect.minZ + 6 + random() * (rect.maxZ - rect.minZ - 12);
    if (!quarry.plantOk(x, z, 7)) continue;
    if (trees.some(([tx = NaN, tz = NaN]) => Math.hypot(tx - x, tz - z) < 12)) continue;
    random();
    trees.push([x, z]);
  }
  const [startX = NaN, startZ = NaN] = quarry.climb.points[0] ?? [];
  let boulders = 0;
  for (let tries = 0; boulders < 64 && tries < 5000; tries++) {
    const a = random() * TAU;
    const run = quarry.runAt(a);
    const p = quarry.frameAt(a, quarry.floorEdge(a) + (random() - 0.35) * run * 0.7);
    if (quarry.waterAt(p.x, p.z) > 0 || pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r)) continue;
    if (quarry.roadNear(p.x, p.z).d < quarry.roadHalf + 1.2) continue;
    if (inPlantsWay(pit, p.x, p.z, 0.6)) continue;
    if (Math.hypot(p.x - startX, p.z - startZ) < 4) continue;
    random();
    random();
    boulders++;
  }
  const big: number[][] = [];
  for (let tries = 0; big.length < 9 && tries < 3000; tries++) {
    const a = random() * TAU;
    const p = quarry.frameAt(a, quarry.floorEdge(a) - 2 - random() * 12);
    if (quarry.waterAt(p.x, p.z) > 0 || quarry.roadNear(p.x, p.z).d < 8) continue;
    if (pit.heaps.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < m.r + 1.5) || inPlantsWay(pit, p.x, p.z, 1.5)) continue;
    if (Math.hypot(p.x - startX, p.z - startZ) < 9) continue;
    if (big.some(([bx = NaN, bz = NaN]) => Math.hypot(bx - p.x, bz - p.z) < 6)) continue;
    random();
    big.push([p.x, p.z]);
  }
  // The scrub: each bush hawthorn (a turn) or gorse (a turn and two stretches), the gorse clump's seven lumps of 80 faces, and each tree's model and turn.
  for (let i = 0; i < bushes; i++) {
    if (random() < 0.5) random();
    else for (let k = 0; k < 3; k++) random();
  }
  for (let k = 0; k < 7; k++) {
    random();
    if (k) random();
    random();
    for (let f = 0; f < 80 * 5; f++) random();
  }
  for (let i = 0; i < trees.length * 2; i++) random();
  // The boulders: four draws each, a rock's shape for each of four lots, a turn for each big one and a shape for each of three lots.
  const rockDraws = (): void => {
    random();
    for (let i = 0; i < 3 + Math.floor(random() * 3); i++) for (let k = 0; k < 3; k++) random();
    random();
    random();
  };
  for (let i = 0; i < boulders * 4; i++) random();
  for (let i = 0; i < Math.min(4, boulders); i++) rockDraws();
  for (let i = 0; i < big.length; i++) random();
  for (let i = 0; i < Math.min(3, big.length); i++) rockDraws();
}

/**
 * The pit's field's own fence (#685): post and wire along every boundary of kind 'fence' (all four sides of the Old Pit), open at each gateway's gap, with
 * a collider along every span so it is as solid as the hedges it replaces (`hedgeDistance` and `hedgeAhead` count the line from the plan, this is what
 * stops the quad). A set piece for `farDetail.ts` (`pitFence`). Null where the pit has no fenced side.
 */
export function buildPitBoundary({ scene, layout, heights, fixedBox, random }: Pick<BuildContext, 'scene' | 'layout' | 'heights' | 'fixedBox' | 'random'>): THREE.Group | null {
  const lines = layout.boundaries.map((b, index) => ({ b, index })).filter(({ b }) => b.kind === 'fence');
  if (!lines.length) return null;
  const parts = new Parts();
  const mats = wireFenceMaterials(random);
  const count = { spans: 0, posts: 0, strainers: 0 };
  const standing = new Set<string>(); // where a strainer already stands, so a corner shared by two sides has one
  for (const { b, index } of lines) {
    const gaps = layout.gateways.filter((g) => g.boundary === index && g.half).map((g) => [g.at - g.half, g.at + g.half]);
    const done = wireFenceRun({ parts, mats, points: b.points, gaps, groundY: (x, z) => heights.heightAt(x, z), fixedBox, random, standing });
    count.spans += done.spans;
    count.posts += done.posts;
    count.strainers += done.strainers;
  }
  const group = parts.build({ castShadow: false });
  group.name = 'pitFence';
  group.userData.count = count;
  scene.add(group);
  return group;
}

/** Bends a flat piece that will stand at `at`, turned `yaw`, to the ground as it is drawn there: each corner keeps its height, over the ground under it. */
function layOnGround(geo: THREE.BufferGeometry, at: XZ, yaw: number, ground: (x: number, z: number) => number): void {
  const p = geo.getAttribute('position');
  const [cos, sin, base] = [Math.cos(yaw), Math.sin(yaw), ground(at.x, at.z)];
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    p.setY(i, p.getY(i) + drawnGround(ground, at.x + cos * x + sin * z, at.z - sin * x + cos * z) - base);
  }
  geo.computeVertexNormals();
}

/** Puts a model's colliders ([x, y, z, half x, half y, half z] in its own frame) in the world where it stands: at `at`, on `y0`, turned `turn` about y. */
function placeBoxes(fixedBox: FixedBox, at: XZ, y0: number, turn: number, boxes: number[][]): void {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (const [bx = NaN, by = NaN, bz = NaN, hx = NaN, hy = NaN, hz = NaN] of boxes) fixedBox(at.x + cos * bx + sin * bz, y0 + by, at.z - sin * bx + cos * bz, hx, hy, hz, turn);
}

/**
 * Stands a model on the ground: its middle at the average height of the ground under four spots (`ax` along its x, `az` along its z), tipped to the
 * lie of the land by no more than a quarter of a radian, and turned `turn`. Returns the height of its middle, for the colliders.
 */
function settle(group: THREE.Object3D, at: XZ, turn: number, ax: number, az: number, groundY: GroundY): number {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const h = (lx: number, lz: number): number => groundY(at.x + cos * lx + sin * lz, at.z - sin * lx + cos * lz);
  const [f, b, r, l] = [h(ax, 0), h(-ax, 0), h(0, az), h(0, -az)];
  const lim = (v: number): number => Math.max(-0.25, Math.min(0.25, v));
  group.position.set(at.x, (f + b + r + l) / 4, at.z);
  group.rotation.set(-lim(Math.atan2(r - l, 2 * az)), turn, lim(Math.atan2(f - b, 2 * ax)), 'YXZ');
  return group.position.y;
}

/**
 * The field's scrub (#1004): hawthorn, gorse, bramble and birch where `quarryPlants` dealt them, thick along the lip, from the pit's own plant kit
 * (`pitKit`), none of it solid (you push through scrub, as the old bushes let you); and a few oaks standing in the rough, which are. Their turns and
 * sizes from a stream of their own.
 */
function buildScrub(c: BuildContext, quarry: Quarry, plants: PitPlants, site: THREE.Group, kit: PitKit): void {
  const { models, heights, physics, RAPIER, anchors } = c;
  const random = streamFor('pitScrub');
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  const lists: Record<'gorse' | 'bramble' | 'birch', THREE.Matrix4[]> = { gorse: [], bramble: [], birch: [] };
  const thorns = kit.hawthorns.map((): THREE.Matrix4[] => []);
  for (const [x, z, s, kind] of plants.bushes) {
    const yaw = random() * TAU;
    const v = random();
    if (kind === 'hawthorn') thorns[hawthornShapeAt(x, z, thorns.length)]?.push(matrixAt(x, ground(x, z) - 0.15, z, yaw, (0.5 + s * 0.35) * (0.9 + v * 0.2)));
    else if (kind === 'gorse') {
      const g = 0.75 + s * 0.35; // 1 to 1.5 m across
      lists.gorse.push(matrixAt(x, ground(x, z) - 0.06, z, yaw, g * (0.9 + v * 0.3), g * (0.85 + random() * 0.3), g * (0.9 + random() * 0.3)));
    }
    else if (kind === 'bramble') lists.bramble.push(matrixAt(x, ground(x, z) - 0.04, z, yaw, 0.8 + s * 0.45, 0.7 + s * 0.4 + v * 0.2, 0.8 + s * 0.45));
    else lists.birch.push(matrixAt(x, ground(x, z) - 0.04, z, yaw, 1.4 + s * 1.3 + v * 0.6)); // the birch kit is a metre tall: these are 2 to 4.5 m
  }
  const scrub = new THREE.Group();
  scrub.name = 'pitScrub';
  if (lists.gorse.length) scrub.add(tiledInstances(kit.gorse.geo, kit.gorse.mat, lists.gorse, { tileSize: MODEL_TILE, name: 'pit-gorse' }));
  if (lists.bramble.length) scrub.add(tiledInstances(kit.bramble.geo, kit.bramble.mat, lists.bramble, { tileSize: MODEL_TILE, name: 'pit-bramble' }));
  // The oaks in the rough: their trunks are solid.
  const oaks: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  for (const [x = NaN, z = NaN, s = NaN] of plants.trees) {
    const y = ground(x, z);
    oaks[random() < 0.5 ? 0 : 1].push(matrixAt(x, y - 0.15, z, random() * TAU, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, 0.32 * s).setTranslation(x, y + 2.5 * s, z));
    anchors.push({ x, y, z, r: 0.32 * s });
  }
  // The hawthorns, the birch and the oaks, near and far (#1004: `treeFullDistance`, as the farm's trees), so from the lane gate most of the field's are
  // the far versions (an oak was its full 6,300 triangles at any distance in the set piece). Swapped tile by tile as the scattered trees are, but in the
  // set piece, so from across the farm they cost nothing at all.
  const near = new THREE.Group();
  const far = new THREE.Group();
  // A far model is made once for the farm: the scatter's, shared, where there is one (the oaks' and the hawthorn's are the scatter's too).
  const farOf = (model: THREE.Object3D, make: (m: THREE.Object3D) => THREE.Object3D): THREE.Object3D => {
    const cache: unknown = c.scatter?.farModels;
    if (!(cache instanceof Map)) return make(model);
    if (!cache.has(model)) cache.set(model, make(model));
    const far: unknown = cache.get(model);
    if (!(far instanceof THREE.Object3D)) throw new TypeError('A far model that is not a model');
    return far;
  };
  const sets: Array<[THREE.Object3D, THREE.Object3D, THREE.Matrix4[], boolean]> = [...kit.hawthorns.map((h, i): [THREE.Object3D, THREE.Object3D, THREE.Matrix4[], boolean] => [h, farOf(h, farSprayTree), thorns[i] ?? [], true]), [kit.birch, farOf(kit.birch, farCrownTree), lists.birch, false]];
  if (models.treeA?.scene && plants.trees.length) {
    const nearA = models.treeA.scene;
    const farA = farOf(nearA, farTree);
    const treeB = models.treeB;
    if (!treeB) throw new TypeError('The pit\'s oaks need both tree models'); // reading the second's scene threw
    sets.push([nearA, farA, oaks[0], true], [treeB.scene, farOf(treeB.scene, farTree), oaks[1], true]);
  }
  // Through the kit (the birch is its piece), near and far each on its own: they swap with the rest of the pit's trees at `treeFullDistance`, not as a piece.
  for (const [model, farModel, list, castShadow] of sets) {
    if (!list.length) continue;
    near.add(...placeInNumbers(model, list, { castShadow }).children);
    far.add(...placeInNumbers(farModel, list, { castShadow }).children);
  }
  near.name = 'pitScrubNear';
  far.name = 'pitScrubFar';
  scrub.add(near, far);
  if (near.children.length) site.userData.treeSwap = new HedgeSwap(near, far);
  site.add(scrub);
}

/**
 * How the stones are drawn (#1004): shapes for the wall's stones and the field's flints, for the big boulders, and their icospheres' detail; and
 * which of the nature kit's four stone shapes each is (#899): the fallen stones flat and long, the big boulders rounded as they were (a blocky or flat one two metres across read as a crate).
 */
export const PIT_STONES = {
  shapes: 2, bigShapes: 2, detail: 2, bigDetail: 3,
  stoneShapes: ['slab', 'long'] as const satisfies readonly StoneShape[], bigStoneShapes: ['boulder', 'boulder'] as const satisfies readonly StoneShape[],
};

/**
 * Boulders and stones fallen to the foot of the walls and strewn down the chutes, flints turned up in the rough, and a few big ones on the floor you
 * ride round (#1004: textured, two shapes each in 60 m tiles where it was four in 30 m and three, the small ones at a lighter detail). Their shapes and
 * turns from a stream of their own.
 */
function buildBoulders(c: BuildContext, quarry: Quarry, plants: PitPlants, site: THREE.Group): void {
  const { heights, fixedBox } = c;
  const random = streamFor('pitStones');
  const material = rockMaterial();
  // A stone sits in the ground, not on it: its middle at the ground's height, lower again on a slope, so the scree comes up round it.
  const sunk = (x: number, z: number, h: number): number => {
    const y = heights.heightAt(x, z);
    const lean = Math.max(Math.abs(heights.heightAt(x + h, z) - y), Math.abs(heights.heightAt(x, z + h) - y));
    return y - h * 0.12 - Math.min(lean, h * 0.5) * 0.6;
  };
  const S = PIT_STONES;
  const stones: THREE.Matrix4[] = [];
  for (const [x = NaN, z = NaN, size = NaN] of plants.boulders) {
    const h = size * (0.6 + random() * 0.5);
    stones.push(matrixAt(x, sunk(x, z, h), z, random() * TAU, size * (1.1 + random() * 0.5), h, size * (1 + random() * 0.4)));
  }
  for (let i = 0; i < S.shapes; i++) {
    const mine = stones.filter((_, k) => k % S.shapes === i);
    if (mine.length) site.add(placeInNumbers({ geometry: rockGeometry(random, S.detail, S.stoneShapes[i]), material }, mine, { tileSize: MODEL_TILE, name: 'quarryStones' })); // sunk in the scree, so no shadow of their own: the big ones keep theirs
  }
  const bigShapes = Array.from({ length: S.bigShapes }, (): THREE.Matrix4[] => []);
  plants.big.forEach(([x = NaN, z = NaN, size = NaN], k) => {
    const s = size * 1.7;
    const yaw = random() * TAU;
    const y = sunk(x, z, s * 0.8);
    fixedBox(x, y + s * 0.3, z, s * 0.4, s * 0.25, s * 0.4, yaw);
    bigShapes[k % S.bigShapes]?.push(matrixAt(x, y, z, yaw, s * 1.15, s * 0.8, s));
  });
  for (const [i, mine] of bigShapes.entries()) {
    if (mine.length) site.add(placeInNumbers({ geometry: rockGeometry(random, S.bigDetail, S.bigStoneShapes[i]), material }, mine, { tileSize: MODEL_TILE, castShadow: true, name: 'quarryBoulders' }));
  }
}

/**
 * Everything standing in and round the pit that isn't a plant or a stone: the fence, the container, the excavator, the plant, the drums and the dead
 * trees. Returns where the relics stand, for what grows round them (buildPitGrowth, buildFieldCover): `{ container, plant, excavator, drums,
 * pallet, deadTrees }`.
 */
function buildSite(c: BuildContext, quarry: Quarry, site: THREE.Group): PitRelics {
  const { heights, random, fixedBox } = c;
  const wear = streamFor('pitRelicWear'); // the years of standing (#1003), drawn apart from the pit's own stream so nothing it deals moves
  const relics: PitRelics = { container: null, plant: null, excavator: null, drums: [], pallet: null, deadTrees: [] };
  const things = new THREE.Group();
  const lit = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const dark = lit({ color: 0x252422, roughness: 0.9 });
  const groundY = (x: number, z: number): number => heights.heightAt(x, z);
  // Where everything stands is dealt in pitPlaces.ts, which the placement list deals too (#1229); each piece's materials are made where the deal
  // stops for them, as they draw from the same stream.
  const made: Partial<{
    wood: THREE.MeshStandardMaterial, fence: ReturnType<typeof wireFenceMaterials>, container: ReturnType<typeof buildContainer>, plant: ReturnType<typeof plantMaterials>,
    cabin: ReturnType<typeof cabinMaterials>, excavator: ReturnType<typeof excavatorMaterials>, debris: ReturnType<typeof debrisMaterials>,
  }> = {};
  const deal = pitSiteDeal(quarry, groundY, random, {
    site: () => {
      made.wood = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', [118, 98, 74]), roughness: 0.95 });
      // Two rusts drawn for nothing now (the fence is the kit's), their draws still taken so everything dealt after stands where it did.
      rustTexture(random);
      rustTexture(random, '#5b3a2a');
      made.fence = wireFenceMaterials(random);
    },
    container: () => (made.container = buildContainer(containerMaterials(random, wear), random)).nearSide,
    plant: () => void (made.plant = plantMaterials(random, wear)),
    cabin: () => void (made.cabin = cabinMaterials(random, wear)),
    excavator: () => void (made.excavator = excavatorMaterials(random, wear)),
    debris: () => void (made.debris = debrisMaterials(random, wear)),
  });
  const wood = needs(made.wood, 'the pit\'s timber');

  buildFence(things, quarry, deal, { mats: needs(made.fence, 'the pit fence\'s wire'), groundY, fixedBox, wood });

  // The steel container: the site's store, in the field a little off the gate, on sleepers, one door leaf ajar and the other padlocked.
  {
    const { at, turn, side } = deal.container;
    const { group, boxes } = needs(made.container, 'the pit\'s container');
    const y0 = settle(group, at, turn, 3, 1.2, groundY);
    things.add(group);
    placeBoxes(fixedBox, at, y0, turn, boxes);
    relics.container = { at, turn, side };
  }

  // The screening plant on its pad, where the pit was dealt it, its conveyor ending over the heap it was dealt with.
  const plant = deal.plant;
  if (plant) {
    const materials = needs(made.plant, 'the pit plant\'s materials');
    relics.plant = { site: plant, hardcore: materials.hardcore };
    const { group, boxes } = buildScreeningPlant(materials, {
      headX: plant.headX,
      headY: plant.headY,
      ground: (lx: number, lz: number): number => {
        const p = plantPoint(plant, lx, lz);
        return groundY(p.x, p.z) - plant.padTop;
      },
      side: plant.dig ? plant.dig.side : -1,
    });
    group.position.set(plant.x, plant.padTop, plant.z);
    group.rotation.y = plant.turn;
    things.add(group);
    placeBoxes(fixedBox, plant, plant.padTop, plant.turn, boxes);
    // The site cabin on the pad's other side from the generator and the excavator, by the conveyor, its door and steps facing out; or, failing
    // that, behind the hopper facing the pad.
    if (deal.cabin) {
      const { at, turn } = deal.cabin;
      const { group: cabin, boxes: cabinBoxes } = buildCabin(needs(made.cabin, 'the pit cabin\'s materials'));
      const y0 = settle(cabin, at, turn, 1.6, 1.0, groundY);
      things.add(cabin);
      placeBoxes(fixedBox, at, y0, turn, cabinBoxes);
    }
  }

  // The excavator: beside the plant's hopper with its bucket by the rim, if the plant has room for it, and if not on the floor where the first road
  // comes down (on its side away from the climb wall's foot), nose to the wall.
  {
    const { at, turn } = deal.excavator;
    const { group, boxes } = buildExcavator(needs(made.excavator, 'the excavator\'s materials'));
    const y0 = settle(group, at, turn, 1.9, 1.3, groundY) - 0.03;
    group.position.y = y0;
    things.add(group);
    placeBoxes(fixedBox, at, y0, turn, boxes);
    relics.excavator = { at, turn };
  }

  // Drums and tyres dumped by the pond with a pallet, none overlapping, and a drum and a tyre that have rolled off down the slope.
  {
    const pile = deal.debris;
    if (pile) {
      const mat = needs(made.debris, 'the pit\'s drums and tyres');
      const drums = mat.drums.map((): THREE.Matrix4[] => []);
      const tyres: THREE.Matrix4[] = [];
      const at = (x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
      const group = new THREE.Group();
      for (const pal of pile.pallets) {
        // The pallet (#1004): its deck boards across its bearers and resting on them, as one is built; which board is split, gone or sprung from
        // a stream of its own, so the pit's draws are as they were.
        const g = new Parts();
        addPallet(g, wood, streamFor('pitPallet'), dark);
        const m = g.build();
        m.name = 'pallet';
        m.position.set(pal.x, groundY(pal.x, pal.z) - 0.01, pal.z);
        m.rotation.y = pal.yaw;
        group.add(m);
        relics.pallet = { x: pal.x, z: pal.z, r: 0.75 };
      }
      for (const st of pile.stacks) {
        const y = groundY(st.x, st.z);
        const n = st.n;
        st.tyres.forEach((t, i) => tyres.push(at(st.x + t.jx, y + TYRE.width / 2 + i * TYRE.width, st.z + t.jz, 0, t.yaw, 0)));
        fixedBox(st.x, y + (n * TYRE.width) / 2, st.z, 0.33, (n * TYRE.width) / 2, 0.33);
      }
      for (const d of pile.drums) {
        const y = groundY(d.x, d.z);
        drums[d.i % drums.length]?.push(at(d.x, y + DRUM.height / 2, d.z, 0, d.yaw, 0));
        fixedBox(d.x, y + DRUM.height / 2, d.z, 0.28, DRUM.height / 2, 0.28);
        relics.drums.push({ x: d.x, z: d.z, r: DRUM.radius });
      }
      for (const d of pile.sideDrums) {
        const y = groundY(d.x, d.z);
        const yaw = d.yaw;
        drums[(d.i + 2) % drums.length]?.push(at(d.x, y + DRUM.radius, d.z, 0, yaw, Math.PI / 2));
        fixedBox(d.x, y + DRUM.radius, d.z, DRUM.height / 2, DRUM.radius, DRUM.radius, yaw);
        relics.drums.push({ x: d.x, z: d.z, r: 0.45 }); // on its side: the weeds stand clear of its length
      }
      for (const t of pile.tyres) tyres.push(at(t.x, groundY(t.x, t.z) + TYRE.width / 2, t.z, t.tilt, t.yaw, 0));
      // Rolled off: a drum on its side and a tyre on its edge, well clear of the rest.
      for (const d of pile.rolledDrums) {
        const yaw = d.yaw;
        drums[3]?.push(at(d.x, groundY(d.x, d.z) + DRUM.radius, d.z, 0, yaw, Math.PI / 2));
        fixedBox(d.x, groundY(d.x, d.z) + DRUM.radius, d.z, DRUM.height / 2, DRUM.radius, DRUM.radius, yaw);
      }
      for (const t of pile.rolledTyres) {
        const yaw = t.yaw;
        tyres.push(at(t.x, groundY(t.x, t.z) + TYRE.radius - 0.01, t.z, Math.PI / 2, yaw, 0));
        fixedBox(t.x, groundY(t.x, t.z) + TYRE.radius, t.z, TYRE.radius, TYRE.radius, TYRE.width / 2, yaw + Math.PI / 2);
      }
      const drumGeo = drumGeometry();
      drums.forEach((list, k) => {
        if (list.length) group.add(tiledInstances(drumGeo, mat.drums[k] ?? null, list, { castShadow: true, name: 'quarryDrums' }));
      });
      if (tyres.length) group.add(tiledInstances(tyreGeometry(), mat.tyre, tyres, { castShadow: true, name: 'quarryTyres' }));
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.receiveShadow = true;
      });
      things.add(group);
    }
  }

  // Dead trees leaning at the rim (#1004, built again in #1569: landmarkProps.ts `deadTreeGeometry`): a bleached trunk losing its bark, three tiers of
  // bare limbs, ivy at its foot and a fallen limb by it, each from a stream of their own. Where each stands, how it leans, how tall and its turn are drawn as they were.
  {
    const shape = streamFor('pitDeadTreeShapes');
    const bark = litFromAbove(plantMaterial()); // the plants' atlas, wood, bark and ivy together
    const spots = deal.deadTrees;
    const trees = new Parts();
    for (const p of spots) {
      const { lean, h } = p;
      const y = groundY(p.x, p.z);
      trees.add(bark, deadTreeGeometry(shape, { height: h, radius: 0.24, lean }), p.x, y - 0.05, p.z, 0, p.yaw, 0);
      fixedBox(p.x, y + 1.5, p.z, 0.25, 1.5, 0.25);
      relics.deadTrees.push({ x: p.x, z: p.z });
    }
    if (spots.length) {
      const g = trees.build();
      g.name = 'deadTrees';
      things.add(g);
    }
  }

  enableShadows(things);
  site.add(things);
  return relics;
}

/**
 * What has grown over the pit since it was left (#1003), into the set piece: from the pit's own deal (pitGrowth.js `pitGrowth`, listed in
 * farmPlacement.js) the grass, birch seedlings and buddleia on the heaps, the reeds, rushes and sedge round the pond and the weeds and broken lumps
 * at the plant; from where buildSite stood each relic, the grass and weeds through the excavator's tracks and the drums, and the container's
 * hardstanding with the birch through its sleepers. The plants are the nature kit's (kits/nature.ts) and the verge's, drawn in tiles with the draw distance.
 */
function buildPitGrowth(c: BuildContext, quarry: Quarry, site: THREE.Group, relics: PitRelics): THREE.Group {
  const { heights, drawDistance } = c;
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  const grow = streamFor('pitRelicGrowth');
  const g = pitGrowth(quarry);
  const group = new THREE.Group();
  group.name = 'pitGrowth';
  const material = snowPlant(plantMaterial()); // a blade that arches over is not a roof: read as one it went all white under thin snow
  const tint = (h: number, s: number, l: number): THREE.Color => new THREE.Color().setHSL(h, s, l);
  skipDraws(grow, OLD_VERGE_DRAWS); // where its weeds were made before they came from the kit (#1422)
  const pitWeeds = streamFor('pitWeeds');
  const kinds: Record<string, TiledKind> = {
    grass: { geo: tussockModel(grow, { height: 0.42, blades: 26 }), mat: material, colour: () => tint(0.17 + grow() * 0.05, 0.15 + grow() * 0.2, 0.7 + grow() * 0.2), list: [] },
    reeds: { geo: reedModel(grow, { height: 1.55, blades: 14, seeds: 0.5, dead: 2 }), mat: material, colour: () => tint(0.2 + grow() * 0.05, 0.1 + grow() * 0.15, 0.78 + grow() * 0.17), list: [] },
    rushes: { geo: rushModel(grow), mat: material, colour: () => tint(0.22, 0.1 + grow() * 0.15, 0.75 + grow() * 0.2), list: [] },
    sedge: { geo: sedgeModel(grow), mat: material, colour: () => tint(0.17 + grow() * 0.04, 0.15 + grow() * 0.2, 0.78 + grow() * 0.17), list: [] },
    birch: { geo: birchModel(grow, { height: 1, branches: 4 }), mat: material, colour: () => tint(0.2, 0.05 + grow() * 0.1, 0.85 + grow() * 0.15), list: [] },
    nettle: { geo: weedModel('nettle', pitWeeds), mat: weedMaterial('nettle'), list: [] },
    dock: { geo: weedModel('dock', pitWeeds), mat: weedMaterial('dock'), list: [] },
    parsley: { geo: weedModel('parsley', pitWeeds), mat: weedMaterial('parsley'), list: [] },
  };
  const put = (kind: string, x: number, y: number, z: number, yaw: number, s: number, sy = s): void => {
    const k = kinds[kind];
    if (!k) throw new TypeError(`No pit growth of kind '${kind}'`); // reading its list threw
    k.list.push(matrixAt(x, y, z, yaw, s, sy, s));
  };
  const plant = relics.plant?.site;
  const padY = (p: Growth): number => (p.onPad && plant ? plant.padTop - 0.01 : ground(p.x, p.z) - 0.02);
  for (const t of g.tufts) put('grass', t.x, ground(t.x, t.z) - 0.03, t.z, t.yaw, t.s ?? NaN);
  for (const b of g.seedlings) put('birch', b.x, ground(b.x, b.z) - 0.03, b.z, b.yaw, b.h ?? NaN);
  // The reeds keep a gap where the drums were dumped; on a farm whose pile lies off that gap, none stands inside a drum.
  const clearOfDrums = (p: XZ): boolean => relics.drums.every((d) => Math.hypot(p.x - d.x, p.z - d.z) > d.r + 0.3);
  const lists: Array<[string, Growth[]]> = [['reeds', g.reeds], ['rushes', g.rushes], ['sedge', g.sedge]];
  for (const [k, list] of lists) for (const p of list.filter(clearOfDrums)) put(k, p.x, ground(p.x, p.z) - 0.04, p.z, p.yaw, p.s ?? NaN, (p.s ?? NaN) * (0.85 + ((p.x * 7.3) % 0.3)));
  if (plant) for (const w of [...g.footings, ...g.padWeeds]) put(w.kind ?? 'grass', w.x, padY(w), w.z, w.yaw, w.s ?? NaN);
  if (relics.excavator) {
    const { at, turn } = relics.excavator;
    for (const w of excavatorGrowth(grow)) {
      const p = framePoint(at, turn, w.x, w.z);
      put(w.kind, p.x, ground(p.x, p.z) - 0.02, p.z, w.yaw, w.s);
    }
  }
  for (const w of drumWeeds(relics.drums, grow)) put(w.kind, w.x, ground(w.x, w.z) - 0.02, w.z, w.yaw, w.s);
  // The container's hardstanding: a drape of old concrete over the ground, broken back at its edges, a few lumps off it, weeds in its cracks, and the
  // birch come up between two of its sleepers, leaning out from the wall.
  const parts = new Parts();
  if (relics.container) {
    const { at, turn, side } = relics.container;
    const d = containerDressing(grow, side);
    const frame = {
      at: (u: number, v: number): XZ => framePoint(at, turn, u, v),
      toFrame: (x: number, z: number): { u: number, v: number } => {
        const dx = x - at.x;
        const dz = z - at.z;
        return { u: Math.cos(turn) * dx - Math.sin(turn) * dz, v: Math.sin(turn) * dx + Math.cos(turn) * dz };
      },
    };
    const slabMaterial = new THREE.MeshStandardMaterial({ map: concreteTexture(grow, 'hardstanding', { wear: grow }), roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const slab = new THREE.Mesh(drapeGeometry(d.rows, { frame, groundY: ground, lift: 0.04, cols: 10, uvOf: (u: number, v: number): [number, number] => [u / 4, v / 4], skirt: 0.1, endSkirt: true }), slabMaterial);
    slab.name = 'hardstanding';
    slab.receiveShadow = true;
    group.add(slab);
    for (const l of d.lumps) {
      const p = framePoint(at, turn, l.x, l.z);
      parts.add(slabMaterial, tarmacChunkGeometry(l.size, l.shape).scale(1, 2.5, 1), p.x, ground(p.x, p.z) - 0.02, p.z, 0.08, l.yaw, -0.06);
    }
    for (const w of d.weeds) {
      const p = framePoint(at, turn, w.x, w.z);
      put(w.kind, p.x, ground(p.x, p.z) + 0.02, p.z, w.yaw, w.s);
    }
    const s = d.sapling;
    const p = framePoint(at, turn, s.x, s.z);
    const sapling = new THREE.Mesh(birchModel(grow, { height: s.h, branches: 6, facing: side > 0 ? Math.PI / 2 : -Math.PI / 2 }), material);
    sapling.position.set(p.x, ground(p.x, p.z) - 0.04, p.z);
    sapling.rotation.y = turn;
    sapling.name = 'containerBirch';
    sapling.castShadow = true;
    group.add(sapling);
  }
  // The plant's pad: lumps of its hardcore broken off round its edge.
  const hardcore = relics.plant?.hardcore;
  if (plant && hardcore) for (const l of g.padLumps) parts.add(hardcore, tarmacChunkGeometry(l.size, l.shape).scale(1, 2.2, 1), l.x, ground(l.x, l.z) - 0.015, l.z, l.tip, l.yaw, l.tip * 0.5);
  // Buddleia low on the heaps.
  {
    const bp = new Parts();
    const bm = buddleiaMaterials();
    for (const b of g.buddleia) addBuddleia(bp, bm, b.x, ground(b.x, b.z) - 0.05, b.z, b.h ?? NaN, grow);
    if (g.buddleia.length) {
      const bush = bp.build({ castShadow: true });
      bush.name = 'pitBuddleia';
      group.add(bush);
    }
  }
  const built = parts.build({ castShadow: true });
  built.name = 'pitGrowthParts';
  group.add(built);
  for (const [name, k] of Object.entries(kinds)) {
    if (!k.list.length) continue;
    const colour = k.colour;
    const colors = colour ? k.list.map(() => colour()) : undefined;
    group.add(drawDistance.add(placeInNumbers({ geometry: k.geo, material: k.mat }, k.list, { colors, name: `pit-${name}`, tileSize: MODEL_TILE }), 'roughDistance'));
  }
  site.add(group);
  return group;
}

/**
 * The rough's ground cover (#1004), into the set piece: rough grass tussocks and thistles over the field (pitScrub.js `pitCover`, listed in
 * farmPlacement.js), and, round the relics buildSite stood in the field, brambles, nettles, grass and thistles thick about the container's
 * hardstanding, the dead trees' feet and the pallet (`relicScrub`). None of it solid; in tiles with the rough ground's draw distance.
 */
function buildFieldCover(c: BuildContext, quarry: Quarry, site: THREE.Group, relics: PitRelics, kit: PitKit): THREE.Group {
  const { heights, drawDistance } = c;
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  const random = streamFor('pitCoverDraw');
  const cover = pitCover(quarry);
  skipDraws(random, OLD_VERGE_DRAWS); // where its nettles were made before they came from the kit (#1422)
  const leaves = snowPlant(plantMaterial()); // as the pond's reeds and grass are
  const kinds: Record<string, TiledKind> = {
    tussock: { geo: tussockModel(random, { height: 0.7, blades: 9 }), mat: leaves, list: [], colour: () => new THREE.Color().setHSL(0.13 + random() * 0.06, 0.25 + random() * 0.2, 0.6 + random() * 0.2) },
    thistle: { geo: thistleModel(random, { height: 0.9 }), mat: leaves, list: [], colour: () => new THREE.Color().setHSL(0.22, 0.1 + random() * 0.1, 0.8 + random() * 0.15) },
    bramble: { geo: kit.bramble.geo, mat: kit.bramble.mat, list: [] },
    nettle: { geo: weedModel('nettle', streamFor('pitCoverWeeds')), mat: weedMaterial('nettle'), list: [] },
  };
  const put = (kind: string, p: { x: number, z: number, yaw: number, s: number }): void => {
    const k = kinds[kind];
    if (!k) throw new TypeError(`No pit cover of kind '${kind}'`); // reading its list threw
    k.list.push(matrixAt(p.x, ground(p.x, p.z) - 0.03, p.z, p.yaw, p.s, p.s * (0.85 + ((Math.abs(p.x) * 7.3) % 0.3)), p.s));
  };
  for (const p of cover.tussocks) put('tussock', p);
  for (const p of cover.thistles) put('thistle', p);
  // In the field what the scrub may take; on the floor by the pallet, anywhere dry and off the roads.
  const clearOfDrums = (x: number, z: number): boolean => relics.drums.every((d) => Math.hypot(x - d.x, z - d.z) > d.r + 0.15);
  const ok = (x: number, z: number): boolean => (quarry.inPit(x, z) ? quarry.waterAt(x, z) === 0 && quarry.roadNear(x, z).d > quarry.roadHalf + 0.6 && clearOfDrums(x, z) : scrubOk(quarry, x, z, 0.5));
  const near = relicScrub({ container: relics.container, trees: relics.deadTrees, pallet: relics.pallet }, ok);
  for (const p of near) put(p.kind ?? '', p);
  const group = new THREE.Group();
  group.name = 'pitCover';
  for (const [name, k] of Object.entries(kinds)) {
    if (!k.list.length) continue;
    const colour = k.colour;
    const colors = colour ? k.list.map(() => colour()) : undefined;
    group.add(drawDistance.add(placeInNumbers({ geometry: k.geo, material: k.mat }, k.list, { colors, name: `pit-${name}`, tileSize: MODEL_TILE }), 'roughDistance'));
  }
  site.add(group);
  return group;
}

/**
 * The lip and the walls' foot (#1004), into the set piece: roots hanging out of the topsoil just under the lip and trailing down the face, each laid to
 * the face's slope there, and the scree skirt's loose stones at the foot (pitScrub.js `pitLip`). Nothing solid, so the climb and the roads ride as they did.
 */
function buildLip(c: BuildContext, quarry: Quarry, plants: PitPlants, site: THREE.Group): THREE.Group {
  const { heights, drawDistance } = c;
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  const random = streamFor('pitLipDraw');
  const { roots, scree } = pitLip(quarry);
  const group = new THREE.Group();
  group.name = 'pitLip';
  const shapes = [rootTangleModel(random, { roots: 6, length: 1.1, steps: 2 })];
  const lists: THREE.Matrix4[][] = [[]];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const r of roots) {
    const dx = Math.sin(r.yaw);
    const dz = Math.cos(r.yaw);
    const y = ground(r.x, r.z);
    const slope = Math.atan2(y - ground(r.x + dx * 0.8, r.z + dz * 0.8), 0.8); // how steeply the face falls away into the pit
    q.setFromEuler(e.set(slope, r.yaw, 0, 'YXZ'));
    lists[0]?.push(new THREE.Matrix4().compose(new THREE.Vector3(r.x, y + 0.012, r.z), q, new THREE.Vector3(r.s * (0.8 + random() * 0.4), r.s, r.s)));
  }
  const leaves = plantMaterial();
  lists.forEach((m, i) => {
    const shape = shapes[i];
    if (shape && m.length) group.add(drawDistance.add(placeInNumbers({ geometry: shape, material: leaves }, m, { tileSize: MODEL_TILE, name: 'pit-roots' }), 'roughDistance'));
  });
  // The scree's loose stones, and with them the flints turned up in the rough (quarryPlants' `stones`): small, so a light shape and the rough's draw distance.
  const stones = scree.map((p) => matrixAt(p.x, ground(p.x, p.z) - p.s * 0.25, p.z, p.yaw, p.s * (1.1 + (p.shape ?? NaN) * 0.5), p.s * (0.6 + (p.shape ?? NaN) * 0.3), p.s));
  for (const [x = NaN, z = NaN, size = NaN] of plants.stones) stones.push(matrixAt(x, ground(x, z) - size * 0.3, z, random() * TAU, size * (1.1 + random() * 0.4), size * (0.55 + random() * 0.3), size));
  if (stones.length) group.add(drawDistance.add(placeInNumbers({ geometry: rockGeometry(random, 0), material: rockMaterial() }, stones, { tileSize: MODEL_TILE, name: 'pit-scree' }), 'roughDistance'));
  site.add(group);
  return group;
}

/**
 * The tree line between the arable and the pit (#1004, pitScrub.js `pitTreeLine`): hawthorns inside the fence along the sides that face arable, with
 * ash and oak standards among them. Handed to the farm's scatter (scatter.ts) with the other builders' trees, so each tile is one batch a model and
 * the far ones are the far versions (treeFar.ts `farTree`: the bark simplified, a quarter of the leaf cards grown to fill): the line is what you see of the pit from across the arable. The standards'
 * trunks are solid.
 */
function buildPitTreeLine(c: BuildContext, quarry: Quarry, kit: PitKit): ReturnType<typeof pitTreeLine> {
  const { layout, fields, heights, physics, RAPIER, anchors, scatter, models } = c;
  if (!scatter) return [];
  const line = pitTreeLine(quarry, layout.boundaries, fields.kinds);
  const haws = kit.hawthorns.map((): THREE.Matrix4[] => []);
  const ash: THREE.Matrix4[] = [];
  const oaks: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  for (const t of line) {
    const y = heights.heightAt(t.x, t.z);
    if (t.kind === 'hawthorn') haws[hawthornShapeAt(t.x, t.z, haws.length)]?.push(matrixAt(t.x, y - 0.15, t.z, t.yaw, t.s));
    else if (t.kind === 'ash') ash.push(matrixAt(t.x, y - 0.1, t.z, t.yaw, t.s));
    else oaks[0].push(matrixAt(t.x, y - 0.15, t.z, t.yaw, t.s * 1.1)); // one oak model, so the line's tiles hold one more batch, not two, from across the farm
    if (t.kind === 'hawthorn') continue;
    const r = (t.kind === 'ash' ? 0.38 : 0.32 * 1.1) * t.s;
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5, r).setTranslation(t.x, y + 2.5, t.z));
    anchors.push({ x: t.x, y, z: t.z, r });
  }
  haws.forEach((list, i) => { const h = kit.hawthorns[i]; if (h) scatter.add(h, list, { far: farSprayTree }); });
  scatter.add(kit.ash, ash, { far: farCrownTree });
  scatter.oaks(models, oaks);
  return line;
}

/**
 * Posts every few metres round the lip, leaning, some gone, with three strands of barbed wire between those that are left (some sagging to the ground), and
 * the signs. Made from the same posts and wire as the field's boundary (kits/fencing.ts), and solid along every span that has its wire: a low collider, open
 * where the road comes in and the climb goes over the lip, as the fence is.
 */
function buildFence(
  site: THREE.Group, quarry: Quarry, deal: PitSiteDeal,
  { mats, wood, groundY, fixedBox }: { mats: ReturnType<typeof wireFenceMaterials>, wood: THREE.Material, groundY: GroundY, fixedBox: FixedBox },
): void {
  const parts = new Parts();
  for (const po of deal.posts) { // open where the road comes in and where the climb goes over the lip (pitPlaces.ts)
    if (po.gone) continue;
    addPost(parts, mats, po.x, groundY(po.x, po.z), po.z, { height: po.h, lean: po.lean, lean2: po.lean2, yaw: po.a });
  }
  for (const { a, b, slack, sags } of deal.spans) { // each between two posts still standing, no more than 9 m apart
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const ya = groundY(a.x, a.z);
    const yb = groundY(b.x, b.z);
    let k = 0;
    addSpan(parts, mats, [a.x, ya, a.z], [b.x, yb, b.z], () => sags[k++] ?? NaN, slack); // each strand's sag as it was dealt
    fixedBox((a.x + b.x) / 2, (ya + yb) / 2 + 0.45, (a.z + b.z) / 2, d / 2, 0.45, FENCE_SPAN_HALF, Math.atan2(-(b.z - a.z), b.x - a.x));
  }
  const fence = parts.build({ castShadow: false });
  fence.name = 'quarryFence';
  site.add(fence);

  // The signs: where the road comes in and over the pond, each on a post of its own, leaning a little. The third, a private sign in American wording on the
  // far side, went with the lane entrance's signs (#1002); its two draws are still taken (pitPlaces.ts), so everything dealt after it in the pit stands where it did.
  const weathering = streamFor('quarrySigns'); // the signs' own, so the pit's stream deals what it did
  const signs = [dangerSignTexture(weathering, 'board', 'DANGER', ['UNSTABLE FACES', 'KEEP OUT']), dangerSignTexture(weathering, 'board', 'DANGER', ['DEEP WATER', 'NO SWIMMING'])];
  signs.forEach((tex, i) => {
    const { x = NaN, z = NaN, turn = NaN, tilt = NaN } = deal.signs[i] ?? {}; // where the deal stood it, which the placement list has
    const p = { x, z };
    const y = groundY(p.x, p.z);
    const g = buildSign(tex, wood);
    g.position.set(p.x, y - 0.1, p.z);
    g.rotation.set(0, Math.atan2(quarry.pit.x - p.x, quarry.pit.z - p.z) + Math.PI + (turn - 0.5) * 0.4, (tilt - 0.5) * 0.12); // facing out from the pit
    site.add(g);
  });
}

/**
 * The Old Pit's lane entrance on the new farm (#1002), the way the lorries came in, now shut for good: the lane gate dressed (two galvanised leaves gone
 * dull on precast concrete posts, chained and padlocked, with #685's collider as it was), the splayed bellmouth of broken tarmac into hardcore with its
 * ruts and puddles and the chippings washed onto the lane, two concrete blocks, a rusty height barrier with reflective bands, the faded operator's board
 * and a newer plate on the gate, weeds and buddleia along the fence, a remnant hedge either side with litter caught in it. Where each stands is
 * pitEntrance.js `entrancePlan`. One set piece, `pitEntrance` (farDetail.ts), and the hedge on its own. Null on a farm with no lane gate.
 * Returns the group; `userData.setWet(wet)` fills the ruts' puddles with the ground's wetness, as the yard's.
 */
export function buildPitEntrance(c: BuildContext): THREE.Group | null {
  const { scene, layout, heights, fixedBox, random, models } = c;
  const gate = laneGateOf(layout.quarry?.gates);
  if (!gate) return null;
  const net = roadNetwork(layout);
  const reach = laneReach(gate, (x, z) => net.onRoad('lane', x, z));
  const plan = entrancePlan(gate, reach);
  const f = plan.frame;
  const ground = (x: number, z: number): number => heights.heightAt(x, z);
  const mats = entranceMaterials(random);
  const parts = new Parts();
  const group = new THREE.Group();
  group.name = 'pitEntrance';
  /** A matrix that sets parts built in a local frame (x along the gate, z out to the lane) at (x, y, z), turned `turn` more. */
  const frameAt = (x: number, y: number, z: number, turn = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.yaw + turn), new THREE.Vector3(1, 1, 1));

  // The gate: its leaves hung on the posts, the chain and padlock round the closing stiles, the newer plate wired to one leaf. Built in the gate's frame.
  const gy = ground(gate.x, gate.z);
  const gp = new Parts();
  const postFace = plan.postV - ENTRANCE.postW / 2;
  for (const lf of plan.leaves) {
    addPieces(gp, { steel: mats.galv }, gateLeafPieces('yard', lf.length), lf.hinge, 0, 0, lf.side > 0 ? Math.PI : 0);
    addHinges(gp, mats, lf.side * postFace, lf.side * (plan.gateW / 2 - 0.03), [0.26, 1.1]);
  }
  addChainAndLock(gp, mats, 0.92, 2 * (plan.gateW / 2 - plan.leaves[0].length + 0.03));
  {
    const P = plan.plate;
    const py = P.y + P.h / 2;
    const face = new THREE.MeshStandardMaterial({ map: privatePlateTexture(random, SIGN_WORDS.plate), roughness: 0.6 });
    gp.add(mats.galv, new THREE.BoxGeometry(P.w, P.h, 0.005), P.v, py, 0.036);
    gp.add(face, new THREE.PlaneGeometry(P.w - 0.01, P.h - 0.01), P.v, py, 0.0425); // 4 mm proud of the board, so the two never fight
    for (const [dx, ry] of [[-P.w / 2 + 0.04, 0.57], [P.w / 2 - 0.04, 0.57], [-P.w / 2 + 0.04, 0.95], [P.w / 2 - 0.04, 0.95]]) {
      gp.add(mats.dark, new THREE.TorusGeometry(0.03, 0.0025, 4, 10), P.v + dx, ry, 0.012, 0, Math.PI / 2, 0); // a wire tie round the rail
    }
  }
  parts.merge(gp, frameAt(gate.x, gy, gate.z));
  const postMats: GateMaterials = { ...mats };
  for (const p of plan.posts) {
    const pieces = gatePostPieces('precast', { w: ENTRANCE.postW, h: ENTRANCE.postH, sink: ENTRANCE.postSink });
    // The earth trodden round its foot is made flat and 4.5 cm proud, and the ground falls 1 in 10 here: as made it stood out of it as brown slabs. So it
    // follows the ground, 1.5 cm proud of it, and goes under the hardcore; and is no wider than three quarters
    // of it, as its edge stood clear on the grass side as a hard brown wedge (#1569).
    for (const { geo } of pieces.filter((piece) => piece.role === 'earth')) layOnGround(geo.scale(0.75, 1, 0.75).translate(0, -0.03, 0), p, f.yaw, ground);
    addPieces(parts, postMats, pieces, p.x, ground(p.x, p.z), p.z, f.yaw);
  }
  // #685's collider, as it was: the gate shut and solid for good.
  fixedBox(gate.x, gy + 0.8, gate.z, 0.2, 0.9, plan.gateW / 2 + 0.3, f.yaw - Math.PI / 2);

  // The blocks, each on the lowest ground under it so neither end floats, and solid.
  for (const b of plan.blocks) {
    const turn = f.yaw + b.turn;
    const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [b.x + Math.cos(turn) * sx * 0.8 + Math.sin(turn) * sz * 0.4, b.z - Math.sin(turn) * sx * 0.8 + Math.cos(turn) * sz * 0.4]));
    const y = Math.min(...corners.map(([x, z]) => ground(x, z)));
    addConcreteBlock(parts, mats, b.x, y, b.z, turn, 0.02);
    fixedBox(b.x, y + 0.36, b.z, 0.8, 0.4, 0.4, turn);
  }

  // The height barrier across the way, its posts solid.
  {
    const B = plan.barrier;
    const mid = f.at(B.u, 0);
    const base = ground(mid.x, mid.z);
    const [l, r] = B.posts;
    const bp = new Parts();
    const { beamY } = addHeightBarrier(bp, mats, B.span, ground(l.x, l.z) - base, ground(r.x, r.z) - base, { clear: ENTRANCE.barrier.clear, post: ENTRANCE.barrier.post, beam: ENTRANCE.barrier.beam });
    parts.merge(bp, frameAt(mid.x, base, mid.z));
    for (const p of B.posts) fixedBox(p.x, ground(p.x, p.z) + 1.2, p.z, ENTRANCE.barrier.post / 2 + 0.01, 1.2, ENTRANCE.barrier.post / 2 + 0.01, f.yaw);
    // The beam is solid too, at its height, so nothing taller than the 2.1 m it allows drives under it.
    const front = f.at(B.u + ENTRANCE.barrier.post / 2 + 0.065, 0);
    fixedBox(front.x, base + beamY, front.z, B.span + 0.1, ENTRANCE.barrier.beam / 2, 0.06, f.yaw);
  }

  // The operator's board, faded, on its two posts facing the lane.
  {
    const S = plan.sign;
    const base = ground(S.x, S.z);
    const [a, b] = S.posts;
    const face = new THREE.MeshStandardMaterial({ map: worksSignTexture(random, SIGN_WORDS.operator, SIGN_WORDS.board), roughness: 0.75 });
    const sp = new Parts();
    addSignBoard(sp, mats, face, ENTRANCE.sign, ground(a.x, a.z) - base, ground(b.x, b.z) - base);
    parts.merge(sp, frameAt(S.x, base, S.z, S.turn));
    for (const p of S.posts) fixedBox(p.x, ground(p.x, p.z) + 1, p.z, 0.04, 1, 0.04, f.yaw);
  }

  // The bellmouth: a drape over the ground, its ruts lower, the painting from the plan; loose lumps of tarmac at its break; and the puddles in the ruts.
  // It is laid over the ground as drawn (a 1 m grid of the ground's heights, groundTiles.js), not between its samples, or the drawn ground's facets
  // would come up through it where the lane's shoulder curves: the higher of the two at each point.
  const drawn = (x: number, z: number): number => {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const fx = x - x0;
    const fz = z - z0;
    const a = ground(x0, z0) * (1 - fx) + ground(x0 + 1, z0) * fx;
    const b = ground(x0, z0 + 1) * (1 - fx) + ground(x0 + 1, z0 + 1) * fx;
    return Math.max(ground(x, z), a * (1 - fz) + b * fz);
  };
  const dip = (u: number, v: number): number => rutDip(v) * (1 - 0.5 * tarmacAt(u, v, reach)) * (1 - intoRoad(u)) + hardcoreSink(u, v); // (the haul road's ruts are its paint)
  const surface = (u: number, v: number): number => {
    const p = f.at(u, v);
    return drawn(p.x, p.z) + 0.05 - dip(u, v);
  };
  {
    const geo = drapeGeometry(plan.bellmouth.rows, { frame: f, groundY: drawn, lift: 0.05, dip, cols: 28, uvOf: (u: number, v: number) => bellmouthUv(u, v, reach), skirt: 0.25 }); // its skirt from under where the hardcore goes down inside the gate
    const shows: number[] = [];
    const at = geo.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const p = f.toFrame(at.getX(i), at.getZ(i));
      shows.push(1, 1, 1, hardcoreShows(p.u, p.v));
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(shows, 4));
    const material = new THREE.MeshStandardMaterial({ map: bellmouthTexture(random, plan), vertexColors: true, transparent: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); // drawn over the ground it lies on, a little way off
    const drape = new THREE.Mesh(geo, material);
    drape.name = 'bellmouth';
    drape.renderOrder = -1; // see-through only where it feathers into the haul road: before the puddles on it, and any smoke or rain over it
    drape.receiveShadow = true;
    group.add(drape);
    const tarmac = new THREE.MeshStandardMaterial({ map: tarmacTexture(random), roughness: 0.85 });
    for (const k of plan.chunks) parts.add(tarmac, tarmacChunkGeometry(k.size, k.shape), k.x, surface(k.u, k.v) - 0.012, k.z, k.tilt, k.yaw, k.tilt * 0.5);
  }
  const water = new THREE.MeshStandardMaterial({ color: 0x353a3f, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0, depthWrite: false });
  const puddles = (() => {
    const pos: number[] = [];
    for (const p of plan.puddles) {
      const n = 18;
      const ring = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        const u = p.u + (Math.sin(a) * p.len) / 2;
        const v = p.v + (Math.cos(a) * p.w) / 2;
        const q = f.at(u, v);
        return [q.x, surface(u, v) + 0.012, q.z];
      });
      const mid = f.at(p.u, p.v);
      const c0 = [mid.x, surface(p.u, p.v) + 0.012, mid.z];
      for (let i = 0; i < n; i++) pos.push(...c0, ...(ring[(i + 1) % n] ?? []), ...(ring[i] ?? []));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, water);
    mesh.name = 'pitEntrancePuddles';
    mesh.visible = false;
    mesh.receiveShadow = true;
    mesh.userData.keepFar = true;
    return mesh;
  })();
  group.add(puddles);

  // Chippings washed out of the hardcore onto the lane's near half: on its tarmac (its lift and camber) or on the bellmouth. Nothing to ride into.
  {
    const lane = net.road('lane');
    const crown = lane?.camber ? { height: lane.camber, half: lane.halfWidth } : null;
    const matrices = plan.gravel.map((g) => {
      const y = g.onLane ? ground(g.x, g.z) + (lane?.lift ?? 0.076) + (crown ? crownAt(crown, crown.half - (g.u - reach)) : 0) : surface(g.u, g.v);
      return matrixAt(g.x, y + g.size * 0.2, g.z, g.yaw, g.size, g.size * 0.45, g.size * 0.8);
    });
    const chips = placeInNumbers({ geometry: chippingGeometry(), material: paletteMaterial('stone', { colour: 0xa79f8c }) }, matrices, { name: 'pitEntranceChippings' }); // stone, from the palette (#1422)
    group.add(chips);
  }

  // Buddleia along the fence, and the weeds along it, round the posts, the blocks and the barrier, and at the hedge's foot.
  {
    const bp = new Parts();
    const bm = buddleiaMaterials();
    for (const b of plan.buddleia) addBuddleia(bp, bm, b.x, ground(b.x, b.z) - 0.05, b.z, b.h, random);
    const bush = bp.build({ castShadow: true });
    bush.name = 'buddleia';
    group.add(bush);
    skipDraws(random, OLD_VERGE_DRAWS); // where its weeds were made before they came from the kit (#1422)
    for (const [kind, geometry] of weedModels(streamFor('pitEntranceWeeds'), ['parsley', 'nettle', 'dock'])) {
      const matrices = plan.weeds.filter((w) => w.kind === kind).map((w) => matrixAt(w.x, ground(w.x, w.z) - 0.02, w.z, w.yaw, w.scale ?? NaN));
      if (matrices.length) group.add(placeInNumbers({ geometry, material: weedMaterial(kind) }, matrices, { name: `pitEntrance-${kind}`, receiveShadow: false }));
    }
  }

  skipDraws(random, 1); // the litter's old label took one, before its page had a stream of its own (#1568)
  const litter = new THREE.Group(); // stood once the hedge is, as some of it is caught in that
  litter.name = 'litter';
  group.add(litter);

  const built = parts.build({ castShadow: true });
  built.name = 'pitEntranceParts';
  group.add(built);
  group.userData.setWet = (wet: number): void => {
    const o = standingWater(wet);
    water.opacity = o;
    puddles.visible = o > 0.01;
  };
  group.userData.plan = plan;
  scene.add(group);

  // The remnant hedge either side of the bellmouth, as the farm's hedges are drawn and as solid: leafy blocks near and plain strips far, swapped by
  // distance with the rest (`userData.hedgeSwap`, props.ts `hedgeSwaps`), so it stays in the lane's view without costing its leaves from across the farm.
  if (models?.hedge) {
    const hedgeSize = modelBounds(models.hedge.scene).getSize(new THREE.Vector3());
    const blockReach = leafReach(models.hedge.scene, hedgeSize);
    const H = layout.hedgeHeight;
    const matrices: THREE.Matrix4[] = [];
    const farPieces: Parameters<typeof buildFarHedges>[0] = [];
    for (const lay of entranceHedges(plan, { T: layout.hedgeThickness, H, heightAt: ground, blockReach })) {
      const blocks: Array<{ s: number, x: number, z: number, top: number, width: number }> = [];
      for (const b of lay.blocks) {
        matrices.push(matrixAt(b.x, b.y, b.z, b.spin, b.width / hedgeSize.x, (H / hedgeSize.y) * b.tall, b.width / hedgeSize.z));
        blocks.push({ s: b.s, x: b.x, z: b.z, top: b.y + H * b.tall * FAR_HEDGE_TOP, width: b.width * FAR_HEDGE_WIDTH });
      }
      blocks.forEach((b, i) => {
        const a = lay.pointAt(i ? (blocks[i - 1].s + b.s) / 2 : b.s - FAR_HEDGE_END);
        const e = lay.pointAt(i < blocks.length - 1 ? (blocks[i + 1].s + b.s) / 2 : b.s + FAR_HEDGE_END);
        const len = Math.hypot(e.x - a.x, e.z - a.z) || 1;
        farPieces.push({
          x: b.x, z: b.z, cx: (a.x + e.x) / 2, cz: (a.z + e.z) / 2, along: [(e.x - a.x) / len, (e.z - a.z) / len], length: len, width: b.width, top: b.top,
          gap: i === 0, kind: 'hedge', groundA: ground(a.x, a.z), groundB: ground(e.x, e.z),
        });
      });
      for (const k of lay.colliders) fixedBox(k.x, k.y, k.z, k.hx, k.hy, k.hz, k.turn);
    }
    if (matrices.length) {
      const hedge = instanceModel(models.hedge.scene, matrices, { castShadow: false });
      hedge.name = 'pitEntranceHedge';
      const far = buildFarHedges(farPieces, { tint: leafTint(models.hedge.scene), name: 'pitEntranceHedgeFar' });
      scene.add(hedge, far);
      group.userData.hedge = hedge;
      group.userData.hedgeSwap = new HedgeSwap(hedge, far);
    }
  }
  standLitter(litter, plan, ground, group.userData.hedge ?? null); // in the hedge as it is built, at the fence's foot and on the verge
  return group;
}
