// What is left out far away: whole set pieces beyond a distance from their nearest edge, the barn's loose props beyond a short one, and for
// each vehicle its small parts (bolts, cables, decals, brake bits, the trim inside a car) and then its shadow. Close up nothing changes. See docs/decisions/performance.md,
// "Draw less far away (#365)", and any small mesh whose size on the screen has shrunk to a speck ("Parts too small to see (#451)"). The distances
// are in the graphics params (src/core/graphics.ts).

import * as THREE from 'three';
import { distanceToTile, type TileBounds } from './tiles.ts';
import { drawFull } from './farVersion.ts';
import { StaticMerge } from './staticMerge.ts';
import { StandingVehicles } from './standStill.ts';
import { FarStrips, FarInstances, PIECE_BATCH_TILE, type FarSwap } from './farBatch.ts';
import { meshMaterials } from './assets.ts';
import type { GraphicsParams } from '../core/graphics.ts';

/** Where you are, as the far detail measures from it. */
interface Here { x: number, y?: number, z: number }
/** A swap of far versions by distance (hedgeFar.ts, treeFar.ts), which the far batches draw. */
export interface DistanceSwap extends FarSwap { update(position: Here, distance: number, fresh?: boolean): void }
/** A vehicle's state: its level, and the parts it hid and the shadows it stopped at that level. */
interface VehicleState { level: number, small: THREE.Object3D[], shadows: THREE.Object3D[], tarp: THREE.Object3D | null }
/** A small mesh and whether it is left out now. */
interface Part { mesh: THREE.Mesh, off: boolean }
/** A scene child's small meshes, and how many looks since they were found. */
interface Specks { parts: Part[], age: number }
/** An object's ground bounds, or for one that moves its reach from its own middle. */
type Kept = TileBounds | { reach: number };

/**
 * A piece whose far shapes are also the tail of another's far version, on its `userData.farShare` (the garage's in the village's, #1518): from far off, where both
 * are far, the two are one call. `piece` is the other, and its far mesh's vertices from `from` on are this one's. While it is `lit`, after dark, its `glow` is drawn as well.
 */
export interface FarShare { piece: THREE.Object3D, mesh: THREE.Mesh, from: number, glow: THREE.Mesh, lit: boolean }

/** Whether a material glows: one that does shows from a long way off. */
const glows = (m: THREE.Material | undefined): boolean =>
  !!m && 'emissive' in m && m.emissive instanceof THREE.Color && m.emissive.getHex() !== 0 && 'emissiveIntensity' in m && typeof m.emissiveIntensity === 'number' &&
  m.emissiveIntensity > 0;

/** A geometry's bounding sphere, worked out if it has none. */
function sphereOf(geo: THREE.BufferGeometry): THREE.Sphere {
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingSphere) throw new TypeError('a geometry with no bounding sphere'); // (computing it always makes one)
  return geo.boundingSphere;
}

/** A graphics param's name, from a set piece's `userData.fullDistanceKey`. */
const isParam = (params: GraphicsParams, key: unknown): key is keyof GraphicsParams => typeof key === 'string' && key in params;

/** Scene children that are vehicles (and trailers, the sprayer): they lose small parts and then their shadow with distance. */
export const VEHICLE_NAMES = ['quad', 'trailer', 'tipTrailer', 'sprayer', 'harrows', 'transporter']; // the transporter: the vehicle mover's pickup and trailer (#1345)
/** The barn's fixtures, drawn only within `barnPropsDistance`: the boards-and-racks clutter inside it that cannot be seen from outside. Never
 * anything standing outside the barn (the fuel tanks and the generator stand outside its walls, and vanished at 15 m: #402);
 * tests/farDetail.test.js checks each one with a place in the layout is inside the barn. */
export const BARN_PROP_NAMES = ['tyreRack', 'sparesRack', 'batteryCharger', 'helmetHooks', 'wallClock', 'barn-desk', 'jumperRack', 'snackTin', 'axle-stand', 'trolley-jack', 'keyBoard', 'bottleShelf', 'toolBoard', 'benchTop', 'scrapBin'];
/**
 * Whole set pieces, drawn only within `setPieceDistance` of their nearest edge. The village, its approach, its garage and the neighbour's farm have a cheap far version
 * (`userData.farVersion`, world/farVersion.ts) instead: always drawn, and swapped for the full one within `fullDistance`.
 */
export const SET_PIECE_NAMES = ['village', 'villageApproach', 'villageGarage', 'laneBridge', 'brookPipe', 'neighbourFarm', 'neighbourLand', 'neighbourStock', 'backLane', 'brushwood', 'logs', 'trailMarkers', 'coneCourse', 'climbCones', 'riverside', 'brookFence', 'lineUpSleepers', 'quarrySite', 'pitFence', 'pitFlags', 'pitEntrance', 'shepherdsHut', 'rolling-road-trailer',
  // The field landmarks (#815): the trees have a far version, so they stay in sight from the gates; the others go beyond `setPieceDistance`.
  'loneOak', 'oldGateposts', 'deadElm', 'farPond', 'castRoller', 'loneAsh', 'brookAlders', 'bigOaks', 'pollardOak',
  // Hollow Wood's veteran oak and the woodpile's lean-to and block (#683).
  'veteranOak', 'logYardScenery',
  // The drive's cattle grid with its sign and wings, and the reflector posts at the lane end (#568).
  'cattleGrid', 'driveReflectors',
  // The farmstead's garden wall and the rail along Home Ground (#682).
  'gardenWall', 'homeRails',
  // The yard's steel gates, its furniture and the stackyard's bales and spike (#817).
  'yardGates', 'yardFurniture', 'stackyardKit', 'yardLights', 'weatherVane',
  // The A-road's junctions and the lane's cottages and fittings (#687).
  'junctions', 'laneCottages',
  // The farm bridge where the stone track crosses the river's head (#689).
  'farmBridge',
  // The Moor's stile, pillar, cairn, grids, gates, signs and spring (#713); its wall, plants and rocks are tiled and have their own far version or draw distance.
  'moor'];

/**
 * The barn's and the yard's fixtures, merged like the vehicles (#1041): once the vehicles were, they were the yard's biggest share of calls, about 450 drawn and
 * 350 shadows. Never anything you pick up and carry (a jerry can, the notebook, the toolbox), which leaves the scene while it is held.
 */
export const STILL_FIXTURES = [...BARN_PROP_NAMES, 'fuelTank', 'generator', 'hoseReel', 'bell', 'yardLights', 'yardFurniture', 'tin-set', 'weatherVane', 'job-board'];
/** Scene children whose still meshes are merged by material (`staticMerge.ts`, #816): the vehicles, the barn, the farm animals' pens and huts and the fixtures. */
export const MERGED_NAMES = [...VEHICLE_NAMES, 'barn', 'farmAnimals', 'inspection-pit', ...STILL_FIXTURES]; // the pit's cover ('pit-cover', #329) is left out on purpose: it moves as it winds, and is small and inside the barn // the pit never moves, and is not hidden by distance: with its plug gone and the ground cut it would leave a hole in the floor
const MERGED = new Set(MERGED_NAMES); // (`stir`, asked each frame a vehicle is touched)
const MERGE_NEAR = 15; // m: a vehicle or the barn this close to you is looked at for changes every quarter second
const MERGE_FAR_EVERY = 2; // s between looks at one further off, about
const MERGES_A_LOOK = 1; // roots merged again in one look at the scene, so a crowd of vehicles that all stop at once is not all done in one frame

const SMALL = 0.15; // m: a part with a bounding sphere smaller than this is a small part
const SMALL_THING = 0.5; // m: a loose thing no more than this from its middle to its furthest corner (a toolbox, a jerry can, a manual) is small as a whole (#1765)
// The animals that walk about on their own are never small things: a cat crossing open ground keeps its shadow however far off it is.
const CREATURES = ['cat', 'dog', 'rabbits', 'pheasants', 'flock', 'farmAnimals', 'farmBirds'];
const WALKERS = ['cat', 'dog', 'rabbits', 'pheasants', 'flock', 'farmBirds', 'characterRoot']; // and people: worked out every frame, as nearly all of each moves in it
const MARGIN = 5; // m: a vehicle crossing a distance has to come this far back before it changes again, so it doesn't flicker on the line
const FULL_MARGIN = 10; // m: the full version of a set piece holds this far past `fullDistance` once drawn, so the swap doesn't flicker on the line
const EVERY = 0.25; // s between looks at the scene
const SPECK_MARGIN = 1.25; // a part left out for its size comes back at this multiple of the size it went at, so it doesn't flicker on the line
const PARTS_MAX = 1.5; // m: a mesh with a bigger bounding sphere than this is never a speck (it would be under 1 point only past 1 km)
const REFIND = 20; // ticks between searches of a scene child for its small parts (a part fitted or taken off since)
/** Left-out parts are moved to this layer, which the camera does not draw (nor the sun's shadow pass): nothing else in the game uses layers or
 * is told about it, so a part it toggles with `visible` (a bowl, a tarp, a halo) is not fought over. */
export const SPECK_LAYER = 1;
const SPECK_MASK = 1 << SPECK_LAYER;

/** 0 near, 1 beyond the detail distance, 2 beyond the shadow distance; `was` gives the margin. A distance of 0 switches that level off. */
export function detailLevel(distance: number, params: Pick<GraphicsParams, 'shadowDistance' | 'vehicleDetailDistance'>, was = 0): number {
  const past = (d: number, level: number): boolean => d > 0 && distance > (was >= level ? d - MARGIN : d);
  return past(params.shadowDistance, 2) ? 2 : past(params.vehicleDetailDistance, 1) ? 1 : 0;
}

/**
 * Every object of `o` that is its own, as `traverse` would visit them, but not into anyone riding on it (a girl seated or driving, her root marked
 * `userData.rider`): her eyes and hands are as small as a vehicle's bolts, and hidden with them stayed hidden once she got off far from you (#1682).
 */
export function eachOwnPart(o: THREE.Object3D, fn: (o: THREE.Object3D) => void): void {
  if (o.userData.rider) return;
  fn(o);
  for (const c of o.children) eachOwnPart(c, fn);
}

/** Whether a part is small enough to leave out far away: not a light's lens or anything that glows, which show from a long way off. */
export function isSmallPart(mesh: THREE.Object3D): boolean {
  if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.SkinnedMesh || mesh.name === 'lens' || mesh.userData.keepFar) return false;
  const geo = mesh.geometry;
  if (!geo) return false;
  if (!(sphereOf(geo).radius < SMALL)) return false;
  for (const m of meshMaterials(mesh)) if (glows(m)) return false;
  return true;
}

/** Whether `o` (a scene child) is a small thing as a whole: its meshes all within `SMALL_THING` of the middle of their bounds. */
export function isSmallThing(o: THREE.Object3D): boolean {
  if (o instanceof THREE.InstancedMesh || CREATURES.includes(o.name)) return false;
  o.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh) || !m.geometry) return;
    box.union(boxOf(m.geometry).clone().applyMatrix4(m.matrixWorld));
  });
  return !box.isEmpty() && box.getSize(new THREE.Vector3()).length() / 2 <= SMALL_THING;
}

/**
 * A hidden piece's matrices are not worked out every frame: the village and the neighbour's farm alone are over 2,000 objects, each composed and
 * multiplied by the renderer whether drawn or not (about 0.5 ms a frame, #442). They catch up in the frame the piece is shown. Anything that asks
 * for a hidden object's world position (`getWorldPosition`, `Box3.setFromObject`) updates its own chain, so only a direct read of a `matrixWorld`
 * under a hidden piece is out of date.
 */
export function skipMatricesWhileHidden(o: THREE.Object3D): void {
  const update = o.updateMatrixWorld;
  o.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean): void {
    if (this.visible) update.call(this, force);
  };
}

const held = new WeakSet<THREE.Object3D>(); // the still places `holdMatrices` has done
/**
 * A place that never moves keeps the matrices it has: the village's 1,700 objects, the originals of its merged pieces most of them, were each composed again
 * every frame it was drawn (#2276). What is `apart` in it is still worked out, and so is all of it once if something is put in it or taken out. Three
 * passes `force` down every frame, as working out the scene's own matrix marks it changed, so it says nothing here.
 */
export function holdMatrices(o: THREE.Object3D, apart: readonly THREE.Object3D[] = []): void {
  o.updateWorldMatrix(true, true);
  if (held.has(o)) return;
  held.add(o);
  const update = o.updateMatrixWorld;
  let children = o.children.length;
  o.updateMatrixWorld = function (this: THREE.Object3D, force?: boolean): void {
    if (!this.visible) return;
    if (this.children.length !== children) {
      children = this.children.length;
      update.call(this, force);
    } else for (const c of apart) c.updateMatrixWorld(true);
  };
}

/** Screen points to a radian of the view, from the vertical field of view in degrees and the window's height in points. */
export function pixelsPerRadian(fov: number, height: number): number {
  return height / 2 / Math.tan((fov * Math.PI) / 360);
}

/** How many screen points a sphere of `radius` metres spans (as a radius) at `distance`, with `pixelsPerRadian` points to a radian of the view. */
export function pointsAcross(radius: number, distance: number, pixelsPerRadian: number): number {
  return distance > 0 ? (radius / distance) * pixelsPerRadian : Infinity;
}

/** Whether a part is a speck: under `threshold` points, and once it is it stays one until it is `SPECK_MARGIN` bigger. 0 switches it off. */
export function isSpeck(points: number, threshold: number, was = false): boolean {
  return threshold > 0 && points < (was ? threshold * SPECK_MARGIN : threshold);
}

/** Whether a mesh can be left out for being small: not a skin, an instanced batch, a light's lens or a glow, which show from a long way off. */
function speckCandidate(mesh: THREE.Object3D): mesh is THREE.Mesh {
  // A mesh left out of frustum culling is one rewritten every frame (a winch cable, a tow rope, a hose): its sphere was found when it was still
  // empty, a point, so it would always count as a speck and never show.
  if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.SkinnedMesh || mesh instanceof THREE.InstancedMesh || mesh.name === 'lens' || mesh.userData.keepFar ||
    !mesh.frustumCulled || !mesh.geometry) return false;
  for (const m of meshMaterials(mesh)) if (glows(m)) return false;
  return true;
}

/** A geometry's bounding box, worked out if it has none. */
function boxOf(geo: THREE.BufferGeometry): THREE.Box3 {
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingBox) throw new TypeError('a geometry with no bounding box'); // (computing it always makes one)
  return geo.boundingBox;
}

export class FarDetail {
  declare scene: THREE.Object3D;
  declare params: GraphicsParams;
  declare clock: number;
  declare elapsed: number;
  declare vehicles: WeakMap<THREE.Object3D, VehicleState>;
  declare hidden: WeakSet<THREE.Object3D>;
  declare boxes: WeakMap<THREE.Object3D, Kept>;
  declare full: WeakMap<THREE.Object3D, boolean>;
  declare seen: WeakSet<THREE.Object3D>;
  declare small: Part[];
  declare viewHeight: number;
  declare pixelsPerRadian: number;
  declare specks: WeakMap<THREE.Object3D, Specks>;
  declare inside: WeakMap<THREE.Object3D, THREE.Object3D[]>;
  declare centre: THREE.Vector3;
  declare hedgeSwaps: DistanceSwap[];
  declare treeSwaps: DistanceSwap[];
  declare pieceSwaps: DistanceSwap[];
  declare farBatches: Array<FarStrips | FarInstances>;
  declare batchSync: { ms: number, worst: number, rebuilt: number };
  declare merge: StaticMerge;
  declare standing: StandingVehicles;
  declare nextLook: WeakMap<THREE.Object3D, number>;
  declare looks: number;
  declare merging: Set<THREE.Object3D>;
  declare mergedAhead: boolean;
  declare settled: boolean;
  declare updates: number;
  declare shadowsWrapped?: boolean;

  constructor(scene: THREE.Object3D, params: GraphicsParams) {
    this.scene = scene;
    this.params = params;
    this.clock = 0;
    this.elapsed = 0; // seconds, from the dt each update is given: what the merge measures how long a mesh has held still by
    this.vehicles = new WeakMap(); // object -> { level, small: [meshes hidden], shadows: [meshes that stopped casting] }
    this.hidden = new WeakSet(); // set pieces and props we have hidden (so we only show what we hid)
    this.boxes = new WeakMap();
    this.full = new WeakMap(); // set piece -> whether its full version is the one drawn
    this.seen = new WeakSet(); // scene children already searched for small things
    this.small = []; // { mesh, off }: small shadow casters outside the vehicles, switched by their distance from you
    this.viewHeight = 0; // points: the window's height, unless set (the frame budget is counted as in a window of the same height wherever it runs)
    this.pixelsPerRadian = 0; // set from the camera and the window (World.update); 0 until then, which leaves nothing out
    this.specks = new WeakMap(); // scene child -> { parts: [{ mesh, off }], age }: its small meshes, left out while too small on the screen to see
    this.inside = new WeakMap(); // set piece -> the vehicles standing in it
    this.centre = new THREE.Vector3();
    this.hedgeSwaps = []; // the swaps of the hedges' blocks and the wall's stones for far strips (hedgeFar.ts), set by the world once the props are built
    this.treeSwaps = []; // the swap of every oak and bush for its far version (scatter.ts, treeFar.ts), set the same way
    this.pieceSwaps = []; // the swap of every kit piece placed in numbers that carries a far version (kits/inNumbers.ts, #2029), found in the scene the same way
    this.farBatches = []; // the far strips drawn a 300 m tile at a time and the far oaks, bushes and kit pieces a bigger one (farBatch.ts, #1076, #1490), made by `batchFar` once the swaps are set
    this.batchSync = { ms: 0, worst: 0, rebuilt: 0 }; // the last sync's time, the worst since load, and how many big tiles it rebuilt (`perf`, the panel)
    this.merge = new StaticMerge(); // the still meshes of the vehicles, the barn and the farm animals, drawn as a few (and their shadows as one, once `drawShadowsWith` is called)
    this.standing = new StandingVehicles(); // the vehicles' matrices worked out only where something changed, and what isn't drawn left out of the renderer's walk (#2289)
    this.nextLook = new WeakMap(); // root -> when it is next looked at (seconds on `elapsed`)
    this.looks = 0;
    this.merging = new Set(); // the roots it has looked at, so a switch off puts them all back
    this.mergedAhead = false; // whether the merge behind the start card is done, or play began first (`mergeAhead`)
    this.settled = false; // whether the pieces that never move are merged for good (`settleStill`)
    this.updates = 0; // looks and frames given to `update`: the game's first frame, before the card, is one; any more and play has begun
  }

  /** Looks at the scene from `position` every quarter second (always when `now`). With `fresh` (the frame budget's count, #597) each decision is made as if
   * for the first time, without the margins that stop a part flickering on a line: what is drawn is then from where you stand and not from the way the
   * game came there, which depends on how long it has had. */
  update(position: Here, dt: number, now = false, fresh = false): void {
    this.updates++;
    if (this.updates > 1) this.merge.makeNew = false; // play has begun: a merge with no spare to write into waits for a card (#1804)
    this.clock -= dt;
    this.elapsed += dt;
    if (!now && this.clock > 0) {
      if (this.merge.building) {
        this.standing.looked();
        this.mergeStill(position, false, true); // a merge being built carries on between looks, within its budget (#1819)
      }
      return;
    }
    this.clock = EVERY;
    this.standing.on = this.params.standStill > 0;
    this.standing.looked();
    for (const o of this.scene.children) {
      if (VEHICLE_NAMES.includes(o.name)) {
        this.vehicle(o, position, fresh);
        const e = o.matrixWorld.elements;
        this.standing.add(o, this.vehicles.get(o)?.level ? Math.hypot(e[12] - position.x, e[14] - position.z) : 0);
      }
      else if (BARN_PROP_NAMES.includes(o.name)) this.within(o, position, this.params.barnPropsDistance);
      else if (SET_PIECE_NAMES.includes(o.name) && o.userData.farVersion) {
        this.swap(o, position, fresh);
        if (o.visible) for (const v of this.vehiclesIn(o)) this.vehicle(v, position, fresh); // the vehicles standing in it are trimmed like those in the farm (#399): what a place merged for good has already drawn whole is not (#2276)
      }
      else if (SET_PIECE_NAMES.includes(o.name)) this.within(o, position, this.params.setPieceDistance, fresh);
      else this.findSmall(o);
      if (!VEHICLE_NAMES.includes(o.name) && !WALKERS.includes(o.name)) this.standing.scenery(o);
    }
    for (const o of this.scene.children) if (o.userData.farShare) this.shareFar(o, o.userData.farShare);
    for (const swap of this.hedgeSwaps) swap.update(position, this.params.hedgeFullDistance, fresh);
    for (const swap of this.treeSwaps) swap.update(position, this.params.treeFullDistance, fresh);
    for (const swap of this.pieceSwaps) swap.update(position, this.params.pieceFullDistance, fresh);
    this.syncFarBatches();
    this.smallShadows(position, fresh);
    this.leaveOutSpecks(position, fresh);
    this.mergeStill(position, fresh);
  }

  /**
   * Behind the start card (#1819): what stands still is merged as if it always had, from where you are, `ms` of it a frame, so play does not open by
   * building it, then makes a spare of each size it made for play to write into (#1804). Returns whether it is done, after which a call merges nothing;
   * nor does one once play has begun, which a second `update` shows (the game's first frame, which places everything before the card shows, is the first),
   * however late the first call: what is left is built within the frame's budget, and a pause later on never merges what moves as if it stood still. Behind
   * any card it makes the spares play went without (`StaticMerge.topUp`), as play makes none.
   */
  mergeAhead(position: Here, ms: number): boolean {
    const deadline = performance.now() + ms;
    const still = this.settled || !(this.params.mergeStill > 0);
    if (this.mergedAhead || this.updates > 1) {
      if (!still) this.settled = this.settleStill(deadline); // the street, if play began before it was merged, behind the next card (#2276)
      this.merge.topUp(deadline); // behind any card: the spares play went without are made, a paused frame's share at a time (#1804)
      return (this.mergedAhead = true);
    }
    this.mergeStill(position, true, false, deadline);
    if (this.merge.building || !(this.settled || still) || !this.merge.topUp(deadline)) return false; // and a spare of each size it made, for play to write into
    return (this.mergedAhead = true);
  }

  /** Draws the far strips, oaks and bushes of `hedgeSwaps` and `treeSwaps`, and the far versions of `pieceSwaps`, in big tiles from now on (farBatch.ts). The
   * swaps are settled from `position` (where you start) first, so the batches are built as they will be drawn and the first frame has nothing to rebuild: on
   * cold code that was 1 ms. */
  batchFar(position?: Here | null): void {
    if (position) {
      for (const swap of this.hedgeSwaps) swap.update(position, this.params.hedgeFullDistance, true);
      for (const swap of this.treeSwaps) swap.update(position, this.params.treeFullDistance, true);
      for (const swap of this.pieceSwaps) swap.update(position, this.params.pieceFullDistance, true);
    }
    this.farBatches = [new FarStrips(this.hedgeSwaps), new FarInstances(this.treeSwaps, { home: position }), new FarInstances(this.pieceSwaps, { tileSize: PIECE_BATCH_TILE })];
  }

  /** How the far batches stand (`perf`, the Frame time folder): how many big tiles, how many drawn, and the last and worst sync's time. */
  batchStats(): { tiles: number, drawn: number, lastMs: number, worstMs: number, rebuilt: number } {
    const all = this.farBatches.flatMap((b): Array<{ mesh: THREE.Object3D }> => b.batches);
    return { tiles: all.length, drawn: all.filter((b) => b.mesh.visible).length, lastMs: this.batchSync.ms, worstMs: this.batchSync.worst, rebuilt: this.batchSync.rebuilt };
  }

  /** Rebuilds the big tiles whose 60 m tiles the swaps have just changed, timed for `perf` (#1076: held under 1 ms). */
  syncFarBatches(): void {
    if (!this.farBatches.length) return;
    const t0 = performance.now();
    let rebuilt = 0;
    for (const b of this.farBatches) rebuilt += b.sync();
    const ms = performance.now() - t0;
    this.batchSync.ms = ms;
    this.batchSync.rebuilt = rebuilt;
    if (rebuilt) this.batchSync.worst = Math.max(this.batchSync.worst, ms);
  }

  /**
   * Looks at each root that has meshes to merge, and merges again where its still meshes have changed. A look walks all of a root's objects (about 2 ms for
   * every vehicle and the barn at once), so a root within `MERGE_NEAR` of you is looked at every quarter second and the rest every `MERGE_FAR_EVERY` seconds, each
   * root's turn staggered. At most `MERGES_A_LOOK` roots are merged again in one look, all of them for the budget's count. A merge is built
   * `mergeBudgetMs` a frame (all at once for the budget's count, `fresh`), the originals drawn until it is whole (#1819); with `between`, only those being
   * built carry on, without a look.
   */
  mergeStill(position: Here, fresh = false, between = false, deadline = fresh ? Infinity : performance.now() + this.params.mergeBudgetMs): void {
    const shadows = !!this.shadowsWrapped && this.params.mergeShadows > 0;
    if (!(this.params.mergeStill > 0) || shadows !== this.merge.shadows) {
      this.settled = false;
      for (const o of this.merging) this.merge.release(o); // off, or the shadows switched: everything put back, and merged again the new way
      this.merging.clear();
      this.merge.dropSpares();
      this.merge.shadows = shadows;
      if (!(this.params.mergeStill > 0)) return;
    }
    if (!this.merge.carryOn(deadline) || between) return; // the merges in hand first: a new one waits until they are whole
    if (!this.settled && (this.merge.makeNew || fresh) && !(this.settled = this.settleStill(deadline))) return;
    for (const o of this.merging) {
      if (o.parent) continue;
      this.merge.release(o, true); // gone from the scene (a visitor driven off): its merged geometries are spares for the next to arrive (#1804)
      this.merging.delete(o);
    }
    let again = 0;
    const due: THREE.Object3D[] = [];
    for (const o of this.scene.children) if (MERGED_NAMES.includes(o.name) && (fresh || this.elapsed >= (this.nextLook.get(o) ?? 0))) due.push(o);
    due.sort((a, b) => (this.nextLook.get(a) ?? 0) - (this.nextLook.get(b) ?? 0)); // the one that has waited longest first, so a root that comes late in the scene is not starved by those that keep changing
    for (const o of due) {
      const e = o.matrixWorld.elements;
      const near = Math.hypot(e[12] - position.x, e[14] - position.z) < MERGE_NEAR;
      if (!fresh && again >= MERGES_A_LOOK) break;
      this.nextLook.set(o, this.elapsed + (near ? 0 : MERGE_FAR_EVERY * (0.75 + 0.5 * ((this.looks++ * 0.618) % 1)))); // the far ones' turns fall at different looks
      this.merging.add(o);
      if (this.merge.update(o, this.elapsed, fresh, deadline)) again++;
    }
  }

  /**
   * Merges the places that never move (`userData.still`: the village, its approach, its garage and, as a group of its own inside it, the cars parked there) once for good
   * (#2276): a call a material and one or two for the shadows, whatever the builders put in them, and no matrices worked out for them again (`holdMatrices`).
   * Something in one that changes in play is marked `userData.apart` and draws itself, and so does a box to look at (`userData.proxyId`). Returns whether
   * it is done.
   */
  settleStill(deadline: number): boolean {
    for (const o of this.scene.children) {
      if (o.userData.still !== true) continue;
      for (const p of this.specks.get(o)?.parts ?? []) {
        if (!p.off) continue; // too small to see from here is no reason to leave it out of the merge for good
        p.mesh.layers.set(0);
        p.off = false;
      }
      for (const v of this.vehiclesIn(o)) {
        v.updateWorldMatrix(true, true);
        const e = v.matrixWorld.elements;
        this.vehicle(v, { x: e[12], z: e[14] }, true); // whole, as it is up close, but for its bolts' shadows
      }
      const roots = [o];
      const apart: THREE.Object3D[] = [];
      o.traverse((c) => {
        if (c === o) return;
        if (c.userData.still === true) roots.push(c);
        else if (c.userData.apart) apart.push(c);
      });
      for (const root of roots) {
        this.merging.add(root); // so a switch off puts it back
        if (!this.merge.settle(root, (c) => c.userData.still === true || !!c.userData.apart || !!c.userData.proxyId, deadline)) return false;
      }
      holdMatrices(o, apart);
    }
    return true;
  }

  /**
   * Has the still roots' shadows drawn as one mesh each (#1041): the renderer's shadow pass is wrapped so `StaticMerge.shadowPass` shows the shadow meshes for
   * it alone. Without this (the unit tests, a page with no renderer) every merged mesh casts its own shadow, as before. `mergeShadows` 0 in the Tune tab puts
   * each one's shadow back.
   */
  drawShadowsWith(renderer: { shadowMap?: { render?: unknown } } | null | undefined): void {
    const shadowMap = renderer?.shadowMap;
    const render = shadowMap?.render;
    if (!shadowMap || typeof render !== 'function' || this.shadowsWrapped) return;
    this.shadowsWrapped = true;
    const merge = this.merge;
    shadowMap.render = function (this: unknown, ...args: unknown[]): unknown {
      merge.shadowPass(true);
      try {
        return render.apply(this, args);
      } finally {
        merge.shadowPass(false);
      }
    };
    merge.shadows = this.params.mergeShadows > 0;
  }

  /**
   * Something is being done to a vehicle (#1402): `root`, the scene's child it stands in, is taken out of the merge whole and kept out until it has held
   * still for its hold after the last of these (`StaticMerge.touch`). The vehicle calls it each frame it is touched; anything not merged is left alone.
   */
  stir(root: THREE.Object3D): void {
    if (MERGED.has(root.name)) this.merge.touch(root, this.elapsed);
  }

  /** A vehicle's parts are about to move (you get on it): whatever is merged of it is put back now, rather than at the next look. */
  wake(root: THREE.Object3D): void {
    this.merge.release(root, true); // its merged geometries kept, to write its merge into once it is parked again (#1804)
    this.merging.delete(root);
    this.nextLook.delete(root);
  }

  /** The vehicles standing in a set piece (the village's parked quads), found once: they are not scene children, so the loop above does not reach them. */
  vehiclesIn(o: THREE.Object3D): THREE.Object3D[] {
    let list = this.inside.get(o);
    if (!list) {
      const found: THREE.Object3D[] = [];
      o.traverse((m) => { if (m !== o && VEHICLE_NAMES.includes(m.name)) found.push(m); });
      list = found;
      this.inside.set(o, list);
    }
    return list;
  }

  /** Every small mesh that would span under `partPixels` points is moved to a layer nobody draws, and back as it grows. Not the set pieces (which
   * swap by distance and whose hidden matrices are not kept) and not the barn's props. */
  leaveOutSpecks(position: Here, fresh = false): void {
    const threshold = this.params.partPixels;
    const scale = this.pixelsPerRadian;
    const y = position.y ?? 0;
    for (const o of this.scene.children) {
      // A set piece with a far version is drawn, and so has current matrices, whenever its full version is (the village is static, so its small parts are
      // judged from where they stand).
      const drawnPiece = o.userData.farVersion && o.visible;
      if (o instanceof THREE.Camera || (SET_PIECE_NAMES.includes(o.name) && !drawnPiece) || BARN_PROP_NAMES.includes(o.name)) continue;
      let e = this.specks.get(o);
      if (!e || fresh || ++e.age > REFIND) e = this.findSpecks(o, e);
      for (const p of e.parts) {
        const m = p.mesh;
        if (m.userData.mergedAway) continue; // drawn as part of a merged mesh, on a layer of its own (staticMerge.ts)
        let points = Infinity;
        if (threshold > 0 && scale > 0) {
          const geo = m.geometry; // swapped or changed since it was found: its sphere is worked out again
          if (!geo.boundingSphere) geo.computeBoundingSphere();
          const s = geo.boundingSphere;
          if (!s) continue;
          const c = this.centre.copy(s.center).applyMatrix4(m.matrixWorld);
          points = pointsAcross(s.radius * m.matrixWorld.getMaxScaleOnAxis(), Math.hypot(c.x - position.x, c.y - y, c.z - position.z), scale);
        }
        p.off = m.layers.mask === SPECK_MASK; // read off the mesh, as it may have been left out under another scene child: a girl far off getting on a quad
        const off = isSpeck(points, threshold, p.off && !fresh);
        if (off !== p.off) {
          m.layers.set(off ? SPECK_LAYER : 0);
          p.off = off;
        }
      }
    }
  }

  /** The small meshes of a scene child (kept as they were, so one that is out stays out until it is big enough), found again now and then. */
  findSpecks(o: THREE.Object3D, was?: Specks): Specks {
    const e: Specks = { parts: [], age: 0 };
    const had = new Map((was?.parts ?? []).map((p): [THREE.Mesh, Part] => [p.mesh, p]));
    o.traverse((m) => {
      if (!speckCandidate(m)) return;
      const geo = m.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const prior = had.get(m);
      if (prior) {
        e.parts.push(prior);
        had.delete(m);
      } else if (geo.boundingSphere && geo.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis() < PARTS_MAX) e.parts.push({ mesh: m, off: false });
    });
    for (const p of had.values()) if (p.off) p.mesh.layers.set(0); // taken off the vehicle: it is as it was if it goes back on
    this.specks.set(o, e);
    return e;
  }

  /** Notes the small shadow casters in a scene child the first time it is seen (mugs, bottles, tools, bolts on fixtures, the bench's clutter). */
  findSmall(o: THREE.Object3D): void {
    if (this.seen.has(o)) return;
    this.seen.add(o);
    // A thing small as a whole is small in every part, though a toolbox's sides or a jerry can's panels are each bigger than a small part: 67 of the
    // spawn's shadow calls were four such things 40 to 55 m off (#1765).
    const whole = isSmallThing(o);
    o.traverse((m) => {
      if (m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh) && m.castShadow && (whole ? !(m instanceof THREE.SkinnedMesh) && !m.userData.keepFar : isSmallPart(m))) {
        this.small.push({ mesh: m, off: false });
      }
    });
  }

  /** A small thing casts no shadow beyond `smallShadowDistance`: it cannot be told from the shadow of what it sits on. Close up nothing changes. */
  smallShadows(position: Here, fresh = false): void {
    const d = this.params.smallShadowDistance;
    const e = this.small;
    let n = 0;
    for (const s of e) {
      const m = s.mesh;
      let root: THREE.Object3D = m;
      while (root.parent) root = root.parent;
      if (!(root instanceof THREE.Scene)) {
        if (s.off) m.castShadow = true; // taken out of the scene: forget it, and leave it as it was if it is put back
        continue;
      }
      e[n++] = s;
      const x = m.matrixWorld.elements[12] - position.x;
      const z = m.matrixWorld.elements[14] - position.z;
      const far = d > 0 && Math.hypot(x, z) > (s.off && !fresh ? d - MARGIN : d);
      if (far && !s.off && m.castShadow) {
        m.castShadow = false;
        s.off = true;
      } else if (!far && s.off) {
        m.castShadow = true;
        s.off = false;
      }
    }
    e.length = n;
  }

  /** The ground bounds of an object's meshes, and of what it names in `userData.boundsWith` (the village's garage, a piece of its own that the street still
   * comes in full by, #1518), found once (set pieces and fixtures do not move). One marked `userData.moves` (the rolling road trailer,
   * towed in and set up wherever the tuner stops) has its reach from its own middle found once instead, and the box laid round where it stands now,
   * whichever way it is turned: a box kept from its first look hid it by a spot it had long left (#823). Its reach depends on how it stood then (turned, its
   * ramp down), so with `fresh` (the frame budget's look from scratch) it is found again as it stands now, and what it was first seen as counts for
   * nothing (#2053). */
  box(o: THREE.Object3D, fresh = false): TileBounds {
    let b = this.boxes.get(o);
    const again = !!b && fresh && 'reach' in b;
    if (!b || again) {
      const box = new THREE.Box3();
      const pieces: THREE.Object3D[] = [o, ...(o.userData.boundsWith ?? [])];
      for (const piece of pieces) piece.updateWorldMatrix(true, true);
      for (const piece of pieces) piece.traverse((m) => {
        if (!(m instanceof THREE.Mesh) || !m.geometry) return;
        // An instanced mesh is where its instances stand, not the one shared shape at its origin (a tree placed far from the origin reached back to it, #815).
        let bounds = null;
        if (m instanceof THREE.InstancedMesh) {
          m.computeBoundingBox();
          bounds = m.boundingBox;
        } else bounds = boxOf(m.geometry);
        if (!bounds) throw new TypeError(`${m.name || 'an instanced mesh'} has no bounding box`); // (computing it always makes one)
        box.union(bounds.clone().applyMatrix4(m.matrixWorld));
      });
      const p = o.position;
      if (o.userData.moves) {
        let reach = 0;
        if (!box.isEmpty()) for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) reach = Math.max(reach, Math.hypot(x - p.x, z - p.z));
        b = { reach };
      } else {
        b = box.isEmpty() ? { minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z } : { minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z };
      }
      this.boxes.set(o, b);
      if (!again) skipMatricesWhileHidden(o); // once: it wraps the object's own update
    }
    if (!('reach' in b)) return b;
    const p = o.position;
    return { minX: p.x - b.reach, maxX: p.x + b.reach, minZ: p.z - b.reach, maxZ: p.z + b.reach };
  }

  /**
   * Draws the full `o` within its full distance of its nearest edge and its far version beyond (with a margin, so it doesn't flicker); 0 is always full.
   * The distance is the graphics param `o.userData.fullDistanceKey` names (the neighbour's farm has its own, `neighbourFullDistance`), else `fullDistance`.
   */
  swap(o: THREE.Object3D, position: Here, fresh = false): void {
    const key: unknown = o.userData.fullDistanceKey ?? 'fullDistance';
    const distance = isParam(this.params, key) ? this.params[key] : NaN; // (a key that names no param read as nothing)
    const full = drawFull(distanceToTile(this.box(o), position.x, position.z), distance, !fresh && (this.full.get(o) ?? o.visible), FULL_MARGIN);
    this.full.set(o, full);
    o.visible = full;
    o.userData.farVersion.visible = !full;
  }

  /** Has the far version of `o` drawn once, once both have been swapped: with the other's while that is far too, else by itself, or not at all while `o` is full. */
  shareFar(o: THREE.Object3D, { piece, mesh, from, glow, lit }: FarShare): void {
    const together = !piece.visible;
    mesh.geometry.setDrawRange(0, !o.visible && together ? Infinity : from);
    o.userData.farVersion.visible = !o.visible && !together;
    glow.visible = !o.visible && lit;
  }

  /** Draws `o` only within `distance` metres of its nearest edge; 0 draws it always. `fresh` as `update` has it. */
  within(o: THREE.Object3D, position: Here, distance: number, fresh = false): void {
    const far = distance > 0 && distanceToTile(this.box(o, fresh), position.x, position.z) > distance;
    if (far && o.visible) {
      o.visible = false;
      this.hidden.add(o);
    } else if (!far && !o.visible && this.hidden.has(o)) {
      o.visible = true;
      this.hidden.delete(o);
    }
  }

  /** A bolt's shadow cannot be told from the shadow of what it is bolted to, at any distance, so small parts never cast one. */
  dropSmallShadows(o: THREE.Object3D): void {
    eachOwnPart(o, (m) => {
      if (m instanceof THREE.Mesh && m.castShadow && isSmallPart(m)) m.castShadow = false;
    });
  }

  vehicle(o: THREE.Object3D, position: Here, fresh = false): void {
    let s = this.vehicles.get(o);
    if (!s) {
      const made: VehicleState = { level: 0, small: [], shadows: [], tarp: null };
      s = made;
      this.vehicles.set(o, made);
      this.dropSmallShadows(o);
    }
    const state = s;
    if (s.level > 0 && (fresh || (s.tarp && !s.tarp.userData.closed))) this.bringBack(o, s); // the parts it hid then are not the parts it would hide now (wear is fitted as the day goes on)
    const e = o.matrixWorld.elements; // world, since a vehicle in the village stands inside its group
    const level = detailLevel(Math.hypot(e[12] - position.x, e[14] - position.z), this.params, s.level);
    if (level === s.level) return;
    if (level >= 1 && !s.small.length) {
      eachOwnPart(o, (m) => {
        if (m.visible && (isSmallPart(m) || m.userData.farOff)) { // `farOff`: the trim inside, merged into big meshes (detail/parts.ts, `leaveOutFarOff`)
          m.visible = false;
          m.userData.farHidden = true; // so the barn finds' damage is laid on the same parts wherever you were when it was (rustyDamage.js)
          state.small.push(m);
        }
      });
    } else if (level < 1) {
      this.showSmall(o, s);
    }
    if (level >= 2 && !s.shadows.length) {
      eachOwnPart(o, (m) => {
        if (m instanceof THREE.Mesh && m.castShadow) {
          m.castShadow = false;
          state.shadows.push(m);
        }
      });
      this.coverUp(o, s);
    } else if (level < 2) {
      this.showShadows(s);
      if (s.tarp) return this.bringBack(o, s); // (its small parts go again at the next look, if it is still past them)
    }
    s.level = level;
  }

  /** Leaves out all of a barn find that its closed tarp hides, once it is far enough off to cast no shadow: only the tarp is to be seen of it (#2340). */
  coverUp(o: THREE.Object3D, s: VehicleState): void {
    const tarp = o.getObjectByName('tarp');
    if (!tarp?.visible || !tarp.userData.closed) return;
    s.tarp = tarp;
    eachOwnPart(o, (m) => {
      if (!(m instanceof THREE.Mesh) || m === tarp || !m.visible) return;
      m.visible = false;
      m.userData.farHidden = true;
      s.small.push(m);
    });
  }

  showSmall(o: THREE.Object3D, s: VehicleState): void {
    for (const m of s.small) {
      if (!m.visible && !m.userData.takenOff) m.visible = true; // a part taken off the vehicle meanwhile stays off (a silencer, #1615)
      m.userData.farHidden = false;
    }
    s.small.length = 0;
    this.dropSmallShadows(o); // parts fitted since
  }

  showShadows(s: VehicleState): void {
    for (const m of s.shadows) m.castShadow = true;
    s.shadows.length = 0;
  }

  /** A vehicle back at the full level, as when it was first seen. */
  bringBack(o: THREE.Object3D, s: VehicleState): void {
    this.showSmall(o, s);
    this.showShadows(s);
    s.tarp = null;
    s.level = 0;
  }
}
