// The garage's corner drawn (#1520): the forecourt's concrete with its ramps in off the lane and out onto the street, the footway round it from the lane's
// bridge, the wall round the forecourt, the kerbs and the signs by its two ways (#1533). Where all of it lies is garageCorner.ts's. The footway past the lane's
// houses on the bridge's other side (laneFootway.ts) is laid by the same code, `layFootway`, which narrows each of their loose ends to the road.

import * as THREE from 'three';
import { FORECOURT_LIFT, PAVING_LONG } from './village.ts';
import { CORNER_WALL, MOUTH_KERB } from './garageCorner.ts';
import { FOOTWAY, type FootwayStation } from './laneFootway.ts';
import { drystoneWall } from './kits/walls.ts';
import { buildForecourtSign } from './roadSigns.ts';
import { VILLAGE_SOLID } from './villagePlaces.ts';
import type { VillageContext } from './villageBuildings.ts';

type Pt = readonly [number, number];
type Vertex = [number, number, number];
type HeightAt = (x: number, z: number) => number;
type Corner = NonNullable<VillageContext['S']['corner']>;

/** A mesh being laid: its corners, its texture `tile` metres a repeat, and its triangles. */
export class Laid {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly idx: number[] = [];
  private readonly tile: number;

  constructor(tile: number) {
    this.tile = tile;
  }

  private point([x, y, z]: Vertex, u = x, v = z): number {
    this.pos.push(x, y, z);
    this.uv.push(u / this.tile, v / this.tile);
    return this.pos.length / 3 - 1;
  }

  /** A sheet over rows of points (north to south, or along a run), each row west to east or near side to far, facing up whichever way round they are given; its texture lies by `uv` (row, place along it), or flat on the world. */
  sheet(rows: readonly (readonly Vertex[])[], uv?: (r: number, k: number) => Pt): void {
    const [a, b, c] = [rows[0][0], rows[0][rows[0].length - 1], rows[rows.length - 1][0]];
    const up = (c[2] - a[2]) * (b[0] - a[0]) - (c[0] - a[0]) * (b[2] - a[2]) > 0;
    const at = rows.map((row, r) => row.map((p, k) => (uv ? this.point(p, ...uv(r, k)) : this.point(p))));
    for (let r = 1; r < at.length; r++) {
      for (let k = 1; k < at[r].length; k++) {
        const [p, q, s, t] = [at[r - 1][k - 1], at[r - 1][k], at[r][k - 1], at[r][k]];
        this.idx.push(...(up ? [p, s, q, q, s, t] : [p, q, s, q, t, s]));
      }
    }
  }

  /** A face down from a line of points, `from` to `to` metres off each, seen from its left as it runs: round a slab clockwise from above, its outside. */
  side(line: readonly Vertex[], from: number, to: (i: number) => number): void {
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]];
      const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
      if (len < 1e-6) continue;
      const [a, b] = [this.point([p[0], p[1] + from, p[2]], along, 1), this.point([q[0], q[1] + from, q[2]], along + len, 1)]; // (a metre into the texture, clear of the joint painted along its edge)
      const [c, d] = [this.point([q[0], q[1] + to(i), q[2]], along + len, 1 + from - to(i)), this.point([p[0], p[1] + to(i - 1), p[2]], along, 1 + from - to(i - 1))];
      this.idx.push(a, b, c, a, c, d);
      along += len;
    }
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }
}

/** The places from `a` to `b` a slab is cut at: every whole metre between, as the ground's own grid is, so it lies as the ground does, and its ends. */
const cuts = (a: number, b: number): number[] => [a, ...Array.from({ length: Math.max(0, Math.ceil(b) - Math.floor(a) - 1) }, (_, i) => Math.floor(a) + 1 + i).filter((v) => v > a + 0.02 && v < b - 0.02), b];

/** How deep the concrete's sides go: past the foot of the bank it stands over. */
const SLAB_DEEP = 0.4;

/** The forecourt's concrete with its two ramps, `FORECOURT_LIFT` over the ground, and its sides down into it, as one mesh. */
export function forecourtSlab(corner: Corner, fc: { minX: number, maxX: number, minZ: number, maxZ: number }, heightAt: HeightAt, material: THREE.Material): THREE.Mesh {
  const on = (x: number, z: number): Vertex => [x, heightAt(x, z) + FORECOURT_LIFT, z];
  const laid = new Laid(4);
  const { apronIn: way, apronOut: out } = corner;
  const south = [fc.minX, out.minX, corner.outAcross(fc.maxZ)[1], fc.maxX];
  // The south edge is cut where the way out leaves it, and the west where the way in does, so the ramps meet it corner to corner.
  const xs = [...new Set([...cuts(fc.minX, fc.maxX), ...south])].sort((a, b) => a - b);
  const zs = [...new Set([...cuts(fc.minZ, fc.maxZ), way.minZ, way.maxZ])].sort((a, b) => a - b);
  // Under the garage it goes on only to the wall that turns in to the garage's corner: past that its north edge would be a ledge on the grass along the garage's side.
  const [turnX, brickZ] = [corner.turnX, corner.building.minZ + 0.05];
  const [rowsNorth, rowsSouth] = [[...zs.filter((z) => z < brickZ - 0.02), brickZ], [brickZ, ...zs.filter((z) => z > brickZ + 0.02)]];
  laid.sheet(rowsNorth.map((z) => [...xs.filter((x) => x < turnX - 0.02), turnX].map((x) => on(x, z))));
  laid.sheet(rowsSouth.map((z) => xs.map((x) => on(x, z))));
  const rows = zs.filter((z) => z >= way.minZ && z <= way.maxZ);
  const inX = way.minX + MOUTH_KERB.wide - 0.02; // from under the kerb laid across its mouth (`mouthKerbs`)
  laid.sheet(rows.map((z) => cuts(inX, way.maxX).map((x) => on(x, z))));
  const across = xs.filter((x) => x >= south[1] && x <= south[2]);
  const shares = across.map((x) => (x - south[1]) / (south[2] - south[1]));
  const outRow = (z: number, [a, b]: Pt): Vertex[] => shares.map((t) => on(a + (b - a) * t, z));
  const down = cuts(fc.maxZ, corner.pavedZ);
  const last = cuts(corner.pavedZ, Math.min(...across.map((x) => corner.streetEdge(x))) - MOUTH_KERB.wide - 0.02); // short of the street's edge where that comes in furthest: past it the concrete folded back on itself
  const narrow: Pt = [out.minX, out.maxX];
  const splayed = down.map((z) => outRow(z, corner.outAcross(z)));
  laid.sheet(splayed);
  const mouth = outRow(0, narrow).map(([x]) => on(x, corner.streetEdge(x) - MOUTH_KERB.wide + 0.02)); // under the kerb along the street's edge, which is not quite straight
  laid.sheet([...last.map((z) => outRow(z, narrow)), mouth]);
  // The strip between it and the walls beside it, out to where the ground starts up to the footway.
  const [wallWest, wallSouth] = [corner.flat.minX - 0.09, corner.flat.maxZ + 0.11];
  laid.sheet([...zs.filter((z) => z >= way.maxZ), wallSouth].map((z) => [wallWest, corner.flat.minX, fc.minX].map((x) => on(x, z))));
  laid.sheet([fc.maxZ, wallSouth].map((z) => xs.filter((x) => x <= south[1]).map((x) => on(x, z))));
  laid.sheet(zs.filter((z) => z <= way.minZ).map((z) => [wallWest, corner.flat.minX, fc.minX].map((x) => on(x, z))));
  // And up to the footway each side of the way in, as far as the walls' piers, where the ground is too short and steep for grass.
  const footwayX = corner.walls[0].foot(0, way.maxZ)[0];
  for (const [a, b] of [[way.maxZ, way.kerb.maxZ + 0.3], [way.kerb.minZ - 0.3, way.minZ]]) laid.sheet(cuts(a, b).map((z) => cuts(footwayX - 0.06, wallWest + 0.04).map((x) => on(x, z)))); // (a thumb under what is each side of it, so no line of grass shows between)
  // And on the east out to the wall over the car park, from the garage's south end down beside the way out to the pavement.
  const eastRows = [...zs.filter((z) => z >= corner.building.maxZ - 1).map((z): Pt => [fc.maxX, z]), ...down.slice(1).map((z): Pt => [corner.outAcross(z)[1], z])];
  laid.sheet(eastRows.map(([x, z]) => [on(x, z), on(corner.eastX, z)]));
  const pier = corner.walls[corner.walls.length - 1].sides[0].to; // from the foot of its last pier up to the pavement, a finger in from its outer face
  const byPier = cuts(corner.eastX - 0.03, pier[0] + CORNER_WALL.pier / 2 - 0.02);
  laid.sheet([(): number => pier[1] - 0.05, (x: number): number => corner.pavedAt(x) + 0.06].map((z) => byPier.map((x) => on(x, z(x)))));
  const outer = byPier[byPier.length - 1];
  laid.side([on(outer, pier[1] - 0.05), on(outer, corner.pavedAt(outer) + 0.06)], 0, () => -SLAB_DEEP);
  // And beside the way out, up to the edging that turns in to the south wall's pier.
  const south7 = corner.walls[7].sides[0];
  laid.sheet([wallSouth, south7.to[1] - 0.03].map((z) => cuts(south7.from[0], out.minX).map((x) => on(x, z))));
  // Round it clockwise from the garage's corner, all but where it meets the lane and the street.
  const east = [...xs.filter((x) => x < turnX).map((x) => on(x, fc.minZ)), on(turnX, fc.minZ), on(turnX, brickZ), ...rowsSouth.map((z) => on(fc.maxX, z)), ...xs.filter((x) => x >= south[2]).reverse().map((x) => on(x, fc.maxZ))];
  const outEast = [...last.map((z) => on(narrow[1], z)), mouth[mouth.length - 1]];
  const outWest = [mouth[0], ...[...last, ...down].sort((a, b) => b - a).map((z) => on(narrow[0], z))];
  const west = [...xs.filter((x) => x <= south[1]).reverse().map((x) => on(x, fc.maxZ)), ...zs.filter((z) => z >= way.maxZ).reverse().map((z) => on(fc.minX, z))];
  const inSouth = cuts(inX, way.maxX).reverse().map((x) => on(x, way.maxZ));
  const inNorth = [...cuts(inX, way.maxX).map((x) => on(x, way.minZ)), ...zs.filter((z) => z <= way.minZ).reverse().map((z) => on(fc.minX, z))];
  for (const line of [east, outEast, outWest, west, inSouth, inNorth]) laid.side(line, 0, () => -SLAB_DEEP);
  return laid.mesh(material);
}

/** The columns across a strip of the street, as roadMesh.ts `roadStrip` lays them. */
const COLUMNS = [0, 0.25, 0.5, 0.75, 1];

/**
 * One run of a footway into `paving` and `kerb`: its flags laid as the street's pavement's are (roadMesh.ts `roadStrip`), two across it, a course every metre along, counted back
 * from `ends` m at its last station; its kerb to the road, an edging down to the grass behind and one across each end. `joins` is the row that meets the street's strip, if one does, and lies as that does.
 */
export function layFootway(run: readonly FootwayStation[], { paving, kerb, heightAt, ends, joins = null }: { paving: Laid, kerb: Laid, heightAt: HeightAt, ends: number, joins?: 'first' | 'last' | null }): void {
  const at = ([x, z]: Pt, lift: number): Vertex => [x, heightAt(x, z) + lift, z];
  const along = run.map(() => 0);
  for (let i = run.length - 2; i >= 0; i--) along[i] = along[i + 1] - Math.hypot(run[i + 1].kerb[0] - run[i].kerb[0], run[i + 1].kerb[1] - run[i].kerb[1]);
  const met = joins === 'first' ? 0 : joins === 'last' ? run.length - 1 : -1;
  // That row lies as the street's strip does there, column by column, so no line of grass shows between them.
  const joined = (s: FootwayStation, i: number, t: number): Vertex => {
    const [x, z] = [s.kerb[0] + (s.back[0] - s.kerb[0]) * t, s.kerb[1] + (s.back[1] - s.kerb[1]) * t];
    return i === met ? at([x, z], s.lift) : [x, at(s.kerb, s.lift)[1] + (at(s.back, s.lift)[1] - at(s.kerb, s.lift)[1]) * t, z];
  };
  paving.sheet(run.map((s, i) => COLUMNS.map((t) => joined(s, i, t))), (r, k) => [COLUMNS[k] * (run[r].share ?? 1), (ends + along[r]) / PAVING_LONG]); // (where it narrows its flags are cut, not squeezed)
  const round = [...run].reverse(); // the kerb runs back the way the footway came, so its face is to the road
  kerb.side(round.map((s) => at(s.kerb, s.lift)), 0, (i) => -round[i].lift - 0.05);
  kerb.side(run.map((s) => at(s.back, s.lift)), 0, (i) => -run[i].lift - 0.05); // its edging, down to the grass
  const [first, last] = [run[0], run[run.length - 1]];
  // (Not where it meets the street's strip: straight across, it stood up through the flags there as a dark line.)
  if (met !== 0) kerb.side([at(first.kerb, first.lift), at(first.back, first.lift)], 0, () => -FOOTWAY.lift);
  if (met !== run.length - 1) kerb.side([at(last.back, last.lift), at(last.kerb, last.lift)], 0, () => -FOOTWAY.lift);
  // At a loose end a flush edging is laid along the flags' cut edge as they come in to the road, to the kerb at its tip.
  for (const cut of [run.slice(0, run.findIndex((s) => s.share === undefined) + 1), run.slice(run.findLastIndex((s) => s.share === undefined))]) {
    if (cut.length < 2 || !cut.some((s) => s.share !== undefined)) continue;
    const top = (s: FootwayStation, x: number): Vertex => [x, at(s.kerb, s.lift)[1] + (at(s.back, s.lift)[1] - at(s.kerb, s.lift)[1]) * Math.min(1, (x - s.kerb[0]) / (s.back[0] - s.kerb[0])) + 0.004, s.kerb[1]]; // a hair over the flags it holds
    kerb.sheet(cut.map((s) => [top(s, Math.max(s.kerb[0], s.back[0] - EDGING)), top(s, s.back[0] + 0.004)]), (r, k) => [k * EDGING, 1 + Math.abs(cut[r].kerb[1] - cut[0].kerb[1])]);
  }
}
/** m: how wide the edging along a loose end's cut flags is. */
const EDGING = 0.12;

/** m: how wide the strip of concrete is that beds the wall's foot to the footway beside it, over the gap the grass can't grow in. */
const HAUNCH = 0.16;

/** Into `kerb`: a flat strip of it along `points` and (dx, dz) wide, `up` over the ground, with both its faces down into it. */
export function layKerbStrip(kerb: Laid, heightAt: HeightAt, points: readonly Pt[], [dx, dz]: Pt, up: number): void {
  const row = (ox: number, oz: number): Vertex[] => points.map(([x, z]) => [x + ox, heightAt(x, z) + up, z + oz]);
  const [near, far] = [row(0, 0), row(dx, dz)];
  kerb.sheet(near.map((p, i) => [p, far[i]]), (r, k) => [k * MOUTH_KERB.wide, 1 + Math.hypot(points[r][0] - points[0][0], points[r][1] - points[0][1])]);
  // Both its faces, whichever way round it lies: the one the row is on the left of as it runs, and the other.
  const left = (points[1][0] - points[0][0]) * dz - (points[1][1] - points[0][1]) * dx > 0;
  kerb.side(left ? near : [...near].reverse(), 0, () => -up - 0.05);
  kerb.side(left ? [...far].reverse() : far, 0, () => -up - 0.05);
}

/** Into `kerb`: the flush kerb across the mouth of each way, along the road's edge from one of the footway's dropped kerbs to the other, the edging that holds the bank beside the way out, and the haunch between the footway and the wall (#1533). */
function forecourtKerbs(corner: Corner, kerb: Laid, heightAt: HeightAt): void {
  const { wide, lift } = MOUTH_KERB;
  const strip = (points: readonly Pt[], dx: number, dz: number, up: number): void => layKerbStrip(kerb, heightAt, points, [dx, dz], up);
  const [inMouth, outMouth] = corner.mouths;
  // A thumb into the footway's own kerb at each end, so no line of grass shows between them, and bearing in off the road there by (ix, iz), so its face isn't level with that kerb's.
  const on = (points: readonly Pt[], [ix, iz]: Pt): Pt[] => {
    const past = ([ax, az]: Pt, [bx, bz]: Pt): Pt => { const d = Math.hypot(bx - ax, bz - az); return [bx + ((bx - ax) * 0.03) / d + ix, bz + ((bz - az) * 0.03) / d + iz]; };
    return [past(points[1], points[0]), ...points, past(points[points.length - 2], points[points.length - 1])];
  };
  strip(on(inMouth, [0.006, 0]), wide, 0, lift);
  strip(on(outMouth, [0, -0.006]), 0, -wide, lift);
  const { apronOut: out } = corner;
  const pier = corner.walls[7].sides[0]; // the south wall's, which the edging turns in to
  const [pierX, pierZ] = [pier.from[0] + CORNER_WALL.pier / 2, pier.to[1] - 0.08];
  strip(cuts(pierZ, corner.pavedAt(out.minX) - 0.002).map((z): Pt => [out.minX, z]), -0.1, 0, FORECOURT_LIFT + 0.1);
  strip([[pierX - 0.03, pierZ], [out.minX, pierZ]], 0, 0.1, FORECOURT_LIFT + 0.095); // (its end behind the other's face, and a hair under its top)
  for (const w of corner.walls.filter((v) => v.sides[0].from[0] === v.sides[0].to[0] && v.foot(0, 0)[0] === corner.footway[1][0].back[0])) {
    const [{ from, to }] = w.sides;
    const top = FOOTWAY.lift - (w.thick === CORNER_WALL.pier ? 0.011 : 0.006); // (a pier's laps the length's beside it)
    const x = w.foot(from[0], from[1])[0];
    const zs = cuts(from[1] - 0.005, to[1] + 0.005); // (a hair past its ends)
    kerb.sheet(zs.map((z) => [0, HAUNCH].map((d): Vertex => [x + d, heightAt(x, z) + top, z])), (r, k) => [k * HAUNCH, 1 + zs[r] - zs[0]]);
    for (const [z, a, b] of [[zs[0], 0, HAUNCH], [zs[zs.length - 1], HAUNCH, 0]]) kerb.side([a, b].map((d): Vertex => [x + d, heightAt(x, z) + top, z]), 0, () => -FOOTWAY.lift - 0.05);
  }
}

/** Into the lane's approach: the footway past its houses from the village sign to the bridge, narrowed to the road at both ends. */
export function buildLaneFootway(ctx: VillageContext): void {
  const run = ctx.S.laneWay?.run;
  if (!run) return;
  const { heightAt } = ctx.heights;
  const [paving, kerb] = [new Laid(1), new Laid(1)];
  layFootway(run, { paving, kerb, heightAt, ends: 0 });
  const group = ctx.rootGroup('lane-footway');
  group.add(paving.mesh(ctx.M.paving), kerb.mesh(ctx.M.kerb));
}

/** Into the `garage`'s group: the footway from the bridge round the corner to the street's pavement, the wall round the forecourt with its kerbs, and the signs by the way in and the way out. */
export function buildGarageCorner(ctx: VillageContext, garage: THREE.Object3D): void {
  const { S, M, heights, fixedBox } = ctx;
  const { corner } = S;
  if (!corner) return;
  const { heightAt } = heights;
  const at = ([x, z]: Pt, lift: number): Vertex => [x, heightAt(x, z) + lift, z];
  const paving = new Laid(1);
  const kerb = new Laid(1);
  corner.footway.forEach((run, i) => layFootway(run, { paving, kerb, heightAt, ends: corner.joins, joins: i === corner.footway.length - 1 ? 'last' : null }));
  forecourtKerbs(corner, kerb, heightAt);
  const group = ctx.rootGroup('garage-walls');
  group.add(paving.mesh(M.paving), kerb.mesh(M.kerb));
  for (const w of corner.walls) {
    const deeper = w.sides[0].from[1] === w.sides[0].to[1] ? 0.01 : 0; // those across the lane go a centimetre further down than those along it, so no two feet are level where they meet; the collider stays
    group.add(drystoneWall({
      sides: w.sides, fixedBox, random: ctx.random, stone: M.stone, cap: M.stone,
      heights: { heightAt: (x, z) => at(w.foot(x, z), FOOTWAY.lift)[1] }, // it stands over the footway beside it, and goes down to the slab on its other side
      look: {
        height: w.high, thickness: w.thick, piece: CORNER_WALL.piece, sink: CORNER_WALL.sink + deeper + (w.thick === CORNER_WALL.pier ? 0.05 : 0), tile: 1.65, coping: 0.12, copingOver: 0.1, copingLonger: w.thick === CORNER_WALL.pier ? 0.1 : -0.028, stoneLonger: w.thick === CORNER_WALL.pier ? 0 : -0.02, // (a pier's cap is as far over every side; a length's pieces meet end to end, or they flicker where they lap)
         copingSink: 0.02, copingTile: 0.5,
        footing: 'middle', throughStones: false,
      },
      collider: (p) => {
        const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
        const [along, across] = [p.length / 2, w.thick / 2];
        const bottom = p.bottom + deeper;
        fixedBox(p.x, (p.top + bottom) / 2, p.z, alongZ ? across : along, (p.top - bottom) / 2 + 0.05, alongZ ? along : across);
      },
    }));
  }
  for (const { x, z, plates } of corner.signs) {
    const sign = buildForecourtSign(plates);
    sign.position.set(x, heightAt(x, z), z);
    group.add(sign);
    fixedBox(x, heightAt(x, z) + 1, z, VILLAGE_SOLID.signPost, 1.1, VILLAGE_SOLID.signPost);
  }
  garage.attach(group); // merged with the garage, so its kerbs, concrete and iron are one mesh each
}
