// The gardens of the twelve houses on the village street, drawn (#1528), where streetGardens.ts has them: the hedges, the front of each along the pavement with its gates, the
// lawn, a bed or two, the bins and a cottage's shed, all of it on the drawn ground. In the street's own materials, with the lane gardens' lawn, plants and bins, so the
// street's merge draws the twelve in a few calls. What nobody sees (undersides, a brick wall's top under its coping) is left out.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../core/random.ts';
import { gateLeafPieces, gatePostPieces } from './kits/gates.ts';
import { gardenShrubModel, BEDDING_INSET, BEDDING_PAGE } from './kits/nature.ts';
import { wheelieBin, wheelieBinMaterial } from './kits/streetFurniture.ts';
import { drystoneWall } from './kits/walls.ts';
import { drawnGround, gardenBinColours, layFlags, plantsMaterial, standShed, Sheet, LEAVES, LIFT, type GroundOf } from './laneGardenProps.ts';
import { worldBox } from './outbuildingProps.ts';
import { lawnMaterial } from './smallFarmGarden.ts';
import { along, lawnTo, streetGarden, streetGround, FRONTS, STREET_BED, type FrontGate, type StreetGarden } from './streetGardens.ts';
import { frameFor, type VillageContext } from './villageBuildings.ts';
import { groundHedge } from './villageHouses.ts';
import { flowerClump, type Frame } from './villageKit.ts';
import { TERRACE_LIFT, type GardenHouse } from './village.ts';

type StreetContext = Pick<VillageContext, 'root' | 'groups' | 'M' | 'heights' | 'fixedBox' | 'S'>;
type Point = { x: number, z: number };

/** The name of each street garden's group of what lies flat, which throws no shadow (villageProps.ts). */
export const STREET_GARDEN_GROUND = 'street-garden-ground';

/** Builds the garden of the street house `b`; nothing for any other. */
export function buildStreetGarden(ctx: StreetContext, b: GardenHouse & { id: string, yaw: number }): void {
  const g = streetGarden(ctx.S, b);
  if (!g) return;
  const f = frameFor(ctx, { ...b, id: `${b.id}-garden` });
  const at = drawnGround(ctx, f, g.inner);
  for (const p of g.hedges) groundHedge(ctx, f, p);
  buildFront(ctx, f, b, g, at);
  for (const gate of g.gates) hangGate(ctx, f, g, gate, at);

  const floor = new THREE.Group();
  floor.name = STREET_GARDEN_GROUND;
  floor.position.copy(f.group.position);
  floor.rotation.copy(f.group.rotation);
  ctx.root.add(floor);
  ctx.groups.push(floor);
  const { lawn, soil } = layStreetGround(g, at, (((Math.cos(b.yaw) * -b.z) % 1) + 1) % 1);
  floor.add(new THREE.Mesh(lawn, lawnMaterial()));
  for (const q of g.flags) {
    const { flags, edge } = layFlags(q, at);
    for (const geo of flags) floor.add(new THREE.Mesh(geo, ctx.M.paving));
    if (!edge) continue;
    f.box(edge.w, edge.h, edge.d, ctx.M.stone, edge.x, edge.y, edge.z, 0.8);
    f.solid(edge.x, edge.y + 0.0225, edge.z, edge.w / 2, edge.h / 2 + 0.0225, edge.d / 2);
  }
  const { low, shrubs } = plant(g, at, b.id);
  f.add(mergeGeometries([soil, ...low]), ctx.M.bedding, 0, 0, 0);
  f.add(mergeGeometries(shrubs), plantsMaterial(), 0, 0, 0);
  f.add(mergeGeometries(standBins(f, g, at)), wheelieBinMaterial(), 0, 0, 0);
  if (g.shed) standShed(f, ctx.M, g.shed, at);
}

/** A strip `thick` across swept along `points`, from `low` to `top` over the ground at each, mitred where it turns: its two faces, its ends and, unless it is hidden, its top. */
function sweep(points: readonly Point[], thick: number, low: (p: Point) => number, top: (p: Point) => number, tile: number, capped = true): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const quad = (c: ReadonlyArray<readonly [number, number, number, number, number]>): void => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z, u, v] = c[i];
      pos.push(x, y, z);
      uv.push(u / tile, v / tile);
    }
  };
  let s = 0;
  const rows = points.map((p, i) => {
    const [a, c] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const long = Math.hypot(c.x - a.x, c.z - a.z);
    const [nx, nz] = [(-(c.z - a.z) / long) * (thick / 2), ((c.x - a.x) / long) * (thick / 2)];
    if (i) s += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    return { out: [p.x + nx, p.z + nz] as const, back: [p.x - nx, p.z - nz] as const, lo: low(p), hi: top(p), s };
  });
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    const wall = (p: readonly [number, number], q: readonly [number, number], h: typeof a, k: typeof a): void =>
      quad([[p[0], h.lo, p[1], h.s, h.lo - h.hi], [q[0], k.lo, q[1], k.s, k.lo - k.hi], [q[0], k.hi, q[1], k.s, 0], [p[0], h.hi, p[1], h.s, 0]]);
    wall(a.out, b.out, a, b);
    wall(b.back, a.back, b, a);
    if (capped) quad([[a.out[0], a.hi, a.out[1], a.s, 0], [b.out[0], b.hi, b.out[1], b.s, 0], [b.back[0], b.hi, b.back[1], b.s, thick], [a.back[0], a.hi, a.back[1], a.s, thick]]);
  }
  const end = (r: typeof rows[number], p: readonly [number, number], q: readonly [number, number]): void =>
    quad([[p[0], r.lo, p[1], 0, r.lo - r.hi], [q[0], r.lo, q[1], thick, r.lo - r.hi], [q[0], r.hi, q[1], thick, 0], [p[0], r.hi, p[1], 0, 0]]);
  end(rows[0], rows[0].back, rows[0].out);
  end(rows[rows.length - 1], rows[rows.length - 1].out, rows[rows.length - 1].back);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** A garden's front along the pavement, in its own kind, with a solid for each piece of it. */
function buildFront(ctx: StreetContext, f: Frame, b: GardenHouse & { id: string }, g: StreetGarden, at: GroundOf): void {
  const { M } = ctx;
  const { h, thick } = FRONTS[g.kind];
  const point = (x: number): Point => ({ x, z: g.line(x) });
  const put = (geo: THREE.BufferGeometry, material: THREE.Material): void => { f.add(geo, material, 0, 0, 0); };
  for (const [from, to] of g.runs) {
    const points = along(from, to, 1).map(point);
    const over = (up: number) => (p: Point): number => at(p.x, p.z) + up;
    if (g.kind === 'hedge') put(sweep(points, thick, over(-0.3), over(h), 1), M.hedge);
    if (g.kind === 'brick') {
      put(sweep(points, thick, over(-0.3), over(h - 0.06), 1.2, false), M.brick);
      put(sweep([point(from - 0.02), ...points.slice(1, -1), point(to + 0.02)], thick + 0.08, over(h - 0.08), over(h), 0.8), M.stone);
    }
    if (g.kind === 'picket') fence(f, M, points, (x) => g.line(x), at);
    if (g.kind === 'railings') railings(put, M, points, (x) => g.line(x), at);
  }
  if (g.kind === 'stone') {
    const sides = g.runs.flatMap(([from, to]) => {
      const xs = along(from, to, 3.2).map((x) => { const p = f.world(x, g.line(x)); return [p.x, p.z]; });
      return xs.slice(1).map((q, i) => ({ from: xs[i], to: q }));
    });
    ctx.root.add(drystoneWall({
      sides, heights: ctx.heights, fixedBox: ctx.fixedBox, random: stream(1528, 'streetWall', b.id), stone: M.stone, cap: M.stone, collider: null,
      look: { height: h - 0.08, thickness: thick, piece: 1.6, sink: 0.4, coping: 0.1, copingOver: 0.06, copingLonger: 0.02, copingSink: 0.01, tile: 0.9, copingTile: 0.6 },
    }));
  }
  for (const p of g.pieces) solidOn(ctx, f, p, h, at);
}

/** A turned solid `h` high, from under the lowest ground beneath it. */
function solidOn(ctx: StreetContext, f: Frame, p: { x: number, z: number, hx: number, hz: number, turn: number }, h: number, at: GroundOf): void {
  const ends = [-1, 0, 1].map((s) => at(p.x + s * p.hx * Math.cos(p.turn), p.z - s * p.hx * Math.sin(p.turn)));
  const [low, top] = [Math.min(...ends) - 0.3, Math.max(...ends) + h];
  const w = f.world(p.x, p.z);
  ctx.fixedBox(w.x, f.y0 + (low + top) / 2, w.z, p.hx, (top - low) / 2, p.hz, f.yaw + p.turn);
}

const GRAIN = 1.7;

/** A white picket fence along `points`: pointed pales on two rails, on posts behind them, every pale standing upright on the ground where it is. */
function fence(f: Frame, M: StreetContext['M'], points: readonly Point[], line: (x: number) => number, at: GroundOf): void {
  const [a, b] = [points[0], points[points.length - 1]];
  for (const y of [0.24, 0.68]) f.add(sweep(points, 0.03, (p) => at(p.x, p.z) + y, (p) => at(p.x, p.z) + y + 0.08, 0.5), M.paint, 0, 0, 0);
  for (const x of along(a.x, b.x, 1.9)) f.box(0.09, 1.25, 0.09, M.paint, x, at(x, line(x)) + 0.325, line(x) - 0.05, 0.5);
  const xs = along(a.x + 0.09, b.x - 0.09, 0.14);
  const shape = new THREE.Shape().moveTo(-0.037, 0).lineTo(0.037, 0).lineTo(0.037, 0.8).lineTo(0, 0.85).lineTo(-0.037, 0.8);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false });
  for (const x of xs) f.add(geo.clone(), M.paint, x, at(x, line(x)) + 0.07, line(x) + 0.014, -Math.atan(line(x + 0.5) - line(x - 0.5)));
}

/** Iron railings along `points`: a stone kerb, two flat bars and an upright every 13 cm through the upper one to its point. */
function railings(put: (geo: THREE.BufferGeometry, material: THREE.Material) => void, M: StreetContext['M'], points: readonly Point[], line: (x: number) => number, at: GroundOf): void {
  put(sweep(points, 0.24, (p) => at(p.x, p.z) - 0.3, (p) => at(p.x, p.z) + 0.26, 0.8), M.stone);
  for (const y of [0.36, 0.94]) put(sweep(points, 0.035, (p) => at(p.x, p.z) + y, (p) => at(p.x, p.z) + y + 0.014, 1), M.iron);
  const [a, b] = [points[0], points[points.length - 1]];
  const bars: THREE.BufferGeometry[] = [];
  for (const x of along(a.x + 0.07, b.x - 0.07, 0.13)) {
    const y = at(x, line(x)) + 0.24;
    bars.push(new THREE.CylinderGeometry(0.009, 0.009, 0.78, 4, 1, true).translate(x, y + 0.39, line(x)), new THREE.ConeGeometry(0.018, 0.09, 4, 1, true).translate(x, y + 0.81, line(x)));
  }
  put(mergeGeometries(bars), M.iron);
}

/** The gate opposite a path, shut between its two posts: the gates kit's garden leaf, its pales to the street, on two strap hinges with a ring latch. */
function hangGate(ctx: StreetContext, f: Frame, g: StreetGarden, gate: FrontGate, at: GroundOf): void {
  const { M } = ctx;
  const { h, post: w } = FRONTS[g.kind];
  const wood = g.kind === 'picket' ? M.paint : g.kind === 'railings' ? M.paintDark : M.timber;
  const add = (geo: THREE.BufferGeometry, material: THREE.Material, p: Point, y: number): void => { f.add(geo, material, p.x, y, p.z, gate.turn); };
  for (const p of gate.posts) {
    const y = at(p.x, p.z);
    const [kind, mat, cap] = g.kind === 'brick' ? ['pier', M.brick, M.stone] as const : g.kind === 'stone' ? ['stone', M.stone, M.stone] as const : ['timber', g.kind === 'picket' ? M.paint : M.timber, M.timber] as const;
    const tall = h + 0.25;
    if (g.kind === 'railings') {
      add(worldBox(w, tall + 0.3, w, 1), M.iron, p, y + (tall - 0.3) / 2);
      add(new THREE.ConeGeometry(w * 0.72, 0.1, 4, 1, true).rotateY(Math.PI / 4), M.iron, p, y + tall + 0.05);
    } else {
      for (const q of gatePostPieces(kind, kind === 'pier' ? { w, h: tall, sink: 0.35, tile: 1.2, cap: { w: w + 0.08, h: 0.08 } } : { w, h: tall, sink: 0.35, cap: w + 0.05 })) if (q.role !== 'footing') add(q.geo, q.role === 'cap' ? cap : mat, p, y);
    }
    solidOn(ctx, f, { ...p, hx: w / 2, hz: w / 2, turn: gate.turn }, tall, at);
  }
  const [p, q] = gate.posts;
  const gap = Math.hypot(q.x - p.x, q.z - p.z) - w;
  const long = gap - 0.03;
  const y = Math.max(at(p.x, p.z), at(gate.x, gate.z), at(q.x, q.z)) + TERRACE_LIFT;
  const [c, s] = [Math.cos(gate.turn), Math.sin(gate.turn)];
  const hinge = { x: gate.x - (c * long) / 2, z: gate.z + (s * long) / 2 };
  for (const piece of gateLeafPieces('garden', long)) add(piece.geo, wood, hinge, y);
  const iron = (bw: number, bh: number, bd: number, x: number, up: number, z: number): void => add(worldBox(bw, bh, bd, 1).translate(x, up, z), M.iron, hinge, y);
  for (const up of [0.2, 0.7]) {
    iron(0.34, 0.03, 0.008, 0.17, up, -0.021);
    iron(0.05, 0.05, 0.03, -0.012, up, -0.015); // its knuckle on the pin in the post
  }
  iron(0.05, 0.12, 0.008, long - 0.05, 0.62, 0.038);
  iron(0.012, 0.09, 0.02, long - 0.05, 0.615, 0.05);
  iron(0.13, 0.022, 0.012, long - 0.02, 0.66, -0.024); // the bar into the post
}

/** The lawn and the soil over the drawn ground, a metre's square of it at a time as the game's ground is, cut where one kind meets the next and along the front's own line. The squares stand on the ground's own: `offset` is how far they are along z from the house's. */
function layStreetGround(g: StreetGarden, at: GroundOf, offset: number): { lawn: THREE.BufferGeometry, soil: THREE.BufferGeometry } {
  const m = STREET_BED.under;
  const [minX, maxX, minZ] = [g.inner.minX - m, g.inner.maxX + m, g.inner.minZ - m];
  const deep = g.terrace.maxZ - 0.1;
  const rects = [g.house, g.terrace, g.backBed, ...g.flags.map((q) => q.r), ...g.paths.map((p) => ({ minX: p.minX, maxX: p.maxX, minZ: deep, maxZ: Infinity }))];
  const cuts = (lo: number, hi: number, at0: readonly number[]): number[] => {
    const all = [lo, hi, ...at0.filter((v) => v > lo && v < hi)].sort((p, q) => p - q);
    return all.filter((v, i) => i === 0 || v - all[i - 1] > 1e-4);
  };
  const lawn = new Sheet();
  const soil = new Sheet();
  const [s0, s1] = [BEDDING_PAGE.soil[0] + BEDDING_INSET, BEDDING_PAGE.soil[1] - BEDDING_INSET];
  const top: GroundOf = (x, z) => at(x, z) + LIFT.lawn;
  const dug: GroundOf = (x, z) => at(x, z) + LIFT.soil;
  const kind = (x: number, z: number): string | null => streetGround(g, x, z);
  const kindBelow = (x: number, z: number, far: number): string | null => kind(x, Math.min(z, far - 0.01)); // a square cut slantwise by the front is what it is short of it
  const e = 0.02;
  for (let ix = Math.floor(minX); ix < maxX; ix++) {
    const strips = cuts(Math.max(ix, minX), Math.min(ix + 1, maxX), [...g.frontBed, ...rects.flatMap((r) => [r.minX, r.maxX])]);
    for (let i = 0; i + 1 < strips.length; i++) {
      const [x0, x1] = [strips[i], strips[i + 1]];
      const mx = (x0 + x1) / 2;
      const [f0, f1] = [lawnTo(g, x0, mx), lawnTo(g, x1, mx)];
      const far = Math.max(f0, f1);
      const inBed = mx > g.frontBed[0] && mx < g.frontBed[1];
      if (inBed) {
        const uv = (x: number, z: number): readonly [number, number] => [s0 + (s1 - s0) * (x - ix), 0.05 + 0.13 * (((ix % 5) + 5) % 5) + 0.3 * (z - lawnTo(g, x, mx))];
        soil.across([[x0, f0], [x0, g.line(x0)], [x1, g.line(x1)], [x1, f1]], dug, uv, 0.9);
        lawn.edge([x0, f0], [x1, f1], top);
      }
      for (let iz = Math.floor(minZ - offset) + offset; iz < far; iz++) {
        const rows = cuts(Math.max(iz, minZ), Math.min(iz + 1, far), rects.filter((r) => r.minX < mx && r.maxX > mx).flatMap((r) => [r.minZ, r.maxZ]));
        for (let k = 0; k + 1 < rows.length; k++) {
          const [z0, z1] = [rows[k], rows[k + 1]];
          const mz = (z0 + z1) / 2;
          const what = kindBelow(mx, mz, (f0 + f1) / 2);
          if (what === 'bed' && z1 <= g.backBed.maxZ + 1e-6) soil.top(x0, x1, z0, z1, dug, (x, z) => [s0 + (s1 - s0) * (x - ix), 0.35 + 0.3 * (z - iz)], 0.9);
          if (what !== 'lawn' || (z0 >= f0 && z0 >= f1)) continue;
          const to = (v: number, z: number): readonly [number, number] => [v, Math.min(z, v === x0 ? f0 : f1)];
          const c = [to(x0, z0), to(x0, z1), to(x1, z1), to(x1, z0)] as const;
          lawn.across(c, top, (x, z) => [x, z]);
          if (kindBelow(x0 - e, mz, f0) !== 'lawn') lawn.edge(c[0], c[1], top);
          if (kindBelow(x1 + e, mz, f1) !== 'lawn') lawn.edge(c[2], c[3], top);
          if (kind(mx, z0 - e) !== 'lawn') lawn.edge(c[3], c[0], top);
          if (z1 < Math.min(f0, f1) && kind(mx, z1 + e) !== 'lawn') lawn.edge(c[1], c[2], top);
        }
      }
    }
  }
  return { lawn: lawn.geometry(), soil: soil.geometry(true) };
}

/** What is planted: along the front's bed, shrubs behind it and clumps of flowers before them, and a few shrubs along the back hedge. A garden's chance is a stream of its own. */
function plant(g: StreetGarden, at: GroundOf, id: string): { low: THREE.BufferGeometry[], shrubs: THREE.BufferGeometry[] } {
  const random = stream(1528, 'streetGardens', id);
  const low: THREE.BufferGeometry[] = [];
  const shrubs: THREE.BufferGeometry[] = [];
  const shrub = (x: number, z: number, height: number): void => {
    const n = shrubs.length;
    shrubs.push(gardenShrubModel(random, { height, flower: g.style.blossom[n % g.style.blossom.length], leaf: LEAVES[n % LEAVES.length], column: n % 2 ? 'alder' : 'hazel' }).translate(x, at(x, z) + LIFT.soil, z));
  };
  const clump = (x: number, z: number): void => {
    low.push(flowerClump(random, { r: 0.17, trails: false, index: g.style.bedding + Math.floor(random() * 2), size: 0.85 + random() * 0.35 }).translate(x, at(x, z) + LIFT.soil, z));
  };
  const [a, b] = g.frontBed;
  const back = FRONTS[g.kind].thick / 2;
  for (let x = a + 0.75; x < b - 0.5; x += 2.2 + random() * 1) shrub(x, g.line(x) - back - 0.26, 0.66 + random() * 0.28);
  for (let x = a + 0.5; x < b - 0.25; x += 0.6 + random() * 0.45) clump(x, lawnTo(g, x) + 0.2 + random() * 0.1);
  for (let x = g.backBed.minX + 0.9; x < g.backBed.maxX - 0.4; x += 2.4 + random() * 1.2) shrub(x, g.backBed.minZ + STREET_BED.under + 0.42, 0.85 + random() * 0.45);
  return { low, shrubs };
}

/** The bins, each upright on what it stands on: its slab of flags, or a terrace's paving. */
function standBins(f: Frame, g: StreetGarden, at: GroundOf): THREE.BufferGeometry[] {
  const slab = g.flags.find((q) => q.level)?.r;
  const level = slab ? Math.max(...[0, 0.25, 0.5, 0.75, 1].flatMap((i) => [0, 0.25, 0.5, 0.75, 1].map((k) => at(slab.minX + i * (slab.maxX - slab.minX), slab.minZ + k * (slab.maxZ - slab.minZ))))) + LIFT.flags : null;
  return g.bins.map((t, i) => {
    const ground = at(t.x, t.z);
    const top = level ?? ground + TERRACE_LIFT;
    f.solid(t.x, (ground - 0.1 + top + 1.05) / 2, t.z, t.hx, (top + 1.05 - ground + 0.1) / 2, t.hz);
    return wheelieBin({ body: gardenBinColours[i % 2], lid: g.style.lids[i % 2], number: '' }).rotateY(t.yaw).translate(t.x, top - 0.002, t.z);
  });
}
