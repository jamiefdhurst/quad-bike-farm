import { timed } from '../core/loadSteps.ts';
import * as THREE from 'three';
import { groundHoles } from './terrainHeight.ts';
import { laneGridsFor } from './cattleGrid.ts';
import { roadNetwork } from './roads.ts';
import type { BridgeSpan } from './brook.ts';
import { BRIDGE_BED, BRIDGE_CUT, bridgeBank } from './laneBridge.ts';
import { createGroundPlan, paintGround, paintContext, createDetailCanvas } from './groundTexture.ts';
import { STAND_TOLD } from './moorCover.ts';
import { patchColor, patchBlend } from './patchwork.ts';
import { inVillage, type VillageShapeLayout } from './village.ts';
import { tarmacMask, tarmacMaskSteps } from './roadWet.ts';
import { DRY_ROUGHNESS, SOAKED_ROUGHNESS, WET_TURF_GLARE, WET_TURF_ROUGHNESS } from './wetGround.ts';
import { TILE_CELLS, TILE_MARGIN, SLOT } from './wearTiles.ts';
import { DEFAULT_GROUND_PARAMS, GROUND_PARAM_RANGES, GroundGrid, REGION_TILES, TILE_SIZE, TileSet, mergeTileData, regionCapacity, tileMeshData, tileIndices, tileShape, tilePoolSizes, cutTiles, groundBounds } from './groundTiles.ts';
import { PaintSet, PAINT_PX, paintWindow, paintPoolSizes, overviewScale } from './groundPaint.ts';
import { createFarLand } from './farLandView.ts';
import { CLEARED_GROUND_HEAD, clearedGroundBody, CLEARED_GROUND_NORMAL } from './snowCoat.ts';
import { RIDGE_MAX } from './snowClear.ts';
import { lowerUnderPit, type Pit } from '../workshop/pitShape.ts';
import { createHardLift, raiseUnderHard, addPavementColliders } from './hardLift.ts';

import { context2d } from '../core/pageElement.ts';
import { yardBaysTexture } from './kits/concrete.ts';
import { GUTTER_CUT } from './yardGutter.ts';
import type * as R from '@dimforge/rapier3d';
import type { Bounds, GroundParams, Tile } from './groundTiles.ts';
import type { PaintJob } from './groundPaint.ts';
import type { TarmacMask } from './roadWet.ts';
import type { Fields } from './fields.ts';
import type { NeighbourLand } from './patchwork.ts';
import type { WearTiles } from './wearTiles.ts';
import type { FarLandLayout } from './farLandView.ts';


export { patchAt } from './patchwork.ts';

type GroundPlanInput = Parameters<typeof createGroundPlan>[0];

/** How many of Back Lane's cattle grids have pits under them, for the ground's shader. */
const LANE_HOLES = 2;

/** What the ground is built from (the World's build context). */
export interface TerrainInput {
  scene: THREE.Object3D;
  physics: { createCollider(desc: R.ColliderDesc): R.Collider };
  RAPIER: { ColliderDesc: typeof R.ColliderDesc };
  layout: GroundPlanInput['layout'] & FarLandLayout & { ground: Bounds, shed?: { pit?: Pit | null } | null, outerMargin: number, neighbourLand?: NeighbourLand | null } & Parameters<typeof groundHoles>[0] & Parameters<typeof laneGridsFor>[0];
  heights: { heightAt(x: number, z: number): number, mudAt(x: number, z: number): number, puddles?: GroundPlanInput['puddles'], bogs?: GroundPlanInput['bogs'], brook?: { span(): BridgeSpan | null; levelAt(x: number): number } | null };
  track: GroundPlanInput['track'];
  renderer: THREE.WebGLRenderer;
  wear: Pick<WearTiles, 'atlas' | 'atlasSize' | 'index' | 'dimX' | 'dimZ' | 'originX' | 'originZ' | 'tileSize'>;
  fields: Fields;
  roadMud?: { data: Uint8Array, nx: number, nz: number, minX: number, minZ: number, sizeX: number, sizeZ: number } | null;
  autumn?: boolean;
  params?: GroundParams;
  groundHeights?: Float32Array | null;
}

/** A uniform the World or a view feeds. */
interface Uniform<T> { value: T }

/** The hay meadow's maps over the ground (hayView.ts). */
export interface HayPatch {
  map: Uniform<THREE.Texture>; origin: Uniform<THREE.Vector2>; size: Uniform<THREE.Vector2>;
  trackMap: Uniform<THREE.Texture>; trackOrigin: Uniform<THREE.Vector2>; trackSize: Uniform<THREE.Vector2>;
}

/** The lawns' stripes, over the ground (mowView.ts, #1401). */
export interface LawnPatch { map: Uniform<THREE.Texture>; origin: Uniform<THREE.Vector2>; size: Uniform<THREE.Vector2> }

/** Where the Moor's heather is painted (x0, z0, x1, z1), and the colours today of a stand's top and of its leaves, for where its plants aren't drawn (#2210, moorProps.ts `tintGround`). */
export interface MoorPatch {
  rect: Uniform<THREE.Vector4>; colour: Uniform<THREE.Color>; leaf: Uniform<THREE.Color>;
  /** How far east the common is painted, at `MOOR_EDGES` + 1 places evenly down the rect: past it is the lane and the farm. */
  edge: Uniform<Float32Array>;
  /** The peat banks, each from (x, y) to (z, w): cut peat is as red as the heather's paint, and isn't heather. */
  peat: Uniform<THREE.Vector4[]>;
  /** How far out the plants are drawn, m (Graphics' `roughDistance`), which the ground takes over from. */
  reach: Uniform<number>;
}
export const MOOR_EDGES = 32;
export const MOOR_PEAT = 2;

/** The snow the blade has cleared, over the ground (snowClearView). */
export interface SnowClearPatch { map: Uniform<THREE.Texture>; origin: Uniform<THREE.Vector2>; size: Uniform<THREE.Vector2>; cell: Uniform<number> }

/** What every ground material reads alike. */
export interface GroundShared {
  detailTex: THREE.Texture; quarryRect: THREE.Vector4; pitHole: THREE.Vector4; groundHole: THREE.Vector4; laneHoles: THREE.Vector4[]; laneHoleHalf: THREE.Vector2; bridgeCut: THREE.Vector4; frost: Uniform<number>; snow: Uniform<number>; roadWet: Uniform<number>;
  skyTint: Uniform<THREE.Color>; hayPatch: HayPatch; snowClear: SnowClearPatch; lawnPatch: LawnPatch; moorPatch: MoorPatch;
  wear: { map: THREE.Texture, index: THREE.Texture, origin: THREE.Vector2, tile: number, dims: THREE.Vector2, atlas: number };
  roadMud: { map: THREE.Texture, origin: THREE.Vector2, size: THREE.Vector2 };
  /** The yard's slab close to (#1404): its bays' light and shade over `rect`, and `cut`, the drain's gutter, where the ground is not drawn. */
  yard: { map: THREE.Texture, rect: THREE.Vector4, cut: THREE.Vector4 };
}

/** What one ground material's painting covers, as uniforms it keeps. */
export interface OwnUniforms {
  origin: THREE.Vector2; size: THREE.Vector2; tarmacMap: Uniform<THREE.Texture>; tarmacOrigin: Uniform<THREE.Vector2>; tarmacSize: Uniform<THREE.Vector2>;
}

/** A slot a tile is painted in: its canvas, texture, tarmac map and material. */
interface PaintSlot {
  shape: string; canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; tarmac: { map: THREE.DataTexture, origin: THREE.Vector2, size: THREE.Vector2 };
  tarmacData: Uint8Array; own: OwnUniforms; material: THREE.MeshStandardMaterial;
}

/** A tile being painted, a slice at a time. */
interface TilePaintJob extends PaintJob {
  win: Bounds; slot: PaintSlot; canvas: HTMLCanvasElement; mask: TarmacMask | null; painting: Generator<undefined, void, unknown>;
  roadMask: ReturnType<typeof tarmacMaskSteps>;
}

/** A tile's mesh of the ground. */
type GroundMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** A geometry's attribute's numbers, as the tiles make them (Float32Array). */
function floats(geo: THREE.BufferGeometry, name: string): Float32Array {
  const a = geo.attributes[name];
  if (!(a instanceof THREE.BufferAttribute) || !(a.array instanceof Float32Array)) throw new TypeError(`a ground mesh without its ${name}`);
  return a.array;
}

/** A geometry's index, which every ground mesh has. */
function indexOf(geo: THREE.BufferGeometry): THREE.BufferAttribute {
  if (!geo.index) throw new TypeError('a ground mesh without its index');
  return geo.index;
}

/** The ground as built: its meshes, its collider, how it is built and painted as you come near, and the uniforms the World and the views feed. */
export interface Terrain {
  mesh: THREE.Group;
  collider: R.Collider;
  bounds: Bounds;
  grid: GroundGrid;
  tileSet: TileSet;
  paintSet: PaintSet<TilePaintJob>;
  prime(x: number, z: number): void;
  primeView(x: number, z: number, pause?: () => unknown, stop?: () => boolean): Promise<{ built: number, painted: number }>;
  update(x: number, z: number): void;
  paintStats(): ReturnType<PaintSet['stats']>;
  poolStats(): { made: number, grown: number, freeGeometries: number, freeSlots: number };
  setWet(w: number): void;
  hayPatch: HayPatch;
  snowClear: SnowClearPatch;
  lawnPatch: LawnPatch;
  moorPatch: MoorPatch;
  pitHole: THREE.Vector4;
  frost: Uniform<number>;
  snow: Uniform<number>;
  roadWet: Uniform<number>;
  skyTint: Uniform<THREE.Color>;
  wearTexture: THREE.DataTexture;
  wearIndexTexture: THREE.DataTexture;
  roadMudTexture: THREE.DataTexture;
  meshHeightAt(x: number, z: number): number;
}

/**
 * Builds the ground: one Rapier heightfield over the whole of `layout.ground` and the visual terrain in tiles that are built as they are needed
 * (groundTiles.js), plus a coarser patchwork ring of neighbouring fields out to the horizon. The ground is painted a tile at a time as you come
 * near it, over a coarse painting of the whole of it (groundPaint.js). Nothing of either is made in play (#1803): the tiles' meshes come from
 * a pool of geometries made at load, enough of each shape and step for the most tiles that can be drawn so at once, refilled in place; each
 * painted tile takes a slot (its canvas, texture, tarmac map and material) made at load the same way, and gives it back when it is let go.
 */
export function createTerrain(
  { scene, physics, RAPIER, layout, heights, track, renderer, wear, fields, roadMud, autumn = false, params = { ...DEFAULT_GROUND_PARAMS }, groundHeights = null }: TerrainInput,
): Terrain {
  const bounds = groundBounds(layout);

  // Sample heights once; shared by the tiles and the collider. Worked out already by the workers unless they couldn't run (groundSampler.js).
  const grid = timed('terrain · height grid', () => new GroundGrid(bounds, heights.heightAt, groundHeights));

  // Physics. Rapier's heightfield is column-major with rows along z, and centred on the collider's translation. Under the barn's inspection pit
  // it is lowered, so the pit's own boxes are what a wheel or a foot meets there (workshop/pitBody.ts, #329); the drawn ground keeps its heights.
  // Under the roads, pavements, car park and forecourt drawn over the ground it is raised to where they are drawn, so a tyre stands on the tarmac
  // you see rather than in it (world/hardLift.js, #392).
  const pit = layout.shed?.pit;
  const raised = timed('terrain · raised under tarmac', () => raiseUnderHard(grid.heights, grid, createHardLift(layout, heights.heightAt)));
  const solid = pit ? lowerUnderPit(raised, grid, pit, heights.heightAt(pit.x, pit.z)) : raised;
  const collider = physics.createCollider(
    RAPIER.ColliderDesc.heightfield(grid.nz, grid.nx, solid, { x: grid.nx, y: 1, z: grid.nz })
      .setTranslation((bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2)
      .setFriction(0.9),
  );
  timed('terrain · pavements', () => addPavementColliders(physics, RAPIER, layout, heights.heightAt)); // their kerbs a step, on the raised ground (#392)

  const plan = createGroundPlan({ track, layout, fields, puddles: heights.puddles, bogs: heights.bogs, autumn, ground: heights });
  const groundTexture = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  };

  const detailTex = new THREE.CanvasTexture(createDetailCanvas());
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;

  // Worn ground, from the wear tiles (wearTiles.ts): an atlas of the tiles that exist, a texel a grid point, soft in red, bog in green and
  // thawed frost in blue, and a table of which slot holds each tile.
  const wearTex = new THREE.DataTexture(wear.atlas, wear.atlasSize, wear.atlasSize, THREE.RGBAFormat);
  wearTex.magFilter = wearTex.minFilter = THREE.LinearFilter;
  wearTex.needsUpdate = true;
  const wearIndexTex = new THREE.DataTexture(wear.index, wear.dimX, wear.dimZ, THREE.RGBAFormat);
  wearIndexTex.magFilter = wearIndexTex.minFilter = THREE.NearestFilter;
  wearIndexTex.needsUpdate = true;
  // Mud carried onto the road (roadMud.js): one texel a grid point, the smear in red.
  const mudData = roadMud ?? { data: new Uint8Array(4), nx: 1, nz: 1, minX: 0, minZ: 0, sizeX: 1, sizeZ: 1 };
  const roadMudTex = new THREE.DataTexture(mudData.data, mudData.nx, mudData.nz, THREE.RGBAFormat);
  roadMudTex.magFilter = roadMudTex.minFilter = THREE.LinearFilter;
  roadMudTex.needsUpdate = true;
  const snow = { value: 0 }; // 0..1 how far the ground is under snow (the weather's cover); the World feeds it
  const frost = { value: 0 }; // 0..1 how hard the frost is (the weather's); the World feeds it
  const roadWet = { value: 0 }; // 0..1 how wet the tarmac is (roadWet.js); the World feeds it
  const skyTint = { value: new THREE.Color() }; // what the wet tarmac mirrors: the horizon's colour now, the World feeds it
  // The hay meadow (hayMask.js, hayView.ts): the view fills these when the hay job is set up. Until then they point at a blank texel far away.
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
  blank.needsUpdate = true;
  const hayPatch: HayPatch = {
    map: { value: blank }, origin: { value: new THREE.Vector2(1e6, 1e6) }, size: { value: new THREE.Vector2(1, 1) },
    trackMap: { value: blank }, trackOrigin: { value: new THREE.Vector2(1e6, 1e6) }, trackSize: { value: new THREE.Vector2(1, 1) },
  };
  // Snow the blade has cleared (snowClear.ts, snowClearView.ts): the view points these at the grid's texture the first time anything is cleared.
  const snowClear: SnowClearPatch = { map: { value: blank }, origin: { value: new THREE.Vector2(1e6, 1e6) }, size: { value: new THREE.Vector2(1, 1) }, cell: { value: 1 } };
  // The lawns' stripes (mowView.ts, #1401): the view points these at its texture when the mowing is set up, at load.
  const lawnPatch: LawnPatch = { map: { value: blank }, origin: { value: new THREE.Vector2(1e6, 1e6) }, size: { value: new THREE.Vector2(1, 1) } };
  const moorPatch: MoorPatch = { rect: { value: new THREE.Vector4(1, 1, -1, -1) }, colour: { value: new THREE.Color() }, leaf: { value: new THREE.Color() }, edge: { value: new Float32Array(MOOR_EDGES + 1) }, peat: { value: Array.from({ length: MOOR_PEAT }, () => new THREE.Vector4(1e6, 1e6, 1e6, 1e6)) }, reach: { value: 75 } };
  const qr = fields.quarry?.rect;
  const quarryRect = new THREE.Vector4(...(qr ? [qr.minX, qr.minZ, qr.maxX, qr.maxZ] as const : [1e6, 1e6, 1e6 + 1, 1e6 + 1] as const)); // the pit's field, for its gravel grain
  const pitHole = new THREE.Vector4(1e6, 1e6, 1e6 + 1, 1e6 + 1); // the barn's inspection pit, once bought: nothing of the ground is drawn inside it (shedView.js)
  const [hole] = groundHoles(layout); // the cattle grid's pit (#1480): its walls and floor are built in its place (driveProps.ts)
  const groundHole = new THREE.Vector4(...(hole ? [hole.minX, hole.minZ, hole.maxX, hole.maxZ] as const : [1e6, 1e6, 1e6 + 1, 1e6 + 1] as const));
  // And the pits under the Moor's two on Back Lane (#1760), which lie across it at its own angle: each one's middle and the lane's way there, and half its length and width.
  const grids = laneGridsFor(layout, roadNetwork(layout));
  const laneHoles = Array.from({ length: LANE_HOLES }, (_, i) => (grids[i] ? new THREE.Vector4(grids[i].x, grids[i].z, grids[i].tx, grids[i].tz) : new THREE.Vector4(1e6, 1e6, 1, 0)));
  const laneHoleHalf = new THREE.Vector2((grids[0]?.length ?? 0) / 2, grids[0]?.half ?? 0);
  // Each side of the lane's bridge (#1724): the metre in which the ground falls from the road to the brook's bed isn't drawn, as the bridge's wall
  // stands there with a bank of its own run level on to it (laneBridge.ts), or it would hang over the arch's mouth as a green slope. The bridge's middle, the arch's line and how far along the wall.
  const bridge = heights.brook?.span();
  const bridgeCut = new THREE.Vector4(...(bridge ? [bridge.x, bridge.z, bridge.slope, BRIDGE_CUT.along] as const : [1e6, 1e6, 0, 0] as const));
  // The yard's slab close to (#1404): the concrete kit's bays, laid over its rectangle, and the drain's gutter cut out of the ground for its own mesh.
  const slabRect = layout.farmstead?.slab;
  const drain = layout.farmstead?.yard?.drain;
  const yardMap = slabRect ? yardBaysTexture() : blank;
  yardMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const yard = {
    map: yardMap,
    rect: new THREE.Vector4(...(slabRect ? [slabRect.minX, slabRect.minZ, slabRect.maxX, slabRect.maxZ] as const : [1e6, 1e6, 1e6 + 1, 1e6 + 1] as const)),
    cut: new THREE.Vector4(...(slabRect && drain ? [drain.x - GUTTER_CUT, Math.min(drain.z0, drain.z1), drain.x + GUTTER_CUT, Math.max(drain.z0, drain.z1)] as const : [1e6, 1e6, 1e6 + 1, 1e6 + 1] as const)),
  };
  const shared: GroundShared = {
    detailTex,
    yard,
    quarryRect,
    pitHole,
    groundHole,
    laneHoles,
    laneHoleHalf,
    bridgeCut,
    frost,
    snow,
    roadWet,
    skyTint,
    hayPatch,
    snowClear,
    lawnPatch,
    moorPatch,
    wear: { map: wearTex, index: wearIndexTex, origin: new THREE.Vector2(wear.originX, wear.originZ), tile: wear.tileSize, dims: new THREE.Vector2(wear.dimX, wear.dimZ), atlas: wear.atlasSize },
    roadMud: { map: roadMudTex, origin: new THREE.Vector2(mudData.minX, mudData.minZ), size: new THREE.Vector2(mudData.sizeX, mudData.sizeZ) },
  };

  // Every ground material (the overview's, and one for each tile painted), so the wet can darken them all. They share one program.
  const materials = new Set<THREE.MeshStandardMaterial>();
  let wet = 0;
  const wetten = (m: THREE.MeshStandardMaterial): void => {
    m.color.setScalar(1 - 0.24 * wet);
    m.roughness = DRY_ROUGHNESS + (SOAKED_ROUGHNESS - DRY_ROUGHNESS) * wet; // the bogs' and the tarmac's own shine starts from this; the turf's is put back (wetGround.ts)
  };
  // Where the tarmac is, for the shine (roadWet.js): the farm road, the lane and the village's streets, a texture over the ground it was made for
  // and none (a blank texel far away) where there is no road.
  const noTarmac = { map: blank, origin: new THREE.Vector2(1e6, 1e6), size: new THREE.Vector2(1, 1) };
  const tarmacBoxes = fields.tarmacBoxes();
  const tarmacTexture = (data: Uint8Array, nx: number, nz: number): THREE.DataTexture => {
    const texture = new THREE.DataTexture(data, nx, nz, THREE.RedFormat);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    return texture;
  };
  // What one material's painting covers, as uniforms it keeps, so a pooled one can be pointed at another tile by setting them.
  const ownUniforms = (win: Bounds): OwnUniforms => ({
    origin: new THREE.Vector2(win.minX, win.minZ),
    size: new THREE.Vector2(win.maxX - win.minX, win.maxZ - win.minZ),
    tarmacMap: { value: noTarmac.map },
    tarmacOrigin: { value: noTarmac.origin },
    tarmacSize: { value: noTarmac.size },
  });
  const makeMaterial = (map: THREE.Texture, own: OwnUniforms, part: Partial<GroundShared> = {}): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: DRY_ROUGHNESS });
    addDetailLayer(m, { ...shared, ...part }, own);
    wetten(m);
    materials.add(m);
    return m;
  };

  // The overview: the whole of the ground painted coarsely, once, for the tiles not painted yet and for what is too far to need more.
  const ovScale = overviewScale(bounds);
  const ovCanvas = document.createElement('canvas');
  ovCanvas.width = Math.ceil((bounds.maxX - bounds.minX) * ovScale);
  ovCanvas.height = Math.ceil((bounds.maxZ - bounds.minZ) * ovScale);
  timed('terrain · overview painted', () => { for (const _ of paintGround(plan, paintContext(context2d(ovCanvas, 'the ground'), bounds, ovScale))); });
  const ovMask = tarmacMask(fields.tarmacAt, bounds, 2, tarmacBoxes); // two metres a texel is as fine as the overview needs
  const ovOwn = ownUniforms(bounds);
  if (ovMask) {
    ovOwn.tarmacMap.value = tarmacTexture(ovMask.data, ovMask.nx, ovMask.nz);
    ovOwn.tarmacOrigin.value = new THREE.Vector2(ovMask.minX, ovMask.minZ);
    ovOwn.tarmacSize.value = new THREE.Vector2(ovMask.sizeX, ovMask.sizeZ);
  }
  const overviewMat = makeMaterial(groundTexture(ovCanvas), ovOwn);

  // The tiles. A tile's mesh is made the first time it is wanted, and its geometry refilled in place when its edges change or swapped for
  // one of its new step's from the pool when its detail does, the old one going back to the pool.
  const mesh = new THREE.Group();
  mesh.name = 'terrainTiles';
  scene.add(mesh);
  const meshes = new Map<number, GroundMesh>();
  const meshKeys = new Map<number, string>(); // tile id -> the pool its mesh's geometry came from
  const paintedTiles = new Map<number, PaintSlot>(); // tile id -> the paint slot it is painted in
  // Low-frequency tint, a little darker in the hedge shadow.
  const tint = (x: number, z: number): number => (0.92 + 0.08 * Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.06)) * (fields.hedgeDistance(x, z) < 4 ? 0.82 : 1);
  // The bank on to the walls of the lane's bridge, in the cut's place (#1724): the ground's own paint, so its turf, mud, frost and snow run up to the stone.
  // Painted for itself at a tile's full fineness, as its edge lies along a tile's: in the overview's pixel a metre the brook's silt stopped dead at the line between them.
  if (bridge && heights.brook) {
    const [across, along] = [BRIDGE_CUT.to + 2, BRIDGE_CUT.along + 3];
    const win = { minX: Math.floor(bridge.x - across), maxX: Math.ceil(bridge.x + across), minZ: Math.floor(bridge.z - along), maxZ: Math.ceil(bridge.z + along) };
    const canvas = Object.assign(document.createElement('canvas'), { width: (win.maxX - win.minX) * PAINT_PX, height: (win.maxZ - win.minZ) * PAINT_PX });
    timed('terrain · bridge bank painted', () => { for (const _ of paintGround(plan, paintContext(context2d(canvas, 'the bank at the lane\'s bridge'), win, PAINT_PX))); });
    const bank = new THREE.Mesh(bridgeBank(bridge, heights.heightAt, heights.brook.levelAt(bridge.x) - BRIDGE_BED, tint), makeMaterial(groundTexture(canvas), ownUniforms(win), { bridgeCut: new THREE.Vector4(1e6, 1e6, 0, 0) }));
    bank.name = 'bridgeBank';
    bank.receiveShadow = true;
    scene.add(bank);
  }
  const { tiles, cols, rows } = cutTiles(bounds);
  const pool = { geometries: new Map<string | undefined, THREE.BufferGeometry[]>(), slots: new Map<string, PaintSlot[]>(), made: 0, grown: 0 }; // `grown`: made in play because a pool ran dry, which is a fault
  const indexes = new Map<string, THREE.BufferAttribute>(); // `<nx>x<nz>` -> the index every tile mesh that size shares
  const geometryFor = (tile: Bounds, step: number): THREE.BufferGeometry => {
    const nx = (tile.maxX - tile.minX) / step;
    const nz = (tile.maxZ - tile.minZ) / step;
    const count = (nx + 1) * (nz + 1);
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const ik = `${nx}x${nz}`;
    const index = indexes.get(ik) ?? new THREE.BufferAttribute(tileIndices(nx, nz), 1);
    if (!indexes.has(ik)) indexes.set(ik, index);
    geo.setIndex(index);
    return geo;
  };
  const takeGeometry = (key: string, tile: Bounds, step: number): THREE.BufferGeometry => {
    const had = pool.geometries.get(key)?.pop();
    if (had) return had;
    pool.grown++;
    return geometryFor(tile, step);
  };
  const giveGeometry = (key: string | undefined, geo: THREE.BufferGeometry): void => {
    const list = pool.geometries.get(key) ?? [];
    if (!pool.geometries.has(key)) pool.geometries.set(key, list);
    list.push(geo);
  };
  const tileSet = new TileSet(tiles, cols, rows, params, {
    // A mesh for the step is to be had when the tile already has one of it (refilled in place) or the pool has one free.
    canBuild: (tile, step) => {
      const key = `${tileShape(tile)}@${step}`;
      return meshKeys.get(tile.id) === key || (pool.geometries.get(key)?.length ?? 0) > 0;
    },
    build(tile, step, edges) {
      const key = `${tileShape(tile)}@${step}`;
      let m = meshes.get(tile.id);
      const geo = m && meshKeys.get(tile.id) === key ? m.geometry : takeGeometry(key, tile, step);
      const a = geo.attributes;
      tileMeshData(grid, tile, step, edges, tint, null, { positions: floats(geo, 'position'), normals: floats(geo, 'normal'), colors: floats(geo, 'color') });
      a.position.needsUpdate = a.normal.needsUpdate = a.color.needsUpdate = true;
      geo.computeBoundingSphere();
      if (!m) {
        m = new THREE.Mesh(geo, paintedTiles.get(tile.id)?.material ?? overviewMat);
        m.receiveShadow = true;
        m.name = 'terrain';
        m.userData.placed = true; // never moved: its vertices are where the ground is (standStill.ts)
        meshes.set(tile.id, m);
        mesh.add(m);
      } else if (m.geometry !== geo) {
        giveGeometry(meshKeys.get(tile.id), m.geometry);
        m.geometry = geo;
      }
      meshKeys.set(tile.id, key);
    },
    // The far tiles of a region drawn as one mesh (#753), copied from their own meshes, which are hidden while it draws them.
    canMerge: (tile) => !paintedTiles.has(tile.id),
    merge(region, members) {
      const rm = regionMeshes.get(region.id);
      if (!rm) return;
      const inIt = new Set(members.map((t) => t.id));
      for (const t of region.tiles) {
        const m = meshes.get(t.id);
        if (m) m.visible = !inIt.has(t.id);
      }
      const geo = rm.geometry;
      const a = geo.attributes;
      const parts = members.map((t) => {
        const g = meshes.get(t.id)?.geometry;
        if (!g) throw new TypeError(`ground tile ${t.id} merged before it was built`); // reading its geometry threw
        return { positions: floats(g, 'position'), normals: floats(g, 'normal'), colors: floats(g, 'color'), index: indexOf(g).array };
      });
      const index = indexOf(geo);
      const r = mergeTileData(parts, { positions: floats(geo, 'position'), normals: floats(geo, 'normal'), colors: floats(geo, 'color'), index: index.array });
      a.position.needsUpdate = a.normal.needsUpdate = a.color.needsUpdate = index.needsUpdate = true;
      geo.setDrawRange(0, r.indices);
      // Round what it draws, not the whole of its arrays: what is past the draw range is left from an earlier merge, or nothing.
      if (r.vertices) {
        if (!geo.boundingSphere) throw new TypeError('a region of ground without its bounds'); // (made with them) setting them threw
        geo.boundingSphere.center.set((r.min[0] + r.max[0]) / 2, (r.min[1] + r.max[1]) / 2, (r.min[2] + r.max[2]) / 2);
        geo.boundingSphere.radius = Math.hypot(r.max[0] - r.min[0], r.max[1] - r.min[1], r.max[2] - r.min[2]) / 2;
      }
      rm.visible = r.indices > 0;
    },
  });
  // A mesh for each region, made now at the most it can hold at the coarsest step it merges from (#753), so a merge in play makes nothing.
  const regionMeshes = new Map<string, GroundMesh>();
  timed('terrain · regions', () => {
    for (const region of tileSet.regions) {
      const { vertices, indices } = regionCapacity(region, GROUND_PARAM_RANGES.mergeStep[0]);
      if (!vertices) continue;
      const geo = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(vertices * 3), 3));
      geo.setIndex(new THREE.BufferAttribute(vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices), 1));
      geo.setDrawRange(0, 0);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(region.cx, 0, region.cz), REGION_TILES * TILE_SIZE); // never small enough to be taken for a speck (farDetail.ts) before its first merge
      const m = new THREE.Mesh(geo, overviewMat);
      m.receiveShadow = true;
      m.name = 'terrain';
      m.userData.placed = true;
      m.visible = false;
      regionMeshes.set(region.id, m);
      mesh.add(m);
    }
  });

  // The painting of tiles at full size, a little at a time as you come near (groundPaint.js), each in a slot from the pool: a canvas, its
  // texture, a tarmac map and the material that draws them, pointed at the tile through its uniforms.
  const slotFor = (tile: Bounds): PaintSlot => {
    const win = paintWindow(tile);
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round((win.maxX - win.minX) * PAINT_PX), height: Math.round((win.maxZ - win.minZ) * PAINT_PX) });
    const texture = groundTexture(canvas);
    const tnx = Math.ceil((win.maxX - win.minX) / 0.5); // the tarmac mask's size, as tarmacMaskSteps works it out at 0.5 m a texel
    const tnz = Math.ceil((win.maxZ - win.minZ) / 0.5);
    const tarmacData = new Uint8Array(tnx * tnz);
    const tarmac = { map: tarmacTexture(tarmacData, tnx, tnz), origin: new THREE.Vector2(), size: new THREE.Vector2() };
    const own = ownUniforms(win);
    return { shape: tileShape(tile), canvas, texture, tarmac, tarmacData, own, material: makeMaterial(texture, own) };
  };
  const takeSlot = (tile: Bounds): PaintSlot => {
    const had = pool.slots.get(tileShape(tile))?.pop();
    if (had) return had;
    pool.grown++;
    return slotFor(tile);
  };
  const giveSlot = (slot: PaintSlot): void => {
    const list = pool.slots.get(slot.shape) ?? [];
    if (!pool.slots.has(slot.shape)) pool.slots.set(slot.shape, list);
    list.push(slot);
  };
  // Made now, at load: enough of each for the most that can be wanted at once (groundTiles.js `tilePoolSizes`, groundPaint.js `paintPoolSizes`).
  timed('terrain · pools', () => {
    const byShape = new Map(tiles.map((t) => [tileShape(t), t]));
    const tileOf = (shape: string): Tile => {
      const t = byShape.get(shape);
      if (!t) throw new TypeError(`no ground tile of shape ${shape}`); // reading its size threw
      return t;
    };
    for (const [key, n] of tilePoolSizes(tiles, bounds, params)) {
      const [shape, step] = key.split('@');
      for (let i = 0; i < n; i++) giveGeometry(key, geometryFor(tileOf(shape), Number(step)));
      pool.made += n;
    }
    for (const [shape, n] of paintPoolSizes(tiles, bounds, params)) {
      for (let i = 0; i < n; i++) giveSlot(slotFor(tileOf(shape)));
      pool.made += n;
    }
  });
  const paintSet = new PaintSet<TilePaintJob>(tiles, params, {
    begin(tile) {
      const win = paintWindow(tile);
      const slot = takeSlot(tile);
      const canvas = slot.canvas;
      const ctx = context2d(canvas, 'a ground tile');
      ctx.reset?.();
      const painting = paintGround(plan, paintContext(ctx, win, PAINT_PX));
      const roadMask = tarmacMaskSteps(fields.tarmacAt, win, 0.5, tarmacBoxes);
      let painted = false;
      const job: TilePaintJob = {
        win, slot, canvas, mask: null, painting, roadMask,
        step: () => {
          if (!painted) painted = !!painting.next().done;
          else {
            const r = roadMask.next();
            if (r.done) job.mask = r.value;
            return !!r.done;
          }
          return false;
        },
      };
      return job;
    },
    finish(tile, job) {
      const { slot, win, mask } = job;
      slot.texture.needsUpdate = true;
      slot.own.origin.set(win.minX, win.minZ);
      slot.own.size.set(win.maxX - win.minX, win.maxZ - win.minZ);
      let tarmac: { map: THREE.Texture, origin: THREE.Vector2, size: THREE.Vector2 } = noTarmac;
      if (mask) {
        if (mask.data.length === slot.tarmacData.length) slot.tarmacData.set(mask.data);
        else {
          // Never expected: the slot's map is sized as the mask is worked out. Made afresh rather than drawn wrong.
          pool.grown++;
          slot.tarmacData = mask.data;
          slot.tarmac.map.dispose();
          slot.tarmac.map = tarmacTexture(mask.data, mask.nx, mask.nz);
        }
        slot.tarmac.map.needsUpdate = true;
        slot.tarmac.origin.set(mask.minX, mask.minZ);
        slot.tarmac.size.set(mask.sizeX, mask.sizeZ);
        tarmac = slot.tarmac;
      }
      slot.own.tarmacMap.value = tarmac.map;
      slot.own.tarmacOrigin.value = tarmac.origin;
      slot.own.tarmacSize.value = tarmac.size;
      wetten(slot.material);
      // Uploaded now, in the frame that painted it and counted in its time, not whenever it is first drawn.
      renderer.initTexture(slot.texture);
      if (mask) renderer.initTexture(slot.tarmac.map);
      paintedTiles.set(tile.id, slot);
      const m = meshes.get(tile.id);
      if (m) m.material = slot.material;
      tileSet.touch(tile); // drawn by itself now, if it was in its region's mesh
    },
    drop(tile) {
      const slot = paintedTiles.get(tile.id);
      if (!slot) return;
      paintedTiles.delete(tile.id);
      const m = meshes.get(tile.id);
      if (m) m.material = overviewMat;
      tileSet.touch(tile); // free to join its region's mesh again
      giveSlot(slot);
    },
    abandon: (tile, job) => giveSlot(job.slot),
  });

  scene.add(timed('terrain · outer ring', () => createOuterRing(layout, bounds, heights, fields, grid)));
  // The far landscape (#708) carries on from the ring's edge out to the hills.
  scene.add(timed('terrain · far land', () => createFarLand({ layout, bounds, heights, renderer })));

  return {
    mesh,
    collider,
    bounds,
    grid,
    tileSet,
    paintSet,
    /** Builds the tiles round (x, z) that the start screen can hide. */
    prime: (x: number, z: number): void => {
      tileSet.prime(x, z);
      paintSet.prime(x, z);
    },
    /** Builds and paints, a slice at a time, what the view from (x, z) wants: where the camera is when play starts (#1817). */
    primeView: async (x: number, z: number, pause?: () => unknown, stop?: () => boolean) => ({ built: await tileSet.primeView(x, z, { pause, stop }), painted: await paintSet.primeView(x, z, { pause, stop }) }),
    /** Keeps the tiles as fine as the distance wants, building a few a frame, and painted as you come near them. */
    update: (x: number, z: number): void => {
      tileSet.update(x, z);
      paintSet.update(x, z);
    },
    /** How the painting is getting on: tiles painted at full size, those waiting, the time it has taken. */
    paintStats: () => paintSet.stats(),
    /** The pools the tiles and their paintings come from: how many were made at load, and how many in play because one ran dry (a fault). */
    poolStats: () => ({ made: pool.made, grown: pool.grown, freeGeometries: [...pool.geometries.values()].reduce((n, l) => n + l.length, 0), freeSlots: [...pool.slots.values()].reduce((n, l) => n + l.length, 0) }),
    /** Darkens the ground as it wets (0..1), every material of it. */
    setWet: (w: number): void => {
      if (w === wet) return;
      wet = w;
      for (const m of materials) wetten(m);
    },
    hayPatch,
    snowClear,
    lawnPatch,
    moorPatch,
    pitHole,
    frost,
    snow,
    roadWet,
    skyTint,
    wearTexture: wearTex,
    wearIndexTexture: wearIndexTex,
    roadMudTexture: roadMudTex,
    meshHeightAt: (x: number, z: number) => grid.surfaceAt(x, z),
  };
}

/**
 * Multiplies a tiling greyscale texture over the diffuse colour in world space, and lays the worn ground and the road's mud over it. `shared` is
 * what every ground material reads alike; `own` is what this one's painting covers: the `origin` and `size` of its rectangle of ground (the map is
 * read through them, not through the mesh's uvs, so a tile can be given a painting of its own or the overview's) and the tarmac map over it, as
 * uniforms the material keeps (`tarmacMap`, `tarmacOrigin`, `tarmacSize`), so a pooled one is moved to another tile by setting them (#1803).
 */
export function addDetailLayer(
  material: THREE.MeshStandardMaterial, { detailTex, quarryRect, pitHole, groundHole, laneHoles, laneHoleHalf, bridgeCut, wear, roadMud, frost, snow, roadWet, skyTint, hayPatch, snowClear, lawnPatch, moorPatch, yard }: GroundShared,
  { origin, size, tarmacMap, tarmacOrigin, tarmacSize }: OwnUniforms,
): void {
  const scale = 0.45;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groundOrigin = { value: origin };
    shader.uniforms.groundSize = { value: size };
    shader.uniforms.detailMap = { value: detailTex };
    shader.uniforms.wearMap = { value: wear.map };
    shader.uniforms.wearIndex = { value: wear.index };
    shader.uniforms.wearOrigin = { value: wear.origin };
    shader.uniforms.wearTile = { value: wear.tile };
    shader.uniforms.wearDims = { value: wear.dims };
    shader.uniforms.wearAtlas = { value: wear.atlas };
    shader.uniforms.quarryRect = { value: quarryRect };
    shader.uniforms.pitHole = { value: pitHole };
    shader.uniforms.groundHole = { value: groundHole };
    shader.uniforms.laneHoles = { value: laneHoles };
    shader.uniforms.laneHoleHalf = { value: laneHoleHalf };
    shader.uniforms.bridgeCut = { value: bridgeCut };
    shader.uniforms.yardMap = { value: yard.map };
    shader.uniforms.yardRect = { value: yard.rect };
    shader.uniforms.yardCut = { value: yard.cut };
    shader.uniforms.uFrost = frost;
    shader.uniforms.uSnow = snow;
    shader.uniforms.uRoadWet = roadWet;
    shader.uniforms.uSkyTint = skyTint;
    shader.uniforms.hayMap = hayPatch.map;
    shader.uniforms.hayOrigin = hayPatch.origin;
    shader.uniforms.haySize = hayPatch.size;
    shader.uniforms.hayTrackMap = hayPatch.trackMap;
    shader.uniforms.hayTrackOrigin = hayPatch.trackOrigin;
    shader.uniforms.hayTrackSize = hayPatch.trackSize;
    shader.uniforms.snowClearMap = snowClear.map;
    shader.uniforms.snowClearOrigin = snowClear.origin;
    shader.uniforms.snowClearSize = snowClear.size;
    shader.uniforms.snowClearCell = snowClear.cell;
    shader.uniforms.lawnMap = lawnPatch.map;
    shader.uniforms.lawnOrigin = lawnPatch.origin;
    shader.uniforms.lawnSize = lawnPatch.size;
    shader.uniforms.moorRect = moorPatch.rect;
    shader.uniforms.moorColour = moorPatch.colour;
    shader.uniforms.moorLeaf = moorPatch.leaf;
    shader.uniforms.moorEdge = moorPatch.edge;
    shader.uniforms.moorPeat = moorPatch.peat;
    shader.uniforms.moorReach = moorPatch.reach;
    shader.uniforms.tarmacMap = tarmacMap;
    shader.uniforms.tarmacOrigin = tarmacOrigin;
    shader.uniforms.tarmacSize = tarmacSize;
    shader.uniforms.roadMudMap = { value: roadMud.map };
    shader.uniforms.roadMudOrigin = { value: roadMud.origin };
    shader.uniforms.roadMudSize = { value: roadMud.size };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 groundOrigin;\nuniform vec2 groundSize;\nvarying vec2 vWorldXZ;\nvarying float vWorldY;\nvarying vec3 vWorldN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;\nvWorldN = normalize(mat3(modelMatrix) * objectNormal);\nvMapUv = (vWorldXZ - groundOrigin) / groundSize;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D yardMap;\nuniform vec4 yardRect;\nuniform vec4 yardCut;\nuniform vec4 bridgeCut;\nuniform vec4 laneHoles[' + LANE_HOLES + '];\nuniform vec2 laneHoleHalf;\nuniform sampler2D detailMap;\nuniform sampler2D wearMap;\nuniform sampler2D wearIndex;\nuniform vec2 wearOrigin;\nuniform float wearTile;\nuniform vec2 wearDims;\nuniform float wearAtlas;\nuniform sampler2D roadMudMap;\nuniform vec2 roadMudOrigin;\nuniform vec2 roadMudSize;\nuniform float uFrost;\nuniform float uSnow;\nuniform float uRoadWet;\nuniform vec3 uSkyTint;\nuniform sampler2D hayMap;\nuniform vec2 hayOrigin;\nuniform vec2 haySize;\nuniform sampler2D hayTrackMap;\nuniform vec2 hayTrackOrigin;\nuniform vec2 hayTrackSize;\nuniform sampler2D lawnMap;\nuniform vec2 lawnOrigin;\nuniform vec2 lawnSize;\nuniform vec4 moorRect;\nuniform vec3 moorColour;\nuniform vec3 moorLeaf;\nuniform float moorEdge[' + (MOOR_EDGES + 1) + '];\nuniform vec4 moorPeat[' + MOOR_PEAT + '];\nuniform float moorReach;\nuniform sampler2D tarmacMap;\nuniform vec2 tarmacOrigin;\nuniform vec2 tarmacSize;\nuniform vec4 quarryRect;\nuniform vec4 pitHole;\nuniform vec4 groundHole;\nvarying vec2 vWorldXZ;\nvarying float vWorldY;\nvarying vec3 vWorldN;' + CLEARED_GROUND_HEAD)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (vWorldXZ.x > pitHole.x && vWorldXZ.x < pitHole.z && vWorldXZ.y > pitHole.y && vWorldXZ.y < pitHole.w) discard; // the inspection pit is a hole in the floor
        if (vWorldXZ.x > groundHole.x && vWorldXZ.x < groundHole.z && vWorldXZ.y > groundHole.y && vWorldXZ.y < groundHole.w) discard; // the cattle grid's pit (#1480)
        for (int i = 0; i < ${LANE_HOLES}; i++) { // the Moor's grids' (#1760)
          vec2 gridOff = vWorldXZ - laneHoles[i].xy;
          if (abs(dot(gridOff, laneHoles[i].zw)) < laneHoleHalf.x && abs(gridOff.y * laneHoles[i].z - gridOff.x * laneHoles[i].w) < laneHoleHalf.y) discard;
        }
        float bridgeOut = abs(vWorldXZ.x - bridgeCut.x);
        if (bridgeOut > ${BRIDGE_CUT.from.toFixed(2)} && bridgeOut < ${BRIDGE_CUT.to.toFixed(2)} && abs(vWorldXZ.y - bridgeCut.y - bridgeCut.z * (vWorldXZ.x - bridgeCut.x)) < bridgeCut.w) discard; // by the lane's bridge (#1724)
        float detail = texture2D(detailMap, vWorldXZ * ${scale.toFixed(3)}).r;
        float detail2 = texture2D(detailMap, vWorldXZ * ${(scale * 0.13).toFixed(3)}).r;
        diffuseColor.rgb *= mix(0.72, 1.28, detail) * mix(0.85, 1.15, detail2);
        // The yard's slab close to (#1404): the drain's gutter is its own mesh, so the ground isn't drawn over it; the rest takes the bays' joints, brushing
        // and cracks, 12 m at a time, each 12 m mirrored by a hash of its cell so it doesn't repeat (the joints fall on the same lines either way).
        if (vWorldXZ.x > yardCut.x && vWorldXZ.x < yardCut.z && vWorldXZ.y > yardCut.y && vWorldXZ.y < yardCut.w) discard;
        if (vWorldXZ.x > yardRect.x && vWorldXZ.x < yardRect.z && vWorldXZ.y > yardRect.y && vWorldXZ.y < yardRect.w) {
          vec2 yardT = vWorldXZ / 12.0;
          vec2 yardCell = floor(yardT);
          vec2 yardFlip = step(0.5, fract(sin(vec2(dot(yardCell, vec2(12.9898, 78.233)), dot(yardCell, vec2(39.3468, 11.135)))) * 43758.5453));
          vec2 yardUv = mix(fract(yardT), 1.0 - fract(yardT), yardFlip);
          diffuseColor.rgb *= textureGrad(yardMap, yardUv, dFdx(yardT), dFdy(yardT)).r * 2.0;
        }
        // The pit's gravel: the painted ground is about ten pixels a metre, so the walls would show their texels. Fine grit goes over it from the
        // detail map in all three planes (weighted by the face's lean), so a steep wall is as sharp as the floor and nothing stretches.
        float pitIn = step(quarryRect.x, vWorldXZ.x) * step(vWorldXZ.x, quarryRect.z) * step(quarryRect.y, vWorldXZ.y) * step(vWorldXZ.y, quarryRect.w);
        if (pitIn > 0.0) {
          vec3 tw = pow(abs(vWorldN), vec3(4.0));
          tw /= tw.x + tw.y + tw.z;
          vec3 wp = vec3(vWorldXZ.x, vWorldY, vWorldXZ.y);
          float gritA = texture2D(detailMap, wp.zy * 2.6).r * tw.x + texture2D(detailMap, wp.xz * 2.6).r * tw.y + texture2D(detailMap, wp.xy * 2.6).r * tw.z;
          float gritB = texture2D(detailMap, wp.zy * 7.3 + 0.31).r * tw.x + texture2D(detailMap, wp.xz * 7.3 + 0.31).r * tw.y + texture2D(detailMap, wp.xy * 7.3 + 0.31).r * tw.z;
          diffuseColor.rgb *= mix(0.5, 1.5, gritA * 0.45 + gritB * 0.55);
          // The walls' bedding (#1004): fine partings read from the detail map by the height in the world and only slowly along the wall, so they
          // run level whatever the slope, faint, and only where the ground is steep enough to be a face (not the floor, the field or the heaps' tops).
          float face = 1.0 - smoothstep(0.62, 0.86, vWorldN.y);
          float bedding = texture2D(detailMap, vec2(vWorldY * 1.9, (vWorldXZ.x + vWorldXZ.y) * 0.013)).r;
          diffuseColor.rgb *= mix(1.0, mix(0.9, 1.07, bedding), face);
        }
        // The hay meadow (hayMask.js): long green grass, pale stubble in swaths once cut, a darker tan once baled, one surface with the field round it.
        // The picture is read through a wobble and a noise threshold, so the edge and the cut cells' borders are ragged, never a straight line.
        vec2 hayWarp = (vec2(texture2D(detailMap, vWorldXZ * 0.31).r, texture2D(detailMap, vWorldXZ * 0.27 + 0.37).r) - 0.5) * 2.2;
        vec4 hayS = texture2D(hayMap, (vWorldXZ + hayWarp - hayOrigin) / haySize);
        float hayNoise = texture2D(detailMap, vWorldXZ * 0.8).r * 0.6 + texture2D(detailMap, vWorldXZ * 0.09).r * 0.4 - 0.5;
        float hayIn = smoothstep(0.38, 0.62, hayS.a + hayNoise * 0.55);
        float hayCut = smoothstep(0.4, 0.6, hayS.r + hayNoise * 0.5);
        float hayBaled = smoothstep(0.4, 0.6, hayS.g + hayNoise * 0.5);
        float hayGrain = texture2D(detailMap, vWorldXZ * 2.1).r;
        float hayStripe = 0.5 + 0.5 * sin(vWorldXZ.x * 1.9635 + hayNoise * 1.5);
        vec3 hayCol = mix(vec3(0.17, 0.27, 0.05) * mix(0.8, 1.25, hayGrain) * mix(0.9, 1.1, detail2), vec3(0.58, 0.47, 0.2) * mix(0.78, 1.22, hayGrain) * mix(0.84, 1.1, hayStripe) * mix(0.85, 1.15, detail), hayCut);
        hayCol = mix(hayCol, vec3(0.44, 0.34, 0.13) * mix(0.8, 1.2, hayGrain) * mix(0.85, 1.15, detail), hayBaled);
        vec2 hayTrackUv = (vWorldXZ - hayTrackOrigin) / hayTrackSize;
        float hayTrackIn = step(0.0, hayTrackUv.x) * step(hayTrackUv.x, 1.0) * step(0.0, hayTrackUv.y) * step(hayTrackUv.y, 1.0);
        float hayPressed = texture2D(hayTrackMap, hayTrackUv).r * hayTrackIn * (1.0 - hayCut);
        hayCol = mix(hayCol, vec3(0.42, 0.5, 0.2) * mix(0.9, 1.1, hayGrain), hayPressed * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, hayCol, hayIn * 0.94);
        // A mown lawn's stripes (mowView.ts, #1401), in lanes: the grass itself lighter where it was cut going up the lawn and darker coming back,
        // as the blades lie away from you or towards you, so its own mottle shows through both.
        vec4 lawnS = texture2D(lawnMap, (vWorldXZ - lawnOrigin) / lawnSize);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 1.3, 1.08), lawnS.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.82, 0.72), lawnS.g);
        // The Moor's heather past where its plants are drawn (#2210), coming in as they go out. Seen this low a plant hides many metres of ground behind it, so paint laid flat
        // can't carry a stand on: the plants' tops are looked for where the way you look crosses three heights over the ground, and hide it as the real ones do. The paint is its
        // own map of the stands, as every texture a ground material may have is taken: of the rest only the cut peat is as red and as blue for its green (moorPaint.ts).
        if (vWorldXZ.x > moorRect.x && vWorldXZ.x < moorRect.z && vWorldXZ.y > moorRect.y && vWorldXZ.y < moorRect.w) {
          float moorOff = length(vViewPosition);
          float moorOut = moorOff * 75.0 / moorReach; // as far out as it would be with the plants drawn to their usual 75 m
          float moorRow = clamp((vWorldXZ.y - moorRect.y) / (moorRect.w - moorRect.y), 0.0, 0.9999) * ${MOOR_EDGES.toFixed(1)};
          float moorIn = smoothstep(0.0, 6.0, mix(moorEdge[int(moorRow)], moorEdge[int(moorRow) + 1], fract(moorRow)) - vWorldXZ.x);
          for (int i = 0; i < ${MOOR_PEAT}; i++) {
            vec2 along = moorPeat[i].zw - moorPeat[i].xy;
            vec2 from = vWorldXZ - moorPeat[i].xy;
            moorIn *= smoothstep(4.5, 6.5, length(from - along * clamp(dot(from, along) / max(dot(along, along), 1.0), 0.0, 1.0)));
          }
          float moorG = max(diffuseColor.g, 0.002);
          float moorRed = diffuseColor.r / moorG;
          float moorBlue = diffuseColor.b / moorG;
          float moorFar = moorIn * smoothstep(38.0, 68.0, moorOut);
          float moorDead = clamp((moorColour.r - moorColour.g) * 8.0, 0.0, 1.0) * step(moorColour.b, moorColour.g); // from autumn to spring, when the moss and the wet grass turn to straw
          if (moorFar > 0.0 && moorRed > 0.92) {
            float stand = smoothstep(${STAND_TOLD.red.map((v) => v.toFixed(3)).join(', ')}, moorRed) * smoothstep(${STAND_TOLD.blue.map((v) => v.toFixed(3)).join(', ')}, moorBlue) * smoothstep(0.012, 0.024, moorG);
            float trodden = smoothstep(0.42, 0.5, moorBlue) * smoothstep(0.14, 0.2, moorG); // the sheep tracks, which stay bare
            float cover = smoothstep(0.92, 1.1, moorRed) * mix(0.36, 1.0, stand) * (1.0 - trodden); // it grows thinly all over the heath and thick in the stands
            vec3 toEye = cameraPosition - vec3(vWorldXZ.x, vWorldY, vWorldXZ.y);
            vec2 perMetre = toEye.xz / max(dot(toEye, vWorldN), 0.02 * moorOff); // how far towards you the way you look is a metre up
            float grain = log2(max(2.0, 256.0 * 0.021 * 2.2 * min(length(dFdx(vWorldXZ)), length(dFdy(vWorldXZ))))); // as sharp as it is across the view, not along it
            float top = 0.0;
            float high = 0.0;
            for (int i = 0; i < 3; i++) {
              float up = 0.42 - 0.14 * float(i);
              float n = textureLod(detailMap, (vWorldXZ + perMetre * up) * 0.021, grain).r;
              float grown = smoothstep(-0.05, 0.05, n - 0.53 - 0.36 * up - 0.2 * (1.0 - cover)) * (1.0 - top);
              high += grown * (1.0 - 0.5 * float(i));
              top += grown;
            }
            float kind = texture2D(detailMap, vWorldXZ.yx * 0.013 + 0.3).r; // which clumps are greener, as heatherMaterial has them
            vec3 standCol = mix(moorLeaf * 0.5, moorColour * vec3(0.43, 0.46, 0.35), clamp(0.05 + 0.7 * high / max(top, 0.001) + (kind - 0.62) * 1.5, 0.0, 0.85)); // the flowers over the top, the leaves and the shade down its side
            float shoots = textureLod(detailMap, vWorldXZ * 0.11, max(0.0, grain + 1.3)).r;
            standCol *= mix(0.55, 1.4, smoothstep(0.5, 0.74, shoots)); // and the dark between its shoots
            vec3 between = mix(diffuseColor.rgb, vec3(0.1, 0.072, 0.037), 0.6); // the wet ground and the moss lose their green with the distance
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(between, standCol, top * smoothstep(0.02, 0.2, cover)), moorFar * smoothstep(0.92, 1.05, moorRed) * (1.0 - 0.8 * trodden));
          }
          // And close to, the litter of a heath over all of it but the green verge: dead twigs and grit, wisps of straw grass and cushions of moss.
          float heath = smoothstep(0.92, 1.1, moorRed) * (1.0 - smoothstep(40.0, 75.0, moorOut)) * moorIn;
          if (heath > 0.0) {
            float litter = texture2D(detailMap, vWorldXZ * 2.3).r;
            float straw = texture2D(detailMap, vec2(vWorldXZ.x * 0.9 + vWorldXZ.y * 0.5, vWorldXZ.y * 2.6 - vWorldXZ.x * 1.4)).r;
            float moss = texture2D(detailMap, vWorldXZ * 0.37 + 0.41).r + (litter - 0.6) * 0.5;
            vec3 floorCol = diffuseColor.rgb * mix(0.35, 1.65, smoothstep(0.35, 0.85, litter));
            floorCol = mix(floorCol, vec3(0.3, 0.235, 0.115) * mix(0.6, 1.2, litter), 0.6 * smoothstep(0.66, 0.8, straw));
            floorCol = mix(floorCol, vec3(0.105, 0.1, 0.036) * mix(0.25, 1.75, smoothstep(0.35, 0.85, litter)), 0.62 * smoothstep(0.64, 0.86, moss));
            // In drifts a few strides over as well, which still show when the litter is too small to.
            float drift = texture2D(detailMap, vWorldXZ * 0.053 + 0.17, -1.0).r * 0.6 + texture2D(detailMap, vec2(vWorldXZ.y - vWorldXZ.x * 0.6, vWorldXZ.x + vWorldXZ.y * 0.6) * 0.017, -1.0).r * 0.4;
            floorCol = mix(floorCol, mix(vec3(0.13, 0.125, 0.045), vec3(0.15, 0.115, 0.06), moorDead) * mix(0.5, 1.5, litter), 0.6 * smoothstep(0.68, 0.76, drift + (litter - 0.6) * 0.12));
            floorCol = mix(floorCol, vec3(0.085, 0.055, 0.036) * mix(0.5, 1.5, litter), 0.6 * smoothstep(0.63, 0.55, drift + (litter - 0.6) * 0.12));
            diffuseColor.rgb = mix(diffuseColor.rgb, floorCol, heath);
          }
          float mossy = moorIn * smoothstep(0.72, 0.95, moorRed) * (1.0 - smoothstep(0.28, 0.4, moorBlue)) * smoothstep(6.0, 35.0, moorOff);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.18, 0.86, 1.25), mossy * (0.35 + 0.65 * moorDead)); // the flushes lose their green with the distance
        }
        // Ground the tyres have worn: churned brown where it's soft, dark and glossy where it's a bog, ragged at the edges.
        // Found through the table of tiles: where a tile has been worn its slot in the atlas, else nothing and the ground is as it was painted.
        vec2 wearTp = (vWorldXZ - wearOrigin) / wearTile;
        vec2 wearTi = floor(wearTp);
        float wearIn = step(0.0, wearTi.x) * step(0.0, wearTi.y) * step(wearTi.x, wearDims.x - 1.0) * step(wearTi.y, wearDims.y - 1.0);
        vec4 wearSlot = texture2D(wearIndex, (wearTi + 0.5) / wearDims);
        wearIn *= step(0.5, wearSlot.r * 255.0);
        vec2 wearTexel = (floor(wearSlot.rg * 255.0 + 0.5) - 1.0) * ${SLOT}.0 + (wearTp - wearTi) * ${TILE_CELLS}.0 + ${TILE_MARGIN}.0;
        vec4 wearS = texture2D(wearMap, wearTexel / wearAtlas) * wearIn;
        vec2 worn = wearS.rg;
        float rag = (texture2D(detailMap, vWorldXZ * 0.9).r - 0.5) * 0.4;
        float wornSoft = smoothstep(0.15, 0.55, worn.r + rag);
        float wornBog = smoothstep(0.25, 0.65, worn.g + rag);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.14, 0.085), wornSoft * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.06, 0.036), wornBog * 0.9);
        // Mud the tyres have carried onto the road: brown smears along their lines, broken up at the edges, the thick ones darker.
        vec2 mudUv = (vWorldXZ - roadMudOrigin) / roadMudSize;
        float mudIn = step(0.0, mudUv.x) * step(mudUv.x, 1.0) * step(0.0, mudUv.y) * step(mudUv.y, 1.0);
        float smear = texture2D(roadMudMap, mudUv).r * mudIn;
        float onRoad = smoothstep(0.04, 0.3, smear + rag * 0.5) * smoothstep(0.0, 0.03, smear);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.3, 0.23, 0.15), vec3(0.17, 0.12, 0.075), smoothstep(0.3, 0.9, smear)), onRoad * 0.85);
        // Frost on a freezing morning: white on the grass with a glitter of crystals, melted along the lines the tyres have rolled (the
        // wear map's blue) and gone where the ground is churned. It sits less thickly on the road.
        float thawed = wearS.b;
        float grain = texture2D(detailMap, vWorldXZ * 2.3).r;
        float patchy = 0.75 + 0.25 * (texture2D(detailMap, vWorldXZ * 0.07).r - 0.5) * 2.0;
        float frostAmt = uFrost * patchy * (1.0 - smoothstep(0.1, 0.6, thawed)) * (1.0 - wornSoft) * (1.0 - 0.45 * onRoad);
        float glitter = smoothstep(0.82, 1.0, texture2D(detailMap, vWorldXZ * 5.1).r) * frostAmt;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.94) * mix(0.9, 1.08, grain), frostAmt * 0.72) + vec3(0.25) * glitter;
        // Snow: it lies in patches at first and joins up as the cover grows. The tyres' lines and churned ground show through it
        // (the wear map), so tracks stay, and it lies a little thinner where mud has been on the road, and the tarmac takes more cover to whiten (it is grey-white first and goes first).
        float snowPatch = texture2D(detailMap, vWorldXZ * 0.11).r * 0.6 + texture2D(detailMap, vWorldXZ * 0.9).r * 0.4;
        float tarmacHere = texture2D(tarmacMap, (vWorldXZ - tarmacOrigin) / tarmacSize).r;
        // Where the snow blade has been it lies thinner (a dusting on the strip) and deeper on the ridge beside it (snowCoat.ts, #1344).${clearedGroundBody(RIDGE_MAX)}
        float snowLay = smoothstep(0.0, 0.25, snowHere * 1.5 - (snowPatch - 0.25) * 0.9 - 0.4 * tarmacHere);
        float snowAmt = snowLay * (1.0 - 0.7 * smoothstep(0.1, 0.5, thawed)) * (1.0 - 0.85 * wornSoft) * (1.0 - 0.3 * onRoad);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98) * mix(0.93, 1.04, grain), snowAmt * 0.93);
        // The banks of a ploughed strip and its ridge: shaded a little blue-grey where the snow's surface slopes, as it does under a grey sky.
        // Its crest is fresh pushed snow, a shade brighter than the field's.
        float snowBank = clamp(length(snowSlope) * 1.6, 0.0, 1.0) * snowAmt;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.7, 0.75, 0.84), snowBank);
        diffuseColor.rgb += vec3(0.06) * smoothstep(0.25, 0.8, clearS.g * ${RIDGE_MAX.toFixed(1)}) * snowAmt * (1.0 - snowBank);
        float snowGlint = smoothstep(0.86, 1.0, texture2D(detailMap, vWorldXZ * 6.3).r) * snowAmt;
        diffuseColor.rgb += vec3(0.12) * snowGlint;
        // Wet tarmac: dark and glossy, drying in patches (each spot has its own point at which it goes dull), not under frost, snow or mud.
        float dryPoint = clamp(0.5 + (texture2D(detailMap, vWorldXZ * 0.04).r * 0.7 + texture2D(detailMap, vWorldXZ * 0.17).r * 0.3 - 0.5) * 3.2, 0.05, 0.95);
        // The tarmac's map is soft at its edges: what lies over its middle line is road and what lies under is verge, or the road's shine ran out over the grass in a white fringe.
        float roadHere = smoothstep(0.4, 0.75, tarmacHere);
        float wetRoad = roadHere * smoothstep(dryPoint - 0.05, dryPoint + 0.1, uRoadWet) * (1.0 - 0.8 * onRoad) * (1.0 - frostAmt) * (1.0 - snowAmt);
        diffuseColor.rgb *= 1.0 - 0.45 * wetRoad;`,
      )
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${CLEARED_GROUND_NORMAL}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${WET_TURF_ROUGHNESS}\n        roughnessFactor *= 1.0 - 0.4 * wornBog;\n        roughnessFactor = mix(roughnessFactor, 0.55, frostAmt * 0.5);\n        roughnessFactor = mix(roughnessFactor, 0.85, snowAmt * 0.6);\n        roughnessFactor = mix(roughnessFactor, 0.08, wetRoad);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${WET_TURF_GLARE}`)
      // The sky in the wet road, strongest where you look along it.
      .replace('#include <opaque_fragment>', 'float skyLook = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);\n        outgoingLight += uSkyTint * wetRoad * (0.04 + 0.35 * skyLook);\n        #include <opaque_fragment>');
  };
}

function createOuterRing(
  layout: VillageShapeLayout & { outerMargin: number, neighbourLand?: NeighbourLand | null }, bounds: Bounds, heights: { heightAt(x: number, z: number): number }, fields: Pick<Fields, 'outside'>,
  grid: GroundGrid,
): THREE.Group {
  const m = layout.outerMargin;
  const minX = bounds.minX - m;
  const minZ = bounds.minZ - m;
  const spanX = bounds.maxX - bounds.minX + 2 * m;
  const spanZ = bounds.maxZ - bounds.minZ + 2 * m;
  const stepTarget = 4;
  const segX = Math.ceil(spanX / stepTarget);
  const segZ = Math.ceil(spanZ / stepTarget);
  const stepX = spanX / segX;
  const stepZ = spanZ / segZ;
  const nz = segZ + 1;
  const count = (segX + 1) * nz;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const indices: number[] = [];
  const inside = (ix: number, iz: number): boolean => {
    const x = minX + ix * stepX;
    const z = minZ + iz * stepZ;
    return x >= bounds.minX - 1e-3 && x <= bounds.maxX + 1e-3 && z >= bounds.minZ - 1e-3 && z <= bounds.maxZ + 1e-3;
  };
  const used = new Uint8Array(count); // the vertices a square of the ring uses: over half lie under the farm's own ground, where it draws none
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      if (inside(ix, iz) && inside(ix + 1, iz + 1) && inside(ix + 1, iz) && inside(ix, iz + 1)) continue;
      const a = ix * nz + iz;
      const b = a + 1;
      const c = a + nz;
      const d = c + 1;
      indices.push(a, b, c, c, b, d);
      used[a] = used[b] = used[c] = used[d] = 1;
    }
  }
  for (let ix = 0; ix <= segX; ix++) {
    for (let iz = 0; iz <= segZ; iz++) {
      const i = ix * nz + iz;
      const x = minX + ix * stepX;
      const z = minZ + iz * stepZ;
      // A vertex no square uses is never drawn: so the 1 m grid's height will do (#1107).
      if (!used[i]) {
        positions[i * 3] = x;
        const h = grid.surfaceAt(x, z);
        positions[i * 3 + 1] = Number.isNaN(h) ? heights.heightAt(x, z) : h; // a hair past the grid's edge, as `inside` allows
        positions[i * 3 + 2] = z;
        continue;
      }
      positions.set([x, heights.heightAt(x, z), z], i * 3);
      // Fading from the farm's grass just beyond its hedges, as the ground texture does (groundTexture.js). The village's own ground is grass all over (#1528).
      colors.set(patchColor(x, z, inVillage(layout, x, z) ? 0 : patchBlend(fields.outside(x, z)), layout.neighbourLand), i * 3);
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  whole.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  whole.setIndex(indices);
  whole.computeVertexNormals();
  // Drawn in twelve pieces on the one set of vertices, each with bounds of its own, so what is behind you is left out (#1516): a corner and half a side each.
  const across = (v: number, lo: number, hi: number): number => (v < lo ? 0 : v < (lo + hi) / 2 ? 1 : v < hi ? 2 : 3);
  const pieces = new Map<number, number[]>();
  for (let k = 0; k < indices.length; k += 6) {
    const a = indices[k]; // a square's first corner, and its last
    const d = indices[k + 5];
    const key = across((positions[a * 3] + positions[d * 3]) / 2, bounds.minX, bounds.maxX) * 4 + across((positions[a * 3 + 2] + positions[d * 3 + 2]) / 2, bounds.minZ, bounds.maxZ);
    const own = pieces.get(key) ?? [];
    if (!pieces.has(key)) pieces.set(key, own);
    for (let i = 0; i < 6; i++) own.push(indices[k + i]);
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const ring = new THREE.Group();
  ring.name = 'outerTerrain';
  for (const own of pieces.values()) {
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'color', 'normal']) geo.setAttribute(name, whole.getAttribute(name));
    geo.setIndex(own);
    const box = new THREE.Box3();
    const at = new THREE.Vector3();
    for (const i of own) box.expandByPoint(at.fromArray(positions, i * 3));
    geo.boundingBox = box;
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); // set here, as three would work it out from every vertex of the ring
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    ring.add(mesh);
  }
  return ring;
}
