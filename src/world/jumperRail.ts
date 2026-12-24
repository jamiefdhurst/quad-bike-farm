import * as THREE from 'three';
import { COAT_COLLAR_COLOUR } from '../npc/coats.ts';
import { Parts } from './parts.ts';
import { paletteMaterial } from './kits/palette.ts';
import { plank } from './kits/timber.ts';
import { workshopMaterial } from './kits/workshop.ts';
import { addBolts } from './entranceKit.ts';

/** A point of a jumper's surface: x, y, z and how much its colour is shaded. */
type ShadedPoint = [number, number, number, number];

/** The sizes of a hanging jumper or coat (`HANGING_JUMPER`, `HANGING_COAT`). */
export type Hanging = typeof HANGING_JUMPER;

/** Where the rack stands in the barn: its middle, the bar's height and length, and its turn. */
interface RailSpot { x: number; y: number; z: number; length: number; yaw?: number }

/** The cloth a hanging garment is drawn in, by kind (a jumper's knit, a wax jacket's cotton, a collar's cord) and colour: npc/jumpers.ts garmentCloth. */
export type GarmentCloth = (kind: 'knit' | 'wax' | 'cord', colour: THREE.ColorRepresentation) => THREE.Material;

/** A jumper or coat that hangs on the rack: its id and colour. */
interface HungGarment { id: string; color: THREE.ColorRepresentation }

// The peg stand in the barn where the jumpers and coats hang (#1411): see JumperRail. Each jumper is one soft knitted shape: a flattened body
// hanging from sloping shoulders round a ribbed neck, sleeves falling either side with a slight bend, ribbed cuffs and hem, and loose folds that
// deepen towards the hem.


const smooth01 = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

// Sizes, in metres, of a hanging jumper. Its front faces +z; y = 0 is the top of the hanger's hook.
export const HANGING_JUMPER = {
  shoulderY: -0.07, // the shoulder seams, where the hanger holds it
  slope: 0.06, // how far the shoulders drop from the neck to the seam
  halfWidth: 0.23, // the body, at the chest
  halfDepth: 0.06, // front to back, hanging with the weight of the knit
  length: 0.58, // shoulder to hem
  neckX: 0.08, // half-width of the neck opening
  neckZ: 0.045,
  sleeveLength: 0.52,
  sleeveRadius: 0.055,
  rib: 0.06, // depth of the ribbed hem and cuffs
  ribShade: 0.78, // how much darker the ribbing is
};

// A wax jacket hanging at the other end: longer and squarer than a jumper, hardly gathered at the hem and cuffs, with a
// corduroy collar standing round the neck.
export const HANGING_COAT = {
  ...HANGING_JUMPER,
  halfWidth: 0.25,
  halfDepth: 0.09,
  length: 0.72,
  neckX: 0.075,
  sleeveLength: 0.58,
  sleeveRadius: 0.06,
  rib: 0.02,
  ribShade: 0.85,
};

/** A superellipse: a flattened loop with rounded ends, the shape of a garment hanging flat. */
function loop(halfW: number, halfD: number, ang: number, n = 3): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [halfW * Math.sign(c) * Math.abs(c) ** (2 / n), halfD * Math.sign(s) * Math.abs(s) ** (2 / n)];
}

/**
 * The jumper's surface as rings of points, joined into one smooth mesh: [x, y, z, shade] per point, ring after ring, each
 * ring `around` points closing on itself. Pure: no Three.js objects, so it can be tested.
 */
/** Height of the shoulder line at x across a hanging jumper: highest at the neck, dropping to the seams. */
export function shoulderHeight(x: number, J: Hanging = HANGING_JUMPER): number {
  return J.shoulderY + 0.012 - J.slope * smooth01(Math.abs(x) / J.halfWidth);
}

export function hangingJumperRings(J: Hanging = HANGING_JUMPER, around = 28): ShadedPoint[][][] {
  const parts: ShadedPoint[][][] = [];
  const shoulderAt = (x: number): number => shoulderHeight(x, J);
  // Body: from the ribbed neck up and over the shoulders, then down to the hem.
  const body: ShadedPoint[][] = [];
  const neckRings = 3;
  const shoulderRings = 4;
  const bodyRings = 14;
  for (let k = 0; k < neckRings; k++) {
    // The neckband: a short rib standing up round the opening.
    const ring: ShadedPoint[] = [];
    for (let i = 0; i < around; i++) {
      const ang = (i / around) * Math.PI * 2;
      const [x, z] = loop(J.neckX + 0.004 * (k === 1 ? 1 : 0), J.neckZ, ang, 2.2);
      const dip = z > 0 ? 0.03 : 0.01; // the neck opening dips lower at the front than the back
      ring.push([x, J.shoulderY + 0.03 - dip - 0.012 * (neckRings - 1 - k), z, J.ribShade]);
    }
    body.push(ring);
  }
  for (let k = 1; k <= shoulderRings; k++) {
    // Out from the neck to the shoulder seams, over the hanger.
    const t = k / shoulderRings;
    const ring: ShadedPoint[] = [];
    for (let i = 0; i < around; i++) {
      const ang = (i / around) * Math.PI * 2;
      const [nx, nz] = loop(J.neckX, J.neckZ, ang, 2.2);
      const [bx, bz] = loop(J.halfWidth * 0.96, J.halfDepth * 0.8, ang);
      const x = nx + (bx - nx) * t;
      const z = nz + (bz - nz) * t;
      const dip = (z > 0 ? 0.03 : 0.01) * (1 - t);
      ring.push([x, shoulderAt(x) + 0.018 - dip - 0.012 * t * t, z, 1]);
    }
    body.push(ring);
  }
  for (let k = 1; k <= bodyRings; k++) {
    // Down to the hem: a little fuller through the middle, gathered by the rib at the bottom, with soft folds lower down.
    const v = k / bodyRings;
    const rib = smooth01((v - (1 - J.rib / J.length)) / 0.02);
    const width = J.halfWidth * (1 + 0.04 * Math.sin(Math.PI * v) - 0.07 * rib);
    const depth = J.halfDepth * (0.85 + 0.15 * Math.sin(Math.PI * Math.min(1, v * 1.3)) - 0.2 * rib);
    const ring: ShadedPoint[] = [];
    for (let i = 0; i < around; i++) {
      const ang = (i / around) * Math.PI * 2;
      const fold = 1 + 0.035 * v * Math.sin(5 * ang + 2.3) + 0.02 * v * Math.sin(9 * ang + 0.7);
      const [x, z] = loop(width * fold, depth * (1 + 0.3 * (fold - 1)), ang); // the folds hang across it, hardly in its depth
      // The top of the body follows the shoulders; below that it hangs straight.
      const top = shoulderAt(x) - 0.01;
      const y = top + (J.shoulderY - J.slope - J.length - top) * v;
      ring.push([x, y, z, 1 - (1 - J.ribShade) * rib - 0.05 * v * Math.max(0, -Math.sin(5 * ang + 2.3))]);
    }
    body.push(ring);
  }
  parts.push(body);
  // Sleeves: from the shoulder seam, hanging down beside the body with a slight bend at the elbow, into a ribbed cuff.
  for (const side of [-1, 1]) {
    const sleeve: ShadedPoint[][] = [];
    const rings = 12;
    for (let k = 0; k <= rings; k++) {
      const t = k / rings;
      const cx = side * (J.halfWidth + 0.02 + 0.035 * Math.sin(Math.PI * t * 0.9) - 0.03 * (1 - Math.min(1, t * 4)));
      const cy = J.shoulderY - J.slope - 0.01 - J.sleeveLength * t;
      const cz = 0.01 * Math.sin(Math.PI * t);
      const rib = smooth01((t - (1 - J.rib / J.sleeveLength)) / 0.03);
      const r = J.sleeveRadius * (1 - 0.2 * t) * (1 - 0.18 * rib);
      // Leaning out at the top, where it leaves the shoulder, then hanging straight.
      const lean = side * 0.5 * (1 - Math.min(1, t * 3));
      const ring: ShadedPoint[] = [];
      for (let i = 0; i < around; i++) {
        const ang = (i / around) * Math.PI * 2;
        const [ox, oz] = loop(r * 0.85, r * 0.62, ang, 2.4);
        ring.push([cx + ox * Math.cos(lean), cy + ox * Math.sin(lean), cz + oz, 1 - (1 - J.ribShade) * rib]);
      }
      sleeve.push(ring);
    }
    parts.push(sleeve);
  }
  return parts;
}

/** A metre of knit or wax cotton is this many units of texture coordinates (the cloth repeats six to a unit): a chunky 7 cm tile of stitches. */
const CLOTH_UV = 1 / 0.4;

/**
 * Rings to Three.js geometries: the garment's shell, its texture coordinates running round it and down it in metres, and its insides (the hem's
 * and cuffs' openings and the neck's), which are drawn dark so the shell never shows through to what is behind it.
 */
function ringsToGeometry(parts: ShadedPoint[][][]): { shell: THREE.BufferGeometry, inside: THREE.BufferGeometry } {
  const P: number[] = [];
  const UV: number[] = [];
  const index: number[] = [];
  const IP: number[] = [];
  const IUV: number[] = [];
  const dist = (a: ShadedPoint, b: ShadedPoint): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // A ring's open end closed by a fan to its middle, in the inside's geometry.
  const cap = (ring: ShadedPoint[], lift: number): void => {
    const n = ring.length;
    const c = ring.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n], [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      IP.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1] + lift, c[2]);
      IUV.push(0, 0, 1, 0, 0.5, 1);
    }
  };
  for (const rings of parts) {
    const start = P.length / 3;
    const around = rings[0].length;
    let v = 0;
    rings.forEach((ring, r) => {
      if (r > 0) v += ring.reduce((s, p, i) => s + dist(p, rings[r - 1][i]), 0) / around;
      let u = 0;
      // Each ring has its first point again at its end, so the cloth's weave closes round it without a smeared seam.
      for (let i = 0; i <= around; i++) {
        const p = ring[i % around];
        if (i > 0) u += dist(p, ring[i - 1]);
        P.push(p[0], p[1], p[2]);
        UV.push(u * CLOTH_UV, -v * CLOTH_UV);
      }
    });
    const w = around + 1;
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < around; i++) {
        const a = start + r * w + i;
        const b = a + 1;
        index.push(a, a + w, b, b, a + w, b + w);
      }
    }
    // The hem and the cuffs: their openings filled dark a little way up inside.
    cap(rings[rings.length - 1], 0.02);
  }
  // The neck: its lowest ring closed, so a look down it finds the jumper's dark inside.
  cap([...parts[0][0]].reverse(), -0.01);
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  shell.setIndex(index);
  shell.computeVertexNormals();
  const inside = new THREE.BufferGeometry();
  inside.setAttribute('position', new THREE.Float32BufferAttribute(IP, 3));
  inside.setAttribute('uv', new THREE.Float32BufferAttribute(IUV, 2));
  inside.computeVertexNormals();
  return { shell, inside };
}

/**
 * A jumper (knitted) or a wax jacket hung by the back of its neck from a peg: its front faces +z, its origin where a peg's shaft rests on the
 * back of the neck, in `cloth` (its knit, or a wax jacket's cotton with its corduroy collar) in its own colour, laid at a chunky weave.
 */
function hangingJumper(color: THREE.ColorRepresentation, cloth: GarmentCloth, coat = false): THREE.Group {
  const g = new THREE.Group();
  const J = coat ? HANGING_COAT : HANGING_JUMPER;
  const { shell, inside } = ringsToGeometry(hangingJumperRings(J));
  const knit = new THREE.Mesh(shell, cloth(coat ? 'wax' : 'knit', color));
  knit.castShadow = true;
  knit.receiveShadow = true;
  g.add(knit);
  g.add(new THREE.Mesh(inside, cloth('cord', COAT_COLLAR_COLOUR))); // the dark inside of the hem and cuffs, in the collar's cord as it is never seen lit
  if (coat) {
    // The corduroy collar, turned down round the neck.
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(J.neckX + 0.012, J.neckX + 0.03, 0.045, 20, 1, true), cloth('cord', COAT_COLLAR_COLOUR));
    collar.scale.z = (J.neckZ + 0.02) / (J.neckX + 0.02);
    collar.position.set(0, J.shoulderY + 0.005, 0);
    collar.castShadow = true;
    g.add(collar);
  }
  return g;
}

/** The peg stand's sizes, in metres: its posts' half-spacing, its pegs' height and their two lengths, out from the board. */
const STAND = { halfSpan: 0.7, post: 0.06, height: 1.76, board: { h: 0.16, d: 0.022 }, pegY: 1.6, pegs: [0.095, 0.175], garmentX: 0.36 };

/** A turned peg along +z from its foot at z = 0: a collar at the board, a slim shaft and a rounded knob at its end. */
function pegGeometry(length: number): THREE.LatheGeometry {
  const profile: Array<[number, number]> = [[0.0001, 0], [0.014, 0], [0.014, 0.008], [0.011, 0.014], [0.009, 0.02], [0.009, length - 0.03], [0.012, length - 0.02], [0.016, length - 0.01], [0.014, length - 0.003], [0.0001, length]];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 14).rotateX(Math.PI / 2);
}

/**
 * The rack (#1411): a freestanding peg stand, after a boot room's, in painted timber. Two posts on feet carry a painted board on each face,
 * screwed to them, with turned pegs out of each board; the jumpers hang from the pegs on the barn's side and the coats from those on the wall's,
 * one peg of each pair longer than the other so what hangs on them clears its neighbour. `jumpers`, `coats`: ids and colours, the farm's from
 * Jumpers.list and Coats.list. `show` lists the ids that are hanging there.
 */
export class JumperRail {
  declare group: THREE.Group;
  declare hung: Record<string, THREE.Group>;

  constructor(
    scene: THREE.Object3D, layout: { jumperRail?: RailSpot | null }, heightAt: (x: number, z: number) => number,
    jumpers: readonly HungGarment[], coats: readonly HungGarment[], cloth: GarmentCloth,
  ) {
    const r = layout.jumperRail;
    if (!r) throw new TypeError('The layout has no jumper rail');
    const floor = heightAt(r.x, r.z);
    this.group = new THREE.Group();
    this.group.name = 'jumperRack';
    this.group.position.set(r.x, floor, r.z);
    this.group.rotation.y = r.yaw ?? 0; // the rack turns with the barn
    const S = STAND;
    const paint = paletteMaterial('paintedTimber', { colour: '#6f8a6a', wear: 0.5 });
    const wood = paletteMaterial('timber');
    const p = new Parts();
    const half = S.post / 2;
    const face = half + S.board.d; // the boards' outer faces, either side
    for (const side of [-1, 1]) {
      const x = side * S.halfSpan;
      p.add(paint, plank(S.post, S.height, S.post), x, S.height / 2, 0); // the post
      p.add(paint, plank(S.post + 0.016, 0.018, S.post + 0.016), x, S.height + 0.009, 0); // its cap
      p.add(paint, plank(S.post + 0.012, 0.06, 0.62), x, 0.03, 0); // its foot, across the rack
      for (const sz of [-1, 1]) p.add(paint, plank(0.05, 0.12, 0.022), x, 0.12, sz * (half + 0.011)); // a block each side, holding the post on its foot
    }
    for (const sz of [-1, 1]) p.add(paint, plank(2 * S.halfSpan + S.post + 0.03, S.board.h, S.board.d), 0, S.pegY + 0.015, sz * (half + S.board.d / 2));
    // The pegs: two out of each board, one longer than the other.
    const spots: Array<{ x: number, sz: number, length: number }> = [];
    for (const sz of [-1, 1]) {
      [-1, 1].forEach((sx, i) => {
        const length = S.pegs[i];
        spots.push({ x: sx * S.garmentX, sz, length });
        p.add(wood, pegGeometry(length), sx * S.garmentX, S.pegY, sz * face, 0, sz > 0 ? 0 : Math.PI, 0);
      });
    }
    // Two screws through each board into each post.
    const screw = workshopMaterial('steel', { oil: 0.3 });
    for (const sz of [-1, 1]) {
      const at: Array<[number, number, number]> = [];
      for (const sx of [-1, 1]) for (const dy of [-0.045, 0.06]) at.push([sx * S.halfSpan, S.pegY + dy, sz * face]);
      addBolts(p, screw, at, [0, 0, sz], 0.009, { washer: false, kind: 'dome' });
    }
    this.group.add(p.build());
    this.hung = {};
    // The jumpers on the barn's side (-z), the coats on the wall's, each pair on its two pegs.
    const all: Array<[HungGarment, boolean]> = [...jumpers.map((j): [HungGarment, boolean] => [j, false]), ...coats.map((j): [HungGarment, boolean] => [j, true])];
    all.forEach(([j, coat], i) => {
      const spot = spots[(coat ? 2 : 0) + (i % 2)] ?? spots[i % spots.length];
      const jumper = hangingJumper(j.color, cloth, coat);
      // Its back rests on the peg a little short of the knob; a coat's collar sits a few millimetres lower, under the peg's shaft.
      const out = face + spot.length - 0.02;
      jumper.position.set(spot.x, S.pegY + (coat ? 0.033 : 0.039), spot.sz * out);
      jumper.rotation.y = spot.sz > 0 ? 0 : Math.PI;
      this.group.add(jumper);
      this.hung[j.id] = jumper;
    });
    scene.add(this.group);
  }

  show(ids: readonly string[]): void {
    for (const [id, mesh] of Object.entries(this.hung)) mesh.visible = ids.includes(id);
  }
}
