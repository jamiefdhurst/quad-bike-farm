// What marks the river's crossing (#1676): the worn white depth posts either side of it, each with its scale in metres from the bed up, the
// water's line on it and weed and silt caught at its foot. The places are river.ts's `posts`; riverProps.ts stands them.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chamferedPostGeometry } from './kits/gates.ts';
import { paletteMaterial } from './kits/palette.ts';
import { cobbleTint, strip } from './kits/nature.ts';
import { WATER_ORDER } from './kits/water.ts';
import { DEPTH_SCALE, depthScaleMaterial, hazardTapeMaterial } from './villageTextures.ts';
import { Parts } from './parts.ts';
import { matrixAt } from './tiledInstances.ts';
import type { Random } from '../core/saveData.ts';

/** A depth post: how wide it is, the chamfer worn on its edges, how far its foot goes under the bed, its tape's height and how far under its top that is, m. */
export const CROSSING_POST = { w: 0.1, worn: 0.012, sunk: 0.25, tape: 0.1, under: 0.06, slant: 0.4 };

/** A post to stand: where, its bed's height, its height over the bed, the water's over the bed (below 0 on the bank), which way the crossing is (1 east, -1 west), and the one number it drew. */
export interface CrossingPost { x: number; z: number; bed: number; tall: number; water: number; facing: number; draw: number }

/** How a post stands off true, all from the one number it draws on the riverside's stream, so nothing dealt after it moves: its turn and its lean each way (radians). */
export const postStance = (draw: number): { turn: number, leanX: number, leanZ: number } => ({
  turn: draw * 0.4 - 0.2, leanX: (((draw * 7.31) % 1) - 0.5) * 0.11, leanZ: (((draw * 13.7) % 1) - 0.5) * 0.11,
});

/** A square sleeve `w` across with its edges cut by `c`, open at both ends, from `y0` to `y1`; `uvAt(face, k, y)` gives each corner its place in the picture (`face` 0 to 7 round it, the flats even, `k` 0 or 1 across). */
function sleeve(w: number, c: number, y0: number, y1: number, uvAt: (face: number, k: number, y: number) => [number, number]): THREE.BufferGeometry {
  const s = w / 2;
  const ring = [[s, s - c], [s, c - s], [s - c, -s], [c - s, -s], [-s, c - s], [-s, s - c], [c - s, s], [s - c, s]];
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  ring.forEach(([ax = 0, az = 0], f) => {
    const [bx = 0, bz = 0] = ring[(f + 1) % ring.length] ?? [];
    const at = pos.length / 3;
    for (const [x, z, k] of [[ax, az, 0], [bx, bz, 1]] as const) for (const y of [y0, y1]) {
      pos.push(x, y, z);
      uv.push(...uvAt(f, k, y));
    }
    index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo.toNonIndexed();
}

/** The crossing's posts as one group, a mesh for each material: worn white timber, the grime and the scale on it, the tape, and the weed caught on those in the water. */
export function buildCrossingPosts(posts: readonly CrossingPost[], random: Random, plants: THREE.Material): THREE.Group {
  const P = CROSSING_POST;
  const S = DEPTH_SCALE;
  const wood = paletteMaterial('paintedTimber', { colour: 0xe6e3d8, wear: 0.35 });
  const worn = depthScaleMaterial();
  const tape = hazardTapeMaterial();
  const parts = new Parts();
  const weed = new Parts();
  for (const p of posts) {
    const own = new Parts();
    const shaft = chamferedPostGeometry(P.w, p.tall + P.sunk, P.worn, 0.5).translate(0, -P.sunk, 0);
    const at = shaft.getAttribute('position');
    for (let i = 0; i < at.count; i++) if (at.getY(i) > p.tall - 1e-3) at.setY(i, p.tall + at.getZ(i) * P.slant); // its top cut on a slant to shed the rain
    shaft.computeVertexNormals();
    own.add(wood, shaft);
    // The grime over it, by where the water stands on this post: the wet column from its waterline, or the dry one's splashed foot on the bank.
    const wet = p.water > 0.03;
    const [column, nought] = wet ? [S.wet, p.water - S.waterAt] : [S.dry, -0.05];
    const top = Math.min(p.tall - P.w * P.slant * 0.5 - 0.004, nought + S.high - 0.01);
    const across = (k: number): number => (column + 0.04 + 0.92 * k) / S.columns;
    own.add(worn, sleeve(P.w + 0.003, P.worn, Math.max(-0.1, nought + 0.01), top, (f, k, y) => [across(f % 2 ? (f % 4 === 1 ? 1 : 0) : (f % 4 === 0 ? k : 1 - k)), (y - nought) / S.high]));
    // The scale, on the face to the crossing: its nought is the bed the post stands in.
    const face = P.w - P.worn * 2;
    const scale = new THREE.PlaneGeometry(face, S.marks).translate(0, S.marks / 2, 0);
    const uv = scale.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (S.scale + uv.getX(i)) / S.columns, (uv.getY(i) * S.marks) / S.high);
    own.add(worn, scale.toNonIndexed(), P.w / 2 + 0.004, 0, 0, 0, Math.PI / 2);
    // The tape round it under its top, lapped on itself, for the lamps.
    const y1 = p.tall - P.under;
    own.add(tape, sleeve(P.w + 0.008, P.worn, y1 - P.tape, y1, (f, k, y) => [((f + k) * P.w) / 2 / 0.4, (y - y1 + P.tape) / P.tape]));
    const { turn, leanX, leanZ } = postStance(p.draw);
    const stand = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(leanX, turn + (p.facing > 0 ? 0 : Math.PI), leanZ, 'XZY')).setPosition(p.x, p.bed, p.z);
    for (const [material, list] of own.byMaterial) for (const geo of list) parts.add(material, geo.applyMatrix4(stand));
    // Weed caught round it: long dark strands on the water trailing away downstream (east), or a little rough grass the mower never reaches on the bank.
    const strands: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const [a, b, c] = [random(), random(), random()];
      strands.push(wet
        ? strip({ x: P.w * 0.45 - a * 0.12, z: (b - 0.5) * 0.14, y: p.water - 0.03 + c * 0.04, yaw: (b - 0.5) * 0.9, len: 0.16 + a * 0.26, width: 0.022 + c * 0.014, lean: 1.25 + c * 0.25, droop: 0.2, segs: 3, col: 'sedge', taper: 0.5, shade: c < 0.3 ? '#8a7f58' : '#5d6c3a' })
        : strip({ x: Math.cos(a * 6.28) * 0.08, z: Math.sin(a * 6.28) * 0.08, yaw: a * 6.28, len: 0.12 + b * 0.2, width: 0.016, lean: 0.2 + c * 0.5, droop: 0.4, segs: 3, col: 'sedge', shade: c < 0.35 ? '#d3bf8a' : '#a9bd78' }));
    }
    weed.add(plants, mergeGeometries(strands.map((g) => (g.index ? g.toNonIndexed() : g))), p.x, p.bed, p.z);
  }
  const group = parts.build();
  for (const m of [...weed.build({ castShadow: false }).children]) group.add(m);
  // The grime and the scale are laid see-through on the posts: before the water, which lies over the foot of each, or they came and went through it (#563).
  for (const m of group.children) if (m instanceof THREE.Mesh && !Array.isArray(m.material) && m.material.transparent) m.renderOrder = WATER_ORDER.onBed;
  group.name = 'crossingPosts';
  return group;
}

/** A mound of silt and a stone or two caught at each post that stands in the water, as cobbles more: where, and its colour. */
export function footSilt(posts: readonly CrossingPost[]): Array<{ matrix: THREE.Matrix4, colour: THREE.Color }> {
  const out: Array<{ matrix: THREE.Matrix4, colour: THREE.Color }> = [];
  for (const p of posts) {
    if (p.water <= 0.03) continue;
    out.push({ matrix: matrixAt(p.x + 0.12, p.bed - 0.02, p.z, p.draw, 0.3, 0.13, 0.17), colour: new THREE.Color(0.42, 0.33, 0.2) });
    out.push({ matrix: matrixAt(p.x - 0.1, p.bed + 0.01, p.z + 0.07, p.draw * 9, 0.08), colour: cobbleTint(p.draw, 0.5, true) });
    out.push({ matrix: matrixAt(p.x - 0.03, p.bed + 0.01, p.z - 0.12, p.draw * 5, 0.06), colour: cobbleTint(1 - p.draw, 0.5, true) });
  }
  return out;
}
