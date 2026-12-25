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
import { detailStrips, alongOf, type DetailMark, type PaintedRoad } from './groundDetail.ts';
import { groundRoadPlan, type RoadPlan } from './groundTexture.ts';
import { offSlab } from './roads.ts';
import { streamFor } from './propStreams.ts';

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
  for (const road of roads) {
    const plan = groundRoadPlan(road, c.fields);
    const across = 2 * (road.halfWidth + TARMAC_EDGE);
    const map = tarmacTexture(random, 'drive', {}, { halfWidth: road.halfWidth }); // a strip as wide as the road, its edge where the road's is
    const material = detailLayerMaterial(map, { name: 'tarmac' });
    const [from, to] = offSlab(road, c.layout.farmstead?.slab);
    for (const m of detailStrips(road, c.heights, material, [from, Math.min(to, road.length - 1)], { across, along: TARMAC_TILE.along, wheels: 0.8, marks: tarmacMarks(road, plan), name: 'tarmacStrip' })) near.add(m);
  }
  if (near.children.length) group.add(c.drawDistance.add(near, 'hardcoreDistance'));
  c.scene.add(group);
  return { group };
}
