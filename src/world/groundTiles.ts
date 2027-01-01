// The ground in tiles (#665). Pure: no Three.js, no Rapier. `terrain.ts` draws what this works out.
//
// The ground is a rectangle (`layout.ground`), sampled once at 1 m from terrainHeight.ts into a GroundGrid. The same grid is the physics
// heightfield, so a wheel is always on the ground the world says is there, and the drawn tiles read it instead of asking the world again.
// The drawn ground is cut into tiles of about 64 m, each drawn as coarsely as its distance allows: every metre close to you, every 2, 4 or 8
// further off. A tile whose neighbour is coarser snaps its edge to the neighbour's line, so tiles meet with no crack and no skirt.

export const TILE_SIZE = 64;
/** The metres between a tile's vertices, finest first. Each is a whole number of grid squares, so a coarse vertex is always a grid sample. */
export const LOD_STEPS = [1, 2, 4, 8];
/** Tiles a side of a region (#753): the far tiles of each 256 m square are drawn as one mesh, as a draw call costs more than their triangles. */
export const REGION_TILES = 4;

export const DEFAULT_GROUND_PARAMS = {
  near: 150, // metres out to which the ground is drawn every metre
  mid: 400, // metres out to which it is drawn every 2 m; beyond, every 4 m
  far: 800, // metres beyond which it is drawn every 8 m
  hysteresis: 0.1, // how far past a distance (as a fraction of it) a tile must be before it changes detail, so it doesn't flicker on the line
  primeRadius: 400, // metres round where you start that are built behind the start screen
  buildMs: 2, // milliseconds a frame spent building tiles in play
  paintNear: 200, // metres out to which the ground is painted at full size, a tile at a time (groundPaint.js); beyond, the coarse overview shows
  paintPrime: 100, // metres round where you start that are painted behind the start screen
  paintMs: 2, // milliseconds a frame spent painting tiles in play
  mergeStep: 4, // tiles drawn this coarsely or more are drawn as one mesh a 256 m region (#753); 12 or 16, coarser than any, merges none
};

export const GROUND_PARAM_RANGES = {
  near: [60, 400, 10],
  mid: [150, 800, 10],
  far: [300, 2000, 50],
  hysteresis: [0, 0.4, 0.01],
  primeRadius: [100, 1500, 50],
  buildMs: [0.5, 6, 0.1],
  paintNear: [60, 600, 10],
  paintPrime: [0, 400, 10],
  paintMs: [0.5, 6, 0.1],
  mergeStep: [4, 16, 4],
};

export type GroundParams = typeof DEFAULT_GROUND_PARAMS;

/** A rectangle on the ground, in metres. */
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

/** The height of the ground at (x, z). */
export type HeightAt = (x: number, z: number) => number;

/** A tile of the ground: see `cutTiles`. */
export interface Tile extends Bounds { id: number; tx: number; tz: number; maxStep: number; cx: number; cz: number }

/** A square of tiles drawn as one mesh: see `cutRegions`. */
export interface Region { id: string; rx: number; rz: number; tiles: Tile[]; cx: number; cz: number }

/** How a tile is drawn: its step, and the step of the tile on each side ([minX, maxX, minZ, maxZ]). */
export interface TileLook { step: number; edges: number[] }

/** A mesh's vertex arrays as `tileMeshData` writes them. */
export interface TileArrays { positions: Float32Array; normals: Float32Array; colors: Float32Array }

/** A tile's mesh: see `tileMeshData`. */
export interface TileMesh extends TileArrays { uvs: Float32Array | null; index: Uint16Array; nx: number; nz: number }

/** A list of whole numbers that can be written to: a mesh's index. */
interface IndexArray { length: number; [i: number]: number }

/** What a map holds for `key`, which the caller has put there: a TypeError naming it if not, where JavaScript threw reading it. */
function need<K, V>(map: Map<K, V>, key: K, what: string): V {
  const v = map.get(key);
  if (v === undefined) throw new TypeError(`${what}: nothing for ${String(key)}`);
  return v;
}

/**
 * The ground's rectangle in whole metres, from `layout.ground` ({ minX, maxX, minZ, maxZ }), rounded outward. It need not be centred on anything.
 */
export function groundBounds(layout: { ground: Bounds }): Bounds {
  const g = layout.ground;
  return { minX: Math.floor(g.minX), maxX: Math.ceil(g.maxX), minZ: Math.floor(g.minZ), maxZ: Math.ceil(g.maxZ) };
}

/**
 * The heights of the grid's columns `ix0` to `ix1 - 1` (a column is every metre along z at one x) over `bounds`, from `heightAt(x, z)`, in a
 * Float32Array in the grid's order starting at column `ix0`. The whole grid is columns 0 to `maxX - minX`; groundSampler.js shares them out among
 * workers, as the grid is 1.8 million asks of the ground on the new farm (#1107).
 */
export function sampleColumns(bounds: Bounds, heightAt: HeightAt, ix0: number, ix1: number): Float32Array {
  const stride = bounds.maxZ - bounds.minZ + 1;
  const out = new Float32Array((ix1 - ix0) * stride);
  for (let ix = ix0; ix < ix1; ix++) {
    const x = bounds.minX + ix;
    const row = (ix - ix0) * stride;
    for (let iz = 0; iz < stride; iz++) out[row + iz] = heightAt(x, bounds.minZ + iz);
  }
  return out;
}

/** The height `fx`, `fz` of the way over a 1 m square whose corners are at a, b (a metre on in z), c (a metre on in x) and d: on its two triangles, split along b to c. */
export function onTriangles(a: number, b: number, c: number, d: number, fx: number, fz: number): number {
  return fx + fz <= 1 ? a + (c - a) * fx + (b - a) * fz : d + (b - d) * (1 - fx) + (c - d) * (1 - fz);
}

/**
 * The height of the ground at every metre over `bounds`, from `heightAt(x, z)`. Index `ix * (nz + 1) + iz`, which is Rapier's heightfield order.
 * `heights`, when given, is the same already worked out (by the workers, groundSampler.js), and `heightAt` isn't asked.
 */
export class GroundGrid {
  declare bounds: Bounds;
  declare minX: number;
  declare minZ: number;
  declare nx: number;
  declare nz: number;
  declare stride: number;
  declare heights: Float32Array;

  constructor(bounds: Bounds, heightAt: HeightAt, heights: Float32Array | null = null) {
    this.bounds = bounds;
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.nx = bounds.maxX - bounds.minX; // squares along x
    this.nz = bounds.maxZ - bounds.minZ;
    this.stride = this.nz + 1;
    const size = (this.nx + 1) * this.stride;
    this.heights = heights?.length === size ? heights : sampleColumns(bounds, heightAt, 0, this.nx + 1);
  }

  /** The sample at grid point (ix, iz), the nearest one on the edge if it is off the grid. */
  at(ix: number, iz: number): number {
    const cx = ix < 0 ? 0 : ix > this.nx ? this.nx : ix;
    const cz = iz < 0 ? 0 : iz > this.nz ? this.nz : iz;
    return this.heights[cx * this.stride + cz];
  }

  /**
   * The height of the 1 m triangles themselves (each square split along its b-c diagonal, as the finest tile's indices do), or NaN off the grid.
   * For things that must sit exactly on the drawn ground, like wheel ruts and mud specks.
   */
  surfaceAt(x: number, z: number): number {
    const gx = x - this.minX;
    const gz = z - this.minZ;
    if (!(gx >= 0 && gz >= 0 && gx <= this.nx && gz <= this.nz)) return NaN;
    const ix = Math.min(Math.floor(gx), this.nx - 1);
    const iz = Math.min(Math.floor(gz), this.nz - 1);
    const fx = gx - ix;
    const fz = gz - iz;
    const a = this.at(ix, iz);
    const b = this.at(ix, iz + 1);
    const c = this.at(ix + 1, iz);
    const d = this.at(ix + 1, iz + 1);
    return onTriangles(a, b, c, d, fx, fz);
  }
}

/**
 * The ground cut into tiles of `size` metres from the corner, the last in each row and column whatever is left. Each has its `id`, its rectangle,
 * its place in the grid of tiles (`tx`, `tz`), `maxStep` (the coarsest step that is a whole number of squares along both its sides) and its centre.
 */
export function cutTiles(bounds: Bounds, size = TILE_SIZE): { tiles: Tile[], cols: number, rows: number } {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / size);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / size);
  const tiles: Tile[] = [];
  for (let tx = 0; tx < cols; tx++) {
    for (let tz = 0; tz < rows; tz++) {
      const minX = bounds.minX + tx * size;
      const minZ = bounds.minZ + tz * size;
      const maxX = Math.min(bounds.maxX, minX + size);
      const maxZ = Math.min(bounds.maxZ, minZ + size);
      const maxStep = [...LOD_STEPS].reverse().find((s) => (maxX - minX) % s === 0 && (maxZ - minZ) % s === 0) ?? 1;
      tiles.push({ id: tx * rows + tz, tx, tz, minX, maxX, minZ, maxZ, maxStep, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 });
    }
  }
  return { tiles, cols, rows };
}

/** Metres from (x, z) to the nearest point of the tile's rectangle, 0 inside it. */
export function tileDistance(tile: Bounds, x: number, z: number): number {
  const dx = Math.max(tile.minX - x, 0, x - tile.maxX);
  const dz = Math.max(tile.minZ - z, 0, z - tile.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * The step a tile `dist` metres away is drawn at. `prev` is the step it was last drawn at: it keeps that until `dist` is `hysteresis` of the
 * boundary past it. Never coarser than `maxStep`.
 */
export function stepFor(dist: number, prev: number | undefined, params: Pick<GroundParams, 'near' | 'mid' | 'far' | 'hysteresis'>, maxStep = LOD_STEPS[LOD_STEPS.length - 1]): number {
  const edges = [params.near, params.mid, params.far]; // the distance at which each step gives way to the next
  const h = params.hysteresis;
  let level = prev === undefined ? 0 : Math.max(0, LOD_STEPS.indexOf(prev));
  if (prev === undefined) while (level < edges.length && dist >= edges[level]) level++;
  else {
    while (level < edges.length && dist >= edges[level] * (1 + h)) level++;
    while (level > 0 && dist < edges[level - 1] * (1 - h)) level--;
  }
  return Math.min(LOD_STEPS[level], maxStep);
}

/** The pieces of a tile's mesh, in the order Rapier and the Three.js meshes use: vertex `ix * (nz + 1) + iz`, two triangles a square. */
const indexCache = new Map<string, Uint16Array>();
export function tileIndices(nx: number, nz: number): Uint16Array {
  const key = `${nx}x${nz}`;
  let index = indexCache.get(key);
  if (!index) {
    const n = nz + 1;
    index = new Uint16Array(nx * nz * 6);
    let k = 0;
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const a = ix * n + iz;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        index.set([a, b, c, c, b, d], k);
        k += 6;
      }
    }
    indexCache.set(key, index);
  }
  return index;
}

/**
 * The vertices of `tile` every `step` metres. `edges` is the step of the tile on each side ([minX, maxX, minZ, maxZ]); where that is coarser than
 * `step`, the tile's edge vertices lie on the straight line between the neighbour's, so the two meet exactly. `tint(x, z)` gives a grey to
 * multiply the ground by, and `uvOf(x, z)`, if given, the [u, v] of a texture (the ground's own are worked out in its shader from where it is, so
 * the terrain gives none). Normals are the slope of the grid at this tile's own step, so tiles at the same step shade the same across their seam.
 * `out`, when given, is { positions, normals, colors } of the right length to write into rather than making new arrays: a pooled geometry's
 * own, refilled in place so nothing is made in play (#1803).
 */
export function tileMeshData(grid: GroundGrid, tile: Bounds, step: number, edges: number[], tint: HeightAt, uvOf: ((x: number, z: number) => number[]) | null = null,
  out: TileArrays | null = null): TileMesh {
  const nx = (tile.maxX - tile.minX) / step;
  const nz = (tile.maxZ - tile.minZ) / step;
  const n = nz + 1;
  const count = (nx + 1) * n;
  const positions = out?.positions ?? new Float32Array(count * 3);
  const normals = out?.normals ?? new Float32Array(count * 3);
  const uvs = uvOf ? new Float32Array(count * 2) : null;
  const colors = out?.colors ?? new Float32Array(count * 3);
  if (positions.length !== count * 3 || normals.length !== count * 3 || colors.length !== count * 3) throw new Error(`tileMeshData: arrays for ${count} vertices wanted`);
  const gx0 = tile.minX - grid.minX;
  const gz0 = tile.minZ - grid.minZ;
  for (let ix = 0; ix <= nx; ix++) {
    for (let iz = 0; iz <= nz; iz++) {
      const i = ix * n + iz;
      const gx = gx0 + ix * step; // grid coordinates
      const gz = gz0 + iz * step;
      const x = tile.minX + ix * step;
      const z = tile.minZ + iz * step;
      let y = grid.at(gx, gz);
      // On an edge shared with a coarser tile, lie on the line between its two vertices either side.
      // (A corner is a tile corner, which every step divides, so it is on the neighbour's line already.)
      const onX = ix === 0 ? edges[0] : ix === nx ? edges[1] : 0;
      const onZ = iz === 0 ? edges[2] : iz === nz ? edges[3] : 0;
      if (onX > step && iz > 0 && iz < nz) y = lerpAlong(grid, gx, gz, 'z', iz * step, onX, gz0);
      else if (onZ > step && ix > 0 && ix < nx) y = lerpAlong(grid, gx, gz, 'x', ix * step, onZ, gx0);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      // The slope, from the grid a step either side.
      const sx = grid.at(gx + step, gz) - grid.at(gx - step, gz);
      const sz = grid.at(gx, gz + step) - grid.at(gx, gz - step);
      const len = Math.hypot(sx, 2 * step, sz);
      normals[i * 3] = -sx / len;
      normals[i * 3 + 1] = (2 * step) / len;
      normals[i * 3 + 2] = -sz / len;
      if (uvs && uvOf) {
        const [u, v] = uvOf(x, z);
        uvs[i * 2] = u;
        uvs[i * 2 + 1] = v;
      }
      const t = tint(x, z);
      colors[i * 3] = t;
      colors[i * 3 + 1] = t;
      colors[i * 3 + 2] = t;
    }
  }
  return { positions, normals, uvs, colors, index: tileIndices(nx, nz), nx, nz };
}

/** A tile's shape, `<width>x<depth>` in metres: tiles of one shape at one step have meshes of one size, so they share a pool (#1803). */
export const tileShape = (tile: Bounds): string => `${tile.maxX - tile.minX}x${tile.maxZ - tile.minZ}`;

/** A kind of tile to count: see `mostAtOnce`. */
export interface TileKind { key: string; radius: number; of(t: Tile): boolean }

/**
 * The most tiles that can be near you at once, for each of `kinds` ({ key, radius, of(tile) }: the tiles `of` picks within `radius` metres,
 * every one of them when it is Infinity), found by trying where you could be every `spacing` metres over `bounds` and a tile beyond, with the
 * radius widened by half a probe's diagonal so a place between probes is covered. How big the ground's pools are made at load (#1803).
 */
export function mostAtOnce(tiles: Tile[], bounds: Bounds, kinds: TileKind[], spacing = 32): Map<string, number> {
  const most = new Map(kinds.map((k) => [k.key, 0]));
  const slack = (spacing * Math.SQRT2) / 2;
  const finite: Array<{ key: string, r: number, tiles: Tile[] }> = [];
  for (const k of kinds) {
    if (k.radius === Infinity) most.set(k.key, tiles.filter(k.of).length);
    else finite.push({ key: k.key, r: k.radius + slack, tiles: tiles.filter(k.of) });
  }
  if (!finite.length) return most;
  for (let x = bounds.minX - TILE_SIZE; x <= bounds.maxX + TILE_SIZE; x += spacing) {
    for (let z = bounds.minZ - TILE_SIZE; z <= bounds.maxZ + TILE_SIZE; z += spacing) {
      for (const k of finite) {
        let n = 0;
        for (const t of k.tiles) if (tileDistance(t, x, z) <= k.r) n++;
        if (n > (most.get(k.key) ?? NaN)) most.set(k.key, n);
      }
    }
  }
  return most;
}

/**
 * How many meshes of each shape and step the ground's geometry pool holds, by `<shape>@<step>`: at its coarsest a tile can be drawn at any
 * distance, so every tile of the shape; finer, every one that can be within that step's distance and its hysteresis (`stepFor`). One spare each.
 */
export function tilePoolSizes(tiles: Tile[], bounds: Bounds, params: Pick<GroundParams, 'near' | 'mid' | 'far' | 'hysteresis'>): Map<string, number> {
  const edges = [params.near, params.mid, params.far];
  const kinds: TileKind[] = [];
  for (const shape of new Set(tiles.map(tileShape))) {
    const first = tiles.find((t) => tileShape(t) === shape);
    if (!first) throw new TypeError(`tilePoolSizes: no tile of shape ${shape}`);
    const maxStep = first.maxStep;
    for (const step of LOD_STEPS) {
      if (step > maxStep) break;
      const radius = step === maxStep ? Infinity : edges[LOD_STEPS.indexOf(step)] * (1 + params.hysteresis);
      kinds.push({ key: `${shape}@${step}`, radius, of: (t) => tileShape(t) === shape });
    }
  }
  const most = mostAtOnce(tiles, bounds, kinds);
  for (const [k, n] of most) most.set(k, n + 1);
  return most;
}

/**
 * The tiles cut into regions of `REGION_TILES` a side (#753), each { id, tiles, cx, cz } with `id` its place in the grid of regions. Every tile
 * is in one region, and a region has the tiles of its square, fewer at the ground's far edges.
 */
export function cutRegions(tiles: Tile[]): Region[] {
  const byId = new Map<string, Region>();
  for (const t of tiles) {
    const rx = Math.floor(t.tx / REGION_TILES);
    const rz = Math.floor(t.tz / REGION_TILES);
    const id = `${rx},${rz}`;
    let region = byId.get(id);
    if (!region) byId.set(id, (region = { id, rx, rz, tiles: [], cx: 0, cz: 0 })); // cx and cz are set below, once it has all its tiles
    region.tiles.push(t);
  }
  for (const r of byId.values()) {
    r.cx = (Math.min(...r.tiles.map((t) => t.minX)) + Math.max(...r.tiles.map((t) => t.maxX))) / 2;
    r.cz = (Math.min(...r.tiles.map((t) => t.minZ)) + Math.max(...r.tiles.map((t) => t.maxZ))) / 2;
  }
  return [...byId.values()];
}

/**
 * The most a region's merged mesh can hold (#753): every one of its tiles that can be drawn at `step` or coarser, at `step`. Its geometry is
 * made this size at load, so a merge in play makes nothing (#1803).
 */
export function regionCapacity(region: { tiles: Tile[] }, step: number): { vertices: number, indices: number } {
  let vertices = 0;
  let indices = 0;
  for (const t of region.tiles) {
    if (t.maxStep < step) continue;
    const nx = (t.maxX - t.minX) / step;
    const nz = (t.maxZ - t.minZ) / step;
    vertices += (nx + 1) * (nz + 1);
    indices += nx * nz * 6;
  }
  return { vertices, indices };
}

/**
 * Copies tiles' meshes ({ positions, normals, colors, index } each, as `tileMeshData` makes them) one after another into `out`'s arrays,
 * each tile's index moved on by the vertices before it, so one draw call draws the same triangles as the tiles did (#753).
 * Returns what was written, and the box round it.
 */
export function mergeTileData(parts: Iterable<TileArrays & { index: ArrayLike<number> }>, out: TileArrays & { index: IndexArray }): {
  vertices: number, indices: number, min: number[], max: number[],
} {
  let v = 0;
  let k = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    const n = p.positions.length / 3;
    if ((v + n) * 3 > out.positions.length || k + p.index.length > out.index.length) throw new Error('mergeTileData: more than the region holds');
    out.positions.set(p.positions, v * 3);
    out.normals.set(p.normals, v * 3);
    out.colors.set(p.colors, v * 3);
    for (let i = 0; i < p.index.length; i++) out.index[k + i] = p.index[i] + v;
    for (let i = 0; i < p.positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        const x = p.positions[i + a];
        if (x < min[a]) min[a] = x;
        if (x > max[a]) max[a] = x;
      }
    }
    v += n;
    k += p.index.length;
  }
  return { vertices: v, indices: k, min, max };
}

/** The height on the line between the grid samples `coarse` metres apart that enclose position `along` (metres from the tile's corner) on an edge. */
function lerpAlong(grid: GroundGrid, gx: number, gz: number, axis: 'x' | 'z', along: number, coarse: number, origin: number): number {
  const lo = Math.floor(along / coarse) * coarse;
  const t = (along - lo) / coarse;
  const base = origin + lo;
  const a = axis === 'z' ? grid.at(gx, base) : grid.at(base, gz);
  const b = axis === 'z' ? grid.at(gx, base + coarse) : grid.at(base + coarse, gz);
  return a + (b - a) * t;
}

/** What a TileSet reads of the ground's params. */
export type TileSetParams = Pick<GroundParams, 'near' | 'mid' | 'far' | 'hysteresis' | 'primeRadius' | 'buildMs' | 'mergeStep'>;

/** A tile not drawn as it should be: see `TileSet.pending`. */
export interface PendingTile { tile: Tile; want: TileLook; dist: number; fresh: boolean }

/**
 * Which tiles are drawn, and how finely. Works out each tile's step from where you are, and builds (through `build(tile, step, edges)`) what is
 * not drawn yet or is drawn wrongly, the nearest first, within a time budget a frame. `drop(tile)` is told when a tile is let go.
 * `canBuild(tile, step)`, if given, says whether a mesh for that step is to be had now (terrain.ts's pool, #1803): after a jump the tiles
 * where you land want fine meshes before those you left have been made coarser and given theirs back, so one that can't be had waits while
 * the rest are built, and is built anyway only if nothing else could be.
 */
export class TileSet {
  declare tiles: Tile[];
  declare cols: number;
  declare rows: number;
  declare params: TileSetParams;
  declare build: (tile: Tile, step: number, edges: number[]) => void;
  declare canBuild: (tile: Tile, step: number) => boolean;
  declare now: () => number;
  declare last: Map<number, number>;
  declare built: Map<number, TileLook>;
  declare lastBuiltAt: number | null;
  declare builds: number;
  declare buildMs: number;
  declare worstBuildMs: number;
  declare merge: ((region: Region, tiles: Tile[]) => void) | null;
  declare canMerge: (tile: Tile) => boolean;
  declare regions: Region[];
  declare regionOf: Map<number, Region>;
  declare dirty: Set<Region>;
  declare mergedTiles: Map<string, number>;
  declare mergedAtStep: number;
  declare merges: number;
  declare waiting: number | undefined;

  constructor(tiles: Tile[], cols: number, rows: number, params: TileSetParams, { build, canBuild = () => true, merge = null, canMerge = () => true, now = () => performance.now() }: {
    build: (tile: Tile, step: number, edges: number[]) => void,
    canBuild?: (tile: Tile, step: number) => boolean,
    merge?: ((region: Region, tiles: Tile[]) => void) | null,
    canMerge?: (tile: Tile) => boolean,
    now?: () => number,
  }) {
    this.tiles = tiles;
    this.cols = cols;
    this.rows = rows;
    this.params = params;
    this.build = build;
    this.canBuild = canBuild;
    this.now = now;
    this.last = new Map(); // tile id -> the step last chosen for it, for the hysteresis
    this.built = new Map(); // tile id -> { step, edges } as drawn now
    this.lastBuiltAt = null;
    this.builds = 0;
    this.buildMs = 0;
    this.worstBuildMs = 0;
    // The far tiles of each region drawn as one mesh (#753): `merge(region, tiles)` is told which of its tiles to draw as one, and draws the
    // rest by themselves; a region is merged again once one of those tiles is rebuilt, or one comes or goes. `canMerge(tile)` says whether a
    // tile can join (terrain.ts: not while it has a painting of its own).
    this.merge = merge;
    this.canMerge = canMerge;
    this.regions = cutRegions(tiles);
    this.regionOf = new Map();
    for (const r of this.regions) for (const t of r.tiles) this.regionOf.set(t.id, r);
    this.dirty = new Set(); // regions to merge again
    this.mergedTiles = new Map(); // region id -> how many of its tiles its mesh draws
    this.mergedAtStep = params.mergeStep;
    this.merges = 0;
  }

  /** Whether a tile drawn at `step` is drawn in its region's mesh. */
  isMergedStep(step: number): boolean {
    return this.merge !== null && step >= this.params.mergeStep;
  }

  /** Marks the tile's region to be merged again if the tile is drawn in its mesh: its material has changed (a painting come or gone). */
  touch(tile: Tile): void {
    const b = this.built.get(tile.id);
    if (b && this.isMergedStep(b.step)) this.dirty.add(need(this.regionOf, tile.id, 'TileSet region'));
  }

  /** Merges the regions marked, at least one and then while under `budgetMs` since `start`. Returns how many. */
  mergeDirty(start: number, budgetMs: number): number {
    if (!this.merge) return 0;
    if (this.mergedAtStep !== this.params.mergeStep) {
      this.mergedAtStep = this.params.mergeStep; // tuned in play: every region again
      for (const r of this.regions) this.dirty.add(r);
    }
    let n = 0;
    for (const r of this.dirty) {
      if (n && this.now() - start >= budgetMs) break;
      const tiles = r.tiles.filter((t) => {
        const b = this.built.get(t.id);
        return b && this.isMergedStep(b.step) && this.canMerge(t);
      });
      this.merge(r, tiles);
      this.dirty.delete(r);
      this.mergedTiles.set(r.id, tiles.length);
      this.merges++;
      n++;
    }
    return n;
  }

  neighbour(tile: Tile, dx: number, dz: number): Tile | null {
    const tx = tile.tx + dx;
    const tz = tile.tz + dz;
    if (tx < 0 || tz < 0 || tx >= this.cols || tz >= this.rows) return null;
    return this.tiles[tx * this.rows + tz];
  }

  /** What each tile should be drawn as when you are at (x, z): { step, edges } by tile id. */
  wanted(x: number, z: number): Map<number, TileLook> {
    const steps = new Map<number, number>();
    for (const t of this.tiles) {
      const step = stepFor(tileDistance(t, x, z), this.last.get(t.id), this.params, t.maxStep);
      steps.set(t.id, step);
      this.last.set(t.id, step);
    }
    const want = new Map<number, TileLook>();
    for (const t of this.tiles) {
      const step = need(steps, t.id, 'TileSet step');
      const side = (dx: number, dz: number): number => {
        const o = this.neighbour(t, dx, dz);
        return o ? Math.max(step, steps.get(o.id) ?? NaN) : step;
      };
      want.set(t.id, { step, edges: [side(-1, 0), side(1, 0), side(0, -1), side(0, 1)] });
    }
    return want;
  }

  /** The tiles that are not drawn as they should be, nearest first. */
  pending(x: number, z: number): PendingTile[] {
    const want = this.wanted(x, z);
    const out: PendingTile[] = [];
    for (const t of this.tiles) {
      const w = need(want, t.id, 'TileSet wanted');
      const b = this.built.get(t.id);
      if (!b || b.step !== w.step || b.edges.some((e, i) => e !== w.edges[i])) out.push({ tile: t, want: w, dist: tileDistance(t, x, z), fresh: !b });
    }
    out.sort((a, b) => Number(a.fresh) - Number(b.fresh) || a.dist - b.dist);
    return out;
  }

  draw(item: PendingTile): void {
    const was = this.built.get(item.tile.id);
    if (this.isMergedStep(item.want.step) || (was && this.isMergedStep(was.step))) this.dirty.add(need(this.regionOf, item.tile.id, 'TileSet region'));
    const t0 = this.now();
    this.build(item.tile, item.want.step, item.want.edges);
    this.built.set(item.tile.id, { step: item.want.step, edges: [...item.want.edges] });
    const ms = this.now() - t0;
    this.builds++;
    this.buildMs += ms;
    this.worstBuildMs = Math.max(this.worstBuildMs, ms);
  }

  /**
   * Builds, behind the start screen, every tile within `radius` metres of (x, z) and every one drawn at 4 m or 8 m (a few hundred vertices, so
   * the ground is never seen with a hole in it). The finer tiles further off wait for `update`. Returns how many.
   */
  prime(x: number, z: number, radius = this.params.primeRadius): number {
    let n = 0;
    for (const item of this.pending(x, z)) {
      if (item.dist > radius && item.want.step < 4) continue;
      this.draw(item);
      n++;
    }
    this.mergeDirty(this.now(), Infinity);
    return n;
  }

  /**
   * Behind the start screen, once the camera is where play starts (#1817): builds every tile that view wants, as `prime` would, a slice of
   * `sliceMs` at a time with `pause()` between, so the screen stays responsive. The load primes round the spawn, but you start in the car
   * some way off, and the tiles whose detail differs there were built in play's first seconds. It ends early once `stop()` is true (play has
   * begun: the frame's own `update` carries on from there, within its budget and for where you are now). Resolves with how many it built.
   */
  async primeView(x: number, z: number, { pause, sliceMs = 8, stop = () => false }: { pause?: () => unknown, sliceMs?: number, stop?: () => boolean } = {}): Promise<number> {
    let n = 0;
    for (;;) {
      if (stop()) return n;
      n += this.update(x, z, sliceMs);
      if (!this.waiting) return n;
      if (!pause) throw new TypeError('TileSet.primeView: no pause');
      await pause();
    }
  }

  /** In play: builds the nearest tile that needs it, and more while the time spent is under `budgetMs`. Returns how many it built. */
  update(x: number, z: number, budgetMs = this.params.buildMs): number {
    const todo = this.pending(x, z);
    const start = this.now();
    let n = 0;
    let held: PendingTile | null = null;
    for (const item of todo) {
      if (!item.fresh && !this.canBuild(item.tile, item.want.step)) {
        held ??= item;
        continue;
      }
      this.draw(item);
      n++;
      if (this.now() - start >= budgetMs) break;
    }
    if (!n && held) {
      this.draw(held); // nothing else to build that would free one: build it all the same rather than wait for ever
      n++;
    }
    this.mergeDirty(start, budgetMs); // the regions whose far tiles changed, one at least however long the building took, so none waits long
    this.waiting = todo.length - n + this.dirty.size;
    return n;
  }

  stats(): {
    tiles: number, built: number, waiting: number, builds: number, buildMs: number, worstBuildMs: number, bySteps: Record<number, number>, merged: number,
    regions: number, merges: number,
  } {
    const bySteps: Record<number, number> = {};
    for (const b of this.built.values()) bySteps[b.step] = (bySteps[b.step] ?? 0) + 1;
    let merged = 0;
    let regions = 0;
    for (const n of this.mergedTiles.values()) if (n) (merged += n), regions++;
    return { tiles: this.tiles.length, built: this.built.size, waiting: this.waiting ?? 0, builds: this.builds, buildMs: this.buildMs, worstBuildMs: this.worstBuildMs, bySteps, merged, regions, merges: this.merges };
  }
}
