// The stone tracks' hardcore (#1447). The tracks are painted into the ground (`drawTrack` in groundTexture.ts, #689), so the mud, the rain, the
// frost and the snow lie on them, but at the ground's resolution they read from the seat as a blurred grey band. Here they get the stone kit's
// hardcore laid along them as a strip that follows the ground (`hardcoreMaterial`: it lightens and darkens the ground's own paint, so all of that
// still shows through), and loose stones along the edges and on the crown, kept out of the wheel lines. Nothing here is solid, and it draws only
// from its own stream, so every collider and everything else the farm deals is as it was.

import * as THREE from 'three';
import type { BuildContext } from './buildContext.ts';
import { stoneTexture, hardcoreMaterial, potholeWaterMaterial, HARDCORE_TILE } from './kits/stone.ts';
import { stoneModel, rockGeometry, fieldStoneMaterial } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { offSlab } from './roads.ts';
import { potholeDabs, trackPotholes } from './groundTexture.ts';
import { rutSeedOf } from './trackRuts.ts';

/** Metres from the track's middle to the middle of each wheel line, where the ground paints them (`drawTrack`). */
export const WHEEL_LINE_OFFSET = 0.8;
/** Half a wheel line's width, in metres. */
export const WHEEL_LINE_HALF = 0.31;
/** How far the strip stands over the ground it follows: enough to stay over the drawn ground's own triangles, too little to see. */
const LIFT = 0.04;
/** Metres of track a strip mesh covers, so what is behind you is not drawn. */
const CHUNK = 40;
/** The longest step along a strip, so it follows the ground between the road's samples. */
const STEP = 1.5;
/** Points across a strip. */
const COLS = 9;
/** Metres over which the hardcore comes in from each end of a track, out of the ground's own paint. */
const ENDS = 3.5;

interface TrackPoint { x: number; z: number; tx: number; tz: number; s: number }
/** A stone track as the road network has it: its half width and its samples along the middle. */
export interface StoneTrack { halfWidth: number; samples: readonly TrackPoint[] }
/** A loose stone: where it lies, how big it is across (m), which way it is turned and its tone (0 grey to 1 buff). */
export interface LooseStone { x: number; z: number; size: number; yaw: number; tone: number }

/** The track's points no more than `STEP` apart, each with its way along. */
function stepsAlong(samples: readonly TrackPoint[], step: number): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) continue;
    const tx = (b.x - a.x) / len;
    const tz = (b.z - a.z) / len;
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) out.push({ x: a.x + (b.x - a.x) * (k / n), z: a.z + (b.z - a.z) * (k / n), tx, tz, s: a.s + (b.s - a.s) * (k / n) });
  }
  const last = samples[samples.length - 1];
  if (last && out.length) out.push({ ...last, tx: out[out.length - 1].tx, tz: out[out.length - 1].tz });
  return out;
}

/** The point `across` m to the left of `p` (negative to the right), as `planTrack` reckons it. */
const offset = (p: TrackPoint, across: number): { x: number, z: number } => ({ x: p.x - p.tz * across, z: p.z + p.tx * across });

/** Whether a stone `size` m across, `across` m from the middle, lies clear of both wheel lines. */
const clearOfWheels = (across: number, size: number): boolean => Math.abs(Math.abs(across) - WHEEL_LINE_OFFSET) > WHEEL_LINE_HALF + size / 2 + 0.02;

/**
 * The loose stones of a stone track: thrown out to its edges by the wheels, the odd lump among them, and a few lying loose on the crown, every
 * half metre along it; none in a wheel line. Pure: the same stones from the same stream, drawing the same count of numbers wherever they fall.
 */
export function hardcoreStones(road: StoneTrack, random: () => number): LooseStone[] {
  const out: LooseStone[] = [];
  const add = (p: TrackPoint, across: number, size: number, yaw: number, tone: number): void => {
    if (!clearOfWheels(across, size)) return;
    out.push({ ...offset(p, across), size, yaw, tone });
  };
  for (const p of stepsAlong(road.samples, 0.5)) {
    for (const side of [-1, 1]) {
      const here = random();
      const lump = random() < 0.08;
      const size = lump ? 0.15 + random() * 0.13 : 0.04 + random() * 0.08;
      const across = side * (road.halfWidth - 0.45 + random() * 0.7);
      const yaw = random() * Math.PI * 2;
      const tone = random();
      if (here < 0.45) add(p, across, size, yaw, tone);
    }
    const here = random();
    const size = 0.03 + random() * 0.05;
    const across = (random() * 2 - 1) * 0.4;
    const yaw = random() * Math.PI * 2;
    const tone = random();
    if (here < 0.12) add(p, across, size, yaw, tone);
  }
  return out;
}

/** The strip of hardcore along `road`, a mesh every `CHUNK` m, following the ground. */
function hardcoreStrips(road: StoneTrack, heights: BuildContext['heights'], material: THREE.Material, ends: [number, number]): THREE.Mesh[] {
  const half = HARDCORE_TILE.across / 2;
  const pts = stepsAlong(road.samples, STEP);
  // It comes in from where the track leaves the yard's slab, not under the concrete (`offSlab`).
  const first = Math.max(pts.length ? pts[0].s : 0, ends[0]);
  const last = Math.min(pts.length ? pts[pts.length - 1].s : 0, ends[1]);
  /** 0 at either end of the track to 1 by `ENDS` m in, so it comes in out of the ground's own paint where it leaves the yard. */
  // Ragged, not ruled across: each line along the strip comes in its own distance further, the wheel lines furthest, where the earth is carried.
  const ragged = (c: number): number => { const v = Math.sin(c * 91.7 + 13.1) * 43758.5453; return (v - Math.floor(v)) * 1.6 + (Math.abs(Math.abs(c / (COLS - 1) * 2 - 1) * half - WHEEL_LINE_OFFSET) < 0.4 ? 1.2 : 0); };
  const fadeAt = (s: number, c: number): number => { const t = Math.max(0, Math.min(1, (s - first - ragged(c)) / ENDS, (last - s - ragged(c + 17)) / ENDS)); return t * t * (3 - 2 * t); }; // clamped before the curve: below 0 it climbs again, and lit the strip over the concrete in false colours
  const meshes: THREE.Mesh[] = [];
  for (let start = 0; start < pts.length - 1;) {
    let end = start + 1;
    while (end < pts.length - 1 && pts[end].s - pts[start].s < CHUNK) end++;
    const pos: number[] = [];
    const fades: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = start; i <= end; i++) {
      const p = pts[i];
      for (let c = 0; c < COLS; c++) {
        const t = c / (COLS - 1);
        const at = offset(p, -half + t * half * 2);
        pos.push(at.x, heights.heightAt(at.x, at.z) + LIFT, at.z);
        uvs.push(t, p.s / HARDCORE_TILE.along);
        fades.push(fadeAt(p.s, c));
        if (i > start && c < COLS - 1) {
          const a = (i - start - 1) * COLS + c;
          const b = (i - start) * COLS + c;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('fade', new THREE.Float32BufferAttribute(fades, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.name = 'hardcoreStrip';
    m.userData.keep = true; // it follows the ground: merging would only bake what it is
    meshes.push(m);
    start = end;
  }
  return meshes;
}

/** A pothole's water, with a material of its own as a puddle's disc has (props.ts `buildPuddles`), so it freezes on its own (puddleIceView.ts). */
export type PotholeWater = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Where a pothole's water lies and how far it reaches, for the ice on it (puddleIce.ts). */
export interface Pothole { x: number; z: number; r: number }

/** How far above the ground a pothole's water lies: just over the hardcore's strip (`LIFT`), as it is the strip you see. */
const WATER_LIFT = 0.05;

/**
 * A pothole's water (#1447): a ribbon down the outline its paint is drawn round (`potholeDabs`), a little narrower than its mud, draped over the
 * ground just above the hardcore, in the farm's puddle water so it takes the sky and freezes like the rest. Its UVs run 0 to 1 along and across
 * it, for the ice's cracks.
 */
export function potholeWater(h: { x: number, z: number, r: number, tilt: number }, heightAt: (x: number, z: number) => number): PotholeWater | null {
  const dabs = potholeDabs(h);
  if (dabs.length < 2) return null;
  const tx = Math.cos(h.tilt);
  const tz = Math.sin(h.tilt);
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  dabs.forEach((d, i) => {
    const w = d.w * 0.85;
    for (const side of [-1, 1]) {
      const x = d.x - tz * side * w;
      const z = d.z + tx * side * w;
      pos.push(x - h.x, heightAt(x, z) + WATER_LIFT, z - h.z);
      uv.push(i / (dabs.length - 1), (side + 1) / 2);
    }
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Wound so it faces up whichever way the pothole runs.
  const [ax, , az] = [pos[3] - pos[0], 0, pos[5] - pos[2]];
  const [bx, , bz] = [pos[6] - pos[0], 0, pos[8] - pos[2]];
  geo.setIndex(az * bx - ax * bz > 0 ? index : index.map((_, i) => index[i - (i % 3) + 2 - (i % 3)]));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, potholeWaterMaterial());
  mesh.position.set(h.x, 0, h.z);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1; // over the hardcore's strip, which is drawn blended
  mesh.name = 'potholeWater';
  return mesh;
}

/** Lays the hardcore and its loose stones along every stone track painted into the ground. */
export function buildHardcoreTracks(c: Pick<BuildContext, 'scene' | 'roads' | 'heights' | 'random' | 'drawDistance' | 'layout' | 'fields'>): { group: THREE.Group, water: PotholeWater[], potholes: Pothole[] } {
  const group = new THREE.Group();
  group.name = 'hardcoreTracks';
  // The strips and the potholes' water, each a draw call of its own, are cut off by the draw distance like the stones, at `hardcoreDistance`:
  // past where the layer has faded into the ground's paint (`hardcoreMaterial`'s `far`), so no chunk goes while it can still be seen.
  const near = new THREE.Group();
  near.name = 'hardcoreNear';
  const water: PotholeWater[] = [];
  const potholes: Pothole[] = [];
  const tracks = c.roads.roads.filter((r) => r.surface === 'stone' && r.draw === 'ground');
  if (!tracks.length) return { group, water, potholes };
  // The potholes' water, where the ground plan wears them (the same plan the paint draws their mud from).
  for (const h of trackPotholes(c.roads.roads, c.fields, rutSeedOf(c.layout))) {
    const mesh = potholeWater(h, (x, z) => c.heights.heightAt(x, z));
    if (!mesh) continue;
    near.add(tiled(mesh));
    water.push(mesh);
    potholes.push({ x: h.x, z: h.z, r: h.r * 1.4 });
  }
  const material = hardcoreMaterial(stoneTexture(c.random, 'hardcore'));
  // The stones in three sets: the small ones on the kit's cobble, and the lumps (15 cm and more) on two of its rock shapes, half each, so no two
  // lumps side by side are the same shape.
  const sets = [0, 1, 2].map((): { matrices: THREE.Matrix4[], colours: THREE.Color[] } => ({ matrices: [], colours: [] }));
  const grey = new THREE.Color(0.86, 0.82, 0.74);
  const buff = new THREE.Color(0.84, 0.76, 0.6);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  let lumps = 0;
  for (const road of tracks) {
    for (const m of hardcoreStrips(road, c.heights, material, offSlab(road, c.layout.farmstead?.slab))) near.add(tiled(m));
    const slab = c.layout.farmstead?.slab;
    for (const st of hardcoreStones(road, c.random)) {
      if (slab && st.x > slab.minX && st.x < slab.maxX && st.z > slab.minZ && st.z < slab.maxZ) continue; // none on the yard's concrete, before the track begins
      const r = st.size / 2;
      const lump = st.size >= 0.15;
      const set = sets[lump ? 1 + (lumps++ % 2) : 0];
      const long = 0.75 + ((st.yaw * 3.7) % 0.5); // drawn out one way or the other, from its turn (no number drawn)
      e.set((st.tone - 0.5) * 0.4, st.yaw, (st.size * 7) % 0.3);
      set.matrices.push(new THREE.Matrix4().compose(
        new THREE.Vector3(st.x, c.heights.heightAt(st.x, st.z) + r * (lump ? 0.1 : 0.2), st.z), q.setFromEuler(e), new THREE.Vector3(r * long, r * (0.8 + st.tone * 0.5) * (lump ? 0.7 : 1), r / long),
      ));
      set.colours.push(grey.clone().lerp(buff, st.tone * st.tone).multiplyScalar(1.25 + st.tone * 0.25));
    }
  }
  // The lumps' shapes are made after every stone is dealt, so the stones are the same whatever the shapes draw.
  const shapes = [stoneModel(), rockGeometry(c.random, 2, 'block'), rockGeometry(c.random, 2, 'slab')];
  sets.forEach((set, i) => {
    if (!set.matrices.length) return;
    group.add(c.drawDistance.add(placeInNumbers({ geometry: shapes[i], material: fieldStoneMaterial() }, set.matrices, { colors: set.colours, name: i ? 'hardcoreLumps' : 'hardcoreStones' }), 'roughDistance'));
  });
  if (near.children.length) group.add(c.drawDistance.add(near, 'hardcoreDistance'));
  c.scene.add(group);
  return { group, water, potholes };
}

/** Gives a mesh its bounds on the ground in `userData.tile`, as a tile of instances has them, for the draw distance to measure from. */
function tiled<M extends THREE.Mesh>(mesh: M): M {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  if (b) mesh.userData.tile = { minX: b.min.x + mesh.position.x, maxX: b.max.x + mesh.position.x, minZ: b.min.z + mesh.position.z, maxZ: b.max.z + mesh.position.z };
  return mesh;
}
