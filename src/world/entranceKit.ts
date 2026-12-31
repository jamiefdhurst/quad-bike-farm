// A kit for the way into a yard or a works off a lane (#1002), first used at the Old Pit's lane gate (its precast posts are the gates kit's,
// kits/gates.ts): a chain of real links wrapped round two gate stiles with a laminated padlock, the hinges that hang a leaf on a post, interlocking concrete
// blocks, a height barrier with reflective bands and its limit plate, a works sign on two posts with a reflective edge, buddleia, litter, a ground
// drape (the bellmouth's broken surface) and loose lumps of tarmac. Pieces go into a `Parts` (parts.ts), so a whole entrance is a few draw calls;
// everything is lit, with an edge to every part, and built to real sizes. The tape is drawn bright and its material glossy, so a headlamp catches it.

import * as THREE from 'three';
import { worldBox, canvasTexture } from './outbuildingProps.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { band, bentLine, dot, leaf, litFromAbove, sprigAt, type Along } from './kits/nature.ts';
import { skipDraws } from './propStreams.ts';
import { stream } from '../core/random.ts';
import { concreteTexture } from './kits/concrete.ts';
import { chamferedPostGeometry } from './kits/gates.ts';
import { reflectiveTapeTexture, heightPlateTexture } from './villageTextures.ts';
import { boltGeometry } from './kits/fixings.ts';
import { Parts } from './parts.ts';
import { sampleRandom, sampleMaterial, sampleMesh, texturePanel, materialBall, sideBySide, type Kit } from './kits/catalogue.ts';
import type { GateFrame } from './pitEntrance.ts';

type Vec3 = number[];
/** A chain's and a padlock's materials. */
export interface LockMaterials { chain: THREE.Material; lock: THREE.Material; dark: THREE.Material }
/** The entrance kit's materials. */
export interface EntranceMaterials extends LockMaterials {
  concrete: THREE.MeshStandardMaterial; galv: THREE.MeshStandardMaterial; paint: THREE.MeshStandardMaterial; tape: THREE.MeshStandardMaterial; tapeWhite: THREE.MeshStandardMaterial; earth: THREE.MeshStandardMaterial; heightPlate: THREE.MeshStandardMaterial;
}
/** A buddleia's one material: its page, bark and sprays alike. */
export interface BuddleiaMaterials { bush: THREE.MeshLambertMaterial }
/** The litter's materials. */
export interface LitterMaterials { can: THREE.MeshStandardMaterial; packet: THREE.MeshStandardMaterial; bag: THREE.MeshStandardMaterial; bottle: THREE.MeshStandardMaterial }
/** Where a padlock hangs. */
type At = { x: number, y: number, z: number };

const TAU = Math.PI * 2;
/** How much more light reflective tape gives back than plain white paint: its material's colour (1 is white). */
export const TAPE_GAIN = 1.6;

/** A chain's and a padlock's materials, for anything chained shut: galvanised chain gone brown at the links' wear, the lock's steel, its dark keyway. */
export function lockMaterials(): LockMaterials {
  return {
    chain: new THREE.MeshStandardMaterial({ color: 0x6e6152, roughness: 0.62, metalness: 0.5 }),
    lock: new THREE.MeshStandardMaterial({ color: 0x8c8a84, roughness: 0.45, metalness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.7, metalness: 0.3 }),
  };
}

/** The kit's materials, all lit: dull galvanising, weathered precast concrete, old yellow paint gone to rust, reflective tape, chain and lock steel, earth. */
export function entranceMaterials(random: () => number): EntranceMaterials {
  const concreteMap = concreteTexture(random, 'precast');
  return {
    concrete: new THREE.MeshStandardMaterial({ map: concreteMap, roughness: 0.95 }),
    galv: new THREE.MeshStandardMaterial({ map: galvanisedTexture(random, 'dull'), color: 0xe4e4df, roughness: 0.72, metalness: 0.15 }), // galvanising gone dull and chalky: pale, not shiny
    paint: new THREE.MeshStandardMaterial({ map: rustyPaintTexture(random, '#a88a3e'), roughness: 0.85, metalness: 0.15 }), // a barrier's yellow, mostly rust now
    // Reflective tape gives back far more of a lamp than paint does: lit like everything else (dark with no light on it), but its colour taken past
    // white, so a headlamp's light comes back off it brighter than off the board or the paint round it.
    tape: new THREE.MeshStandardMaterial({ map: reflectiveTapeTexture('hazard'), color: new THREE.Color(TAPE_GAIN, TAPE_GAIN, TAPE_GAIN), roughness: 0.12, metalness: 0 }),
    tapeWhite: new THREE.MeshStandardMaterial({ map: reflectiveTapeTexture('white'), color: new THREE.Color(TAPE_GAIN, TAPE_GAIN, TAPE_GAIN), roughness: 0.12, metalness: 0 }),
    ...lockMaterials(),
    earth: new THREE.MeshStandardMaterial({ color: 0x55462f, roughness: 1 }),
    heightPlate: new THREE.MeshStandardMaterial({ map: heightPlateTexture('2.1m'), roughness: 0.35 }),
  };
}

/**
 * Old paint on steel gone mostly to rust, one tile 0.6 m: the paint (`base`) left in faded islands over orange-brown rust, with darker pitting and
 * streaks running down. For a barrier, a post or anything painted and left out for years.
 */
export function rustyPaintTexture(random: () => number, base: string): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7c4a2a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '150,82,40' : '96,52,30'},${0.3 + random() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 3 + random() * 12, 2 + random() * 8, random() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = base; // what is left of the paint
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = 0.7 + random() * 0.3;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 6 + random() * 20, 4 + random() * 14, random() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 30; i++) {
      const x = random() * w;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(90,44,20,0.5)');
      g.addColorStop(1, 'rgba(90,44,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, random() * h * 0.5, 1 + random() * 2, h * 0.5);
    }
  });
}

/** Bolt heads (the detail kit's) at `points` ([x, y, z] in the parts' frame), each facing along `normal`; `kind` 'dome' for a screw's round head. */
export function addBolts(
  parts: Parts, material: THREE.Material, points: Vec3[], normal: Vec3, size = 0.016, { washer = true, kind = 'hex' }: { washer?: boolean, kind?: string } = {},
): void {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().fromArray(normal).normalize());
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  for (const [x, y, z] of points) {
    const geo = boltGeometry({ size, kind, washer });
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2)); // so it merges with the textured parts it holds on
    parts.add(material, geo, x, y, z, e.x, e.y, e.z);
  }
}

/**
 * The hinges that hang a gate leaf on a post, in the gate's frame (x along the gate, z out): at each of `heights`, a strap bolted through the post's face
 * at `postFace` and a collar round the leaf's hinge stile at `stileX`.
 */
export function addHinges(parts: Parts, mats: Pick<EntranceMaterials, 'galv' | 'dark'>, postFace: number, stileX: number, heights: number[], y0 = 0): void {
  const side = Math.sign(postFace - stileX) || 1;
  for (const hy of heights) {
    const len = Math.abs(postFace - stileX) + 0.05;
    parts.add(mats.galv, worldBox(len, 0.045, 0.06, 0.3), (postFace + stileX) / 2 + side * 0.015, y0 + hy, 0);
    parts.add(mats.dark, new THREE.CylinderGeometry(0.034, 0.034, 0.07, 10), stileX, y0 + hy, 0);
    addBolts(parts, mats.galv, [[postFace + side * 0.06, y0 + hy, 0.155]], [0, 0, 1], 0.014);
  }
}

/** One chain link: an oval ring 5 cm long, its long way along local x. */
function linkGeometry(): THREE.BufferGeometry {
  return new THREE.TorusGeometry(0.016, 0.0045, 5, 10).scale(1.55, 1, 1);
}

/** Places a link at `p` along `dir`, its ring upright (`upright`) or flat, as alternate links of a chain lie. */
function placeLink(parts: Parts, material: THREE.Material, p: Vec3, dir: Vec3, upright: boolean): void {
  const x = new THREE.Vector3().fromArray(dir).normalize();
  const flat = new THREE.Vector3(-x.z, 0, x.x).normalize();
  const y = upright ? new THREE.Vector3(0, 1, 0) : flat;
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  const geo = linkGeometry().applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z));
  parts.add(material, geo, p[0], p[1], p[2]);
}

const LINK = 0.036; // m from one link of a chain laid along a line to the next

/** A chain of real links along `at` (a point for each `t` from 0 to 1), alternate links on edge. */
export function chainAlong(parts: Parts, mat: THREE.Material, at: (t: number) => THREE.Vector3, long: number): void {
  const n = 2 * Math.round(long / LINK / 2);
  for (let i = 0; i < n; i++) {
    const p = at(i / n);
    const d = at((i + 1) / n).sub(at((i - 1) / n));
    placeLink(parts, mat, [p.x, p.y, p.z], [d.x, d.y, d.z], i % 2 === 0);
  }
}

/**
 * A chain wrapped round two gate stiles `apart` m apart at height `y` (the gate's frame: x along it, z out), and a padlock through its front links
 * with a short tail hanging under it. Returns where the lock hangs.
 */
export function addChainAndLock(parts: Parts, mats: LockMaterials, y: number, apart: number): At {
  const a = apart / 2 + 0.05;
  const b = 0.05;
  const n = 2 * Math.max(8, Math.round((Math.PI * Math.sqrt((a * a + b * b) * 2)) / 0.084)); // link to link round the wrap, however far apart the stiles (#1003's container)
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    const p = [a * Math.cos(t), y + 0.012 * Math.sin(t * 3), b * Math.sin(t)];
    const dir = [-a * Math.sin(t), 0, b * Math.cos(t)];
    placeLink(parts, mats.chain, p, dir, i % 2 === 0);
  }
  // The tail, hanging from the front of the wrap.
  for (let i = 0; i < 5; i++) placeLink(parts, mats.chain, [0.012 * Math.sin(i), y - 0.05 - i * 0.045, b + 0.008], [0.05, -1, 0.02], i % 2 === 0);
  // The padlock, its shackle up through the wrap's front links.
  return addPadlock(parts, mats, 0.03, y - 0.085, b + 0.02);
}

/**
 * A laminated padlock hanging at (x, y, z) (its body's middle), its face towards +z: a body of thin plates (each with its edge), a dark keyway, and
 * its shackle up from the body (through whatever it locks). `mats.lock` and `mats.dark`. Returns where it hangs.
 */
export function addPadlock(parts: Parts, mats: Pick<LockMaterials, 'lock' | 'dark'>, x: number, y: number, z: number): At {
  for (let k = 0; k < 5; k++) parts.add(mats.lock, worldBox(0.046, 0.0085, 0.024, 0.1), x, y - 0.02 + k * 0.0095, z);
  parts.add(mats.dark, worldBox(0.006, 0.014, 0.004, 0.1), x, y - 0.012, z + 0.0135);
  parts.add(mats.lock, new THREE.TorusGeometry(0.014, 0.0035, 5, 10, Math.PI), x, y + 0.024, z);
  return { x, y, z };
}

/** A square section `w` across chamfered `c`, `l` long along local x, centred: the body of an interlocking block. */
function blockBody(l: number, w: number, c: number): THREE.BufferGeometry {
  return chamferedPostGeometry(w, l, c, l).translate(0, -l / 2, 0).rotateZ(Math.PI / 2); // one tile along it, so the texture's seam is not a course of bricks
}

/**
 * An interlocking concrete block (1.6 by 0.8 by 0.8 m) on the ground at `y` under its middle, turned `yaw` (its length along local x) and tipped `tilt`:
 * a chamfered body, two studs on top for the next one up, and a rusty lifting eye cast into it. A few centimetres sunk, as it was dropped.
 */
export function addConcreteBlock(
  parts: Parts, mats: Pick<EntranceMaterials, 'concrete' | 'chain'>, x: number, y: number, z: number, yaw: number, tilt = 0, { l = 1.6, w = 0.8 }: { l?: number, w?: number } = {},
): void {
  const local = new THREE.Group(); // only for the matrix
  local.position.set(x, y + w / 2 - 0.04, z);
  local.rotation.set(0, yaw, tilt, 'YXZ');
  local.updateMatrix();
  const p = (geo: THREE.BufferGeometry) => geo.applyMatrix4(local.matrix);
  parts.add(mats.concrete, p(blockBody(l, w, 0.035)));
  for (const sx of [-l / 4, l / 4]) parts.add(mats.concrete, p(new THREE.CylinderGeometry(0.13, 0.15, 0.08, 14).translate(sx, w / 2 + 0.038, 0)));
  parts.add(mats.chain, p(new THREE.TorusGeometry(0.06, 0.012, 6, 12, Math.PI).translate(0, w / 2 - 0.012, 0)));
}

/**
 * A height barrier across a way, in its own frame (x along it, z out): two square posts `span` m either side of the middle, each standing on its own
 * ground (`groundL`, `groundR`, heights relative to the frame's origin), a beam across their fronts with its underside `clear` m over the higher ground, bolted
 * through angle cleats, reflective bands on the beam and the posts, and the limit plate on the beam's middle, nothing below its underside.
 */
export function addHeightBarrier(
  parts: Parts, mats: EntranceMaterials, span: number, groundL: number, groundR: number,
  { clear = 2.1, post = 0.15, beam = 0.18 }: { clear?: number, post?: number, beam?: number } = {},
): { beamY: number, lowest: number } {
  const beamY = Math.max(groundL, groundR) + clear + beam / 2;
  const top = beamY + beam / 2 + 0.06;
  for (const [sx, gy] of [[-span, groundL], [span, groundR]]) {
    const h = top - gy + 0.35;
    parts.add(mats.paint, worldBox(post, h, post, 0.6), sx, gy - 0.35 + h / 2, 0);
    parts.add(mats.paint, worldBox(post + 0.04, 0.012, post + 0.04, 0.3), sx, top + 0.006, 0); // the cap plate
    parts.add(mats.concrete, new THREE.CylinderGeometry(0.22, 0.27, 0.1, 12), sx, gy + 0.02, 0); // the footing's concrete showing
    for (const by of [0.55, 1.0, 1.55]) parts.add(mats.tape, worldBox(post + 0.008, 0.2, post + 0.008, 0.4, 0.2), sx, gy + by, 0); // reflective bands round the post
    parts.add(mats.paint, worldBox(post + 0.02, beam + 0.08, 0.01, 0.3), sx, beamY, post / 2 + 0.005); // the cleat the beam is bolted to
    addBolts(parts, mats.galv, [[sx - 0.045, beamY + 0.05, post / 2 + 0.07], [sx + 0.045, beamY - 0.05, post / 2 + 0.07]], [0, 0, 1], 0.015);
  }
  const len = span * 2 + post + 0.1;
  parts.add(mats.paint, worldBox(len, beam, 0.11, 0.6), 0, beamY, post / 2 + 0.065);
  // Reflective bands round the beam, every half metre or so: the barrier's warning at night.
  const bands = Math.max(3, Math.round(len / 0.9));
  for (let i = 0; i < bands; i++) {
    const bx = -len / 2 + 0.35 + (i * (len - 0.7)) / Math.max(1, bands - 1);
    parts.add(mats.tape, worldBox(0.5, beam + 0.008, 0.118, 0.4, 0.2), bx, beamY, post / 2 + 0.065);
  }
  // The limit plate bolted to the beam's face, its foot level with the beam's underside and the rest standing up over it: hung below, it would
  // itself be the lowest thing over the way and make the barrier lower than it says (Jamie, walking the Old Pit, #1202).
  const plateY = beamY - beam / 2 + 0.21; // the backing's foot (0.42 tall) on the underside's line
  parts.add(mats.galv, worldBox(0.42, 0.42, 0.008, 0.4), 0, plateY, post / 2 + 0.135);
  parts.add(mats.heightPlate, new THREE.PlaneGeometry(0.4, 0.4), 0, plateY, post / 2 + 0.144);
  for (const sx of [-0.12, 0.12]) parts.add(mats.dark, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 8), sx, beamY, post / 2 + 0.144, Math.PI / 2, 0, 0); // its bolts through the beam
  return { beamY, lowest: beamY - beam / 2 };
}

/**
 * A works sign in its own frame (x across it, z out): a galvanised board `w` by `h` with its edges folded back, `face` the lettered material on its
 * front, a reflective white edge round the face, on two square posts with clamps and caps, each post on its own ground (`groundL`, `groundR`).
 */
export function addSignBoard(
  parts: Parts, mats: EntranceMaterials, face: THREE.Material, { w = 1.5, h = 1.0, bottom = 0.95, post = 0.06 }: { w?: number, h?: number, bottom?: number, post?: number } = {},
  groundL = 0, groundR = 0,
): { y0: number } {
  const g = Math.min(groundL, groundR);
  const y0 = g + bottom;
  const px = w / 2 - 0.18;
  for (const [sx, gy] of [[-px, groundL], [px, groundR]]) {
    const top = y0 + h + 0.05;
    parts.add(mats.galv, worldBox(post, top - gy + 0.4, post, 0.5), sx, (top + gy - 0.4) / 2, 0);
    parts.add(mats.dark, worldBox(post + 0.008, 0.02, post + 0.008, 0.1), sx, top + 0.01, 0); // a plastic cap
    parts.add(mats.earth, new THREE.CylinderGeometry(0.09, 0.13, 0.06, 8), sx, gy + 0.005, 0);
    for (const cy of [y0 + 0.2, y0 + h - 0.2]) {
      parts.add(mats.galv, worldBox(0.11, 0.045, 0.03, 0.2), sx, cy, post / 2 + 0.006); // the clamp
      addBolts(parts, mats.galv, [[sx - 0.035, cy, post / 2 + 0.022], [sx + 0.035, cy, post / 2 + 0.022]], [0, 0, 1], 0.011);
    }
  }
  const bz = post / 2 + 0.03;
  parts.add(mats.galv, worldBox(w - 0.01, h - 0.01, 0.012, 0.5), 0, y0 + h / 2, bz); // 5 mm inside its folded edge all round
  // The folded edge, standing back behind the board: its front inside the board and its back clear of the posts, the sides between the top and bottom.
  for (const [ex, ey, ew, eh] of [[0, h / 2 - 0.0125, w, 0.025], [0, -h / 2 + 0.0125, w, 0.025], [w / 2 - 0.0125, 0, 0.025, h - 0.05], [-w / 2 + 0.0125, 0, 0.025, h - 0.05]]) {
    parts.add(mats.galv, worldBox(ew, eh, 0.025, 0.3), ex, y0 + h / 2 + ey, bz + 0.002 - 0.0125);
  }
  const fz = bz + 0.006 + 0.004; // the lettered face, 4 mm proud of the board so the two never fight
  parts.add(face, new THREE.PlaneGeometry(w - 0.02, h - 0.02), 0, y0 + h / 2, fz);
  // The reflective edge round the face, its back 4 mm proud of the face.
  const t = 0.035;
  for (const [ex, ey, ew, eh] of [[0, h / 2 - t / 2 - 0.012, w - 0.03, t], [0, -h / 2 + t / 2 + 0.012, w - 0.03, t], [w / 2 - t / 2 - 0.012, 0, t, h - 0.1], [-w / 2 + t / 2 + 0.012, 0, t, h - 0.1]]) {
    parts.add(mats.tapeWhite, worldBox(ew, eh, 0.004, 0.4, 0.1), ex, y0 + h / 2 + ey, fz + 0.006);
  }
  return { y0 };
}

// Plants and litter ---------------------------------------------------------------------------------------------------------------------------

/** m: the card a buddleia's shoot is painted on, its foot at the middle of the bottom. */
const SHOOT = { w: 0.44, h: 0.82 };
/** The columns of a buddleia's page, across it: a shoot in flower, one gone over to brown, one with leaves alone, and the canes' bark. */
const BUSH_PAGE = { flower: [0, 0.32], over: [0.32, 0.64], leafy: [0.64, 0.96], bark: [0.965, 1] } as const;
type ShootKind = 'flower' | 'over' | 'leafy';
const PAGE = { w: 1024, h: 512, gutter: 6 }; // px: about 1.5 mm to a texel on a shoot, what a screen shows of one from 2 m; a clear gutter round each

/**
 * One shoot of buddleia from the side, painted in metres: a pale square stem, pairs of long lance leaves set opposite all the way up and arching over at their
 * tips, grey-green with a pale midrib, one here and there turned to show its felted white underside, and at the tip a long tapering flower head, a smaller one
 * held close either side of its foot (`flower` lilac, each floret with its orange eye, `over` the brown seed heads that stay on it), or young leaves (`leafy`). After
 * photographs of Buddleja davidii on Wikimedia Commons.
 */
function paintShoot(g: CanvasRenderingContext2D, kind: ShootKind, rnd: () => number): void {
  const pick = (list: readonly string[]): string => list[Math.floor(rnd() * list.length)] ?? '#ffffff';
  const top = kind === 'leafy' ? 0.7 : 0.5; // m up it that the leaves stop
  const stem = bentLine(0, 0, Math.PI / 2, top, 0.06, 8);
  const lance = (from: Along, side: number, len: number, up: number, droop: number): void => {
    const line = bentLine(from.p[0], from.p[1], from.a - side * (Math.PI / 2 - up), len, droop, 10);
    const half = (t: number): number => len * 0.125 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t), 0.72)), 0.9);
    const under = rnd() < 0.2;
    const paint = under ? { fill: '#aab59c', light: '#c3cbb6', rib: '#8b987c' } : { fill: pick(['#46603c', '#4f6a44', '#58744b']), light: pick(['#64815a', '#6e8a62', '#768f69']), rib: '#a3b390' };
    leaf(g, line, half, { ...paint, teeth: 14, cut: 0.05 });
    for (let t = 0.16; t < 0.84; t += 0.085) { // its side veins, sunk in it
      const { p: [x, y], a } = sprigAt(line, t);
      for (const s of [-1, 1]) band(g, bentLine(x, y, a + s * 0.85, half(t) * 1.05, 0, 2), 0.0016, 0.0008, under ? '#98a48a' : '#456039');
    }
  };
  const nodes = kind === 'leafy' ? 7 : 5;
  for (const behind of [true, false]) {
    if (!behind) band(g, stem, 0.011, 0.005, '#8a8a62');
    for (let n = 0; n < nodes; n++) {
      if ((n % 2 === 1) !== behind) continue; // every other pair stands across the first, seen shorter and behind the stem
      const f = (n + 0.7) / nodes;
      const at = sprigAt(stem, f);
      const len = (0.235 - 0.08 * f) * (0.88 + rnd() * 0.24);
      for (const side of [-1, 1]) lance(at, side, behind ? len * 0.8 : len, (behind ? 0.75 : 0.45) + rnd() * 0.25 + f * 0.2, 0.75 + rnd() * 0.5);
    }
  }
  const tip = sprigAt(stem, 1);
  if (kind === 'leafy') {
    for (const [side, up] of [[-1, 1.2], [1, 1.2], [-1, 0.8], [1, 0.8]]) lance(tip, side, 0.08 + rnd() * 0.02, up, 0.3);
    return;
  }
  const tones = kind === 'flower' ? { back: ['#6a4a92', '#5f4286'], front: ['#8f68b8', '#a07cc6', '#b294d2', '#9870bd'], eye: '#e0a24a' } : { back: ['#4d3a28', '#43321f'], front: ['#6d523a', '#7c6044', '#5c4530'], eye: '#8a7050' };
  const head = (line: readonly Along[], wide: number, count: number): void => { // clusters of florets round a spike, closer and smaller to its tip
    band(g, line, 0.006, 0.002, kind === 'flower' ? '#7f8a5a' : '#5f4a34');
    for (let i = 0; i < count; i++) {
      const t = Math.pow(rnd(), 0.85);
      const { p: [x, y], a } = sprigAt(line, t);
      const whorl = 0.8 + 0.2 * Math.cos(t * 60); // in rings up it, so its edge is lumpy and not a smooth cone
      const half = wide * (1 - t * 0.68) * whorl;
      const off = (rnd() + rnd() - 1) * half * 1.15;
      const [fx, fy] = [x - Math.sin(a) * off, y + Math.cos(a) * off];
      const r = 0.0056 - 0.0016 * t;
      dot(g, fx, fy, r, pick(i < count * 0.4 ? tones.back : tones.front));
      if (i > count * 0.6 && t < 0.7) dot(g, fx, fy, r * 0.3, tones.eye);
    }
  };
  for (const side of [-1, 1]) head(bentLine(tip.p[0], tip.p[1] - 0.02, Math.PI / 2 - side * 0.34, 0.1, 0.2, 6), 0.022, 130);
  head(bentLine(tip.p[0], tip.p[1], Math.PI / 2 - 0.05, 0.27, 0.35, 10), 0.046, 860);
}

/** Paints a buddleia's page: its three shoots, each in its own column clear of the next, and the canes' ragged pale bark. */
function drawBuddleia(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.clearRect(0, 0, w, h);
  for (const kind of ['flower', 'over', 'leafy'] as const) {
    const [x0, x1] = BUSH_PAGE[kind].map((u) => u * w);
    g.save();
    g.beginPath();
    g.rect(x0 + PAGE.gutter, PAGE.gutter, x1 - x0 - 2 * PAGE.gutter, h);
    g.clip();
    g.setTransform((x1 - x0) / SHOOT.w, 0, 0, -h / SHOOT.h, (x0 + x1) / 2, h);
    paintShoot(g, kind, stream(1567, 'buddleiaPage', kind));
    g.restore();
  }
  const rnd = stream(1567, 'buddleiaBark');
  const [b0, b1] = BUSH_PAGE.bark.map((u) => u * w);
  g.fillStyle = '#8f7d63';
  g.fillRect(b0, 0, b1 - b0, h);
  for (let i = 0; i < 150; i++) { // long strips of it, peeling
    g.fillStyle = ['rgba(92,74,54,0.6)', 'rgba(176,160,134,0.55)', 'rgba(70,56,42,0.5)'][i % 3];
    g.fillRect(b0 + rnd() * (b1 - b0), rnd() * h, 1 + rnd() * 2, 20 + rnd() * 70);
  }
}

let bushMaterial: THREE.MeshLambertMaterial | null = null;
/** A buddleia's one material, its page drawn once for every bush: the canes' bark and the shoots, cut out where it is clear, both faces lit alike. */
export function buddleiaMaterials(): BuddleiaMaterials {
  bushMaterial ??= litFromAbove(new THREE.MeshLambertMaterial({ map: canvasTexture(PAGE.w, PAGE.h, drawBuddleia), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  return { bush: bushMaterial };
}

/** Numbers the bush drew from its place's stream before it had one of its own (#1567): one for how many canes it had, 8 to 11, and 40 for each. */
export function skipOldBuddleia(random: () => number): void {
  skipDraws(random, (8 + Math.floor(random() * 4)) * 40);
}

/** One buddleia's triangles as they are laid. */
class Bush {
  readonly pos: number[] = [];
  readonly uv: number[] = [];
  readonly normal: number[] = [];
  readonly color: number[] = [];

  /** A quad's corners, `a` and `b` along its foot and `c` and `d` over them, each a point, its uv and which way it is lit from. */
  quad(corners: ReadonlyArray<{ p: THREE.Vector3; uv: readonly [number, number]; n: THREE.Vector3; shade: THREE.Color }>): void {
    for (const i of [0, 1, 3, 0, 3, 2]) {
      const { p, uv, n, shade } = corners[i];
      this.pos.push(p.x, p.y, p.z);
      this.uv.push(...uv);
      this.normal.push(n.x, n.y, n.z);
      this.color.push(shade.r, shade.g, shade.b);
    }
  }

  geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', this.pos, 3], ['normal', this.normal, 3], ['uv', this.uv, 2], ['color', this.color, 3]] as const) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    return geo;
  }
}

/**
 * A buddleia bush about `h` m tall at (x, y, z): peeling canes arching up and out from a woody foot, and all over them shoots off its page (`paintShoot`), each bent
 * over by its own weight, the ones at the canes' ends in flower or gone over to brown, thick enough that the canes show only low down. Into `parts`, dealt from a
 * stream of its own by where it stands; `random` gives up the numbers its place's stream always gave it, so nothing after it moves.
 */
export function addBuddleia(parts: Parts, mats: BuddleiaMaterials, x: number, y: number, z: number, h: number, random: () => number): void {
  skipOldBuddleia(random);
  const own = stream(1567, 'buddleia', x.toFixed(2), z.toFixed(2));
  const bush = new Bush();
  const up = new THREE.Vector3(0, 1, 0);
  const heart = new THREE.Vector3(0, h * 0.12, 0);
  const size = Math.min(1, 0.5 + h * 0.2); // a young bush's shoots are shorter, but not by as much as it is
  /** Lit from outside the bush and above, so it is a round crown and not a heap of cards; by `lean`, how far each shoot faces up, so snow lies on some and not others. */
  const litFrom = (p: THREE.Vector3, lean: number): THREE.Vector3 => p.clone().sub(heart).setY(Math.max(0, p.y - heart.y) * 0.45).normalize().addScaledVector(up, lean).normalize();
  /** Darker in its heart and at its foot, where its own leaves shade it. */
  const shadeAt = (p: THREE.Vector3, k: number): THREE.Color => {
    const out = Math.min(1, Math.hypot(p.x, p.z) / (h * 0.45) * 0.6 + Math.max(0, p.y / h) * 0.6);
    const v = (0.5 + 0.5 * out) * k;
    return new THREE.Color(v, v, v * 0.97);
  };
  const shoot = (foot: THREE.Vector3, along: THREE.Vector3, kind: ShootKind, k: number, roll: number): void => {
    const [u0, u1] = BUSH_PAGE[kind].map((u, i) => u + ((i ? -1 : 1) * PAGE.gutter) / PAGE.w);
    const [a, b] = own() < 0.5 ? [u0, u1] : [u1, u0];
    const d = along.clone().normalize();
    const side = new THREE.Vector3().crossVectors(d, up).normalize().applyAxisAngle(d, roll).multiplyScalar((SHOOT.w * k) / 2);
    const tone = 0.86 + own() * 0.14;
    const lean = own() * 0.75 - 0.25;
    let p = foot.clone();
    let row = [-1, 1].map((s) => p.clone().addScaledVector(side, s));
    for (let i = 0; i < 3; i++) {
      const next = p.clone().addScaledVector(d, (SHOOT.h * k) / 3);
      const over = [-1, 1].map((s) => next.clone().addScaledVector(side, s));
      bush.quad([...row, ...over].map((q, c) => ({ p: q, uv: [c % 2 ? b : a, (i + (c > 1 ? 1 : 0)) / 3 * (1 - PAGE.gutter / PAGE.h)] as const, n: litFrom(q, lean), shade: shadeAt(q, tone) })));
      if (i === 2 && kind !== 'leafy') { // its flower head again, across the first, so it is as thick from the side
        const across = side.clone().applyAxisAngle(d, Math.PI / 2).multiplyScalar(0.55);
        const mid = (u0 + u1) / 2;
        const head = [p, next].flatMap((q) => [-1, 1].map((s) => q.clone().addScaledVector(across, s)));
        bush.quad(head.map((q, c) => ({ p: q, uv: [mid + (c % 2 ? 0.275 : -0.275) * (b - a), (i + (c > 1 ? 1 : 0)) / 3 * (1 - PAGE.gutter / PAGE.h)] as const, n: litFrom(q, lean), shade: shadeAt(q, tone) })));
      }
      [p, row] = [next, over];
      d.y -= 0.24; // over by its own weight
      d.normalize();
    }
  };
  const canes = 12 + Math.floor(own() * 3);
  for (let s = 0; s < canes; s++) {
    const yaw = (s / canes) * TAU + (own() - 0.5) * 0.5;
    // By turns one stood up in the middle, one arching out from it and one low down round the foot.
    const [out, tall] = [[0.1 + own() * 0.12, 0.7 + own() * 0.12], [0.26 + own() * 0.14, 0.52 + own() * 0.14], [0.28 + own() * 0.1, 0.34 + own() * 0.14]][s % 3].map((v) => v * h);
    const way = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    /** The cane `t` of the way up it: steep from the foot and leaning out further the higher it goes. */
    const at = (t: number): THREE.Vector3 => way.clone().multiplyScalar(0.05 + out * Math.pow(Math.max(0, t), 1.5)).setY(-0.1 + (tall + 0.1) * Math.sin((t * Math.PI) / 2 * 0.86) / Math.sin((Math.PI / 2) * 0.86));
    const going = (t: number): THREE.Vector3 => at(t + 0.02).sub(at(t - 0.02)).normalize();
    const ring = (t: number): Array<{ p: THREE.Vector3; n: THREE.Vector3 }> => {
      const [c, d] = [at(t), going(t)];
      const e = new THREE.Vector3().crossVectors(d, up).normalize();
      const f = new THREE.Vector3().crossVectors(e, d);
      const r = (0.021 - 0.014 * t) * (0.5 + h * 0.22);
      return Array.from({ length: 5 }, (_, i) => {
        const n = e.clone().multiplyScalar(Math.cos((i / 4) * TAU)).addScaledVector(f, Math.sin((i / 4) * TAU));
        return { p: c.clone().addScaledVector(n, r), n };
      });
    };
    const [v0, v1] = BUSH_PAGE.bark;
    for (let i = 0, low = ring(0); i < 5; i++) {
      const high = ring((i + 1) / 5);
      for (let k = 0; k < 4; k++) {
        bush.quad([low[k], low[k + 1], high[k], high[k + 1]].map((q, c) => ({ ...q, uv: [v0 + 0.004 + (v1 - v0 - 0.008) * ((k + (c % 2)) / 4), (i + (c > 1 ? 1 : 0)) / 5] as const, shade: shadeAt(q.p, 0.95) })));
      }
      low = high;
    }
    // Its shoots, turn about up it from low down, and three at its end, one going on and one either side.
    for (let k = 0; k < 9; k++) {
      const t = 0.16 + (k / 9) * 0.79;
      const a = yaw + (k % 2 ? 1 : -1) * (0.5 + own() * 1.1);
      const along = new THREE.Vector3(Math.cos(a), 0.5 + own() * 0.5 + t * 0.2, Math.sin(a));
      const deal = own();
      const kind = t < 0.5 || deal < 0.4 ? 'leafy' : deal < 0.85 ? 'flower' : 'over';
      shoot(at(t), along, kind, size * (0.68 + own() * 0.25), (own() - 0.5) * 2.2);
    }
    for (const turn of [-0.6, 0.05, 0.6]) {
      const along = going(1).applyAxisAngle(up, turn + (own() - 0.5) * 0.3).addScaledVector(up, 0.45);
      shoot(at(1 - Math.abs(turn) * 0.06), along, own() < 0.72 ? 'flower' : 'over', size * (0.85 + own() * 0.2), (own() - 0.5) * 1.6);
    }
  }
  parts.add(mats.bush, bush.geometry(), x, y, z);
}

/** The litter's materials: a faded can, a foil crisp packet, a white carrier bag and green bottle glass. */
export function litterMaterials(random: () => number): LitterMaterials {
  const can = canvasTexture(64, 32, (ctx, w, h) => {
    ctx.fillStyle = '#b9bcbd';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = random() < 0.5 ? '#a8463e' : '#3f5f8c'; // a faded label, no maker's name
    ctx.fillRect(0, 5, w, h - 10);
    ctx.fillStyle = 'rgba(240,240,236,0.6)';
    ctx.fillRect(0, h / 2 - 2, w, 4);
  });
  const foil = canvasTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#c9b13c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a42b2b';
    ctx.fillRect(4, 10, w - 8, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(0, 0, w, 3);
  });
  return {
    can: new THREE.MeshStandardMaterial({ map: can, roughness: 0.35, metalness: 0.6 }),
    packet: new THREE.MeshStandardMaterial({ map: foil, roughness: 0.3, metalness: 0.5 }),
    bag: new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.55 }),
    bottle: new THREE.MeshStandardMaterial({ color: 0x2f5a34, roughness: 0.15, metalness: 0.1 }),
  };
}

/** One bit of litter of `kind` ('can', 'packet', 'bag', 'bottle') at (x, y, z), lying or snagged as it fell: `tip` 0..1 deals how. */
export function addLitter(parts: Parts, mats: LitterMaterials, kind: string, x: number, y: number, z: number, yaw: number, tip: number): void {
  if (kind === 'can') {
    const can = new THREE.CylinderGeometry(0.033, 0.033, 0.115, 12);
    if (tip < 0.5) can.scale(1, 0.45, 1.15); // trodden flat
    parts.add(mats.can, can, x, y + 0.03, z, Math.PI / 2, yaw, 0);
  } else if (kind === 'packet') {
    const packet = new THREE.BoxGeometry(0.13, 0.012, 0.19);
    const p = packet.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.01 * Math.sin(p.getX(i) * 30) + 0.012 * Math.sin(p.getZ(i) * 21)); // crumpled
    packet.computeVertexNormals();
    parts.add(mats.packet, packet, x, y + 0.01, z, 0.2 + tip * 0.9, yaw, 0.3);
  } else if (kind === 'bag') {
    const bag = new THREE.IcosahedronGeometry(0.12, 1);
    const p = bag.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.25 * Math.sin(p.getX(i) * 41 + p.getY(i) * 17) + 0.2 * Math.sin(p.getZ(i) * 29);
      p.setXYZ(i, p.getX(i) * k * 1.4, p.getY(i) * k * 0.8, p.getZ(i) * k);
    }
    bag.computeVertexNormals();
    parts.add(mats.bag, bag, x, y, z, 0.4, yaw, 0.2);
    parts.add(mats.bag, new THREE.TorusGeometry(0.05, 0.008, 4, 10, Math.PI), x + 0.1 * Math.cos(yaw), y + 0.08, z - 0.1 * Math.sin(yaw), 0, yaw, 0.6); // a handle caught on a twig
  } else {
    parts.add(mats.bottle, new THREE.CylinderGeometry(0.036, 0.036, 0.2, 12), x, y + 0.035, z, Math.PI / 2, yaw, 0);
    parts.add(mats.bottle, new THREE.CylinderGeometry(0.013, 0.033, 0.08, 10), x + 0.14 * Math.cos(yaw), y + 0.035, z - 0.14 * Math.sin(yaw), 0, yaw, Math.PI / 2);
  }
}

// The ground ------------------------------------------------------------------------------------------------------------------------------------

/**
 * A drape over the ground: `rows` across a way ([{ u, left, right }], metres out and the edges' offsets along), `cols` points across each, set in
 * `frame` (pitEntrance.js `frameOf`) on `groundY` raised `lift` m less `dip(u, v)`, with a skirt down into the ground along both edges and at the
 * first row so its edge has a face and no gap shows. `uvOf(u, v)` gives each point's texture place.
 */
export function drapeGeometry(rows: Array<{ u: number, left: number, right: number }>, { frame, groundY, lift = 0.05, dip = () => 0, cols = 24, uvOf, skirt = 0.08, endSkirt = false }: {
  frame: Pick<GateFrame, 'at' | 'toFrame'>, groundY: (x: number, z: number) => number, lift?: number, dip?: (u: number, v: number) => number, cols?: number,
  uvOf: (u: number, v: number) => number[], skirt?: number, endSkirt?: boolean,
}): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const vert = (u: number, v: number, down = 0) => {
    const p = frame.at(u, v);
    pos.push(p.x, groundY(p.x, p.z) + (down ? -down : lift - dip(u, v)), p.z);
    uv.push(...uvOf(u, v));
    return pos.length / 3 - 1;
  };
  const grid = rows.map((r) => Array.from({ length: cols + 1 }, (_, k) => vert(r.u, r.left + ((r.right - r.left) * k) / cols)));
  for (let i = 0; i + 1 < grid.length; i++) {
    for (let k = 0; k < cols; k++) {
      const a = grid[i][k];
      const b = grid[i][k + 1];
      const c = grid[i + 1][k];
      const d = grid[i + 1][k + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  // The skirts: each edge's points again, down in the ground, joined to the edge.
  const skirtAlong = (pick: (row: number[]) => number) => {
    const top = grid.map(pick);
    const low = rows.map((r, i) => {
      const k = top[i];
      const p = [pos[k * 3], pos[k * 3 + 2]];
      const fr = frame.toFrame(p[0], p[1]);
      return vert(fr.u, fr.v, skirt);
    });
    return { top, low };
  };
  const left = skirtAlong((row) => row[0]);
  const right = skirtAlong((row) => row[cols]);
  for (let i = 0; i + 1 < rows.length; i++) {
    index.push(left.top[i], left.low[i], left.top[i + 1], left.top[i + 1], left.low[i], left.low[i + 1]);
    index.push(right.top[i], right.top[i + 1], right.low[i], right.top[i + 1], right.low[i + 1], right.low[i]);
  }
  const first = grid[0].map((k) => {
    const fr = frame.toFrame(pos[k * 3], pos[k * 3 + 2]);
    return vert(fr.u, fr.v, skirt);
  });
  for (let k = 0; k < cols; k++) index.push(grid[0][k], grid[0][k + 1], first[k], grid[0][k + 1], first[k + 1], first[k]);
  if (endSkirt) {
    // A slab with an edge all round (#1003, the pit container's hardstanding) has one at its last row too.
    const n = grid.length - 1;
    const last = grid[n].map((k) => {
      const fr = frame.toFrame(pos[k * 3], pos[k * 3 + 2]);
      return vert(fr.u, fr.v, skirt);
    });
    for (let k = 0; k < cols; k++) index.push(grid[n][k], last[k], grid[n][k + 1], grid[n][k + 1], last[k], last[k + 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A loose lump of broken tarmac, about `size` m across and 4 cm thick, with a ragged outline and its edges just softened: `shape` 0..1 deals the outline. */
export function tarmacChunkGeometry(size: number, shape: number): THREE.BufferGeometry {
  const n = 6 + Math.floor(shape * 3);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const r = size * 0.5 * (0.7 + 0.3 * Math.sin(i * 2.3 + shape * 9) * Math.cos(i * 1.1 + shape * 4));
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.032, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Some of the kit's pieces put into a `Parts`, and what it builds. */
function sampleParts(add: (parts: Parts) => void): THREE.Group {
  const parts = new Parts();
  add(parts);
  return parts.build();
}

/** What the entrance kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'The entrance',
  helpers: { skipOldBuddleia: 'drops the numbers a buddleia drew from its place\'s stream before it had its own; addBuddleia calls it' },
  about: 'The way into a yard or a works off a lane: chain and padlock, hinges, concrete blocks, a height barrier, a works sign, buddleia, litter, tarmac',
  pieces: [
    {
      name: 'lockMaterials', about: 'A chain\'s and a padlock\'s materials: chain gone brown, the lock\'s steel, its dark keyway', takes: 'nothing',
      sample: () => sideBySide(Object.values(lockMaterials()).map((m) => materialBall(m)), 0.05),
    },
    {
      name: 'entranceMaterials', about: 'The kit\'s materials, all lit: dull galvanising, precast concrete, rusty yellow paint, reflective tape, chain and lock steel, earth', takes: 'random',
      sample: () => sideBySide(Object.values(entranceMaterials(sampleRandom())).map((m) => materialBall(m)), 0.05),
    },
    {
      name: 'rustyPaintTexture', about: 'Old paint on steel gone mostly to rust, one tile 0.6 m, for a barrier or a post left out for years', takes: 'random, base colour',
      sample: () => texturePanel(rustyPaintTexture(sampleRandom(), '#a88a3e'), 0.6, 0.6),
    },
    {
      name: 'addBolts', about: 'Hex bolt heads with washers at some points, each facing along a normal, put into a `Parts`', takes: 'parts, material, points, normal, size, { washer }',
      sample: () => sampleParts((parts) => { addBolts(parts, sampleMaterial(), [[0, 0.1, 0], [0.12, 0.1, 0], [0.24, 0.1, 0]], [0, 0, 1], 0.03); }),
    },
    {
      name: 'addHinges', about: 'The hinges that hang a gate leaf on a post: a strap through the post\'s face and a collar round the leaf\'s stile at each height',
      takes: 'parts, materials, postFace x, stileX, heights, y0',
      sample: () => sampleParts((parts) => { addHinges(parts, entranceMaterials(sampleRandom()), 0.2, 0, [0.3, 1.0]); }),
    },
    {
      name: 'addChainAndLock', about: 'A chain wrapped round two gate stiles with a padlock through its front links and a short tail hanging under it',
      takes: 'parts, lock materials, height y, how far apart the stiles are',
      sample: () => sampleParts((parts) => { addChainAndLock(parts, lockMaterials(), 1, 1.6); }),
    },
    {
      name: 'chainAlong', about: 'A chain of real links laid along any line, alternate links on edge', takes: 'parts, material, a point for each t from 0 to 1, how many metres long',
      sample: () => sampleParts((parts) => { chainAlong(parts, lockMaterials().chain, (t) => new THREE.Vector3(t - 0.5, 0.4 - 0.2 * Math.sin(t * Math.PI), 0), 1.1); }),
    },
    {
      name: 'addPadlock', about: 'A laminated padlock of thin plates with a keyway and shackle, its face towards +z', takes: 'parts, lock materials, x, y, z',
      sample: () => sampleParts((parts) => { addPadlock(parts, lockMaterials(), 0, 0.5, 0); }),
    },
    {
      name: 'addConcreteBlock', about: 'An interlocking concrete block, 1.6 by 0.8 by 0.8 m, chamfered with two studs and a rusty lifting eye, a few centimetres sunk',
      takes: 'parts, materials, x, y, z, yaw, tilt, { l, w }',
      sample: () => sampleParts((parts) => { addConcreteBlock(parts, entranceMaterials(sampleRandom()), 0, 0, 0, 0); }),
    },
    {
      name: 'addHeightBarrier', about: 'A height barrier across a way: two square posts, a beam on angle cleats with reflective bands and a limit plate, along x facing +z',
      takes: 'parts, materials, span, groundL, groundR, { clear, post, beam }',
      sample: () => sampleParts((parts) => { addHeightBarrier(parts, entranceMaterials(sampleRandom()), 2.5, 0, 0); }),
    },
    {
      name: 'addSignBoard', about: 'A works sign: a galvanised board with folded edges and a reflective edge round its face, on two square posts, facing +z',
      takes: 'parts, materials, face material, { w, h, bottom, post }, groundL, groundR',
      sample: () => sampleParts((parts) => { addSignBoard(parts, entranceMaterials(sampleRandom()), sampleMaterial()); }),
    },
    {
      name: 'buddleiaMaterials', about: 'A buddleia\'s one material: the page its leafy shoots, purple flower heads, brown seed heads and bark are painted on', takes: 'nothing',
      sample: () => sideBySide(Object.values(buddleiaMaterials()).map((m) => materialBall(m)), 0.05),
    },
    {
      name: 'addBuddleia', about: 'A buddleia bush: arching canes thick with shoots of long grey-green leaves, purple flower heads at their ends and some gone over to brown', takes: 'parts, materials, x, y, z, height, random',
      sample: () => sampleParts((parts) => { addBuddleia(parts, buddleiaMaterials(), 0, 0, 0, 2.2, sampleRandom()); }),
    },
    {
      name: 'litterMaterials', about: 'The litter\'s materials: a faded can, a packet, a carrier bag and a green bottle', takes: 'random',
      sample: () => sideBySide(Object.values(litterMaterials(sampleRandom())).map((m) => materialBall(m)), 0.05),
    },
    {
      name: 'addLitter', about: 'One bit of litter (a can, packet, bag or bottle; all four shown) lying or snagged as it fell', takes: 'parts, materials, kind, x, y, z, yaw, tip 0..1',
      sample: (): THREE.Group => {
        const mats = litterMaterials(sampleRandom());
        return sideBySide(['can', 'packet', 'bag', 'bottle'].map((kind) => sampleParts((parts) => { addLitter(parts, mats, kind, 0, 0, 0, 0.4, 0.8); })), 0.3);
      },
    },
    {
      name: 'drapeGeometry', about: 'A drape over the ground along a way, with a skirt down into the ground along its edges, for a broken surface; here 6 m long and 4 m wide',
      takes: 'rows [{ u, left, right }], { frame, groundY, lift, dip, cols, uvOf, skirt, endSkirt }',
      sample: () => sampleMesh(drapeGeometry([{ u: 0, left: -2, right: 2 }, { u: 3, left: -2, right: 2 }, { u: 6, left: -2, right: 2 }], {
        frame: { at: (u, v) => ({ x: v, z: u }), toFrame: (x, z) => ({ u: z, v: x }) }, groundY: () => 0, uvOf: (u, v) => [u / 4, v / 4], endSkirt: true,
      })),
    },
    {
      name: 'tarmacChunkGeometry', about: 'A loose lump of broken tarmac with a ragged outline, about `size` m across and 4 cm thick', takes: 'size, shape 0..1',
      sample: () => sampleMesh(tarmacChunkGeometry(0.5, 0.4)),
    },
  ],
};
