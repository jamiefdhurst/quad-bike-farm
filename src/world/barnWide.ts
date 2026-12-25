// The new barn's shell (#818): one building with its one pair of doors in the long south wall, drawn in the barn's own frame (barnBuild.ts hands over the
// helpers it draws with). The doors' wall is an eaves wall: the roof's ridge runs along it, 26 m of tin on steel portal frames, with the board gables at the
// two ends. Walls are cut from one board texture each, so the boards run on across the doors' opening instead of starting again over it.

import * as THREE from 'three';
import { localWallBoxes } from './barn.ts';
import { tinTexture } from './barnTextures.ts';
import { concreteTexture } from './kits/concrete.ts';
import { buildWideTrim, type Roof } from './barnTrim.ts';
import type { BarnShape, BarnLayout } from './barn.ts';
import type { FixedBox } from './buildContext.ts';


/** Where something drawn in the barn is put (barnBuild.ts `add`): at (x, y, z) in its group, casting and taking shadows unless told not to. */
export type BarnAdd = <T extends THREE.Object3D>(mesh: T, x: number, y: number, z: number, opts?: { cast?: boolean, receive?: boolean }) => T;

/** What barnBuild.ts hands the shell to draw with: see `buildWideShell`. */
export interface WideShellContext {
  shape: BarnShape;
  layout: BarnLayout;
  floorY: number;
  random: () => number;
  group: THREE.Group;
  add: BarnAdd;
  box: (sx: number, sy: number, sz: number, mat: THREE.Material) => THREE.Mesh;
  fixedBox: FixedBox;
  boards: (repeat: number[]) => THREE.Texture;
  white: THREE.Material;
  timber: THREE.Material;
  steel: THREE.Material;
}

/** Where the portal frames stand along the barn, every 3.25 m from its west end (barn coordinates): the strip lights hang between them (barnBuild.ts). */
export function barnFrameZs(outer: { minZ: number, maxZ: number }): number[] {
  const zs: number[] = [];
  for (let z = outer.minZ + 3.25; z < outer.maxZ - 1; z += 3.25) zs.push(z);
  return zs;
}

/**
 * The portal frames' steel columns, one against each long wall at every frame (barn coordinates, each a box of half-sizes `hx` and `hz`), but none in the
 * doorway, where the doors' header carries the frame (one at a jamb stays) (#1389). What stands by a wall keeps clear of these (the bales, #1410).
 */
export function barnColumns(shape: Pick<BarnShape, 'x' | 'outer' | 'wall' | 'door'>): Array<{ x: number, z: number, hx: number, hz: number }> {
  const inX = shape.outer.maxX - shape.wall - shape.x; // the long walls' inside faces from the middle
  const columns: Array<{ x: number, z: number, hx: number, hz: number }> = [];
  for (const z of barnFrameZs(shape.outer)) {
    for (const sx of [-1, 1]) {
      if (sx > 0 && z > shape.door.minZ + 0.3 && z < shape.door.maxZ - 0.3) continue;
      columns.push({ x: shape.x + sx * (inX - 0.14), z, hx: 0.13, hz: 0.08 });
    }
  }
  return columns;
}

/** Each side wall's two windows, 1.2 m by 0.9 m: [along the wall from its middle, the height of their middle over the floor]. */
export const GABLE_WINDOWS: Array<[number, number]> = [[-3.6, 2.7], [3.6, 2.7]];

/** m: how far a window's timber surround inside reaches from the window's middle, its cill the widest and lowest of it: what hangs on that wall keeps clear of it. */
export const WINDOW_FRAME = { halfWidth: 0.7, up: 0.53, down: 0.51 };

/** The roof's numbers from the shape: the slope's angle, the eaves' height and distance out from the middle (the overhang included) and the slope's length. */
export function roofOf(shape: Pick<BarnShape, 'ridge' | 'wallHeight' | 'outer'>, overhang = 0.35): Roof {
  const rise = shape.ridge - shape.wallHeight;
  const half = (shape.outer.maxX - shape.outer.minX) / 2;
  const slope = Math.atan2(rise, half);
  const eaveX = half + overhang;
  const eaveY = shape.wallHeight - overhang * Math.tan(slope);
  return { rise, half, slope, eaveX, eaveY, overhang, slopeLen: Math.hypot(eaveX, shape.ridge - eaveY) };
}

/**
 * Draws walls, roof, frames, doors and trim into `group`, with the walls' colliders. `c` is what barnBuild.ts has: the `shape` and `layout`, `floorY`, `random`,
 * the `group` and its `add` and `box` helpers, `fixedBox`, the `boards` texture maker and the `white`, `timber` and `steel` materials.
 * Returns the roof's numbers and where the lamps hang.
 */
export function buildWideShell(c: WideShellContext): { roof: Roof, frameZs: number[] } {
  const { shape, layout, floorY, random, group, add, box, fixedBox, boards, white, timber, steel } = c;
  const { outer, wall, wallHeight, ridge, door } = shape;
  const sizeX = outer.maxX - outer.minX; // the depth, the roof's span
  const sizeZ = outer.maxZ - outer.minZ; // the doors' wall's length, the roof's length
  const roof = roofOf(shape);
  const boardMat = (side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ map: boards([1 / 2.4, 1 / 2.4]), roughness: 0.85, side });
  const dw = (door.maxZ - door.minZ) / 2;

  // Walls as one extruded outline each, so the boards run on across the whole face (the extrusion's UVs are its own metres). The shape is drawn as (u along the wall, v up).
  const wallMesh = (points: number[][], depth: number, material: THREE.Material = boardMat(), holes: number[][] = []): THREE.Mesh => {
    const s = new THREE.Shape();
    points.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v)));
    s.closePath();
    for (const [cu, cv, w, h] of holes) {
      const hole = new THREE.Path();
      hole.moveTo(cu - w / 2, cv - h / 2);
      hole.lineTo(cu + w / 2, cv - h / 2);
      hole.lineTo(cu + w / 2, cv + h / 2);
      hole.lineTo(cu - w / 2, cv + h / 2);
      s.holes.push(hole);
    }
    return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), material);
  };
  const hz = sizeZ / 2 - wall; // the back and doors' walls run between the side walls
  // The doors' wall, with the doorway cut from its foot.
  const front = add(wallMesh([[-hz, 0], [-dw, 0], [-dw, door.height], [dw, door.height], [dw, 0], [hz, 0], [hz, wallHeight], [-hz, wallHeight]], wall), outer.maxX, floorY, shape.z);
  front.rotation.y = -Math.PI / 2;
  const back = add(wallMesh([[-hz, 0], [hz, 0], [hz, wallHeight], [-hz, wallHeight]], wall), outer.minX + wall, floorY, shape.z);
  back.rotation.y = -Math.PI / 2;
  // The side walls, each with its gable up to the ridge.
  const windows = GABLE_WINDOWS;
  const glass = new THREE.MeshStandardMaterial({ color: 0xa9c0c4, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.35 });
  for (const side of [-1, 1]) {
    const gable = wallMesh([[-sizeX / 2, 0], [sizeX / 2, 0], [sizeX / 2, wallHeight], [0, ridge], [-sizeX / 2, wallHeight]], wall, boardMat(THREE.DoubleSide), windows.map(([u, v]) => [u, v, 1.2, 0.9]));
    const zIn = side < 0 ? outer.minZ : outer.maxZ - wall; // the wall's z from its inside face to its outside face is wall thick
    add(gable, shape.x, floorY, zIn);
    const zOut = side < 0 ? outer.minZ : outer.maxZ; // the outer face
    const out = side; // which way the outside is
    for (const [u, v] of windows) {
      const x = shape.x + u;
      const y = floorY + v;
      // The frame on the outside: head, cill and two jambs standing 3 cm proud of the boards, a cill that overhangs them, a pane in the middle of the wall and a glazing bar each way.
      add(box(1.38, 0.08, 0.06, white), x, y + 0.5, zOut + out * 0.02, { cast: false }); // (every part a centimetre clear of the opening's edges, which are faces of the boards' own)
      add(box(1.38, 0.07, 0.14, white), x, y - 0.5, zOut + out * 0.05, { cast: false });
      for (const sx of [-1, 1]) add(box(0.09, 0.92, 0.06, white), x + sx * 0.655, y, zOut + out * 0.02, { cast: false });
      add(box(1.2, 0.9, 0.012, glass), x, y, zOut - out * wall / 2, { cast: false });
      add(box(1.2, 0.035, 0.03, white), x, y, zOut - out * wall / 2 + out * 0.012, { cast: false });
      add(box(0.035, 0.9, 0.03, white), x, y, zOut - out * wall / 2 + out * 0.012 - out * 0.02, { cast: false });
      // And inside, a timber surround.
      const zi = zOut - out * wall;
      add(box(1.34, 0.06, 0.05, timber), x, y + WINDOW_FRAME.up - 0.03, zi - out * 0.02, { cast: false });
      add(box(WINDOW_FRAME.halfWidth * 2, 0.05, 0.12, timber), x, y - WINDOW_FRAME.down + 0.025, zi - out * 0.05, { cast: false });
      for (const sx of [-1, 1]) add(box(0.07, 0.92, 0.07, timber), x + sx * 0.645, y, zi - out * 0.03, { cast: false });
    }
    // A louvred vent in the apex: a frame and slats, so the gable is not plain boards up to the ridge.
    const vx = shape.x;
    const vy = floorY + wallHeight + 1.6;
    add(box(1.0, 0.7, 0.05, white), vx, vy, zOut + out * 0.02, { cast: false });
    for (let i = 0; i < 5; i++) {
      const slat = box(0.84, 0.05, 0.1, timber);
      slat.rotation.x = out * 0.5;
      add(slat, vx, vy - 0.24 + i * 0.12, zOut + out * 0.07, { cast: false });
    }
  }
  for (const w of localWallBoxes(layout)) fixedBox(w.x, floorY + wallHeight / 2, w.z, w.hx, wallHeight / 2, w.hz);

  // A concrete plinth round the foot of the boards, standing 3 cm proud, and white corner posts.
  const plinthMat = new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'floor', { repeat: [sizeZ / 3, 1] }), roughness: 0.95 });
  const plinthH = 0.35;
  for (const side of [-1, 1]) {
    const len = (sizeZ - 0.4) / 2 - dw;
    add(box(0.06, plinthH + 0.03, len, plinthMat), outer.maxX + 0.01, floorY + plinthH / 2 - 0.015, shape.z + side * (dw + len / 2 + 0.05), { cast: false }); // either side of the doorway
  }
  add(box(0.06, plinthH + 0.03, sizeZ - 0.4, plinthMat), outer.minX - 0.01, floorY + plinthH / 2 - 0.015, shape.z, { cast: false }); // (sunk 3 cm, so its foot is not in the walls' plane)
  for (const side of [-1, 1]) add(box(sizeX - 0.4, plinthH + 0.03, 0.06, plinthMat), shape.x, floorY + plinthH / 2 - 0.015, side < 0 ? outer.minZ - 0.01 : outer.maxZ + 0.01, { cast: false });
  for (const [cx, cz] of [[outer.minX, outer.minZ], [outer.minX, outer.maxZ], [outer.maxX, outer.minZ], [outer.maxX, outer.maxZ]]) add(box(0.34, wallHeight + 0.05, 0.34, white), cx, floorY + wallHeight / 2, cz);

  // The doorway: a white frame at each side and a header over it, with the end wall above it up to the eaves.
  for (const side of [-1, 1]) {
    add(box(wall + 0.2, door.height + 0.1, 0.24, white), door.x - wall / 2, floorY + (door.height + 0.1) / 2 - 0.05, shape.z + side * (dw + 0.08)); // sunk 5 cm into the floor
  }
  add(box(wall + 0.22, 0.32, dw * 2 + 0.56, white), door.x - wall / 2, floorY + door.height + 0.12, shape.z); // 4 cm lower than the wall's own lintel
  // A hood over the doors on timber brackets, and the steel rail the leaves hang from along the outside of the wall.
  const hood = box(0.7, 0.05, dw * 2 + 3.4, timber);
  hood.rotation.z = 0.3;
  add(hood, door.x + 0.38, floorY + door.height + 0.75, shape.z, { cast: false });
  for (let i = -3; i <= 3; i++) add(box(0.05, 0.5, 0.06, timber), door.x + 0.12, floorY + door.height + 0.52, shape.z + i * ((dw * 2 + 3) / 6), { cast: false });
  add(box(0.06, 0.1, dw * 2 + 3.2, steel), door.x + 0.22, floorY + door.height + 0.12, shape.z, { cast: false });

  // The big doors, slid right back on the rail along the outside of the wall, one leaf each side.
  const panelW = dw + 0.3;
  const leafMat = new THREE.MeshStandardMaterial({ map: boards([panelW / 2.4, door.height / 2.4]), roughness: 0.85 });
  for (const side of [-1, 1]) {
    const z = shape.z + side * (dw + panelW / 2 - 0.1);
    const leaf = new THREE.Group();
    leaf.add(box(0.06, door.height - 0.1, panelW, leafMat));
    // White battens stacked proud of the boards, each layer at least 2 cm clear of the last: boards, then frame bars, then each brace.
    for (const s of [-1, 1]) {
      const brace = box(0.07, 0.14, Math.hypot(panelW, door.height - 0.4), white);
      brace.rotation.x = s * Math.atan2(door.height - 0.4, panelW);
      brace.position.x = s < 0 ? 0.055 : 0.075;
      leaf.add(brace);
    }
    for (const dy of [0, 1, -1]) {
      const bar = box(0.07, 0.14, panelW + 0.06, white);
      bar.position.set(0.025, dy * (door.height / 2 - 0.15), 0);
      leaf.add(bar);
    }
    // The hangers: two wheeled brackets from the leaf's top bar up to the rail.
    for (const dz of [-1, 1]) {
      const hanger = box(0.05, 0.2, 0.05, steel);
      hanger.position.set(-0.1, door.height / 2 + 0.02, dz * panelW * 0.35);
      leaf.add(hanger);
    }
    leaf.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = o.material !== white && o.material !== steel;
    });
    leaf.position.set(door.x + 0.25, floorY + door.height / 2 + 0.05, z);
    group.add(leaf);
  }

  // Portal frames: a steel column against each side of the barn and a pair of rafters up to the ridge, every 3.25 m along it, with a tie rod across and a purlin line along each slope.
  const frameZs = barnFrameZs(outer);
  const columns = barnColumns(shape);
  const inX = outer.maxX - wall - shape.x; // the long walls' inside faces from the middle (`outer` has the anchor in it: added twice, the columns stood in the middle, #1389)
  const rafterLen = Math.hypot(roof.half, roof.rise);
  for (const z of frameZs) {
    for (const sx of [-1, 1]) {
      const column = columns.find((c) => c.z === z && Math.sign(c.x - shape.x) === sx); // none in the doorway (barnColumns)
      if (column) add(box(column.hx * 2, wallHeight - 0.1, column.hz * 2, steel), column.x, floorY + (wallHeight - 0.1) / 2, z, { cast: false });
      // The rafter: a steel I-beam 22 cm deep, its flanges 12 cm wide on one side and 14 on the other, so their faces at the ridge are not in one plane.
      const flange = sx < 0 ? 0.12 : 0.14;
      const a = -sx * roof.slope;
      const rx = shape.x + sx * (roof.half / 2);
      const ry = floorY + wallHeight + roof.rise / 2 - 0.1;
      for (const [d, h, w, len] of [[-0.1025, 0.015, flange, rafterLen], [0.1025, 0.015, flange, rafterLen], [0, 0.192, flange < 0.13 ? 0.007 : 0.016, rafterLen - 0.01]]) {
        const part = box(len, h, w, steel);
        part.rotation.z = a;
        add(part, rx - Math.sin(a) * d, ry + Math.cos(a) * d, z, { cast: false }); // stepped along the rafter's own up
      }
      add(box(0.3, 0.3, 0.14, steel), shape.x + sx * (inX - 0.2), floorY + wallHeight - 0.35, z, { cast: false }); // the haunch where they meet
    }
    // The tie across the frame: a steel I-beam, 20 cm deep with 15 cm flanges, its ends in the haunches.
    const tieLen = sizeX - wall * 2 - 0.3;
    const tieY = floorY + wallHeight - 0.5;
    for (const dy of [-0.0925, 0.0925]) add(box(tieLen, 0.015, 0.15, steel), shape.x, tieY + dy, z, { cast: false }); // the flanges
    add(box(tieLen - 0.01, 0.172, 0.009, steel), shape.x, tieY, z, { cast: false }); // the web
  }
  for (const sx of [-1, 1]) {
    for (const t of [0.35, 0.68]) {
      const x = shape.x + sx * roof.half * (1 - t);
      add(box(0.1, 0.14, sizeZ - wall * 2, timber), x, floorY + wallHeight + roof.rise * t - 0.02, shape.z, { cast: false });
    }
    add(box(0.14, 0.16, sizeZ - wall * 2, timber), shape.x + sx * (inX - 0.04), floorY + wallHeight - 0.08, shape.z, { cast: false }); // the wall plate
  }
  add(box(0.18, 0.2, sizeZ - wall * 2, timber), shape.x, floorY + ridge - 0.14, shape.z, { cast: false });

  // The roof: two tin slopes with an overhang, and a ridge cap. The sheets run eave to ridge, so the ribs run across the panel's length.
  const tinMap = tinTexture(random, [(sizeZ + 0.8) / 2, roof.slopeLen / 2]);
  const tin = new THREE.MeshStandardMaterial({ map: tinMap, roughness: 0.55, metalness: 0.5 });
  for (const side of [-1, 1]) {
    const panel = box(sizeZ + 0.8, 0.07, roof.slopeLen, tin);
    panel.rotation.set(0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    const holder = new THREE.Group();
    holder.add(panel);
    holder.rotation.z = -side * roof.slope;
    holder.position.set(shape.x + side * roof.eaveX / 2, floorY + (roof.eaveY + ridge) / 2 + 0.04, shape.z);
    holder.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
    });
    group.add(holder);
  }
  add(box(0.35, 0.1, sizeZ + 0.8, steel), shape.x, floorY + ridge + 0.07, shape.z, { cast: false });
  // A row of roof lights in the north slope (the one away from the doors, so the yard sees only tin), translucent sheets between the ribs.
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xd9e4d8, roughness: 0.4, transparent: true, opacity: 0.8 });
  for (let i = -2; i <= 2; i++) {
    const pane = box(1.7, 0.03, 1.1, lightMat);
    pane.rotation.set(0, Math.PI / 2, 0);
    const holder = new THREE.Group();
    holder.add(pane);
    holder.rotation.z = roof.slope;
    holder.position.set(shape.x - roof.eaveX * 0.45, floorY + ridge - (ridge - roof.eaveY) * 0.45 + 0.1, shape.z + i * 4.2);
    group.add(holder);
  }

  group.add(buildWideTrim({ shape, floorY, roof, random }));
  return { roof, frameZs };
}
