// The pit's old excavator: a 20 tonne tracked digger left on the floor. Built in a local frame with +x the way it looks (the boom side), +y up
// and +z to its right, standing on y = 0, so a caller can move it anywhere. Every moving part meets the next at a pin (the boom's foot, the elbow,
// the stick's end, the bucket and the rams' eyes), and `links` and `joints` say where, for a test to hold it to. Its paint is excavatorPaint.ts's (#1592).

import * as THREE from 'three';
import { Parts, type Point3 } from './parts.ts';
import { addRustStreaks, brokenPaneGeometry, shardsGeometry, streakMaterial, type RustStreak } from './relicKit.ts';
import { TRACK } from './pitGrowth.ts';
import { seeded, streamFor } from './propStreams.ts';
import { boltsMesh } from './kits/fixings.ts';
import { hoseGeometry, sweepGeometry } from './kits/cables.ts';
import { WORN, YELLOW, crazedGlass, dulledRod, ribbedLens } from './excavatorPaint.ts';
import { RUNS, greyedBlack, paintPage, runsPage, scaledRust, sheet, type Page, type Rect } from './kits/wornSteel.ts';
import { oldPaintDraws } from './pitOldDraws.ts';

type Mat = THREE.MeshStandardMaterial;

/** The excavator's materials (`excavatorMaterials`), each named after its key. */
export interface ExcavatorMaterials { yellow: Mat; orange: Mat; rustDark: Mat; dark: Mat; chrome: Mat; glass: Mat; cracked: Mat; streak: THREE.Material; amber: Mat }

/** A joint of the arm, a link between two of them, and the arm as built (`buildArm`): points are [x, y] in the machine's side view. */
export interface ArmShape {
  joints: Array<{ name: string, at: number[] }>;
  links: Array<{ name: string, a: number[], b: number[], halfH: number }>;
  bucketTip: number[];
  pin: number[];
}

/** The excavator as built: one group, its colliders in its own frame ([x, y, z, half x, half y, half z]) and its arm. */
export interface Excavator extends ArmShape { group: THREE.Group; boxes: number[][] }

/** How high what the bucket rests on lies at (x, z), in the machine's own frame (`bucketRest`). */
export type Rest = (x: number, z: number) => number;

/**
 * The excavator's materials, made once. `wear` is the stream the relics' years of standing are drawn from (#1003). Its own paint is drawn from a stream of
 * its own (#1592): `random` and `wear` are only drawn from as they were, so nothing dealt after it moves and the drums keep their rust.
 */
export function excavatorMaterials(random: () => number, wear: () => number = random): ExcavatorMaterials {
  const lit = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  oldPaintDraws(random, wear);
  const paint = streamFor('excavatorPaint');
  const streak = streakMaterial(wear);
  streak.map?.dispose();
  streak.map = runsPage(paint);
  return named({
    yellow: lit({ map: paintPage(paint, YELLOW, '#b48e3c', 0.6), roughness: 0.95 }), // faded and chalky: matt, paler, powdery
    orange: lit({ map: paintPage(paint, WORN, '#a67f3a', 1), roughness: 0.95 }), // the same coat, more of it gone
    rustDark: lit({ map: scaledRust(paint), roughness: 0.92 }),
    dark: lit({ map: greyedBlack(paint), roughness: 0.9 }),
    chrome: lit({ map: dulledRod(paint), metalness: 0.3, roughness: 0.7 }), // the rams' rods, dulled and browned with rust
    glass: new THREE.MeshStandardMaterial({ color: 0x3a4a4c, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }),
    cracked: new THREE.MeshStandardMaterial({ map: crazedGlass(paint), roughness: 0.3, metalness: 0.1, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    streak,
    amber: lit({ map: ribbedLens(paint), roughness: 0.5 }),
  });
}

/** Names each material after its key, so a mesh in the scene says what it is made of. */
function named<M extends object>(materials: M): M {
  for (const [k, v] of Object.entries(materials)) if (v instanceof THREE.Material) v.name = k;
  return materials;
}

/** `geo` without the faces that look along `way`: the side of a bolt or a grouser that lies on the steel, never seen and there are hundreds. */
function without(geo: THREE.BufferGeometry, way: Point3): THREE.BufferGeometry {
  const { index } = geo;
  if (!index) return geo;
  const normal = geo.getAttribute('normal');
  const keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!tri.every((k) => normal.getX(k) * way[0] + normal.getY(k) * way[1] + normal.getZ(k) * way[2] > 0.99)) keep.push(...tri);
  }
  geo.setIndex(keep);
  return geo;
}

/** The machine's parts, with the ways of adding one the whole of it shares: painted plates, bent tubes, bolts and hoses, and a count of its real fittings. */
class Machine extends Parts {
  m: ExcavatorMaterials;
  counts: Record<string, number> = {};

  constructor(m: ExcavatorMaterials) {
    super();
    this.m = m;
  }

  /** Counts a real part, for a test to hold the outside to (`group.userData.fittings`). */
  tally(name: string): void {
    this.counts[name] = (this.counts[name] ?? 0) + 1;
  }

  /** `geo` painted from a page (`sheet`): the yellow's, or the worn one's for the orange. */
  plate(material: Mat, geo: THREE.BufferGeometry, part: string, { turn = 0, other = part, ends = 'small' }: { turn?: number, other?: string, ends?: string } = {}): this {
    const page: Page = material === this.m.orange ? WORN : YELLOW;
    const rect = (name: string): Rect => {
      const r: Rect | undefined = name === 'trim' ? page.trim : page.parts[name];
      if (!r) throw new TypeError(`No part of the excavator's paint called '${name}'`);
      return r;
    };
    return this.add(material, sheet(geo, page, rect(part), { turn, other: rect(other), ends: rect(ends) }));
  }

  /** A painted box. */
  panel(material: Mat, w: number, h: number, d: number, x: number, y: number, z: number, part = 'small', ends = 'small'): this {
    return this.plate(material, new THREE.BoxGeometry(w, h, d).translate(x, y, z), part, { ends });
  }

  /** A profile in the side view pushed out `depth` about `z`, its edges taken off by `bevel`, painted. */
  slab(material: Mat, points: ReadonlyArray<readonly number[]>, depth: number, z: number, part: string, { turn = 0, other = part, ends = 'small', bevel = 0 }: { turn?: number, other?: string, ends?: string, bevel?: number } = {}): this {
    const shape = new THREE.Shape(points.map((q) => new THREE.Vector2(q[0], q[1])));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, steps: 1, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 });
    return this.plate(material, geo.translate(0, 0, z - depth / 2 + bevel), part, { turn, other, ends });
  }

  /** A painted beam from a to b in the side view at depth z. */
  girder(material: Mat, a: readonly number[], b: readonly number[], h: number, d: number, z: number, part: string, { other = part, ends = 'small' }: { other?: string, ends?: string } = {}): this {
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const geo = new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]), h, d).rotateZ(turn).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
    return this.plate(material, geo, part, { turn, other, ends });
  }

  /** A geometry with no texture coordinates given some in metres, as a kit's swept tube or bolt has none. */
  plain(material: THREE.Material, geo: THREE.BufferGeometry): this {
    const pos = geo.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) [uv[i * 2], uv[i * 2 + 1]] = [pos.getX(i) + pos.getZ(i) * 0.7, pos.getY(i) + pos.getZ(i) * 0.3];
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return this.add(material, geo);
  }

  /** A bent tube through `points`, its corners rounded off by `bend` m. */
  tube(material: THREE.Material, points: readonly Point3[], r: number, bend = 0.06, radial = 6): this {
    const v = points.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
    const path = v.flatMap((q, i) => {
      if (!i || i === v.length - 1) return [q];
      const [back, on] = [v[i - 1].clone().sub(q), v[i + 1].clone().sub(q)];
      const cut = Math.min(bend, back.length() * 0.45, on.length() * 0.45);
      const [p0, p2] = [q.clone().addScaledVector(back.normalize(), cut), q.clone().addScaledVector(on.normalize(), cut)];
      return [p0, p0.clone().add(p2).multiplyScalar(0.25).addScaledVector(q, 0.5), p2];
    });
    return this.plain(material, sweepGeometry(path, r, { radial }));
  }

  /** Bolt heads `size` m across the flats at `points`, all facing `normal`. */
  bolts(points: readonly Point3[], normal: Point3, size = 0.03, kind = 'hex'): this {
    return this.plain(this.m.rustDark, without(boltsMesh(points, normal, this.m.rustDark, { size, kind, washer: false }).geometry, [-normal[0], -normal[1], -normal[2]]));
  }

  /** A hose through `points`, a clamp and a crimped steel fitting at each end. */
  hose(points: readonly Point3[], r: number, sag = 0.02, steps = 4): this {
    const { hose, clamps } = hoseGeometry(points, r, { sag, steps, radial: 6 });
    this.plain(this.m.dark, hose);
    this.plain(this.m.rustDark, clamps);
    for (const [a, b] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
      const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(r * 2);
      this.rod(this.m.chrome, [a[0] - way.x, a[1] - way.y, a[2] - way.z], [a[0] + way.x * 0.4, a[1] + way.y * 0.4, a[2] + way.z * 0.4], r * 1.45, r * 1.45, 6);
      this.tally('hose fitting');
    }
    return this;
  }

  /** A pin through the side view at [x, y], out to `half` m either side of `z`: its end's collar, the keeper plate bolted over it and its grease nipple. */
  pin([x, y]: readonly number[], z: number, half: number, r: number): this {
    this.wheel(this.m.dark, r, half * 2, x, y, z, 10);
    for (const s of [-1, 1]) {
      this.wheel(this.m.rustDark, r * 1.5, 0.022, x, y, z + s * (half - 0.016), 10);
      this.add(this.m.rustDark, new THREE.BoxGeometry(r * 3.4, r * 0.7, 0.012), x + r * 0.6, y + r * 0.5, z + s * (half + 0.004), 0, 0, 0.5); // the keeper across its end
      this.bolts([[x + r * 1.75, y + r * 1.12, z + s * (half + 0.009)]], [0, 0, s], r * 0.5);
      this.wheel(this.m.chrome, 0.008, 0.05, x - r * 0.35, y - r * 0.3, z + s * (half + 0.012), 6);
      this.tally('pin keeper');
      this.tally('grease nipple');
    }
    return this;
  }

  /** A strap hinge on a face looking out along `s` in z, its knuckle at x, its strap running `len` m the way `dir` says. */
  hinge(x: number, y: number, z: number, s: number, len: number, dir = 1): this {
    this.box(this.m.rustDark, len, 0.04, 0.008, x + dir * (len / 2 + 0.005), y, z + s * 0.003);
    this.rod(this.m.rustDark, [x, y - 0.035, z + s * 0.01], [x, y + 0.035, z + s * 0.01], 0.012, 0.012, 7);
    this.bolts([0.45, 0.85].map((k) => [x + dir * len * k, y, z + s * 0.007]), [0, 0, s], 0.016, 'rivet');
    this.tally('hinge');
    return this;
  }

  /** A latch on a face looking out along `s`: its dished plate, its tee handle and the keeper beside it. */
  latch(x: number, y: number, z: number, s: number): this {
    this.box(this.m.dark, 0.07, 0.11, 0.012, x, y, z + s * 0.004);
    this.wheel(this.m.rustDark, 0.018, 0.044, x, y, z + s * 0.024, 8);
    this.add(this.m.rustDark, new THREE.BoxGeometry(0.022, 0.09, 0.014), x, y, z + s * 0.05, 0, 0, 0.25);
    this.tally('latch');
    return this;
  }

  /** An open steel tread `w` along x and `d` out along z, its rim and the bars across it. */
  step(x: number, y: number, z: number, w: number, d: number): this {
    const m = this.m.rustDark;
    for (const s of [-1, 1]) {
      this.box(m, w, 0.045, 0.012, x, y, z + (s * (d - 0.012)) / 2);
      this.box(m, 0.012, 0.045, d - 0.02, x + (s * (w - 0.024)) / 2, y + 0.004, z);
    }
    for (let i = 1; i < 5; i++) this.box(m, w - 0.02, 0.03, 0.014, x, y + 0.002, z - d / 2 + (d * i) / 5);
    this.tally('step');
    return this;
  }
}

// The tracks: a loop of shoes round a sprocket at the back and an idler at the front.
const LOOP_Y = 0.44; // the height of the wheels' middles
const LOOP_R = TRACK.r; // the loop's end radius (to the middle of a shoe)
const LOOP_HALF = TRACK.half; // the wheels' middles are this far either side of the machine's middle
const TRACK_Z = 1.0; // each track's middle, out from the machine's

function trackPath(s: number): { x: number, y: number, a: number } {
  const run = LOOP_HALF * 2;
  const arc = Math.PI * LOOP_R;
  const total = 2 * run + 2 * arc;
  s = ((s % total) + total) % total;
  if (s < run) return { x: -LOOP_HALF + s, y: LOOP_Y - LOOP_R, a: 0 };
  s -= run;
  if (s < arc) {
    const t = s / LOOP_R - Math.PI / 2;
    return { x: LOOP_HALF + Math.cos(t) * LOOP_R, y: LOOP_Y + Math.sin(t) * LOOP_R, a: t + Math.PI / 2 };
  }
  s -= arc;
  if (s < run) return { x: LOOP_HALF - s, y: LOOP_Y + LOOP_R, a: Math.PI };
  s -= run;
  const t = s / LOOP_R + Math.PI / 2;
  return { x: -LOOP_HALF + Math.cos(t) * LOOP_R, y: LOOP_Y + Math.sin(t) * LOOP_R, a: t + Math.PI / 2 };
}

/** A wheel with teeth round it: a disc `w` wide whose rim goes in and out between `r0` and `r1`. */
function toothed(r0: number, r1: number, teeth: number, w: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < teeth; i++) for (const [k, r] of [[0, r0], [0.3, r0], [0.45, r1], [0.68, r1]] as const) {
    const a = ((i + k) / teeth) * Math.PI * 2;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: w, bevelEnabled: false, steps: 1 }).translate(0, 0, -w / 2);
}

/**
 * The steel inside and round each track's loop, as solids in the machine's frame ([x, y, half x, half y, z inner, z outer], z out from its middle), for
 * what grows there to keep out of (pitGrowth.ts `excavatorGrowth`) and a test to hold it to.
 */
export const TRACK_SOLIDS: ReadonlyArray<readonly [string, number, number, number, number, number, number]> = [
  ['track frame', 0, 0.44, 1.25, 0.13, 0.83, 1.17],
  ['rollers', 0, 0.21, 1.03, 0.08, 0.81, 1.19],
  ['sprocket', -LOOP_HALF, LOOP_Y, 0.36, 0.36, 0.76, 1.24],
  ['idler', LOOP_HALF, LOOP_Y, 0.36, 0.36, 0.78, 1.22],
];

function buildTracks(p: Machine, m: ExcavatorMaterials): void {
  const studs: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const z = TRACK_Z * side;
    for (let i = 0; i < TRACK.shoes; i++) {
      const pt = trackPath(i * TRACK.pitch);
      const at = (along: number, out: number): [number, number] => [pt.x + Math.cos(pt.a) * along + Math.sin(pt.a) * out, pt.y + Math.sin(pt.a) * along - Math.cos(pt.a) * out];
      p.plain(m.rustDark, new THREE.BoxGeometry(TRACK.pitch - 0.012, 0.03, 0.62).rotateZ(pt.a).translate(pt.x, pt.y, z)); // a shoe, its rust in metres: one tile stretched along it read as a plank's grain
      for (const [along, h] of [[-0.07, 0.036], [0.045, 0.026]]) { // its two grousers, across it
        const [x, y] = at(along, 0.013 + h / 2);
        p.plain(m.rustDark, without(new THREE.BoxGeometry(0.018, h, 0.606), [0, 1, 0]).rotateZ(pt.a).translate(x, y, z));
      }
      const [lx, ly] = at(0.015, -0.05);
      const big = i % 2 === 1; // every other link is the outer one: its ends close over the smaller links between, whose own are never seen
      let link = without(new THREE.BoxGeometry(TRACK.pitch + 0.01, big ? 0.078 : 0.068, big ? 0.2 : 0.186), [0, -1, 0]);
      if (!big || pt.y < 0.1) link = without(without(link, [1, 0, 0]), [-1, 0, 0]);
      p.add(m.dark, link, lx, ly, z, 0, 0, pt.a); // the chain's link inside it
      for (const dz of pt.y < 0.1 ? [] : [-0.12, -0.05, 0.05, 0.12]) { // and the bolts that hold it to them, but for the run that lies on the ground
        const [x, y] = at(-0.014, 0.019);
        studs.push(new THREE.ConeGeometry(0.02, 0.016, 4, 1, true).rotateZ(Math.PI + pt.a).translate(x, y, z + dz));
      }
    }
    // The track frame inside the loop, deep in the middle and cut back at its ends, with the yoke that carries the idler and the motor that turns the sprocket.
    p.extrude(m.rustDark, [[-1.2, 0.34], [1.1, 0.34], [1.1, 0.5], [0.92, 0.57], [-0.98, 0.57], [-1.2, 0.5]], 0.34, 0, 0, z);
    for (const dz of [-0.148, 0.148]) {
      p.box(m.dark, 0.52, 0.1, 0.03, 1.32, LOOP_Y, z + dz);
      p.box(m.rustDark, 2.1, 0.06, 0.02, 0.02, 0.31, z + dz * 1.24); // the rollers' guard rail along its foot
    }
    p.plain(m.rustDark, toothed(0.3, 0.355, 17, 0.07).translate(-LOOP_HALF, LOOP_Y, z)); // the sprocket
    p.wheel(m.dark, 0.235, 0.4, -LOOP_HALF, LOOP_Y, z, 18);
    p.wheel(m.rustDark, 0.17, 0.46, -LOOP_HALF, LOOP_Y, z, 16);
    p.wheel(m.dark, 0.34, 0.07, LOOP_HALF, LOOP_Y, z, 20); // the idler: its flange, its tread and its hub
    p.wheel(m.rustDark, 0.3, 0.24, LOOP_HALF, LOOP_Y, z, 20);
    p.wheel(m.dark, 0.14, 0.36, LOOP_HALF, LOOP_Y, z, 14);
    p.wheel(m.rustDark, 0.07, 0.42, LOOP_HALF, LOOP_Y, z, 10);
    const ring = (x: number, r: number, n: number, out: number, size: number) => p.bolts(Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.283) * r, LOOP_Y + Math.sin((i / n) * 6.283) * r, z + side * out]), [0, 0, side], size);
    ring(-LOOP_HALF, 0.135, 8, 0.23, 0.03);
    ring(LOOP_HALF, 0.105, 6, 0.18, 0.026);
    for (let i = 0; i < 6; i++) {
      const x = -0.95 + i * 0.38;
      p.wheel(m.dark, 0.075, 0.3, x, 0.21, z, 12); // the bottom rollers
      p.wheel(m.rustDark, 0.04, 0.38, x, 0.21, z, 8);
    }
    for (const x of [-0.45, 0.5]) {
      p.wheel(m.dark, 0.06, 0.26, x, 0.69, z, 10); // the top carriers, each on its bracket off the frame
      p.wheel(m.rustDark, 0.03, 0.34, x, 0.69, z, 8);
      for (const dz of [-0.15, 0.15]) p.box(m.rustDark, 0.07, 0.17, 0.02, x, 0.635, z + dz);
    }
    p.tally('sprocket');
  }
  for (const g of studs) p.add(m.dark, g);
}

/** An engine cover on a side of the hood that looks out along `s`: its raised skin, a frame of louvres or a plain panel, its hinges and its latch. */
function buildCover(p: Machine, m: ExcavatorMaterials, x0: number, x1: number, s: number, louvred: boolean): void {
  const [y0, y1] = [1.32, 1.8];
  const [cx, cy, w, h] = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0];
  const z = s * 1.212;
  const hingeX = louvred ? x0 : x1;
  p.panel(m.yellow, w, h, 0.03, cx, cy, s * 1.2, louvred ? 'hoodL' : 'door'); // the cover, proud of the hood
  p.box(m.dark, w + 0.022, h + 0.022, 0.012, cx, cy, s * 1.1975); // the dark line of the gap round it
  if (louvred) {
    const [lw, lh, ly] = [w - 0.12, 0.3, cy + 0.03];
    p.box(m.dark, lw, lh, 0.012, cx, ly, z); // the dark behind them
    for (const e of [-1, 1]) {
      p.panel(m.yellow, lw + 0.036, 0.026, 0.034, cx, ly + (e * (lh + 0.022)) / 2, z + s * 0.01);
      p.panel(m.yellow, 0.026, lh, 0.024, cx + (e * (lw + 0.022)) / 2, ly, z + s * 0.01);
    }
    for (let i = 0; i < 8; i++) {
      p.plate(m.yellow, new THREE.BoxGeometry(lw - 0.014, 0.034, 0.007).rotateX(-s * 0.75).translate(cx, ly - lh / 2 + (lh * (i + 0.5)) / 8, z + s * 0.014), 'small');
      p.tally('louvre');
    }
  }
  for (const y of [y0 + 0.073, y1 - 0.073]) p.hinge(hingeX, y, s * 1.215, s, 0.11, louvred ? 1 : -1);
  p.latch(louvred ? x1 - 0.035 : x0 + 0.06, louvred ? y0 + 0.07 : cy, s * 1.215, s);
}

/** A tank on the deck's right side from x0 to x1: its rounded shell, its seams, two straps with their bolts, its cap on a neck, and a sight glass if `glass`. */
function buildTank(p: Machine, m: ExcavatorMaterials, x0: number, x1: number, glass: boolean): void {
  const [cx, w, z] = [(x0 + x1) / 2, x1 - x0, 1.07];
  p.slab(m.orange, [[x0, 1.265], [x1, 1.265], [x1, 1.86], [x0, 1.86]], 0.3, z, glass ? 'tank' : 'side', { bevel: 0.03 });
  for (const x of [x0 + 0.1, x1 - 0.1]) {
    p.box(m.dark, 0.04, 0.63, 0.012, x, 1.57, 1.222);
    p.box(m.dark, 0.046, 0.012, 0.326, x, 1.864, z);
    p.bolts([[x, 1.3, 1.227], [x, 1.83, 1.227]], [0, 0, 1], 0.022);
    p.tally('strap');
  }
  p.rod(m.rustDark, [cx, 1.84, z], [cx, 1.915, z], 0.05, 0.05, 12); // its neck and cap
  p.rod(m.dark, [cx, 1.905, z], [cx, 1.94, z], 0.064, 0.06, 12);
  p.box(m.dark, 0.1, 0.018, 0.02, cx, 1.948, z);
  p.tally('filler cap');
  if (glass) {
    p.box(m.dark, 0.05, 0.3, 0.014, cx, 1.58, 1.222); // the sight glass between its two fittings
    p.rod(m.glass, [cx, 1.47, 1.24], [cx, 1.69, 1.24], 0.012, 0.012, 8);
    for (const y of [1.455, 1.705]) p.rod(m.rustDark, [cx, y, 1.222], [cx, y, 1.258], 0.02, 0.02, 8);
    p.tally('sight glass');
  } else {
    p.box(m.chrome, w * 0.3, 0.1, 0.012, cx, 1.6, 1.221); // a maker's plate, its stamping long since unreadable
    p.rod(m.rustDark, [cx, 1.29, 1.2], [cx, 1.29, 1.25], 0.022, 0.022, 6); // the drain plug
  }
}

function buildHouse(p: Machine, m: ExcavatorMaterials): void {
  // The carbody between the tracks, its legs out to the track frames, and the slew ring with its bolts.
  p.extrude(m.rustDark, [[-0.85, 0.56], [0.85, 0.56], [1.0, 0.72], [0.9, 0.98], [-0.9, 0.98], [-1.0, 0.72]], 1.28);
  for (const x of [-0.55, 0.55]) for (const s of [-1, 1]) p.box(m.rustDark, 0.36, 0.2, 0.3, x, 0.67, s * 0.74, 0, 1.2);
  p.add(m.dark, new THREE.CylinderGeometry(0.62, 0.66, 0.08, 20), 0, 1.015, 0);
  p.plain(m.rustDark, new THREE.CylinderGeometry(0.8, 0.8, 0.1, 22).translate(0, 1.095, 0));
  p.panel(m.yellow, 3.05, 0.12, 2.5, -0.175, 1.21, 0, 'top', 'hoodR'); // the deck
  for (const s of [-1, 1]) p.box(m.rustDark, 3.0, 0.05, 0.03, -0.18, 1.165, s * 1.24, 0, 1.2); // the channel along its edge

  // The counterweight: two castings, the seam between them, the eyes it was lifted on by, its bolts and the lamps let into it.
  p.slab(m.orange, [[-2.47, 1.17], [-1.45, 1.17], [-1.45, 1.755], [-2.5, 1.755], [-2.5, 1.36]], 2.46, 0, 'tank', { bevel: 0.035, ends: 'back' });
  p.slab(m.orange, [[-2.5, 1.775], [-1.45, 1.775], [-1.45, 2.35], [-2.22, 2.35], [-2.5, 2.06]], 2.46, 0, 'side', { bevel: 0.035, ends: 'back' });
  p.box(m.dark, 1.02, 0.06, 2.42, -1.968, 1.765, 0);
  for (const z of [-0.72, 0.72]) {
    p.add(m.rustDark, new THREE.TorusGeometry(0.06, 0.018, 5, 10), -1.9, 2.4, z);
    p.box(m.rustDark, 0.18, 0.025, 0.1, -1.9, 2.355, z);
    p.tally('lifting eye');
  }
  p.bolts([-0.8, -0.28, 0.28, 0.8].map((z) => [-2.498, 1.47, z]), [-1, 0, 0], 0.06);
  p.tally('counterweight seam');
  for (const z of [-0.98, 0.98]) {
    p.box(m.dark, 0.05, 0.16, 0.3, -2.492, 1.63, z); // the tail lamps, each in its housing with a rim round the lens
    p.box(m.amber, 0.02, 0.1, 0.22, -2.518, 1.63, z);
    for (const s of [-1, 1]) {
      p.box(m.dark, 0.034, 0.018, 0.28, -2.525, 1.63 + s * 0.061, z);
      p.box(m.dark, 0.026, 0.124, 0.018, -2.525, 1.63, z + s * 0.124);
    }
    p.tally('lamp');
  }

  // The engine hood with its covers, the vent on top, and the handrails along both sides of it.
  p.slab(m.yellow, [[-1.47, 1.25], [-0.4, 1.25], [-0.4, 1.85], [-0.55, 2.05], [-1.47, 2.1]], 2.4, 0, 'hoodL', { other: 'hoodR', ends: 'hoodL' });
  for (const s of [-1, 1]) {
    buildCover(p, m, -1.4, -0.93, s, true);
    buildCover(p, m, -0.88, -0.47, s, false);
    const z = s * 1.12;
    p.tube(m.dark, [[-1.38, 2.07, z], [-1.38, 2.62, z], [-0.62, 2.6, z], [-0.62, 2.03, z]], 0.018);
    p.rod(m.dark, [-1.38, 2.34, z], [-0.62, 2.32, z], 0.014, 0.014, 6);
    for (const x of [-1.38, -0.62]) p.add(m.rustDark, new THREE.CylinderGeometry(0.04, 0.04, 0.016, 8), x, x < -1 ? 2.1 : 2.058, z);
    p.tally('handrail');
  }
  p.box(m.dark, 0.66, 0.03, 0.56, -0.98, 2.075, -0.42); // the vent's dark, its frame and its slats
  for (const s of [-1, 1]) {
    p.panel(m.yellow, 0.72, 0.05, 0.03, -0.98, 2.09, -0.42 + s * 0.285);
    p.panel(m.yellow, 0.03, 0.05, 0.54, -0.98 + s * 0.345, 2.093, -0.42);
  }
  for (let i = 0; i < 9; i++) {
    p.plate(m.yellow, new THREE.BoxGeometry(0.046, 0.008, 0.54).rotateZ(0.5).translate(-1.26 + i * 0.07, 2.1, -0.42), 'small');
    p.tally('louvre');
  }
  // The exhaust: its box, its clamp, its pipe and the rain cap hung at the top; the air cleaner with its bands and its bowl.
  p.rod(m.rustDark, [-1.2, 2.04, 0.75], [-1.2, 2.5, 0.75], 0.085, 0.085, 14);
  p.rod(m.dark, [-1.2, 2.44, 0.75], [-1.2, 2.47, 0.75], 0.092, 0.092, 14);
  p.rod(m.rustDark, [-1.2, 2.48, 0.75], [-1.2, 2.86, 0.75], 0.045, 0.045, 12);
  p.add(m.dark, new THREE.CylinderGeometry(0.058, 0.058, 0.01, 12), -1.18, 2.89, 0.75, 0, 0, 0.6);
  p.rod(m.dark, [-1.235, 2.865, 0.72], [-1.235, 2.865, 0.78], 0.012, 0.012, 6);
  p.rod(m.dark, [-0.8, 2.03, 0.72], [-0.8, 2.42, 0.72], 0.11, 0.11, 16);
  for (const y of [2.14, 2.34]) p.rod(m.rustDark, [-0.8, y, 0.72], [-0.8, y + 0.025, 0.72], 0.117, 0.117, 16);
  p.rod(m.rustDark, [-0.8, 2.41, 0.72], [-0.8, 2.48, 0.72], 0.05, 0.05, 10);
  p.rod(m.dark, [-0.8, 2.47, 0.72], [-0.8, 2.56, 0.72], 0.08, 0.095, 14);

  // The oil tank and the fuel tank down the right side, and the valve block the hoses come from behind the boom's foot.
  buildTank(p, m, -0.3, 0.255, true);
  buildTank(p, m, 0.295, 0.85, false);
  p.box(m.rustDark, 0.34, 0.26, 0.42, 0.12, 1.39, 0.35, 0, 1.2);
  for (let i = 0; i < 4; i++) p.rod(m.dark, [0.12, 1.5, 0.2 + i * 0.1], [0.12, 1.57, 0.2 + i * 0.1], 0.026, 0.026, 7);

  // The way up: two open steps under the cab's door and two at the front of the tanks, hung from the deck on straps, with rails to hold.
  for (const [x, s] of [[0.48, -1], [0.58, 1]]) {
    p.step(x, 1.2, s * 1.38, 0.5, 0.26);
    p.step(x, 0.97, s * 1.43, 0.42, 0.18);
    for (const e of [-1, 1]) p.box(m.rustDark, 0.035, 0.3, 0.012, x + e * 0.222, 1.08, s * 1.43);
  }
  p.tube(m.dark, [[0.93, 1.26, 1.18], [0.93, 2.12, 1.18], [0.93, 2.12, 0.97], [0.93, 1.26, 0.97]], 0.018);
  p.tube(m.dark, [[-0.27, 1.88, -1.19], [-0.27, 1.88, -1.28], [-0.27, 2.64, -1.28], [-0.27, 2.64, -1.19]], 0.016, 0.03);
  p.tally('handrail');
  p.tally('handrail');
  addRustStreaks(p, m.streak, [-0.45, 0.05, 0.5].map((z, i) => ({ x: -2.5, y: 2.03, z, normal: '-x', len: 0.2 + i * 0.025, w: 0.12 }))); // rust run down its back from the top (#1003)
}

/** A lamp looking out along +x: its pot, its rim, its lens and the foot it stands on. */
function buildLampPot(p: Machine, m: ExcavatorMaterials, x: number, y: number, z: number): void {
  const pot = (mat: THREE.Material, r0: number, r1: number, a: number, b: number) => p.rod(mat, [x + a, y, z], [x + b, y, z], r0, r1, 10);
  pot(m.dark, 0.035, 0.065, -0.07, 0);
  pot(m.dark, 0.065, 0.065, 0, 0.03);
  pot(m.rustDark, 0.07, 0.07, 0.022, 0.034);
  pot(m.orange, 0.056, 0.056, 0.02, 0.0385); // its reflector, gone yellow, and the dusty glass over it
  pot(m.glass, 0.055, 0.05, 0.039, 0.046);
  p.box(m.dark, 0.03, 0.09, 0.05, x - 0.02, y - 0.07, z);
  p.tally('lamp');
}

/** A cab on the left of the house: a solid lower skirt, glass above between pillars, a roof, a door with its frame, handle and hinges, a seat and levers. */
function buildCab(p: Machine, m: ExcavatorMaterials): void {
  const x0 = -0.3;
  const x1 = 1.1;
  const z0 = -1.2;
  const z1 = -0.25;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  p.panel(m.yellow, x1 - x0, 0.55, z1 - z0, cx, 1.525, cz, 'skirt'); // the skirt, up to the sills
  for (const px of [x0 + 0.03, x1 - 0.03]) for (const pz of [z0 + 0.03, z1 - 0.03]) p.panel(m.yellow, 0.07, 1.1, 0.07, px, 2.33, pz < cz ? pz - 0.005 : pz + 0.005);
  p.plate(m.yellow, new THREE.ExtrudeGeometry(new THREE.Shape([[-0.78, -0.57], [0.78, -0.57], [0.78, 0.57], [-0.78, 0.57]].map(([a, b]) => new THREE.Vector2(a, b))),
    { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelOffset: -0.03, bevelThickness: 0.03, bevelSegments: 1, steps: 1 }).rotateX(-Math.PI / 2).translate(cx, 2.88, cz), 'top', { ends: 'hoodR' }); // the roof, pressed, its edges turned
  for (const s of [-1, 1]) p.box(m.dark, 1.44, 0.02, 0.014, cx, 2.842, cz + s * 0.535); // the drip rail's shadow under it
  for (const z of [cz - 0.3, cz, cz + 0.3]) p.panel(m.yellow, 1.2, 0.024, 0.06, cx - 0.06, 2.985, z); // the ribs pressed in it
  // The glass, years after it was left (#1003): the windscreen put through, a hole with the glass jagged round it and its shards on the deck in
  // front; the door's pane starred and crazed; the little pane beside the door gone, a few shards on the sill; the back and the right side dirty but whole.
  const rnd = seeded(1003);
  p.add(m.cracked, brokenPaneGeometry(0.82, 1.0, rnd, { hole: [0.42, 0.56], size: 0.62 }), x1 - 0.005, 2.325, cz, 0, Math.PI / 2, 0);
  for (const [stuff, n, y] of [[m.glass, 9, 1.271], [m.chrome, 8, 1.2765]] as const) { // on the ledge of deck under it, a strip 25 cm deep: some dark, some catching the light
    p.add(stuff, shardsGeometry(seeded(n * 5), n, 0.17).scale(0.45, 1, 1.9), x1 + 0.125, y, cz);
  }
  p.box(m.glass, 0.012, 1.0, 0.82, x0 + 0.005, 2.325, cz, 0);
  p.box(m.glass, 1.2, 1.0, 0.012, cx, 2.325, z1 - 0.005, 0);
  p.add(m.cracked, new THREE.BoxGeometry(0.86, 0.86, 0.012), 0.5, 2.35, z0 + 0.012);
  p.add(m.glass, shardsGeometry(rnd, 3, 0.1), x0 + 0.17, 1.802, z0 + 0.1);
  p.panel(m.yellow, 0.05, 1.0, 0.05, 0.47, 2.33, z1 - 0.03); // the right side's mullion
  p.panel(m.yellow, 0.05, 0.07, 0.8, x0 + 0.032, 2.833, cz); // the rails over the back and right panes, up into the roof
  p.panel(m.yellow, 1.26, 0.07, 0.05, cx, 2.836, z1 - 0.034);
  // The seals round the windscreen and the back pane, perished black.
  for (const [x, s] of [[x1, 1], [x0, -1]]) {
    for (const e of [-1, 1]) {
      p.box(m.dark, 0.026, 0.028, 0.82, x + s * 0.002, 2.325 + e * 0.492, cz);
      p.box(m.dark, 0.018, 0.95, 0.028, x + s * 0.002, 2.325, cz + e * 0.402);
    }
  }
  // The door: its frame, a lower panel, a handle on stand-offs, two hinges.
  const zb = (w: number, h: number, x: number, y: number, outer: number, inner: number) => p.panel(m.yellow, w, h, inner - outer, x, y, (outer + inner) / 2); // a bar of the frame from `outer` to `inner` in z
  zb(0.82, 0.04, 0.5, 2.8, z0 - 0.038, z0 + 0.004);
  zb(0.82, 0.04, 0.5, 1.34, z0 - 0.038, z0 + 0.004);
  zb(0.82, 0.03, 0.5, 1.9, z0 - 0.03, z0);
  for (const x of [0.07, 0.93]) zb(0.04, 1.5, x, 2.07, z0 - 0.045, z0 + 0.01);
  p.panel(m.yellow, 0.8, 0.52, 0.014, 0.5, 1.62, z0 - 0.006, 'door');
  p.box(m.dark, 0.145, 0.09, 0.01, 0.22, 1.78, z0 - 0.014);
  p.box(m.rustDark, 0.16, 0.03, 0.022, 0.22, 1.78, z0 - 0.07);
  for (const x of [0.17, 0.27]) p.box(m.dark, 0.025, 0.02, 0.06, x, 1.78, z0 - 0.038);
  p.tally('latch');
  for (const y of [1.5, 2.6]) p.hinge(0.965, y, z0 - 0.042, -1, 0.1, -1);
  // The grab handles by the door and the windscreen, the mirror on its bent arm, the wiper, the roof lamps and the beacon.
  p.tube(m.dark, [[x1 - 0.02, 1.92, z0 + 0.03], [x1 + 0.07, 1.92, z0 + 0.03], [x1 + 0.07, 2.66, z0 + 0.03], [x1 - 0.02, 2.66, z0 + 0.03]], 0.016, 0.03);
  p.tally('handrail');
  p.tube(m.dark, [[x1 - 0.04, 2.72, z0 + 0.02], [x1 + 0.1, 2.74, z0 - 0.12], [x1 + 0.13, 2.74, z0 - 0.3], [x1 + 0.13, 2.36, z0 - 0.3]], 0.01, 0.05);
  p.plate(m.yellow, new THREE.BoxGeometry(0.03, 0.32, 0.18).translate(x1 + 0.155, 2.54, z0 - 0.3), 'small');
  p.box(m.chrome, 0.006, 0.28, 0.15, x1 + 0.139, 2.54, z0 - 0.3); // its glass, looking back at the seat
  for (const y of [2.46, 2.62]) p.box(m.dark, 0.03, 0.03, 0.05, x1 + 0.135, y, z0 - 0.3);
  p.tally('mirror');
  p.rod(m.dark, [x1 - 0.02, 1.825, cz + 0.3], [x1 + 0.03, 1.825, cz + 0.3], 0.02, 0.02, 8); // the wiper's spindle, its arm and its blade, parked across the foot of the glass
  p.rod(m.dark, [x1 + 0.026, 1.825, cz + 0.3], [x1 + 0.022, 1.89, cz - 0.1], 0.008, 0.006, 5);
  p.box(m.dark, 0.012, 0.014, 0.44, x1 + 0.016, 1.893, cz - 0.1);
  for (const z of [cz - 0.36, cz + 0.36]) buildLampPot(p, m, x1 - 0.08, 3.09, z);
  p.rod(m.dark, [x0 + 0.2, 2.97, cz - 0.15], [x0 + 0.2, 3.02, cz - 0.15], 0.085, 0.075, 14);
  p.rod(m.amber, [x0 + 0.2, 3.0, cz - 0.15], [x0 + 0.2, 3.12, cz - 0.15], 0.062, 0.052, 14);
  // The seat, the levers and the console inside.
  p.box(m.rustDark, 0.2, 0.35, 0.2, 0.05, 1.975, cz);
  const cushion = (pts: ReadonlyArray<readonly [number, number]>, w: number) => p.plain(m.dark, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))),
    { depth: w - 0.07, steps: 1, bevelEnabled: true, bevelSize: 0.03, bevelOffset: -0.03, bevelThickness: 0.035, bevelSegments: 1 }).translate(0, 0, cz - w / 2 + 0.035));
  cushion([[-0.18, 2.15], [0.24, 2.13], [0.3, 2.19], [0.26, 2.27], [-0.18, 2.25]], 0.47); // the squab, its front edge rolled, and the back leant off it
  cushion([[-0.16, 2.24], [-0.06, 2.26], [-0.12, 2.56], [-0.16, 2.74], [-0.26, 2.72], [-0.24, 2.4]], 0.44);
  for (const z of [cz - 0.28, cz + 0.28]) {
    p.rod(m.dark, [-0.16, 2.37, z], [0.24, 2.37, z], 0.03, 0.026, 7); // an armrest, and the post it is held to the squab by
    p.rod(m.rustDark, [-0.02, 2.2, z], [-0.02, 2.36, z], 0.014, 0.014, 5);
    p.rod(m.rustDark, [-0.02, 2.2, z], [-0.02, 2.2, cz], 0.014, 0.014, 5);
    p.rod(m.dark, [0.45, 1.8, z], [0.45, 2.2, z], 0.02);
    p.add(m.dark, new THREE.SphereGeometry(0.04, 6, 4), 0.45, 2.22, z);
  }
  p.extrude(m.dark, [[0.4, 1.8], [0.86, 1.8], [0.86, 2.06], [0.66, 2.16], [0.4, 2.16]], 0.12, 0, 0, z1 - 0.13); // the console, its dials in its sloped face
  for (const x of [0.47, 0.57]) p.wheel(m.chrome, 0.034, 0.012, x, 2.07, z1 - 0.191, 10);
  p.box(m.rustDark, 0.06, 0.04, 0.22, 0.85, 1.82, cz);
}

const ARM_Z = 0.35; // the boom's middle, out to the cab's right
const BUCKET_DROP = 1.25; // from the bucket pin down to the cutting edge, as the arm is set

/**
 * The bucket hung from its pin at `S`, as a digger is parked: curled flat on its floor, its teeth towards the tracks and its back to what it was digging.
 * It is built for a floor `BUCKET_DROP` and 3 cm under the pin, then drawn up or down below its ears to lie flat on `rest` (#1592), so the pin and the
 * stick stay where they are. Returns the cutting edge, [x, y].
 */
function buildBucket(out: Machine, m: ExcavatorMaterials, S: readonly number[], lug: readonly number[], rest: Rest): number[] {
  const p = new Parts();
  const zc = ARM_Z;
  const SOLE = -(BUCKET_DROP + 0.03);
  const curl = new THREE.CatmullRomCurve3([[0.4, -0.13], [0.74, -0.27], [0.96, -0.55], [1.05, -0.86], [0.97, -1.1], [0.74, -1.235], [0.44, SOLE]].map(([u, v]) => new THREE.Vector3(u, v, 0)), false, 'centripetal');
  const round = curl.getPoints(12).map((q) => [q.x, Math.max(SOLE, q.y)]);
  const back = [[-0.07, -0.24], ...round, [0.065, SOLE]]; // round from its top plate to its lip
  const side = [...back.map(([u, v]) => [u, Math.max(v, SOLE + 0.009)]), [0.155, -0.8], [0.09, -0.45]]; // and back up the cut of its mouth
  for (const s of [-1, 1]) {
    p.extrude(m.rustDark, side, 0.03, 0, 0, zc + s * 0.52);
    p.extrude(m.rustDark, [[0.045, SOLE + 0.012], [0.24, SOLE + 0.012], [0.29, -0.82], [0.18, -0.74], [0.135, -0.84]], 0.02, 0, 0, zc + s * 0.541); // the side cutter bolted on its front edge
    for (const [u, v] of [[0.15, -1.17], [0.18, -1.02], [0.21, -0.87]]) p.add(m.dark, new THREE.ConeGeometry(0.024, 0.014, 6, 1, true).rotateX((s * Math.PI) / 2), u, v, zc + s * 0.557);
    p.extrude(m.rustDark, [[-0.09, -0.26], [-0.11, 0.05], [-0.03, 0.12], [0.12, 0.13], [0.26, 0.22], [0.42, 0.2], [0.47, 0.08], [0.46, -0.2]], 0.04, 0, 0, zc + s * 0.215); // an ear
  }
  const plate = (A: readonly number[], B: readonly number[], t: number, w: number, z: number, inset: number, mat: THREE.Material): void => { // a plate from A to B, `inset` m in from the outline (out, if less than 0)
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const n = [(B[1] - A[1]) / L, -(B[0] - A[0]) / L];
    p.beam(mat, A[0] + n[0] * inset, A[1] + n[1] * inset, B[0] + n[0] * inset, B[1] + n[1] * inset, t, w, z, 1.2);
  };
  for (let i = 0; i < back.length - 1; i++) plate(back[i], back[i + 1], 0.03, i % 2 ? 1.008 : 1, zc, i === back.length - 2 ? 0.0155 : 0.0195, m.rustDark);
  for (let i = 3; i < 11; i++) for (const z of [-0.34, 0, 0.34]) plate(back[i], back[i + 1], 0.022, 0.08, zc + z, -0.008, m.dark); // the wear strips up its back
  p.box(m.dark, 0.1, 0.045, 0.99, 0.05, SOLE + 0.0285, zc); // the cutting edge, its adapters and its teeth
  for (let i = 0; i < 5; i++) {
    const z = zc - 0.42 + i * 0.21;
    p.box(m.rustDark, 0.13, 0.075, 0.075, 0.025, SOLE + 0.05, z);
    const tooth = new THREE.CylinderGeometry(0.018, 0.045, 0.13, 4).rotateY(Math.PI / 4).rotateZ(Math.PI / 2).scale(1, 0.75, 1);
    p.add(m.dark, tooth, -0.07, SOLE + 0.0255, z);
  }
  // What was left in it: spoil dried on its floor, short of where its back curls up, and a few stones.
  for (const [u, z, r, h] of [[0.33, -0.19, 0.17, 0.13], [0.35, 0.16, 0.15, 0.08]]) p.add(m.rustDark, new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, h, r * 1.7), u, SOLE + 0.022, zc + z);
  for (const [u, z, r] of [[0.2, 0.02, 0.045], [0.17, -0.3, 0.035], [0.22, 0.38, 0.05]]) p.add(m.chrome, new THREE.OctahedronGeometry(r).scale(1.2, 0.8, 1), u, SOLE + 0.03 + r * 0.5, zc + z, 0, z * 9, 0.3);
  for (const [mat, geos] of p.byMaterial) for (const g of geos) {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [u, v, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      const t = Math.max(0, Math.min(1, (v + 0.3) / (SOLE + 0.3)));
      const floor = rest(S[0] + u, z) - S[1]; // where its floor has to be, down from the pin
      pos.setXYZ(i, S[0] + u, S[1] + Math.max(floor, v + t * (floor - SOLE)), z); // and nothing of it lower, its wear strips included
    }
    out.add(mat, g);
  }
  out.pin(S, zc, 0.3, 0.05);
  out.pin(lug, zc, 0.33, 0.04);
  const u = S[0] + 0.065;
  return [u, rest(u, zc) + 0.02];
}

/** How each beam of the arm lies in the side view, in radians up from level. */
export const ARM_LEANS = { foot: 0.95, boom: 0.3, stick: -1.15 };

/** The boom, stick and bucket, the rams that work them, and the hoses. Returns the joints and links for a test to hold the machine to. */
function buildArm(p: Machine, m: ExcavatorMaterials, rest: Rest): ArmShape {
  const zc = ARM_Z;
  const P0 = [1.0, 1.5];
  const { foot: a1, boom: a2, stick: as } = ARM_LEANS;
  const M = [P0[0] + 1.7 * Math.cos(a1), P0[1] + 1.7 * Math.sin(a1)];
  const E = [M[0] + 2.3 * Math.cos(a2), M[1] + 2.3 * Math.sin(a2)];
  const stickLen = (E[1] - (0.03 + BUCKET_DROP)) / -Math.sin(as);
  const d = [Math.cos(as), Math.sin(as)];
  const S = [E[0] + d[0] * stickLen, E[1] + d[1] * stickLen];
  const up = [-d[1], d[0]]; // the stick's upward normal
  const along = (A: number[], B: number[], t: number, off: number): number[] => {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    return [A[0] + u[0] * t * L - u[1] * off, A[1] + u[1] * t * L + u[0] * off];
  };

  // The foot: two ears on a plate on the deck, a pin through them and the boom.
  p.panel(m.yellow, 0.8, 0.06, 0.64, 1.0, 1.295, zc);
  for (const z of [0.065, 0.635]) p.slab(m.yellow, [[0.6, 1.25], [1.3, 1.25], [1.3, 1.5], [1.17, 1.72], [0.86, 1.72], [0.7, 1.5]], 0.05, z, 'small');
  p.pin(P0, zc, 0.35, 0.05);
  // The boom: two box beams meeting at a bend, each with its plates top and bottom standing a little proud, filled round with a boss, then the pins.
  const box = (A: number[], B: number[], h: number, w: number, part: string) => {
    p.girder(m.yellow, A, B, h, w, zc, `${part}L`, { other: `${part}R`, ends: 'top' });
    for (const s of [-1, 1]) p.girder(m.yellow, along(A, B, s < 0 && part === 'boom' ? 0.045 : 0.02, (s * (h + 0.012)) / 2), along(A, B, 0.98, (s * (h + 0.012)) / 2), 0.022, w + 0.036, zc, 'top', { ends: 'top' });
  };
  box(P0, M, 0.55, 0.46, 'foot');
  box(M, E, 0.5, 0.44, 'boom');
  const [in1, in2] = [[P0, M], [M, E]].map(([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0]));
  const half = (in1 - in2) / 2; // the weld across the belly, in the corner where the two bottom plates meet
  const weld = [M[0] + Math.sin((in1 + in2) / 2) * (0.272 / Math.cos(half)), M[1] - Math.cos((in1 + in2) / 2) * (0.272 / Math.cos(half))];
  p.rod(m.rustDark, [weld[0], weld[1], zc - 0.243], [weld[0], weld[1], zc + 0.243], 0.03, 0.03, 8);
  p.wheel(m.rustDark, 0.275, 0.42, P0[0], P0[1], zc, 18);
  p.wheel(m.rustDark, 0.275, 0.39, M[0], M[1], zc, 18);
  p.plate(m.yellow, new THREE.CylinderGeometry(0.265, 0.265, 0.5, 26).rotateX(Math.PI / 2).translate(E[0], E[1], zc), 'hoodL', { ends: 'trim' });
  for (const s of [-1, 1]) {
    p.wheel(m.rustDark, 0.15, 0.03, E[0], E[1], zc + s * 0.255, 20); // the pin's boss on it, bolted round
    p.bolts(Array.from({ length: 6 }, (_, i) => [E[0] + Math.cos(i * 1.047) * 0.118, E[1] + Math.sin(i * 1.047) * 0.118, zc + s * 0.269]), [0, 0, s], 0.028);
  }
  p.pin(E, zc, 0.3, 0.055);
  // The stick, a taper from the elbow to the bucket pin, with a stiffener welded on each side at its foot, an ear behind the elbow for its ram, and the pin.
  const stickPts = (t0: number, t1: number, w0: number, w1: number) => {
    const A = along(E, S, t0, 0);
    const B = along(E, S, t1, 0);
    return [[A[0] + up[0] * w0, A[1] + up[1] * w0], [A[0] - up[0] * w0, A[1] - up[1] * w0], [B[0] - up[0] * w1, B[1] - up[1] * w1], [B[0] + up[0] * w1, B[1] + up[1] * w1]];
  };
  p.slab(m.orange, stickPts(0, 1, 0.25, 0.14), 0.34, zc, 'stickL', { turn: as, other: 'stickR', ends: 'stickR', bevel: 0.012 });
  for (const z of [zc - 0.174, zc + 0.174]) p.slab(m.orange, stickPts(0.72, 0.95, 0.13, 0.11), 0.02, z, 'small', { turn: as });
  const ear = [E[0] - d[0] * 0.4, E[1] - d[1] * 0.4];
  p.girder(m.orange, E, ear, 0.3, 0.28, zc, 'small');
  p.wheel(m.rustDark, 0.15, 0.3, ear[0], ear[1], zc, 16);
  p.pin(ear, zc, 0.19, 0.035);
  p.wheel(m.rustDark, 0.15, 0.36, S[0], S[1], zc, 16);

  const lug = [S[0] + 0.33, S[1] + 0.11];
  const bucketTip = buildBucket(p, m, S, lug, rest);
  // The linkage: two arms up off the stick, and a dog-bone each side down to the bucket's top lug.
  const hk = along(E, S, 0.86, 0.28);
  const strut = along(E, S, 0.86, 0.0);
  for (const s of [-1, 1]) {
    p.girder(m.orange, strut, hk, 0.1, 0.03, zc + s * 0.2, 'small');
    p.wheel(m.rustDark, 0.065, 0.044, hk[0], hk[1], zc + s * 0.2, 12);
    p.girder(m.orange, hk, lug, 0.1, 0.05, zc + s * 0.272, 'small');
    for (const q of [hk, lug]) p.wheel(m.rustDark, 0.075, 0.062, q[0], q[1], zc + s * 0.272, 14);
  }
  p.pin(strut, zc, 0.235, 0.035);
  p.pin(hk, zc, 0.33, 0.032);

  // The rams: a black body with a gland where its rod comes out, a chrome rod, an eye at each end, and a port near its foot for its hose.
  const ram = (a: number[], b: number[], z: number, { r = 0.075, frac = 0.55, port = 1 }: { r?: number, frac?: number, port?: number } = {}): number[] => {
    const at = (t: number, off = 0): number[] => [...along(a, b, t, off), z];
    p.rod(m.dark, at(0.03), at(frac), r, r, 14);
    p.rod(m.chrome, at(frac - 0.02), at(1), r * 0.55, r * 0.55, 10);
    p.rod(m.rustDark, at(frac - 0.035), at(frac + 0.02), r * 1.2, r * 1.2, 14);
    p.rod(m.dark, at(frac + 0.015), at(frac + 0.035), r * 0.85, r * 0.85, 12);
    p.wheel(m.rustDark, r * 1.05, 0.13, a[0], a[1], z, 12);
    p.wheel(m.rustDark, r, 0.14, b[0], b[1], z, 12);
    p.rod(m.rustDark, at(0.15, port * r * 0.8), at(0.15, port * (r + 0.035)), 0.024, 0.024, 8);
    return at(0.15, port * (r + 0.05));
  };
  // The two boom rams, from the deck at each side of the boom up to a cross tube hung under it between two gussets.
  const lugB = along(P0, M, 0.68, -0.33);
  const gusset = [along(P0, M, 0.5, -0.24), along(P0, M, 0.64, -0.41), along(P0, M, 0.72, -0.41), along(P0, M, 0.86, -0.24)];
  for (const s of [-1, 1]) {
    const z = zc + s * 0.47;
    const base = [0.82, 1.42];
    for (const e of [-1, 1]) p.extrude(m.rustDark, [[0.72, 1.26], [0.95, 1.26], [0.89, 1.49], [0.75, 1.49]], 0.022, 0, 0, z + e * 0.082);
    p.pin(base, z, 0.11, 0.028);
    const port = ram(base, lugB, z, { port: 1 });
    p.slab(m.yellow, gusset, 0.03, zc + s * 0.225, 'small', { turn: a1 });
    const from = [0.3, 1.5, zc + s * 0.15];
    p.hose([from, [0.42, 1.62, zc + s * 0.3], [0.62, 1.78, z], port], 0.02);
  }
  p.pin(lugB, zc, 0.56, 0.035);
  p.rod(m.rustDark, [lugB[0], lugB[1], zc - 0.38], [lugB[0], lugB[1], zc + 0.38], 0.055, 0.055, 12);
  // The stick ram, from a bracket on the boom's top to the stick's ear; the bucket ram along the stick's top to the linkage.
  const stickBase = along(M, E, 0.28, 0.42);
  for (const s of [-1, 1]) p.slab(m.yellow, [along(M, E, 0.2, 0.25), along(M, E, 0.36, 0.25), along(M, E, 0.31, 0.49), along(M, E, 0.25, 0.49)], 0.03, zc + s * 0.085, 'small', { turn: a2 });
  p.pin(stickBase, zc, 0.12, 0.03);
  const stickPort = ram(stickBase, ear, zc, { r: 0.08, frac: 0.52 });
  const kTop = along(E, S, 0.2, 0.34);
  for (const s of [-1, 1]) p.slab(m.orange, [along(E, S, 0.12, 0.2), along(E, S, 0.28, 0.2), along(E, S, 0.235, 0.41), along(E, S, 0.165, 0.41)], 0.03, zc + s * 0.085, 'small', { turn: as });
  p.pin(kTop, zc, 0.12, 0.03);
  const bucketPort = ram(kTop, hk, zc, { r: 0.07, frac: 0.55 });

  // The hoses: from the valve block up over the boom's foot and along its top in clips, one up to the stick ram's port and two that loop round over the
  // elbow to the bucket ram's.
  const onTop = (A: number[], B: number[], t: number, h: number, z: number): number[] => [...along(A, B, t, h / 2 + 0.05), z];
  for (const [z, end] of [[zc - 0.16, 0], [zc + 0.13, 1], [zc + 0.18, 2]] as const) {
    const start = [[0.2, 1.57, zc - 0.05 + end * 0.1], [0.3, 1.86, zc - 0.05 + end * 0.1], onTop(P0, M, 0.12, 0.57, z), onTop(P0, M, 0.5, 0.55, z), onTop(P0, M, 0.9, 0.55, z)];
    if (!end) p.hose([...start, onTop(M, E, 0.2, 0.5, z), onTop(M, E, 0.3, 0.5, z), [stickPort[0] + 0.03, stickPort[1] + 0.05, zc - 0.07], stickPort], 0.02, 0.01);
    else {
      const away = end === 1 ? 0 : 0.04;
      p.hose([...start, onTop(M, E, 0.15, 0.5, z), onTop(M, E, 0.5, 0.5, z), onTop(M, E, 0.86, 0.5, z + 0.03), [E[0] + 0.3 + away, E[1] + 0.42 + away, z + 0.06], [E[0] + 0.62 + away, E[1] + 0.06, z + 0.02],
        end === 1 ? [bucketPort[0] + 0.05, bucketPort[1] + 0.05, zc + 0.02] : [bucketPort[0] + 0.1, bucketPort[1] - 0.1, zc + 0.06], end === 1 ? bucketPort : [...along(kTop, hk, 0.5, 0.11), zc]], 0.02, 0.01, 7);
      if (end === 2) p.rod(m.rustDark, [...along(kTop, hk, 0.5, 0.05), zc], [...along(kTop, hk, 0.5, 0.1), zc], 0.024, 0.024, 8); // the port at the ram's other end
    }
  }
  for (const [A, B, t, h] of [[P0, M, 0.35, 0.55], [P0, M, 0.72, 0.55], [M, E, 0.45, 0.5], [M, E, 0.7, 0.5]] as const) {
    const turn = Math.atan2(B[1] - A[1], B[0] - A[0]);
    const [x, y] = along([...A], [...B], t, h / 2 + 0.044);
    p.add(m.rustDark, new THREE.BoxGeometry(0.05, 0.062, 0.16), x, y, zc + 0.155, 0, 0, turn); // a clip over them, bolted down to the boom
    if (A === P0) p.add(m.rustDark, new THREE.BoxGeometry(0.05, 0.062, 0.08), x, y, zc - 0.16, 0, 0, turn);
    p.tally('hose clip');
  }
  // Rust streaming from every pin (#1003), down the face it shows on, both sides: the foot's ears, the boom under its bend, the elbow's boss and the
  // stick under it, the stick ram's ear, the bucket's side plates and its ears, and the boom rams' feet. Each starts under its pin's collar (#1592), and
  // none lies across two faces, so nothing see-through is drawn inside steel.
  const streaks: RustStreak[] = [];
  const both = (x: number, y: number, half: number, len: number, w = 0.09) => {
    streaks.push({ x, y, z: zc + half, normal: '+z', len, w }, { x, y, z: zc - half, normal: '-z', len, w });
  };
  both(P0[0], P0[1] - 0.07, 0.31, 0.16);
  both(M[0], M[1] + 0.1, 0.23, 0.42);
  both(E[0], E[1] - 0.08, 0.25, 0.17, 0.12);
  both(E[0] + 0.13, E[1] - 0.34, 0.17, 0.36, 0.08);
  both(ear[0], ear[1] - 0.05, 0.15, 0.09, 0.06);
  const deep = Math.min(1, (S[1] - rest(S[0] + 0.6, zc) - 0.3) / (BUCKET_DROP - 0.27)); // how much of its full depth the bucket has on this floor
  both(S[0] + 0.42, S[1] - 0.22, 0.535, 0.62 * deep, 0.14);
  both(S[0] + 0.72, S[1] - 0.33, 0.535, 0.5 * deep, 0.1);
  for (const s of [-1, 1]) streaks.push({ x: 0.82, y: 1.385, z: zc + s * (0.47 + 0.093), normal: s > 0 ? '+z' : '-z', len: 0.11, w: 0.05 });
  both(lugB[0] - 0.02, lugB[1] + 0.11, 0.24, 0.1, 0.05);
  both(stickBase[0], stickBase[1] - 0.045, 0.1, 0.11, 0.05);
  both(kTop[0], kTop[1] - 0.045, 0.1, 0.08, 0.05);
  both(hk[0], hk[1] - 0.045, 0.303, 0.03, 0.04);
  addRustStreaks(p, m.streak, streaks);
  return {
    joints: [{ name: 'boomFoot', at: P0 }, { name: 'boomBend', at: M }, { name: 'elbow', at: E }, { name: 'bucketPin', at: S }],
    links: [
      { name: 'boom1', a: P0, b: M, halfH: 0.275 },
      { name: 'boom2', a: M, b: E, halfH: 0.25 },
      { name: 'stick', a: E, b: S, halfH: 0.25 },
    ],
    bucketTip,
    pin: S,
  };
}

/** Where the bucket comes down, in the machine's frame: under its lip and under the bend of its floor, in the middle and out to one side. */
const RESTS: ReadonlyArray<readonly [number, number]> = [[5.2, ARM_Z], [5.95, ARM_Z], [5.2, ARM_Z + 0.5]];

/**
 * What the bucket lies on, in the frame of a machine standing at `stand` (#1592): the plane through the ground, or the pad, under its floor. `heightAt` is
 * how high that is at (x, z) in the game's metres. The machine is set down 3 cm and tipped with the lie of the land, so this is seldom its own y = 0.
 */
export function bucketRest(stand: THREE.Matrix4, heightAt: (x: number, z: number) => number): Rest {
  const [a, b, c] = RESTS.map(([x, z]) => {
    let y = 0;
    for (let i = 0; i < 4; i++) {
      const at = new THREE.Vector3(x, y, z).applyMatrix4(stand);
      y += heightAt(at.x, at.z) - at.y;
    }
    return y;
  });
  const [alongX, alongZ] = [(b - a) / (RESTS[1][0] - RESTS[0][0]), (c - a) / (RESTS[2][1] - RESTS[0][1])];
  return (x, z) => a + (x - RESTS[0][0]) * alongX + (z - ARM_Z) * alongZ;
}

/** The excavator: `{ group, boxes, joints, links, bucketTip }`. `boxes` are its colliders in its own frame ([x, y, z, half x, half y, half z]). `rest` is what its bucket lies on (`bucketRest`). */
export function buildExcavator(m: ExcavatorMaterials, rest: Rest = () => 0): Excavator {
  const p = new Machine(m);
  buildTracks(p, m);
  buildHouse(p, m);
  buildCab(p, m);
  const arm = buildArm(p, m, rest);
  // Each run of rust is one of the page's, in turn.
  (p.byMaterial.get(m.streak) ?? []).forEach((g, i) => {
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setX(k, ((i * 5) % RUNS + uv.getX(k)) / RUNS);
  });
  const group = p.build();
  group.name = 'excavator';
  group.userData.fittings = p.counts;
  const pin = arm.pin;
  const boxes = [
    [-0.3, 0.7, 0, 2.2, 0.7, 1.31], // the tracks and the deck
    [-0.9, 2.1, 0, 1.6, 0.9, 1.2], // the counterweight, hood and cab
    [pin[0] + 0.3, 0.65, 0.35, 0.75, 0.65, 0.55], // the bucket on the ground
  ];
  return { group, boxes, ...arm };
}
