// The field landmarks (#815): one thing in each field that is its own and can be seen from its gate. Eight are built here from `layout.fieldLandmarks`
// (layout.js): the lone oak, the old gateposts, the dead elm, Far Field's pond and willows, the cast-iron roller, the lone ash, the alders along the
// brook and the big oaks. The line, the barn, the hut and rock and the pillar only have their place there (fieldLandmarks.js `BUILT_KINDS`).
//
// The kit at the top (`limb`, `grow`, `foliage`, `ivy`, `sticks`, `groundDisc`) is for any tree or worn patch the next items build: #683's veteran oak, #682's oak on the
// rise and #684's hawthorn start from it. A landmark is two things: the group named for its kind (a `SET_PIECE_NAMES` entry), which holds the small detail
// (ivy, sticks, worn ground, reeds, fallen limbs) and is drawn within `setPieceDistance`, and for a tree or the pond a `userData.body`, its trunk, boughs and
// crown or its water, which goes in the scene on its own and is drawn like the farm's other trees, so a tree stays in sight from the gate.

import * as THREE from 'three';
import { frostReeds } from './waterIceView.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { enableShadows } from './assets.ts';
import { tiledInstances } from './tiledInstances.ts';
import { worldBox } from './outbuildingProps.ts';
import { frondGeometry, matrixAt } from './hillProps.ts';
import { leafCrown, treeLeafMaterial, twigSprays, weepingWhips, type Twig } from './kits/nature.ts';
import { streamFor } from './propStreams.ts';
import { swayMaterials } from '../effects/windSway.ts';
import { wornEarthTexture } from './landmarkTextures.ts';
import { stoneTexture } from './kits/stone.ts';
import { gatePost, GRITSTONE_POST } from './kits/gates.ts';
import { barkTexture } from './neighbourTextures.ts';
import { rustTexture } from './quarryTextures.ts';
import { boltsMesh, boltCircle } from '../vehicle/detail/fixings.ts';
import { POND } from './fieldLandmarks.ts';
import type { BuildContext } from './buildContext.ts';
import type { FieldLandmarkPlan } from './layout.ts';

/** A segment of a tree's boughs: from `a` (radius r0) to `b` (radius r1). */
export interface BoughSeg { a: THREE.Vector3; b: THREE.Vector3; r0: number; r1: number }

/** Where a bough ends: the point, the way it was going and its radius there. */
export interface BoughTip { at: THREE.Vector3; dir: THREE.Vector3; r: number }

/** How `grow` grows a tree. */
export interface GrowOptions {
  base?: THREE.Vector3; dir?: THREE.Vector3; length?: number; lengths?: number[] | null; radius: number; taper?: number; levels: number;
  fork?: number; spread?: number; upward?: number; shrink?: number; snap?: number;
}

/** The textures the landmarks share. */
export interface LandmarkTextures {
  stone: THREE.Texture; iron: THREE.Texture; earth: THREE.Texture;
  bark: { oak: THREE.Texture, ash: THREE.Texture, elm: THREE.Texture, alder: THREE.Texture, willow: THREE.Texture };
}

/** What a landmark's builder reads of the props' context, and the textures kept on it once drawn. */
export type LandmarkContext = Pick<BuildContext, 'heights' | 'random' | 'physics' | 'RAPIER' | 'fixedBox'> & {
  anchors?: BuildContext['anchors'] | null, landmarkTextures?: LandmarkTextures,
};

/** A landmark's place in the layout (`layout.fieldLandmarks`). */
export type LandmarkSpot = FieldLandmarkPlan;

/** A field of a landmark's place that its builder can't do without: JavaScript threw reading it, and this throws the same. */
function need<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new TypeError(`A landmark has no ${what}`);
  return value;
}

const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const TAU = Math.PI * 2;

const std = (map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, ...extra });
/** The landmarks' textures, drawn the first time a landmark needs them and kept on the context. */
const texturesOf = (c: LandmarkContext): LandmarkTextures => (c.landmarkTextures ??= landmarkTextures(c.random));
const leafMaterial = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });

/**
 * Draws `n` from `random` and throws them away (#955). The crowns were clumps of icospheres dealt from the props' stream; their leaves are dealt
 * from streams of their own now, and these are the draws the clumps took, so every builder after a landmark deals what it always did.
 */
function keepDraws(random: () => number, n: number): void {
  for (let i = 0; i < n; i++) random();
}
/** What `foliage` drew for each clump of a crown: its size, its turn, its colour and its shade. */
const FOLIAGE_DRAWS = 4;
/** What the riverside willow's crown drew (riverProps.ts `willowGeometry` without its trunk): five for each of its 64 curtains. */
const WILLOW_CROWN_DRAWS = 64 * 5;
/** How far up a landmark tree leans in the wind as the farm's oaks do (windSway.ts): its bark and its leaves together, so a spray stays on its twig. */
const SWAY_HEIGHT = 8;

// ---- The kit ----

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

/** `d` turned `angle` away from itself round the way `az` points: a branch leaving its parent. */
function kick(d: THREE.Vector3, angle: number, az: number): THREE.Vector3 {
  const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? X : UP).normalize().applyAxisAngle(d, az);
  return d.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle)).normalize();
}

/**
 * A tree's boughs as segments { a, b, r0, r1 } and the points they end at: a trunk of `length` m and `radius`, forking `fork` ways, then two or three at each
 * of `levels` more, each shorter by `shrink`, leaning `upward` (0..1) towards the sky. `snap` of the branches stop short in a broken stub. `dir` is the
 * trunk's way (a lean). `lengths`, one for each level from the trunk down, sets how long each is outright (times a little give or take) in place of `length` and `shrink`.
 */
export function grow(
  random: () => number,
  { base = new THREE.Vector3(), dir = UP, length, lengths = null, radius, taper = 0.62, levels, fork = 3, spread = 0.5, upward = 0.3, shrink = 0.72, snap = 0 }: GrowOptions,
): { segs: BoughSeg[], tips: BoughTip[] } {
  const segs: BoughSeg[] = [];
  const tips: BoughTip[] = [];
  const walk = (a: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number): void => {
    const b = a.clone().addScaledVector(d, len);
    segs.push({ a, b, r0: r, r1: r * taper });
    if (depth >= levels) {
      tips.push({ at: b, dir: d, r: r * taper });
      return;
    }
    const n = depth === 0 ? fork : 2 + (random() < 0.35 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      if (depth >= 1 && random() < snap) {
        const stub = kick(d, spread * 1.3, random() * TAU);
        segs.push({ a: b, b: b.clone().addScaledVector(stub, len * (0.2 + random() * 0.25)), r0: r * taper * 0.7, r1: r * taper * 0.5 });
        continue;
      }
      const next = kick(d, spread * (0.6 + random() * 0.8), (i / n) * TAU + random() * 1.2).lerp(UP, upward).normalize();
      walk(b, next, (lengths ? lengths[depth + 1] ?? NaN : len * shrink) * (0.85 + random() * 0.3), r * taper * 0.85, depth + 1);
    }
  };
  walk(base, dir.clone().normalize(), lengths ? lengths[0] ?? NaN : length ?? NaN, radius, 0);
  return { segs, tips };
}

/** The segments of `grow` as one bark-textured geometry. */
export const bough = (segs: BoughSeg[], radial = 7): THREE.BufferGeometry => mergeGeometries(segs.map((s) => limb(s.a, s.b, s.r0, s.r1, radial)));

/** Colours a geometry with a base colour and a light-to-dark shading by how far up each point faces, so a clump of leaves is not one flat tone. */
function paint(geo: THREE.BufferGeometry, hex: THREE.ColorRepresentation, random: () => number, jitter = 0.12): THREE.BufferGeometry {
  const base = new THREE.Color(hex);
  const n = geo.getAttribute('position').count;
  const normal = geo.attributes.normal;
  const a = new Float32Array(n * 3);
  const shade = 1 + (random() - 0.5) * jitter * 2;
  for (let i = 0; i < n; i++) {
    const k = shade * (0.82 + 0.3 * (normal ? normal.getY(i) * 0.5 + 0.5 : 0.5));
    a[i * 3] = Math.min(1, base.r * k);
    a[i * 3 + 1] = Math.min(1, base.g * k);
    a[i * 3 + 2] = Math.min(1, base.b * k);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

/** Clumps of leaves at `centres` (Vector3s), `radius` m each give or take, flattened by `flat`, in `colours`: one shaded merged geometry. */
export function foliage(random: () => number, centres: THREE.Vector3[], radius: number, colours: string[], flat = 0.7, detail = 1): THREE.BufferGeometry {
  if (!centres.length) return new THREE.BufferGeometry();
  return mergeGeometries(centres.map((p) => {
    const g = new THREE.IcosahedronGeometry(radius * (0.7 + random() * 0.6), detail);
    g.scale(1.2, flat, 1.2);
    g.rotateY(random() * TAU);
    g.translate(p.x, p.y, p.z);
    return paint(g.index ? g.toNonIndexed() : g, colours[Math.floor(random() * colours.length)] ?? '', random);
  }));
}

/** Ivy up one side of a trunk between heights `y0` and `y1`: dark green clumps hugging it, round the way `side` points. `radius` is the trunk's, in metres, or a function of the height. */
export function ivy(random: () => number, radius: number | ((h: number) => number), y0: number, y1: number, side = 0): THREE.BufferGeometry {
  const clumps: THREE.Vector3[] = [];
  const n = Math.round((y1 - y0) * 9);
  const radiusAt = typeof radius === 'function' ? radius : (): number => radius;
  for (let i = 0; i < n; i++) {
    const a = side + (random() - 0.5) * 1.9;
    const y = y0 + (y1 - y0) * Math.pow(random(), 0.8);
    const r = radiusAt(y) * (1.02 + random() * 0.08);
    clumps.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return foliage(random, clumps, 0.17, ['#2f4a26', '#3b5a2c', '#27401f'], 0.6, 0);
}

/** Sticks lying on the ground over `spread` m: `n` of them, bark-textured, each tipped a little off the flat. */
export function sticks(random: () => number, n: number, spread: number, [shortest = NaN, longest = NaN]: number[] = [0.4, 1.3]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const yaw = random() * TAU;
    const len = shortest + random() * (longest - shortest);
    const r = 0.014 + random() * 0.026;
    const x = (random() - 0.5) * spread;
    const z = (random() - 0.5) * spread;
    const a = new THREE.Vector3(x, 0.05 + random() * 0.04, z);
    parts.push(limb(a, a.clone().add(new THREE.Vector3(Math.cos(yaw) * len, random() * 0.08, Math.sin(yaw) * len)), r, r * 0.7, 5));
  }
  return mergeGeometries(parts);
}

/**
 * A crown of leafy sprays (#1004): at each of `centres` three cards about `size` m across, crossed at random, with one half of the spray texture
 * (woodPlants.ts `sprayTexture`: `half` 0 the hawthorn's, 1 the ash's), each clump its own shade of green. Two triangles a card, in order, so the far
 * version can thin them (treeFar.ts `thinCards`); the normals face up, so a crown is lit as a whole and not card by card.
 */
export function crownCards(random: () => number, centres: THREE.Vector3[], size: number, half = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  const [u0, u1] = half ? [0.505, 0.995] : [0.03, 0.495];
  for (const p of centres) {
    const shade = 0.92 + random() * 0.3;
    const s = size * (0.75 + random() * 0.5);
    for (let k = 0; k < 3; k++) {
      const yaw = random() * TAU;
      const tilt = (random() - 0.5) * 1.2;
      const ax = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(s / 2);
      const up = new THREE.Vector3(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).multiplyScalar(s / 2);
      const c = [p.clone().sub(ax).sub(up), p.clone().add(ax).sub(up), p.clone().add(ax).add(up), p.clone().sub(ax).add(up)];
      const q: Array<[number, number]> = [[u0, 0], [u1, 0], [u1, 1], [u0, 1]];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const corner = c[i] ?? new THREE.Vector3(NaN, NaN, NaN);
        pos.push(corner.x, corner.y, corner.z);
        uv.push(...(q[i] ?? []));
        colors.push(shade, shade, shade * 0.95);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geo;
}

/**
 * A field hawthorn for a tree line or scrub (#1004), about `height` m tall and as wide: two or three crooked stems from the foot, forking into a tangle
 * of branches, a rounded crown of leafy sprays right down to the ground on its outside, with red haws in it. A group of one mesh, `hawthornCrown`, in
 * `cards` (the spray texture's material; the stems, a hand's width and mostly inside the crown, take its bark patch), its foot at the origin, for
 * scatter.ts to place with the farm's trees.
 */
export function hawthornModel(random: () => number, cards: THREE.Material, { height = 5 }: { height?: number } = {}): THREE.Group {
  const k = height / 5;
  const segs: BoughSeg[] = [];
  const centres: THREE.Vector3[] = [];
  const stems = 2 + Math.floor(random() * 2);
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * TAU + random();
    const dir = kick(UP, 0.25 + random() * 0.2, a);
    const grown = grow(random, { base: new THREE.Vector3(Math.cos(a) * 0.12, -0.1, Math.sin(a) * 0.12), dir, length: 1.8 * k, radius: 0.1 * k, taper: 0.68, levels: 2, fork: 2, spread: 0.85, upward: 0.2, shrink: 0.8, snap: 0.12 });
    segs.push(...grown.segs);
    for (const t of grown.tips) centres.push(t.at.clone().addScaledVector(t.dir, -0.3 * k));
  }
  // The crown comes down the outside of the bush, so add clumps low round its edge and through its middle as well as at the tips.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + random() * 0.5;
    const r = (i % 3 ? 1.5 : 0.7) * k;
    centres.push(new THREE.Vector3(Math.cos(a) * r, (0.8 + random() * 1.6) * k, Math.sin(a) * r));
  }
  // One mesh in the sprays' material, so a tile of hawthorns is one draw: the stems on the texture's bark patch, the crown's cards after them
  // (`userData.solid` says how many triangles the stems are, for the far version: treeFar.ts `farSprayTree`).
  const bark = paint(bough(segs, 4).toNonIndexed(), '#ddd2c4', random, 0.2);
  const uv = bark.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.012, 0.98);
  const geo = mergeGeometries([bark, crownCards(random, centres, 1.6 * k, 0)]);
  geo.userData.solid = bark.getAttribute('position').count / 3;
  const mesh = new THREE.Mesh(geo, cards);
  mesh.name = 'hawthornCrown';
  const group = new THREE.Group();
  group.name = 'hawthorn';
  group.add(mesh);
  return group;
}

/**
 * An ash standard for a hedge or tree line (#1004), about 14 m tall: a straight pale trunk clear for five metres, a flare at its foot, limbs curving up
 * into a tall open crown with its leaves in airy sprays at the ends, and bunches of keys. A group of `ashBark` (textured with `barkMap`) and `ashLeaves`
 * (`cards`, the spray texture's material).
 */
export function ashStandardModel(random: () => number, barkMap: THREE.Texture, cards: THREE.Material): THREE.Group {
  const { segs, tips } = grow(random, { length: 5.2, radius: 0.36, taper: 0.72, levels: 3, fork: 4, spread: 0.55, upward: 0.35, shrink: 0.74 });
  const parts = [bough(segs, 6), limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.9, 0), 0.44, 0.33, 7)];
  const bark = new THREE.Mesh(mergeGeometries(parts), std(barkMap));
  bark.name = 'ashBark';
  const centres = segs.filter((sg) => sg.b.y > 6).map((sg) => sg.b.clone().add(new THREE.Vector3((random() - 0.5) * 0.8, (random() - 0.2) * 0.6, (random() - 0.5) * 0.8)));
  for (const t of tips) centres.push(t.at.clone().add(new THREE.Vector3((random() - 0.5) * 0.6, -0.4, (random() - 0.5) * 0.6)));
  const leaves = new THREE.Mesh(crownCards(random, centres, 2.2, 1), cards);
  leaves.name = 'ashLeaves';
  const group = new THREE.Group();
  group.name = 'ash';
  group.add(bark, leaves);
  return group;
}

/**
 * A dead tree, long dead and standing (#1004): a trunk `height` m tall, leaning `lean` (radians, towards +x), that forks into bare limbs which fork again,
 * a share of them snapped off short; the bole flared at its foot with roots reaching out into the ground, and a limb fallen and lying by it. One
 * bark-textured geometry (for the bleached elm bark), its foot at the origin. For the pit's rim, and any dead tree a field or a hedge has.
 */
export function deadTreeGeometry(random: () => number, { height = 5, radius = 0.24, lean = 0 }: { height?: number, radius?: number, lean?: number } = {}): THREE.BufferGeometry {
  const dir = new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0);
  const trunk = height * 0.48;
  const { segs } = grow(random, { dir, length: trunk, radius, taper: 0.66, levels: 3, fork: 3, spread: 0.6, upward: 0.2, shrink: 0.7, snap: 0.35 });
  const parts = [bough(segs, 7)];
  parts.push(limb(new THREE.Vector3(0, -0.25, 0), dir.clone().multiplyScalar(0.7), radius * 1.45, radius * 0.95, 8)); // the flare
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + random() * 0.8;
    const out = 0.7 + random() * 0.5;
    parts.push(limb(new THREE.Vector3(Math.cos(a) * radius * 0.6, 0.25, Math.sin(a) * radius * 0.6), new THREE.Vector3(Math.cos(a) * out, -0.18, Math.sin(a) * out), radius * 0.5, radius * 0.12, 5));
  }
  // A limb that came down, lying by the foot with a stub of a branch on it.
  const a = random() * TAU;
  const len = height * (0.3 + random() * 0.15);
  const p0 = new THREE.Vector3(Math.cos(a) * 0.9, 0.06, Math.sin(a) * 0.9);
  const p1 = p0.clone().add(new THREE.Vector3(Math.cos(a + 0.4) * len, 0.04, Math.sin(a + 0.4) * len));
  parts.push(limb(p0, p1, radius * 0.38, radius * 0.22, 6));
  const mid = p0.clone().lerp(p1, 0.55);
  parts.push(limb(mid, mid.clone().add(new THREE.Vector3(Math.cos(a + 1.6) * 0.6, 0.25, Math.sin(a + 1.6) * 0.6)), radius * 0.16, radius * 0.08, 5));
  return mergeGeometries(parts);
}

/**
 * A thin patch of `map` laid over the ground at (x, z), following it: an ellipse `rx` by `rz` m in rings of vertices each at the ground's height there
 * (so it never sinks into a slope or floats over a dip), a few millimetres above it, fading to nothing at its rim by the map's own alpha. The mesh is
 * positioned at `origin` ({ x, y, z }), so it goes in a group at the world's origin, never one that is itself placed at the spot.
 */
export function groundDisc(
  heights: { heightAt(x: number, z: number): number }, origin: { x: number, y: number, z: number }, rx: number, rz: number, map: THREE.Texture,
  { rings = 4, segs = 24, lift = 0.025 }: { rings?: number, segs?: number, lift?: number } = {},
): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  pos.push(0, heights.heightAt(origin.x, origin.z) - origin.y + lift, 0);
  uv.push(0.5, 0.5);
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * TAU;
      const k = r / rings;
      const x = Math.cos(a) * rx * k;
      const z = Math.sin(a) * rz * k;
      pos.push(x, heights.heightAt(origin.x + x, origin.z + z) - origin.y + lift, z);
      uv.push(0.5 + Math.cos(a) * 0.5 * k, 0.5 + Math.sin(a) * 0.5 * k);
    }
  }
  for (let s = 0; s < segs; s++) index.push(0, 1 + ((s + 1) % segs), 1 + s);
  for (let r = 1; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = 1 + (r - 1) * segs + s;
      const b = 1 + (r - 1) * segs + ((s + 1) % segs);
      index.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(origin.x, origin.y, origin.z);
  mesh.receiveShadow = true;
  mesh.userData.noShadow = true;
  return mesh;
}

/** A trunk collider like the oaks' (hillProps.ts `buildMeadowTrees`): a cylinder you cannot ride through, and a post the winch can hook. */
function trunk(c: Pick<LandmarkContext, 'physics' | 'RAPIER' | 'anchors'>, x: number, y: number, z: number, r: number, h: number): void {
  c.physics.createCollider(c.RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2, z));
  c.anchors?.push({ x, y, z, r });
}

/** Shadows on for everything in a landmark but its ground patches, the water and the duckweed, which lie flat on the ground. */
function finish(group: THREE.Object3D): void {
  enableShadows(group);
  group.traverse((o) => {
    if (o.userData.noShadow) o.castShadow = false;
  });
}


const mesh = (geo: THREE.BufferGeometry, material: THREE.Material, name?: string): THREE.Mesh => {
  const m = new THREE.Mesh(geo, material);
  if (name) m.name = name;
  return m;
};

/** A child group of `parent` standing on the ground at (x, z), turned `yaw`, for local parts. */
function standing(parent: THREE.Object3D, c: Pick<LandmarkContext, 'heights'>, x: number, z: number, yaw = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, c.heights.heightAt(x, z), z);
  g.rotation.y = yaw;
  parent.add(g);
  return g;
}

/** A landmark's group (named for its kind, within `setPieceDistance`) and the body that is always drawn beside it: both stand on the ground at (x, z), turned `yaw`. */
function placed(group: THREE.Object3D, body: THREE.Object3D, c: Pick<LandmarkContext, 'heights'>, x: number, z: number, yaw = 0): { detail: THREE.Group, bark: THREE.Group } {
  return { detail: standing(group, c, x, z, yaw), bark: standing(body, c, x, z, yaw) };
}

// ---- Branches that bend (#955) ----

/** The way a heading `az` round the sky and `e` up from level points. */
const heading = (az: number, e: number): THREE.Vector3 => new THREE.Vector3(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e));

/**
 * A branch's line: `n` steps from `from`, `len` in all, its heading turning from `e0` above level to `e1` and round from `az` by `wander` as it goes,
 * so a limb rises off the trunk and levels or droops towards its end rather than running straight.
 */
function arc(from: THREE.Vector3, az: number, e0: number, e1: number, len: number, n: number, wander = 0): THREE.Vector3[] {
  const pts = [from.clone()];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    pts.push((pts[i] ?? from).clone().addScaledVector(heading(az + wander * t, e0 + (e1 - e0) * t), len / n));
  }
  return pts;
}

/** The point `f` (0..1) along a branch's line, and the way the line runs there. */
function along(pts: THREE.Vector3[], f: number): { at: THREE.Vector3, dir: THREE.Vector3 } {
  const k = Math.min(pts.length - 1.001, Math.max(0, f * (pts.length - 1)));
  const i = Math.floor(k);
  const a = pts[i] ?? new THREE.Vector3();
  const b = pts[i + 1] ?? a;
  return { at: a.clone().lerp(b, k - i), dir: b.clone().sub(a).normalize() };
}

/** A branch along its line as open limb pieces, tapering from `r0` at its foot to `r1` at its end. */
function curved(pts: THREE.Vector3[], r0: number, r1: number, radial: number): THREE.BufferGeometry[] {
  const n = pts.length - 1;
  return pts.slice(1).map((b, i) => limb(pts[i] ?? b, b, r0 + ((r1 - r0) * i) / n, r0 + ((r1 - r0) * (i + 1)) / n, radial, true, (i % 2) * Math.PI / radial));
}

/** A branch as the oak and the willow grow it: its line, the radius at its foot, and whether it is dead (no twigs or leaves). */
interface Branch { pts: THREE.Vector3[]; r: number; dead: boolean }

/** A twig off a branch at `at`, running on `dir` mostly, out of the crown about `mid` and a little up, `len` long. */
function twigFrom(random: () => number, at: THREE.Vector3, dir: THREE.Vector3, mid: THREE.Vector3, len: number): Twig {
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
 * (a stag-headed pollard): no twigs on them, and each runs on up bare and forks, standing over the leaves. Draws from `random` only.
 */
function oakFrame(random: () => number, s: number, bole: number, top: number, stag: boolean): { parts: THREE.BufferGeometry[], twigs: Twig[] } {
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
        twigs.push(twigFrom(random, at, dir.clone().setY(-0.3).normalize(), mid, (0.9 + random() * 0.5) * s));
      }
    }
  }
  for (let i = 0; i < OAK_SHOOTS; i++) {
    const y = 1 - (i + 0.5) / OAK_SHOOTS * 1.6; // from the top of the sphere down to well below its middle, so the mass comes down the sides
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
  for (const t of twigs) parts.push(limb(t.a, t.b, 0.03 * s, 0.008 * s, 3, true));
  return { parts, twigs };
}

/**
 * A weeping willow's frame (#955, the third build, from photographs: a short trunk and from the top of it many limbs rising steeply, arching out
 * and over and down, so the crown is a mound of their arches, wider than it is tall; branches off each arching over the same way, and whips from
 * along all of them): the bark and where each whip leaves its branch, with the way out of the crown there. `foot` and `top` are the trunk's ends
 * and `r` its radius at the top, `toward` the way the tree leans. Draws from `random` only.
 */
function willowFrame(
  random: () => number, foot: THREE.Vector3, top: THREE.Vector3, r: number, toward: number,
): { parts: THREE.BufferGeometry[], starts: Array<{ at: THREE.Vector3, out: THREE.Vector3 }> } {
  const parts: THREE.BufferGeometry[] = [];
  const branches: Branch[] = [];
  for (let i = 0; i < WILLOW_LIMBS; i++) {
    const az = toward + (i / WILLOW_LIMBS) * TAU + (random() - 0.5) * 0.4;
    // From inside the trunk's top, round its edge, so the limbs grow out of it rather than all from one point on it.
    const from = foot.clone().lerp(top, 0.82 + random() * 0.18).add(new THREE.Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(r * 0.4));
    const pts = arc(from, az, 1.05 + random() * 0.2, -0.75 + random() * 0.2, 5.6 + random() * 1.6, 6, (random() - 0.5) * 0.4);
    branches.push({ pts, r: r * 0.34, dead: false });
    for (const f of [0.4, 0.65]) {
      const { at, dir } = along(pts, f);
      const side = Math.atan2(dir.z, dir.x) + (f < 0.5 ? 1 : -1) * (0.5 + random() * 0.4);
      branches.push({ pts: arc(at, side, 0.5, -0.9, 2.0 + random() * 1.0, 3, (random() - 0.5) * 0.4), r: r * 0.18, dead: false });
    }
  }
  // And a few shorter ones rising almost straight from the middle before they bow over, so the top of the mound is whips too, with no notch over
  // the trunk between the great limbs' arches.
  for (let i = 0; i < 5; i++) {
    const az = toward + (i / 5) * TAU + 0.5 + random() * 0.4;
    const from = foot.clone().lerp(top, 0.95).add(new THREE.Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(r * 0.2));
    branches.push({ pts: arc(from, az, 1.4, -0.5 + random() * 0.2, 3.6 + random() * 1.0, 4, (random() - 0.5) * 0.3), r: r * 0.32, dead: false });
  }
  const starts: Array<{ at: THREE.Vector3, out: THREE.Vector3 }> = [];
  for (const b of branches) {
    const big = b.r > r * 0.3;
    parts.push(...curved(b.pts, b.r, 0.03, big ? 5 : 3));
    const len = b.pts.reduce((sum, p, k) => sum + (k ? p.distanceTo(b.pts[k - 1] ?? p) : 0), 0);
    const from = 0.1;
    const count = Math.floor((len * (1 - from)) / WHIP_EVERY);
    for (let k = 0; k <= count; k++) {
      const { at, dir } = along(b.pts, from + ((1 - from) * k) / Math.max(1, count));
      if (starts.some((o) => o.at.distanceTo(at) < WHIP_EVERY * 0.6)) continue; // where a branch leaves its limb, one whip, not two in one place
      const out = at.clone().sub(top).setY(0).addScaledVector(dir.setY(0), 0.5);
      starts.push({ at, out: out.lengthSq() > 1e-6 ? out.normalize() : new THREE.Vector3(1, 0, 0) });
    }
  }
  return { parts, starts };
}

// ---- Oaks ----

/** How many leaf sprays an oak's crown has (#955), each two triangles: a dense dome inside the 6,000 triangles a tree may cost with its boughs. */
const OAK_CARDS = 1050;
/** How many shoots reach from an oak's branches out to its crown's shell, each with two twigs on its end. */
const OAK_SHOOTS = 64;
/** And the ash's (its sprays bend, four triangles each, and its crown is open) and an alder's. */
const ASH_CARDS = 680;
const ALDER_CARDS = 420;
/** How wide a willow's whip is with its leaves, at the top (it comes to a point at its end), and how far apart along a branch they leave it. */
const WHIP_WIDTH = 0.45;
const WHIP_EVERY = 0.27;
/** How many great limbs arch out of a willow's trunk. */
const WILLOW_LIMBS = 9;

/**
 * A field oak at (x, z) `s` times a big oak's size (a bole 1.1 m across, a domed crown about 20 m across and 12 m high at 1): a short bole dividing
 * into great limbs that sweep out and droop, branches and twigs off them with the leaves on the twigs (`oakFrame`, `twigSprays`), a burr, ivy up one
 * side, a worn ring of earth, and a limb that came down in a gale lying under it. `hollow` cuts a hollow in the bole. The trunk is a collider the
 * winch can hook. The crown and its wood come from `leaves`, the oak's own stream.
 */
function fieldOak(
  c: LandmarkContext, group: THREE.Group, body: THREE.Group, x: number, z: number, s: number, leaves: () => number,
  { hollow = false, ivySide = 0, name = 'fieldOak', pollard = null }: {
    hollow?: boolean, ivySide?: number, name?: string, pollard?: { limbYaw: number, limbHeight: number, limbLength: number } | null,
  } = {},
): void {
  const { heights, random } = c;
  const T = texturesOf(c);
  const y = heights.heightAt(x, z);
  const { detail, bark } = placed(group, body, c, x, z);
  bark.name = name; // so a shot can be framed on one oak
  const R = 0.55 * s;
  const taper = 0.78;
  const bole = 2.8 * s;
  // The first build's boughs (#815), drawn and thrown away but for the bole, so the bole stands as it did and everything after is dealt as before.
  const { segs, tips } = grow(random, { lengths: [bole, 4.6 * s, 4.0 * s, 3.0 * s], radius: R, taper, levels: 3, fork: 5, spread: 1.0, upward: 0.1, snap: 0.07 });
  const radiusAt = (h: number): number => R * (1 - (1 - taper) * Math.min(1, h / bole));
  const foot = segs[0];
  const parts = foot ? [limb(foot.a, foot.b, foot.r0, foot.r1, 8)] : [];
  parts.push(limb(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(0, 0.9 * s, 0), R * 1.45, radiusAt(0.9 * s), 10)); // the flare at the foot
  // A burr on the bole, on the side away from the ivy.
  const away = ivySide + Math.PI;
  const burr = new THREE.SphereGeometry(0.3 * s, 8, 6);
  burr.scale(1, 1.3, 1);
  parts.push(burr.translate(Math.cos(away + 0.9) * radiusAt(1.5 * s) * 0.95, 1.5 * s, Math.sin(away + 0.9) * radiusAt(1.5 * s) * 0.95));
  // The first build's dead tips and leaf clumps, drawn as they were and thrown away, for the same reason.
  const topY = Math.max(...tips.map((t) => t.at.y));
  const dead = tips.filter((t) => (pollard ? t.at.y > topY * 0.8 || random() < 0.1 : random() < 0.14));
  const live = tips.filter((t) => !dead.includes(t)).map((t) => t.at);
  const oldAlong = segs.filter((sg) => sg.b.y > bole + 0.5 && !(pollard && sg.b.y > topY * 0.8)).map((sg) => sg.b);
  let clumps = [...live, ...oldAlong].length;
  keepDraws(random, 3 * clumps);
  // The crown (#955, the second build): great limbs, branches and twigs grown from the oak's own stream, the leaves on the twigs.
  const frame = oakFrame(leaves, s, bole, R * taper, !!pollard);
  parts.push(...frame.parts);
  const twigs = frame.twigs;
  if (pollard) {
    // The long low limb, level out over the water at about 3 m: it thickens into the bole, droops a little at its end and carries twigs with leaves.
    const dir = new THREE.Vector3(Math.cos(pollard.limbYaw), 0, Math.sin(pollard.limbYaw));
    const root = dir.clone().multiplyScalar(R * 0.5).setY(pollard.limbHeight);
    const mid = root.clone().addScaledVector(dir, pollard.limbLength * 0.55).setY(pollard.limbHeight + 0.35);
    const end = root.clone().addScaledVector(dir, pollard.limbLength).setY(pollard.limbHeight + 0.05);
    const across = new THREE.Vector3(-dir.z, 0, dir.x);
    parts.push(limb(root, mid, 0.3, 0.2, 8), limb(mid, end, 0.2, 0.09, 7));
    parts.push(limb(root.clone().addScaledVector(dir, -0.1).setY(pollard.limbHeight - 0.5), root.clone().addScaledVector(dir, 1.2).setY(pollard.limbHeight + 0.1), R * 0.5, 0.26, 8)); // the collar under it
    parts.push(limb(mid, mid.clone().addScaledVector(across, 1.6).setY(mid.y + 1.3), 0.09, 0.04, 5)); // a side shoot
    parts.push(limb(mid.clone().lerp(end, 0.5), mid.clone().lerp(end, 0.5).addScaledVector(across, -1.2).setY(mid.y + 0.5), 0.07, 0.03, 5));
    keepDraws(random, 2 * 4);
    clumps += 4;
    // Twigs up off the limb's outer half, never down into the swing's way.
    for (const f of [0.35, 0.5, 0.65, 0.8, 0.9, 1]) {
      for (const turn of [-1, 1]) {
        const at = mid.clone().lerp(end, f);
        const t = twigFrom(leaves, at, dir.clone().addScaledVector(across, turn * 0.8).add(new THREE.Vector3(0, 0.7, 0)).normalize(), at.clone().addScaledVector(dir, -1), (0.9 + leaves() * 0.5) * s);
        twigs.push(t);
        parts.push(limb(t.a, t.b, 0.03 * s, 0.008 * s, 3, true));
      }
    }
    group.userData.swing = new THREE.Vector3(x, 0, z).addScaledVector(dir, pollard.limbLength * 0.8).setY(heights.heightAt(x + dir.x * pollard.limbLength * 0.8, z + dir.z * pollard.limbLength * 0.8) + pollard.limbHeight + 0.2);
  }
  bark.add(mesh(mergeGeometries(parts), std(T.bark.oak), 'oakBark'));
  keepDraws(random, FOLIAGE_DRAWS * clumps);
  bark.add(mesh(twigSprays(leaves, 'oak', twigs, { cards: OAK_CARDS, size: s }), treeLeafMaterial('oak'), 'oakLeaves'));
  swayMaterials(bark, 'tree', SWAY_HEIGHT);
  detail.add(mesh(ivy(random, radiusAt, 0.2, 2.4 * s, ivySide), leafMaterial(), 'oakIvy'));
  if (hollow) {
    const cave = new THREE.SphereGeometry(0.22 * s, 10, 6);
    cave.scale(0.55, 1.5, 0.9);
    cave.rotateY(-away);
    cave.translate(Math.cos(away) * radiusAt(0.9 * s) * 1.0, 0.9 * s, Math.sin(away) * radiusAt(0.9 * s) * 1.0);
    detail.add(mesh(cave, new THREE.MeshStandardMaterial({ color: 0x120d08, roughness: 1 }), 'hollow'));
  }
  group.add(groundDisc(heights, detail.position, 6.5 * s, 6.5 * s, T.earth));
  // The limb that came down, with sticks round it.
  const yaw = pollard ? pollard.limbYaw + Math.PI + (random() - 0.5) * 1.2 : random() * TAU; // a pollard's lies on the land side, never in the water
  const from = new THREE.Vector3(Math.cos(yaw) * R * 2.4, 0.12, Math.sin(yaw) * R * 2.4);
  const to = from.clone().add(new THREE.Vector3(Math.cos(yaw + 0.3) * 4.2 * s, 0.05, Math.sin(yaw + 0.3) * 4.2 * s));
  const side = (dy: number, dx: number, dz: number, r0: number): THREE.BufferGeometry => limb(from.clone().lerp(to, 0.3).add(new THREE.Vector3(0, 0.1, 0)), from.clone().lerp(to, 0.3).add(new THREE.Vector3(dx, dy, dz)), r0, r0 * 0.4, 6);
  const fallen = mergeGeometries([limb(from, to, 0.24, 0.1, 8), side(0.7, 0.3, 0.9, 0.09), side(0.55, -0.4, -0.8, 0.08), side(0.5, 0.2, 0.7, 0.07)]);
  detail.add(mesh(fallen, std(T.bark.oak), 'fallenLimb'));
  detail.add(mesh(sticks(random, 14, 6 * s), std(T.bark.oak), 'oakSticks'));
  trunk(c, x, y, z, R * 1.05, 6 * s);
}

/** North Field's lone oak, a big one in mid-field with the ring of bare earth stock have made sheltering under it. */
export function buildLoneOak(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const group = new THREE.Group();
  group.name = 'loneOak';
  const body = new THREE.Group();
  group.userData.body = body;
  const [ox = NaN, oz = NaN] = need(spot.at, 'place');
  fieldOak(c, group, body, ox, oz, 1, streamFor('loneOakLeaves'), { ivySide: 0.8 });
  finish(group);
  finish(body);
  return group;
}

/**
 * Hollow Wood's veteran oak (#683): a field oak with a hollow in its bole, in the glade north of the pond, so one tree stands over the wood from the gate.
 * Its crown is about 20 m across and 12 m high, more than twice the size of the wood's oaks (4 to 8 m across), and the ground beneath it is bare.
 */
export function buildVeteranOak(c: LandmarkContext, spot: Pick<LandmarkSpot, 'at'>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'veteranOak';
  const body = new THREE.Group();
  group.userData.body = body;
  const [ox = NaN, oz = NaN] = need(spot.at, 'place');
  fieldOak(c, group, body, ox, oz, 1, streamFor('veteranOakLeaves'), { hollow: true, ivySide: 2.4, name: 'veteranOak' });
  finish(group);
  finish(body);
  return group;
}

/**
 * The Wet Meadow's veteran oak (#881): a stag-headed pollard on the pond's west bank, a quarter taller than the meadow's oaks (about 18 m), its bole 1.4 m
 * across with a hollow and ivy, bare grey dead tips above a green crown, and a long limb 6.5 m out level over the water at about 3 m. The limb is the
 * one the rope swing hangs from (#147): `userData.swing` is the point on it, and the bank under it is left bare. `spot.limbYaw` is the way it points.
 */
export function buildPollardOak(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const group = new THREE.Group();
  group.name = 'pollardOak';
  const body = new THREE.Group();
  group.userData.body = body;
  const [ox = NaN, oz = NaN] = need(spot.at, 'place');
  fieldOak(c, group, body, ox, oz, 1.28, streamFor('pollardOakLeaves'), { hollow: true, ivySide: 2.0, name: 'pollardOak', pollard: { limbYaw: spot.limbYaw ?? NaN, limbHeight: 3, limbLength: 6.5 } });
  finish(group);
  finish(body);
  return group;
}

/** Brook Meadow's big old oaks: four, a little smaller and bigger than each other, one with a hollow in its bole, bare ground and a fallen limb under each. */
export function buildBigOaks(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const group = new THREE.Group();
  group.name = 'bigOaks';
  const body = new THREE.Group();
  group.userData.body = body;
  const leaves = streamFor('bigOaksLeaves');
  need(spot.trees, 'trees').forEach(([x = NaN, z = NaN], i) => fieldOak(c, group, body, x, z, [1.15, 1.0, 1.25, 1.1][i % 4] ?? NaN, leaves, { hollow: i === 1, ivySide: i * 1.7, name: 'bigOak' }));
  finish(group);
  finish(body);
  return group;
}

// ---- The lone ash ----

/** Hay Meadow's lone ash: a tall open crown of upward-curving limbs on a straight pale trunk, leaves only at the ends. */
export function buildLoneAsh(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'loneAsh';
  const body = new THREE.Group();
  group.userData.body = body;
  const [x = NaN, z = NaN] = need(spot.at, 'place');
  const y = heights.heightAt(x, z);
  const { detail, bark } = placed(group, body, c, x, z);
  const { segs, tips } = grow(random, { length: 4.2, radius: 0.46, taper: 0.72, levels: 3, fork: 5, spread: 0.62, upward: 0.3, shrink: 0.8 });
  bark.add(mesh(bough(segs), std(texturesOf(c).bark.ash), 'ashBark'));
  // The flare where the trunk meets the ground, and the root buttresses.
  bark.add(mesh(limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.8, 0), 0.52, 0.37, 8), std(texturesOf(c).bark.ash), 'ashFoot'));
  // Leaves: airy sprays of compound leaves at the ends of the limbs, so the sky shows through, each with its bunch of keys (the atlas's ash spray, #848).
  const centres = segs.filter((sg) => sg.b.y > 5.2).map((sg) => sg.b.clone().add(new THREE.Vector3((random() - 0.5) * 0.8, (random() - 0.2) * 0.6, (random() - 0.5) * 0.8)));
  keepDraws(random, FOLIAGE_DRAWS * centres.length);
  const keys = tips.map((t) => t.at.clone().add(new THREE.Vector3((random() - 0.5) * 0.8, -0.5, (random() - 0.5) * 0.8))); // where the keys hung, still drawn
  keepDraws(random, FOLIAGE_DRAWS * keys.length);
  const leaves = streamFor('loneAshLeaves');
  const clumps = [...centres.map((at) => ({ at, r: 1.0 + leaves() * 0.4 })), ...tips.map((t) => ({ at: t.at.clone(), r: 0.9 + leaves() * 0.3 }))];
  bark.add(mesh(leafCrown(leaves, 'ash', clumps, { cards: ASH_CARDS, flat: 0.7 }), treeLeafMaterial('ash'), 'ashLeaves'));
  swayMaterials(bark, 'tree', SWAY_HEIGHT);
  group.add(groundDisc(heights, detail.position, 4.2, 4.2, texturesOf(c).earth));
  detail.add(mesh(sticks(random, 10, 6, [0.3, 1.0]), std(texturesOf(c).bark.ash), 'ashTwigs'));
  trunk(c, x, y, z, 0.38, 5);
  finish(group);
  finish(body);
  return group;
}

// ---- The dead elm ----

/** Long Piece's dead elm: a grey barkless trunk and a bleached forked crown of bare limbs, snapped stubs, ivy the only green and a hole in the bole. */
export function buildDeadElm(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'deadElm';
  const body = new THREE.Group();
  group.userData.body = body;
  const [x = NaN, z = NaN] = need(spot.at, 'place');
  const y = heights.heightAt(x, z);
  const { detail, bark } = placed(group, body, c, x, z);
  const R = 0.5;
  const taper = 0.7;
  const trunkLength = 4.8;
  const { segs } = grow(random, { dir: new THREE.Vector3(0.05, 1, 0.03), length: trunkLength, radius: R, taper, levels: 4, fork: 4, spread: 0.62, upward: 0.25, shrink: 0.74, snap: 0.3 });
  const radiusAt = (h: number): number => R * (1 - (1 - taper) * Math.min(1, h / trunkLength));
  bark.add(mesh(bough(segs, 8), std(texturesOf(c).bark.elm), 'elmBark'));
  bark.add(mesh(limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0, 0.9, 0), 0.62, radiusAt(0.9), 8), std(texturesOf(c).bark.elm), 'elmFoot'));
  // A hanging limb, snapped and held by a strip of bark.
  const hangFrom = segs.find((sg) => sg.a.y > 5 && sg.a.y < 8)?.b ?? new THREE.Vector3(0, 7, 0);
  bark.add(mesh(limb(hangFrom, hangFrom.clone().add(new THREE.Vector3(0.9, -1.8, 0.3)), 0.07, 0.04, 6), std(texturesOf(c).bark.elm), 'elmHanging'));
  // Ivy up the lower trunk on one side, the only green on it, and a dark hole where a limb rotted out.
  detail.add(mesh(ivy(random, radiusAt, 0.3, 4.2, 0.6), leafMaterial(), 'elmIvy'));
  const hole = new THREE.SphereGeometry(0.2, 10, 6);
  hole.scale(0.5, 1.4, 0.9);
  hole.rotateY(-(Math.PI + 0.9));
  hole.translate(Math.cos(Math.PI + 0.9) * radiusAt(2.4), 2.4, Math.sin(Math.PI + 0.9) * radiusAt(2.4));
  detail.add(mesh(hole, new THREE.MeshStandardMaterial({ color: 0x100c08, roughness: 1 }), 'elmHole'));
  detail.add(mesh(sticks(random, 18, 5, [0.4, 1.6]), std(texturesOf(c).bark.elm), 'elmSticks'));
  trunk(c, x, y, z, 0.5, 5);
  finish(group);
  finish(body);
  return group;
}

// ---- Alders along the brook ----

/** Low Ley's alders: a line along the brook, each with two or three stems from the base, dark rounded crowns and cones, roots into the water. */
export function buildAlders(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'brookAlders';
  const body = new THREE.Group();
  group.userData.body = body;
  const barkMat = std(texturesOf(c).bark.alder);
  const trees = need(spot.trees, 'trees');
  const leaves = streamFor('brookAlderLeaves');
  trees.forEach(([x = NaN, z = NaN], i) => {
    const y = heights.heightAt(x, z);
    const turn = random() * TAU;
    const { detail, bark } = placed(group, body, c, x, z, turn);
    bark.name = i === Math.floor(trees.length / 2) ? 'brookAlder' : 'alder'; // the middle one is the spot `at` names
    const stems = 2 + (i % 2);
    const segs: BoughSeg[] = [];
    const centres: THREE.Vector3[] = [];
    const cones: THREE.Vector3[] = [];
    for (let k = 0; k < stems; k++) {
      const a = (k / stems) * TAU + random();
      const base = new THREE.Vector3(Math.cos(a) * 0.28, -0.1, Math.sin(a) * 0.28);
      const dir = kick(UP, 0.18 + random() * 0.2, a);
      const grown = grow(random, { base, dir, length: 2.6 + random() * 0.8, radius: 0.18, taper: 0.68, levels: 2, fork: 1, spread: 0.55, upward: 0.4, shrink: 0.75 });
      segs.push(...grown.segs);
      for (const t of grown.tips) {
        centres.push(t.at.clone(), t.at.clone().addScaledVector(t.dir, -0.7));
        if (random() < 0.7) cones.push(t.at.clone().add(new THREE.Vector3((random() - 0.5) * 0.8, -0.3 - random() * 0.4, (random() - 0.5) * 0.8)));
      }
    }
    bark.add(mesh(bough(segs), barkMat, 'alderBark'));
    // A dense dark crown of round notched leaves with the cones hanging among them (the atlas's alder spray, #955) where the clumps of icospheres were.
    keepDraws(random, FOLIAGE_DRAWS * (centres.length + cones.length));
    const clumps = centres.map((at) => ({ at, r: 1.05 * (0.85 + leaves() * 0.3) }));
    bark.add(mesh(leafCrown(leaves, 'alder', clumps, { cards: ALDER_CARDS, flat: 0.85 }), treeLeafMaterial('alder'), 'alderLeaves'));
    swayMaterials(bark, 'tree', SWAY_HEIGHT);
    // The roots reach out and down at the foot of the bank.
    const roots = [0, 1, 2].map((r) => {
      const a = i * 0.9 + r * 2.1;
      return limb(new THREE.Vector3(Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3), new THREE.Vector3(Math.cos(a) * 1.0, -0.25, Math.sin(a) * 1.0), 0.09, 0.04, 6);
    });
    detail.add(mesh(mergeGeometries(roots), barkMat, 'alderRoots'));
    trunk(c, x, y, z, 0.35, 4);
  });
  // A gap between two where the cattle go down to drink: trodden mud at the water's edge.
  const [midX = NaN, midZ = NaN] = need(trees[Math.floor(trees.length / 2) - 1], 'alder before the gap');
  const [nextX = NaN, nextZ = NaN] = need(trees[Math.floor(trees.length / 2)], 'alder after the gap');
  const gx = (midX + nextX) / 2;
  const gz = (midZ + nextZ) / 2 + 1.5;
  group.add(groundDisc(heights, { x: gx, y: heights.heightAt(gx, gz), z: gz }, 3.2, 2.4, texturesOf(c).earth));
  finish(group);
  finish(body);
  return group;
}

// ---- The old gateposts ----

/** Top Field's old gateposts: two of the gates kit's gritstone posts 3 m apart where a hedge was grubbed out, with no gate, stumps of the old hedge and nettles at their feet. */
export function buildGateposts(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'oldGateposts';
  const [x = NaN, z = NaN] = need(spot.at, 'place');
  const local = standing(group, c, x, z, spot.yaw ?? 0);
  const stone = std(texturesOf(c).stone);
  const iron = std(texturesOf(c).iron, { roughness: 0.7, metalness: 0.25 });
  const mortise = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 1 });
  const half = (spot.gap ?? 3) / 2;
  for (const side of [1, -1]) {
    const p = gatePost('gritstone', { stone, iron, mortise }, { side });
    p.rotation.z = side < 0 ? (random() < 0.5 ? -1 : 1) * 0.05 : 0; // the latch post has leant a little, one way or the other; the hinge post still stands true
    p.position.set(-side * half, 0, 0);
    local.add(p);
    const px = x - side * half * Math.cos(spot.yaw ?? 0);
    const pz = z + side * half * Math.sin(spot.yaw ?? 0);
    c.fixedBox(px, heights.heightAt(px, pz) + 0.95, pz, GRITSTONE_POST.half, 0.95, GRITSTONE_POST.half, spot.yaw ?? 0);
  }
  // The old hedge line: a few stumps of hawthorn either side, and the worn ground between the posts where the gate stood open.
  const stumps: THREE.BufferGeometry[] = [];
  for (const dx of [-9.5, -7.4, -5.1, -3.6, 3.7, 5.3, 7.2, 9.6]) {
    const h = 0.2 + random() * 0.4;
    const px = dx + (random() - 0.5);
    const pz = (random() - 0.5) * 0.7;
    stumps.push(limb(new THREE.Vector3(px, -0.1, pz), new THREE.Vector3(px + (random() - 0.5) * 0.1, h, pz), 0.1 + random() * 0.06, 0.07, 6));
  }
  local.add(mesh(mergeGeometries(stumps), std(texturesOf(c).bark.oak), 'hedgeStumps'));
  group.add(groundDisc(heights, local.position, 3.2, 2.0, texturesOf(c).earth, { segs: 20 }));
  // Nettles and long grass at the feet of the posts.
  const nettles = frondGeometry(random, 6, 0.75, 0.05, 0.18);
  const mats: THREE.Matrix4[] = [];
  for (const sx of [-half, half]) {
    for (let i = 0; i < 6; i++) {
      const a = random() * TAU;
      const lx = sx + Math.cos(a) * (0.3 + random() * 0.5);
      const lz = Math.sin(a) * (0.3 + random() * 0.5);
      const wx = x + lx * Math.cos(spot.yaw ?? 0) + lz * Math.sin(spot.yaw ?? 0);
      const wz = z - lx * Math.sin(spot.yaw ?? 0) + lz * Math.cos(spot.yaw ?? 0);
      mats.push(matrixAt(wx, heights.heightAt(wx, wz) - 0.03, wz, random() * TAU, 0.8 + random() * 0.6));
    }
  }
  const nettleMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  group.add(tiledInstances(nettles, nettleMat, mats, { name: 'gatepostNettles' }));
  finish(group);
  return group;
}

// ---- The cast-iron roller ----

/** South Field's roller: two ribbed cast-iron drums on an axle in a cast frame with a drawbar and ring, a seat bracket with no seat, rust, and grass grown up round it. */
export function buildRoller(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'castRoller';
  const [x = NaN, z = NaN] = need(spot.at, 'place');
  const yaw = spot.yaw ?? 0;
  const local = standing(group, c, x, z, yaw);
  const iron = std(texturesOf(c).iron, { roughness: 0.75, metalness: 0.3 });
  const R = 0.46; // a drum's radius
  const lift = R - 0.05; // sunk a little into the ground
  const drums: THREE.BufferGeometry[] = [];
  for (const dx of [-0.34, 0.34]) {
    const drum = new THREE.CylinderGeometry(R, R, 0.5, 28, 1).rotateZ(Math.PI / 2);
    const uv = drum.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.1);
    drums.push(drum.translate(dx, lift - (dx > 0 ? 0.05 : 0), 0)); // the east drum has sunk further than the west
    // Raised ribs round each drum and a boss on the outer end.
    for (const rib of [-0.15, 0.15]) drums.push(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.05, 28, 1).rotateZ(Math.PI / 2).translate(dx + rib, lift, 0));
    const outer = Math.sign(dx) * 0.57;
    drums.push(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 20, 1).rotateZ(Math.PI / 2).translate(outer, lift, 0));
    drums.push(new THREE.CylinderGeometry(0.075, 0.075, 0.11, 14, 1).rotateZ(Math.PI / 2).translate(outer + Math.sign(dx) * 0.04, lift, 0));
  }
  drums.push(limb(new THREE.Vector3(-0.1, lift, 0), new THREE.Vector3(0.1, lift, 0), 0.045, 0.045, 10));
  local.add(mesh(mergeGeometries(drums), iron, 'rollerDrums'));
  // Six bolts round each outer boss, from the detail kit, their heads facing out.
  for (const side of [-1, 1]) local.add(boltsMesh(boltCircle(6, 0.14).map(([u, v]) => [side * 0.6, lift + u, v]), [side, 0, 0], iron, { size: 0.03, name: 'hubBolts' }));
  // The frame: a bar each side from the hub forward and up to the drawbar, a cross bar, the drawbar's two arms meeting at a ring, and the scraper behind.
  const bars: THREE.BufferGeometry[] = [];
  const hub = (sx: number): THREE.Vector3 => new THREE.Vector3(sx * 0.64, lift, 0);
  for (const sx of [-1, 1]) {
    bars.push(limb(hub(sx), new THREE.Vector3(sx * 0.62, 0.62, 0.8), 0.06, 0.048, 4));
    bars.push(limb(new THREE.Vector3(sx * 0.62, 0.62, 0.8), new THREE.Vector3(0, 0.52, 1.62), 0.048, 0.038, 4));
    bars.push(limb(hub(sx), new THREE.Vector3(sx * 0.6, 0.3, -0.52), 0.045, 0.036, 4));
  }
  bars.push(limb(new THREE.Vector3(-0.64, 0.62, 0.8), new THREE.Vector3(0.64, 0.62, 0.8), 0.03, 0.03, 6));
  bars.push(limb(new THREE.Vector3(-0.6, 0.3, -0.52), new THREE.Vector3(0.6, 0.3, -0.52), 0.03, 0.03, 6));
  bars.push(worldBox(1.15, 0.1, 0.018, 0.5).translate(0, 0.26, -0.5)); // the scraper plate
  bars.push(new THREE.TorusGeometry(0.075, 0.016, 8, 16).translate(0, 0.52, 1.66)); // the draw ring
  bars.push(limb(new THREE.Vector3(0, 0.62, 0.8), new THREE.Vector3(0, 1.14, 0.78), 0.02, 0.018, 6)); // the seat's standard
  bars.push(worldBox(0.2, 0.025, 0.14, 0.3).translate(0, 1.15, 0.78)); // its bracket, the seat long gone
  local.add(mesh(mergeGeometries(bars), iron, 'rollerFrame'));
  // Grass and nettles grown up round the drums, thick on the sunk one's side.
  const clumps = frondGeometry(random, 7, 0.7, 0.045, 0.2);
  const mats: THREE.Matrix4[] = [];
  for (let i = 0; i < 9; i++) {
    const a = random() * TAU;
    const lx = Math.cos(a) * (0.5 + random() * 0.9);
    const lz = Math.sin(a) * (0.4 + random() * 1.4) + 0.3;
    const wx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw);
    const wz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
    mats.push(matrixAt(wx, heights.heightAt(wx, wz) - 0.03, wz, random() * TAU, 0.8 + random() * 0.7));
  }
  group.add(tiledInstances(clumps, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), mats, { name: 'rollerGrass' }));
  const y = heights.heightAt(x, z);
  c.fixedBox(x, y + 0.5, z, 0.65, 0.5, 0.5, yaw);
  finish(group);
  return group;
}

// ---- Far Field's pond and willows ----

/** Far Field's corner pond: brown-green water on a dish in the ground, reeds on the far bank, duckweed, a fallen limb and a stump in it, and a drinking place trodden bare, with two willows leaning over. */
export function buildFarPond(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'farPond';
  const body = new THREE.Group();
  group.userData.body = body;
  const [cx = NaN, cz = NaN] = need(spot.at, 'place');
  const spotRx = need(spot.rx, 'width');
  const spotRz = need(spot.rz, 'depth');
  const level = heights.heightAt(cx, cz) + POND.water;
  // The water: a fan out to where the dished ground comes up to its level, so it follows the bank on a slope.
  const steps = 40;
  const pos = [cx, level, cz];
  const edge: number[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    let r = 0;
    while (r < 1.3 && heights.heightAt(cx + Math.cos(a) * r * spotRx, cz + Math.sin(a) * r * spotRz) < level - 0.02) r += 0.02;
    edge.push(r);
    pos.push(cx + Math.cos(a) * r * 0.97 * spotRx, level, cz + Math.sin(a) * r * 0.97 * spotRz);
  }
  const index: number[] = [];
  for (let i = 0; i < steps; i++) index.push(0, 1 + ((i + 1) % steps), 1 + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const water = mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3a4430, roughness: 0.12, transparent: true, opacity: 0.86, depthWrite: false }), 'pondWater');
  water.receiveShadow = true;
  body.add(water);
  // The muddy margin round the water, poached and trodden on the south-west side, where the stock come down.
  const origin = { x: cx, y: heights.heightAt(cx, cz), z: cz };
  const margin = groundDisc(heights, origin, spotRx * 1.9, spotRz * 1.9, texturesOf(c).earth, { rings: 5, segs: 32, lift: 0.04 });
  group.add(margin);
  const drink = groundDisc(heights, { x: cx - spotRx * 0.9, y: heights.heightAt(cx - spotRx * 0.9, cz + spotRz * 0.8), z: cz + spotRz * 0.8 }, 3.2, 2.4, texturesOf(c).earth, { lift: 0.05 });
  group.add(drink);
  // Reeds on the north and east banks (not the drinking place), tall and stiff.
  const reedGeo = frondGeometry(random, 6, 1.3, 0.035, 0.12);
  const mats: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  for (let tries = 0; mats.length < 38 && tries < 600; tries++) {
    const i = Math.floor(random() * steps);
    const a = (i / steps) * TAU;
    if (Math.sin(a) > 0.2 && Math.cos(a) < 0.2) continue; // south-west: the way down to drink
    const r = (edge[i] ?? NaN) * (0.92 + random() * 0.3);
    const rx = cx + Math.cos(a) * r * spotRx;
    const rz = cz + Math.sin(a) * r * spotRz;
    mats.push(matrixAt(rx, heights.heightAt(rx, rz) - 0.05, rz, random() * TAU, 0.8 + random() * 0.6, 0.9 + random() * 0.6, 0.8 + random() * 0.6));
    colors.push(new THREE.Color().setHSL(0.17 + random() * 0.05, 0.3 + random() * 0.15, 0.3 + random() * 0.15));
  }
  group.add(tiledInstances(reedGeo, frostReeds(new THREE.MeshLambertMaterial({ vertexColors: true })), mats, { colors, name: 'pondReeds' })); // white with the frost (#248)
  // Duckweed: flat green patches drifting on the water, none over another (they would fight for the same plane).
  const weed: THREE.BufferGeometry[] = [];
  const spots: Array<{ x: number, z: number, r: number }> = [];
  for (let tries = 0; spots.length < 14 && tries < 200; tries++) {
    const a = random() * TAU;
    const k = random() * 0.75;
    const r = 0.2 + random() * 0.4;
    const px = cx + Math.cos(a) * k * spotRx;
    const pz = cz + Math.sin(a) * k * spotRz;
    if (spots.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + r + 0.05)) continue;
    spots.push({ x: px, z: pz, r });
    const d = new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2).translate(px, level + 0.012, pz);
    weed.push(paint(d.index ? d.toNonIndexed() : d, ['#6f8f2c', '#7c9a34', '#5f7f28'][spots.length % 3] ?? '', random, 0.1));
  }
  group.add(mesh(mergeGeometries(weed), leafMaterial(), 'duckweed'));
  // A limb that fell in from a willow and a pollard stump standing in the shallows.
  const bark = std(texturesOf(c).bark.willow);
  const lx = cx + spotRx * 0.45;
  const lz = cz - spotRz * 0.35;
  group.add(mesh(limb(new THREE.Vector3(lx + 2.3, level + 0.05, lz - 0.5), new THREE.Vector3(lx - 0.4, level - 0.04, lz + 0.6), 0.1, 0.06, 7), bark, 'fallenWillow'));
  group.add(mesh(limb(new THREE.Vector3(lx - 1.2, level - 0.3, lz + 1.2), new THREE.Vector3(lx - 1.2, level + 0.55, lz + 1.2), 0.17, 0.14, 8), bark, 'pondStump'));
  // The two weeping willows (#955, the second build): a short leaning trunk, great limbs arching up and over from its top, and whips falling from
  // them nearly to the ground with the leaves along them.
  const leaves = streamFor('pondWillowLeaves');
  const willowBark = std(texturesOf(c).bark.willow); // its own, as the trees lean in the wind and the stump and the fallen limb do not
  for (const [wx = NaN, wz = NaN] of need(spot.willows, 'willows')) {
    const y = heights.heightAt(wx, wz);
    const toward = Math.atan2(cz - wz, cx - wx);
    const local = standing(body, c, wx, wz);
    // The first build's limbs, drawn and thrown away but for the trunk, so it stands as it did and everything after is dealt as before.
    const { segs } = grow(random, { dir: kick(UP, 0.16, toward), length: 2.4, radius: 0.4, taper: 0.72, levels: 1, fork: 3, spread: 0.55, upward: 0.2, shrink: 1.1 });
    keepDraws(random, WILLOW_CROWN_DRAWS);
    const stem = need(segs[0], 'the willow\'s trunk');
    const tree = willowFrame(leaves, stem.a, stem.b, stem.r1, toward);
    local.add(mesh(mergeGeometries([limb(stem.a, stem.b, stem.r0, stem.r1, 8), ...tree.parts]), willowBark, 'willowBark'));
    // Most whips fall to just off the ground and the rest stop short, so the curtain is layered and ragged at its foot; those near the trunk all
    // stop short, so you see the trunk in the shade under the mound close to.
    const bottom = tree.starts.map(({ at }) => {
      const d = Math.hypot(at.x - stem.b.x, at.z - stem.b.z);
      const ground = heights.heightAt(wx + at.x, wz + at.z) - y;
      const short = d < 2 || leaves() < 0.35;
      return short ? Math.max(ground + 0.3, at.y - 1.5 - leaves() * 2) : ground + 0.25 + leaves() * 0.35;
    });
    local.add(mesh(weepingWhips(leaves, 'willow', tree.starts, bottom, { width: WHIP_WIDTH }), treeLeafMaterial('willow'), 'willowCrown'));
    swayMaterials(local, 'tree', SWAY_HEIGHT);
    trunk(c, wx, y, wz, 0.4, 4);
  }
  water.userData.noShadow = true;
  finish(group);
  finish(body);
  return group;
}

// ---- All of them ----

const BUILDERS: Partial<Record<string, (c: LandmarkContext, spot: LandmarkSpot) => THREE.Group>> = {
  loneOak: buildLoneOak,
  oldGateposts: buildGateposts,
  deadElm: buildDeadElm,
  farPond: buildFarPond,
  castRoller: buildRoller,
  loneAsh: buildLoneAsh,
  brookAlders: buildAlders,
  bigOaks: buildBigOaks,
  pollardOak: buildPollardOak,
};

/** The textures the landmarks share, drawn once. */
export function landmarkTextures(random: () => number): LandmarkTextures {
  return {
    stone: stoneTexture(random, 'gritstone'),
    iron: rustTexture(random, '#4a443e'),
    earth: wornEarthTexture(random),
    bark: { oak: barkTexture(random, 'oak'), ash: barkTexture(random, 'ash'), elm: barkTexture(random, 'elm'), alder: barkTexture(random, 'alder'), willow: barkTexture(random, 'willow') },
  };
}

/**
 * Builds every landmark this issue builds that `layout.fieldLandmarks` has (the new farm's; today's has none), puts each in the scene with its body (the
 * tree or the water, always drawn) beside it, and returns them by kind. `c` is the props context (props.ts).
 */
export function buildFieldLandmarks(c: BuildContext): Record<string, THREE.Group> | null {
  const spots = c.layout.fieldLandmarks;
  if (!spots) return null;
  const ctx: LandmarkContext = { ...c };
  const made: Record<string, THREE.Group> = {};
  for (const spot of spots) {
    const build = BUILDERS[spot.kind];
    if (!build) continue;
    const group = build(ctx, spot);
    c.scene.add(group);
    const body: unknown = group.userData.body;
    if (body instanceof THREE.Object3D) c.scene.add(body);
    made[spot.kind] = group;
  }
  return made;
}
