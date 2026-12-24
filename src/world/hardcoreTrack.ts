// The stone tracks' hardcore (#1447). The tracks are painted into the ground (`drawTrack` in groundTexture.ts, #689), so the mud, the rain, the
// frost and the snow lie on them, but at the ground's resolution they read from the seat as a blurred grey band. Here they get the stone kit's
// hardcore laid along them as a detail layer that follows the ground (groundDetail.ts, shared with the drive's tarmac, #1471: `hardcoreMaterial`
// lightens and darkens the ground's own paint, so all of that still shows through), and loose stones along the edges and on the crown, kept out of the wheel lines. Nothing here is solid, and it draws only
// from its own stream, so every collider and everything else the farm deals is as it was.

import * as THREE from 'three';
import type { BuildContext } from './buildContext.ts';
import { stoneTexture, hardcoreMaterial, potholeWaterMaterial, HARDCORE_TILE } from './kits/stone.ts';
import { stoneModel, rockGeometry, fieldStoneMaterial } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { offSlab } from './roads.ts';
import { potholeDabs, trackPotholes } from './groundTexture.ts';
import { detailStrips, stepsAlong, offset, tiled, type PaintedRoad, type TrackPoint } from './groundDetail.ts';
import { rutSeedOf } from './trackRuts.ts';

/** Metres from the track's middle to the middle of each wheel line, where the ground paints them (`drawTrack`). */
export const WHEEL_LINE_OFFSET = 0.8;
/** Half a wheel line's width, in metres. */
export const WHEEL_LINE_HALF = 0.31;
/** A stone track as the road network has it: its half width and its samples along the middle. */
export type StoneTrack = PaintedRoad;
/** A loose stone: where it lies, how big it is across (m), which way it is turned and its tone (0 grey to 1 buff). */
export interface LooseStone { x: number; z: number; size: number; yaw: number; tone: number }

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

/** A pothole's water, with a material of its own as a puddle's disc has (props.ts `buildPuddles`), so it freezes on its own (puddleIceView.ts). */
export type PotholeWater = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Where a pothole's water lies and how far it reaches, for the ice on it (puddleIce.ts). */
export interface Pothole { x: number; z: number; r: number }

/** How far above the ground a pothole's water lies: just over the hardcore's strip (`LIFT`), as it is the strip you see. */
const WATER_LIFT = 0.05;

/**
 * A pothole's water (#1447): a ribbon down the outline its paint is drawn round (`potholeDabs`), a little narrower than its mud, draped over the
 * ground just above the hardcore, in the farm's puddle water so it takes the sky and freezes like the rest. Its UVs run 0 to 1 along and across
 * it, for the ice's cracks. `dabs` are another outline's (the drive's potholes', tarmacTracks.ts `ellipseDabs`, #1471).
 */
export function potholeWater(h: { x: number, z: number, r: number, tilt: number }, heightAt: (x: number, z: number) => number, dabs = potholeDabs(h)): PotholeWater | null {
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
    for (const m of detailStrips(road, c.heights, material, offSlab(road, c.layout.farmstead?.slab), { across: HARDCORE_TILE.across, along: HARDCORE_TILE.along, wheels: WHEEL_LINE_OFFSET, name: 'hardcoreStrip' })) near.add(m);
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

