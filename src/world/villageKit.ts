// The village's building kit (world/villageProps.ts): a gabled shell with an eaved tiled roof, bargeboards, gutters and downpipes, chimney stacks with
// pots, sash windows with frames, cills and lintels, bays, doors with surrounds, porches and dormers. Everything is built in a building's own frame
// (x along the frontage, y up from its floor, +z the front, facing the road) and the group is turned to the road with `yaw` (a quarter turn, so a
// footprint stays a plain rectangle in the world: the houses on the lane's east side face west, #819). Pieces are plain boxes that overlap where they meet, so there is no gap to see through.

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import type { FixedBox } from './buildContext.ts';
import { crossGableBox } from './villagePlaces.ts';
import { makeVillageMaterials, type VillageMaterials } from './villageMaterials.ts';
import { sampleRandom, sampleMesh, type Kit } from './kits/catalogue.ts';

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

  constructor({ group, x, z, yaw, y0, fixedBox }: { group: THREE.Object3D, x: number, z: number, yaw: number, y0: number, fixedBox: FixedBox }) {
    Object.assign(this, { group, x, z, yaw, y0, fixedBox });
    this.cos = Math.round(Math.cos(yaw));
    this.sin = Math.round(Math.sin(yaw));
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
 * (the block's foot sunk 0.4 m so no gap shows on a slope); the roof overhangs the eaves by `eave` and the gables by `verge`, with fascia and
 * barge boards, ridge tiles, gutters on both slopes and a downpipe at the corner each end. Returns where the eaves and ridge are.
 * A building that makes its own walls or gable ends leaves them out (`solidWalls`, `gables`).
 */
export function shellAndRoof(
  f: Frame, b: KitBuilding, m: KitMaterials,
  { eave = 0.4, verge = 0.28, plinth = 0.5, plinthMat = null, thick = 0.1, gutters = true, solidWalls = true, gables = true }: {
    eave?: number, verge?: number, plinth?: number, plinthMat?: THREE.Material | null, thick?: number, gutters?: boolean, solidWalls?: boolean, gables?: boolean,
  } = {},
): Required<RoofInfo> {
  const { halfX, halfZ, wallHeight: wH, ridge: R } = b;
  const sink = 0.4;
  if (solidWalls) f.box(halfX * 2, wH + sink, halfZ * 2, m.wall, 0, (wH - sink) / 2, 0, 1.2);
  if (solidWalls) f.box(halfX * 2 + 0.08, plinth + sink, halfZ * 2 + 0.08, plinthMat ?? m.stone, 0, (plinth - sink) / 2, 0, 1);
  // The gables, set into the ends of the roof.
  if (gables) for (const side of [-1, 1]) f.add(gableGeometry(halfZ * 2, R - wH, 0.4, 1.2, (wH + sink) / 1.2), m.wall, side * (halfX - 0.2), wH, 0);
  const over = halfZ + eave;
  const drop = (R - wH) * (over / halfZ);
  const slope = Math.hypot(over, drop);
  const pitch = Math.atan2(drop, over);
  const len = halfX * 2 + verge * 2;
  for (const side of [-1, 1]) {
    const slab = f.box(len, thick, slope, m.roof, 0, R + thick / 2 - drop / 2, (side * over) / 2, 1);
    slab.rotation.x = side * pitch;
    // The fascia along the eave's edge and the gutter on it.
    const lowY = R + thick / 2 - drop - 0.02;
    f.box(len, 0.16, 0.035, m.fascia, 0, lowY - 0.07, side * (over + 0.02), 0.6);
    if (gutters) {
      // A half-round trough hung from the fascia, open at the top (the half-cylinder's curve faces down), with its ends stopped by the caps.
      const g = f.add(new THREE.CylinderGeometry(0.07, 0.07, len - 0.1, 10, 1, false, 0, Math.PI), m.gutter ?? m.iron, 0, lowY - 0.01, side * (over + 0.07));
      g.rotation.z = -Math.PI / 2;
    }
    // A soffit closing the underside of the overhang: flat at the fascia's lower edge, from the wall out to it (never above the roof's slope).
    f.box(len - 0.1, 0.03, eave + 0.05, m.fascia, 0, lowY - 0.135, side * (halfZ + (eave + 0.05) / 2 - 0.05), 0.6);
  }
  // The barge boards climbing each gable edge, and the ridge tiles.
  const bargeLen = Math.hypot(over, drop) + 0.05;
  for (const side of [-1, 1]) {
    for (const zs of [-1, 1]) {
      const bd = f.box(0.035, 0.2, bargeLen, m.fascia, side * (halfX + verge), R - drop / 2 - 0.02, (zs * over) / 2, 0.6);
      bd.rotation.x = zs * pitch;
    }
  }
  const ridgeCap = f.box(len, 0.16, 0.16, m.ridgeCap ?? m.roof, 0, R + thick + 0.02, 0, 0.6);
  ridgeCap.rotation.x = Math.PI / 4;
  // Downpipes at the front corners and the back: a swan neck from the gutter in to the wall, then straight down into the ground.
  if (gutters) {
    const reach = over + 0.07 - (halfZ + 0.06); // how far the gutter stands out from the wall
    const neckDrop = 0.45;
    const neckLen = Math.hypot(reach, neckDrop);
    const gutterY = R + thick / 2 - drop - 0.02 - 0.01;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * (halfX - 0.2);
        const neck = f.add(new THREE.CylinderGeometry(0.035, 0.035, neckLen, 8), m.iron, px, gutterY - neckDrop / 2, sz * (halfZ + 0.06 + reach / 2));
        neck.rotation.x = sz * Math.atan2(reach, neckDrop);
        const top = gutterY - neckDrop;
        f.add(new THREE.CylinderGeometry(0.035, 0.035, top + sink, 8), m.iron, px, (top - sink) / 2, sz * (halfZ + 0.06));
      }
    }
  }
  return { over, drop, pitch, thick, lowY: R + thick / 2 - drop };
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
 * `shutters` hangs a pair either side; `box` puts a flower box on the cill.
 */
export function windowAt(
  f: Frame, m: KitMaterials,
  { x, y, w = 1, h = 1.2, face = 1, lit = true, shutters = null, flowers = false, wallZ, lintel = 'stone' }: {
    x: number, y: number, w?: number, h?: number, face?: number, lit?: boolean, shutters?: THREE.Material | null, flowers?: boolean, wallZ: number, lintel?: string,
  },
): void {
  const z = wallZ;
  const s = face;
  const bar = 0.07;
  const out = s * 0.04;
  // The frame: four bars standing 4 cm proud of the wall, with the glass set back inside them.
  f.box(w + bar * 2, bar, 0.07, m.paint, x, y + h / 2 + bar / 2, z + out, 0.6);
  f.box(w + bar * 2, bar, 0.07, m.paint, x, y - h / 2 - bar / 2, z + out, 0.6);
  for (const sx of [-1, 1]) f.box(bar, h, 0.07, m.paint, x + sx * (w / 2 + bar / 2), y, z + out, 0.6);
  const glass = f.add(worldBox(w, h, 0.05, w, h), lit ? m.glow : m.glass, x, y, z + s * 0.01);
  glass.userData.window = true;
  f.box(w, 0.045, 0.08, m.paint, x, y, z + out, 0.6); // the meeting rail across the middle
  // The cill: a slab sticking out 0.12 m, longer than the frame, on a pair of small corbels.
  f.box(w + 0.34, 0.07, 0.2, m.stone, x, y - h / 2 - bar - 0.035, z + s * 0.1, 1);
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
      for (let k = -2; k <= 2; k++) f.box(w / 2 - 0.05, 0.02, 0.045, m.paintDark, x + sx * (w / 2 + w / 4 + bar + 0.02), y + k * (h / 5.4), z + out + s * 0.005, 0.6); // louvres
    }
  }
  if (flowers) flowerBox(f, m, x, y - h / 2 - bar - 0.22, z + s * 0.22, w + 0.1, s);
}

/** A window box of flowers: a trough on the wall under a cill with a row of bright blobs and trailing green. */
export function flowerBox(f: Frame, m: Pick<KitMaterials, 'timber' | 'blooms' | 'leaf'>, x: number, y: number, z: number, w: number, s = 1): void {
  f.box(w, 0.2, 0.2, m.timber, x, y, z, 0.6);
  const n = Math.max(3, Math.round(w / 0.16));
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + 0.1 + (i * (w - 0.2)) / (n - 1);
    const colour = m.blooms[i % m.blooms.length];
    const o = f.add(new THREE.IcosahedronGeometry(0.075 + (i % 3) * 0.012, 0), colour, px, y + 0.17 + (i % 2) * 0.03, z);
    o.scale.y = 0.85;
    f.add(new THREE.IcosahedronGeometry(0.06, 0), m.leaf, px + 0.04, y + 0.03, z + s * 0.1);
  }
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
  const zf = wallZ + s * depth;
  // Each pane is a frame and glass in its own group, turned to face outwards.
  const pane = (px: number, pz: number, pw: number, ry: number): void => {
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
    const gl = new THREE.Mesh(worldBox(pw, h, 0.05, pw, h), lit ? m.glow : m.glass);
    g.add(gl);
    box(pw + 0.1, 0.08, 0.08, m.paint, 0, h / 2 + 0.04, 0);
    box(pw + 0.1, 0.08, 0.08, m.paint, 0, -h / 2 - 0.04, 0);
    for (const sx of [-1, 1]) box(0.08, h + 0.16, 0.08, m.paint, sx * (pw / 2 + 0.01), 0, 0);
    box(pw, 0.05, 0.09, m.paint, 0, 0, 0);
  };
  pane(x, zf, front, s > 0 ? 0 : Math.PI);
  // A side pane runs from the wall (x +- w/2) to the front pane's end (x +- front/2): `run` along the wall and `depth` out, facing outwards and along.
  const run = (w - front) / 2;
  const sideW = Math.hypot(depth, run);
  for (const sx of [-1, 1]) pane(x + sx * (front / 2 + run / 2), wallZ + (s * depth) / 2, sideW, Math.atan2(sx * depth, s * run));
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

/**
 * A front door in the wall facing `face` at local x: a painted door with panels and brass, a frame, an optional glazed transom over it (three bars
 * of dark glass, lit after dark), a lintel, a step and a number.
 */
export function doorAt(
  f: Frame, m: KitMaterials,
  { x, w = 0.95, h = 2.05, face = 1, wallZ, colour, number = null, doorMat = null, fanlight = false, lamp = true }: {
    x: number, w?: number, h?: number, face?: number, wallZ: number, colour?: string | object, number?: string | number | null, doorMat?: THREE.Material | null, fanlight?: boolean, lamp?: boolean,
  },
): void {
  const s = face;
  const fanH = fanlight ? 0.3 : 0;
  const top = h + 0.2 + fanH; // the top of the frame
  f.box(w + 0.3, top, 0.1, m.paint, x, top / 2, wallZ + s * 0.04, 0.6); // the frame
  const door = f.add(worldBox(w, h, 0.06, w, h), doorMat ?? m.doors[String(colour)], x, h / 2, wallZ + s * 0.08);
  door.userData.door = true;
  f.add(new THREE.SphereGeometry(0.035, 8, 6), m.brass, x + w / 2 - 0.13, 1.0, wallZ + s * 0.14); // the knob
  f.add(new THREE.BoxGeometry(0.1, 0.03, 0.02), m.brass, x, 1.46, wallZ + s * 0.115); // the knocker's plate
  f.add(new THREE.TorusGeometry(0.04, 0.008, 6, 12), m.brass, x, 1.4, wallZ + s * 0.125); // and its ring
  if (fanlight) {
    f.box(w, 0.3, 0.04, m.fanGlass, x, h + 0.06 + 0.15, wallZ + s * 0.075, 0.6);
    for (const k of [-1, 0, 1]) f.box(0.03, 0.3, 0.05, m.paint, x + (k * w) / 4, h + 0.21, wallZ + s * 0.08, 0.6);
    f.box(w, 0.05, 0.05, m.paint, x, h + 0.035, wallZ + s * 0.08, 0.6); // the transom rail over the door
  }
  f.box(w + 0.7, 0.16, 0.14, m.stone, x, top + 0.07, wallZ + s * 0.07, 1); // the lintel
  f.box(w + 0.5, 0.15, 0.55, m.stone, x, 0.075, wallZ + s * 0.3, 1); // the step
  if (number != null) {
    const plate = f.box(0.14, 0.12, 0.02, m.paint, x + w / 2 + 0.38, 1.7, wallZ + s * 0.025, 0.6);
    plate.userData.plate = number;
  }
  if (lamp) f.add(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 8), m.lampGlow, x - w / 2 - 0.45, 2.05, wallZ + s * 0.09);
}

/** A gabled porch over a door: two posts on stone bases, a beam, side beams to the wall and a tiled roof that meets the wall. */
export function porch(
  f: Frame, m: KitMaterials,
  { x, w = 1.7, depth = 1.3, height = 2.35, wallZ, face = 1, roofMat }: { x: number, w?: number, depth?: number, height?: number, wallZ: number, face?: number, roofMat?: THREE.Material },
): void {
  const s = face;
  const zOuter = wallZ + s * depth;
  for (const sx of [-1, 1]) {
    f.box(0.3, 0.2, 0.3, m.stone, x + sx * w / 2, 0.1, zOuter, 1);
    f.box(0.13, height - 0.2, 0.13, m.timber, x + sx * w / 2, 0.2 + (height - 0.2) / 2, zOuter, 0.6);
    f.box(0.1, 0.18, depth, m.timber, x + sx * w / 2, height - 0.09, wallZ + s * depth / 2, 0.6);
  }
  f.box(w + 0.3, 0.18, 0.12, m.timber, x, height - 0.09, zOuter, 0.6);
  // The roof: two slopes to a ridge running out from the wall.
  const rise = 0.55;
  const half = w / 2 + 0.25;
  const slopeLen = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  // The two slopes overlap at the ridge, so one runs 2 cm further out than the other: with their ends in one plane they flickered (found testing #1204).
  for (const sx of [-1, 1]) {
    const more = sx > 0 ? 0.02 : 0;
    const slab = f.box(slopeLen, 0.06, depth + 0.3 + more, roofMat, x + sx * half / 2, height + rise / 2 + 0.02, wallZ + s * (depth / 2 + 0.1 + more / 2), 1);
    slab.rotation.z = -sx * ang;
  }
  // The gable end in the wall's material above the beam, as a thin triangle facing out (gableGeometry faces along x, so it is turned to face z).
  f.add(gableGeometry(w + 0.5, rise, 0.1, 1.5), m.wall, x, height, zOuter + s * 0.1, Math.PI / 2);
  f.box(0.04, 0.2, depth + 0.36, m.fascia, x, height + rise + 0.04, wallZ + s * (depth / 2 + 0.13), 0.6); // the ridge board, a little past both slopes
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
  const glass = f.add(worldBox(w - 0.1, h - 0.3, 0.04, w - 0.1, h - 0.3), lit ? m.glow : m.glass, x, baseY + h / 2 - 0.02, z + 0.05);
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
  const sink = 0.4;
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
  f.box(w + 0.08, 0.5 + sink, projection + 0.28, m.stone, x, (0.5 - sink) / 2, zc, 1);
  f.add(gableGeometry(w, rise, 0.4, 1.2, (wallHeight + sink) / 1.2), m.wall, x, wallHeight, wallZ + projection - 0.1, Math.PI / 2);
  const half = w / 2 + 0.28;
  const slopeLen = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  for (const sx of [-1, 1]) {
    const slab = f.box(slopeLen, 0.1, roofLen, roofMat, x + sx * half / 2, wallHeight + rise / 2 + 0.03, roofZ, 1);
    slab.rotation.z = -sx * ang;
    f.box(0.04, 0.2, projection + 1.4, m.fascia, x + sx * (half - 0.01), wallHeight + 0.02, wallZ + (projection + 0.4) / 2 - 0.5, 0.6);
  }
  const cap = f.box(0.16, 0.16, roofLen, m.ridgeCap ?? roofMat, x, ridge + 0.1, roofZ, 0.6);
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
      takes: 'frame, { halfX, halfZ, wallHeight, ridge }, materials, { eave, verge, plinth, gutters }',
      sample: () => sampleHouse((f, m, b) => { shellAndRoof(f, b, m); }),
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
      name: 'windowAt', about: 'A sash window in a wall with its frame, cill and lintel, lit after dark, with shutters or a flower box if asked',
      takes: 'frame, materials, { x, y, w, h, face, lit, shutters, flowers, wallZ, lintel }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        windowAt(f, m, { x: 0, y: 2.6, wallZ: b.halfZ, flowers: true });
      }),
    },
    {
      name: 'flowerBox', about: 'A window box of flowers: a trough with a row of bright blooms and trailing green', takes: 'frame, materials, x, y, z, w, face',
      sample: () => sampleHouse((f, m) => { flowerBox(f, m, 0, 0.5, 0, 1.2); }),
    },
    {
      name: 'bayWindow', about: 'A three-sided bay window on a stone base under a lead hood', takes: 'frame, materials, { x, w, depth, h, base, wallZ, face, lit }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        bayWindow(f, m, { x: 0, wallZ: b.halfZ });
      }),
    },
    {
      name: 'doorAt', about: 'A front door with a frame, brass, a step, a lintel, a house number and a lamp, and a fanlight if asked',
      takes: 'frame, materials, { x, w, h, face, wallZ, colour, number, doorMat, fanlight, lamp }',
      sample: () => sampleHouse((f, m, b) => {
        f.box(b.halfX * 2, b.wallHeight, 0.3, m.wall, 0, b.wallHeight / 2, b.halfZ - 0.15, 1.2);
        doorAt(f, m, { x: 0, wallZ: b.halfZ, colour: '#7a1f2b', number: 3, fanlight: true });
      }),
    },
    {
      name: 'porch', about: 'A gabled porch over a door: two posts on stone bases, beams to the wall and a tiled roof', takes: 'frame, materials, { x, w, depth, height, wallZ, face, roofMat }',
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
        const roofInfo = shellAndRoof(f, b, m);
        crossGable(f, m, { x: 0, wallZ: b.halfZ, wallHeight: b.wallHeight, ridge: 6.4, roofMat: m.clay, mainRidge: b.ridge, roofInfo });
      }),
    },
  ],
};
