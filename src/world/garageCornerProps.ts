// The garage's corner drawn (#1520): the forecourt's concrete with its ramps in off the lane and out onto the street, the footway round it from the lane's
// bridge, and the low walls between the two. Where all of it lies is garageCorner.ts's. The footway past the lane's houses on the bridge's other side
// (laneFootway.ts) is laid by the same code, `layFootway`, and each of their ends at the bridge finished with `footwayEnd`.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FORECOURT_LIFT, PAVING_LONG, STREET_LIFT } from './village.ts';
import { CORNER_WALL } from './garageCorner.ts';
import { FOOTWAY, type FootwayStation } from './laneFootway.ts';
import { edgeChips } from './roadMesh.ts';
import { chippingGeometry } from './kits/nature.ts';
import { paletteMaterial } from './kits/palette.ts';
import { streamFor } from './propStreams.ts';
import { drystoneWall } from './kits/walls.ts';
import type { VillageContext } from './villageBuildings.ts';

type Pt = readonly [number, number];
type Vertex = [number, number, number];
type HeightAt = (x: number, z: number) => number;
type Corner = NonNullable<VillageContext['S']['corner']>;

/** A mesh being laid: its corners, its texture `tile` metres a repeat, and its triangles. */
class Laid {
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
  laid.sheet(zs.map((z) => xs.map((x) => on(x, z))));
  const rows = zs.filter((z) => z >= way.minZ && z <= way.maxZ);
  laid.sheet(rows.map((z) => [way.minX - 0.05, ...cuts(way.minX, way.maxX)].map((x) => on(x, z)))); // (a thumb over the lane's edge, so no grass shows between them)
  const across = xs.filter((x) => x >= south[1] && x <= south[2]);
  const shares = across.map((x) => (x - south[1]) / (south[2] - south[1]));
  const outRow = (z: number, [a, b]: Pt): Vertex[] => shares.map((t) => on(a + (b - a) * t, z));
  const down = cuts(fc.maxZ, corner.pavedZ);
  const last = cuts(corner.pavedZ, out.maxZ + 0.1); // a hand under the street's tarmac
  const narrow: Pt = [out.minX, out.maxX];
  const splayed = down.map((z) => outRow(z, corner.outAcross(z)));
  laid.sheet(splayed);
  laid.sheet(last.map((z) => outRow(z, narrow)));
  // The strip between it and the walls beside it, out to where the ground starts up to the footway.
  const [wallWest, wallSouth] = [corner.flat.minX - 0.09, corner.flat.maxZ + 0.11];
  laid.sheet([...zs.filter((z) => z >= way.maxZ), wallSouth].map((z) => [wallWest, corner.flat.minX, fc.minX].map((x) => on(x, z))));
  laid.sheet([fc.maxZ, wallSouth].map((z) => xs.filter((x) => x <= south[1]).map((x) => on(x, z))));
  // And up to the footway between the way in and that wall's end, where the ground is too short and steep for grass.
  const [wall] = corner.walls[0].sides;
  const footwayX = corner.walls[0].foot(wall.from[0], wall.from[1])[0];
  laid.sheet(cuts(way.maxZ, wall.from[1] + 0.2).map((z) => cuts(footwayX, wallWest).map((x) => on(x, z))));
  // Round it clockwise from the garage's corner, all but where it meets the lane and the street.
  const east = [...xs.map((x) => on(x, fc.minZ)), ...zs.map((z) => on(fc.maxX, z)), ...xs.filter((x) => x >= south[2]).reverse().map((x) => on(x, fc.maxZ))];
  const outEast = [...splayed.map((r) => r[r.length - 1]), ...last.map((z) => on(narrow[1], z))];
  const outWest = [...last, ...[...down]].sort((a, b) => b - a).map((z) => on(narrow[0], z));
  const west = [...xs.filter((x) => x <= south[1]).reverse().map((x) => on(x, fc.maxZ)), ...zs.filter((z) => z >= way.maxZ).reverse().map((z) => on(fc.minX, z))];
  const inSouth = cuts(way.minX, way.maxX).reverse().map((x) => on(x, way.maxZ));
  const inNorth = [...cuts(way.minX, way.maxX).map((x) => on(x, way.minZ)), ...zs.filter((z) => z <= way.minZ).reverse().map((z) => on(fc.minX, z))];
  for (const line of [east, outEast, outWest, west, inSouth, inNorth]) laid.side(line, 0, () => -SLAB_DEEP);
  return laid.mesh(material);
}

/** The columns across a strip of the street, as roadMesh.ts `roadStrip` lays them. */
const COLUMNS = [0, 0.25, 0.5, 0.75, 1];

/**
 * One run of a footway into `paving` and `kerb`: its flags laid as the street's pavement's are (roadMesh.ts `roadStrip`), two across it, a course every metre along, counted back
 * from `ends` m at its last station; its kerb to the road, an edging down to the grass behind and one across each end. `joins` if its last row meets the street's strip, and lies as that does.
 */
function layFootway(run: readonly FootwayStation[], { paving, kerb, heightAt, ends, joins = false }: { paving: Laid, kerb: Laid, heightAt: HeightAt, ends: number, joins?: boolean }): void {
  const at = ([x, z]: Pt, lift: number): Vertex => [x, heightAt(x, z) + lift, z];
  const along = run.map(() => 0);
  for (let i = run.length - 2; i >= 0; i--) along[i] = along[i + 1] - Math.hypot(run[i + 1].kerb[0] - run[i].kerb[0], run[i + 1].kerb[1] - run[i].kerb[1]);
  // Its last row lies as the street's strip does there, column by column, so no line of grass shows between them.
  const joined = (s: FootwayStation, i: number, t: number): Vertex => {
    const [x, z] = [s.kerb[0] + (s.back[0] - s.kerb[0]) * t, s.kerb[1] + (s.back[1] - s.kerb[1]) * t];
    return joins && i === run.length - 1 ? at([x, z], s.lift) : [x, at(s.kerb, s.lift)[1] + (at(s.back, s.lift)[1] - at(s.kerb, s.lift)[1]) * t, z];
  };
  paving.sheet(run.map((s, i) => COLUMNS.map((t) => joined(s, i, t))), (r, k) => [COLUMNS[k], (ends + along[r]) / PAVING_LONG]);
  const round = [...run].reverse(); // the kerb runs back the way the footway came, so its face is to the road
  kerb.side(round.map((s) => at(s.kerb, s.lift)), 0, (i) => -round[i].lift - 0.05);
  kerb.side(run.map((s) => at(s.back, s.lift)), 0, (i) => -run[i].lift - 0.05); // its edging, down to the grass
  const [first, last] = [run[0], run[run.length - 1]];
  kerb.side([at(first.kerb, first.lift), at(first.back, first.lift)], 0, () => -FOOTWAY.lift);
  kerb.side([at(last.back, last.lift), at(last.kerb, last.lift)], 0, () => -FOOTWAY.lift);
}

/** m: the kerb laid across a footway's end at the bridge, and the gravel past it: how far on it runs by the road and how far past the footway's back edge. */
const END = { kerb: 0.15, bed: 1.5, beyond: 0.45 };

/**
 * A footway's end at the bridge, as a council leaves one: a flush kerb across the flags' cut ends, and a bed of gravel on from it that sinks into the verge before the
 * bridge's pier. `way` is 1 where it runs on south from `s`, -1 north. The gravel and its loose chips come back as meshes.
 */
function footwayEnd(s: FootwayStation, way: 1 | -1, kerb: Laid, heightAt: HeightAt, random: () => number): THREE.Mesh[] {
  const [x0, x1, z0] = [s.kerb[0], s.back[0], s.kerb[1]];
  const on = (x: number, z: number, up: number): Vertex => [x, heightAt(x, z) + up, z];
  const top = s.lift + 0.004; // a hair over the flags it holds, so neither is drawn through the other
  const [a, b] = [z0 - way * 0.004, z0 + way * END.kerb];
  const [w, e] = [x0 - 0.004, x1 + 0.004];
  kerb.sheet([a, b].map((z) => [w, e].map((x) => on(x, z, top))), (r, k) => [k * (x1 - x0), 1 + r * END.kerb]);
  const ring: Vertex[] = [on(w, a, top), on(w, b, top), on(e, b, top), on(e, a, top)];
  kerb.side(way > 0 ? [...ring].reverse() : ring, 0, () => -FOOTWAY.lift);
  const bed = new Laid(1);
  const gravel = paletteMaterial('gravel');
  const across = [0, 0.3, 0.6, 0.85, 1];
  const ups = [0.066, 0.06, 0.045, 0.012, -0.05];
  const swing = [random() * 6, random() * 6];
  const rows: Vertex[][] = [];
  for (let d = -0.5; d <= END.bed + 0.01; d += 0.125) {
    // From the tarmac's own edge, a little over it, to past the footway's back edge beside its end, coming in to the road as it goes on, its edge wandering.
    const wide = (x1 - x0 + END.beyond) * (d < 0 ? 0.92 + 0.16 * (d + 0.5) : 1 - 0.75 * (d / END.bed) ** 2) + Math.sin(d * 6.7 + swing[0]) * 0.05 + Math.sin(d * 15 + swing[1]) * 0.04;
    const sunk = d < 0 ? 0.05 * (-d / 0.5) : Math.max(0, d / END.bed - 0.8) * 0.45; // under the flags' edge behind, and down into the grass at its far end
    rows.push(across.map((t, k) => on(x0 + (d < 0 ? 0.01 : -0.06) + wide * t, z0 + way * d, ups[k] - sunk + (k > 0 && k < 4 ? (random() - 0.5) * 0.012 : 0))));
  }
  bed.sheet(rows);
  const spot = ([x, , z]: Vertex): { x: number, z: number } => ({ x, z });
  const chips = edgeChips(rows.slice(5).map((r) => spot(r[3])), rows.slice(5).map((r) => spot(r[1])), random, 60).map(({ x, z }) => {
    const size = 0.012 + random() ** 2 * 0.022;
    return chippingGeometry().scale(size, size * 0.6, size * (0.7 + random() * 0.4)).rotateY(random() * Math.PI).translate(x, heightAt(x, z) + size * 0.2, z);
  });
  return [bed.mesh(gravel), new THREE.Mesh(mergeGeometries(chips), gravel)];
}

/** Into the lane's approach: the footway past its houses from the village sign to the bridge, finished at both ends. */
export function buildLaneFootway(ctx: VillageContext): void {
  const run = ctx.S.laneWay?.run;
  if (!run) return;
  const { heightAt } = ctx.heights;
  const random = streamFor('laneFootwayEnds');
  const [paving, kerb] = [new Laid(1), new Laid(1)];
  layFootway(run, { paving, kerb, heightAt, ends: 0 });
  const group = ctx.rootGroup('lane-footway');
  const ends = [...footwayEnd(run[0], -1, kerb, heightAt, random), ...footwayEnd(run[run.length - 1], 1, kerb, heightAt, random)];
  group.add(paving.mesh(ctx.M.paving), kerb.mesh(ctx.M.kerb), ...ends);
}

/** Into the `garage`'s group: the footway from the bridge round the corner to the street's pavement, the tarmac in the crook of its bend (`road`), and the walls that stand between it and the forecourt. */
export function buildGarageCorner(ctx: VillageContext, garage: THREE.Object3D, road: THREE.Material): void {
  const { S, M, heights, fixedBox } = ctx;
  const { corner } = S;
  if (!corner) return;
  const { heightAt } = heights;
  const at = ([x, z]: Pt, lift: number): Vertex => [x, heightAt(x, z) + lift, z];
  const paving = new Laid(1);
  const kerb = new Laid(1);
  corner.footway.forEach((run, i) => layFootway(run, { paving, kerb, heightAt, ends: corner.joins, joins: i === corner.footway.length - 1 }));
  const end = footwayEnd(corner.footway[0][0], -1, kerb, heightAt, streamFor('garageFootwayEnd'));
  const crook = new Laid(1);
  const { corner: c, round } = corner.cornerTarmac;
  crook.sheet([round.map((p) => at(p, STREET_LIFT)), round.map(() => at(c, STREET_LIFT))]);
  const group = ctx.rootGroup('garage-walls');
  group.add(paving.mesh(M.paving), kerb.mesh(M.kerb), crook.mesh(road), ...end);
  for (const w of corner.walls) {
    group.add(drystoneWall({
      sides: w.sides, fixedBox, random: ctx.random, stone: M.stone, cap: M.stone,
      heights: { heightAt: (x, z) => at(w.foot(x, z), FOOTWAY.lift)[1] }, // it stands over the footway beside it, and goes down to the slab on its other side
      look: {
        height: w.high, thickness: CORNER_WALL.thick, piece: CORNER_WALL.piece, sink: CORNER_WALL.sink, tile: 1.65, coping: 0.12, copingOver: 0.1, copingLonger: 0.02, copingSink: 0.02, copingTile: 0.5,
        footing: 'middle', throughStones: false,
      },
      collider: (p) => {
        const alongZ = Math.abs(Math.sin(p.yaw)) > 0.5;
        const [along, across] = [p.length / 2, CORNER_WALL.thick / 2];
        fixedBox(p.x, (p.top + p.bottom) / 2, p.z, alongZ ? across : along, (p.top - p.bottom) / 2 + 0.05, alongZ ? along : across);
      },
    }));
  }
  garage.attach(group); // merged with the garage, so its kerbs, concrete and iron are one mesh each
}
