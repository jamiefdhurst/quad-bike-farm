// The riverbank's willows (#564): the crack willow (Salix x fragilis) and the willow pollard, grown from the trunk outwards. A frame of stems comes first, each
// starting inside the one that bears it, and the leaves last, every spray with its foot on a twig. Each tree is one geometry cut from the plants' atlas
// (nature.ts `WILLOW_ATLAS`), its foot at the origin, in one material, so a tile of them is one draw.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleMesh, type Kit } from './catalogue.ts';
import { streamFor } from '../propStreams.ts';
import { keepsFullFarOff } from '../leafCutOut.ts';
import { addCard, cardGeometry, crownLit, fadesEdgeOn, farTreeModel, plantMaterial, sprayShade, SPRAY_SHAPE, WILLOW_ATLAS, type CardBuffer, type Tint } from './nature.ts';
import { along, arc, flutedStem, thereAndBack, type BarkColumn } from './oak.ts';

type Random = () => number;

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const NO_TINT: Tint = [1, 1, 1];
/** Its bark's column: a metre of trunk to a tile. */
const BARK: BarkColumn = { u0: WILLOW_ATLAS.bark[0], u1: WILLOW_ATLAS.bark[1], every: 1 };
/** How near the ground leaves hang at a tree's own size, m: cattle browse a willow as high as they can reach, so its crown has a level underside. */
const BROWSED = 2.15;
/** The young wood's colour over that bark: a crack willow's twigs are olive and shining, and a pollard's shoots yellower. */
const WOOD = { old: '#ffffff', branch: '#e6e0c4', twig: '#d8d290', shoot: '#e2d488' };

/** One piece of a tree's wood: its line, how thick it is at each point, and which piece of the frame bears it (-1 the trunk, which stands on the ground). */
export interface WillowStem { pts: THREE.Vector3[]; radii: number[]; on: number; part: 'trunk' | 'limb' | 'branch' | 'twig' }

/** How thick a stem is `f` (0..1) of the way along it. */
const thickAt = (s: WillowStem, f: number): number => {
  const k = Math.min(s.radii.length - 1, Math.max(0, f * (s.radii.length - 1)));
  const a = s.radii[Math.floor(k)] ?? 0;
  return a + ((s.radii[Math.ceil(k)] ?? a) - a) * (k % 1);
};
/** `n` radii from `a` to `b`. */
const taper = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/**
 * A crack willow's frame, about 7 m to the top of its wood at its own size: a short leaning trunk that forks at about a man's height into five heavy limbs
 * rising steeply, one of them nearly upright, and two lighter ones reaching out low over the water; branches off every limb to either side, rising and then
 * levelling; and twigs off the branches, the outermost bowing over at their ends. Drawn from photographs of riverside trees (the issue names them).
 */
export function crackWillowFrame(random: Random): WillowStem[] {
  const stems: WillowStem[] = [];
  const grow = (s: WillowStem): number => stems.push(s) - 1;
  const lean = random() * TAU;
  const over = new THREE.Vector3(Math.cos(lean), 0, Math.sin(lean));
  const spine = [[-0.35, 0], [0.05, 0], [0.5, 0.03], [1.05, 0.08], [1.6, 0.15], [1.95, 0.19]].map(([y = 0, out = 0]) => over.clone().multiplyScalar(out).setY(y));
  const trunk = grow({ pts: spine, radii: [0.5, 0.41, 0.34, 0.31, 0.27, 0.19], on: -1, part: 'trunk' });
  for (let i = 0; i < 7; i++) {
    const great = i < 5;
    const from = along(spine, great ? 0.68 + random() * 0.1 : 0.64 + random() * 0.06).at;
    const az = lean + (great ? i * (TAU / 5) + (random() - 0.5) * 0.5 : TAU / 10 + (i - 5) * (Math.PI * 0.85) + random() * 0.6);
    const upright = i === 0;
    const e0 = upright ? 1.35 : great ? 1.02 + random() * 0.16 : 0.74 + random() * 0.12;
    const e1 = upright ? 1.15 : great ? 0.62 + random() * 0.25 : 0.32 + random() * 0.14;
    const len = upright ? 4.7 + random() * 0.4 : great ? 4.3 + random() * 0.6 : 3.1 + random() * 0.5;
    const pts = arc(from, az, e0, e1, len, 4, (random() - 0.5) * 1.3);
    for (const p of pts.slice(1, -1)) p.add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.32)); // never a clean curve: crooked where a limb was lost
    const [foot = 0.1, ...rest] = taper(great ? 0.17 + random() * 0.035 : 0.115, 0.035, 5);
    const collar = along(pts, 0.12).at; // thin where it starts, deep in the trunk, and stoutest as it comes out of it, so the one runs into the other
    from.y -= upright ? 0.45 : 0.2; // its foot well down inside the trunk, so it comes out of it at a slant and not as a post stood on it
    grow({ pts: [from, collar, ...pts.slice(1)], radii: [foot * 0.7, foot * 1.15, ...rest], on: trunk, part: 'limb' });
  }
  const limbs = stems.map((s, i) => ({ s, i })).filter(({ s }) => s.part === 'limb');
  for (const { s, i } of limbs) {
    let side = random() < 0.5 ? 1 : -1;
    for (const f of (s.radii[1] ?? 0) > 0.14 ? [0.36, 0.52, 0.68, 0.82, 0.94] : [0.4, 0.62, 0.84]) {
      side = -side;
      const { at, dir } = along(s.pts, f + (random() - 0.5) * 0.08);
      const az = Math.atan2(dir.z, dir.x) + side * (0.6 + random() * 0.6);
      const e = Math.asin(Math.max(-1, Math.min(1, dir.y))) * 0.6 + (random() - 0.3) * 0.5;
      grow({ pts: arc(at, az, e, e - 0.35, (2 + random() * 0.7) * (1.15 - 0.55 * f), 3, side * 0.4), radii: taper(thickAt(s, f) * 0.5, 0.014, 4), on: i, part: 'branch' });
    }
  }
  const bearing = stems.map((s, i) => ({ s, i })).filter(({ s }) => s.part === 'limb' || s.part === 'branch');
  for (const { s, i } of bearing) {
    for (const f of s.part === 'limb' ? [0.56, 0.76, 0.92, 1] : [0.3, 0.5, 0.68, 0.84, 1]) {
      const { at, dir } = along(s.pts, f);
      const way = dir.clone().multiplyScalar(f === 1 ? 1 : 0.45).add(new THREE.Vector3(random() * 2 - 1, random() * 1.5 - 0.6, random() * 2 - 1).multiplyScalar(f === 1 ? 0.3 : 0.75)).addScaledVector(UP, 0.12).normalize();
      const len = 0.7 + random() * 0.45;
      if (at.y + way.y * len - 0.16 * len < BROWSED) way.y = Math.abs(way.y);
      const mid = at.clone().addScaledVector(way, len * 0.55);
      const end = mid.clone().addScaledVector(way, len * 0.45).add(new THREE.Vector3(0, -0.16 * len, 0));
      const thick = Math.min(0.02, thickAt(s, f) * 0.8);
      grow(f > 0.8 ? { pts: [at, mid, end], radii: [thick, 0.013, 0.007], on: i, part: 'twig' } : { pts: [at, end], radii: [thick, 0.008], on: i, part: 'twig' });
    }
  }
  return stems;
}

/** Leaves along a frame's twigs: `each` sprays to a twig from `from` of the way up it, `len` m long, hanging by `droop` but not below `floor`, tinted `leaf`. */
interface Leaves { cards: number; from: number; len: number; droop: number; leaf: Tint; floor?: number }

/**
 * Sprays of narrow leaves on `twigs`, shared out evenly: each has the middle of its foot on its twig's own line, reaches on the way the twig grows and a
 * little to one side and down, and is lit as the crown's outside is there, darker deep in the crown, never black.
 */
function spraysOn(random: Random, twigs: readonly WillowStem[], { cards, from, len, droop, leaf, floor = 0 }: Leaves): THREE.BufferGeometry {
  const out: CardBuffer = { pos: [], uv: [], col: [], nrm: [] };
  const box = new THREE.Box3().setFromPoints(twigs.flatMap((t) => t.pts));
  const mid = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  twigs = twigs.filter((t) => t.pts.every((p) => p.y > floor)); // a twig cattle can reach is bare
  for (let i = 0; i < cards; i++) {
    const twig = twigs[i % twigs.length];
    if (!twig) break;
    const turn = Math.floor(i / twigs.length);
    const each = cards / twigs.length;
    const { at, dir } = along(twig.pts, Math.min(1, from + (1 - from) * ((turn + random()) / each)));
    const e = at.clone().sub(mid).divide(half);
    const outward = e.clone().divide(half).normalize();
    const light = outward.clone().addScaledVector(UP, 2).normalize();
    const way = dir.clone().multiplyScalar(0.75).add(new THREE.Vector3(random() * 2 - 1, random() * 1.6 - 0.8, random() * 2 - 1).multiplyScalar(0.75)).addScaledVector(outward, 0.25).addScaledVector(UP, -droop * random() * Math.min(1, e.length()) * Math.max(0.15, Math.min(1, 1 + e.y))).normalize();
    const long = len * (0.75 + random() * 0.5);
    // Faced out level from the trunk, where it is seen from (one facing the sky is a streak from the ground), the low ones tipped down a little, each turned its own way.
    const facing = outward.clone().setY(Math.min(0, e.y) * 0.6).normalize().add(new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).multiplyScalar(0.5));
    const side = new THREE.Vector3().crossVectors(facing, way).normalize();
    if (at.y + Math.min(0, way.y * long) - (Math.abs(side.y) * long) / SPRAY_SHAPE < floor) { // no corner of it hangs lower: held out level, or rising
      way.setY(Math.abs(way.y) * 0.4).normalize();
      side.crossVectors(UP, way).normalize();
    }
    const k = (0.6 + 0.32 * Math.min(1, e.length())) * (0.76 + 0.24 * Math.max(0, Math.min(1, (e.y + 1) / 2))) * (0.9 + random() * 0.2);
    addCard(out, at, way, side, long, long / SPRAY_SHAPE, 1, 0, WILLOW_ATLAS.leaves, sprayShade(random, leaf, k), light);
  }
  return cardGeometry(out);
}

/** The sides each part of a tree is drawn with, how many tiles of bark go round it, and its colour. */
const SKIN: Record<WillowStem['part'], { sides: number, round: number, flutes?: number, depth?: number, twist?: number, shade: string }> = {
  trunk: { sides: 20, round: 4, flutes: 5, depth: 0.1, twist: 0.5, shade: WOOD.old },
  limb: { sides: 6, round: 2, shade: WOOD.old },
  branch: { sides: 4, round: 1, shade: WOOD.branch },
  twig: { sides: 3, round: 1, shade: WOOD.twig },
};

/** A frame's wood and its leaves as one geometry, the trunk and limbs first: `userData` says how many triangles are those, the wood's in all and a spray's, for `farTreeModel`. */
function clothe(heavy: THREE.BufferGeometry[], light: THREE.BufferGeometry[], sprays: THREE.BufferGeometry): THREE.BufferGeometry {
  const tris = (list: THREE.BufferGeometry[]): number => list.reduce((n, g) => n + g.getAttribute('position').count / 3, 0);
  const geo = mergeGeometries([...heavy, ...light, sprays]);
  Object.assign(geo.userData, { trunk: tris(heavy), solid: tris(heavy) + tris(light), spray: 2 });
  return geo;
}
/**
 * A stem's skin, its bark running along it: whole tiles round it, and each length between two bends half a tile or a whole one, starting where the last ended, so
 * the bark is never mirrored down a trunk and never squashed across a limb. `flutedStem` lays each face of a length as six corners, foot, foot, head, foot, head, head.
 */
function skin(s: WillowStem, shade = SKIN[s.part].shade): THREE.BufferGeometry {
  const { sides, round } = SKIN[s.part];
  const geo = flutedStem(s.pts, s.radii, BARK, { ...SKIN[s.part], shade });
  const uv = geo.getAttribute('uv');
  const per = sides / round;
  let v = 0;
  for (let i = 0, k = 0; i + 1 < s.pts.length; i++) {
    const tall = v === 0 && (s.pts[i + 1] ?? UP).distanceTo(s.pts[i] ?? UP) > 0.75 ? 1 : 0.5;
    for (let j = 0; j < sides; j++) {
      const at = (along: number, up: number): void => {
        uv.setXY(k++, BARK.u0 + ((BARK.u1 - BARK.u0) * ((j % per) + along)) / per, 0.004 + 0.992 * (v + up * tall));
      };
      at(0, 0); at(1, 0); at(1, 1); at(0, 0); at(1, 1); at(0, 1);
    }
    v = (v + tall) % 1;
  }
  return geo;
}

/** Lights a limb's foot as the trunk it comes out of, easing to its own way of facing by 2.7 m up, so the fork has no hard edge where the one meets the other. */
function shadedAsTrunk(limb: THREE.BufferGeometry): THREE.BufferGeometry {
  const [p, n] = [limb.getAttribute('position'), limb.getAttribute('normal')];
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const share = Math.max(0, Math.min(1, (2.7 - p.getY(i)) / 0.9));
    v.set(p.getX(i), 0, p.getZ(i)).normalize().multiplyScalar(share).add(new THREE.Vector3().fromBufferAttribute(n, i).multiplyScalar(1 - share)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return limb;
}

/** How many shapes of crack willow there are, each grown once and dealt in turn along the river, so no two side by side are one tree twice. */
export const WILLOW_SHAPES = 3;
/** The stream shape `i` of them, or the pollard, grows from: its own, so the tree is the same wherever it is built and moves nothing else dealt. */
export const willowStream = (i: number | 'pollard'): Random => streamFor(i === 'pollard' ? 'willowPollard' : `crackWillow${i}`);
/** The shapes by name, for the catalogue and the look bench. */
const SHAPE_NAMES = ['first', 'second', 'third'];

/** How many sprays a crack willow's crown has, each two triangles. */
export const WILLOW_SPRAYS = 1510;

/** A crack willow (`crackWillowFrame`) in leaf, about 7.5 m high at its own size, `leaf` tinting its leaves for the season. */
export function crackWillowModel(random: Random, { leaf = NO_TINT }: { leaf?: Tint } = {}): THREE.BufferGeometry {
  const stems = crackWillowFrame(random);
  const of = (...parts: Array<WillowStem['part']>): WillowStem[] => stems.filter((s) => parts.includes(s.part));
  const sprays = spraysOn(random, of('twig'), { cards: WILLOW_SPRAYS, from: 0.1, len: 1.08, droop: 1.9, leaf, floor: BROWSED });
  return clothe([...of('trunk').map((s) => skin(s)), ...of('limb').map((s) => shadedAsTrunk(skin(s)))], of('branch', 'twig').map((s) => skin(s)), sprays);
}

/** How high a pollard is cut, m, and how many shoots stand on its head. */
const POLLARD = { high: 1.95, shoots: 52, sprays: 960 };

/** A knob of a pollard's head, where it has been cut over and over: a lump of bark `r` m across its middle, warty all over. */
function knob(random: Random, at: THREE.Vector3, r: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(r, 9, 6);
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const [a, b] = [random() * TAU, random() * TAU];
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    v.multiplyScalar(1 + 0.15 * Math.sin(n.x * 5 + a) * Math.sin(n.y * 4 + b) + 0.09 * Math.sin(n.z * 7 + a + b)).multiply(new THREE.Vector3(1.05, 0.9, 1.05)).add(at);
    p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, BARK.u0 + (BARK.u1 - BARK.u0) * thereAndBack(uv.getX(i) * 3 + a), 0.05 + 0.9 * thereAndBack(uv.getY(i) * 0.7 + b));
  }
  geo.computeVertexNormals();
  const whole = geo.toNonIndexed();
  const n = whole.getAttribute('position').count;
  return whole.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.82, 0.78, 0.72][i % 3] ?? 1), 3));
}

/** A willow pollard's frame: a stout ribbed trunk 2 m tall, the knobs of its head crowded round its top, and the shoots, each growing out of a knob. */
export function pollardFrame(random: Random): { trunk: WillowStem, knobs: Array<{ at: THREE.Vector3, r: number }>, shoots: Array<WillowStem & { on: number }> } {
  const lean = random() * TAU;
  const spine = [[-0.35, 0], [0.05, 0], [0.7, 0.03], [1.4, 0.06], [POLLARD.high, 0.1]].map(([y = 0, out = 0]) => new THREE.Vector3(Math.cos(lean) * out, y, Math.sin(lean) * out));
  const trunk: WillowStem = { pts: spine, radii: [0.52, 0.43, 0.35, 0.33, 0.38], on: -1, part: 'trunk' };
  const top = spine[spine.length - 1] ?? new THREE.Vector3();
  const knobs = [{ at: top.clone().add(new THREE.Vector3(0, 0.08, 0)), r: 0.36 }];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + random() * 0.7;
    const out = 0.22 + random() * 0.08;
    knobs.push({ at: top.clone().add(new THREE.Vector3(Math.cos(a) * out, -0.13 + random() * 0.29, Math.sin(a) * out)), r: 0.14 + random() * 0.11 });
  }
  const shoots = Array.from({ length: POLLARD.shoots }, (_, i) => {
    const a = i * 2.39996 + random() * 0.4;
    const tilt = 0.08 + 0.95 * Math.sqrt((i + 0.5) / POLLARD.shoots); // the middle ones straight up, the outer ones out at a slant
    const on = knobs.reduce((best, k, j) => (k.at.clone().sub(top).setY(0).normalize().dot(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))) > (knobs[best]?.at.clone().sub(top).setY(0).normalize().dot(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))) ?? 0) ? j : best), tilt < 0.4 ? 0 : 1);
    const k = knobs[tilt < 0.4 ? 0 : on] ?? { at: top, r: 0.3 };
    const from = k.at.clone().add(new THREE.Vector3((random() - 0.5) * k.r, k.r * 0.4, (random() - 0.5) * k.r));
    const pts = arc(from, a, Math.PI / 2 - tilt, Math.PI / 2 - tilt * 0.62, 1.9 + random() * 0.6, 3, (random() - 0.5) * 0.3); // straightening to the light as it grows
    return { pts, radii: [0.024, 0.019, 0.013, 0.006], on: tilt < 0.4 ? 0 : on, part: 'twig' as const };
  });
  return { trunk, knobs, shoots };
}

/** A willow pollard in leaf, about 5 m high: cut two or three summers ago, so its shoots are long, straight and clothed most of the way down. */
export function pollardModel(random: Random, { leaf = NO_TINT }: { leaf?: Tint } = {}): THREE.BufferGeometry {
  const { trunk, knobs, shoots } = pollardFrame(random);
  // Kept from far off as they are: the trunk, every other knob and an eighth of the shoots, or the head is bald with its leaves resting on it.
  const [lumps, whips] = [knobs.map(({ at, r }) => knob(random, at, r)), shoots.map((s) => skin(s, WOOD.shoot))];
  const [lump, whip] = [(i: number): boolean => i % 2 === 0, (i: number): boolean => i % 8 === 5];
  const heavy = [skin(trunk), ...lumps.filter((_, i) => lump(i)), ...whips.filter((_, i) => whip(i))];
  return clothe(heavy, [...lumps.filter((_, i) => !lump(i)), ...whips.filter((_, i) => !whip(i))], spraysOn(random, shoots, { cards: POLLARD.sprays, from: 0.22, len: 0.62, droop: 0.15, leaf, floor: BROWSED }));
}

/** A willow from far off: its trunk and limbs as they are, and one in `keep` of its sprays (a fifth, a pollard's finer crown a quarter) grown to keep the crown's mass, in the same material. */
export const farWillowModel = (geo: THREE.BufferGeometry, keep = 5): THREE.BufferGeometry => farTreeModel(geo, { keep, grow: keep > 4 ? 1.9 : 1.7 });

let made: THREE.MeshLambertMaterial | null = null;
/** The willows' one material, leaves and bark together: the plants' atlas, lit by the crown's shape, no spray drawn edge on. Made once. */
export function willowMaterial(): THREE.MeshLambertMaterial {
  if (made) return made;
  made = fadesEdgeOn(keepsFullFarOff(crownLit(plantMaterial())), (WILLOW_ATLAS.leaves[1] + WILLOW_ATLAS.bark[0]) / 2); // the leaves' column, never the bark beside it
  made.name = 'willow';
  return made;
}

/** What the willow kit holds (#564, catalogue.ts). */
export const KIT: Kit = {
  name: 'Willow',
  about: 'The riverbank\'s willows: the crack willow, heavy-limbed and loose-crowned, and the willow pollard, each one geometry in one material',
  pieces: [
    {
      name: 'crackWillowModel', about: 'A crack willow, about 7.5 m: a short leaning trunk forking low into heavy limbs, and a loose silvery-green crown of narrow leaves', takes: 'random, { leaf }',
      kinds: SHAPE_NAMES, far: 'farWillowModel', sample: (kind = 'first') => sampleMesh(crackWillowModel(willowStream(Math.max(0, SHAPE_NAMES.indexOf(kind)))), willowMaterial()),
    },
    {
      name: 'pollardModel', about: 'A willow pollard, about 5 m: a stout trunk, a knobbled head and a brush of straight leafy shoots growing out of it', takes: 'random, { leaf }',
      far: 'farWillowModel', sample: () => sampleMesh(pollardModel(willowStream('pollard')), willowMaterial()),
    },
    { name: 'willowMaterial', about: 'The willows\' one material, bark and leaves together', takes: 'nothing', sample: () => sampleMesh(crackWillowModel(willowStream(0)), willowMaterial()) },
  ],
  helpers: {
    willowStream: 'the random stream each shape grows from',
    crackWillowFrame: 'the crack willow\'s stems as lines and radii, each saying which bears it, for its model and its test',
    pollardFrame: 'the pollard\'s trunk, knobs and shoots as numbers, for its model and its test',
    farWillowModel: 'makes the far version of either from its geometry',
  },
};
