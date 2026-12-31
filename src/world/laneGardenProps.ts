// The gardens of the three houses on the lane, drawn (#1516): the lawn with its cut edge, the dug beds and what is planted in them, the flags, and each house's bins,
// furniture and trees where laneGardens.ts has them. All of it lies or stands on the drawn ground, which falls away from the lane. It is built from the kits in
// the village's own materials, so the approach's merge (farDetail.ts) draws the three gardens in a few calls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../core/random.ts';
import type { Random } from '../core/saveData.ts';
import { GroundGrid } from './groundTiles.ts';
import { appleModel, birchModel, gardenShrubModel, litFromAbove, plantMaterial, BEDDING_INSET, BEDDING_PAGE, type Tint } from './kits/nature.ts';
import { binPart, wheelieBin, wheelieBinMaterial } from './kits/streetFurniture.ts';
import { GARDEN_FLAGS_LIFT, diverterEnds, gardenGround, laneGarden, type GardenFlags, type GardenThing, type LaneGarden } from './laneGardens.ts';
import { worldBox } from './outbuildingProps.ts';
import { Parts } from './parts.ts';
import type { Bounds } from './polygons.ts';
import { addPlasticChair } from './relicKit.ts';
import { lawnMaterial } from './smallFarmGarden.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import { gardenShed, type VillageContext } from './villageBuildings.ts';
import { streetBench } from './villageFurniture.ts';
import { flowerClump, Frame } from './villageKit.ts';
import type { GardenHouse, VillageShape } from './village.ts';

type GardenContext = Pick<VillageContext, 'root' | 'groups' | 'M'> & { heights: Pick<TerrainHeight, 'heightAt'>, S: Pick<VillageShape, 'gardenDepth'> };

/** The name of each garden's group of what lies flat: its lawn and its flags. */
export const LANE_GARDEN_GROUND = 'lane-garden-ground';

/** m over the drawn ground: the lawn's top, the soil's and the flags'. The lawn stands over both, cut down to them at its edges. */
export const LIFT = { lawn: 0.055, soil: 0.02, flags: GARDEN_FLAGS_LIFT };
/** m between two flags. */
const JOINT = 0.012;

let plants: THREE.MeshLambertMaterial | null = null;
/** The shrubs' and the trees' one material, the street gardens' too (#1528). */
export const plantsMaterial = (): THREE.MeshLambertMaterial => (plants ??= litFromAbove(plantMaterial()));

/**
 * The ground as it is drawn over `r` of the frame `f`, over its floor: triangles a metre a side (GroundGrid). The curve they are cut from is up to 6 cm off them
 * by a house on the lane's slope, so a lawn or a gully laid to that comes under the grass.
 */
export function drawnGround(ctx: Pick<GardenContext, 'heights'>, f: Frame, r: Bounds): GroundOf {
  const corners = [r.minX, r.maxX].flatMap((x) => [r.minZ, r.maxZ].map((z) => f.world(x, z)));
  const [xs, zs] = [corners.map((p) => p.x), corners.map((p) => p.z)];
  const grid = new GroundGrid({ minX: Math.floor(Math.min(...xs)) - 2, maxX: Math.ceil(Math.max(...xs)) + 2, minZ: Math.floor(Math.min(...zs)) - 2, maxZ: Math.ceil(Math.max(...zs)) + 2 }, ctx.heights.heightAt);
  return (x, z) => { const p = f.world(x, z); return grid.surfaceAt(p.x, p.z) - f.y0; };
}

/** What a lane house's own fittings stand on in its garden: the soil, for its gullies, and the flags, for its pots. */
export function laneHouseFooting(ctx: Pick<GardenContext, 'heights'>, f: Frame, b: GardenHouse): { soil: GroundOf, flags: GroundOf } {
  const at = drawnGround(ctx, f, { minX: -b.halfX - 1, maxX: b.halfX + 1, minZ: -b.halfZ - 1, maxZ: b.halfZ + 1 });
  return { soil: (x, z) => at(x, z) + LIFT.soil, flags: (x, z) => at(x, z) + LIFT.flags };
}

/** Builds the garden of the lane house `b` in its frame `f`. */
export function buildLaneGarden(ctx: GardenContext, f: Frame, b: GardenHouse & { id?: string }): void {
  const g = laneGarden(b, ctx.S.gardenDepth(b));
  if (!g) return;
  const at = drawnGround(ctx, f, g.inner);
  // What lies flat is a group of its own, as it throws no shadow you would see (villageProps.ts turns it off by its name).
  const floor = new THREE.Group();
  floor.name = LANE_GARDEN_GROUND;
  floor.position.copy(f.group.position);
  floor.rotation.copy(f.group.rotation);
  ctx.root.add(floor);
  ctx.groups.push(floor);
  const flat = (geo: THREE.BufferGeometry, material: THREE.Material): void => { floor.add(new THREE.Mesh(geo, material)); };
  const ground = layGround(g, at);
  flat(ground.lawn, lawnMaterial());
  const stand = new THREE.Group(); // the plants and the plastic, each merged into one mesh
  stand.name = 'lane-garden-things';
  stand.position.copy(floor.position);
  stand.rotation.copy(floor.rotation);
  ctx.root.add(stand);
  ctx.groups.push(stand);
  const random = stream(1516, 'laneGardens', b.id ?? '');
  const { low, shrubs } = plantBeds(random, g, at);
  stand.add(new THREE.Mesh(mergeGeometries([ground.soil, ...low]), ctx.M.bedding)); // (the street's window boxes are of it and throw a shadow, so it does: one mesh for all)
  for (const q of g.flags) {
    const { flags, edge } = layFlags(q, at);
    for (const geo of flags) flat(geo, ctx.M.paving);
    if (!edge) continue;
    f.box(edge.w, edge.h, edge.d, ctx.M.stone, edge.x, edge.y, edge.z, 0.8);
    f.solid(edge.x, edge.y + 0.0225, edge.z, edge.w / 2, edge.h / 2 + 0.0225, edge.d / 2); // you stand on a level slab, not on the ground under it
  }
  const plastic: THREE.BufferGeometry[] = [];
  for (const t of g.things) standThing(ctx, f, g, t, { at, green: shrubs, plastic, random });
  stand.add(new THREE.Mesh(mergeGeometries(shrubs), plantsMaterial()), new THREE.Mesh(mergeGeometries(plastic), wheelieBinMaterial()));
}

/** The height of a garden's ground over its house's floor at a local (x, z). */
export type GroundOf = (x: number, z: number) => number;

/** The lawn and the soil, laid over the drawn ground a metre's square of it at a time, each cut where one kind of ground meets the next, and the lawn's edge cut down to it. */
function layGround(g: LaneGarden, at: GroundOf): { lawn: THREE.BufferGeometry, soil: THREE.BufferGeometry } {
  const rects = [g.house, g.path, ...g.flags.map((q) => q.r), ...g.beds.map((q) => q.r)];
  const m = 0.2; // in under the hedges, as `gardenGround` has it
  const { minX, maxX, minZ, maxZ } = g.inner;
  const whole = { minX: minX - m, maxX: maxX + m, minZ: minZ - m, maxZ: maxZ + m };
  /** Where a square from `k` is cut along one axis: only by an edge that crosses it, as `crosses` says of each rectangle. */
  const cuts = (k: number, [lo, hi]: readonly [number, number], edges: (r: Bounds) => readonly [number, number], crosses: (r: Bounds) => boolean): number[] => {
    const all = [k, k + 1, ...rects.filter(crosses).flatMap(edges)].map((v) => Math.min(hi, Math.max(lo, v))).filter((v) => v >= k && v <= k + 1).sort((p, q) => p - q);
    return all.filter((v, i) => i === 0 || v - all[i - 1] > 1e-4);
  };
  const lawn = new Sheet();
  const soil = new Sheet();
  const [s0, s1] = [BEDDING_PAGE.soil[0] + BEDDING_INSET, BEDDING_PAGE.soil[1] - BEDDING_INSET];
  for (let ix = Math.floor(whole.minX); ix < whole.maxX; ix++) {
    for (let iz = Math.floor(whole.minZ); iz < whole.maxZ; iz++) {
      const from = 0.05 + 0.13 * ((((ix * 7 + iz * 3) % 5) + 5) % 5); // each square of soil from its own part of the page, short of its height so no crumb is drawn out
      const touching = (r: Bounds): boolean => r.minX < ix + 1 && r.maxX > ix && r.minZ < iz + 1 && r.maxZ > iz;
      const us = cuts(ix, [whole.minX, whole.maxX], (r) => [r.minX, r.maxX], touching);
      const vs = cuts(iz, [whole.minZ, whole.maxZ], (r) => [r.minZ, r.maxZ], touching);
      for (let i = 0; i + 1 < us.length; i++) {
        for (let k = 0; k + 1 < vs.length; k++) {
          const [x0, x1, z0, z1] = [us[i], us[i + 1], vs[k], vs[k + 1]];
          const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
          const kind = gardenGround(g, mx, mz);
          if (kind === 'bed') soil.top(x0, x1, z0, z1, (x, z) => at(x, z) + LIFT.soil, (x, z) => [s0 + (s1 - s0) * (x - ix), from + 0.3 * (z - iz)], 0.9);
          if (kind !== 'lawn') continue;
          const top: GroundOf = (x, z) => at(x, z) + LIFT.lawn;
          lawn.top(x0, x1, z0, z1, top, (x, z) => [x, z]);
          // Cut down where it meets anything else: its edge, in the shade of the grass over it.
          const e = 0.02;
          if (gardenGround(g, x0 - e, mz) !== 'lawn') lawn.edge([x0, z0], [x0, z1], top);
          if (gardenGround(g, x1 + e, mz) !== 'lawn') lawn.edge([x1, z1], [x1, z0], top);
          if (gardenGround(g, mx, z0 - e) !== 'lawn') lawn.edge([x1, z0], [x0, z0], top);
          if (gardenGround(g, mx, z1 + e) !== 'lawn') lawn.edge([x0, z1], [x1, z1], top);
        }
      }
    }
  }
  return { lawn: lawn.geometry(), soil: soil.geometry(true) };
}

/** A sheet of ground as it is laid, a square at a time. */
export class Sheet {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly shade: number[] = [];

  private quad(c: ReadonlyArray<readonly [number, number, number, number, number]>, shade: number): void {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z, u, v] = c[i];
      this.pos.push(x, y, z);
      this.uv.push(u, v);
      this.shade.push(shade, shade, shade);
    }
  }

  top(x0: number, x1: number, z0: number, z1: number, h: GroundOf, uvAt: (x: number, z: number) => readonly [number, number], shade = 1): void {
    const p = (x: number, z: number): readonly [number, number, number, number, number] => { const [u, v] = uvAt(x, z); return [x, h(x, z), z, u, v]; };
    this.quad([p(x0, z0), p(x0, z1), p(x1, z1), p(x1, z0)], shade);
  }

  /** A square cut slantwise: its corners in order round it from (x0, z0), by (x0, z1). */
  across(c: ReadonlyArray<readonly [number, number]>, h: GroundOf, uvAt: (x: number, z: number) => readonly [number, number], shade = 1): void {
    this.quad(c.map(([x, z]) => { const [u, v] = uvAt(x, z); return [x, h(x, z), z, u, v] as const; }), shade);
  }

  edge(a: readonly [number, number], b: readonly [number, number], h: GroundOf): void {
    const p = ([x, z]: readonly [number, number], down: number): readonly [number, number, number, number, number] => [x, h(x, z) - down, z, x + z, down * 3];
    this.quad([p(a, 0.09), p(b, 0.09), p(b, 0), p(a, 0)], 1);
  }

  geometry(shaded = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (shaded) g.setAttribute('color', new THREE.Float32BufferAttribute(this.shade, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** The flags over a rectangle, none over a metre long, each lying as the ground does or, `level`, all at the height of the highest ground under them, on an `edge` of stone set in from their lip and down into the lowest. */
export function layFlags({ r, level }: GardenFlags, at: GroundOf): { flags: THREE.BufferGeometry[], edge: { w: number, h: number, d: number, x: number, y: number, z: number } | null } {
  const [w, d] = [r.maxX - r.minX, r.maxZ - r.minZ];
  const [nx, nz] = [Math.max(1, Math.round(w / 0.72)), Math.max(1, Math.round(d / 0.8))];
  const heights = [0, 0.25, 0.5, 0.75, 1].flatMap((i) => [0, 0.25, 0.5, 0.75, 1].map((k) => at(r.minX + i * w, r.minZ + k * d)));
  const flat = Math.max(...heights) + LIFT.flags;
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const [x, z] = [r.minX + ((i + 0.5) * w) / nx, r.minZ + ((k + 0.5) * d) / nz];
      const geo = worldBox(w / nx - JOINT, 0.1, d / nz - JOINT, 1);
      const pos = geo.getAttribute('position');
      for (let v = 0; v < pos.count; v++) {
        const [px, pz] = [x + pos.getX(v), z + pos.getZ(v)];
        const top = level ? flat : at(px, pz) + LIFT.flags;
        pos.setXYZ(v, px, pos.getY(v) > 0 ? top : top - (level ? 0.05 : 0.1), pz);
      }
      geo.computeVertexNormals();
      out.push(geo);
    }
  }
  const h = flat - Math.min(...heights) + 0.06;
  return { flags: out, edge: level ? { w: w - 0.05, h, d: d - 0.05, x: (r.minX + r.maxX) / 2, y: flat - 0.045 - h / 2, z: (r.minZ + r.maxZ) / 2 } : null };
}

export const LEAVES: readonly Tint[] = [[1, 1, 1], [0.78, 0.95, 0.8], [1.12, 1.1, 0.72], [0.86, 0.9, 0.95]];
const COLUMNS = ['hazel', 'alder'] as const;

/** What is planted: shrubs along each bed's back at uneven places and heights, and clumps of flowers before and between them, low at the front, with bare soil left between. */
function plantBeds(random: Random, g: LaneGarden, at: GroundOf): { low: THREE.BufferGeometry[], shrubs: THREE.BufferGeometry[] } {
  const low: THREE.BufferGeometry[] = [];
  const shrubs: THREE.BufferGeometry[] = [];
  const clear = (x: number, z: number, r: number): boolean => [[-r, 0], [r, 0], [0, -r], [0, r]].every(([dx, dz]) => gardenGround(g, x + dx, z + dz) === 'bed')
    && !g.beds.some(({ r: q, bare }) => bare && x > q.minX - r - 0.12 && x < q.maxX + r + 0.12 && z > q.minZ - r && z < q.maxZ + r + 0.12)
    && !g.things.some((t) => Math.abs(x - t.x) < t.hx + r && Math.abs(z - t.z) < t.hz + r);
  let n = 0;
  for (const { r, back, bare } of g.beds) {
    if (bare) continue;
    const alongX = back === 'minZ' || back === 'maxZ';
    const [from, to] = alongX ? [r.minX, r.maxX] : [r.minZ, r.maxZ];
    const deep = alongX ? r.maxZ - r.minZ : r.maxX - r.minX;
    const underWindow = r.minZ === g.house.maxZ;
    const hedged = underWindow ? 0 : 0.2; // of it is in under the hedge
    /** `s` along the bed and `t` m in from its back edge. */
    const spot = (s: number, t: number): readonly [number, number] => (alongX ? [s, back === 'minZ' ? r.minZ + t : r.maxZ - t] : [back === 'minX' ? r.minX + t : r.maxX - t, s]);
    for (let s = from + 0.75; s < to - 0.5; s += 2.2 + random() * 1.3) {
      const height = (underWindow ? 0.62 : 0.85) + random() * (underWindow ? 0.18 : 0.4);
      const [x, z] = spot(s, hedged + 0.42);
      if (!clear(x, z, 0.3)) continue;
      const flower = g.style.blossom[n % g.style.blossom.length];
      shrubs.push(gardenShrubModel(random, { height, flower, leaf: LEAVES[n % LEAVES.length], column: COLUMNS[n % COLUMNS.length] }).translate(x, at(x, z) + LIFT.soil, z));
      n++;
    }
    for (let s = from + 0.3; s < to - 0.2; s += 0.8 + random() * 0.6) {
      const [x, z] = spot(s, deep - 0.24 - random() * 0.12);
      if (!clear(x, z, 0.16)) continue;
      low.push(flowerClump(random, { r: 0.17, trails: false, index: g.style.bedding + Math.floor(random() * 2), size: 0.8 + random() * 0.35 }).translate(x, at(x, z) + LIFT.soil, z));
    }
  }
  return { low, shrubs };
}

const GREEN_BIN = '#2f5d38';
const BLACK_BIN = '#2f3234';
/** A house's two bins' bodies, in order. */
export const gardenBinColours = [GREEN_BIN, BLACK_BIN] as const;

/** One of a garden's things, standing on the ground there, with what keeps you out of it. */
function standThing(ctx: GardenContext, f: Frame, g: LaneGarden, t: GardenThing, { at, green, plastic, random }: { at: GroundOf, green: THREE.BufferGeometry[], plastic: THREE.BufferGeometry[], random: Random }): void {
  const { M } = ctx;
  const y = at(t.x, t.z);
  const paved = g.flags.find(({ r }) => t.x > r.minX && t.x < r.maxX && t.z > r.minZ && t.z < r.maxZ);
  const top = paved?.level ? Math.max(...[paved.r.minX, (paved.r.minX + paved.r.maxX) / 2, paved.r.maxX].flatMap((x) => [0, 0.25, 0.5, 0.75, 1].map((k) => at(x, paved.r.minZ + k * (paved.r.maxZ - paved.r.minZ))))) + LIFT.flags : y + (paved ? LIFT.flags : 0);
  const solid = (h: number): void => { f.solid(t.x, (y - 0.05 + top + h) / 2, t.z, t.hx, (top + h - y + 0.05) / 2, t.hz); };
  switch (t.kind) {
    case 'wheelie bin': {
      const second = g.things.find((q) => q.kind === t.kind) !== t;
      plastic.push(wheelieBin({ body: second ? BLACK_BIN : GREEN_BIN, lid: g.style.lids[second ? 1 : 0], number: '' }).rotateY(t.yaw).translate(t.x, top - 0.002, t.z));
      solid(1.05);
      break;
    }
    case 'birch':
      green.push(birchModel(random, { height: 5.6, mature: true }).translate(t.x, y, t.z));
      solid(2.5);
      break;
    case 'apple tree':
      green.push(appleModel(random).translate(t.x, y, t.z));
      solid(1.5);
      break;
    case 'chair': {
      const parts = new Parts();
      addPlasticChair(parts, wheelieBinMaterial(), t.x, top, t.z, t.yaw);
      for (const geo of parts.byMaterial.get(wheelieBinMaterial()) ?? []) plastic.push(binPart(geo, WHITE));
      solid(0.9);
      break;
    }
    case 'table':
      plastic.push(...gardenTable(t.x, top, t.z));
      solid(0.74);
      break;
    case 'water butt':
      waterButt(f, M, t, g.house, y, plastic);
      solid(1.2);
      break;
    case 'bench':
      // The street's bench with its feet on the flags (#1546), its solid this frame's own, which turns with the house.
      streetBench({ ...ctx, fixedBox: () => undefined }, f.world(t.x, t.z), f.yaw + t.yaw, top - y);
      solid(0.9);
      break;
    case 'washing line post':
      if (g.things.find((q) => q.kind === t.kind) === t) washingLine(f, M, g.things.filter((q) => q.kind === t.kind), at);
      solid(2);
      break;
    case 'shed':
      standShed(f, M, t, at);
      break;
    default: throw new TypeError(`no garden ${t.kind}`);
  }
}

const WHITE: [number, number, number] = [0.86, 0.85, 0.81];

/** A round moulded table 0.9 m across: a top with a rolled rim, a skirt under it and four splayed legs on a cross. */
function gardenTable(x: number, y: number, z: number): THREE.BufferGeometry[] {
  const parts = [
    new THREE.CylinderGeometry(0.45, 0.45, 0.022, 20).translate(0, 0.715, 0),
    new THREE.TorusGeometry(0.45, 0.014, 5, 20).rotateX(Math.PI / 2).translate(0, 0.715, 0),
    new THREE.CylinderGeometry(0.4, 0.4, 0.06, 16, 1, true).translate(0, 0.677, 0),
  ];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    parts.push(new THREE.CylinderGeometry(0.022, 0.028, 0.72, 7).rotateZ(0.09).translate(0.34, 0.355, 0).rotateY(a));
  }
  return parts.map((g) => binPart(g.translate(x, y, z), WHITE));
}

/** A water butt on a stand of blocks beside the downpipe, its lid on, a tap at its foot and the diverter's pipe in at its shoulder. */
function waterButt(f: Frame, M: GardenContext['M'], t: GardenThing, house: Bounds, y: number, plastic: THREE.BufferGeometry[]): void {
  const green: [number, number, number] = [0.035, 0.085, 0.045];
  for (const dx of [-0.17, 0.17]) f.box(0.2, 0.42, 0.44, M.stone, t.x + dx, y + 0.1, t.z, 0.8);
  f.box(0.62, 0.05, 0.56, M.stone, t.x, y + 0.33, t.z, 0.8);
  const foot = y + 0.352;
  const rings = [[0.225, 0], [0.262, 0.2], [0.278, 0.45], [0.262, 0.7], [0.24, 0.86]];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [[r0, y0], [r1, y1]] = [rings[i], rings[i + 1]];
    plastic.push(binPart(new THREE.CylinderGeometry(r1, r0, y1 - y0, 16, 1, true).translate(t.x, foot + (y0 + y1) / 2, t.z), green));
    if (i) plastic.push(binPart(new THREE.TorusGeometry(r0 + 0.002, 0.008, 4, 16).rotateX(Math.PI / 2).translate(t.x, foot + y0, t.z), green)); // a moulded band
  }
  plastic.push(binPart(new THREE.CylinderGeometry(0.24, 0.255, 0.05, 16).translate(t.x, foot + 0.88, t.z), [0.05, 0.11, 0.06]));
  plastic.push(binPart(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 8).translate(t.x, foot + 0.914, t.z), [0.03, 0.03, 0.03]));
  f.box(0.03, 0.03, 0.09, M.brass, t.x, foot + 0.1, t.z - 0.27, 0.6); // the tap, to the garden
  f.box(0.02, 0.05, 0.02, M.brass, t.x, foot + 0.075, t.z - 0.305, 0.6);
  // The diverter, level from the downpipe into the butt's shoulder.
  const { from, to } = diverterEnds(t, house);
  const way = new THREE.Vector3(to[0] - from[0], 0, to[1] - from[1]);
  const pipe = f.add(new THREE.CylinderGeometry(0.02, 0.02, way.length(), 8), M.gutter, (from[0] + to[0]) / 2, foot + 0.74, (from[1] + to[1]) / 2);
  pipe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
}

/** Two posts with a crosspiece each and two lines sagging between them with pegs left on, and a prop leant to hold one up in the middle. */
function washingLine(f: Frame, M: GardenContext['M'], posts: readonly GardenThing[], at: GroundOf): void {
  const [a, b] = posts;
  if (!a || !b) return;
  const tops = [a, b].map((p) => at(p.x, p.z) + 2.05);
  for (const [i, p] of [a, b].entries()) {
    f.box(0.09, 2.55, 0.09, M.weathered, p.x, tops[i] - 1.275, p.z, 0.6);
    f.box(0.06, 0.07, 0.78, M.weathered, p.x + (i ? -0.07 : 0.07), tops[i] - 0.09, p.z, 0.6);
  }
  const span = b.x - a.x - 0.2;
  const sag = (t: number): number => tops[0] + (tops[1] - tops[0]) * t - 0.07 - 0.62 * t * (1 - t);
  const N = 8;
  for (const dz of [-0.32, 0.32]) {
    for (let k = 0; k < N; k++) {
      const [y0, y1] = [sag(k / N), sag((k + 1) / N)];
      const wire = f.box(Math.hypot(span / N, y1 - y0) + 0.004, 0.007, 0.007, M.paint, a.x + 0.1 + (span * (k + 0.5)) / N, (y0 + y1) / 2, a.z + dz, 1);
      wire.rotation.z = Math.atan2(y1 - y0, span / N);
    }
    for (const t of dz < 0 ? [0.12, 0.2, 0.27, 0.71] : [0.36, 0.55, 0.63, 0.9]) f.box(0.013, 0.075, 0.02, M.timber, a.x + 0.1 + span * t, sag(t) - 0.018, a.z + dz, 0.6);
  }
  // The prop: its forked end under the near line, its foot in the grass a little out from it.
  const [x, y] = [a.x + 0.1 + span * 0.45, sag(0.45)];
  const foot = at(x + 0.35, a.z + 0.75);
  const prop = f.box(0.035, Math.hypot(y - foot, 0.35, 0.43), 0.035, M.timber, x + 0.175, (y + foot) / 2, a.z + 0.535, 0.6);
  prop.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.35, y - foot, -0.43).normalize());
}

/** The cottages' garden shed, level on three bearers over blocks down to the ground, which falls away under it. */
function standShed(f: Frame, M: GardenContext['M'], t: GardenThing, at: GroundOf): void {
  const under = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k) => at(t.x + i * t.hx, t.z + k * t.hz)));
  const floor = Math.max(...under) + 0.14;
  const g = new THREE.Group();
  g.position.y = floor;
  f.group.add(g);
  gardenShed(new Frame({ group: g, x: f.x, z: f.z, yaw: f.yaw, y0: f.y0 + floor, fixedBox: () => undefined }), M, t.x, t.z);
  for (const dx of [-0.85, 0, 0.85]) {
    f.box(0.1, 0.1, 1.62, M.weathered, t.x + dx, floor - 0.045, t.z, 0.6);
    for (const dz of [-0.62, 0.62]) {
      const low = at(t.x + dx, t.z + dz) - 0.08;
      f.box(0.22, floor - 0.09 - low, 0.22, M.stone, t.x + dx, (floor - 0.09 + low) / 2, t.z + dz, 0.8);
    }
  }
  const low = Math.min(...under);
  f.solid(t.x, (floor + 2 + low) / 2, t.z, t.hx, (floor + 2 - low) / 2, t.hz);
}
