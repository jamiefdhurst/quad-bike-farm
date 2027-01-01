// An open-grown British oak (#955), taken from the field landmarks (landmarkProps.ts), which it was built for, when the village green wanted one (#1547): `oakFrame` grows
// its limbs, branches and twigs, `twigSprays` (nature.ts) hangs its leaves on them, and `oakModel` is a whole tree, its bark and its leaves a geometry each.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { barkTexture } from '../neighbourTextures.ts';
import { streamFor } from '../propStreams.ts';
import { sampleMesh, sampleRandom, type Kit } from './catalogue.ts';
import { treeLeafMaterial, twigSprays, type Twig } from './nature.ts';

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;

/** How many leaf sprays an oak's crown has (#955), each two triangles: a dense dome inside the 6,000 triangles a tree may cost with its boughs. */
export const OAK_CARDS = 1300;
/** How many shoots reach from an oak's branches out to its crown's shell, each with two twigs on its end. */
export const OAK_SHOOTS = 64;

/**
 * A tapering limb from `a` (radius r0) to `b` (radius r1) with its texture laid in metres along it and round it: a tile is a metre of bark. `open`
 * leaves its ends off, for a piece whose foot is inside its parent and whose end is inside the next piece or comes to a point.
 */
export function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, radial = 7, open = false, spin = 0): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const geo = new THREE.CylinderGeometry(r1, r0, len, radial, 1, open);
  const uv = geo.getAttribute('uv');
  const round = Math.max(0.3, Math.PI * (r0 + r1));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * len);
  if (spin) geo.rotateY(spin); // turned on its own axis, so two pieces of one bent branch never have a face in one plane where they meet
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

/** Where a bark lies on its texture: the column from `u0` to `u1`, and up it from `v0` to `v1`, laid up a stem `every` m at a time, there and back, so no join shows. */
export interface BarkColumn { u0: number; u1: number; v0?: number; v1?: number; every: number }

/** 0 to 1 and back to 0 as `v` goes 0 to 2, and so on. */
export const thereAndBack = (v: number): number => 1 - Math.abs((v % 2) - 1);

/**
 * A stem through `points`, `radii` thick at each (#1569): one skin from end to end with no step at a bend, its bark run up it and round it there and back.
 * `flutes` ribs stand `depth` of its radius proud and wind round it by `twist` radians a metre, as an old thorn's do. `snap` ends it in a torn splinter to one side.
 * Non-indexed, with smooth normals and `shade` as its vertex colour.
 */
export function flutedStem(
  points: THREE.Vector3[], radii: number[], bark: BarkColumn,
  { sides = 6, flutes = 0, depth = 0, twist = 0, snap = false, shade = '#ffffff' }: { sides?: number, flutes?: number, depth?: number, twist?: number, snap?: boolean, shade?: THREE.ColorRepresentation } = {},
): THREE.BufferGeometry {
  const { v0 = 0.01, v1 = 0.99 } = bark;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let side: THREE.Vector3 | null = null;
  let along = 0;
  points.forEach((p, i) => {
    const before = points[i - 1] ?? p;
    const dir = (points[i + 1] ?? p).clone().sub(before).normalize();
    side = side ? side.addScaledVector(dir, -side.dot(dir)).normalize() : new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
    const over = new THREE.Vector3().crossVectors(dir, side);
    along += p.distanceTo(before);
    const r = radii[i] ?? NaN;
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU;
      const out = r * (1 + depth * Math.cos(flutes * a + twist * along));
      const q = p.clone().addScaledVector(side, Math.cos(a) * out).addScaledVector(over, Math.sin(a) * out);
      pos.push(q.x, q.y, q.z);
      uv.push(bark.u0 + (bark.u1 - bark.u0) * thereAndBack((j / sides) * 2), v0 + (v1 - v0) * thereAndBack(along / bark.every));
      const [n, ring] = [(j + 1) % sides, i * sides];
      if (i + 1 < points.length) index.push(ring + j, ring + n, ring + sides + n, ring + j, ring + sides + n, ring + sides + j);
      else if (snap) index.push(ring + j, ring + n, ring + sides);
    }
    if (snap && i + 1 === points.length) {
      const tip = p.clone().addScaledVector(dir, r * 2.4).addScaledVector(side, r * 0.7);
      pos.push(tip.x, tip.y, tip.z);
      uv.push((bark.u0 + bark.u1) / 2, v0 + (v1 - v0) * thereAndBack((along + r * 2.4) / bark.every));
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const whole = geo.toNonIndexed();
  const colors = new Float32Array(whole.getAttribute('position').count * 3);
  const c = new THREE.Color(shade);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  return whole.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** The way a heading `az` round the sky and `e` up from level points. */
const heading = (az: number, e: number): THREE.Vector3 => new THREE.Vector3(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e));

/**
 * A branch's line: `n` steps from `from`, `len` in all, its heading turning from `e0` above level to `e1` and round from `az` by `wander` as it goes,
 * so a limb rises off the trunk and levels or droops towards its end rather than running straight.
 */
export function arc(from: THREE.Vector3, az: number, e0: number, e1: number, len: number, n: number, wander = 0): THREE.Vector3[] {
  const pts = [from.clone()];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    pts.push((pts[i] ?? from).clone().addScaledVector(heading(az + wander * t, e0 + (e1 - e0) * t), len / n));
  }
  return pts;
}

/** The point `f` (0..1) along a branch's line, and the way the line runs there. */
export function along(pts: THREE.Vector3[], f: number): { at: THREE.Vector3, dir: THREE.Vector3 } {
  const k = Math.min(pts.length - 1.001, Math.max(0, f * (pts.length - 1)));
  const i = Math.floor(k);
  const a = pts[i] ?? new THREE.Vector3();
  const b = pts[i + 1] ?? a;
  return { at: a.clone().lerp(b, k - i), dir: b.clone().sub(a).normalize() };
}

/** A branch along its line as open limb pieces, tapering from `r0` at its foot to `r1` at its end. */
export function curved(pts: THREE.Vector3[], r0: number, r1: number, radial: number): THREE.BufferGeometry[] {
  const n = pts.length - 1;
  return pts.slice(1).map((b, i) => {
    const a = pts[i] ?? b;
    const ra = r0 + ((r1 - r0) * i) / n;
    const rb = r0 + ((r1 - r0) * (i + 1)) / n;
    // Each piece runs on into its neighbours by its radius: open pieces meeting at an angle left a sliver of sky on the outside of every bend.
    const way = b.clone().sub(a).normalize();
    const from = i > 0 ? a.clone().addScaledVector(way, -ra) : a;
    const to = i < n - 1 ? b.clone().addScaledVector(way, rb) : b;
    return limb(from, to, ra, rb, radial, true, (i % 2) * Math.PI / radial);
  });
}

/** A branch as the oak grows it: its line, the radius at its foot, and whether it is dead (no twigs or leaves). */
interface Branch { pts: THREE.Vector3[]; r: number; dead: boolean }

/** A twig off a branch at `at`, running on `dir` mostly, out of the crown about `mid` and a little up, `len` long. */
export function twigFrom(random: () => number, at: THREE.Vector3, dir: THREE.Vector3, mid: THREE.Vector3, len: number): Twig {
  const out = at.clone().sub(mid).setY((at.y - mid.y) * 0.3);
  if (out.lengthSq() < 1e-6) out.copy(UP);
  const ball = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
  const d = dir.clone().multiplyScalar(0.7).addScaledVector(out.normalize(), 0.6).addScaledVector(ball, 0.5).addScaledVector(UP, 0.15).normalize();
  const a = at.clone().addScaledVector(d, 0.02); // off its branch a hair along its own way, so two from one point never share a face
  return { a, b: a.clone().addScaledVector(d, len) };
}

/**
 * An open-grown British field oak's frame (#955, the second build, from photographs: a short thick bole that divides low into a few great limbs, the
 * lower ones sweeping out almost level and drooping at their ends, the upper ones rising, the trunk going on up into the crown and fading there,
 * each limb forking into branches that rise and spread, and the twigs off those where the leaves crowd): the bark's pieces and the twigs. `s` is the
 * oak's size (a crown about 20 m across and 12 m high at 1), the bole `bole` m high and `top` across at its top. `stag` kills the highest branches
 * (a stag-headed pollard): no twigs on them, and each runs on up bare and forks, standing over the leaves. `shoots` reach out to the crown's shell, and
 * `wood` is the share of the twigs whose own wood is drawn: under 1, for a tree among many others, the rest are only where leaves hang. Draws from `random` only.
 */
export function oakFrame(
  random: () => number, s: number, bole: number, top: number, stag: boolean, { shoots: reaching = OAK_SHOOTS, wood: drawn = 1 }: { shoots?: number, wood?: number } = {},
): { parts: THREE.BufferGeometry[], twigs: Twig[] } {
  const parts: THREE.BufferGeometry[] = [];
  const lean = random() * TAU;
  const leader = arc(new THREE.Vector3(0, bole - 0.1, 0), lean, 1.35, 1.15, 4.2 * s, 3, 0.4);
  parts.push(...curved(leader, top * 0.8, top * 0.3, 8));
  const limbs: Branch[] = [];
  const n = 6 + (random() < 0.4 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const low = i < 4; // four great limbs off the top of the bole, the rest off the trunk going on up
    const az = i * 2.4 + random() * 0.6;
    const from = low ? new THREE.Vector3(0, bole * (0.82 + random() * 0.18), 0) : (leader[Math.min(leader.length - 2, i - 3)] ?? leader[1] ?? new THREE.Vector3()).clone();
    const e0 = low ? 0.45 + random() * 0.25 : 0.75 + random() * 0.25;
    const e1 = low ? -0.05 + random() * 0.2 : 0.25 + random() * 0.2;
    const len = (low ? 7.2 + random() * 1.3 : 5.6 + random() * 1.2) * s;
    limbs.push({ pts: arc(from, az, e0, e1, len, 4, (random() - 0.5) * 0.5), r: top * (low ? 0.5 : 0.38), dead: false });
  }
  const leaderTop = leader[leader.length - 1] ?? new THREE.Vector3(0, bole, 0);
  for (let j = 0; j < 3; j++) limbs.push({ pts: arc(leaderTop, lean + j * 2.1 + random() * 0.5, 1.05, 0.6, (3.2 + random() * 0.8) * s, 2, (random() - 0.5) * 0.4), r: top * 0.2, dead: false });
  // Branches off each limb, rising and spreading to either side, shorter further out.
  const branches: Branch[] = [];
  for (const l of limbs) {
    parts.push(...curved(l.pts, l.r, 0.05 * s, l.r > top * 0.3 ? 7 : 5));
    if (l.pts.length < 4) continue; // the leader's top branches have none
    let side = random() < 0.5 ? 1 : -1;
    for (const f of [0.35, 0.6, 0.85]) {
      if (random() < 0.15) continue;
      side = -side;
      const { at, dir } = along(l.pts, f);
      const az = Math.atan2(dir.z, dir.x) + side * (0.55 + random() * 0.4);
      const e = Math.asin(Math.max(-1, Math.min(1, dir.y))) + 0.35 + random() * 0.35;
      branches.push({ pts: arc(at, az, e, e - 0.25, (2.6 + random() * 1.4) * s * (1.1 - f * 0.4), 2, (random() - 0.5) * 0.4), r: l.r * (1 - f) * 0.55, dead: false });
    }
  }
  for (const b of branches) parts.push(...curved(b.pts, Math.max(0.04 * s, b.r), 0.03 * s, 5));
  const all = [...limbs, ...branches];
  const ends = all.map((b) => b.pts[b.pts.length - 1] ?? new THREE.Vector3());
  const highest = Math.max(...ends.map((e) => e.y));
  if (stag) {
    // The stag's head: the highest branches dead, each running on up bare a few metres and forking into two tines, like antlers over the crown.
    all.forEach((b, i) => {
      if ((ends[i]?.y ?? 0) < highest * 0.86) return;
      b.dead = true;
      const { at, dir } = along(b.pts, 1);
      const az = Math.atan2(dir.z, dir.x);
      const spike = arc(at, az, 1.0, 1.2, (2.0 + random() * 0.8) * s, 2, (random() - 0.5) * 0.6);
      parts.push(...curved(spike, 0.06 * s, 0.025 * s, 5));
      const fork = spike[1] ?? at;
      parts.push(...curved(arc(fork, az + 1.2 + random(), 0.7, 0.9, (0.9 + random() * 0.5) * s, 1), 0.035 * s, 0.012 * s, 4));
    });
  }
  // The dome the crown fills: from the lowest living branch's end to over the highest, out past the farthest.
  const living = all.filter((b) => !b.dead);
  const tips = living.map((b) => b.pts[b.pts.length - 1] ?? new THREE.Vector3());
  const lowest = Math.min(...tips.map((e) => e.y));
  const reach = Math.max(...tips.map((e) => Math.hypot(e.x, e.z)));
  const mid = new THREE.Vector3(0, (lowest + highest) / 2, 0);
  const radii = new THREE.Vector3(reach + 0.8 * s, (highest - lowest) / 2 + 1.2 * s, reach + 0.8 * s);
  const deadLine = stag ? highest * 0.86 : Infinity;
  // Shoots out to the dome's shell from the nearest wood, and twigs on their ends: so the leaves cover the dome evenly, its top and sides, rather
  // than bunching at the limbs' ends with holes between, and every shoot is held by a branch. Under the crown is left open.
  const wood = living.flatMap((b) => [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((f) => ({ b, f, ...along(b.pts, f) })));
  const twigs: Twig[] = [];
  const shoots: THREE.Vector3[] = [];
  // Two twigs at each branch's end, the second a little back along it, so the two never start at one point face on face.
  for (const [j, b] of living.entries()) {
    const t = tips[j] ?? mid;
    for (let k = 0; k < 2; k++) twigs.push(twigFrom(random, along(b.pts, 1 - 0.12 * k).at, t.clone().sub(mid).normalize(), mid, (0.9 + random() * 0.6) * s));
    // And along the outer half of each great limb, so the crown comes down over them rather than sitting on bare spokes.
    if (b.pts.length > 3) {
      for (const f of [0.55, 0.8]) {
        const { at, dir } = along(b.pts, f);
        twigs.push(twigFrom(random, at, dir.clone().setY(-0.7).normalize(), mid, (0.9 + random() * 0.5) * s)); // hanging, under the dome's edge
      }
    }
  }
  for (let i = 0; i < reaching; i++) {
    const y = 1 - (i + 0.5) / reaching * 1.6; // from the top of the sphere down to well below its middle, so the mass comes down the sides
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996 + random() * 0.3;
    const q = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring).multiply(radii).multiplyScalar(0.8 + random() * 0.14).add(mid);
    if (q.y > deadLine) continue;
    const near = wood.reduce((best, w) => (w.at.distanceTo(q) < best.at.distanceTo(q) ? w : best), wood[0]);
    if (!near) break;
    const start = along(near.b.pts, Math.min(1, near.f - random() * 0.08)).at; // a little back along it, so shoots from one place spread
    const way = q.clone().sub(start);
    if (way.length() > 3.5 * s) way.setLength(3.5 * s);
    const end = start.clone().add(way);
    // One shoot to a place: two from one branch to near one point would lie along each other, face on face.
    // And none running on along its own branch, inside it, face on face.
    if (shoots.some((o) => o.distanceTo(end) < 0.8 * s) || way.clone().normalize().dot(near.dir) > 0.8) continue;
    shoots.push(end);
    parts.push(limb(start, end, 0.05 * s, 0.02 * s, 4, true));
    for (let k = 0; k < 2; k++) twigs.push(twigFrom(random, start.clone().lerp(end, 1 - 0.3 * k), way.clone().normalize(), mid, (0.8 + random() * 0.6) * s));
  }
  twigs.forEach((t, i) => { if ((i * 0.618) % 1 < drawn) parts.push(limb(t.a, t.b, 0.03 * s, 0.008 * s, 3, true)); });
  return { parts, twigs };
}

/** m: an oak's trunk at the foot for each unit of its size, and how much of that is left where its limbs leave it. */
const TRUNK = { r: 0.55, taper: 0.78 };

/**
 * A whole oak standing on y 0, `s` times a big one (a crown about 20 m across and 12 m high at 1), its limbs leaving the trunk `bole` m up: a park's or a green's are cut
 * high enough to walk under. Its bark (a metre a tile, for `oakBarkMaterial`) and its leaves (for `treeLeafMaterial('oak')`), `cards` sprays of them, each `spray` times its size, and `girth` how stout its trunk and limbs are
 * for its size: an old one's are more. Draws from `random` only.
 */
export function oakModel(
  random: () => number, { s = 1, bole = 2.8 * s, cards = OAK_CARDS, shoots = OAK_SHOOTS, wood = 1, spray = 1, girth = 1 }: { s?: number, bole?: number, cards?: number, shoots?: number, wood?: number, spray?: number, girth?: number } = {},
): { bark: THREE.BufferGeometry, leaves: THREE.BufferGeometry } {
  const r = TRUNK.r * s * girth;
  const top = r * TRUNK.taper;
  const flare = Math.min(0.9 * s, bole * 0.4);
  const at = (h: number): number => r + ((top - r) * h) / bole;
  const { parts, twigs: grown } = oakFrame(random, s, bole, top, false, { shoots, wood });
  // A shoot that ran on past the top of the dome stood out of it by itself, so its leaves are left off; the low limbs keep theirs to their ends.
  const box = new THREE.Box3().setFromPoints(grown.map((t) => t.b));
  const [mid, half] = [box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()).multiplyScalar(0.5)];
  const twigs = grown.filter((t) => { const e = t.b.clone().sub(mid).divide(half); return e.y < 0.15 || e.length() < 1; });
  const trunk = [
    limb(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(0, flare * 0.35, 0), r * 1.62, r * 1.22, 12, true), // its roots' swell, then up into the bole
    limb(new THREE.Vector3(0, flare * 0.35, 0), new THREE.Vector3(0, flare, 0), r * 1.22, at(flare), 12, true),
    limb(new THREE.Vector3(0, flare, 0), new THREE.Vector3(0, bole, 0), at(flare), top, 12, true),
  ];
  for (let i = 0; i < 5; i++) { // the roots, running out into the ground
    const a = (i / 5) * TAU + random() * 0.7;
    const way = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    trunk.push(limb(way.clone().multiplyScalar(r * 0.7).setY(flare * 0.55), way.clone().multiplyScalar(r * (2.1 + random() * 0.5)).setY(-0.12), r * 0.42, r * 0.16, 5, true));
  }
  return { bark: mergeGeometries([...trunk, ...parts]), leaves: twigSprays(random, 'oak', twigs, { cards, size: s * spray }) };
}

let bark: THREE.MeshStandardMaterial | null = null;
/** An oak's bark, for `oakModel`'s: made once. */
export const oakBarkMaterial = (): THREE.MeshStandardMaterial => (bark ??= new THREE.MeshStandardMaterial({ map: barkTexture(streamFor('oakBark'), 'oak'), roughness: 0.95 }));

/** What the oak kit holds (#1547, catalogue.ts). */
export const KIT: Kit = {
  name: 'Oak',
  about: 'An old open-grown British oak: great limbs off a short bole, branches, twigs and clumps of lobed leaves',
  pieces: [
    {
      name: 'oakModel', about: 'A whole oak as two geometries, its bark and its leaves: a broad domed crown on low spreading limbs, its bole as high as it is asked', takes: 'random, { s, bole, cards, shoots, wood, spray, girth }',
      sample: (): THREE.Object3D => {
        const { bark: wood, leaves } = oakModel(sampleRandom(), { s: 0.5, bole: 2, cards: 500, shoots: 40 });
        return new THREE.Group().add(sampleMesh(wood, oakBarkMaterial()), sampleMesh(leaves, treeLeafMaterial('oak')));
      },
    },
  ],
  helpers: {
    limb: 'a tapering limb between two points, its bark laid in metres, for any tree',
    arc: 'a branch\'s bending line, for a tree that grows its own way',
    along: 'a point and the way at it part of the way along a branch\'s line',
    flutedStem: 'a stem through points as one skin with no step at a bend, its bark laid there and back, for any tree',
    thereAndBack: 'a number that runs up to 1 and back, for laying a bark with no join',
    curved: 'a branch along its line as limbs that overlap at each bend',
    twigFrom: 'a twig off a branch, out of the crown, for whoever hangs leaves on it',
    oakFrame: 'the oak\'s limbs and twigs alone, for the landmarks, which add to them',
    oakBarkMaterial: 'its bark, one shared material',
  },
};
