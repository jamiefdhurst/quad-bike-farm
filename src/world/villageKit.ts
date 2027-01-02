// The village's building kit (world/villageProps.ts): a gabled shell with an eaved tiled roof, bargeboards, gutters and downpipes, chimney stacks with
// pots, sash windows with frames, cills and lintels, bays, doors with surrounds, porches and dormers. Everything is built in a building's own frame
// (x along the frontage, y up from its floor, +z the front, facing the road) and the group is turned to the road with `yaw` (a quarter turn, so a
// footprint stays a plain rectangle in the world: the houses on the lane's east side face west, #819). Pieces are plain boxes that overlap where they meet, so there is no gap to see through.

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import type { FixedBox } from './buildContext.ts';
import { crossGableBox } from './villagePlaces.ts';
import { quarterTurn } from './buildingFrame.ts';
import { makeVillageMaterials, type VillageMaterials } from './villageMaterials.ts';
import { stream } from '../core/random.ts';
import type { Random } from '../core/saveData.ts';
import { BEDDING_CARD, BEDDING_INSET, BEDDING_PAGE, type BeddingKind } from './kits/nature.ts';
import { sampleRandom, sampleMesh, type Kit } from './kits/catalogue.ts';
import { sweepGeometry } from './kits/cables.ts';
import { gratePieces } from './kits/ground.ts';
import { paneBox, roomAt, type PanePart } from './villageWindows.ts';

/**
 * The village's materials as a building's pieces read them (villageMaterials.ts), with the building's own walls and roof in `wall`, `roof` and
 * `ridgeCap`, and any of the rest swapped for one of its own (the builders' `mixed`).
 */
export type KitMaterials = Omit<VillageMaterials, 'brick' | 'stone' | 'glow' | 'glass'> & Record<'brick' | 'stone' | 'glow' | 'glass', THREE.Material> & {
  wall?: THREE.Material, roof?: THREE.Material, ridgeCap?: THREE.Material,
};

/** A building's box: half its frontage and depth, its walls' height and its ridge's. */
export interface KitBuilding { halfX: number; halfZ: number; wallHeight: number; ridge: number }

/** Where a roof's eaves and ridge are (`shellAndRoof`), for the dormers and cross gables on it. */
export interface RoofInfo { over: number; drop: number; pitch?: number; thick?: number; lowY?: number }

/** A material for a mesh: one, a list, or none (three's default). */
type MeshMaterial = THREE.Material | THREE.Material[] | undefined;

/** A building's frame: the group its pieces go in, the floor's height, and the colliders in world terms. */
export class Frame {
  declare group: THREE.Object3D;
  declare x: number;
  declare z: number;
  declare yaw: number;
  declare y0: number;
  declare fixedBox: FixedBox;
  declare cos: number;
  declare sin: number;
  private readonly panes: Array<{ x: number, y: number, z: number, room: number }> = []; // the windows put in it so far and the room behind each (`room`)

  constructor({ group, x, z, yaw, y0, fixedBox }: { group: THREE.Object3D, x: number, z: number, yaw: number, y0: number, fixedBox: FixedBox }) {
    Object.assign(this, { group, x, z, yaw, y0, fixedBox });
    Object.assign(this, quarterTurn(yaw));
  }

  /** The room a window at a local place looks into (villageWindows.ts): from the building's own number, not a random stream, and not the same as one near it while there is another to be had. */
  room(x: number, y: number, z: number, w: number, given: number | null = null): number {
    const near = this.panes.filter((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < 4.6).map((p) => p.room);
    const room = given ?? roomAt(this.x, this.z, this.group.rotation.y, this.panes.length, w, near); // `given` where a house's rooms won't do
    this.panes.push({ x, y, z, room });
    return room;
  }

  /** Adds a mesh at a local position. */
  add(geo: THREE.BufferGeometry, material: MeshMaterial, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
    const o = new THREE.Mesh(geo, material);
    o.position.set(x, y, z);
    o.rotation.y = rotY;
    this.group.add(o);
    return o;
  }

  /** A box `w` by `h` by `d`, its texture `tile` metres a repeat. */
  box(w: number, h: number, d: number, material: MeshMaterial, x: number, y: number, z: number, tile = 1.2): THREE.Mesh {
    return this.add(worldBox(w, h, d, tile), material, x, y, z);
  }

  /** The world position of a local (x, z). */
  world(lx: number, lz: number): { x: number, z: number } {
    return { x: this.x + lx * this.cos + lz * this.sin, z: this.z - lx * this.sin + lz * this.cos };
  }

  /** A collider for a local box (centre lx, y above the floor, lz; half sizes). */
  solid(lx: number, y: number, lz: number, hx: number, hy: number, hz: number): ReturnType<FixedBox> {
    const p = this.world(lx, lz);
    return this.sin ? this.fixedBox(p.x, this.y0 + y, p.z, hz, hy, hx) : this.fixedBox(p.x, this.y0 + y, p.z, hx, hy, hz); // a quarter turn swaps the half sizes
  }
}

/** A gable end: a triangle `width` wide and `rise` high, `depth` thick, in the plane facing along x (x = `x`), standing on y = `base`. */
export function gableGeometry(width: number, rise: number, depth: number, tile = 1.5, vOffset = 0): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile + vOffset);
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * The walls and the roof. `b`: { halfX, halfZ, wallHeight, ridge }. `m`: { wall, roof, ridgeCap, fascia, iron, stone }. Walls are a plinth and a block
 * (the block's foot sunk 0.4 m so no gap shows on a slope, the plinth's 5 cm deeper so the two share no plane, #1077); the roof overhangs the eaves by `eave` and the gables by `verge`, with fascia and
 * barge boards, ridge tiles, a gutter under each eave (`eavesGutter`) and a downpipe near the corner each end (`downpipe`). Returns where the eaves and
 * ridge are. A building that makes its own walls or gable ends leaves them out (`solidWalls`, `gables`).
 * `gap` is the stretch of the front, local x to x, that something standing out through its eave takes (a cross gable), where the gutter stops either side. `pipes` puts
 * the front's and the back's downpipes elsewhere than 20 cm in from the corners, `ground` is the height at a local (x, z) of what they drain onto, and `sink` is how far the walls go down below the floor. A `plinth` of 0 is none.
 */
export function shellAndRoof(
  f: Frame, b: KitBuilding, m: KitMaterials,
  { eave = 0.4, verge = 0.28, plinth = 0.5, plinthMat = null, thick = 0.1, gutters = true, solidWalls = true, gables = true, gap = null, pipes = {}, ground = () => 0, sink = 0.4 }: {
    eave?: number, verge?: number, plinth?: number, plinthMat?: THREE.Material | null, thick?: number, gutters?: boolean, solidWalls?: boolean, gables?: boolean,
    gap?: readonly [number, number] | null, pipes?: { front?: readonly number[], back?: readonly number[] }, ground?: (x: number, z: number) => number, sink?: number,
  } = {},
): Required<RoofInfo> {
  const { halfX, halfZ, wallHeight: wH, ridge: R } = b;
  if (solidWalls) f.box(halfX * 2, wH + sink, halfZ * 2, m.wall, 0, (wH - sink) / 2, 0, 1.2);
  if (solidWalls && plinth) f.box(halfX * 2 + 0.08, plinth + sink + 0.05, halfZ * 2 + 0.08, plinthMat ?? m.stone, 0, (plinth - sink - 0.05) / 2, 0, 1);
  // The gables, set into the ends of the roof.
  if (gables) for (const side of [-1, 1]) f.add(gableGeometry(halfZ * 2, R - wH, 0.4, 1.2, (wH + sink) / 1.2), m.wall, side * (halfX - 0.2), wH, 0);
  const over = halfZ + eave;
  const drop = (R - wH) * (over / halfZ);
  const slope = Math.hypot(over, drop);
  const pitch = Math.atan2(drop, over);
  const len = halfX * 2 + verge * 2;
  for (const side of [-1, 1]) {
    // The two slopes cross at the ridge, so the front one runs 6 mm further out at each end: with their ends in one plane they flickered (#1511).
    const slab = f.box(len + (side > 0 ? 0.012 : 0), thick, slope, m.roof, 0, R + thick / 2 - drop / 2, (side * over) / 2, 1);
    slab.rotation.x = side * pitch;
    // The fascia along the eave's edge.
    const lowY = R + thick / 2 - drop - 0.02;
    f.box(len, 0.16, 0.035, m.fascia, 0, lowY - 0.07, side * (over + 0.02), 0.6);
    // A soffit closing the underside of the overhang: 6 mm over the fascia's lower edge, from the wall out into its back and from barge board to barge board
    // (never above the roof's slope). It stopped short of all three, and a line of daylight showed along every eave (#1512).
    f.box(len - 0.03, 0.03, eave + 0.06, m.fascia, 0, lowY - 0.129, side * (halfZ + (eave + 0.06) / 2 - 0.05), 0.6);
  }
  // The barge boards climbing each gable edge, and the ridge tiles, their ends clear of the boards'.
  const bargeLen = Math.hypot(over, drop) + 0.05;
  for (const side of [-1, 1]) {
    for (const zs of [-1, 1]) {
      // The front board stands 6 mm proud of the back one where they cross under the ridge, for the same reason (#1511).
      const bd = f.box(0.035, 0.2, bargeLen, m.fascia, side * (halfX + verge + (zs > 0 ? 0.006 : 0)), R - drop / 2 - 0.02, (zs * over) / 2, 0.6);
      bd.rotation.x = zs * pitch;
    }
  }
  const ridgeCap = f.box(len + 0.07, 0.16, 0.16, m.ridgeCap ?? m.roof, 0, R + thick + 0.02, 0, 0.6);
  ridgeCap.rotation.x = Math.PI / 4;
  if (gutters) {
    const end = len / 2 - 0.05; // clear of the barge boards
    const edge = R + thick / 2 - drop; // the slab's middle at its edge
    const corners = [0.2 - halfX, halfX - 0.2];
    for (const side of [-1, 1]) {
      // Its rim just under the slab's lower edge and its back against the fascia's face, so what runs off the roof falls in it.
      const eaves: Eaves = { y: edge - (thick / 2) * Math.cos(pitch) - 0.005, fascia: side * (over + 0.0375), under: edge - 0.17, wall: side * halfZ };
      const down = (side > 0 ? pipes.front : pipes.back) ?? corners;
      const runs = side > 0 && gap ? [[-end, gap[0]], [gap[1], end]] as const : [[-end, end]] as const;
      for (const [a, z] of runs) eavesGutter(f, m, eaves, a, z, down.filter((x) => x > a && x < z));
      // A gully stands on the highest ground under its corners, so on a slope no grass comes over its kerb.
      const foot = (x: number): number => Math.max(...[-1, 1].flatMap((dx) => [-1, 1].map((dz) => ground(x + dx * 0.17, side * (halfZ + PIPE.gully + dz * 0.17)))));
      for (const x of down) downpipe(f, m, eaves, x, foot(x));
    }
  }
  return { over, drop, pitch, thick, lowY: R + thick / 2 - drop };
}

/** Where a gutter hangs, in the building's frame: its rim's height, the z of the fascia's outer face, the height of the fascia's foot, and the z of the wall below. */
export interface Eaves { y: number; fascia: number; under: number; wall: number }

/** m: a half-round gutter's radius, the straps' and stop ends' round it, and the furthest apart its brackets are. */
const GUTTER = { r: 0.07, round: 0.077, bracket: 1.2 };
/** m: a downpipe's radius, how far its middle stands off the wall (clear of a plinth and the barn's weathered course), how far apart its clips are and how far out its gully is. */
const PIPE = { r: 0.035, out: 0.1, clip: 1.9, gully: 0.25 };
/** The z of a gutter's middle, its back against the fascia. */
const gutterZ = (e: Eaves): number => e.fascia + Math.sign(e.fascia - e.wall) * (GUTTER.r + 0.0005);

/** Marks a gutter's or a downpipe's piece with what it is, for the tests. */
function rain(piece: THREE.Mesh, kind: 'trough' | 'stopEnd' | 'bracket' | 'outlet' | 'pipe' | 'clip' | 'gully'): THREE.Mesh {
  piece.userData.rain = kind;
  return piece;
}

/**
 * A half-round iron gutter along an eave from local x `x0` to `x1` (#1512): a trough outside the fascia, a stop end at each end, straps under it from
 * plates screwed to the fascia, and an outlet through its bottom at each of `outlets`, which a `downpipe` at the same x starts in.
 */
export function eavesGutter(f: Frame, m: Pick<KitMaterials, 'gutter'>, e: Eaves, x0: number, x1: number, outlets: readonly number[] = []): void {
  const z = gutterZ(e);
  const out = Math.sign(e.fascia - e.wall);
  const half = (kind: 'trough' | 'stopEnd' | 'bracket' | 'outlet', r: number, long: number, x: number, open = true): void => { // a half round lying along x, its curve down
    rain(f.add(new THREE.CylinderGeometry(r, r, long, 8, 1, open, 0, Math.PI), m.gutter, x, e.y, z), kind).rotation.z = -Math.PI / 2;
  };
  half('trough', GUTTER.r, x1 - x0, (x0 + x1) / 2);
  for (const [x, s] of [[x0, 1], [x1, -1]] as const) half('stopEnd', GUTTER.round, 0.03, x + s * 0.005, false);
  const n = Math.max(1, Math.ceil((x1 - x0 - 0.3) / GUTTER.bracket));
  for (let i = 0; i <= n; i++) {
    const at = x0 + 0.15 + (i * (x1 - x0 - 0.3)) / n;
    const near = outlets.find((x) => Math.abs(x - at) < 0.13);
    const x = near === undefined ? at : near + (at < near ? -0.13 : 0.13); // beside an outlet, not over it
    half('bracket', GUTTER.round, 0.028, x);
    rain(f.box(0.034, 0.09, 0.012, m.gutter, x, e.y - 0.06, e.fascia + out * 0.002, 0.6), 'bracket'); // its plate, 4 mm into the fascia
  }
  for (const x of outlets) {
    half('outlet', GUTTER.round, 0.12, x);
    rain(f.add(new THREE.CylinderGeometry(0.048, 0.037, 0.075, 8, 1, true), m.gutter, x, e.y - 0.0875, z), 'outlet');
  }
}

/**
 * The downpipe from a gutter's outlet at local x (#1512): straight down clear of the fascia's foot, a swan neck in to the wall, down it on clips with ears, and a
 * shoe turned out over a gully on the ground at `foot`. One swept pipe from end to end, so no joint of it can gap.
 */
export function downpipe(f: Frame, m: Pick<KitMaterials, 'gutter' | 'iron' | 'dressed'>, e: Eaves, x: number, foot: number): void {
  const out = Math.sign(e.fascia - e.wall);
  const z = gutterZ(e);
  const wz = e.wall + out * PIPE.out;
  const top = Math.min(e.under - 0.05, e.y - 0.175); // where it turns in: under the fascia's foot, which the neck then clears
  const neck = top - Math.abs(z - wz) * 0.8;
  const points = [[z, e.y - 0.1], [z, top], [wz, neck], [wz, foot + 0.23], [wz + out * 0.1, foot + 0.1]].map(([pz = NaN, py = NaN]) => new THREE.Vector3(x, py, pz));
  // Each bend is turned in two, 4 cm either side of its corner.
  const path = points.flatMap((p, i) => {
    const [a, b] = [points[i - 1], points[i + 1]];
    return a && b ? [a, b].map((to) => p.clone().add(to.clone().sub(p).setLength(0.04))) : [p];
  });
  rain(f.add(sweepGeometry(path, PIPE.r, { radial: 8, caps: false }), m.gutter, 0, 0, 0), 'pipe');
  const [high, low] = [neck - 0.14, Math.max(foot + 0.3, -0.3)]; // no lower than the wall goes, where the ground falls away from it
  const n = Math.max(1, Math.ceil((high - low) / PIPE.clip));
  for (let i = 0; i <= n; i++) {
    const y = high + ((low - high) * i) / n;
    rain(f.add(new THREE.CylinderGeometry(0.047, 0.047, 0.05, 6), m.gutter, x, y, wz), 'clip');
    rain(f.box(0.14, 0.034, PIPE.out + 0.005, m.gutter, x, y, e.wall + out * (PIPE.out - 0.005) / 2, 0.6), 'clip'); // its ears, into the wall
  }
  const stuff: Record<string, THREE.Material> = { kerb: m.dressed, sump: m.iron, bars: m.gutter };
  for (const { role, geo } of gratePieces('trap')) rain(f.add(geo, stuff[role], x, foot, e.wall + out * PIPE.gully), 'gully');
}

/**
 * A chimney stack on the roof at local x, standing on the gable: a brick or stone stack with a lead flashing round its foot, a drip course, a cap
 * slab and `pots` clay pots. `rise` is how far it stands above the ridge. Returns nothing.
 */
export function chimney(
  f: Frame, b: Pick<KitBuilding, 'wallHeight' | 'ridge'>, m: KitMaterials, x: number,
  { pots = 2, rise = 1.3, w = 0.95, d = 0.7, mat = null }: { pots?: number, rise?: number, w?: number, d?: number, mat?: THREE.Material | null } = {},
): void {
  const stack = mat ?? m.brick;
  const foot = b.wallHeight - 0.3;
  const top = b.ridge + rise;
  f.box(w, top - foot, d, stack, x, (foot + top) / 2, 0, 1);
  f.box(w + 0.18, 0.1, d + 0.18, m.stone, x, top - 0.25, 0, 1); // the drip course
  f.box(w + 0.14, 0.12, d + 0.14, m.stone, x, top + 0.04, 0, 1); // the cap
  f.box(w + 0.1, 0.08, d + 0.1, m.lead, x, b.ridge - 0.02, 0, 1); // flashing where it meets the ridge
  const potMat = m.pot;
  for (let i = 0; i < pots; i++) {
    const px = x + (i - (pots - 1) / 2) * (w / pots + 0.04) * 0.9;
    f.add(new THREE.CylinderGeometry(0.1, 0.13, 0.34, 10), potMat, px, top + 0.27, 0);
    f.add(new THREE.CylinderGeometry(0.12, 0.1, 0.06, 10), potMat, px, top + 0.46, 0); // the rim
  }
}

/**
 * A window in the wall facing `face` (+1 front, -1 back) at local x, with its centre `y` up. Sashes behind a painted frame with a middle bar, a
 * projecting stone cill on two corbels, and a lintel (a stone slab, or a soldier course of brick over it). `lit` windows glow after dark.
 * `shutters` hangs a pair either side; `flowers` hangs a flower box under the cill, its planting starting at `bed`.
 */
export function windowAt(
  f: Frame, m: KitMaterials,
  { x, y, w = 1, h = 1.2, face = 1, lit = true, shutters = null, flowers = false, bed: first = 0, wallZ, lintel = 'stone', room = null }: {
    x: number, y: number, w?: number, h?: number, face?: number, lit?: boolean, shutters?: THREE.Material | null, flowers?: boolean, bed?: number, wallZ: number, lintel?: string, room?: number | null,
  },
): void {
  const z = wallZ;
  const s = face;
  const bar = 0.07;
  const out = s * 0.04;
  // The frame: four bars standing 7.5 cm proud of the wall, with the glass set back 6 cm inside them.
  f.box(w + bar * 2, bar, 0.07, m.paint, x, y + h / 2 + bar / 2, z + out, 0.6);
  f.box(w + bar * 2, bar, 0.07, m.paint, x, y - h / 2 - bar / 2, z + out, 0.6);
  for (const sx of [-1, 1]) f.box(bar, h, 0.07, m.paint, x + sx * (w / 2 + bar / 2), y, z + out, 0.6);
  const glass = f.add(paneBox(w, h, 0.05, f.room(x, y, z, w, room)), lit ? m.glow : m.glass, x, y, z - s * 0.01);
  glass.userData.window = true;
  f.box(w, 0.045, 0.08, m.paint, x, y, z + out, 0.6); // the meeting rail across the middle
  // The cill: a slab sticking out 0.12 m, longer than the frame, on a pair of small corbels.
  const cill = f.box(w + 0.34, 0.07, 0.21, m.stone, x, y - h / 2 - bar - 0.035, z + s * 0.095, 1); // its back 1 cm into the wall, past the corbels' (#1077)
  cill.userData.cill = true;
  for (const sx of [-1, 1]) f.box(0.07, 0.1, 0.12, m.stone, x + sx * (w / 2 + 0.04), y - h / 2 - bar - 0.1, z + s * 0.06, 1);
  // The lintel.
  if (lintel === 'brick') {
    f.box(w + 0.5, 0.11, 0.1, m.brickDark, x, y + h / 2 + bar + 0.055, z + s * 0.05, 1); // a soldier course
    f.box(w + 0.34, 0.05, 0.12, m.stone, x, y + h / 2 + bar + 0.135, z + s * 0.06, 1);
  } else {
    f.box(w + 0.5, 0.18, 0.14, m.stone, x, y + h / 2 + bar + 0.09, z + s * 0.07, 1);
  }
  if (shutters) {
    for (const sx of [-1, 1]) {
      const sh = f.box(w / 2 - 0.01, h + 0.1, 0.035, shutters, x + sx * (w / 2 + w / 4 + bar + 0.02), y, z + out, 0.6);
      sh.userData.shutter = true;
      for (let k = -2; k <= 2; k++) f.box(w / 2 - 0.05, 0.02, 0.035, m.paintDark, x + sx * (w / 2 + w / 4 + bar + 0.02), y + k * (h / 5.4), z + out + s * 0.01, 0.6); // louvres, let into its face
    }
  }
  if (flowers) flowerBox(f, m, x, y - h / 2 - bar - 0.22, z + s * 0.22, w + 0.1, s, first);
}

/** The bedding a house plants, its first the tallest: each house starts a kind further on, so no two neighbours' flowers are the same. */
const BEDS: readonly BeddingKind[] = ['geranium', 'marigold', 'petunia', 'daisy'];
const bed = (i: number): BeddingKind => BEDS[((i % BEDS.length) + BEDS.length) % BEDS.length] ?? 'geranium';

/** A planting's vertices as they build up, all on the bedding page (kits/nature.ts), so a pot, its soil and its flowers are one mesh. */
class Planting {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly normal: number[] = [];
  private readonly shade: number[] = [];

  /** A four-sided piece, its corners going round from the foot's left: each [x, y, z, u, v], with a normal for each. */
  quad(c: ReadonlyArray<readonly [number, number, number, number, number]>, normals: readonly THREE.Vector3[], shade: number): void {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const v = c[i];
      const n = normals[i];
      if (!v || !n) continue;
      this.pos.push(v[0], v[1], v[2]);
      this.uv.push(v[3], v[4]);
      this.normal.push(n.x, n.y, n.z);
      this.shade.push(shade, shade, shade);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.shade, 3));
    return g;
  }

  /**
   * A sprig of `kind` on a card standing at (x, y, z), its width along `face` (radians round), its head leaning out along `out` by `lean` and `size` of
   * the height it is painted. One that trails goes out over a rim `lip` above its foot and hangs instead. Lit as part of the clump, up and out, not as a flat card.
   */
  sprig(random: Random, kind: BeddingKind, x: number, y: number, z: number, face: number, out: number, lean: number, size: number, lip = 0.015): void {
    const [c0, c1] = BEDDING_PAGE[kind];
    const us = random() < 0.5 ? [c0 + BEDDING_INSET, c1 - BEDDING_INSET] as const : [c1 - BEDDING_INSET, c0 + BEDDING_INSET] as const;
    const half = (BEDDING_CARD.w * size) / 2;
    const tall = BEDDING_CARD.h * size;
    const sx = Math.cos(face) * half;
    const sz = Math.sin(face) * half;
    const ox = Math.cos(out);
    const oz = Math.sin(out);
    // How far out and up its foot, middle and head are.
    const path: ReadonlyArray<readonly [number, number, number]> = kind === 'trail'
      ? [[-0.02, 0, 0], [0.05, lip + 0.015, 0.2], [0.085 + lean * 0.04, lip - tall * 0.78, 0.98]]
      : [[0, 0, 0], [Math.sin(lean * 0.6) * tall * 0.5, Math.cos(lean * 0.6) * tall * 0.5, 0.49], [Math.sin(lean * 0.6) * tall * 0.5 + Math.sin(lean * 1.4) * tall * 0.5, (Math.cos(lean * 0.6) + Math.cos(lean * 1.4)) * tall * 0.5, 0.98]];
    const shade = 0.84 + random() * 0.16;
    const foot = new THREE.Vector3(ox * 0.6, 1, oz * 0.6).normalize();
    const head = kind === 'trail' ? new THREE.Vector3(ox, 0.7, oz).normalize() : foot;
    for (let i = 0; i + 1 < path.length; i++) {
      const [r0, y0, v0] = path[i] ?? [0, 0, 0];
      const [r1, y1, v1] = path[i + 1] ?? [0, 0, 0];
      const [ax, az, bx, bz] = [x + ox * r0, z + oz * r0, x + ox * r1, z + oz * r1];
      this.quad([[ax - sx, y + y0, az - sz, us[0], v0], [ax + sx, y + y0, az + sz, us[1], v0], [bx + sx, y + y1, bz + sz, us[1], v1], [bx - sx, y + y1, bz - sz, us[0], v1]], [i ? head : foot, i ? head : foot, head, head], shade);
    }
  }

  /** A pot turned round the y axis through `rings` ([radius, height] from its foot, outside, over the lip and in), with soil across it at the last. */
  pot(column: 'clay' | 'staves', rings: ReadonlyArray<readonly [number, number]>, top: number, sides = 12): void {
    const [c0, c1] = BEDDING_PAGE[column];
    const [s0, s1] = BEDDING_PAGE.soil;
    const at = (i: number): number => (i / sides) * Math.PI * 2;
    const across = (i: number): number => { const t = (i / sides) * 4 % 2; return c0 + BEDDING_INSET + (c1 - c0 - BEDDING_INSET * 2) * (t > 1 ? 2 - t : t); }; // there and back, so it meets itself
    for (let i = 0; i < sides; i++) {
      const [a, b] = [at(i), at(i + 1)];
      for (let k = 0; k + 1 < rings.length; k++) {
        const [r0, y0] = rings[k] ?? [0, 0];
        const [r1, y1] = rings[k + 1] ?? [0, 0];
        const n = (t: number): THREE.Vector3 => new THREE.Vector3(Math.cos(t) * (y1 - y0), r0 - r1, Math.sin(t) * (y1 - y0)).normalize(); // round, not flat between its sides
        const v = (y: number): number => 0.02 + 0.96 * Math.min(1, y / top);
        this.quad([[Math.cos(b) * r0, y0, Math.sin(b) * r0, across(i + 1), v(y0)], [Math.cos(a) * r0, y0, Math.sin(a) * r0, across(i), v(y0)],
          [Math.cos(a) * r1, y1, Math.sin(a) * r1, across(i), v(y1)], [Math.cos(b) * r1, y1, Math.sin(b) * r1, across(i + 1), v(y1)]], [n(b), n(a), n(a), n(b)], 1);
      }
      const [r, y] = rings.at(-1) ?? [0, 0];
      const up = new THREE.Vector3(0, 1, 0);
      const u = (s0 + s1) / 2;
      const half = (s1 - s0) * 0.35;
      this.quad([[0, y, 0, u, 0.5], [Math.cos(b) * r, y, Math.sin(b) * r, u + half * Math.cos(b), 0.5 + 0.4 * Math.sin(b)], [Math.cos(a) * r, y, Math.sin(a) * r, u + half * Math.cos(a), 0.5 + 0.4 * Math.sin(a)], [0, y, 0, u, 0.5]], [up, up, up, up], 1);
    }
  }

  /** A clump in a round pot of radius `r` or, with `along`, a trough that long and 2 `r` deep facing +z, its soil at `y`: tall in the middle, shorter round it, trailing over the edge. A trough `under` a cill is planted in front of it. */
  clump(random: Random, { r, along = 0, y = 0, index = 0, size = 1, lip = 0.015, under = false, trails = true }: { r: number, along?: number, y?: number, index?: number, size?: number, lip?: number, under?: boolean, trails?: boolean }): void {
    const TAU = Math.PI * 2;
    if (along) {
      const n = Math.max(2, Math.round(along / 0.14));
      const [back, fore, sway] = under ? [0.35, 0.65, 0.3] : [-0.35, 0.35, 0.9]; // where its two rows stand, and how far round a sprig turns
      const end = along / 2 - 0.09; // so no sprig hangs past the trough's ends
      const at = (i: number, of: number): number => Math.max(-end, Math.min(end, -along / 2 + ((i + 0.5) / of) * along + (random() - 0.5) * 0.04));
      for (let i = 0; i < n; i++) this.sprig(random, bed(index + i * 2 + Math.round(random() * 0.8)), at(i, n), y - 0.01, r * back, (random() - 0.5) * sway, Math.PI / 2, 0.05 + random() * 0.15, size * (0.78 + random() * 0.2));
      for (let i = 0; i < n; i++) this.sprig(random, bed(index + 1 + Math.floor(random() * 3)), at(i + 0.5, n + 1), y - 0.01, r * fore, (random() - 0.5) * sway, Math.PI / 2, 0.35 + random() * 0.3, size * (0.55 + random() * 0.22));
      const t = Math.max(2, Math.round(along / 0.2));
      for (let i = 0; i < t; i++) this.sprig(random, 'trail', Math.max(0.05 - end, Math.min(end - 0.05, at(i, t))), y + 0.005, Math.max(r * 0.75, r - 0.025), (random() - 0.5) * 0.3, Math.PI / 2, random(), size * (0.7 + random() * 0.4), lip);
      return;
    }
    const turn = random() * TAU;
    for (let i = 0; i < 4; i++) this.sprig(random, bed(index), Math.cos(turn + i * 1.6) * r * 0.25, y - 0.01, Math.sin(turn + i * 1.6) * r * 0.25, turn + (i / 4) * Math.PI, turn + i * 1.6, 0.06 + random() * 0.16, size * (0.88 + random() * 0.2));
    for (let i = 0; i < 8; i++) {
      const a = turn + ((i + random() * 0.4) / 8) * TAU;
      this.sprig(random, bed(index + 1 + (i % 2) * 2 - (i % 4 === 3 ? 1 : 0)), Math.cos(a) * r * 0.62, y - 0.01, Math.sin(a) * r * 0.62, a + Math.PI / 2 + (random() - 0.5) * 0.7, a, 0.4 + random() * 0.45, size * (0.6 + random() * 0.22));
    }
    for (let i = 0; trails && i < 6; i++) { // over a pot's edge: in a bed there is none
      const a = turn + ((i + random() * 0.5) / 6) * TAU;
      this.sprig(random, 'trail', Math.cos(a) * r * 0.86, y + 0.01, Math.sin(a) * r * 0.86, a + Math.PI / 2, a, random(), size * (0.42 + random() * 0.38), lip);
    }
  }
}

/**
 * A clump of summer bedding for the material `m.bedding`, its soil at y = 0: whole painted sprigs on cards, the tallest in the middle, others of other kinds
 * leaning out round them and lobelia trailing over the edge. For a round pot of radius `r`, or with `along` a trough that long facing +z, `under` a cill if its plants must keep in front of one;
 * in the ground, a round one with `trails` off.
 */
export function flowerClump(random: Random, o: { r: number, along?: number, index?: number, size?: number, under?: boolean, trails?: boolean }): THREE.BufferGeometry {
  const p = new Planting();
  p.clump(random, o);
  return p.geometry();
}

/** The numbers one planting is grown from, by its house and its place on it (to the centimetre), so nothing dealt from the village's own moves. */
const flowersAt = (index: number, ...at: number[]): Random => stream(1511, 'villageFlowers', index, ...at.map((v) => Math.round(v * 100)));

/** What a tub is: its rings from the foot round its lip to its soil ([radius, height]), and how big its planting grows. */
const TUBS = {
  terracotta: { column: 'clay', top: 0.33, size: 1, rings: [[0.135, 0], [0.186, 0.25], [0.208, 0.252], [0.214, 0.325], [0.205, 0.33], [0.186, 0.325], [0.182, 0.285]] },
  small: { column: 'clay', top: 0.22, size: 0.66, rings: [[0.085, 0], [0.12, 0.165], [0.136, 0.167], [0.14, 0.215], [0.133, 0.22], [0.12, 0.215], [0.118, 0.185]] },
  barrel: { column: 'staves', top: 0.38, size: 1.15, rings: [[0.225, 0], [0.262, 0.19], [0.28, 0.375], [0.274, 0.38], [0.252, 0.375], [0.248, 0.33]] },
} as const;

/** A tub or pot of flowers standing at local (x, z) on ground `y` over the floor: a terracotta pot, a small one or a half barrel, all one mesh. `index` starts its planting. */
export function flowerTub(f: Frame, m: Pick<KitMaterials, 'bedding'>, { x, z, y: ground = 0, kind = 'terracotta', index = 0 }: { x: number, z: number, y?: number, kind?: keyof typeof TUBS, index?: number }): THREE.Mesh {
  const { column, top, size, rings } = TUBS[kind];
  const [r, y] = rings[rings.length - 1] ?? [0.18, 0.28];
  const p = new Planting();
  p.pot(column, rings, top);
  p.clump(flowersAt(index, x), { r, y, index, size, lip: top - y });
  const o = f.add(p.geometry(), m.bedding, x, ground - 0.005, z);
  o.userData.tub = kind;
  return o;
}

/** Turns a level timber's grain to run along it: the texture's runs up. */
function grainAlong(timber: THREE.Mesh): void {
  const uv = timber.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
}

/** A window box of flowers: a timber trough on two iron brackets under a cill, planted thick and trailing over its front. */
export function flowerBox(f: Frame, m: Pick<KitMaterials, 'timber' | 'iron' | 'bedding'>, x: number, y: number, z: number, w: number, s = 1, index = 0): void {
  grainAlong(f.box(w, 0.2, 0.2, m.timber, x, y, z, 0.6));
  for (const sx of [-1, 1]) {
    f.box(0.025, 0.02, 0.35, m.iron, x + sx * w * 0.36, y - 0.105, z - s * 0.08, 0.6); // a bracket under it, back to the wall and up its front
    f.box(0.02, 0.05, 0.01, m.iron, x + sx * w * 0.36, y - 0.09, z + s * 0.103, 0.6);
  }
  const o = f.add(flowerClump(flowersAt(index, x, y), { r: 0.1, along: w, index, size: 0.8, under: true }), m.bedding, x, y + 0.085, z, s > 0 ? 0 : Math.PI);
  o.userData.windowBox = true;
}

/** A flat slab in the plan of a bay: `w` wide at the wall, `front` wide `depth` out, grown `grow` all round, `thick` tall, its foot at y = 0. */
function bayPlan(w: number, front: number, depth: number, grow: number, thick: number): THREE.ExtrudeGeometry {
  const pts = [[-(w / 2 + grow), -grow], [w / 2 + grow, -grow], [front / 2 + grow, depth + grow], [-(front / 2 + grow), depth + grow]];
  const shape = new THREE.Shape();
  pts.forEach(([px, pz], i) => (i ? shape.lineTo(px, -pz) : shape.moveTo(px, -pz)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // the plan lies flat, its y becoming -z, and the thickness stands up
  return geo;
}

/**
 * A three-sided bay window on the wall facing `face`: a stone base and a lead hood in the bay's own plan (as wide at the wall as `w`, narrowing to
 * the front pane), glazed panes with bars, the side panes angled from the wall's ends in to the front pane's. `base` is its floor's height.
 */
export function bayWindow(
  f: Frame, m: KitMaterials,
  { x, w = 2.6, depth = 0.7, h = 1.5, base = 0.7, wallZ, face = 1, lit = true, roofMat = null }: {
    x: number, w?: number, depth?: number, h?: number, base?: number, wallZ: number, face?: number, lit?: boolean, roofMat?: THREE.Material | null,
  },
): void {
  const s = face;
  const front = w * 0.64;
  const room = f.room(x, base + h / 2, wallZ, front); // the one room behind all three panes
  const zf = wallZ + s * depth;
  // Each pane is a frame and glass in its own group, turned to face outwards.
  const pane = (px: number, pz: number, pw: number, ry: number, part: PanePart = 'whole'): void => {
    const g = new THREE.Group();
    g.position.set(px, base + 0.06 + h / 2, pz); // its bottom rail sits on the stone base, 2 cm in, not 8 cm down into it (found testing #1204)
    g.rotation.y = ry;
    g.userData.pane = pw;
    f.group.add(g);
    const box = (bw: number, bh: number, bd: number, mat: THREE.Material, bx: number, by: number, bz: number): void => {
      const o = new THREE.Mesh(worldBox(bw, bh, bd, 0.6), mat);
      o.position.set(bx, by, bz);
      g.add(o);
    };
    const gl = new THREE.Mesh(paneBox(pw, h, 0.05, room, part), lit ? m.glow : m.glass);
    gl.position.z = -0.02; // 4 cm behind the frame's faces
    g.add(gl);
    // No two share a plane (#1077): the rails are 5 mm proud of the stiles let in between them, and a side pane's are 6 mm deeper above and below than the front's they meet.
    const deeper = part === 'whole' ? 0 : 0.012;
    box(pw + 0.112, 0.08 + deeper, 0.08, m.paint, 0, h / 2 + 0.04, 0);
    box(pw + 0.112, 0.08 + deeper, 0.08, m.paint, 0, -h / 2 - 0.04, 0);
    for (const sx of [-1, 1]) box(0.08, h + 0.02 + deeper, 0.07, m.paint, sx * (pw / 2 + 0.01), 0, 0);
    box(pw, 0.05 + deeper, 0.08, m.paint, 0, 0, 0);
  };
  pane(x, zf, front, s > 0 ? 0 : Math.PI);
  // A side pane runs from the wall (x +- w/2) to the front pane's end (x +- front/2): `run` along the wall and `depth` out, facing outwards and along.
  const run = (w - front) / 2;
  const sideW = Math.hypot(depth, run);
  for (const sx of [-1, 1]) pane(x + sx * (front / 2 + run / 2), wallZ + (s * depth) / 2, sideW, Math.atan2(sx * depth, s * run), sx * s < 0 ? 'left' : 'right'); // the curtain by the wall
  // The base and the hood over it, in the bay's plan.
  const slab = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number): void => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, wallZ);
    o.rotation.y = s > 0 ? 0 : Math.PI;
    f.group.add(o);
  };
  slab(bayPlan(w, front, depth, 0.05, base), m.stone, 0);
  slab(bayPlan(w, front, depth, 0.14, 0.07), m.stone, base + h + 0.1); // the sill the hood sits on
  slab(bayPlan(w, front, depth, 0.2, 0.06), roofMat ?? m.lead, base + h + 0.17);
}

/** How high a front door's step stands and where its furniture is on it, in metres over the ground: the letterbox is 0.9 m up the door itself, on its middle rail, and 0.96 over the street's paving. */
const DOOR = { step: 0.15, letterbox: 1.05, knob: 1.1, keyhole: 1.0, knocker: 1.59 } as const;

/** A door's black iron, all one set, on the face at `z` of a door `w` wide: a letterbox on the middle rail, a knob on its rose over a keyhole on the lock side, and a ring knocker. */
function doorFurniture(f: Frame, iron: THREE.Material, x: number, w: number, z: number, s: number): void {
  const named = (o: THREE.Mesh, furniture: string): THREE.Mesh => { o.userData.furniture = furniture; return o; };
  const disc = (r: number, d: number, dx: number, y: number, out: number, sides = 10): THREE.Mesh => {
    const o = f.add(new THREE.CylinderGeometry(r, r, d, sides), iron, x + dx, y, z + s * out);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  named(f.box(0.27, 0.08, 0.016, iron, x, DOOR.letterbox, z + s * 0.004, 0.6), 'letterbox');
  f.box(0.2, 0.044, 0.012, iron, x, DOOR.letterbox - 0.002, z + s * 0.014, 0.6).rotation.x = s * 0.1; // the flap, hung a little open at its foot
  const lock = s * (w / 2 - 0.066); // the middle of the lock stile, on the right as you face it whichever way the wall faces
  disc(0.03, 0.014, lock, DOOR.knob, 0.004);
  disc(0.011, 0.05, lock, DOOR.knob, 0.03, 6);
  const knob = named(f.add(new THREE.SphereGeometry(0.03, 10, 7), iron, x + lock, DOOR.knob, z + s * 0.058), 'knob');
  knob.scale.z = 0.72;
  disc(0.015, 0.012, lock, DOOR.keyhole, 0.003, 8);
  disc(0.027, 0.02, 0, DOOR.knocker + 0.052, 0.006);
  const ring = named(f.add(new THREE.TorusGeometry(0.046, 0.0085, 5, 14), iron, x, DOOR.knocker, z + s * 0.022), 'knocker');
  ring.rotation.x = s * -0.14; // hung from its rose, its foot resting on the stud
  disc(0.013, 0.02, 0, DOOR.knocker - 0.05, 0.004, 8);
}

/**
 * A front door in the wall facing `face` at local x: a painted six-panel door set back in a timber frame, its iron, an optional glazed transom over it (three
 * bars of dark glass, lit after dark), a stone surround (a jamb each side and a lintel across them), a step and a number. Under a `porch` the lintel is lower
 * and shorter, so it stays under the porch's roof where that meets the wall (it stood out through it, #1511).
 */
export function doorAt(
  f: Frame, m: KitMaterials,
  { x, w = 0.95, h = 2.05, face = 1, wallZ, colour, number = null, doorMat = null, fanlight = false, lamp = true, porch: under = false }: {
    x: number, w?: number, h?: number, face?: number, wallZ: number, colour?: string | object, number?: string | number | null, doorMat?: THREE.Material | null, fanlight?: boolean, lamp?: boolean,
    porch?: boolean,
  },
): void {
  const s = face;
  const bar = 0.09;
  const glass = fanlight ? 0.15 : 0;
  const top = h + (fanlight ? 0.04 + glass : 0) + 0.06; // the top of the frame
  for (const sx of [-1, 1]) f.box(bar, top, 0.14, m.paint, x + sx * (w / 2 + bar / 2 - 0.006), top / 2, wallZ + s * 0.05, 0.6);
  f.box(w + 0.02, 0.066, 0.12, m.paint, x, top - 0.034, wallZ + s * 0.05, 0.6); // the frame's head, let in between its sides
  const foot = DOOR.step - 0.01;
  const door = f.add(worldBox(w, h - foot, 0.06, w, h - foot), doorMat ?? m.doors[String(colour)], x, (h + foot) / 2, wallZ + s * 0.045);
  door.userData.door = true;
  doorFurniture(f, m.iron, x, w, wallZ + s * 0.075, s);
  if (fanlight) {
    f.box(w, glass + 0.04, 0.04, m.fanGlass, x, h + 0.04 + glass / 2, wallZ + s * 0.05, 0.6);
    for (const k of [-1, 0, 1]) f.box(0.03, glass + 0.02, 0.05, m.paint, x + (k * w) / 4, h + 0.04 + glass / 2, wallZ + s * 0.07, 0.6);
    f.box(w, 0.05, 0.11, m.paint, x, h + 0.02, wallZ + s * 0.05, 0.6); // the transom rail over the door
  }
  const stone = 0.2;
  const outer = w / 2 + bar + stone - 0.02;
  for (const sx of [-1, 1]) f.box(stone, top + 0.02, 0.17, m.dressed, x + sx * (outer - stone / 2), top / 2, wallZ + s * 0.06, 1); // the surround's jambs, against the frame
  if (under) f.box((w / 2 + 0.17) * 2, 0.1, 0.2, m.dressed, x, top + 0.045, wallZ + s * 0.06, 1); // its lintel
  else f.box(outer * 2 + 0.1, 0.18, 0.2, m.dressed, x, top + 0.085, wallZ + s * 0.06, 1);
  f.box(w + 0.5, DOOR.step + 0.2, 0.55, m.dressed, x, DOOR.step / 2 - 0.1, wallZ + s * 0.3, 1); // the step, sunk so no gap shows under it
  if (number != null) {
    const plate = f.box(0.14, 0.12, 0.02, m.paint, x + w / 2 + 0.38, 1.7, wallZ + s * 0.025, 0.6);
    plate.userData.plate = number;
  }
  if (lamp) f.add(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 8), m.lampGlow, x - w / 2 - 0.45, 2.05, wallZ + s * 0.05);
}

/** A coir doormat with a dark rubber edge, lying on a door's step at local (x, z). Nothing solid: you walk over it. */
export function coirMat(f: Frame, m: Pick<KitMaterials, 'iron' | 'thatch'>, x: number, z: number): void {
  const o = f.box(0.66, 0.02, 0.4, m.iron, x, DOOR.step + 0.004, z, 0.6);
  o.rotation.y = 0.03; // never quite straight
  const pile = f.box(0.6, 0.03, 0.34, m.thatch, x, DOOR.step + 0.012, z, 0.35);
  pile.rotation.y = 0.03;
  o.userData.doormat = true;
}

/** A boot scraper at local (x, z) on ground `y` over the floor: an iron blade between two uprights with ball tops, let into a block of stone. Nothing solid, as the tubs aren't. */
export function bootScraper(f: Frame, m: Pick<KitMaterials, 'iron' | 'dressed'>, x: number, z: number, y = 0): void {
  f.box(0.38, 0.3, 0.17, m.dressed, x, y - 0.1, z, 1); // 5 cm of it out of the ground
  for (const sx of [-1, 1]) {
    f.box(0.024, 0.2, 0.024, m.iron, x + sx * 0.13, y + 0.14, z, 0.6);
    f.add(new THREE.SphereGeometry(0.021, 8, 6), m.iron, x + sx * 0.13, y + 0.25, z);
  }
  const blade = f.box(0.25, 0.05, 0.008, m.iron, x, y + 0.165, z, 0.6);
  blade.userData.bootScraper = true;
}

/**
 * A gabled porch over a door: two posts on stone bases, a beam, side beams to the wall and a tiled roof that meets the wall. `rise` is its roof's, lower where a
 * window's cill comes down close over it.
 */
export function porch(
  f: Frame, m: KitMaterials,
  { x, w = 1.7, depth = 1.3, height = 2.35, rise = 0.55, wallZ, face = 1, roofMat }: { x: number, w?: number, depth?: number, height?: number, rise?: number, wallZ: number, face?: number, roofMat?: THREE.Material },
): void {
  const s = face;
  const zOuter = wallZ + s * depth;
  for (const sx of [-1, 1]) {
    f.box(0.3, 0.55, 0.3, m.stone, x + sx * w / 2, -0.075, zOuter, 1); // its base, sunk so it stands on ground lower than the floor
    f.box(0.13, height - 0.2, 0.13, m.timber, x + sx * w / 2, 0.2 + (height - 0.2) / 2, zOuter, 0.6);
    grainAlong(f.box(0.1, 0.18, depth, m.timber, x + sx * w / 2, height - 0.075, wallZ + s * depth / 2, 0.6));
  }
  // The front beam stands 2 cm proud of the posts and 1.5 cm lower than the side beams: 5 mm and level, they flickered against each other from the yard (#1511).
  grainAlong(f.box(w + 0.3, 0.18, 0.17, m.timber, x, height - 0.09, zOuter, 0.6));
  // The roof: two slopes to a ridge running out from the wall.
  const half = w / 2 + 0.25;
  const slopeLen = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  // The two slopes overlap at the ridge, so one runs 2 cm further out than the other and 1 cm further into the wall: with their ends in one plane they flickered (found testing #1204, #1077).
  for (const sx of [-1, 1]) {
    const [more, into] = sx > 0 ? [0.02, 0.01] : [0, 0];
    const slab = f.box(slopeLen, 0.06, depth + 0.3 + more + into, roofMat, x + sx * half / 2, height + rise / 2 + 0.02, wallZ + s * (depth / 2 + 0.1 + (more - into) / 2), 1);
    slab.rotation.z = -sx * ang;
  }
  // The gable end in the wall's material above the beam, as a thin triangle facing out (gableGeometry faces along x, so it is turned to face z).
  f.add(gableGeometry(w + 0.5, rise, 0.1, 1.5), m.wall, x, height, zOuter + s * 0.1, Math.PI / 2);
  f.box(0.16, 0.05, depth + 0.35, roofMat, x, height + rise + 0.05, wallZ + s * (depth / 2 + 0.12), 1); // its ridge, a cap of the roof's own, a little past both slopes
}

/**
 * A dormer in the front slope: cheeks, a little gabled roof with a gable over the window, and a window in its face. The cheeks and the roof run back until they are
 * buried in the main roof, and the dormer is never taller than the slope behind it has room for (its roof stood out of the thatch on its own, found testing #1204).
 */
export function dormer(
  f: Frame, m: KitMaterials, { x, b, roofInfo, lit = true, roofMat }: { x: number, b: Pick<KitBuilding, 'halfZ' | 'ridge'>, roofInfo: RoofInfo, lit?: boolean, roofMat?: THREE.Material },
): void {
  const { over, drop, pitch = 0, thick = 0.1 } = roofInfo;
  const k = drop / over; // the main roof's rise for each metre back
  const z = b.halfZ * 0.7;
  const top = (zz: number): number => b.ridge + thick / Math.cos(pitch) - k * zz; // the main roof's top face at depth zz
  const baseY = top(z) + 0.05;
  const h = Math.min(1.15, k * (z - 0.2) - 0.48); // room for its ridge to sink into the slope before the main ridge
  const w = 1.0;
  const slope = Math.tan(0.5);
  // The face stops inside the cheeks rather than flush with their outsides, where the two flickered (found testing #1204).
  f.box(w + 0.16, h, 0.08, m.wall, x, baseY + h / 2, z, 1.2); // the face
  // The gable over the face, its edges a few millimetres up into the roof's slopes and set back a centimetre from the face.
  const gHalf = 0.63;
  f.add(gableGeometry(gHalf * 2, gHalf * slope, 0.08, 1.2), m.wall, x, baseY + h - 0.02, z - 0.01, Math.PI / 2);
  const cheekBack = (h + 0.08) / k; // where a cheek's top goes into the main roof
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(worldBox(0.08, h, cheekBack + 0.05, 1.2), m.wall);
    cheek.position.set(x + sx * (w / 2 + 0.06), baseY + h / 2, z + (0.05 - cheekBack) / 2);
    f.group.add(cheek);
  }
  const glass = f.add(paneBox(w - 0.1, h - 0.3, 0.04, f.room(x, baseY + h / 2, z, w)), lit ? m.glow : m.glass, x, baseY + h / 2 - 0.02, z + 0.03);
  glass.userData.window = true;
  f.box(w + 0.12, 0.08, 0.1, m.paint, x, baseY + h / 2 + (h - 0.3) / 2 + 0.03, z + 0.05, 0.6); // the head, inside the cheeks
  // The roof's two slopes, resting a centimetre into the cheeks' tops, meeting under the ridge board, and running back until the main roof covers their ridge.
  const back = (h + 0.48) / k;
  const len = back + 0.25;
  const zc = z + (0.25 - back) / 2;
  for (const sx of [-1, 1]) {
    const slab = f.box(0.88, 0.05, len, roofMat, x + sx * 0.38, baseY + h + 0.14, zc, 1);
    slab.rotation.z = -sx * 0.5;
  }
  f.box(0.06, 0.1, len + 0.04, m.fascia, x, baseY + h + 0.36, zc, 0.6); // the ridge board, a little past both slopes
}

/**
 * A gabled wing standing out of the front wall, the way a larger house has a cross-gable: a block of wall `w` wide and `projection` out from the wall at local x,
 * with its own pitched roof (barge boards, a ridge and fascia) whose ridge runs out from the main roof, sunk into the main slope so no gap shows. `wallZ` is the
 * main front wall's z and `wallHeight` its eaves, `ridge` how high the wing's ridge stands. A collider for the wing's wall is added.
 */
export function crossGable(
  f: Frame, m: KitMaterials,
  { x, w = 3.6, projection = 1.1, wallZ, wallHeight, ridge, roofMat, mainRidge = null, roofInfo = null }: {
    x: number, w?: number, projection?: number, wallZ: number, wallHeight: number, ridge: number, roofMat?: THREE.Material, mainRidge?: number | null, roofInfo?: RoofInfo | null,
  },
): void {
  const sink = 0.5; // deeper than the main walls and their plinth go (`shellAndRoof`), so their feet share no plane (#1077)
  // Its roof runs back until the main roof's slope covers its ridge, when the main roof is given; it stood proud of the slope otherwise (found testing #1204).
  const front = wallZ + projection + 0.4;
  let back = wallZ - 1.0;
  if (mainRidge != null && roofInfo) {
    const { over, drop, pitch = 0, thick = 0.1 } = roofInfo;
    back = Math.min(back, (mainRidge + thick / Math.cos(pitch) - (ridge + 0.3)) / (drop / over));
  }
  const roofLen = front - back;
  const roofZ = (front + back) / 2;
  const rise = ridge - wallHeight;
  const zc = wallZ + projection / 2 - 0.1;
  f.box(w, wallHeight + sink, projection + 0.2, m.wall, x, (wallHeight - sink) / 2, zc, 1.2);
  f.box(w + 0.08, 0.98, projection + 0.28, m.stone, x, 0.016, zc, 1); // its plinth, 6 mm higher than the main one it runs into, its foot between that one's and its wall's; under a metre tall, or its stone starts over along its top
  f.add(gableGeometry(w, rise, 0.4, 1.2, (wallHeight + sink) / 1.2), m.wall, x, wallHeight, wallZ + projection - 0.1, Math.PI / 2);
  const half = w / 2 + 0.28;
  const slopeLen = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  for (const sx of [-1, 1]) {
    // As the main roof's (#1511): one slope 6 mm longer at each end than the other, the fascia's end 2 cm in under them and the ridge cap past both (#1077).
    const slab = f.box(slopeLen, 0.1, roofLen + (sx > 0 ? 0.012 : 0), roofMat, x + sx * half / 2, wallHeight + rise / 2 + 0.03, roofZ, 1);
    slab.rotation.z = -sx * ang;
    f.box(0.04, 0.2, projection + 1.38, m.fascia, x + sx * (half - 0.01), wallHeight + 0.02, wallZ + (projection + 0.38) / 2 - 0.5, 0.6);
  }
  const cap = f.box(0.16, 0.16, roofLen + 0.015, m.ridgeCap ?? roofMat, x, ridge + 0.1, roofZ + 0.0275, 0.6); // 3.5 cm out past the slopes, its back 2 cm short of theirs
  cap.rotation.z = Math.PI / 4;
  const solid = crossGableBox({ x, w, projection, wallZ }); // as the placement list has it (villagePlaces.ts, #1228)
  f.solid(solid.x, wallHeight / 2, solid.z, solid.hx, wallHeight / 2 + 0.6, solid.hz);
}

/** A house's frame, its materials (brick walls, clay tiles) and its box, for a sample: `build` adds the piece to it. */
function sampleHouse(build: (f: Frame, m: KitMaterials, b: KitBuilding) => void): THREE.Group {
  const group = new THREE.Group();
  const M = makeVillageMaterials(sampleRandom(), { doorColours: ['#7a1f2b'] });
  const m: KitMaterials = { ...M, wall: M.brick, roof: M.clay, ridgeCap: M.clay };
  const f = new Frame({ group, x: 0, z: 0, yaw: 0, y0: 0, fixedBox: () => undefined });
  build(f, m, { halfX: 4, halfZ: 3, wallHeight: 5, ridge: 7.2 });
  return group;
}

/** A louvred vent in a wall, for a workshop or a plant room: a steel frame `w` by `h` proud of it with its blades sloping out and down, the dark behind them. */
export function louvre(f: Frame, m: { iron: THREE.Material, gutter: THREE.Material }, { x, y, w = 0.7, h = 0.5, wallZ, face = 1 }: { x: number, y: number, w?: number, h?: number, wallZ: number, face?: number }): void {
  f.box(w, h, 0.03, m.iron, x, y, wallZ + face * 0.01, 0.6); // the dark behind them
  for (const s of [-1, 1]) {
    f.box(0.05, h + 0.1, 0.09, m.gutter, x + s * (w / 2), y, wallZ + face * 0.045, 0.6);
    f.box(w - 0.05, 0.05, 0.088, m.gutter, x, y + s * (h / 2 + 0.024), wallZ + face * 0.045, 0.6);
  }
  const n = Math.round(h / 0.1);
  for (let i = 0; i < n; i++) f.box(w - 0.05, 0.012, 0.085, m.gutter, x, y - h / 2 + ((i + 0.5) * h) / n, wallZ + face * 0.05, 0.6).rotation.x = face * 0.6;
}

/** What the buildings kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Buildings',
  about: 'The village\'s house parts, built in a building\'s own frame (+z the front): the shell and roof, chimneys, windows, doors, porches, dormers',
  helpers: {
    Frame: 'the frame of axes a building\'s pieces are placed in',
  },
  pieces: [
    {
      name: 'shellAndRoof', about: 'The walls on a stone plinth and a gabled roof with eaves, fascia, barge boards, ridge tiles, gutters and downpipes',
      takes: 'frame, { halfX, halfZ, wallHeight, ridge }, materials, { eave, verge, plinth, gutters, gap, pipes, ground }',
      sample: () => sampleHouse((f, m, b) => { shellAndRoof(f, b, m); }),
    },
    {
      name: 'eavesGutter', about: 'A half-round iron gutter along a fascia on straps, with stop ends and an outlet for each downpipe', takes: 'frame, materials, { y, fascia, under, wall }, x0, x1, outlets',
      sample: () => sampleHouse((f, m) => { eavesGutter(f, m, { y: 2.6, fascia: 0.45, under: 2.47, wall: 0 }, -1.5, 1.5, [1.2]); }),
    },
    {
      name: 'downpipe', about: 'A downpipe from a gutter\'s outlet: a swan neck in to the wall, clips down it and a shoe over a gully', takes: 'frame, materials, { y, fascia, under, wall }, x, foot',
      sample: () => sampleHouse((f, m) => { downpipe(f, m, { y: 2.6, fascia: 0.45, under: 2.47, wall: 0 }, 0, 0); }),
    },
    {
      name: 'gableGeometry', about: 'A gable end: a triangle standing on y = 0 facing along x, its uvs tiled', takes: 'width, rise, depth, tile, vOffset',
      sample: () => sampleMesh(gableGeometry(6, 2.2, 0.4)),
    },
    {
      name: 'chimney', about: 'A chimney stack on the roof with a drip course, a cap, lead flashing and clay pots', takes: 'frame, { wallHeight, ridge }, materials, x, { pots, rise, w, d }',
      sample: () => sampleHouse((f, m, b) => { shellAndRoof(f, b, m); chimney(f, b, m, -2.5, { pots: 2 }); }),
    },
    {
      name: 'louvre', about: 'A louvred vent in a wall: a steel frame with sloping blades, for a workshop or a plant room', takes: 'frame, materials, { x, y, w, h, wallZ, face }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        louvre(f, m, { x: 0, y: 1.6, wallZ: b.halfZ });
      }),
    },
    {
      name: 'windowAt', about: 'A sash window in a wall with its frame, cill and lintel, lit after dark, with shutters or a flower box if asked',
      takes: 'frame, materials, { x, y, w, h, face, lit, shutters, flowers, bed, wallZ, lintel, room }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        windowAt(f, m, { x: 0, y: 2.6, wallZ: b.halfZ, flowers: true });
      }),
    },
    {
      name: 'flowerBox', about: 'A window box of flowers: a timber trough on iron brackets, planted thick and trailing over its front', takes: 'frame, materials, x, y, z, w, face, index',
      sample: () => sampleHouse((f, m) => { flowerBox(f, m, 0, 0.5, 0, 1.2); }),
    },
    {
      name: 'flowerClump', about: 'A clump of summer bedding for a pot or a trough, one mesh of painted sprigs at different heights, trailing over the edge, for the bedding material', takes: 'random, { r, along, index, size, trails }',
      sample: () => sampleHouse((f, m) => { f.add(flowerClump(sampleRandom(), { r: 0.18 }), m.bedding, 0, 0.3, 0); }),
    },
    {
      name: 'flowerTub', about: 'A tub or pot of flowers, its pot, soil and planting one mesh', takes: 'frame, materials, { x, z, y, kind, index }', kinds: ['terracotta', 'small', 'barrel'],
      sample: (kind) => sampleHouse((f, m) => { flowerTub(f, m, { x: 0, z: 0, kind: kind === 'small' || kind === 'barrel' ? kind : 'terracotta' }); }),
    },
    {
      name: 'coirMat', about: 'A coir doormat with a rubber edge, on a door\'s step', takes: 'frame, materials, x, z',
      sample: () => sampleHouse((f, m) => { coirMat(f, m, 0, 0); }),
    },
    {
      name: 'bootScraper', about: 'An iron boot scraper let into a block of stone', takes: 'frame, materials, x, z, y',
      sample: () => sampleHouse((f, m) => { bootScraper(f, m, 0, 0); }),
    },
    {
      name: 'bayWindow', about: 'A three-sided bay window on a stone base under a lead hood', takes: 'frame, materials, { x, w, depth, h, base, wallZ, face, lit }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        bayWindow(f, m, { x: 0, wallZ: b.halfZ });
      }),
    },
    {
      name: 'doorAt', about: 'A six-panel front door in its frame with black iron furniture, a stone surround and step, a house number and a lamp, and a fanlight if asked',
      takes: 'frame, materials, { x, w, h, face, wallZ, colour, number, doorMat, fanlight, lamp, porch }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        doorAt(f, m, { x: 0, wallZ: b.halfZ, colour: '#7a1f2b', number: 3, fanlight: true });
      }),
    },
    {
      name: 'porch', about: 'A gabled porch over a door: two posts on stone bases, beams to the wall and a tiled roof', takes: 'frame, materials, { x, w, depth, height, rise, wallZ, face, roofMat }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        porch(f, m, { x: 0, wallZ: b.halfZ, roofMat: m.clay });
      }),
    },
    {
      name: 'dormer', about: 'A dormer in the front slope: cheeks, a little gabled roof and a window in its face', takes: 'frame, materials, { x, b, roofInfo, lit, roofMat }',
      sample: () => sampleHouse((f, m, b) => { dormer(f, m, { x: 0, b, roofInfo: shellAndRoof(f, b, m), roofMat: m.clay }); }),
    },
    {
      name: 'crossGable', about: 'A gabled wing standing out of the front wall with its own pitched roof sunk into the main slope',
      takes: 'frame, materials, { x, w, projection, wallZ, wallHeight, ridge, roofMat, mainRidge, roofInfo }',
      sample: () => sampleHouse((f, m, b) => {
        const roofInfo = shellAndRoof(f, b, m, { gap: [-1.83, 1.83] });
        crossGable(f, m, { x: 0, wallZ: b.halfZ, wallHeight: b.wallHeight, ridge: 6.4, roofMat: m.clay, mainRidge: b.ridge, roofInfo });
      }),
    },
  ],
};
