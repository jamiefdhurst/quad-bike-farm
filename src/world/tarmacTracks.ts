// The tarmac of the drive, her track and the small farm's track (`farmTrack`), sharp from the seat (#1471). All three are painted into the ground
// (`drawRoad` in groundTexture.ts), so the mud, the rain, the frost and the snow lie on them, but at the ground's resolution they read from the seat as a
// blurred grey band. Here they get the roads kit's drive tarmac laid along them as a detail layer, as the stone tracks have their hardcore (#1447,
// groundDetail.ts), with the repairs' sealed seams and the straw carried out of the gateways laid sharp over it, and the drive's potholes left to the
// paint's own dark wet water, ungrained. Nothing here is solid, and it draws only from its own stream, so every collider and everything else the farm
// deals is as it was.

import * as THREE from 'three';
import type { BuildContext } from './buildContext.ts';
import { tarmacTexture, TARMAC_TILE, TARMAC_EDGE } from './kits/roads.ts';
import { detailLayerMaterial } from './kits/detailLayer.ts';
import { detailStrips, alongOf, tiled, LIFT, type DetailMark, type PaintedRoad } from './groundDetail.ts';
import { groundRoadPlan, type RoadPlan } from './groundTexture.ts';
import { offSlab, filletDistance, type Fillet } from './roads.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { streamFor } from './propStreams.ts';
import { groundHoles } from './terrainHeight.ts';

/** The width of a repair's sealed seam, the band of tar run round its edge (m), and how dark it brings the tarmac. */
const SEAM = 0.09;
const SEAM_SHADE = 0.75;
/** A repair's own fill: a newer binder with its chippings less proud (how much of the layer's texture still shows through it: the old cracks are in
 *  that texture, kits/roads.ts, so a bigger share brought them back through the fill, round 11), and how dark the paint's fill and its together bring
 *  the tarmac, by its `tone`: the near-black tone 0 about as the paint has it at its darkest (darker read as a black mat with the grain taken out, round
 *  10), the browner tone 1 brought down a little (it read too near the old tarmac from the seat). The layer makes up what the paint's fill (`drawRoad`,
 *  tone 0 rgb 22 and tone 1 44 at 0.2 + 0.15 `shade` over the drive's 75) leaves, so a faint one reads as well as a strong one. */
const FILL_TOTAL = [0.75, 0.72];
const FILL_TEXTURE = 0.18;
/** How dark a repair's fill as `drawRoad` paints it brings the drive's tarmac. */
const painted = (q: { tone: number, shade: number }): number => 1 - (0.2 + 0.15 * q.shade) * (1 - (q.tone ? 44 : 22) / 75);
/** A stalk of straw's width (m) and how it lightens the tarmac under it, yellower than grey. */
const STRAW = 0.012;
const STRAW_SHADE: [number, number, number] = [1.3, 1.22, 1.02];

/**
 * The marks laid sharp over a tarmac road's layer from its plan (`planRoad`): each repair's sealed seam, a band `SEAM` wide just inside its outline,
 * each stalk of straw carried out of a gateway (`washes`), and each pothole (`potholes`) with none of the layer's texture, so the paint's dark wet water
 * shows as it is painted. A repair dealt `over` an earlier one is not laid. Pure: the same marks from the same plan.
 */
export function tarmacMarks(road: PaintedRoad, plan: RoadPlan): DetailMark[] {
  const marks: DetailMark[] = [];
  // Each mark divides the strip's grain out of what is under it, so one laid over another divides it out twice and the cracks come out pale: a
  // pothole or a stalk of straw that reaches a laid repair is left to the repair's fill, which has taken most of the grain out already.
  const laid = (plan.patches ?? []).filter((q) => !q.over).map((q) => ({ x: q.x, z: q.z, r: Math.max(...q.outline.map((p) => Math.hypot(p.x - q.x, p.z - q.z))) }));
  const onRepair = (x: number, z: number, r: number): boolean => laid.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + r);
  /** Whether (x, z) lies inside a laid repair's outline. */
  const inRepair = (x: number, z: number): boolean => (plan.patches ?? []).some((q) => !q.over && q.outline.reduce((inside, p, i) => {
    const o = q.outline[(i + 1) % q.outline.length];
    return (p.z > z) !== (o.z > z) && x < p.x + ((z - p.z) * (o.x - p.x)) / (o.z - p.z) ? !inside : inside;
  }, false));
  for (const q of plan.patches ?? []) {
    if (q.over) continue;
    const ring = q.outline;
    const cx = ring.reduce((t, p) => t + p.x, 0) / ring.length;
    const cz = ring.reduce((t, p) => t + p.z, 0) / ring.length;
    const inner = ring.map((p) => {
      const d = Math.hypot(p.x - cx, p.z - cz);
      const v = Math.sin((p.x * 7.13 + p.z * 31.7) * 1.31) * 43758.5453;
      const band = Math.min(d * 0.2, SEAM * (0.35 + 1.3 * (v - Math.floor(v)))); // as wide as the tar ran, 3 to 15 cm, less on a small one
      const k = d > band * 2 ? 1 - band / d : 0.5;
      return { x: cx + (p.x - cx) * k, z: cz + (p.z - cz) * k };
    });
    const tris: number[] = [];
    const fill: number[] = [];
    ring.forEach((p, i) => {
      const n = ring[(i + 1) % ring.length];
      const a = inner[i];
      const b = inner[(i + 1) % ring.length];
      fill.push(cx, cz, a.x, a.z, b.x, b.z);
      // Run on by hand all the way round, its width wandering (`band`): a gap where the tar missed broke it into dashes close up (round 10).
      tris.push(p.x, p.z, n.x, n.z, a.x, a.z, n.x, n.z, b.x, b.z, a.x, a.z);
    });
    const s = alongOf(road, q.x, q.z);
    const fillShade = Math.min(1, FILL_TOTAL[q.tone ? 1 : 0] / painted(q));
    marks.push({ tris: fill, shade: [fillShade, fillShade, fillShade], texture: FILL_TEXTURE, s });
    marks.push({ tris, shade: [SEAM_SHADE, SEAM_SHADE, SEAM_SHADE], s });
  }
  for (const w of plan.washes ?? []) {
    for (const t of w.straw) {
      // A broken stalk, 5 to 20 cm, bent once part way along, not the paint's long straight strand.
      const v = Math.sin((t.x * 12.9898 + t.z * 78.233) * 0.917) * 43758.5453;
      const f = v - Math.floor(v);
      const len = Math.min(t.len, 0.05 + f * 0.15);
      const tris: number[] = [];
      let [x, z] = [t.x, t.z];
      for (const [part, yaw] of [[0.55, t.yaw], [0.45, t.yaw + (f - 0.5) * 0.9]]) {
        const [dx, dz] = [Math.cos(yaw), Math.sin(yaw)];
        const [ox, oz] = [-dz * STRAW / 2, dx * STRAW / 2];
        const [ex, ez] = [x + dx * len * part, z + dz * len * part];
        tris.push(x - ox, z - oz, ex - ox, ez - oz, x + ox, z + oz, ex - ox, ez - oz, ex + ox, ez + oz, x + ox, z + oz);
        [x, z] = [ex, ez];
      }
      if (!inRepair(t.x, t.z) && !(plan.potholes ?? []).some((h) => Math.hypot(t.x - h.x, t.z - h.z) < h.r + 0.35)) marks.push({ tris, shade: STRAW_SHADE, s: alongOf(road, t.x, t.z) });
    }
  }
  for (const h of plan.potholes ?? []) if (!onRepair(h.x, h.z, h.r + 0.1)) marks.push({ tris: potholeTris(h), shade: [1, 1, 1], texture: 0, s: alongOf(road, h.x, h.z) });
  return marks;
}

/**
 * A pothole in the tarmac as the paint draws it, rim and all (`drawRoad`: an ellipse `r` + 0.1 m long down its tilt and `0.75 r` + 0.08 m across),
 * as a fan of triangles. The paint's water was a mesh of its own over it until the shots saw it as a pale lid from the seat (recheck round 1).
 */
export function potholeTris(h: { x: number, z: number, r: number, tilt: number }): number[] {
  const [tx, tz] = [Math.cos(h.tilt), Math.sin(h.tilt)];
  const [a, b] = [h.r + 0.1, h.r * 0.75 + 0.08];
  const at = (k: number): [number, number] => {
    const t = (k / 24) * Math.PI * 2;
    const [u, v] = [Math.cos(t) * a, Math.sin(t) * b];
    return [h.x + tx * u - tz * v, h.z + tz * u + tx * v];
  };
  const tris: number[] = [];
  for (let k = 0; k < 24; k++) tris.push(h.x, h.z, ...at(k), ...at(k + 1));
  return tris;
}

/** The mouth's piece of the layer: its grid (m), how far it reaches in under the road from its edge, where the strip hands over to it (m, about one
 *  of the strip's columns), and over how far it comes in along the road and at the bellmouth's curved edge (m). */
const MOUTH_CELL = 0.5;
const MOUTH_HANDOVER = 1.05;
const MOUTH_ACROSS = 1;
const MOUTH_ALONG = 2;
const MOUTH_ARC = 0.3;

/** A point of the mouth's piece of the layer: where it is, its texture's place (as the strip's `uv`) and how much of the layer it carries. */
export interface MouthPoint { x: number, z: number, u: number, v: number, fade: number }

/**
 * The drive's tarmac layer carried over its bellmouth onto the lane (#1475): the strip is as wide as the drive, its edge in its texture, so it stopped
 * square across the mouth and left the flares as soft paint. Here the strip's outer metre hands over (`keep`, for detailStrips) to a piece over both
 * corners and the drive's edges between them, its grain the strip's own middle mirrored back and forth across, so it has no edge but the corners'
 * curves; it fades out round the repairs laid there and anything in `keepOff` (none since #1474 moved the postbox and the bin stand off it). Null for a road with
 * no bellmouth. Pure: `points` and `tris` (indices, three to a triangle, wound to face up) from the road and its plan alone.
 */
export function mouthPiece(road: PaintedRoad & { length: number, fillets?: readonly Fillet[] | null }, plan: Pick<RoadPlan, 'patches'>, keepOff: ReadonlyArray<{ x: number, z: number, r: number }>): { keep: (s: number, across: number) => number, points: MouthPoint[], tris: number[] } | null {
  const fillets = road.fillets ?? [];
  if (!fillets.length) return null;
  const end = road.samples[road.samples.length - 1];
  const [nx, nz] = [-end.tz, end.tx];
  const back = fillets.map((f) => road.length - alongOf(road, f.x, f.z)); // each corner, in m back from the road's end
  const start = Math.min(...back.map((b, i) => road.length - b - fillets[i].r));
  const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
  const keep = (s: number, across: number): number => 1 - clamp01((s - start) / MOUTH_ALONG) * clamp01((Math.abs(across) - (road.halfWidth - MOUTH_HANDOVER)) / MOUTH_ACROSS);
  const repairs = (plan.patches ?? []).filter((q) => !q.over).map((q) => ({ x: q.x, z: q.z, r: Math.max(...q.outline.map((p) => Math.hypot(p.x - q.x, p.z - q.z))) + 0.2 }));
  const clear = [...keepOff, ...repairs];
  // The strip's middle, mirrored back and forth every 2 m across (its folds on the grid's lines), so the piece shows none of the texture's edge.
  const across = 2 * (road.halfWidth + TARMAC_EDGE);
  const fold = (d: number): number => { const m = (((d + 2) % 8) + 8) % 8; return m < 4 ? m - 2 : 6 - m; };
  const reach = road.halfWidth + Math.max(...fillets.map((f) => f.r)) + MOUTH_CELL;
  const [q0, q1] = [Math.min(...back) - MOUTH_HANDOVER, Math.max(...back.map((b, i) => b + fillets[i].r)) + MOUTH_CELL];
  const rows = Math.ceil((q1 - q0) / MOUTH_CELL);
  const cols = 2 * Math.ceil(reach / MOUTH_CELL);
  const grid: MouthPoint[] = [];
  for (let i = 0; i <= rows; i++) {
    const q = q0 + i * MOUTH_CELL;
    for (let j = 0; j <= cols; j++) {
      const d = (j - cols / 2) * MOUTH_CELL;
      const [x, z] = [end.x - end.tx * q + nx * d, end.z - end.tz * q + nz * d];
      const s = road.length - q;
      // Inside a corner, or the drive's own half beside it, up to its middle and a little under the lane.
      const inside = Math.min(...fillets.map((f) => filletDistance(f, x, z, road.halfWidth)));
      let fade = (1 - keep(s, d)) * clamp01(-inside / MOUTH_ARC);
      for (const k of clear) fade *= clamp01((Math.hypot(x - k.x, z - k.z) - k.r) / 0.5);
      grid.push({ x, z, u: 0.5 + fold(d) / across, v: s / TARMAC_TILE.along, fade });
    }
  }
  const points: MouthPoint[] = [];
  const index = new Map<number, number>();
  const at = (k: number): number => {
    let n = index.get(k);
    if (n === undefined) { n = points.length; index.set(k, n); points.push(grid[k]); }
    return n;
  };
  const tris: number[] = [];
  const tri = (a: number, b: number, c: number): void => {
    const [p, q, r] = [grid[a], grid[b], grid[c]];
    const up = (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z) > 0; // as cutUp winds the strip's marks (groundDetail.ts)
    tris.push(at(a), ...(up ? [at(b), at(c)] : [at(c), at(b)]));
  };
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const k = i * (cols + 1) + j;
      const cell = [k, k + 1, k + cols + 1, k + cols + 2];
      if (!cell.some((n) => grid[n].fade > 0)) continue;
      tri(cell[0], cell[1], cell[2]);
      tri(cell[1], cell[3], cell[2]);
    }
  }
  return { keep, points, tris };
}

/**
 * Lays the drive tarmac along every tarmac road painted into the ground (the drive, her track and `farmTrack`), with the drive's seams, straw and
 * potholes as marks in its strips.
 */
export function buildTarmacTracks(c: Pick<BuildContext, 'scene' | 'roads' | 'heights' | 'drawDistance' | 'layout' | 'fields'>): { group: THREE.Group } {
  const group = new THREE.Group();
  group.name = 'tarmacTracks';
  // The strips, each a draw call of its own, are cut off with the hardcore's at `hardcoreDistance`, past where the layer has faded into the paint.
  const near = new THREE.Group();
  near.name = 'tarmacNear';
  const roads = c.roads.roads.filter((r) => r.surface === 'tarmac' && r.draw === 'ground');
  if (!roads.length) return { group };
  const random = streamFor('tarmacTracks');
  // None of the layer over the cattle grid's pit, which the ground isn't drawn over either (#1480).
  const [pit] = groundHoles(c.layout);
  const hole = pit ? new THREE.Vector4(pit.minX, pit.minZ, pit.maxX, pit.maxZ) : null;
  for (const road of roads) {
    const plan = groundRoadPlan(road, c.fields);
    const across = 2 * (road.halfWidth + TARMAC_EDGE);
    const map = tarmacTexture(random, 'drive', {}, { halfWidth: road.halfWidth }); // a strip as wide as the road, its edge where the road's is
    const material = detailLayerMaterial(map, { name: 'tarmac', hole });
    const [from, to] = offSlab(road, c.layout.farmstead?.slab);
    // Nothing kept off: the postbox and the bin stand stand on the verge clear of the bellmouth's corners (#1474), so fading the layer round
    // them would only wear a pale bite into the tarmac where nothing stands.
    const mouth = mouthPiece(road, plan, []);
    const strips = detailStrips(road, c.heights, material, [from, Math.min(to, road.length - 1)], { across, along: TARMAC_TILE.along, wheels: 0.8, marks: tarmacMarks(road, plan), name: 'tarmacStrip', keep: mouth?.keep });
    // The mouth's piece goes in the last of the strip's meshes, so it costs no draw call of its own.
    const last = strips[strips.length - 1];
    if (mouth && mouth.tris.length && last) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(mouth.points.flatMap((p) => [p.x, c.heights.heightAt(p.x, p.z) + LIFT, p.z]), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(mouth.points.flatMap((p) => [p.u, p.v]), 2));
      g.setAttribute('fade', new THREE.Float32BufferAttribute(mouth.points.map((p) => p.fade), 1));
      g.setAttribute('mark', new THREE.Float32BufferAttribute(mouth.points.flatMap(() => [1, 1, 1, 1]), 4));
      g.setIndex(mouth.tris);
      const merged = mergeGeometries([last.geometry, g], false);
      merged.computeBoundingSphere();
      last.geometry = merged;
      tiled(last);
    }
    for (const m of strips) near.add(m);
  }
  if (near.children.length) group.add(c.drawDistance.add(near, 'hardcoreDistance'));
  c.scene.add(group);
  return { group };
}
