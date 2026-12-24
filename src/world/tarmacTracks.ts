// The drive's and her track's tarmac, sharp from the seat (#1471). Both are painted into the ground (`drawRoad` in groundTexture.ts), so the mud, the
// rain, the frost and the snow lie on them, but at the ground's resolution they read from the seat as a blurred grey band. Here they get the roads
// kit's drive tarmac laid along them as a detail layer, as the stone tracks have their hardcore (#1447, groundDetail.ts), with the repairs' sealed
// seams and the straw carried out of the gateways laid sharp over it, and the potholes' water as meshes of their own over it, freezing with the farm's
// puddles. Nothing here is solid, and it draws only from its own stream, so every collider and everything else the farm deals is as it was.

import * as THREE from 'three';
import type { BuildContext } from './buildContext.ts';
import { tarmacTexture, TARMAC_TILE, TARMAC_EDGE } from './kits/roads.ts';
import { detailLayerMaterial } from './kits/detailLayer.ts';
import { detailStrips, alongOf, tiled, type DetailMark, type PaintedRoad } from './groundDetail.ts';
import { potholeWater, type PotholeWater, type Pothole } from './hardcoreTrack.ts';
import { groundRoadPlan, type RoadPlan } from './groundTexture.ts';
import { offSlab } from './roads.ts';
import { streamFor } from './propStreams.ts';

/** The width of a repair's sealed seam, the band of tar run round its edge (m), and how dark it brings the tarmac. */
const SEAM = 0.09;
const SEAM_SHADE = 0.8;
/** A repair's own fill: a newer, darker binder with its chippings less proud (how much of the layer's texture still shows through it). */
const FILL_SHADE = 0.93;
const FILL_TEXTURE = 0.45;
/** A stalk of straw's width (m) and how it lightens the tarmac under it, yellower than grey. */
const STRAW = 0.012;
const STRAW_SHADE: [number, number, number] = [1.3, 1.22, 1.02];

/**
 * The marks laid sharp over a tarmac road's layer from its plan (`planRoad`): each repair's sealed seam, a band `SEAM` wide just inside its outline,
 * and each stalk of straw carried out of a gateway (`washes`). A repair laid over one before it is left to the paint, as the two marks would darken
 * each other into one black hatch. Pure: the same marks from the same plan.
 */
export function tarmacMarks(road: PaintedRoad, plan: RoadPlan): DetailMark[] {
  const marks: DetailMark[] = [];
  const laid: Array<{ x: number, z: number, r: number }> = [];
  for (const q of plan.patches ?? []) {
    const ring = q.outline;
    const reach = Math.max(...ring.map((p) => Math.hypot(p.x - q.x, p.z - q.z)));
    if (laid.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + reach)) continue;
    laid.push({ x: q.x, z: q.z, r: reach });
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
      // Run on by hand: here and there a gap where the tar missed.
      const v = Math.sin((p.x * 12.9898 + p.z * 78.233) * 0.731) * 43758.5453;
      if (v - Math.floor(v) < 0.33) return;
      tris.push(p.x, p.z, n.x, n.z, a.x, a.z, n.x, n.z, b.x, b.z, a.x, a.z);
    });
    const s = alongOf(road, q.x, q.z);
    marks.push({ tris: fill, shade: [FILL_SHADE, FILL_SHADE, FILL_SHADE], texture: FILL_TEXTURE, s });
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
      marks.push({ tris, shade: STRAW_SHADE, s: alongOf(road, t.x, t.z) });
    }
  }
  return marks;
}

/**
 * A pothole in the tarmac as the paint draws its water (`drawRoad`: an ellipse `r` long down its tilt and three quarters of that across), as the dabs
 * `potholeWater` lays its ribbon down, so the water covers the painted water and leaves the dark rim of broken edge round it.
 */
export function ellipseDabs(h: { x: number, z: number, r: number, tilt: number }): Array<{ x: number, z: number, w: number }> {
  const tx = Math.cos(h.tilt);
  const tz = Math.sin(h.tilt);
  const dabs: Array<{ x: number, z: number, w: number }> = [];
  for (let t = -h.r; t <= h.r + 1e-6; t += 0.05) {
    const u = t / h.r;
    // Broken, not a clean ellipse: each side's water comes and goes a little along it, leaving more or less of the paint's wet rim.
    const v = Math.sin((h.x * 7.13 + h.z * 31.7 + t * 5.3) * 1.31) * 43758.5453;
    const ragged = 0.78 + 0.3 * (v - Math.floor(v));
    dabs.push({ x: h.x + tx * t, z: h.z + tz * t, w: (0.75 * h.r * ragged * Math.sqrt(Math.max(0, 1 - u * u))) / 0.85 }); // potholeWater lays 0.85 of a dab's width
  }
  return dabs;
}

/** Lays the drive's tarmac and her track's along every tarmac road painted into the ground, with the drive's seams, straw and potholes' water. */
export function buildTarmacTracks(c: Pick<BuildContext, 'scene' | 'roads' | 'heights' | 'drawDistance' | 'layout' | 'fields'>): { group: THREE.Group, water: PotholeWater[], potholes: Pothole[] } {
  const group = new THREE.Group();
  group.name = 'tarmacTracks';
  // The strips and the potholes' water, each a draw call of its own, are cut off with the hardcore's at `hardcoreDistance`, past where the layer has
  // faded into the ground's paint.
  const near = new THREE.Group();
  near.name = 'tarmacNear';
  const water: PotholeWater[] = [];
  const potholes: Pothole[] = [];
  const roads = c.roads.roads.filter((r) => r.surface === 'tarmac' && r.draw === 'ground');
  if (!roads.length) return { group, water, potholes };
  const random = streamFor('tarmacTracks');
  for (const road of roads) {
    const plan = groundRoadPlan(road, c.fields);
    const across = 2 * (road.halfWidth + TARMAC_EDGE);
    const map = tarmacTexture(random, 'drive', {}, { halfWidth: road.halfWidth }); // a strip as wide as the road, its edge where the road's is
    const material = detailLayerMaterial(map, { name: 'tarmac' });
    const [from, to] = offSlab(road, c.layout.farmstead?.slab);
    for (const m of detailStrips(road, c.heights, material, [from, Math.min(to, road.length - 1)], { across, along: TARMAC_TILE.along, wheels: 0.8, marks: tarmacMarks(road, plan), name: 'tarmacStrip' })) near.add(m);
    for (const h of plan.potholes ?? []) {
      const mesh = potholeWater(h, (x, z) => c.heights.heightAt(x, z), ellipseDabs(h));
      if (!mesh) continue;
      near.add(tiled(mesh));
      water.push(mesh);
      potholes.push({ x: h.x, z: h.z, r: h.r * 1.4 });
    }
  }
  if (near.children.length) group.add(c.drawDistance.add(near, 'hardcoreDistance'));
  c.scene.add(group);
  return { group, water, potholes };
}
