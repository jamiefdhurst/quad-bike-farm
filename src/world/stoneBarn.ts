// The small farm's stone barn round its openings (#1510): where its doors, windows, ventilation slits and pitching doors are, as numbers (`barnOpenings`), and the walls
// cut round them with each one set back into the stone (`dressBarn`). `buildBarn` (villageFarm.ts) stands the roof over it. The barn has no inside: a slit or a louvred
// window ends in the dark a hand or two behind the wall's face. After Duke's Barn at Bolton Abbey and Historic England's National Farm Building Types.

import * as THREE from 'three';
import { worldBox } from './outbuildingProps.ts';
import { sideFrame } from './villageBuildings.ts';
import { Frame, type KitBuilding } from './villageKit.ts';
import { paletteMaterial } from './kits/palette.ts';
import { paintedDoorMaterial, DOOR_PAGE } from './kits/timber.ts';
import { sillMaterial, SILL_PAGE } from './kits/concrete.ts';
import { addPadlock } from './entranceKit.ts';
import { Parts } from './parts.ts';
import { boltsMesh } from './kits/fixings.ts';
import { rustedGalvanised } from './kits/metal.ts';
import type { VillageMaterials } from './villageMaterials.ts';

export type BarnFace = 'front' | 'back' | 'left' | 'right';

/** An opening in one of the barn's walls: `x` along the wall and `y` up it to the opening's middle, `w` by `h` at the wall's face, m. A hatch is a pitching door in a gable. */
export interface BarnOpening { kind: 'door' | 'window' | 'slit' | 'hatch'; face: BarnFace; x: number; y: number; w: number; h: number }

const DOOR = { w: 3.4, h: 3.3 };
const BAY = 2; // m between the front's slits, which leave the window's bay to it in the lower row
const SLIT = { w: 0.24, h: 0.84 };
/** How far back into the wall each opening goes, and how wide and high a slit is at its back: its sides splay in. */
const DEPTH = { door: 0.36, window: 0.3, slit: 0.36, hatch: 0.2 };
const SLIT_BACK = { w: 0.09, h: 0.68 };
const TILE = { u: 4, v: 2 }; // m a tile of the walls' stone
const SUNK = 0.4; // m the walls go into the ground
const BED = 0.01; // m of shadow between one big stone and the next
const JAMB = 0.45; // m the widest of the door's jamb stones

/** Every opening in the barn's four walls. */
export function barnOpenings(b: Pick<KitBuilding, 'wallHeight'>): BarnOpening[] {
  const out: BarnOpening[] = [{ kind: 'door', face: 'front', x: 0, y: DOOR.h / 2, ...DOOR }];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const x = s * (3.4 + k * BAY);
      out.push({ kind: 'slit', face: 'front', x, y: 3.15, ...SLIT });
      out.push(k === 2 ? { kind: 'window', face: 'front', x, y: 1.7, w: 0.9, h: 0.9 } : { kind: 'slit', face: 'front', x, y: 1.6, ...SLIT });
    }
  }
  for (let k = -5; k <= 5; k++) out.push({ kind: 'slit', face: 'back', x: k * 2.3, y: 2.6, ...SLIT });
  for (const face of ['left', 'right'] as const) out.push({ kind: 'hatch', face, x: 0, y: b.wallHeight + 0.95, w: 0.95, h: 1.05 });
  return out;
}

/** A wall's own frame: x along it as you look at it, y up, +z out of it, its face at z = 0. */
function wallFrame(f: Frame, b: KitBuilding, face: BarnFace): Frame {
  if (face === 'left' || face === 'right') return sideFrame(f, b, face === 'right' ? 1 : -1);
  const group = new THREE.Group();
  group.position.z = face === 'front' ? b.halfZ : -b.halfZ;
  group.rotation.y = face === 'front' ? 0 : Math.PI;
  f.group.add(group);
  return new Frame({ group, x: f.x, z: f.z, yaw: f.yaw, y0: f.y0, fixedBox: f.fixedBox });
}

/** A wall's face as one sheet with its openings cut out: `outline` its corners, anticlockwise, the door's notch among them. Its stone runs on across it. */
function wallSheet(outline: readonly (readonly [number, number])[], holes: readonly BarnOpening[]): THREE.ShapeGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const { x, y, w, h } of holes) {
    shape.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([sx = NaN, sy = NaN]) => new THREE.Vector2(x + (sx * w) / 2, y + (sy * h) / 2))));
  }
  const geo = new THREE.ShapeGeometry(shape);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE.u, (uv.getY(i) + SUNK) / TILE.v);
  return geo;
}

/** The four sides of an opening, from its edge at the wall's face back `depth` m to one `back.w` by `back.h`, facing in. */
function reveal({ x, y, w, h }: BarnOpening, depth: number, back: { w: number, h: number } = { w, h }): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (i: number, deep: boolean): number[] => {
    const [sx = NaN, sy = NaN] = corners[i % 4] ?? [];
    return deep ? [x + (sx * back.w) / 2, y + (sy * back.h) / 2, -depth] : [x + (sx * w) / 2, y + (sy * h) / 2, 0];
  };
  for (let i = 0; i < 4; i++) {
    const from = (x + y + i) * 0.37; // each side its own bit of the stone
    const quad = [at(i, false), at(i + 1, false), at(i + 1, true), at(i, false), at(i + 1, true), at(i, true)];
    pos.push(...quad.flat());
    uv.push(...quad.flatMap(([px = NaN, py = NaN, pz = NaN]) => (i % 2 ? [from - pz / TILE.u, (py + SUNK) / TILE.v] : [px / TILE.u, from - pz / TILE.v]))); // from where each corner is, so a splayed side's courses run level into the wall's
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** A piece of sawn timber lying along x with its grain along it, the `k`th of a set from its own bit of the tree. */
function rail(w: number, h: number, d: number, k = 0): THREE.BoxGeometry {
  const geo = worldBox(w, h, d, 0.6);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) + k * 0.31, uv.getX(i) + k * 0.17);
  return geo;
}

/** One board of a painted door, its paint taken from board `col` of the door's page and from its own height, so the mud lies along the foot of them all. */
function paintedBoard(w: number, h: number, col: number, y0: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, 0.035);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + 0.5 + pos.getX(i) / w) / DOOR_PAGE.boards, (y0 + h / 2 + pos.getY(i)) / DOOR_PAGE.height);
  return geo;
}

/**
 * The barn's walls cut round its openings on their plinth, with the big stones at its corners, and what stands in each opening. `yard` is how high the yard's concrete lies
 * against the barn's own floor (the ground falls to the front), which the door's sill meets.
 */
export function dressBarn(f: Frame, b: KitBuilding, M: VillageMaterials, plinth: number, yard = 0): void {
  const rubble = paletteMaterial('rubble');
  const dressed = paletteMaterial('dressedStone');
  const dark = paletteMaterial('timber', { colour: 0x15130f }); // the dark inside
  const boards = paintedDoorMaterial();
  const steel = rustedGalvanised(0.45, 1510);
  const openings = barnOpenings(b);
  const { halfX, halfZ, wallHeight: wH, ridge } = b;
  let laid = 0;
  /** A dressed block, each with its own bit of the stone. */
  const block = (at: Frame, w: number, h: number, d: number, x: number, y: number, z: number): void => {
    const geo = worldBox(w, h, d, 2);
    const uv = geo.getAttribute('uv');
    laid++;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + laid * 0.37, uv.getY(i) + laid * 0.61);
    at.add(geo, dressed, x, y, z);
  };
  /** A lintel over an opening and, unless it is the door, a cill under it, each a centimetre into it and proud of the wall. */
  const dress = (at: Frame, { x, y, w, h }: BarnOpening, depth: number, lintel: number, bear: number, cill: boolean): void => {
    block(at, w + bear * 2, lintel, depth + 0.03, x, y + h / 2 + lintel / 2 - 0.01, (0.03 - depth) / 2);
    if (cill) block(at, w + bear, 0.1, depth + 0.09, x, y - h / 2 - 0.04, (0.09 - depth) / 2);
  };
  /** A flat steel band across a door's boards from its hanging side (`s` the way it runs) with its bolts, and the pin it turns on. */
  const band = (at: Frame, x: number, y: number, z: number, long: number, s: number): void => {
    at.box(long, 0.055, 0.012, steel, x + (s * long) / 2, y, z + 0.004, 1);
    at.add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8), steel, x + s * 0.012, y, z + 0.012);
    at.group.add(boltsMesh([0.12, 0.4, 0.68].map((u) => [x + s * long * (u + 0.1), y, z + 0.009]), [0, 0, 1], steel, { size: 0.02, kind: 'dome', washer: false }));
  };

  for (const face of ['front', 'back', 'left', 'right'] as const) {
    const wall = wallFrame(f, b, face);
    const own = openings.filter((o) => o.face === face);
    const end = face === 'left' || face === 'right';
    const half = end ? halfZ : halfX;
    const notch = own.filter((o) => o.kind === 'door').flatMap((o) => [[o.x - o.w / 2, -SUNK], [o.x - o.w / 2, o.h], [o.x + o.w / 2, o.h], [o.x + o.w / 2, -SUNK]] as const);
    const outline = [[-half, -SUNK] as const, ...notch, [half, -SUNK] as const, [half, wH] as const, ...(end ? [[0, ridge] as const] : []), [-half, wH] as const];
    wall.add(wallSheet(outline, own.filter((o) => o.kind !== 'door')), rubble, 0, 0, 0);
    // The plinth, 4 cm proud of the wall, the ends' between the long walls' and stopping either side of the door's jambs.
    const runs = notch.length ? [[-half - 0.04, -DOOR.w / 2 - JAMB + 0.02], [DOOR.w / 2 + JAMB - 0.02, half + 0.04]] : [end ? [0.06 - half, half - 0.06] : [-half - 0.04, half + 0.04]];
    for (const [a = NaN, z = NaN] of runs) wall.add(worldBox(z - a, plinth + SUNK, 0.1, TILE.u, TILE.v), rubble, (a + z) / 2, (plinth - SUNK) / 2, -0.01);
    for (const [a = NaN, z = NaN] of runs) wall.add(worldBox(z - a + 0.02, end ? 0.058 : 0.07, 0.14, 2), dressed, (a + z) / 2, plinth, -0.007); // its weathered course, 2 cm further in than the plinth and the ends' 6 mm shallower than the long walls' they meet (#1077)
    for (const s of notch.length ? [-1, 1] : []) { // and on above the jamb's wide lowest stone to the narrower one
      wall.add(worldBox(JAMB - 0.3, plinth - 0.55, 0.1, TILE.u, TILE.v), rubble, s * (DOOR.w / 2 + 0.28 + (JAMB - 0.3) / 2), (plinth + 0.55) / 2, -0.01);
      wall.add(worldBox(JAMB - 0.3, 0.07, 0.14, 2), dressed, s * (DOOR.w / 2 + 0.27 + (JAMB - 0.3) / 2), plinth, -0.007);
    }

    for (const o of own) {
      const g = new THREE.Group(); // each opening's pieces together, so a test can measure them
      g.userData.opening = o;
      wall.group.add(g);
      const at = new Frame({ group: g, x: f.x, z: f.z, yaw: f.yaw, y0: f.y0, fixedBox: f.fixedBox });
      const { x, y, w, h } = o;
      if (o.kind === 'door') {
        cartDoor(at, M, yard, { boards, dark, rubble, steel }, block, band);
        dress(at, o, DEPTH.door, 0.36, 0.42, false);
        continue;
      }
      const depth = DEPTH[o.kind];
      const back = o.kind === 'slit' ? SLIT_BACK : { w, h };
      at.add(reveal(o, depth, back), rubble, 0, 0, 0);
      if (o.kind === 'slit') at.add(new THREE.PlaneGeometry(back.w, back.h), dark, x, y, -depth);
      const small = o.kind === 'slit';
      dress(at, o, depth, small ? 0.15 : 0.2, small ? 0.13 : 0.2, true);
      if (o.kind === 'window') {
        // Fixed louvres in a sawn frame, no glass: each slat's outer edge down to shed the rain, the dark between them.
        at.add(new THREE.PlaneGeometry(w, h), dark, x, y, -depth);
        for (const s of [-1, 1]) {
          at.box(0.07, h - 0.02, 0.09, M.weathered, x + s * (w / 2 - 0.03), y, -0.15, 0.6);
          at.add(rail(w - 0.13, 0.07, 0.08), M.weathered, x, y + s * (h / 2 - 0.04), -0.15);
        }
        for (let k = 0; k < 6; k++) at.add(rail(w - 0.12, 0.018, 0.14, k), M.weathered, x, y + (k - 2.5) * 0.128, -0.17).rotation.x = 0.75;
      } else if (o.kind === 'hatch') {
        const n = 5;
        for (let k = 0; k < n; k++) at.add(paintedBoard(w / n, h, k, 1.9), boards, x + (k + 0.5 - n / 2) * (w / n), y, -0.13 + (k % 2) * 0.004);
        for (const s of [-1, 1]) band(at, x - w / 2, y + s * 0.3, -0.1085, 0.62, 1);
      }
    }
  }
  // The quoins, long and short up each corner from the plinth to the eaves, 2 cm proud of both walls.
  const n = 8;
  const tall = (wH - plinth) / n;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let k = 0; k < n; k++) {
        const [w, d] = k % 2 ? [0.42, 0.72] : [0.72, 0.42];
        block(f, w, tall - BED, d, sx * (halfX - w / 2 + 0.02), plinth + (k + 0.5) * tall, sz * (halfZ - d / 2 + 0.02));
      }
    }
  }
}

/**
 * The cart door: a pair of leaves of painted boards shut in the opening between jambs of dressed stone, on steel bands, with a cover strip where they meet, a hasp and
 * padlock across it, a drop bolt down into the sill and a pull handle; the concrete sill the yard runs onto; the light over the lintel; and two hooks beside it, a rope coiled on one.
 */
function cartDoor(
  at: Frame, M: VillageMaterials, yard: number, { boards, dark, rubble, steel }: Record<'boards' | 'dark' | 'rubble' | 'steel', THREE.Material>, block: (at: Frame, w: number, h: number, d: number, x: number, y: number, z: number) => void,
  band: (at: Frame, x: number, y: number, z: number, long: number, s: number) => void,
): void {
  const half = DOOR.w / 2;
  const foot = 0.07; // the boards' foot, 3 cm over the sill
  const tall = DOOR.h - foot;
  const face = -0.16; // the boards' face
  at.add(new THREE.PlaneGeometry(DOOR.w, DOOR.h), dark, 0, DOOR.h / 2, -DEPTH.door);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const w = k % 2 ? 0.3 : JAMB;
      const sunk = k ? 0 : SUNK; // the lowest goes down into the ground
      block(at, w, 0.55 - BED + sunk, DEPTH.door + 0.01, s * (half + w / 2), (k + 0.5) * 0.55 - sunk / 2, (0.03 - DEPTH.door) / 2); // stopping short of the dark behind and the lintel's back
    }
    at.add(worldBox(0.27, DOOR.h, DEPTH.door - 0.06, TILE.u, TILE.v), rubble, s * (half + 0.145), DOOR.h / 2 - 0.02, -0.17); // the bed the jamb's stones are laid in
    const n = DOOR_PAGE.boards;
    const w = half / n;
    for (let k = 0; k < n; k++) at.add(paintedBoard(w, tall, s > 0 ? (k * 4 + 2) % n : k, foot), boards, s * (k + 0.5) * w, foot + tall / 2, face - 0.0175 - (k % 2) * 0.004);
    for (const y of [0.6, 1.75, 2.85]) band(at, s * half, y, face, 0.85, -s);
  }
  at.add(paintedBoard(0.1, tall - 0.03, 5, foot), boards, 0.02, foot + tall / 2, face + 0.012); // the cover strip
  // The hasp hinged on the left-hand leaf, over the strip to its staple on the right-hand one, the padlock hanging from the staple in front of it, and a pull handle.
  at.box(0.06, 0.07, 0.034, steel, -0.125, 1.2, face + 0.015, 0.6);
  at.box(0.27, 0.045, 0.008, steel, 0.005, 1.2, face + 0.036, 0.6);
  at.box(0.055, 0.08, 0.034, steel, 0.105, 1.2, face + 0.014, 0.6);
  at.add(new THREE.TorusGeometry(0.016, 0.005, 6, 10).rotateY(Math.PI / 2), steel, 0.105, 1.2, face + 0.046);
  const lock = new Parts();
  addPadlock(lock, { lock: M.gutter, dark }, 0.105, 1.152, face + 0.056);
  at.group.add(lock.build());
  at.box(0.03, 0.3, 0.02, steel, 0.34, 1.28, face + 0.055, 0.6);
  for (const y of [1.16, 1.4]) at.box(0.022, 0.04, 0.05, steel, 0.34, y, face + 0.026, 0.6);
  // The drop bolt on the right-hand leaf: a round bar in two keeps, its handle turned out, down into its socket in the sill.
  at.add(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 8), steel, 0.13, 0.34, face + 0.024);
  at.add(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 8).rotateZ(Math.PI / 2), steel, 0.175, 0.57, face + 0.024);
  for (const y of [0.21, 0.47]) at.box(0.07, 0.045, 0.036, steel, 0.13, y, face + 0.016, 0.6);
  // The sill: poured concrete from inside the leaves, down a short splay and out level with the yard's, scuffed where the wheels go in. The splay ends 40 cm from the wall, as
  // the concrete isn't solid: the ground under it is what you stand on, and only against the doors is it far below.
  const lip = SILL_PAGE.along - 0.33; // m out from the wall's face
  const profile = new THREE.Shape([[-0.33, yard - 0.25], [lip, yard - 0.25], [lip, yard + 0.005], [0.4, yard + 0.03], [0.1, 0.04], [-0.33, 0.04]].map(([z = NaN, y = NaN]) => new THREE.Vector2(-z, y)));
  const sill = new THREE.ExtrudeGeometry(profile, { depth: SILL_PAGE.across, bevelEnabled: false });
  sill.rotateY(Math.PI / 2).translate(-SILL_PAGE.across / 2, 0, 0);
  const pos = sill.getAttribute('position');
  const uv = sill.getAttribute('uv');
  const turned = sill.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    const z = lip - pos.getZ(i);
    const down = 0.04 - pos.getY(i); // its edges take the page's by how far down they are, so nothing on it is drawn out into stripes
    if (Math.abs(turned.getX(i)) > 0.9) uv.setXY(i, 0.5 + down / SILL_PAGE.across, z / SILL_PAGE.along); // its sides off the bare strip between the wheels
    else uv.setXY(i, pos.getX(i) / SILL_PAGE.across + 0.5, (turned.getZ(i) > 0.9 ? down : z) / SILL_PAGE.along);
  }
  at.add(sill, sillMaterial(), 0, 0, 0);
  // The light: a bulkhead over the lintel, its glass behind two bars, its conduit up into the eaves.
  const ly = 3.83;
  at.add(new THREE.CylinderGeometry(0.115, 0.125, 0.05, 16).rotateX(Math.PI / 2), steel, 0, ly, 0.02);
  const glass = at.add(new THREE.SphereGeometry(0.095, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), M.lampGlow, 0, ly, 0.04);
  glass.scale.z = 0.8;
  glass.userData.lamp = true;
  for (const turn of [0, Math.PI / 2]) at.add(new THREE.TorusGeometry(0.1, 0.006, 6, 12, Math.PI).rotateX(Math.PI / 2).rotateZ(turn), steel, 0, ly, 0.035).scale.z = 0.85;
  at.add(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 8), steel, 0, ly + 0.23, 0.016);
  // Two hooks on the jamb side: a plate, an arm out of it and a turned-up end.
  for (const x of [2.5, 2.85]) {
    at.box(0.05, 0.14, 0.012, M.gutter, x, 1.72, 0.004, 0.6);
    at.add(new THREE.TorusGeometry(0.045, 0.009, 6, 12, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI), M.gutter, x, 1.7, 0.052);
    at.add(new THREE.CylinderGeometry(0.009, 0.009, 0.04, 6), M.gutter, x, 1.718, 0.097);
  }
  // A calving rope coiled on the nearer one.
  for (const [r, z, turn] of [[0.15, 0.03, 0.1], [0.165, 0.05, -0.12], [0.14, 0.066, 0.3]] as const) at.add(new THREE.TorusGeometry(r, 0.009, 5, 18), M.weathered, 2.5 + turn * 0.05, 1.665 - r, z);
}
