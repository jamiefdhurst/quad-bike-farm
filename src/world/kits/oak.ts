// An open-grown British oak (#955), taken from the field landmarks (landmarkProps.ts), which it was built for, when the village green wanted one (#1547): `oakFrame` grows
// its limbs, branches and twigs, `twigSprays` (nature.ts) hangs its leaves on them, and `oakModel` is a whole tree, its bark and its leaves a geometry each.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { barkTexture } from '../neighbourTextures.ts';
import { canvasTexture } from '../canvasPage.ts';
import { streamFor } from '../propStreams.ts';
import { snowPlant } from '../snowCoat.ts';
import { sampleMesh, sampleRandom, type Kit } from './catalogue.ts';
import { ATLAS, crownLit, fadesEdgeOn, plantMaterial, treeLeafMaterial, twigSprays, type Twig } from './nature.ts';
import { fitCards, thinCards } from '../treeFar.ts';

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

/** One piece of an oak's wood: its line, how thick it is at its foot and its end, how many sides it is drawn with, and which stem bears it (-1 the trunk). */
export interface OakStem { pts: THREE.Vector3[]; r0: number; r1: number; radial: number; on: number; part: 'leader' | 'limb' | 'branch' | 'shoot' | 'twig' }
/** A branch as the oak grows it: its line, the radius at its foot, whether it is dead (no twigs or leaves), and its stem's place in the list. */
interface Branch { pts: THREE.Vector3[]; r: number; dead: boolean; on: number; stem: number }
/** A leaf-bearing twig and the stem it grows from. */
interface BorneTwig extends Twig { on: number }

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
  const { stems, twigs } = oakStems(random, s, bole, top, stag, { shoots: reaching, wood: drawn });
  return { parts: oakSkins(stems), twigs };
}

/** The stems' bark, each a run of limbs along its line. */
const oakSkins = (stems: OakStem[]): THREE.BufferGeometry[] => stems.flatMap((t) => curved(t.pts, t.r0, t.r1, t.radial));

/** How an oak grows other than as the park's do: every default grows one as `oakFrame` always has, drawing the same numbers. */
interface OakHabit {
  shoots?: number;
  wood?: number;
  /** How far, in units of its size, a limb's line is knocked out of true at each bend. */
  crook?: number;
  /** 0 to 1, how much short of the dome its shoots stop in some directions, so the crown is lumpy and has bays in it. */
  uneven?: number;
  /** 0 to 1, how much its crown stops short on one side above and on the other below, so it stands lopsided. */
  lop?: number;
  /** How much more steeply its low limbs rise, radians. */
  lift?: number;
  /** How stout its limbs' ends, branches, shoots and twigs are for its size. */
  stout?: number;
  /** How many sides its limbs, its branches and its shoots are drawn with. */
  sides?: readonly [number, number, number];
}

/** radians: the sharpest turn in a crooked limb. */
const SHARPEST = 0.55;

/** An oak's frame as lines: every stem with what bears it, and the twigs its leaves hang on. `oakFrame` says how it grows. */
function oakStems(
  random: () => number, s: number, bole: number, top: number, stag: boolean,
  { shoots: reaching = OAK_SHOOTS, wood: drawn = 1, crook = 0, uneven = 0, lop = 0, lift = 0, stout = 1, sides: [heavy, light, thin] = [7, 5, 4] }: OakHabit = {},
): { stems: OakStem[], twigs: BorneTwig[] } {
  const stems: OakStem[] = [];
  const grow = (stem: OakStem): number => stems.push(stem) - 1;
  const fine = s * stout;
  // Knocks a limb's bends out of true, but never its foot or its end: what grows from it is found along the crooked line.
  const crooked = (pts: THREE.Vector3[]): THREE.Vector3[] => {
    if (!crook) return pts;
    for (const p of pts.slice(1, -1)) p.add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(2 * crook * s));
    // And eased where that turned it sharper than a limb grows: a right angle in it looked like bent pipe.
    for (let pass = 0; pass < 30; pass++) {
      pts.forEach((p, i) => {
        const [a, b] = [pts[i - 1], pts[i + 1]];
        if (a && b && p.clone().sub(a).angleTo(b.clone().sub(p)) > SHARPEST) p.lerp(a.clone().add(b).multiplyScalar(0.5), 0.25);
      });
    }
    return pts;
  };
  const side = lop ? random() * TAU : 0;
  const lean = random() * TAU;
  const leader = arc(new THREE.Vector3(0, bole - 0.1, 0), lean, 1.35, 1.15, 4.2 * s, 3, 0.4);
  const trunkOn = grow({ pts: leader, r0: top * 0.8, r1: top * 0.3, radial: 8, on: -1, part: 'leader' });
  const limbs: Branch[] = [];
  const n = 6 + (random() < 0.4 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const low = i < 4; // four great limbs off the top of the bole, the rest off the trunk going on up
    const az = i * 2.4 + random() * 0.6;
    const from = low ? new THREE.Vector3(0, bole * (0.82 + random() * 0.18), 0) : (leader[Math.min(leader.length - 2, i - 3)] ?? leader[1] ?? new THREE.Vector3()).clone();
    const e0 = low ? 0.45 + lift + random() * 0.25 : 0.75 + random() * 0.25;
    const e1 = low ? -0.05 + lift + random() * 0.2 : 0.25 + random() * 0.2;
    const len = (low ? 7.2 + random() * 1.3 : 5.6 + random() * 1.2) * s;
    limbs.push({ pts: crooked(arc(from, az, e0, e1, len, 4, (random() - 0.5) * 0.5)), r: top * (low ? 0.5 : 0.38), dead: false, on: low ? -1 : trunkOn, stem: -1 });
  }
  const leaderTop = leader[leader.length - 1] ?? new THREE.Vector3(0, bole, 0);
  for (let j = 0; j < 3; j++) limbs.push({ pts: arc(leaderTop, lean + j * 2.1 + random() * 0.5, 1.05, 0.6, (3.2 + random() * 0.8) * s, 2, (random() - 0.5) * 0.4), r: top * 0.2, dead: false, on: trunkOn, stem: -1 });
  // Branches off each limb, rising and spreading to either side, shorter further out.
  const branches: Branch[] = [];
  for (const l of limbs) {
    l.stem = grow({ pts: l.pts, r0: l.r, r1: 0.05 * fine, radial: l.r > top * 0.3 ? heavy : light, on: l.on, part: 'limb' });
    if (l.pts.length < 4) continue; // the leader's top branches have none
    let side = random() < 0.5 ? 1 : -1;
    for (const f of [0.35, 0.6, 0.85]) {
      if (random() < 0.15) continue;
      side = -side;
      const { at, dir } = along(l.pts, f);
      const az = Math.atan2(dir.z, dir.x) + side * (0.55 + random() * 0.4);
      const e = Math.asin(Math.max(-1, Math.min(1, dir.y))) + 0.35 + random() * 0.35;
      branches.push({ pts: arc(at, az, e, e - 0.25, (2.6 + random() * 1.4) * s * (1.1 - f * 0.4), 2, (random() - 0.5) * 0.4), r: l.r * (1 - f) * 0.55, dead: false, on: l.stem, stem: -1 });
    }
  }
  for (const b of branches) b.stem = grow({ pts: b.pts, r0: Math.max(0.04 * fine, b.r), r1: 0.03 * fine, radial: light, on: b.on, part: 'branch' });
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
      const spikeOn = grow({ pts: spike, r0: 0.06 * s, r1: 0.025 * s, radial: 5, on: b.stem, part: 'branch' });
      const fork = spike[1] ?? at;
      grow({ pts: arc(fork, az + 1.2 + random(), 0.7, 0.9, (0.9 + random() * 0.5) * s, 1), r0: 0.035 * s, r1: 0.012 * s, radial: 4, on: spikeOn, part: 'branch' });
    });
  }
  // The dome the crown fills: from the lowest living branch's end to over the highest, out past the farthest.
  const living = all.filter((b) => !b.dead);
  const tips = living.map((b) => b.pts[b.pts.length - 1] ?? new THREE.Vector3());
  const lowest = Math.min(...tips.map((e) => e.y));
  const reach = Math.max(...tips.map((e) => Math.hypot(e.x, e.z)));
  const mid = new THREE.Vector3(0, (lowest + highest) / 2, 0);
  const radii = new THREE.Vector3(reach + 0.8 * s, (highest - lowest) / 2 + 1.2 * s, reach + 0.8 * s);
  // How far out a shoot goes each way: to the dome by a limb's end, and short of it between two, so the crown is a mass to each limb with bays between them.
  const heads = uneven ? living.filter((b) => b.pts.length > 2).map((b) => along(b.pts, 1).at.sub(mid).divide(radii).normalize()) : [];
  const bay = (unit: THREE.Vector3): number => {
    if (!uneven) return 1;
    const nearest = Math.max(...heads.map((d) => d.dot(unit)));
    return (1 - uneven * Math.max(0, Math.min(1, (0.97 - nearest) / 0.24))) * (1 - lop * Math.max(0, Math.cos(Math.atan2(unit.z, unit.x) - side) * Math.sign(unit.y - 0.1)));
  };
  const deadLine = stag ? highest * 0.86 : Infinity;
  // Shoots out to the dome's shell from the nearest wood, and twigs on their ends: so the leaves cover the dome evenly, its top and sides, rather
  // than bunching at the limbs' ends with holes between, and every shoot is held by a branch. Under the crown is left open.
  const wood = living.flatMap((b) => [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((f) => ({ b, f, ...along(b.pts, f) })));
  const twigs: BorneTwig[] = [];
  const shoots: THREE.Vector3[] = [];
  // Two twigs at each branch's end, the second a little back along it, so the two never start at one point face on face.
  for (const [j, b] of living.entries()) {
    const t = tips[j] ?? mid;
    for (let k = 0; k < 2; k++) twigs.push({ ...twigFrom(random, along(b.pts, 1 - 0.12 * k).at, t.clone().sub(mid).normalize(), mid, (0.9 + random() * 0.6) * s), on: b.stem });
    // And along the outer half of each great limb, so the crown comes down over them rather than sitting on bare spokes.
    if (b.pts.length > 3) {
      for (const f of [0.55, 0.8]) {
        const { at, dir } = along(b.pts, f);
        twigs.push({ ...twigFrom(random, at, dir.clone().setY(-0.7).normalize(), mid, (0.9 + random() * 0.5) * s), on: b.stem }); // hanging, under the dome's edge
      }
    }
  }
  for (let i = 0; i < reaching; i++) {
    const y = 1 - (i + 0.5) / reaching * 1.6; // from the top of the sphere down to well below its middle, so the mass comes down the sides
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996 + random() * 0.3;
    const unit = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
    const q = unit.clone().multiply(radii).multiplyScalar((0.8 + random() * 0.14) * bay(unit)).add(mid);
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
    const shoot = grow({ pts: [start, end], r0: 0.05 * fine, r1: 0.02 * fine, radial: thin, on: near.b.stem, part: 'shoot' });
    for (let k = 0; k < 2; k++) twigs.push({ ...twigFrom(random, start.clone().lerp(end, 1 - 0.3 * k), way.clone().normalize(), mid, (0.8 + random() * 0.6) * s), on: shoot });
  }
  twigs.forEach((t, i) => { if ((i * 0.618) % 1 < drawn) grow({ pts: [t.a, t.b], r0: 0.03 * fine, r1: 0.008 * fine, radial: 3, on: t.on, part: 'twig' }); });
  return { stems, twigs };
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

// The farm's own oaks (#2463): the trees of its hedges, its woods and the pit, in the place of two downloaded models. Each shape is `oakStems`' frame at a hedge tree's
// size, drawn in or out to the room the old model filled, on a stout fluted trunk, its bark and its leaves one geometry in one material, so a tile of a shape is one draw.

/** One of the farm's oaks: how high its limbs leave the trunk, the box its leaves fill (the old model's, m at a scale of 1), its trunk's middle from its origin, and how it grows. */
interface FieldOakShape {
  name: string; bole: number; min: readonly [number, number, number]; max: readonly [number, number, number]; foot: readonly [number, number];
  /** The lowest a leaf may hang by how far out it is, a half metre at a time: the old model's own, so none hangs into a way the old one cleared. None reaches past the last. */
  hang: readonly number[];
  cards: number; spray: number; shoots: number; uneven: number; lop: number; crook: number;
}
const A_ROOM = { min: [-2.19, 2.35, -2.22], max: [2.12, 7.02, 2.35], foot: [0.03, 0.16], hang: [2.7, 2.35, 2.47, 2.78, 3.14, 3.5] } as const;
const B_ROOM = { min: [-2.22, 2.89, -1.85], max: [2.24, 7.4, 2.42], foot: [0.07, 0.13], hang: [3.54, 3.07, 2.89, 3.11, 3.25, 4.12] } as const;
/** The farm's oaks: two in the first old model's room, then two in the second's (`world/fieldOaks.ts` deals a builder's two lists into them). */
export const FIELD_OAKS: readonly FieldOakShape[] = [
  { name: 'spreading', bole: 1.95, ...A_ROOM, cards: 1260, spray: 1.25, shoots: 58, uneven: 0.5, lop: 0.12, crook: 0.5 },
  { name: 'twisted', bole: 2.25, ...A_ROOM, cards: 1180, spray: 1.3, shoots: 54, uneven: 0.55, lop: 0.5, crook: 0.7 },
  { name: 'domed', bole: 2.3, ...B_ROOM, cards: 1260, spray: 1.25, shoots: 58, uneven: 0.4, lop: 0, crook: 0.45 },
  { name: 'open', bole: 2.55, ...B_ROOM, cards: 1120, spray: 1.3, shoots: 50, uneven: 0.6, lop: 0.28, crook: 0.6 },
];
/** An oak of the farm's is this much of a park's (`oakModel`'s `s`), about a 4.5 m crown, before it is drawn to its room. */
const FIELD_SIZE = 0.24;
/** Its trunk, m at a scale of 1, about the collider's 0.32 (`OAK_TRUNK`): how thick it is at each height, its foot swelling into the ground. */
const FIELD_TRUNK = [[-0.28, 0.5], [0.04, 0.43], [0.28, 0.36], [0.75, 0.32], [1.3, 0.3]] as const;
const FIELD_TOP = 0.26;

/** The random stream shape `i` grows from: its own, so it is the same tree wherever it is built and moves nothing else dealt. */
export const fieldOakStream = (i: number): (() => number) => streamFor(`fieldOak${i}`);

/** The frame of shape `i`: its stems and twigs drawn in or out so its leaves fill its room, its trunk's line and thicknesses. Every stem starts on the line of the one that bears it. */
export function fieldOakFrame(random: () => number, i: number): { stems: OakStem[], twigs: BorneTwig[], trunk: { pts: THREE.Vector3[], radii: number[] } } {
  const shape = FIELD_OAKS[i % FIELD_OAKS.length] ?? FIELD_OAKS[0];
  if (!shape) throw new TypeError('no such oak');
  const { bole } = shape;
  const { stems, twigs } = oakStems(random, FIELD_SIZE, bole, FIELD_TOP, false, { shoots: shape.shoots, crook: shape.crook, uneven: shape.uneven, lop: shape.lop, lift: 0.3, stout: 2, sides: [8, 5, 3] });
  // `twigFrom` starts a twig a hair off its branch's line; here the wood is as thin as that hair, so each starts on the line.
  const rooted = ({ a, b, on }: BorneTwig): BorneTwig => ({ a: a.clone().addScaledVector(b.clone().sub(a).normalize(), -0.02), b, on });
  for (const t of stems) if (t.part === 'twig') { const [a, b] = t.pts; if (a && b) t.pts = [rooted({ a, b, on: t.on }).a, b]; }
  const over = 0.25 * shape.spray; // m a spray reaches past its twig's end
  const box = new THREE.Box3().setFromPoints(twigs.map((t) => t.b));
  const [lo, hi] = [new THREE.Vector3(...shape.min).addScalar(over), new THREE.Vector3(...shape.max).addScalar(-over)];
  const size = box.getSize(new THREE.Vector3());
  const k = hi.clone().sub(lo).divide(size);
  k.y = (hi.y - bole) / (box.max.y - bole); // from where the limbs leave the trunk, so they still do
  const middle = box.getCenter(new THREE.Vector3()).multiply(k);
  const want = lo.clone().add(hi).multiplyScalar(0.5);
  const rise = (box.max.y - bole) * k.y * 0.5;
  // Leaned over as it goes up so the crown stands where the old one did about the trunk: a straight map, so what grew on a line is on it still.
  const [leanX, leanZ] = [(want.x - shape.foot[0] - middle.x) / rise, (want.z - shape.foot[1] - middle.z) / rise];
  const fitted = (p: THREE.Vector3): THREE.Vector3 => {
    const up = (p.y - bole) * k.y;
    return new THREE.Vector3(shape.foot[0] + p.x * k.x + up * leanX, bole + up, shape.foot[1] + p.z * k.z + up * leanZ);
  };
  const way = random() * TAU;
  const heights: Array<readonly [number, number]> = [...FIELD_TRUNK, [bole - 0.1, FIELD_TOP]];
  const trunk = {
    pts: heights.map(([y], n) => { const out = n > 1 ? 0.05 * Math.sin(y * 2.1 + way) * Math.min(1, (bole - y) * 2) : 0; return new THREE.Vector3(shape.foot[0] + Math.cos(way) * out, y, shape.foot[1] + Math.sin(way) * out); }),
    radii: heights.map(([, r]) => r),
  };
  // And on up into the crown as its leader, one stem with no step in it.
  const leader = stems.find((t) => t.part === 'leader');
  leader?.pts.slice(1).forEach((p, n, rest) => {
    trunk.pts.push(fitted(p));
    trunk.radii.push(FIELD_TOP + (leader.r1 - FIELD_TOP) * ((n + 1) / rest.length));
  });
  // A twig that ends where no leaf may hang would be a bare stick under the crown, so it is not grown; it bears nothing, so taking it out leaves no stem without what it is on.
  const leafy = (p: THREE.Vector3): boolean => p.y > (shape.hang[Math.floor(Math.hypot(p.x, p.z) * 2)] ?? Infinity) + 0.1;
  const borne = new Map(stems.map((t, n) => [t, n]));
  const kept = stems.map((t) => ({ ...t, pts: t.pts.map(fitted), was: borne.get(t) ?? -1 })).filter((t) => t.part !== 'twig' || leafy(t.pts[1] ?? t.pts[0] ?? UP));
  // The leader closes to a point among its top limbs, rather than in an open end.
  const [last, under] = [trunk.pts[trunk.pts.length - 1], trunk.pts[trunk.pts.length - 2]];
  if (last && under) { trunk.pts.push(last.clone().add(last.clone().sub(under).setLength(0.2))); trunk.radii.push(0.01); }
  // A limb is spliced up the middle of what bears it before it comes out, and off the leader it is slimmer than the leader is there.
  for (const t of kept) {
    const from = t.pts[0];
    if (t.part !== 'limb' || !from) continue;
    const { r: there } = nearestOn(trunk, from);
    t.r0 = Math.min(t.r0, there * 0.62);
    t.pts.unshift(nearestOn(trunk, from.clone().setY(from.y - 0.45)).on);
  }
  const now = new Map(kept.map((t, n) => [t.was, n]));
  return {
    stems: kept.map(({ was: _was, ...t }) => ({ ...t, on: now.get(t.on) ?? -1 })),
    twigs: twigs.map(rooted).map((t) => ({ a: fitted(t.a), b: fitted(t.b), on: now.get(t.on) ?? -1 })).filter((t) => leafy(t.b)), trunk,
  };
}

/** Gives wood what the farm's oaks' material reads: where it is on the bark (its `uv`, in metres), a solid strip of the leaves' page for the shadows, and its shade. */
function asFieldBark(geo: THREE.BufferGeometry, shade: THREE.ColorRepresentation = '#ffffff'): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const uv = g.getAttribute('uv');
  const n = uv.count;
  const solid = (OAK_PAGE.solid + 1) / 2;
  const c = new THREE.Color(shade);
  const y = g.getAttribute('position');
  const lit = (i: number): number => 1 - 0.26 * Math.max(0, Math.min(1, (y.getY(i) - 1.6) / 2.6)); // darker as it goes up into the crown's shade, all of it by one rule, so no join shows
  g.setAttribute('barkAt', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [uv.getX(i), uv.getY(i)]).flat(), 2));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [solid, 0.5]).flat(), 2));
  return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [c.r, c.g, c.b].map((v) => v * lit(i))).flat(), 3));
}
/** A `barkAt` under this is a leaf's. */
const NOT_BARK = -50;

/** The trunk of one of the farm's oaks, its bark run round it in whole metres so it meets itself, and its roots. */
function fieldTrunk(trunk: { pts: THREE.Vector3[], radii: number[] }, sides: number, roots: boolean): THREE.BufferGeometry[] {
  const geo = flutedStem(trunk.pts, trunk.radii, { u0: 0, u1: 1, every: 1 }, { sides, flutes: roots ? 5 : 0, depth: 0.09, twist: 0.3 });
  const uv = geo.getAttribute('uv');
  let k = 0;
  trunk.pts.slice(1).forEach((p, i) => {
    const [v0, v1] = [trunk.pts[i]?.y ?? 0, p.y];
    for (let j = 0; j < sides; j++) for (const [a, v] of [[0, v0], [1, v0], [1, v1], [0, v0], [1, v1], [0, v1]] as const) uv.setXY(k++, ((j + a) / sides) * 2, v);
  });
  if (!roots) return [geo];
  const [x, z] = [trunk.pts[0]?.x ?? 0, trunk.pts[0]?.z ?? 0];
  return [geo, ...Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * TAU + Math.sin(i * 7) * 0.3;
    const way = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const at = (out: number, y: number): THREE.Vector3 => new THREE.Vector3(x, y, z).addScaledVector(way, out);
    return smoothStem([at(0.14, 0.72), at(0.27, 0.3), at(0.42, 0.06), at(0.6, -0.12)], [0.12, 0.15, 0.12, 0.05], 6);
  })];
}

/** A stem as one skin from end to end through `pts`, its bark run along it and a whole metre round it or half of one: no step, edge or open end at a bend. */
function smoothStem(pts: THREE.Vector3[], radii: number[], sides: number): THREE.BufferGeometry {
  const geo = flutedStem(pts, radii, { u0: 0, u1: 1, every: 1 }, { sides });
  const uv = geo.getAttribute('uv');
  const round = (radii[1] ?? 0) > 0.08 ? 1 : 0.5;
  let [k, v0] = [0, 0];
  pts.slice(1).forEach((p, i) => {
    const v1 = v0 + p.distanceTo(pts[i] ?? p);
    for (let j = 0; j < sides; j++) for (const [a, v] of [[0, v0], [1, v0], [1, v1], [0, v0], [1, v1], [0, v1]] as const) uv.setXY(k++, ((j + a) / sides) * round, v);
    v0 = v1;
  });
  return geo;
}

/** A trunk's line and how thick it is at each point of it. */
interface OakTrunk { pts: THREE.Vector3[]; radii: number[] }

/** The point of `trunk`'s line nearest `p`, and how thick the trunk is there. */
function nearestOn(trunk: OakTrunk, p: THREE.Vector3): { on: THREE.Vector3, r: number } {
  let best = { on: trunk.pts[0]?.clone() ?? p.clone(), r: trunk.radii[0] ?? 0 };
  trunk.pts.slice(1).forEach((b, i) => {
    const line = new THREE.Line3(trunk.pts[i] ?? b, b);
    const t = line.closestPointToPointParameter(p, true);
    const on = line.at(t, new THREE.Vector3());
    if (on.distanceTo(p) < best.on.distanceTo(p)) best = { on, r: (trunk.radii[i] ?? 0) * (1 - t) + (trunk.radii[i + 1] ?? 0) * t };
  });
  return best;
}

/** A limb's skin lit as the trunk's is where it leaves it, and turning to its own light as it comes clear: two skins that only crossed showed a hard dark lip between them. */
function weld(geo: THREE.BufferGeometry, trunk: OakTrunk): THREE.BufferGeometry {
  const [pos, normal] = [geo.getAttribute('position'), geo.getAttribute('normal')];
  const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i++) {
    const { on, r } = nearestOn(trunk, p.fromBufferAttribute(pos, i));
    const clear = Math.max(0, Math.min(1, (p.distanceTo(on) - r) / 0.16));
    const out = p.sub(on).setY(0).normalize();
    n.fromBufferAttribute(normal, i).lerp(out, 1 - clear).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

/** One of the farm's oaks' stems in bark: a limb or a branch thin where it starts, deep in what bears it, and stoutest as it comes out, so the one runs into the other. */
function fieldStem(t: OakStem, trunk?: OakTrunk): THREE.BufferGeometry {
  const radii = t.pts.map((_, i) => t.r0 + ((t.r1 - t.r0) * i) / Math.max(1, t.pts.length - 1));
  if (t.part !== 'limb' && t.part !== 'branch') return smoothStem(t.pts, radii, t.radial);
  if (t.part === 'limb') {
    const [foot, out, next] = t.pts;
    if (!foot || !out || !next) return smoothStem(t.pts, radii, t.radial);
    const between = (f: number): THREE.Vector3 => out.clone().lerp(next, f);
    const geo = smoothStem([foot, out, between(0.25), between(0.5), ...t.pts.slice(2)], [t.r0 * 0.3, t.r0 * 0.9, t.r0 * 1.12, t.r0 * 1.06, ...radii.slice(2)], t.radial);
    return trunk ? weld(geo, trunk) : geo;
  }
  const collar = along(t.pts, 0.16 / (t.pts.length - 1)).at;
  return smoothStem([...t.pts.slice(0, 1), collar, ...t.pts.slice(1)], [t.r0 * 0.2, t.r0 * 1.1, ...radii.slice(1)], t.radial);
}

/** Takes off any spray of `leaves` a corner of which hangs lower than `shape` lets it, or reaches out past the old model's crown. */
function withinRoom(leaves: THREE.BufferGeometry, shape: FieldOakShape): THREE.BufferGeometry {
  const p = leaves.getAttribute('position');
  const keep: number[] = [];
  const clear = (i: number): boolean => p.getY(i) >= (shape.hang[Math.floor(Math.hypot(p.getX(i), p.getZ(i)) * 2)] ?? Infinity);
  for (let i = 0; i < p.count; i += 6) if ([0, 1, 2, 3, 4, 5].every((c) => clear(i + c))) keep.push(i);
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(leaves.attributes)) {
    const a = leaves.getAttribute(name);
    out.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap((i) => Array.from(a.array.slice(i * a.itemSize, (i + 6) * a.itemSize))), a.itemSize));
  }
  return out;
}

/** How dark an oak's wood is drawn by where it is: the limbs and twigs are in the crown's shade. */
const WOOD_SHADE: Record<OakStem['part'], string> = { leader: '#ffffff', limb: '#ffffff', branch: '#e6e2d8', shoot: '#c9c3b5', twig: '#b3ab9a' };
/** One spray in this many is kept far off, grown this much. */
const FIELD_FAR = { keep: 6, grow: 2.2 };

/**
 * One of the farm's oaks, shape `i` of `FIELD_OAKS`, from near and from far: each one geometry for `fieldOakMaterial`, the same height, width, trunk and colour, the
 * far one its trunk and limbs in fewer sides and a sixth of its sprays, grown. `leaf` tints its leaves for the season. `userData.solid` is how many triangles are wood.
 */
export function fieldOakModel(random: () => number, i: number, { leaf }: { leaf?: readonly [number, number, number] } = {}): { near: THREE.BufferGeometry, far: THREE.BufferGeometry } {
  const shape = FIELD_OAKS[i % FIELD_OAKS.length] ?? FIELD_OAKS[0];
  if (!shape) throw new TypeError('no such oak');
  const { stems, twigs, trunk } = fieldOakFrame(random, i);
  const sprays = onOakPage(withinRoom(twigSprays(random, 'oak', twigs, { cards: shape.cards, size: FIELD_SIZE * shape.spray, leaf }), shape));
  const leaved = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const n = g.getAttribute('position').count;
    return g.setAttribute('barkAt', new THREE.BufferAttribute(new Float32Array(n * 2).fill(NOT_BARK * 2), 2));
  };
  const whole = (wood: THREE.BufferGeometry[], leaves: THREE.BufferGeometry): THREE.BufferGeometry => {
    const geo = mergeGeometries([...wood, leaved(leaves)]);
    geo.userData.solid = wood.reduce((n, g) => n + g.getAttribute('position').count / 3, 0);
    return geo;
  };
  const wood = (list: OakStem[]): THREE.BufferGeometry[] => list.filter((t) => t.part !== 'leader').map((t) => asFieldBark(fieldStem(t, trunk), WOOD_SHADE[t.part]));
  // Far off: its low limbs in two lengths each, the rest in one, and the branches that reach furthest out, as many as the far trunk leaves room for.
  const boughs = stems.filter((t) => t.part === 'limb');
  const out = (t: OakStem): number => { const { at } = along(t.pts, 1); return Math.hypot(at.x, at.z); };
  const bent = boughs.slice(0, 4);
  const branches = stems.filter((t) => t.part === 'branch').sort((a, b) => out(b) - out(a)).slice(0, Math.max(0, 17 - boughs.length - bent.length));
  const ends = (t: OakStem): THREE.BufferGeometry => {
    const at = bent.includes(t) ? [0, 0.5, 1] : [0, 1];
    return asFieldBark(smoothStem(at.map((s) => along(t.pts, s).at), at.map((s) => (t.r0 + (t.r1 - t.r0) * s) * 1.3), 3), WOOD_SHADE[t.part]);
  };
  return {
    near: whole([...fieldTrunk(trunk, 15, true).map((g) => asFieldBark(g)), ...wood(stems)], sprays),
    far: whole([...fieldTrunk({ pts: trunk.pts.filter((_, n) => n !== 1 && n !== 4 && n !== 7), radii: trunk.radii.filter((_, n) => n !== 1 && n !== 4 && n !== 7).map((r) => r * 1.06) }, 6, false).map((g) => asFieldBark(g)),
      ...boughs.map(ends), ...branches.map(ends)], fitCards(thinCards(sprays, FIELD_FAR.keep, FIELD_FAR.grow), 0, sprays, 0)),
  };
}

/** The farm's oaks' leaves on a page of their own, as the plants' atlas is full: the spray as far as `leaves`, and from `solid` on a strip with no holes in it, for the bark's shadow. */
const OAK_PAGE = { leaves: 216 / 256, edge: 226 / 256, solid: 234 / 256 } as const;

/** A spray's picture moved from the atlas's oak column to that page. */
function onOakPage(leaves: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = leaves.getAttribute('uv');
  const [u0, u1] = ATLAS.oak;
  for (let i = 0; i < uv.count; i++) uv.setX(i, ((uv.getX(i) - u0) / (u1 - u0)) * OAK_PAGE.leaves);
  return leaves;
}

/**
 * Draws that page: a leafy shoot end, its foot at the bottom. An English oak's leaf is longer than it is wide, widest past its middle, with four or five rounded lobes a
 * side and a narrow foot on almost no stalk, and they crowd in bunches at the ends of side shoots, the ones behind darker.
 */
function drawOakPage(g: CanvasRenderingContext2D, w: number, h: number): void {
  const random = streamFor('fieldOakLeaves');
  const wide = w * OAK_PAGE.leaves;
  const leaf = (x: number, y: number, len: number, angle: number, tone: number): void => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    const body = (t: number): number => (t < 0.64 ? 0.12 + 0.88 * Math.sin(((Math.PI / 2) * t) / 0.64) ** 1.3 : Math.sqrt(Math.max(0, 1 - ((t - 0.64) / 0.36) ** 2)));
    const half = (t: number): number => len * 0.29 * body(t) * (0.5 + 0.5 * Math.abs(Math.sin(Math.PI * (t * 4.5 + 0.05))) ** 0.6);
    g.fillStyle = `rgb(${Math.round(74 * tone)},${Math.round(106 * tone)},${Math.round(42 * tone)})`;
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 1; i <= 36; i++) g.lineTo(half(i / 36), -len * (i / 36));
    for (let i = 36; i >= 1; i--) g.lineTo(-half(i / 36), -len * (i / 36));
    g.fill();
    g.strokeStyle = `rgba(178,192,120,${0.28 * tone})`;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -len * 0.9);
    g.stroke();
    g.restore();
  };
  const stalk = (x0: number, y0: number, x1: number, y1: number, thick: number): void => {
    g.strokeStyle = 'rgb(70,66,42)';
    g.lineWidth = thick;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + (random() - 0.5) * 12, (y0 + y1) / 2, x1, y1);
    g.stroke();
  };
  g.fillStyle = 'rgb(90,84,70)';
  g.fillRect(w * OAK_PAGE.solid, 0, w, h);
  const mid = wide / 2;
  stalk(mid, h, mid + 3, h * 0.22, 3.2);
  // Bunches all over a rounded clump, the back ones first and darkest, each on its shoot from the middle stalk.
  const bunches = Array.from({ length: 20 }, (_, i) => {
    const a = i * 2.39996;
    const r = Math.sqrt((i + 0.5) / 20);
    return { x: mid + Math.cos(a) * r * wide * 0.37, y: h * 0.45 + Math.sin(a) * r * h * 0.35, tone: 0.66 + 0.42 * ((i * 7) % 20) / 20 };
  }).sort((a, b) => a.tone - b.tone);
  for (const b of bunches) stalk(mid, Math.min(h * 0.86, b.y + h * 0.16), b.x, b.y, 1.8);
  for (const b of bunches) {
    const out = Math.atan2(b.x - mid, h * 0.62 - b.y);
    const n = 4 + Math.floor(random() * 2);
    for (let j = 0; j < n; j++) {
      const angle = out + (j / (n - 1) - 0.5) * 3.3 + (random() - 0.5) * 0.35;
      const len = Math.min(27 + random() * 9, ...[[b.x - 3, -Math.sin(angle)], [wide - 3 - b.x, Math.sin(angle)], [b.y - 3, Math.cos(angle)]].map(([room = 0, way = 0]) => (way > 0.05 ? room / way : 99))); // none cut off by the picture's edge
      if (len > 16) leaf(b.x, b.y, len, angle, b.tone * (0.9 + random() * 0.2));
    }
  }
}

let fieldOak: THREE.MeshLambertMaterial | null = null;
/**
 * The farm's oaks' one material: the leaves from a page of their own, lit by the crown's shape, and the bark from a tile of its own, a metre of trunk, where a corner says
 * it is bark (`barkAt`). The leaves' cut-out is eased for the distance as the other trees' is (assets.ts `cutOutLeaves`), or a far crown goes thin. Made once.
 */
export function fieldOakMaterial(): THREE.MeshLambertMaterial {
  if (fieldOak) return fieldOak;
  const m = crownLit(plantMaterial());
  m.name = 'fieldOak';
  if (typeof document !== 'undefined') m.map = canvasTexture(256, 256, drawOakPage);
  const map = typeof document !== 'undefined' ? barkTexture(streamFor('fieldOakBark'), 'fieldOak') : null;
  if (map) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const prior = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer): void => {
    prior.call(m, shader, renderer);
    shader.uniforms.oakBark = { value: map };
    shader.vertexShader = `attribute vec2 barkAt;\nvarying vec2 vBarkAt;\n${shader.vertexShader}`.replace('#include <uv_vertex>', '#include <uv_vertex>\nvBarkAt = barkAt;');
    shader.fragmentShader = `uniform sampler2D oakBark;\nvarying vec2 vBarkAt;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#ifdef USE_MAP
if (vBarkAt.x > ${NOT_BARK.toFixed(1)}) diffuseColor *= vec4(texture2D(oakBark, vBarkAt).rgb, 1.0);
else {
  vec2 leafTexel = vMapUv * vec2(textureSize(map, 0));
  vec2 leafDx = dFdx(leafTexel);
  vec2 leafDy = dFdy(leafTexel);
  vec4 leaf = texture2D(map, vMapUv);
  diffuseColor *= vec4(leaf.rgb / max(leaf.a, 0.1), leaf.a); // the clear part of the picture is black, and a small one mixes it in: a near tree went darker as it went off, and the far one, its leaves larger, did not
  diffuseColor.a *= 1.0 + 0.25 * max(0.0, 0.5 * log2(max(dot(leafDx, leafDx), dot(leafDy, leafDy))));
}
#endif`);
  };
  m.customProgramCacheKey = (): string => 'fieldOak';
  return (fieldOak = snowPlant(fadesEdgeOn(m, OAK_PAGE.edge))); // snow lies on it leaf by leaf, as its crown is lit as a dome; a spray seen along its edge is a streak against the sky
}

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
    {
      name: 'fieldOakModel', about: 'One of the farm\'s own oaks, near and far, about 7 m at a scale of 1: a stout grey-brown trunk, crooked limbs and an uneven dome of lobed leaves (handed out by `Scatter.oaks`)', takes: 'random, which shape, { leaf }',
      kinds: FIELD_OAKS.map((o) => o.name), sample: (kind = 'spreading'): THREE.Object3D => { const i = Math.max(0, FIELD_OAKS.findIndex((o) => o.name === kind)); return sampleMesh(fieldOakModel(fieldOakStream(i), i).near, fieldOakMaterial()); },
    },
    {
      name: 'fieldOakMaterial', about: 'Their one material, bark and leaves together', takes: 'nothing', sample: () => sampleMesh(fieldOakModel(fieldOakStream(2), 2).near, fieldOakMaterial()),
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
    fieldOakFrame: 'the farm\'s oaks\' stems, twigs and trunk as lines, each saying which bears it, for the model and its test',
    fieldOakStream: 'the random stream each of the farm\'s shapes grows from',
  },
};
