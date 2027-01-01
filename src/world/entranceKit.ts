// A kit for the way into a yard or a works off a lane (#1002), first used at the Old Pit's lane gate (its precast posts are the gates kit's,
// kits/gates.ts): a chain of real links wrapped round two gate stiles with a laminated padlock, the hinges that hang a leaf on a post, interlocking concrete
// blocks, a height barrier with reflective bands and its limit plate, a works sign on two posts with a reflective edge, buddleia, litter, a ground
// drape (the bellmouth's broken surface) and loose lumps of tarmac. Pieces go into a `Parts` (parts.ts), so a whole entrance is a few draw calls;
// everything is lit, with an edge to every part, and built to real sizes. The tape is drawn bright and its material glossy, so a headlamp catches it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox, canvasTexture } from './outbuildingProps.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { band, bentLine, dot, leaf, litFromAbove, sprigAt, type Along } from './kits/nature.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { stream } from '../core/random.ts';
import { concreteTexture } from './kits/concrete.ts';
import { chamferedPostGeometry } from './kits/gates.ts';
import { reflectiveTapeTexture, heightPlateTexture } from './villageTextures.ts';
import { boltGeometry } from './kits/fixings.ts';
import { Parts } from './parts.ts';
import { sampleRandom, sampleMaterial, sampleMesh, texturePanel, materialBall, sideBySide, type Kit } from './kits/catalogue.ts';
import type { GateFrame } from './pitEntrance.ts';
import { snowPlant } from './snowCoat.ts';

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
export interface LitterMaterials { litter: THREE.MeshStandardMaterial }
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
function linkGeometry(round = 10): THREE.BufferGeometry {
  return new THREE.TorusGeometry(0.016, 0.0045, 5, round).scale(1.55, 1, 1);
}

/** Places a link at `p` along `dir`, its ring upright (`upright`) or flat, as alternate links of a chain lie. */
function placeLink(parts: Parts, material: THREE.Material, p: Vec3, dir: Vec3, upright: boolean): void {
  const x = new THREE.Vector3().fromArray(dir).normalize();
  const flat = new THREE.Vector3(-x.z, 0, x.x).normalize();
  const y = upright ? new THREE.Vector3(0, 1, 0) : flat;
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  const geo = linkGeometry(12).applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z));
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

/** m: what a link's wire is round, and how far its end's inside is from its middle: two links pulled tight meet there, so their middles are twice that apart. */
const WIRE = 0.0045;
const REACH = (0.016 - WIRE) * 1.55;
/** m: how far a link's middle stands off a bar it is wrapped round, lying half way between flat on it and on edge, as a chain's links do, and so touching it. */
const SEAT = 0.014;
/** The lock on a chain: how many times the plain padlock's size, its shackle's bend and bar, and the straight of its legs, in metres. */
const CHAIN_LOCK = { k: 1.35, bend: 0.021, bar: 0.005, legs: 0.012 };

/** Points `REACH` * 2 apart, each exactly that from the last, walked along `line`; and how many such steps the whole line is, with the part of one left over. */
function steps(line: readonly THREE.Vector3[]): { at: THREE.Vector3[]; n: number } {
  const pitch = REACH * 2 - 0.0002; // pulled tight
  const at = [line[0].clone()];
  let from = line[0].clone();
  for (let i = 1; i < line.length; i++) {
    while (line[i].distanceTo(from) >= pitch) { // the place between these two points that is a link's length from the last
      let [lo, hi] = [0, 1];
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (line[i - 1].clone().lerp(line[i], mid).distanceTo(from) < pitch) lo = mid;
        else hi = mid;
      }
      from = line[i - 1].clone().lerp(line[i], hi);
      at.push(from);
    }
  }
  return { at, n: at.length - 1 + line[line.length - 1].distanceTo(from) / pitch };
}

/**
 * A chain round two upright bars of radius `bar`, `apart` m between their middles (0.1 to 1.6), at height `y` (the bars' frame: x from one to the other, z out), its two ends
 * brought together at the front in a padlock's shackle, which hangs under its own weight from them and draws them down (#1596). Every link is through the next,
 * and the last at each end round the shackle; the lock hangs as low as makes the chain a whole number of links. Returns where the lock hangs (its body's middle).
 */
export function addChainAndLock(parts: Parts, mats: LockMaterials, y: number, apart: number, { bar = 0.022 }: { bar?: number } = {}): At {
  const half = apart / 2;
  const seat = bar + SEAT; // where the links' middles go round a bar; their ends, where one holds the next, a little further out
  const round = Math.hypot(seat, REACH);
  const inner = CHAIN_LOCK.bend - CHAIN_LOCK.bar; // the inside of the shackle's bend, which the end links hang it by
  const lineFor = (drop: number): THREE.Vector3[] => {
    const to = new THREE.Vector3(-half, drop, 0).normalize(); // up from the middle of the shackle's bend to where the chain leaves the first bar
    const end = (s: number): THREE.Vector3 => new THREE.Vector3(s * -to.x * inner, y - drop + to.y * inner, round);
    const run = (a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] => Array.from({ length: 61 }, (_, i) => {
      const t = i / 60;
      return a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - Math.min(0.4 * a.distanceToSquared(b), 0.3 * a.distanceTo(b)) * t * (1 - t)); // it sags a little of its own weight
    });
    const bend = (s: number): THREE.Vector3[] => Array.from({ length: 61 }, (_, i) => {
      const a = Math.PI * (s < 0 ? i / 60 : 1 - i / 60);
      return new THREE.Vector3(s * (half + Math.sin(a) * round), y, Math.cos(a) * round);
    });
    const [left, right] = [bend(-1), bend(1)];
    return [...run(end(-1), left[0]), ...left, ...run(left[60], right[0]), ...right, ...run(right[60], end(1))];
  };
  const least = 0.05 + 0.3 * half;
  const odd = 2 * Math.ceil((steps(lineFor(least)).n - 1) / 2) + 1; // an odd number, so both its end links lie the same way round the shackle
  let [lo, hi] = [least, least + 0.3];
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2;
    if (steps(lineFor(mid)).n < odd) lo = mid;
    else hi = mid;
  }
  const { at } = steps(lineFor(hi));
  const [d, side, up, flat] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < odd; i++) {
    d.subVectors(at[i + 1], at[i]).normalize();
    up.set(0, 1, 0).addScaledVector(d, -d.y).normalize();
    side.crossVectors(d, up);
    const turn = (Math.PI / 4) * Math.min(1, i / 4, (odd - 1 - i) / 4) + (i % 2) * (Math.PI / 2); // flat on to the shackle at each end, easing to half way on the bars
    const across = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn));
    flat.crossVectors(d, across);
    const geo = linkGeometry().applyMatrix4(new THREE.Matrix4().makeBasis(d, across, flat));
    const mid = at[i].clone().add(at[i + 1]).multiplyScalar(0.5);
    parts.add(mats.chain, geo, mid.x, mid.y, mid.z);
  }
  return addPadlock(parts, mats, 0, y - hi - CHAIN_LOCK.legs - 0.0223 * CHAIN_LOCK.k, round, CHAIN_LOCK);
}

/**
 * A laminated padlock hanging at (x, y, z) (its body's middle), its face towards +z: a body of thin plates (each with its edge), a dark keyway, and
 * its shackle up from the body (through whatever it locks), which bends `bend` m round in a bar `bar` m in radius on straight legs of `legs`; its body `k` times
 * the plain size. `mats.lock` and `mats.dark`. Returns where it hangs.
 */
export function addPadlock(
  parts: Parts, mats: Pick<LockMaterials, 'lock' | 'dark'>, x: number, y: number, z: number, { k = 1, bend = 0.014, bar = 0.0035, legs = 0 }: { k?: number; bend?: number; bar?: number; legs?: number } = {},
): At {
  for (let i = 0; i < 5; i++) parts.add(mats.lock, worldBox(0.046 * k, 0.0085 * k, 0.024 * k, 0.1), x, y + (-0.02 + i * 0.0095) * k, z);
  parts.add(mats.dark, worldBox(0.006 * k, 0.014 * k, 0.004 * k, 0.1), x, y - 0.012 * k, z + 0.0135 * k);
  const bendY = legs ? y + 0.0223 * k + legs : y + 0.024 * k;
  parts.add(mats.lock, new THREE.TorusGeometry(bend, bar, legs ? 6 : 5, 10, Math.PI), x, bendY, z);
  if (legs) for (const s of [-1, 1]) parts.add(mats.lock, new THREE.CylinderGeometry(bar, bar, legs + 0.008, 6, 1, true), x + s * bend, bendY - (legs + 0.008) / 2, z); // down into the body
  return { x, y, z };
}

/** A square section `w` across chamfered `c`, `l` long along local x, centred: the body of an interlocking block. */
function blockBody(l: number, w: number, c: number): THREE.BufferGeometry {
  const body = chamferedPostGeometry(w, l, c, l).translate(0, -l / 2, 0).rotateZ(Math.PI / 2);
  // One tile along it, so the texture's seam is not a course of bricks, and up from its bottom edge, so the damp is at its foot and not at one end of it (#1570).
  const [p, n, uv] = [body.getAttribute('position'), body.getAttribute('normal'), body.getAttribute('uv')];
  for (let i = 0; i < uv.count; i++) {
    const end = Math.abs(n.getX(i)) > 0.5;
    const up = p.getY(i) + w / 2;
    uv.setXY(i, (end ? p.getZ(i) : p.getX(i)) / l + 0.5, (Math.abs(n.getY(i)) > 0.9 ? up + p.getZ(i) + w / 2 : up) / l); // (the top runs on from its sides, clear of the damp)
  }
  return body;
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
  bushMaterial ??= snowPlant(litFromAbove(new THREE.MeshLambertMaterial({ map: canvasTexture(PAGE.w, PAGE.h, drawBuddleia), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide })));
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

// Litter ----------------------------------------------------------------------------------------------------------------------------------------

/** What litter there is (#1568). */
export const LITTER_KINDS = ['can', 'packet', 'bag', 'bottle'] as const;
export type LitterKind = (typeof LITTER_KINDS)[number];
export const isLitterKind = (s: string | undefined): s is LitterKind => LITTER_KINDS.some((k) => k === s);

/**
 * The litter's one page (1024 by 512), so every piece on a verge is one draw call: where each part is painted, as [left, top, width, height] in pixels.
 * The packets have two prints. About 1.4 texels to a millimetre on the small things, 0.9 on the bag.
 */
const LITTER_PAGE = { w: 1024, h: 512 } as const;
const LITTER_AREA = {
  bag: [0, 0, 352, 512], front0: [360, 4, 188, 248], front1: [360, 260, 188, 248], back0: [556, 4, 188, 248], back1: [556, 260, 188, 248],
  can: [752, 4, 268, 150], glass: [752, 162, 268, 190], end: [752, 360, 96, 96], foil: [856, 360, 164, 96], twig: [752, 464, 268, 40],
} as const satisfies Record<string, readonly [number, number, number, number]>;
type LitterArea = keyof typeof LITTER_AREA;
/** The page's uv of a point `a` across and `b` down an area, 0 to 1 each, kept a texel in from its edge. */
function litterUv(area: LitterArea, a: number, b: number): [number, number] {
  const [x, y, w, h] = LITTER_AREA[area];
  return [(x + 1 + a * (w - 2)) / LITTER_PAGE.w, 1 - (y + 1 + b * (h - 2)) / LITTER_PAGE.h];
}

/** Dirt over an area: `n` splashes of fine specks and a soft smear each, in earth browns and the green of what grows on anything left out, thickest towards its foot. */
function dirty(g: CanvasRenderingContext2D, w: number, h: number, n: number, rnd: () => number): void {
  for (let i = 0; i < n; i++) {
    const [x, y, r] = [rnd() * w, h * (1 - rnd() * rnd()), 5 + rnd() * 16];
    const tone = rnd() < 0.3 ? '70,84,38' : '84,66,42';
    const soft = g.createRadialGradient(x, y, 0, x, y, r);
    soft.addColorStop(0, `rgba(${tone},${(0.1 + rnd() * 0.16).toFixed(3)})`);
    soft.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = soft;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    for (let k = 0; k < 4; k++) dot(g, x + (rnd() - 0.5) * r * 2, y + (rnd() - 0.5) * r * 2, 0.4 + rnd() * 1.1, `rgba(${tone},${(0.25 + rnd() * 0.35).toFixed(3)})`);
  }
}
/** Creases over an area: `n` bent lines, each a light edge beside a dark one, as crumpled film and foil catch the light. */
function creased(g: CanvasRenderingContext2D, w: number, h: number, n: number, rnd: () => number, strength: number): void {
  for (let i = 0; i < n; i++) {
    const [x, y, a, len] = [rnd() * w, rnd() * h, rnd() * TAU, 14 + rnd() * 60];
    const [mx, my] = [x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 12, y + Math.sin(a) * len * 0.5 + (rnd() - 0.5) * 12];
    for (const [off, tone] of [[0, '255,255,255'], [1.6, '20,20,24']] as const) {
      g.strokeStyle = `rgba(${tone},${(strength * (0.5 + rnd() * 0.5)).toFixed(3)})`;
      g.lineWidth = 0.8 + rnd() * 1.6;
      g.beginPath();
      g.moveTo(x + off, y + off);
      g.lineTo(mx + off, my + off);
      g.lineTo(x + Math.cos(a) * len + off, y + Math.sin(a) * len + off);
      g.stroke();
    }
  }
}

/** The bag: thin white film, long folds falling from where it is gathered, a faded print of no shop, mud at its foot, and torn: its foot ragged, slits and holes through it. */
function paintBag(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number): void {
  g.fillStyle = '#dfe0dc';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(72,104,150,0.5)'; // the print, bleached
  g.font = 'bold 38px Arial';
  g.textAlign = 'center';
  g.fillText('PLEASE', w / 2, h * 0.5);
  g.fillText('REUSE ME', w / 2, h * 0.5 + 40);
  g.fillRect(w * 0.2, h * 0.5 + 54, w * 0.6, 7);
  for (let i = 0; i < 26; i++) { // where it lies double or hangs clear, more or less of what is behind shows
    const [x, y, r] = [rnd() * w, rnd() * h, 30 + rnd() * 70];
    const patch = g.createRadialGradient(x, y, 0, x, y, r);
    patch.addColorStop(0, i % 2 ? 'rgba(128,138,134,0.3)' : 'rgba(255,255,255,0.4)');
    patch.addColorStop(1, 'rgba(200,204,202,0)');
    g.fillStyle = patch;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 30; i++) { // the folds, each a shaded side and a lit one, wandering down it
    const x = rnd() * w;
    const wide = 1.5 + rnd() * 7;
    const sway = (rnd() - 0.5) * 50;
    for (const [off, tone] of [[0, `rgba(96,104,112,${(0.06 + rnd() * 0.13).toFixed(3)})`], [wide, `rgba(255,255,255,${(0.2 + rnd() * 0.35).toFixed(3)})`]] as const) {
      g.strokeStyle = tone;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(w / 2 + (x - w / 2) * 0.7 + off, 0);
      g.quadraticCurveTo(x + sway + off, h * 0.5, x + off, h);
      g.stroke();
    }
  }
  creased(g, w, h, 110, rnd, 0.16);
  dirty(g, w, h, 90, rnd);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  g.beginPath(); // the foot, torn away in points
  g.moveTo(-4, h + 4);
  for (let x = -4; x <= w + 12; x += 9 + rnd() * 16) g.lineTo(x, h - 6 - rnd() * rnd() * 90 - 130 * Math.max(0, x / w - 0.62));
  g.lineTo(w + 4, h + 4);
  g.fill();
  for (const [x, y, long, wide] of [[0.27, 0.66, 74, 9], [0.74, 0.42, 58, 7], [0.6, 0.8, 40, 13], [0.12, 0.36, 34, 6]] as const) { // slits a thorn made, wider at the foot
    g.beginPath();
    g.moveTo(x * w, y * h - long / 2);
    g.lineTo(x * w + wide * (0.6 + rnd() * 0.6), y * h + (rnd() - 0.3) * 12);
    g.lineTo(x * w + wide * 0.4, y * h + long / 2);
    g.lineTo(x * w - wide * (0.5 + rnd() * 0.6), y * h + (rnd() - 0.2) * 14);
    g.fill();
  }
  g.globalCompositeOperation = 'destination-over'; // clear pixels keep the film's own colour, far under the cut-off, or every tear has a dark edge at distance
  g.fillStyle = 'rgba(223,224,220,0.16)';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}

/** One side of a crisp packet: a plain band-and-disc print of nobody's, faded, silver along its two pinked seams, creased all over. */
function paintPacket(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, ground: string, second: string, flavour: string, back: boolean): void {
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  if (back) { // the small print, and a panel of it
    g.fillStyle = 'rgba(236,232,218,0.75)';
    g.fillRect(w * 0.16, h * 0.24, w * 0.68, h * 0.4);
    g.fillStyle = 'rgba(60,56,52,0.6)';
    for (let i = 0; i < 9; i++) g.fillRect(w * 0.21, h * 0.275 + i * h * 0.039, w * (0.36 + rnd() * 0.22), 3);
    for (let i = 0; i < 17; i++) g.fillRect(w * 0.55 + i * 3, h * 0.7, 1 + (i % 3 ? 0 : 1), h * 0.1);
  } else {
    g.fillStyle = second;
    for (let x = 0; x < 5; x++) g.fillRect(w * (0.06 + x * 0.2), 0, w * 0.08, h); // striped like an awning
    g.fillStyle = ground;
    g.fillRect(0, h * 0.2, w, h * 0.42);
    g.fillStyle = '#efe6c8';
    g.font = 'italic bold 44px Arial';
    g.textAlign = 'center';
    g.save();
    g.translate(w / 2, h * 0.32);
    g.rotate(-0.07);
    g.fillText('CRISPS', 0, 14);
    g.restore();
    g.font = 'bold 16px Arial';
    g.fillText(flavour, w / 2, h * 0.56);
    for (let i = 0; i < 6; i++) { // a heap of crisps
      g.fillStyle = i % 2 ? '#dcae52' : '#c9943a';
      g.beginPath();
      g.ellipse(w * (0.27 + i * 0.09), h * (0.74 + (i % 2) * 0.045), 21, 13, rnd() * 3, 0, TAU);
      g.fill();
    }
  }
  g.fillStyle = 'rgba(226,222,206,0.26)'; // bleached
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#b9bbba'; // the seams' bare foil, pressed in lines
  g.fillRect(0, 0, w, h * 0.06);
  g.fillRect(0, h * 0.94, w, h * 0.06);
  g.fillStyle = 'rgba(60,62,66,0.45)';
  for (let y = 2; y < h * 0.06; y += 4) for (const top of [y, h - y]) g.fillRect(0, top, w, 1);
  creased(g, w, h, 95, rnd, 0.32);
  dirty(g, w, h, 34, rnd);
  g.fillStyle = g.strokeStyle = '#000';
  g.globalCompositeOperation = 'destination-out'; // pinked ends
  for (let x = 0; x < w; x += 8) for (const [y, tip] of [[0, 6], [h, h - 6]] as const) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 4, tip);
    g.lineTo(x + 8, y);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

/** Draws the litter's page. */
function drawLitter(g: CanvasRenderingContext2D, w: number, h: number): void {
  const rnd = streamFor('litterPage');
  const area = (name: LitterArea, paint: (w: number, h: number) => void): void => {
    const [x, y, aw, ah] = LITTER_AREA[name];
    g.save();
    g.beginPath();
    g.rect(x, y, aw, ah);
    g.clip();
    g.translate(x, y);
    paint(aw, ah);
    g.restore();
  };
  g.clearRect(0, 0, w, h);
  area('bag', (aw, ah) => paintBag(g, aw, ah, rnd));
  area('front0', (aw, ah) => paintPacket(g, aw, ah, rnd, '#43597f', '#cfc9b2', 'SALT & VINEGAR', false));
  area('back0', (aw, ah) => paintPacket(g, aw, ah, rnd, '#43597f', '#cfc9b2', '', true));
  area('front1', (aw, ah) => paintPacket(g, aw, ah, rnd, '#8a4a3a', '#d8c188', 'SMOKY BACON', false));
  area('back1', (aw, ah) => paintPacket(g, aw, ah, rnd, '#8a4a3a', '#d8c188', '', true));
  area('can', (aw, ah) => { // its print, round it across and up it from the top down: bare metal at both ends, bleached on the side that lay to the sun
    g.fillStyle = '#b4b7b8';
    g.fillRect(0, 0, aw, ah);
    g.fillStyle = '#c2742f';
    g.fillRect(0, ah * 0.13, aw, ah * 0.76);
    g.fillStyle = '#5d6f3e';
    g.fillRect(0, ah * 0.7, aw, ah * 0.07);
    g.fillRect(0, ah * 0.8, aw, ah * 0.03);
    for (const x of [0, aw * 0.5, aw]) { // one uppermost as it lies, on the seam, and one under
      dot(g, x, ah * 0.42, 33, '#e4dbc2'); // a plain roundel
      g.fillStyle = '#5d6f3e';
      g.font = 'bold 14px Arial';
      g.textAlign = 'center';
      g.fillText('ORANGE', x, ah * 0.42 + 1);
      g.fillText('POP', x, ah * 0.42 + 16);
    }
    const sun = g.createLinearGradient(0, 0, aw, 0);
    sun.addColorStop(0, 'rgba(222,214,200,0.1)');
    sun.addColorStop(0.4, 'rgba(222,214,200,0.34)');
    sun.addColorStop(1, 'rgba(222,214,200,0.1)');
    g.fillStyle = sun;
    g.fillRect(0, 0, aw, ah);
    creased(g, aw, ah, 26, rnd, 0.16);
    dirty(g, aw, ah, 80, rnd);
  });
  area('glass', (aw, ah) => { // the bottle's green, round it across and along it from the lip down: darker through its thick foot, a scrap of label, a film of dirt, and the sky's streak along it
    const green = g.createLinearGradient(0, 0, 0, ah);
    green.addColorStop(0, '#2f6b35');
    green.addColorStop(0.45, '#255a2c');
    green.addColorStop(1, '#173c1e');
    g.fillStyle = green;
    g.fillRect(0, 0, aw, ah);
    g.fillStyle = 'rgba(206,196,164,0.85)';
    g.beginPath();
    g.moveTo(aw * 0.1, ah * 0.6);
    for (let k = 0; k <= 9; k++) g.lineTo(aw * (0.1 + k * 0.03), ah * (0.58 + rnd() * 0.07));
    for (let k = 9; k >= 0; k--) g.lineTo(aw * (0.1 + k * 0.03 + rnd() * 0.02), ah * (0.78 + rnd() * 0.1));
    g.fill();
    for (const [x, wide, a] of [[0.24, 4, 0.5], [0.28, 2, 0.3], [0.74, 3, 0.3]] as const) {
      const streak = g.createLinearGradient(0, 0, 0, ah);
      for (const [t, k] of [[0.02, 0], [0.1, 1], [0.38, 0.8], [0.45, 0.2], [0.55, 0.9], [0.9, 0.5], [0.97, 0]] as const) streak.addColorStop(t, `rgba(214,236,214,${a * k})`);
      g.fillStyle = streak;
      g.fillRect(aw * x, 0, wide, ah);
    }
    const film = g.createLinearGradient(0, 0, 0, ah);
    film.addColorStop(0, 'rgba(120,108,78,0.05)');
    film.addColorStop(1, 'rgba(120,108,78,0.32)');
    g.fillStyle = film;
    g.fillRect(0, 0, aw, ah);
    dirty(g, aw, ah, 110, rnd);
  });
  area('end', (aw, ah) => { // a can's end: the pressed rings, and the mouth torn open
    g.fillStyle = '#a4a7a8';
    g.fillRect(0, 0, aw, ah);
    for (const [r, tone] of [[47, '#d6d8d9'], [41, '#4c4f52'], [37, '#a9acad'], [30, '#8b8e90'], [28, '#b4b7b8']] as const) dot(g, aw / 2, ah / 2, r, tone);
    g.fillStyle = '#17181a';
    g.beginPath();
    g.ellipse(aw / 2, ah * 0.29, 13, 10, 0, 0, TAU);
    g.fill();
    dirty(g, aw, ah, 26, rnd);
  });
  area('foil', (aw, ah) => { // a packet's inside
    g.fillStyle = '#aeb1b3';
    g.fillRect(0, 0, aw, ah);
    creased(g, aw, ah, 80, rnd, 0.5);
    dirty(g, aw, ah, 16, rnd);
  });
  area('twig', (aw, ah) => {
    g.fillStyle = '#5f4f3c';
    g.fillRect(0, 0, aw, ah);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(40,32,24,0.5)' : 'rgba(150,134,108,0.4)';
      g.fillRect(rnd() * aw, rnd() * ah, 6 + rnd() * 30, 1.5);
    }
  });
}

let litterMaterial: THREE.MeshStandardMaterial | null = null;
/** The litter's one material: every piece's print, foil, film and glass on one page, torn edges cut out. */
export function litterMaterials(): LitterMaterials {
  litterMaterial ??= new THREE.MeshStandardMaterial({ map: canvasTexture(LITTER_PAGE.w, LITTER_PAGE.h, drawLitter), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.42, metalness: 0.12 });
  return { litter: litterMaterial };
}

interface LitterPoint { p: Vec3; uv: readonly [number, number]; shade?: number }
/** A sheet `cols` by `rows` of whatever `at(s, t)` gives (each 0 to 1), its normals smooth over it, unindexed for the merge. */
function litterSheet(cols: number, rows: number, at: (s: number, t: number) => LitterPoint): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const { p, uv: q, shade = 1 } = at(i / cols, j / rows);
      pos.push(...p);
      uv.push(...q);
      colour.push(shade, shade, shade);
      if (i === cols || j === rows) continue;
      const a = j * (cols + 1) + i;
      const c = a + cols + 1;
      index.push(...((i + j) % 2 ? [a, c, a + 1, a + 1, c, c + 1] : [a, c, c + 1, a, c + 1, a + 1]));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo.toNonIndexed();
}
/** `shape` turned round the x axis, `n` flats: `along` metres and `r`, a painted area and how far down it (or across it, for an end). `bend` moves each point. */
function turned(rings: ReadonlyArray<readonly [number, number]>, n: number, paint: (ring: number, turn: number) => readonly [number, number], bend: (x: number, y: number, z: number) => Vec3, shade: (y: number) => number): THREE.BufferGeometry {
  return litterSheet(n, rings.length - 1, (s, t) => {
    const k = Math.round(t * (rings.length - 1));
    const [x, r] = rings[k] ?? [0, 0];
    const a = s * TAU;
    const p = bend(x, Math.cos(a) * r, Math.sin(a) * r);
    return { p, uv: paint(k, s), shade: shade(Math.cos(a)) };
  });
}
const under = (y: number): number => 0.62 + 0.38 * Math.min(1, Math.max(0, y * 0.8 + 0.7)); // darker on the side it lies on

/** How far a hung piece's leaves stand out at (x along the hedge, y up) from where it is caught, metres. */
export type LeafFront = (x: number, y: number) => number;
const FLAT_FRONT: LeafFront = () => 0;

/**
 * A carrier bag hung by its handles (#1568): both looped over the twig at the origin, which grows out of the hedge along +z, its body gathered up tight under them and
 * falling in folds that open towards its torn foot. +z is out of the hedge, and it lies down over the leaves (`front`).
 */
function bagGeometry(rnd: () => number, front: LeafFront): THREE.BufferGeometry[] {
  const [phase, sway, swing, drop] = [rnd() * TAU, (rnd() - 0.5) * 0.16, 0.7 + rnd() * 0.5, 0.38 + rnd() * 0.06];
  const lie = (x: number, y: number): number => Math.max(-0.03, Math.min(0.12, front(x, y)));
  const film = (s: number, t: number, side: number): Vec3 => {
    const across = s * 2 - 1;
    const open = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5);
    const half = 0.062 + 0.1 * open - 0.02 * Math.max(0, t - 0.55);
    const x = across * half * (side > 0 ? 1 : 0.93) + sway * t * t + 0.016 * Math.sin(t * 6 + phase) * t;
    const y = -0.115 - drop * t * (1 - 0.13 * Math.abs(across) + 0.09 * across * Math.sin(phase)) - 0.012 * (1 - t) * Math.cos(across * 3);
    const fold = (0.009 + 0.013 * open) * Math.sin(s * 19 * swing + phase + t * 2.4 * across) + 0.006 * Math.sin(s * 33 + t * 11 + phase);
    const belly = 0.034 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * Math.sqrt(Math.max(0, 1 - across * across)); // some air in it still
    return [x, y, 0.055 + lie(x, y) * Math.min(1, t * 2.5) + 0.02 * Math.min(1, t * 3) + side * (belly + 0.004) + fold];
  };
  const sheet = (side: number, cols: number, rows: number): THREE.BufferGeometry => litterSheet(cols, rows, (s, t) => ({ p: film(s, t, side), uv: litterUv('bag', side > 0 ? s : 1 - s, 0.1 + t * 0.9), shade: (side > 0 ? 1 : 0.78) * (0.84 + 0.16 * t) }));
  // Each handle: the body's own film drawn up from half its top, pulled to a cord where it goes over the twig, and down behind to the back of it.
  const handle = (side: number): THREE.BufferGeometry => litterSheet(2, 8, (s, t) => {
    const a = Math.PI * t;
    const slack = Math.abs(Math.cos(a)) ** 1.6;
    const x = side * (0.003 + 0.037 * slack) + (s - 0.5) * (0.01 + 0.03 * slack) + side * 0.012 * Math.sin(a * 2) * (1 - t);
    return { p: [x, -0.15 + (0.163 + side * 0.002) * Math.sin(a), 0.05 + side * 0.006 * Math.sin(a) + 0.01 * Math.cos(a) * (0.3 + Math.sin(a) * 1.6) + 0.006 * Math.sin(s * 9 + side) * slack], uv: litterUv('bag', 0.4 + s * 0.2, 0.02 + (1 - slack) * 0.16), shade: t < 0.5 ? 0.93 : 0.74 };
  });
  const twig = turned([[-0.12, 0.009], [0.06, 0.007], [0.19, 0.002]], 3, (k, s) => litterUv('twig', k / 2, s), (x, y, z) => [z + x * 0.15, y + Math.max(0, x - 0.075) * 0.6, x], () => 1);
  return [sheet(1, 9, 13), sheet(-1, 7, 6), handle(-1), handle(1), twig];
}

/** A crisp packet, lying flat about the origin with its length along z: two sheets of crumpled foil sealed at one end and torn open at the other (+z), its silver inside showing there. */
function packetGeometry(rnd: () => number, print: number): THREE.BufferGeometry[] {
  const [w, l] = [0.13, 0.18];
  const ridges = Array.from({ length: 6 }, () => ({ a: rnd() * TAU, f: 16 + rnd() * 26, o: rnd(), d: 0.0018 + rnd() * 0.0034 }));
  const curl = (rnd() - 0.3) * 2.2;
  const crumple = (x: number, z: number): number => ridges.reduce((sum, r) => sum + r.d * (Math.abs((((x * Math.cos(r.a) + z * Math.sin(r.a)) * r.f + r.o) % 1 + 1) % 1 - 0.5) * 4 - 1), 0);
  const at = (s: number, t: number, side: number, inset = 0): Vec3 => {
    const nip = 1 - 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.6 + 0.4 * Math.sin(ridges[0]?.a ?? 0)); // drawn in at the waist
    const x = (s - 0.5) * w * nip;
    const z = (t - 0.5) * l * (side > 0 ? 0.93 : 1);
    const swell = Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.6) * (0.25 * Math.sin(Math.PI * Math.min(1, t * 1.6) * 0.5) + 0.75 * t) * 0.02;
    return [x, crumple(x, z) * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, t + 0.1))) + side * (swell - inset) + curl * x * z * 2 + 0.6 * x * x * 4, z];
  };
  const face = (side: number, area: LitterArea): THREE.BufferGeometry => litterSheet(6, 5, (s, t) => ({ p: at(s, t, side), uv: litterUv(area, side > 0 ? s : 1 - s, t), shade: side > 0 ? 1 : 0.8 }));
  const inside = (side: number, from: number): THREE.BufferGeometry => litterSheet(6, 2, (s, k) => {
    const t = from + (1 - from) * k;
    return { p: at(s, t, side, 0.0016), uv: litterUv('foil', s, k), shade: 0.45 + 0.55 * k };
  });
  return [face(1, print ? 'front1' : 'front0'), face(-1, print ? 'back1' : 'back0'), inside(1, 0.7), inside(-1, 0.6)];
}

/** A 330 ml can, 66 mm by 115 mm, on its side along x: a rolled rim, a dished base and a tab, and either trodden flat or stove in at the waist. */
function canGeometry(rnd: () => number, flat: boolean): THREE.BufferGeometry[] {
  const [deep, at, twist] = [0.42 + rnd() * 0.22, 0.052 + rnd() * 0.014, rnd() * TAU];
  const bend = (x: number, y: number, z: number): Vec3 => {
    const near = Math.exp(-(((x - at) / 0.02) ** 2));
    if (flat) { // the middle pressed down hard, the two ends standing up skewed
      const press = 0.3 + 0.35 * Math.min(1, Math.abs(x - 0.0575) / 0.055) ** 3;
      return [x - 0.0575 + 0.35 * y * Math.sign(x - 0.0575) * 0.5, y * press + 0.003 * Math.sin(x * 160 + z * 90), z * (1.24 - press * 0.3)];
    }
    const hit = Math.max(0, Math.cos(Math.atan2(z, y) - 0.7)); // from above and one side
    const k = 1 - deep * near * hit;
    const fold = 1 + 0.05 * near * Math.sin(Math.atan2(z, y) * 6 + twist);
    return [x - 0.0575, y * k * fold, z * k * fold + 0.22 * Math.max(0, x - at) * (0.5 + 0.5 * near)];
  };
  // From the middle of its base, out over the ring it stands on, up its wall, in at the neck, over the rolled rim and down onto its lid.
  const rings = [[0.012, 0.0001], [0.009, 0.017], [0, 0.0245], [0.012, 0.033], [0.04, 0.033], [0.052, 0.033], [0.064, 0.033], [0.084, 0.033], [0.101, 0.033], [0.1125, 0.0262], [0.1152, 0.0272], [0.1152, 0.0252], [0.1105, 0.0238], [0.1105, 0.0001]] as const;
  const end = (r: number, s: number): readonly [number, number] => litterUv('end', 0.5 + (Math.sin(s * TAU) * r) / 0.056, 0.5 - (Math.cos(s * TAU) * r) / 0.056);
  const body = turned(rings.slice(0, 11), 11, (k, s) => litterUv('can', s, 1 - (rings[k]?.[0] ?? 0) / 0.1152), bend, under);
  const lid = turned(rings.slice(10), 11, (k, s) => end(rings[k + 10]?.[1] ?? 0, s), bend, (y) => under(y) * 0.95);
  const tab = litterSheet(2, 2, (s, t) => ({ p: bend(0.1125 + 0.0045 * t, 0.002 - t * 0.017, (s - 0.5) * 0.013 * (1 - 0.25 * t)), uv: litterUv('foil', s, t), shade: 1.1 }));
  return [body, lid, tab];
}

/** A green beer bottle, 61 mm by 228 mm, on its side along x: a pushed-in foot, shoulders, a long neck and a lip with a dark mouth. */
function bottleGeometry(): THREE.BufferGeometry[] {
  const rings = [[0.228, 0.0085], [0.228, 0.0128], [0.221, 0.0135], [0.215, 0.0118], [0.172, 0.0145], [0.148, 0.021], [0.13, 0.0288], [0.115, 0.0305], [0.008, 0.0305], [0.001, 0.027], [0.01, 0.0001]] as const;
  const still = (x: number, y: number, z: number): Vec3 => [x - 0.114, y, z];
  const glass = turned(rings, 12, (k, s) => litterUv('glass', s, 1 - (rings[k]?.[0] ?? 0) / 0.228), still, under);
  const mouth = turned([[0.2275, 0.0088], [0.212, 0.0001]], 8, (_, s) => litterUv('glass', s, 0.98), still, () => 0.25);
  return [glass, mouth];
}

/**
 * A piece of litter about its own origin (#1568), shaped by `seed`: a can or a bottle on its side along x, trodden `flat` or only dented, a crisp packet lying with its open
 * end to +z (its `print` 0 or 1), or a bag hanging from the origin over leaves that stand out by `front`.
 */
export function litterGeometry(kind: LitterKind, seed: number, { flat = false, print = 0, front = FLAT_FRONT }: { flat?: boolean, print?: number, front?: LeafFront } = {}): THREE.BufferGeometry {
  const rnd = streamFor(`litter ${kind} ${seed}`);
  const sheets = kind === 'bag' ? bagGeometry(rnd, front) : kind === 'packet' ? packetGeometry(rnd, print) : kind === 'can' ? canGeometry(rnd, flat) : bottleGeometry();
  return mergeGeometries(sheets);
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
  helpers: { skipOldBuddleia: 'drops the numbers a buddleia drew from its place\'s stream before it had its own; addBuddleia calls it', isLitterKind: 'whether a name is a kind of litter' },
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
      name: 'addChainAndLock', about: 'A chain wrapped round two upright bars, its two ends joined in the shackle of the padlock that hangs from them',
      takes: 'parts, lock materials, height y, how far apart the bars are, { bar }',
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
      name: 'litterMaterials', about: 'The litter\'s one material: the page its cans, packets, bags and bottles are all painted on', takes: 'nothing',
      sample: () => texturePanel(litterMaterials().litter.map ?? new THREE.Texture()),
    },
    {
      name: 'litterGeometry', about: 'One bit of litter about its own origin, painted from `litterMaterials`: a can or a bottle on its side, a crisp packet lying, a carrier bag hung by its handles', takes: 'kind, seed, { flat: a can trodden, print: which of two packets, front: the leaves a bag lies over }',
      kinds: LITTER_KINDS,
      sample: (kind?: string): THREE.Object3D => {
        const geo = litterGeometry(isLitterKind(kind) ? kind : 'can', 0.8);
        geo.computeBoundingBox();
        return sampleMesh(geo.translate(0, -(geo.boundingBox?.min.y ?? 0), 0), litterMaterials().litter);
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
