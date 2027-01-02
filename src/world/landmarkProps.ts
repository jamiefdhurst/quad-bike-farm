// The field landmarks (#815): one thing in each field that is its own and can be seen from its gate. Eight are built here from `layout.fieldLandmarks`
// (layout.js): the lone oak, the old gateposts, the dead elm, Far Field's pond and its alders, the cast-iron roller, the lone ash, the alders along the
// brook and the big oaks. The line, the barn, the hut and rock and the pillar only have their place there (fieldLandmarks.js `BUILT_KINDS`).
//
// The kit at the top (`grow`, `foliage`, `ivy`, `sticks`, `groundDisc`) is for any tree or worn patch the next items build: #683's veteran oak, #682's oak on the
// rise and #684's hawthorn start from it. A landmark is two things: the group named for its kind (a `SET_PIECE_NAMES` entry), which holds the small detail
// (ivy, sticks, worn ground, reeds, fallen limbs) and is drawn within `setPieceDistance`, and for a tree or the pond a `userData.body`, its trunk, boughs and
// crown or its water, which goes in the scene on its own and is drawn like the farm's other trees, so a tree stays in sight from the gate.

import * as THREE from 'three';
import { weedModel, weedModels, weedMaterial } from './kits/nature.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { streamFor, skipDraws } from './propStreams.ts';
import { frostReeds } from './waterIceView.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { enableShadows } from './assets.ts';
import { tiledInstances } from './tiledInstances.ts';
import { worldBox } from './outbuildingProps.ts';
import { frondGeometry, matrixAt } from './hillProps.ts';
import { ATLAS, farTreeModel, hedgeAshModel, leafCrown, treeLeafMaterial, twigSprays, type AtlasColumn } from './kits/nature.ts';
import { fitCards } from './treeFar.ts';
import { HAWTHORN_PAGE } from './woodPlants.ts';
import { flutedStem, limb, oakFrame, twigFrom, OAK_CARDS, type BarkColumn } from './kits/oak.ts';
import { swayMaterials } from '../effects/windSway.ts';
import { wornEarthTexture } from './landmarkTextures.ts';
import { stoneTexture } from './kits/stone.ts';
import { WATER_ORDER, fanWater, waterMaterial } from './kits/water.ts';
import { gatePost, GRITSTONE_POST } from './kits/gates.ts';
import { barkTexture } from './neighbourTextures.ts';
import { rustTexture } from './quarryTextures.ts';
import { boltsMesh, boltCircle } from './kits/fixings.ts';
import { drawnGround } from './riverWater.ts';
import { cropMargins, pondSheet, POND, OAK_TRUNK_R, OAK_SCALE, LANDMARK_TRUNK, ROLLER_BOX, oakTrunk, oldGatewaySides } from './fieldLandmarks.ts';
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
const Y = new THREE.Vector3(0, 1, 0);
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
/** What the riverside willow's crown drew before #564 built those again: five for each of its 64 curtains. */
const WILLOW_CROWN_DRAWS = 64 * 5;
/** How far up a landmark tree leans in the wind as the farm's oaks do (windSway.ts): its bark and its leaves together, so a spray stays on its twig. */
const SWAY_HEIGHT = 8;

// ---- The kit ----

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

/** A column of the plants' atlas as a stem's bark, kept off the column's edges. */
const atlasBark = (col: AtlasColumn, every = 2.2, v0 = 0.01): BarkColumn => ({ u0: ATLAS[col][0] + 0.002, u1: ATLAS[col][1] - 0.002, v0, every });

/** `geo` with each vertex the colour `at` gives for where it is. */
function tinted(geo: THREE.BufferGeometry, at: (p: THREE.Vector3) => THREE.Color): THREE.BufferGeometry {
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) at(v.fromBufferAttribute(p, i)).toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Leaf cards gathered as plain lists, two triangles each, in order. */
interface Cards { pos: number[]; nrm: number[]; uv: number[]; col: number[] }

/** One leafy card: from `foot` along `along`, `side` across it, `len` by `wide` m, showing `u` of its texture, each corner lit as `lit` says for where it is. */
function addLeafCard(out: Cards, foot: THREE.Vector3, along: THREE.Vector3, side: THREE.Vector3, len: number, wide: number, u: readonly [number, number], shade: THREE.Color, lit: (p: THREE.Vector3) => THREE.Vector3): void {
  for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) {
    const p = foot.clone().addScaledVector(along, len * b).addScaledVector(side, (wide / 2) * a);
    const n = lit(p);
    out.pos.push(p.x, p.y, p.z);
    out.nrm.push(n.x, n.y, n.z);
    out.uv.push(a < 0 ? u[0] : u[1], 0.004 + 0.992 * b);
    out.col.push(shade.r, shade.g, shade.b);
  }
}

function cardsGeometry(cards: Cards): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(cards.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(cards.nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(cards.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cards.col, 3));
  return geo;
}

/** A way out from the middle, near `way` give or take `loose`. */
const near = (random: () => number, way: THREE.Vector3, loose: number): THREE.Vector3 =>
  way.clone().add(new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).multiplyScalar(loose)).normalize();

/**
 * The shapes a hawthorn is grown in (#1569), each as a share of the height asked for: how tall it stands, how wide its crown is, how low its leaves come, how far
 * its top stands off its foot and which way, and its stems. A round one, a tall one drawn up and leaning, and a low wide one the wind has pushed over.
 */
export const HAWTHORN_SHAPES = [
  { tall: 1, spread: 0.94, base: 0.2, lean: 0.06, way: 0.6, stems: 3 },
  { tall: 1.2, spread: 0.74, base: 0.3, lean: 0.17, way: 2.4, stems: 2 },
  { tall: 0.82, spread: 1.14, base: 0.24, lean: 0.33, way: 4.4, stems: 4 },
] as const;

/**
 * A field hawthorn for a tree line or scrub (#1004, built again in #1569), about `height` m tall, in one of `HAWTHORN_SHAPES`: several short fluted, twisted stems
 * from one foot, branches out of them to every part of the crown, and a dense crown of leafy twigs lit as the round thing it is. `leaf` multiplies its
 * leaves' colour. A group of one mesh, `hawthornCrown`, in `cards` (woodPlants.ts `hawthornTexture`: its bark and its twigs), its foot at the origin. Its first
 * `userData.solid` triangles are its wood, and `userData.farStems` the few it keeps far off (treeFar.ts `farSprayTree`).
 */
export function hawthornModel(
  random: () => number, cards: THREE.Material, { height = 5, shape = 0, leaf = [1, 1, 1] }: { height?: number, shape?: number, leaf?: readonly [number, number, number] } = {},
): THREE.Group {
  const S = HAWTHORN_SHAPES[shape] ?? HAWTHORN_SHAPES[0];
  const k = height / 5;
  const tall = height * S.tall;
  const reach = new THREE.Vector3((height * S.spread) / 2, (tall * (1 - S.base)) / 2, (height * S.spread) / 2);
  const mid = new THREE.Vector3(Math.cos(S.way) * S.lean * tall, (tall * (1 + S.base)) / 2, Math.sin(S.way) * S.lean * tall);
  const bark: BarkColumn = { ...HAWTHORN_PAGE.bark, every: 2 };
  const stems: THREE.Vector3[][] = [];
  const wood: THREE.BufferGeometry[] = [];
  const far: THREE.BufferGeometry[] = [];
  for (let i = 0; i < S.stems; i++) {
    const a = ((i + random() * 0.5) / S.stems) * TAU;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const foot = out.clone().multiplyScalar(0.1 * k).setY(-0.2);
    const top = mid.clone().addScaledVector(out, reach.x * (0.3 + random() * 0.15)).setY(mid.y + reach.y * (random() * 0.5 - 0.1));
    const points = [0, 0.16, 0.38, 0.66, 1].map((t, j) => {
      const p = foot.clone().lerp(top, t).addScaledVector(out, Math.sin(t * Math.PI) * 0.22 * k);
      return j % 4 ? p.add(new THREE.Vector3(random() - 0.5, 0, random() - 0.5).multiplyScalar(0.28 * k)) : p;
    });
    const r = (0.125 - i * 0.014) * k;
    wood.push(flutedStem(points, [r * 1.5, r * 1.05, r * 0.9, r * 0.62, r * 0.14], bark, { sides: 9, flutes: 3, depth: 0.3, twist: 1.6 }));
    far.push(flutedStem([foot, points[2] ?? top, top], [r * 1.3, r, r * 0.5], bark, { sides: 3 }));
    stems.push(points);
  }
  const litAt = (p: THREE.Vector3): THREE.Vector3 => p.clone().sub(mid).divide(reach).divide(reach).normalize().addScaledVector(UP, 0.6).normalize();
  const leaves: Cards = { pos: [], nrm: [], uv: [], col: [] };
  const clumps = 17;
  for (let i = 0; i < clumps; i++) {
    // Round and down the crown by the golden angle, so no side of it is left bare, some pushed out and some held in, so its outline is a thorn's and not a ball's.
    const y = 0.92 - (1.8 * i) / (clumps - 1);
    const round = Math.sqrt(1 - y * y);
    const a = i * 2.4 + random() * 0.5;
    const at = new THREE.Vector3(Math.cos(a) * round, y, Math.sin(a) * round).multiplyScalar(0.62 + random() * 0.2).multiply(reach).add(mid);
    const from = stems.reduce((best, s) => ((s[4] ?? mid).distanceToSquared(at) < (best[4] ?? mid).distanceToSquared(at) ? s : best));
    const low = y < 0 ? 2 : 3;
    const start = (from[low] ?? mid).clone().lerp(from[low + 1] ?? mid, 0.2 + random() * 0.6);
    const bend = start.clone().lerp(at, 0.5).add(new THREE.Vector3(random() - 0.5, 0.3, random() - 0.5).multiplyScalar(0.35 * k));
    wood.push(flutedStem([start, bend, at], [0.042 * k, 0.026 * k, 0.003 * k], bark, { sides: 3 }));
    const tone = 0.86 + random() * 0.28; // each bough's leaves a little their own, or the crown is one flat green
    for (let j = 0; j < 11; j++) {
      const p = at.clone().add(near(random, new THREE.Vector3(), 1).multiplyScalar(reach.x * (0.16 + random() * 0.28)));
      const e = p.clone().sub(mid).divide(reach);
      const shoot = j % 4 === 0; // one in four grows straight out of the crown from inside it, so its edge is twiggy and not clipped round
      const most = shoot ? 0.84 + random() * 0.14 : 0.95;
      if (shoot || e.length() > most) p.copy(e.setLength(most)).multiply(reach).add(mid);
      const deep = Math.min(1, e.length());
      const facing = near(random, e.clone().divide(reach).normalize(), 0.55);
      facing.y *= 0.7;
      facing.normalize();
      const along = near(random, e.clone().normalize().addScaledVector(UP, shoot ? 0.2 : 0.5), shoot ? 0.25 : 0.7);
      if (shoot) facing.cross(along).normalize(); // side on to the crown's own face, or a card that points out would be laid flat against it
      along.addScaledVector(facing, -along.dot(facing)).normalize();
      const len = (0.95 + random() * 0.35) * k;
      const light = (0.5 + 0.5 * deep) * (0.84 + 0.16 * Math.max(-1, Math.min(1, e.y))) * (0.9 + random() * 0.2) * tone;
      const shade = new THREE.Color(light * leaf[0], light * leaf[1], light * leaf[2]);
      addLeafCard(leaves, p.addScaledVector(along, -len * 0.5), along, new THREE.Vector3().crossVectors(facing, along), len, len * 0.87, HAWTHORN_PAGE.sprays[j % 2 ? 1 : 0], shade, litAt);
    }
  }
  const body = mergeGeometries(wood);
  const geo = mergeGeometries([body, cardsGeometry(leaves)]);
  geo.userData.solid = body.getAttribute('position').count / 3;
  geo.userData.farStems = mergeGeometries(far);
  const made = new THREE.Mesh(geo, cards);
  made.name = 'hawthornCrown';
  const group = new THREE.Group();
  group.name = 'hawthorn';
  group.add(made);
  return group;
}

/** How tall the ash standard is, in metres. */
const ASH_STANDARD = 14;
/** How a far version's sprays are thinned and grown: as the hedges' ashes' are (hedgeTrees.ts). */
const CROWN_FAR = { keep: 2, grow: 1.35 };

/**
 * An ash standard for a hedge or tree line (#1004, built again in #1569), about 14 m tall: the nature kit's ash grown in the open (`hedgeAshModel`), a straight pale
 * trunk, upswept limbs and a domed crown of pinnate sprays with the sky through it. A group of one mesh, `ashLeaves`, bark and all in the kit's ash material, so it
 * turns with the season and leans in the wind as the farm's other ashes do.
 */
export function ashStandardModel(random: () => number): THREE.Group {
  const made = new THREE.Mesh(hedgeAshModel(random, { height: ASH_STANDARD }), treeLeafMaterial('ash'));
  made.name = 'ashLeaves';
  const group = new THREE.Group();
  group.name = 'ash';
  group.add(made);
  swayMaterials(group, 'tree', SWAY_HEIGHT);
  return group;
}

/** How tall the scrub's birch is grown, in metres, before it is brought to one: as tall as the middling ones in the field, so its leaves are a birch's size. */
const SCRUB_BIRCH = 3.4;

/**
 * A birch of the scrub (#1569), a metre tall to be scaled up: two white stems from one root, as they come up on waste ground, each with slender branches that go up
 * and out at their own heights and arch over, and narrow sprays of small leaves hanging straight down from them. In the plants' atlas; its foot at the origin.
 */
export function scrubBirchGeometry(random: () => number): THREE.BufferGeometry {
  const bark = atlasBark('silverBark', 1.1);
  const [stems, boughs]: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
  const sprays: Cards = { pos: [], nrm: [], uv: [], col: [] };
  const heart = new THREE.Vector3(0, SCRUB_BIRCH * 0.5, 0);
  const lit = (p: THREE.Vector3): THREE.Vector3 => p.clone().sub(heart).multiply(new THREE.Vector3(1, 0.4, 1)).normalize().addScaledVector(UP, 0.7).normalize();
  const col = ATLAS.birchSpray;
  for (const [tall, yaw, tip] of [[1, 0.6, 0.03], [0.76, 3.5, 0.15]] as const) {
    const height = SCRUB_BIRCH * tall;
    const way = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const at = (t: number): THREE.Vector3 => way.clone().multiplyScalar(0.03 + height * tip * t + 0.05 * Math.sin(t * 7)).setY(-0.15 + (height + 0.15) * t);
    const girth = (t: number): number => height * (0.0115 - 0.0105 * t);
    const steps = [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1];
    stems.push(flutedStem(steps.map(at), steps.map(girth), bark, { sides: 6 }));
    /** A spray hanging from `from`, a little out along `out`. */
    const hang = (from: THREE.Vector3, out: THREE.Vector3, size: number): void => {
      const down = near(random, new THREE.Vector3(0, -1, 0).addScaledVector(out, 0.3), 0.3);
      const turn = random() * TAU;
      const side = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
      side.addScaledVector(down, -side.dot(down)).normalize();
      const len = (0.3 + random() * 0.24) * size;
      const k = 0.82 + random() * 0.36;
      addLeafCard(sprays, from.addScaledVector(UP, 0.02), down, side, len, len * 0.36, [col[0] + 0.001, col[1] - 0.001], new THREE.Color(0.5 * k, 0.64 * k, 0.48 * k), lit);
    };
    for (let i = 0; i < 9; i++) hang(at(0.84 + 0.16 * (i / 8)), new THREE.Vector3(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)), 0.6); // up the leader, so it ends in leaves
    const count = 15;
    for (let i = 0; i < count; i++) {
      const t = Math.min(0.96, 0.2 + 0.76 * ((i + random() * 0.9) / count));
      const a = i * 2.4 + random() * 0.9;
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const long = height * (0.34 - 0.24 * t) * (0.75 + random() * 0.5);
      const from = at(t);
      const arch = (s: number): THREE.Vector3 => from.clone().addScaledVector(out, long * s * 0.85).addScaledVector(UP, long * (1.25 * s - 0.72 * s * s));
      boughs.push(flutedStem([0, 0.35, 0.7, 1].map(arch), [girth(t) * 0.45, 0.006, 0.004, 0.0015], bark, { sides: 3, shade: '#b9aca4' }));
      for (let j = 0; j < 9; j++) {
        const s = 0.22 + 0.8 * ((j + random() * 0.8) / 9);
        hang(arch(Math.min(1, s)), out, 1.15 - 0.45 * t);
      }
    }
  }
  const [trunk, wood] = [mergeGeometries(stems), mergeGeometries([...stems, ...boughs])];
  const geo = mergeGeometries([wood, cardsGeometry(sprays)]);
  Object.assign(geo.userData, { trunk: trunk.getAttribute('position').count / 3, solid: wood.getAttribute('position').count / 3, spray: 2 });
  return geo.scale(1 / SCRUB_BIRCH, 1 / SCRUB_BIRCH, 1 / SCRUB_BIRCH);
}

/**
 * The ash standard or the scrub's birch from far away: its stem, and half its sprays grown to fill, fitted to the near crown's own
 * box so nothing jumps where the two change over.
 */
export function farCrownTree(root: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const whole: THREE.BufferGeometry = o.geometry;
    const geo = farTreeModel(whole, CROWN_FAR);
    fitCards(geo, Number(geo.userData.solid), whole, Number(whole.userData.solid), Number(whole.userData.spray));
    group.add(new THREE.Mesh(geo, o.material));
  });
  return group;
}

/** What the atlas's dead wood is taken down by, from near white to a weathered grey. */
const BLEACHED = '#dfd9ce';

/**
 * A dead tree, long dead and standing (#1004, built again in #1569): a trunk `height` m tall, leaning `lean` (radians, towards +x), its wood bleached and the last of its bark
 * peeling off it in sheets, a hollow in its side; limbs out of it, branches out of those and twigs out of those, each tier finer and every one snapped off at
 * its end; roots into the ground, ivy up its foot, and a limb fallen and lying by it. One geometry cut from the plants' atlas (kits/nature.ts
 * `plantMaterial`), its foot at the origin. `userData.tiers` has the thickness of every limb, branch and twig.
 */
export function deadTreeGeometry(random: () => number, { height = 5, radius = 0.24, lean = 0 }: { height?: number, radius?: number, lean?: number } = {}): THREE.BufferGeometry {
  const wood = atlasBark('deadBark', 1.3, 0.5); // the top half of the column, where the wood is bare: its lower half has bark painted on it, which ran round the trunk in bands
  const dir = new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0);
  const turn = random() * TAU;
  const crook = (t: number): THREE.Vector3 => new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(Math.sin(t * 5) * 0.03 * height * t);
  const trunkAt = (y: number): THREE.Vector3 => dir.clone().multiplyScalar(y).add(crook(Math.max(0, y) / height));
  const girth = (y: number): number => radius * (1.02 - 0.62 * Math.max(0, y / height)) * (1 + 0.75 * Math.max(0, 1 - Math.max(0, y) / 0.55) ** 2);
  const heights = [-0.25, 0.05, 0.3, 0.7, height * 0.25, height * 0.38, height * 0.52, height * 0.68, height * 0.84];
  const lichen = new THREE.Color('#a9b08a');
  const parts = [tinted(
    flutedStem(heights.map(trunkAt), heights.map(girth), wood, { sides: 12, flutes: 5, depth: 0.09, twist: 0.35, snap: true }),
    (p) => new THREE.Color(BLEACHED).lerp(lichen, Math.max(0, 1 - p.y / 2.2) * (0.5 + 0.5 * Math.sin(Math.atan2(p.z, p.x) + turn))),
  )];
  const tiers: [number[], number[], number[]] = [[], [], []];
  /** A limb, branch or twig from `from` along `way`: crooked, tapering and snapped. Returns the points it goes through. */
  const arm = (tier: 0 | 1 | 2, from: THREE.Vector3, way: THREE.Vector3, len: number, r: number): THREE.Vector3[] => {
    const steps = [4, 3, 2][tier] ?? 2;
    const points = [from];
    const d = way.clone();
    for (let i = 1; i < steps; i++) {
      points.push((points[i - 1] ?? from).clone().addScaledVector(d, len / (steps - 1)));
      d.copy(near(random, d, 0.32)).lerp(UP, 0.12).normalize();
    }
    tiers[tier].push(r);
    parts.push(flutedStem(points, points.map((_, i) => r * (1 - (0.5 * i) / (steps - 1))), wood, { sides: [7, 5, 3][tier], snap: true, shade: BLEACHED }));
    return points;
  };
  /** A point `t` of the way along an arm, and the way it goes there. */
  const onArm = (points: THREE.Vector3[], t: number): { at: THREE.Vector3, way: THREE.Vector3 } => {
    const f = Math.min(points.length - 1.001, t * (points.length - 1));
    const [a, b] = [points[Math.floor(f)] ?? UP, points[Math.floor(f) + 1] ?? UP];
    return { at: a.clone().lerp(b, f % 1), way: b.clone().sub(a).normalize() };
  };
  const grown = (tier: 1 | 2, parent: THREE.Vector3[], count: number, len: number, r: number): void => {
    const first = random() * TAU;
    for (let i = 0; i < count; i++) {
      const t = 0.32 + ((i + random() * 0.6) / count) * 0.68;
      const { at, way } = onArm(parent, t);
      const points = arm(tier, at, kick(way, 0.55 + random() * 0.5, first + i * 2.5).lerp(UP, 0.14).normalize(), len * (0.65 + random() * 0.6) * (1.25 - 0.5 * t), r);
      if (tier === 1) grown(2, points, 4, len * 0.55, r * 0.42);
    }
  };
  const limbs = 8;
  for (let i = 0; i < limbs; i++) {
    const y = height * (0.3 + (i / limbs) * 0.5);
    const a = turn + i * 2.4 + random() * 0.5;
    const way = kick(dir, 1.05 - (i / limbs) * 0.45 + random() * 0.2, a);
    const broken = i === 1; // one came down and left its stub
    const points = arm(0, trunkAt(y), way, height * (broken ? 0.1 : 0.42 - (i / limbs) * 0.16 + random() * 0.07), girth(y) * 0.46);
    if (!broken) grown(1, points, 4, height * 0.19, girth(y) * 0.22);
  }
  grown(1, [height * 0.68, height * 0.76, height * 0.84].map(trunkAt), 3, height * 0.18, radius * 0.17); // its broken top's own
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * TAU + random() * 0.7;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const far = 0.75 + random() * 0.5;
    parts.push(flutedStem([out.clone().multiplyScalar(radius * 0.7).setY(0.34), out.clone().multiplyScalar(radius * 1.7).setY(0.08), out.clone().multiplyScalar(far).setY(-0.16)], [radius * 0.5, radius * 0.34, radius * 0.1], wood, { sides: 5, shade: BLEACHED }));
  }

  /** A point on the trunk's skin, `out` m off it. */
  const skin = (a: number, y: number, out: number): THREE.Vector3 => {
    const r = girth(y) * 1.09 + out;
    return trunkAt(y).add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  };
  /** A sheet laid over the trunk: `wide` by `tall` cells, each corner where `at` puts it (across and up, 0 to 1), from a column of the atlas. */
  const sheet = (wide: number, tall: number, at: (s: number, t: number) => THREE.Vector3, col: AtlasColumn, hex: string): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1, 1, wide, tall);
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const { u0, u1 } = atlasBark(col);
    for (let i = 0; i < p.count; i++) {
      const [s, t] = [uv.getX(i), uv.getY(i)];
      const q = at(s, t);
      p.setXYZ(i, q.x, q.y, q.z);
      uv.setXY(i, u0 + (u1 - u0) * s, 0.02 + 0.6 * t);
    }
    g.computeVertexNormals();
    return tinted(g.toNonIndexed(), () => new THREE.Color(hex));
  };
  // The last of its bark, browner than the bare wood, each sheet holding by one side and curling off the trunk at the other and at its foot.
  for (let i = 0; i < 6; i++) {
    const a0 = turn + 0.9 + i * 1.9 + random() * 0.4;
    const width = 0.7 + random() * 0.7;
    const y0 = 0.55 + ((i * 0.37) % 1) * height * 0.36;
    const long = 0.55 + random() * 0.75;
    const ragged = [0, 1, 2, 3].map(() => random() * 0.16);
    parts.push(sheet(3, 3, (s, t) => skin(a0 - s * width, y0 + long * t + (ragged[Math.round(s * 3)] ?? 0) * (t - 0.5) * 2, 0.012 + 0.075 * s * s * (1.2 - t) + 0.03 * (1 - t) ** 2), 'ashBark', i % 2 ? '#a8937d' : '#baa68f'));
  }
  // A hollow where a limb tore out: dark going in, with the wood rolled over in a lip round it.
  {
    const a = turn + Math.PI * 0.55;
    const y = Math.min(1.55, height * 0.3);
    const rim = (r: number, up: number, out: number) => (t: number): THREE.Vector3 => skin(a - (Math.cos(t) * r) / girth(y), y + Math.sin(t) * up, out);
    const dark = new THREE.BufferGeometry();
    const edge = rim(0.1, 0.25, 0.006);
    const middle = skin(a, y, 0.006);
    const pos = Array.from({ length: 12 }, (_, i) => [middle, edge((i / 12) * TAU), edge(((i + 1) / 12) * TAU)]).flat();
    dark.setAttribute('position', new THREE.Float32BufferAttribute(pos.flatMap((p) => [p.x, p.y, p.z]), 3));
    dark.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap(() => [(ATLAS.white[0] + ATLAS.white[1]) / 2, 0.5]), 2));
    dark.computeVertexNormals();
    parts.push(tinted(dark, () => new THREE.Color('#100c08')));
    const lip = rim(0.118, 0.275, 0.004);
    parts.push(flutedStem(Array.from({ length: 13 }, (_, i) => lip((i / 12) * TAU)), Array.from({ length: 13 }, () => 0.026), wood, { sides: 5, shade: '#d8d0c0' }));
  }
  // Ivy up one side of its foot: two woody stems and its leaves thick low down, fewer as they climb.
  const green: Cards = { pos: [], nrm: [], uv: [], col: [] };
  const ivyAt = turn + Math.PI * 1.25;
  for (const off of [-0.25, 0.3]) parts.push(flutedStem([0, 0.4, 0.8, 1.25].map((y, i) => skin(ivyAt + off + (i % 2) * 0.25, y, 0.012)), [0.02, 0.017, 0.013, 0.008], wood, { sides: 4, shade: '#8d7760' }));
  for (let i = 0; i < 64; i++) {
    const climb = random() ** 1.5;
    const y = 0.03 + climb * 1.45;
    const a = ivyAt + (random() - 0.5) * (2.9 - 1.9 * climb);
    const foot = skin(a, y, 0.025 + random() * 0.05);
    const out = new THREE.Vector3(Math.cos(a), 0.2, Math.sin(a));
    const facing = near(random, out, 0.45);
    const along = near(random, new THREE.Vector3(0, 0.7, 0), 0.8);
    along.addScaledVector(facing, -along.dot(facing)).normalize();
    const len = 0.2 + random() * 0.14;
    const light = 0.4 + random() * 0.3;
    addLeafCard(green, foot.addScaledVector(along, -len * 0.4), along, new THREE.Vector3().crossVectors(facing, along), len, len * 0.6, [ATLAS.alder[0] + 0.003, ATLAS.alder[1] - 0.003], new THREE.Color(light * 0.72, light, light * 0.7), () => out.clone().addScaledVector(UP, 0.4).normalize());
  }
  parts.push(cardsGeometry(green));
  // A limb that came down, lying by the foot with its branches still on it.
  const a = turn + Math.PI + random() * 0.8;
  const len = height * (0.3 + random() * 0.12);
  const lying = [0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(Math.cos(a) * 0.9 + Math.cos(a + 0.4) * len * t, 0.07 + 0.05 * Math.sin(t * 6), Math.sin(a) * 0.9 + Math.sin(a + 0.4) * len * t));
  parts.push(flutedStem(lying, [0.38, 0.33, 0.27, 0.18].map((r) => r * radius), wood, { sides: 6, snap: true, shade: BLEACHED }));
  for (const [t, side] of [[0.45, 1.1], [0.7, -1]] as const) {
    const { at } = onArm(lying, t);
    const way = new THREE.Vector3(Math.cos(a + 0.4 + side), 0.22, Math.sin(a + 0.4 + side)).normalize();
    parts.push(flutedStem([at, at.clone().addScaledVector(way, 0.35), at.clone().addScaledVector(way, 0.62).add(new THREE.Vector3(0, 0.06, 0))], [0.032, 0.024, 0.014], wood, { sides: 4, snap: true, shade: BLEACHED }));
  }
  const geo = mergeGeometries(parts);
  geo.userData.tiers = tiers;
  return geo;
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

/** Shadows on for everything in a landmark but its ground patches, the water and the lily pads, which lie flat on the ground. */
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

// ---- Oaks ----

/** How many leaf sprays the ash's crown has (they bend, four triangles each, and its crown is open; an oak's are `OAK_CARDS`) and an alder's. */
const ASH_CARDS = 680;
const ALDER_CARDS = 420;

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
  const R = OAK_TRUNK_R * s;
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
  const climbing = mesh(ivy(random, radiusAt, 0.2, 2.4 * s, ivySide), leafMaterial(), 'oakIvy');
  swayMaterials(climbing, 'tree', SWAY_HEIGHT); // its own material, leaning as the bark it clings to leans, so the ivy never stands off the trunk in a wind
  detail.add(climbing);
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
  trunk(c, x, y, z, oakTrunk(s), 6 * s); // as the placement list has it (fieldLandmarks.ts `landmarkFittings`)
}

/** North Field's lone oak, a big one in mid-field with the ring of bare earth stock have made sheltering under it. */
export function buildLoneOak(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const group = new THREE.Group();
  group.name = 'loneOak';
  const body = new THREE.Group();
  group.userData.body = body;
  const [ox = NaN, oz = NaN] = need(spot.at, 'place');
  fieldOak(c, group, body, ox, oz, OAK_SCALE.loneOak, streamFor('loneOakLeaves'), { ivySide: 0.8 });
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
  fieldOak(c, group, body, ox, oz, OAK_SCALE.veteranOak, streamFor('veteranOakLeaves'), { hollow: true, ivySide: 2.4, name: 'veteranOak' });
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
  fieldOak(c, group, body, ox, oz, OAK_SCALE.pollardOak, streamFor('pollardOakLeaves'), { hollow: true, ivySide: 2.0, name: 'pollardOak', pollard: { limbYaw: spot.limbYaw ?? NaN, limbHeight: 3, limbLength: 6.5 } });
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
  need(spot.trees, 'trees').forEach(([x = NaN, z = NaN], i) => fieldOak(c, group, body, x, z, OAK_SCALE.bigOaks[i % 4] ?? NaN, leaves, { hollow: i === 1, ivySide: i * 1.7, name: 'bigOak' }));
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
  trunk(c, x, y, z, LANDMARK_TRUNK.loneAsh, 5);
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
  trunk(c, x, y, z, LANDMARK_TRUNK.deadElm, 5);
  finish(group);
  finish(body);
  return group;
}

// ---- Alders along the brook ----

/**
 * An alder's stems, boughs and crown into `into`: `stems` stems from its foot, grown from `random`, and a dense dark crown of round notched leaves
 * with the cones hanging among them (the atlas's alder spray, #955) from `leaves`, where the clumps of icospheres were (their draws thrown away).
 */
function alderTree(into: THREE.Object3D, random: () => number, leaves: () => number, stems: number, barkMat: THREE.Material): void {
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
  into.add(mesh(bough(segs), barkMat, 'alderBark'));
  keepDraws(random, FOLIAGE_DRAWS * (centres.length + cones.length));
  const clumps = centres.map((at) => ({ at, r: 1.05 * (0.85 + leaves() * 0.3) }));
  into.add(mesh(leafCrown(leaves, 'alder', clumps, { cards: ALDER_CARDS, flat: 0.85 }), treeLeafMaterial('alder'), 'alderLeaves'));
  swayMaterials(into, 'tree', SWAY_HEIGHT);
}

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
    alderTree(bark, random, leaves, 2 + (i % 2), barkMat);
    // The roots reach out and down at the foot of the bank.
    const roots = [0, 1, 2].map((r) => {
      const a = i * 0.9 + r * 2.1;
      return limb(new THREE.Vector3(Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3), new THREE.Vector3(Math.cos(a) * 1.0, -0.25, Math.sin(a) * 1.0), 0.09, 0.04, 6);
    });
    detail.add(mesh(mergeGeometries(roots), barkMat, 'alderRoots'));
    trunk(c, x, y, z, LANDMARK_TRUNK.brookAlders, 4);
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
  for (const { side, x: px, z: pz } of oldGatewaySides(spot)) { // as the placement list has them (fieldLandmarks.ts `landmarkFittings`)
    const p = gatePost('gritstone', { stone, iron, mortise }, { side });
    p.rotation.z = side < 0 ? (random() < 0.5 ? -1 : 1) * 0.05 : 0; // the latch post has leant a little, one way or the other; the hinge post still stands true
    p.position.set(-side * half, 0, 0);
    local.add(p);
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
  skipDraws(random, 18); // what the old nettles' fronds drew before they came from the kit (#1422), so all after stands where it stood
  const mats: Record<'nettle' | 'grass', THREE.Matrix4[]> = { nettle: [], grass: [] };
  for (const sx of [-half, half]) {
    for (let i = 0; i < 6; i++) {
      const a = random() * TAU;
      const lx = sx + Math.cos(a) * (0.3 + random() * 0.5);
      const lz = Math.sin(a) * (0.3 + random() * 0.5);
      const wx = x + lx * Math.cos(spot.yaw ?? 0) + lz * Math.sin(spot.yaw ?? 0);
      const wz = z - lx * Math.sin(spot.yaw ?? 0) + lz * Math.cos(spot.yaw ?? 0);
      mats[i % 3 === 2 ? 'grass' : 'nettle'].push(matrixAt(wx, heights.heightAt(wx, wz) - 0.03, wz, random() * TAU, 0.8 + random() * 0.6));
    }
  }
  group.add(weedGroup('gatepostNettles', weedModels(streamFor('gatepostWeeds'), ['nettle', 'grass']), mats));
  finish(group);
  return group;
}

/** A landmark's weeds from the nature kit (#1422): a group named `name` with each kind's `mats` instanced by tile. */
function weedGroup<K extends 'nettle' | 'grass'>(name: string, models: Array<[K, THREE.BufferGeometry]>, mats: Record<K, THREE.Matrix4[]>): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  for (const [kind, geometry] of models) if (mats[kind].length) g.add(placeInNumbers({ geometry, material: weedMaterial(kind) }, mats[kind], { name: `${name}-${kind}` }));
  return g;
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
  skipDraws(random, 21); // what the old clumps' fronds drew before they came from the kit (#1422), so all after stands where it stood
  const mats: Record<'nettle' | 'grass', THREE.Matrix4[]> = { nettle: [], grass: [] };
  for (let i = 0; i < 9; i++) {
    const a = random() * TAU;
    const lx = Math.cos(a) * (0.5 + random() * 0.9);
    const lz = Math.sin(a) * (0.4 + random() * 1.4) + 0.3;
    const wx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw);
    const wz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
    mats[i % 2 ? 'nettle' : 'grass'].push(matrixAt(wx, heights.heightAt(wx, wz) - 0.03, wz, random() * TAU, 0.8 + random() * 0.7));
  }
  group.add(weedGroup('rollerGrass', weedModels(streamFor('rollerWeeds'), ['grass', 'nettle']), mats));
  const y = heights.heightAt(x, z);
  c.fixedBox(x, y + 0.5, z, ROLLER_BOX.hx, 0.5, ROLLER_BOX.hz, yaw); // as the placement list has it (fieldLandmarks.ts `landmarkFittings`)
  finish(group);
  return group;
}

// ---- Far Field's pond and its alders ----

/** A lily pad `r` m across its half, afloat at (x, y, z): nearly round, split from its edge to its stalk, a little curled up along one side, pale at the stalk and its own green, yellowing or gone red. */
function lilyPad(random: () => number, x: number, y: number, z: number, r: number): THREE.BufferGeometry {
  const sides = 10;
  const [turn, curl, side, age] = [random() * TAU, 0.05 + random() * 0.14, random() * TAU, random()];
  const body = new THREE.Color().setHSL(age > 0.9 ? 0.05 : 0.21 + random() * 0.07, age > 0.9 ? 0.4 : 0.42 + random() * 0.2, 0.2 + random() * 0.1);
  const rim = Array.from({ length: sides + 1 }, (_, i) => {
    const a = (i / sides) * (TAU - 0.42) + 0.21; // the notch is what is left
    const out = r * (0.94 + 0.05 * Math.sin(a * 3 + side)) * (i % sides === 0 ? 0.93 : 1);
    const up = r * curl * Math.max(0, Math.cos(a - side)) ** 2;
    return { p: [x + Math.cos(a + turn) * out, y + up, z + Math.sin(a + turn) * out], shade: 0.86 + 0.24 * random() };
  });
  const [pos, col]: [number[], number[]] = [[], []];
  for (let i = 0; i < sides; i++) {
    const [a, b] = [rim[i], rim[i + 1]];
    if (!a || !b) continue;
    pos.push(x, y, z, ...b.p, ...a.p);
    for (const k of [1.35, b.shade, a.shade]) col.push(body.r * k, body.g * k, body.b * k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Far Field's corner pond: brown-green water on a dish in the ground, reeds on the far bank, lily pads, a fallen limb and a stump in it, and a drinking place trodden bare, with two alders on its bank. */
export function buildFarPond(c: LandmarkContext, spot: LandmarkSpot): THREE.Group {
  const { random, heights } = c;
  const group = new THREE.Group();
  group.name = 'farPond';
  const body = new THREE.Group();
  group.userData.body = body;
  const [cx = NaN, cz = NaN] = need(spot.at, 'place');
  const spotRx = need(spot.rx, 'width');
  const spotRz = need(spot.rz, 'depth');
  // The water: a fan out to where the dished ground comes up to its level, so it follows the bank on a slope. The farm's water rule reads the same sheet.
  const sheet = pondSheet({ at: [cx, cz], rx: spotRx, rz: spotRz }, heights.heightAt);
  const { level, edge, drawn } = sheet;
  const steps = edge.length;
  const pos = [cx, level, cz];
  drawn.forEach((r, i) => pos.push(cx + Math.cos((i / steps) * TAU) * r * spotRx, level, cz + Math.sin((i / steps) * TAU) * r * spotRz));
  const index: number[] = [];
  for (let i = 0; i < steps; i++) index.push(0, 1 + ((i + 1) % steps), 1 + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.setAttribute('water', fanWater(pos.map((v, i) => (i % 3 === 2 ? v - cz : v)), Math.min(spotRx, spotRz), POND.water));
  const water = mesh(geo, waterMaterial({ still: true }), 'pondWater');
  water.renderOrder = WATER_ORDER.water;
  water.receiveShadow = true;
  body.add(water);
  // The muddy margin round the water, poached and trodden on the south-west side, where the stock come down.
  const origin = { x: cx, y: heights.heightAt(cx, cz), z: cz };
  // On the ground's own triangles and a ring a metre: with five rings it cut across the hollow of the bank, and the field showed through it in pale hard-edged patches (#1686).
  const drawn1m = { heightAt: drawnGround(heights.heightAt) };
  const margin = groundDisc(drawn1m, origin, spotRx * 1.45, spotRz * 1.45, texturesOf(c).earth, { rings: 13, segs: 44, lift: 0.03 });
  margin.renderOrder = WATER_ORDER.gravel; // under the water, which it reaches out beneath: drawn in any order it hid the pond from some sides
  group.add(margin);
  const drink = groundDisc(drawn1m, { x: cx - spotRx * 0.9, y: heights.heightAt(cx - spotRx * 0.9, cz + spotRz * 0.8), z: cz + spotRz * 0.8 }, 3.2, 2.4, texturesOf(c).earth, { lift: 0.05 });
  drink.renderOrder = WATER_ORDER.bars;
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
  // Lily pads, two or three together where a round of duckweed was dealt (#1686), none over another, and none where the water doesn't reach.
  const weed: THREE.BufferGeometry[] = [];
  const pads = streamFor('pondPads');
  const spots: Array<{ x: number, z: number, r: number }> = [];
  for (let tries = 0; spots.length < 14 && tries < 200; tries++) {
    const a = random() * TAU;
    const k = random() * 0.75;
    const r = 0.2 + random() * 0.4;
    const px = cx + Math.cos(a) * k * spotRx;
    const pz = cz + Math.sin(a) * k * spotRz;
    if (spots.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + r + 0.05)) continue;
    spots.push({ x: px, z: pz, r });
    random(); // the old round's shade
    const turn = pads() * TAU;
    for (let n = 0; n < 3; n++) {
      const size = Math.min(0.24, r * 0.48) * (0.6 + pads() * 0.4);
      const out = r - size;
      const [x, z] = [px + Math.cos(turn + (n * TAU) / 3) * out, pz + Math.sin(turn + (n * TAU) / 3) * out];
      if (sheet.covers(cx + (x - cx) * 1.12, cz + (z - cz) * 1.12)) weed.push(lilyPad(pads, x, level + 0.012, z, size));
    }
  }
  group.add(mesh(mergeGeometries(weed), leafMaterial(), 'lilyPads'));
  // Rough grass in the margin the drill goes round (#1686), thickest at its edge, and none in the water or where the stock come down.
  const [belt] = cropMargins([spot]);
  const rough = streamFor('pondMarginGrass');
  const tufts: THREE.Matrix4[] = [];
  const greens: THREE.Color[] = [];
  for (let tries = 0; belt && tufts.length < 210 && tries < 1200; tries++) {
    const [ex = cx, ez = cz] = belt.outline[Math.floor(rough() * belt.outline.length)] ?? [];
    const k = rough() < 0.65 ? 0.9 + rough() * 0.11 : 0.55 + rough() * 0.4;
    const [x, z] = [cx + (ex - cx) * k, cz + (ez - cz) * k];
    const [turn, s] = [rough() * TAU, 0.7 + rough() * 0.7];
    if (sheet.covers(cx + (x - cx) * 0.94, cz + (z - cz) * 0.94) || Math.hypot(x - drink.position.x, z - drink.position.z) < 3) continue;
    const up = new THREE.Vector3(drawn1m.heightAt(x - 0.3, z) - drawn1m.heightAt(x + 0.3, z), 0.6, drawn1m.heightAt(x, z - 0.3) - drawn1m.heightAt(x, z + 0.3)).normalize();
    const lie = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, up)); // with the bank's slope, or the ground cut off its lower side
    tufts.push(lie.multiply(matrixAt(0, 0, 0, turn, s * 1.2, s * 1.3, s * 1.2)).setPosition(x, drawn1m.heightAt(x, z), z));
    const dry = rough(); // from green to gone to straw
    greens.push(new THREE.Color(1.5 + dry * 0.9, 1.75 + dry * 0.35, 1.2 + dry * 0.3));
  }
  const tuft = weedModel('grass', rough, { light: true, top: 0.6 }); // no flowering stalks: they are too thin to draw, and left their heads in the air
  const grown = placeInNumbers({ geometry: tuft, material: weedMaterial('grass') }, tufts, { name: 'pondMarginGrass', colors: greens, tileSize: 400 });
  grown.traverse((o) => { o.userData.noShadow = true; }); // grass this low throws none you would see, and each shadow map would draw it again
  group.add(grown);
  // A limb that fell in from a willow and a pollard stump standing in the shallows.
  const bark = std(texturesOf(c).bark.willow);
  const lx = cx + spotRx * 0.45;
  const lz = cz - spotRz * 0.35;
  group.add(mesh(limb(new THREE.Vector3(lx + 2.3, level + 0.05, lz - 0.5), new THREE.Vector3(lx - 0.4, level - 0.04, lz + 0.6), 0.1, 0.06, 7), bark, 'fallenWillow'));
  group.add(mesh(limb(new THREE.Vector3(lx - 1.2, level - 0.3, lz + 1.2), new THREE.Vector3(lx - 1.2, level + 0.55, lz + 1.2), 0.17, 0.14, 8), bark, 'pondStump'));
  // Two alders where the willows stood (#955): three weeping willows built from photographs failed their look, and Jamie's way out was alders,
  // which like the pond's wet edge as well. Grown from their own stream, so the pond's own draws (the old willows', thrown away) stay as they were
  // and everything after is dealt as before; the trunk's collider is the willow's.
  const alders = streamFor('pondAlders');
  const alderBark = std(texturesOf(c).bark.alder);
  for (const [wx = NaN, wz = NaN] of need(spot.willows, 'willows')) {
    const y = heights.heightAt(wx, wz);
    const toward = Math.atan2(cz - wz, cx - wx);
    grow(random, { dir: kick(UP, 0.16, toward), length: 2.4, radius: 0.4, taper: 0.72, levels: 1, fork: 3, spread: 0.55, upward: 0.2, shrink: 1.1 }); // the willow's
    keepDraws(random, WILLOW_CROWN_DRAWS);
    alderTree(standing(body, c, wx, wz, alders() * TAU), alders, alders, 3, alderBark);
    trunk(c, wx, y, wz, LANDMARK_TRUNK.farPond, 4);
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
