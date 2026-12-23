// The orchard's two houses (#682, rebuilt by #1396): the hens' house and the pig's ark, each standing in its fenced run (farmAnimalsView.ts places
// them). Both are built facing +x (the pop-hole and the ark's doorway), standing on the ground at the group's origin, every part joined to the next:
// tests/orchardKit.test.js holds them to it (no part more than 2 cm clear of the rest, every part joined through the others to the ground).
//
//   the ark        an 8 ft by 5 ft pig ark: three curved galvanised sheets lapped along its length, from the foot of one side up over and down the
//                  other, bolted to two timber runners with their front ends cut up to be towed by, the tin's ends capped, rust at its foot and
//                  under its bolts, a boarded back and a boarded front with a low doorway, both cut to the arch inside the tin, and straw on the ground
//   the hen house  a boarded house on four short legs under a felt apex roof (boarded gables up to it, barge boards, a ridge capping), a pop-hole
//                  with its slide between runners and one cleated ramp down from its sill, a nest box on its +z end with a felt lid hinged at the
//                  wall, a clean-out door at the back, vents covered in netting under the eaves, and a galvanised feeder standing in the run
//
// All ordinary lit materials, so the day's light and the night dim them.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, corrugatedTexture } from './outbuildingProps.ts';
import { feltMaterial, plank, timberTexture } from './kits/timber.ts';
import { hexNettingMaterial, HEX_NETTING } from './kits/fencing.ts';
import { paletteMaterial } from './kits/palette.ts';
import { strawTexture } from './yardKit.ts';
import { addRustStreaks, streakMaterial } from './relicKit.ts';
import { Parts } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { materialBall, sampleRandom, texturePanel, type Kit } from './kits/catalogue.ts';
import type { Random } from '../core/saveData.ts';

/** A material from a texture of the kits, its uvs already in tiles. */
const textured = (map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ map, roughness: 0.9, ...extra });

/**
 * A piece's grain turned a quarter, for a piece that lies along the ground (a runner, a stretcher, a ledge): the bare timber's grain runs up its
 * texture, and a lying piece's long faces run across it. Its uvs swapped, so it shares its timber's material and costs no draw call of its own.
 */
function lengthwise<T extends THREE.BufferGeometry>(geo: T): T {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return geo;
}

/** Adds `geo` in `material` to `parent` as a part called `name`. */
const part = (geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, name: string): THREE.Mesh => {
  const m = new THREE.Mesh(geo, material);
  m.name = name;
  parent.add(m);
  return m;
};

/** A piece of timber `w` by `h` by `d`, its grain to scale (`tile` metres a tile), centred at `at` and turned by `rot` (radians about x, y, z). */
const timberPiece = (
  material: THREE.Material, w: number, h: number, d: number, at: readonly number[], parent: THREE.Object3D, name: string, rot: readonly number[] = [0, 0, 0], tile = 0.5,
): THREE.Mesh => {
  const m = part(plank(w, h, d, tile), material, parent, name);
  m.position.set(at[0] ?? NaN, at[1] ?? NaN, at[2] ?? NaN);
  m.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
  return m;
};

/** A flat panel `depth` thick cut to `outline` ([u, v] metres) with `holes` cut through it, lying in u-v with its depth along +w; its uvs in metres. */
function panel(outline: ReadonlyArray<readonly [number, number]>, depth: number, holes: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = []): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([u, v]) => new THREE.Vector2(u, v))));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
}

/** A rectangle as an outline: [u0, v0] to [u1, v1]. */
const rect = (u0: number, v0: number, u1: number, v1: number): Array<[number, number]> => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

/**
 * The house's meshes merged into one a material, so it is a handful of draw calls and not a hundred (#978). Every part is a lit mesh with position,
 * normal and uv, built once and never moved. The unmerged group is what the coplanar and gap tests look at (`buildHenHouse(random, false)`).
 */
function mergedByMaterial(group: THREE.Group): THREE.Group {
  group.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material | THREE.Material[], THREE.BufferGeometry[]>();
  const shadows = new Map<THREE.Material | THREE.Material[], boolean>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    g.clearGroups();
    const list = byMat.get(o.material) ?? [];
    if (!byMat.has(o.material)) byMat.set(o.material, list);
    list.push(g);
    shadows.set(o.material, o.castShadow);
  });
  const out = new THREE.Group();
  out.name = group.name;
  for (const [material, geos] of byMat) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = shadows.get(material) ?? true;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

const shadowed = (g: THREE.Group): THREE.Group => {
  g.traverse((m) => {
    if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true;
  });
  return g;
};

/** Layers pellets and mixed corn: brown pellets and gold grain lying every way, the dust between them. */
export function feedTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8a6a3c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const pellet = random() < 0.6;
      const x = random() * w;
      const y = random() * h;
      const tone = random() * 40;
      ctx.fillStyle = pellet ? `rgb(${120 + tone},${88 + tone * 0.8},${50 + tone * 0.5})` : `rgb(${196 + tone},${150 + tone},${62 + tone * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(x, y, pellet ? 2.6 : 2, pellet ? 1.5 : 1.4, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.35)'; // the light on its top
      ctx.fillRect(x - 0.8, y - 0.8, 1.2, 0.8);
    }
  });
}

let feed: THREE.MeshStandardMaterial | null = null;
/** The feed's material, one shared (the hens' feeder and the feed bucket), its texture a tile every 10 cm. Never change or dispose of it. */
export function feedMaterial(): THREE.MeshStandardMaterial {
  if (feed) return feed;
  const page = typeof document !== 'undefined';
  feed = new THREE.MeshStandardMaterial({ map: page ? feedTexture(streamFor('orchard feed')) : null, color: page ? 0xffffff : 0xa07c44, roughness: 0.95 });
  feed.name = 'feed';
  return feed;
}

let standingWater: THREE.MeshStandardMaterial | null = null;
/** Still water standing in a drinker's rim: dark, with the sky in it, a ring a few centimetres wide. One shared; never change or dispose of it. */
function waterMaterial(): THREE.MeshStandardMaterial {
  if (standingWater) return standingWater;
  standingWater = new THREE.MeshStandardMaterial({ color: 0x3a4645, roughness: 0.06, metalness: 0.1 });
  standingWater.name = 'standing water';
  return standingWater;
}

/** The hen house's sizes, metres: its body `depth` along x (the front is +x) by `width` along z, the walls' outer faces at ±depth/2, ±width/2. */
export const HEN_HOUSE = {
  depth: 1.0, width: 1.4, eaves: 1.22, ridge: 1.52, popHole: { z0: -0.45, z1: -0.17, y0: 0.47, y1: 0.77 }, rampFoot: 1.3, feeder: { x: 1.4, z: 0.55 },
  drinker: { x: 1.05, z: -1.0 },
};

/**
 * The hens' house (#1396): a boarded box on four short legs under a felt apex roof, a pop-hole with its slide and one cleated ramp, a nest box on
 * the +z end with its lid hinged at the wall, a clean-out door at the back, netted vents under the eaves, and a galvanised feeder on the ground in
 * the run. 1.0 by 1.4 m on its legs, 1.57 m high to the ridge.
 */
export function buildHenHouse(random: Random, merge = true): THREE.Group {
  const g = new THREE.Group();
  g.name = 'henHouse';
  const boards = textured(timberTexture(random, 'boards', '#857a6a')); // tongue and groove gone grey-brown in the weather
  const timber = textured(timberTexture(random, 'bare', [104, 92, 76])); // the legs, trim, ramp and battens, grey-brown
  const felt = feltMaterial();
  const galv = paletteMaterial('galvanised');
  const net = hexNettingMaterial();
  const H = HEN_HOUSE;
  const hx = H.depth / 2; // the front and back walls' outer faces
  const hz = H.width / 2; // the ends' corners
  const pitch = (H.ridge - H.eaves) / hx; // the roof's rise a metre in from the eaves
  const under = (x: number) => H.ridge - pitch * Math.abs(x); // the roof's underside over x

  // The legs and the floor they carry, with a stretcher between each pair.
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) timberPiece(timber, 0.07, 0.385, 0.07, [dx * 0.44, 0.1925, dz * 0.64], g, 'leg');
  for (const dx of [-1, 1]) lengthwise(timberPiece(timber, 0.05, 0.05, 1.21, [dx * 0.44, 0.12, 0], g, 'stretcher').geometry);
  // Inside, the only light is what comes in at the pop-hole and the vents: the walls' inner faces and the floor are the same boards in shade, so
  // the pop-hole reads as a hole into a dark house and not as more wall.
  const shade = textured(boards.map ?? timberTexture(random, 'boards', '#857a6a'), { color: 0x4c4842 });
  timberPiece(shade, 0.96, 0.04, 1.36, [0, 0.4, 0], g, 'floor');

  // The walls: front and back the whole width, the front cut for the pop-hole and both for the vents under the eaves; the ends between them up to the
  // roof, so the gables are boarded and the roof sits on them all the way along. Each is its boards outside (14 mm) and their shaded face inside (6 mm).
  const P = H.popHole;
  const vent = rect(-0.35, 1.12, 0.35, 1.18);
  const wallOutline = rect(-hz, 0.375, hz, 1.232);
  const across = (holes: Array<Array<[number, number]>>, x: number, depth: number) => panel(wallOutline, depth, holes).rotateY(-Math.PI / 2).translate(x, 0, 0);
  const popHole = [rect(P.z0, P.y0, P.z1, P.y1), vent];
  part(across(popHole, hx, 0.014), boards, g, 'front wall');
  part(across(popHole, hx - 0.014, 0.006), shade, g, 'front wall inside');
  part(across([vent], -hx + 0.014, 0.014), boards, g, 'back wall');
  part(across([vent], -hx + 0.02, 0.006), shade, g, 'back wall inside');
  const gable: Array<[number, number]> = [[-0.49, 0.37], [0.49, 0.37], [0.49, under(0.49)], [0, H.ridge], [-0.49, under(0.49)]];
  for (const s of [-1, 1]) {
    part(panel(gable, 0.014).translate(0, 0, s > 0 ? hz - 0.019 : -hz + 0.005), boards, g, 'end wall');
    part(panel(gable, 0.006).translate(0, 0, s > 0 ? hz - 0.025 : -hz + 0.019), shade, g, 'end wall inside');
  }
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    timberPiece(timber, 0.045, 0.855, 0.045, [dx * (hx + 0.0075), 0.7875, dz * (hz + 0.0075)], g, 'corner trim');
  }
  for (const side of [-1, 1]) { // the vents' netting, in the wall's thickness
    const mesh = new THREE.PlaneGeometry(0.72, 0.08).rotateY(Math.PI / 2).translate(side * (hx - 0.01), 1.15, 0);
    const uv = mesh.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 0.72) / HEX_NETTING.tileU, (uv.getY(i) * 0.08) / HEX_NETTING.tileV);
    part(mesh, net, g, 'vent netting');
  }

  // The roof: boards and felt on each slope, from the ridge to 10 cm past the walls and 4.5 cm past the gables, a felt capping strip folded over
  // the ridge, and barge boards down each gable under its edge.
  const theta = Math.atan(pitch);
  const reach = 0.6 / Math.cos(theta); // along the slope from the ridge to the eaves
  const roofZ = hz + 0.045;
  const ridge = new THREE.Vector3(0, H.ridge, 0);
  for (const side of [-1, 1]) {
    const down = new THREE.Vector3(side * Math.cos(theta), -Math.sin(theta), 0); // down the slope
    const out = new THREE.Vector3(side * Math.sin(theta), Math.cos(theta), 0); // off it
    const along = new THREE.Vector3(0, 0, -side); // along the ridge, so the felt's strips run with the eaves
    const basis = (at: THREE.Vector3) => new THREE.Matrix4().makeBasis(along, out, down).setPosition(at);
    const slab = (start: number, len: number, thick: number, w: number, lift: number, material: THREE.Material, name: string, tile: number) => {
      const at = ridge.clone().addScaledVector(down, start + len / 2).addScaledVector(out, lift + thick / 2);
      part(plank(w, thick, len, tile).applyMatrix4(basis(at)), material, g, name);
    };
    slab(0, reach, 0.018, roofZ * 2, 0, timber, 'roof boards', 0.5);
    slab(-0.004, reach + 0.016, 0.006, roofZ * 2 + 0.02, 0.017, felt, 'roof felt', 1);
    slab(-0.01, 0.1, 0.004, roofZ * 2 + 0.02, 0.023, felt, 'ridge capping', 1); // the capping strip folded over the ridge, lapping each slope 10 cm
  }
  // The barge boards, one to each gable, cut to the roof's pitch, against the gable under the roof's edge.
  const drop = 0.09 / Math.cos(theta);
  const eave = 0.58;
  const barge: Array<[number, number]> = [[-eave, under(eave) - drop], [0, H.ridge - drop], [eave, under(eave) - drop], [eave, under(eave)], [0, H.ridge], [-eave, under(eave)]];
  for (const end of [-1, 1]) part(panel(barge, 0.02).translate(0, 0, end > 0 ? hz : -hz - 0.02), timber, g, 'barge board');

  // The pop-hole: its slide raised between two runners, a sill, and one ramp down from the sill to the ground with cleats across it.
  const popZ = (P.z0 + P.z1) / 2;
  for (const z of [P.z0 - 0.015, P.z1 + 0.015]) timberPiece(timber, 0.025, 0.66, 0.03, [hx + 0.0125, 0.77, z], g, 'slide runner');
  timberPiece(boards, 0.012, 0.32, 0.32, [hx + 0.011, 0.91, popZ], g, 'pop-hole slide', [0, 0, 0], 1);
  timberPiece(timber, 0.016, 0.03, 0.06, [hx + 0.024, 0.78, popZ], g, 'slide handle');
  lengthwise(timberPiece(timber, 0.065, 0.02, 0.32, [hx + 0.0275, P.y0 - 0.015, popZ], g, 'pop-hole sill').geometry);
  const top = new THREE.Vector2(hx + 0.06, P.y0 - 0.005); // the ramp's top edge, against the sill's front
  const dir = new THREE.Vector2(H.rampFoot - top.x, -top.y).normalize();
  const up = new THREE.Vector2(-dir.y, dir.x);
  const t = 0.025; // a board thick enough to read edge-on
  const len = (top.y - t * up.y) / -dir.y + 0.005; // until its underside meets the ground, and 5 mm into it
  const phi = Math.atan2(dir.y, dir.x);
  const mid = top.clone().addScaledVector(dir, len / 2).addScaledVector(up, -t / 2);
  // built along z and turned, so its grain runs up the ramp
  part(plank(0.22, t, len).rotateY(Math.PI / 2).rotateZ(phi).translate(mid.x, mid.y, popZ), timber, g, 'ramp');
  for (let k = 0; k < 6; k++) {
    const c = top.clone().addScaledVector(dir, 0.08 + k * 0.13).addScaledVector(up, 0.005);
    lengthwise(timberPiece(timber, 0.02, 0.012, 0.2, [c.x, c.y, popZ], g, 'ramp cleat', [0, 0, phi]).geometry);
  }

  // The nest box on the +z end: a bottom, two sides cut to the lid's slope, a front, two brackets under it, and the egg flap, a felt lid hinged on the
  // wall and turned down over the front, with a turnbutton.
  const wall = hz - 0.005; // the end wall's outer face
  const nb = { x: 0.3, z: 1.0, y0: 0.45, front: 0.8, back: 0.88 };
  timberPiece(timber, nb.x * 2 - 0.036, 0.018, nb.z - wall + 0.002, [0, nb.y0 + 0.014, (nb.z + wall - 0.002) / 2], g, 'nest box bottom');
  const side: Array<[number, number]> = [[wall - 0.002, nb.y0], [nb.z, nb.y0], [nb.z, nb.front], [wall - 0.002, nb.back]];
  for (const s of [-1, 1]) part(panel(side, 0.018).rotateY(-Math.PI / 2).translate(s > 0 ? nb.x : -nb.x + 0.018, 0, 0), boards, g, 'nest box side');
  timberPiece(boards, nb.x * 2 + 0.01, nb.front - nb.y0 + 0.004, 0.022, [0, (nb.front + nb.y0 - 0.004) / 2, nb.z - 0.007], g, 'nest box front', [0, 0, 0], 1);
  for (const s of [-1, 1]) timberPiece(timber, 0.03, 0.03, 0.26, [s * 0.24, nb.y0 - 0.075, wall + 0.1], g, 'nest box bracket', [-Math.PI / 4, 0, 0]);
  const alpha = Math.atan2(nb.back - nb.front, nb.z - wall);
  const lidLen = (nb.z + 0.04 - wall) / Math.cos(alpha);
  const lidDown = new THREE.Vector3(0, -Math.sin(alpha), Math.cos(alpha));
  const lidUp = new THREE.Vector3(0, Math.cos(alpha), Math.sin(alpha));
  const hinge = new THREE.Vector3(0, nb.back + 0.003, wall);
  const lidAt = hinge.clone().addScaledVector(lidDown, lidLen / 2).addScaledVector(lidUp, 0.011);
  timberPiece(felt, nb.x * 2 + 0.06, 0.022, lidLen, [lidAt.x, lidAt.y, lidAt.z], g, 'egg flap', [alpha, 0, 0], 1);
  for (const s of [-1, 1]) {
    timberPiece(galv, 0.04, 0.06, 0.008, [s * 0.2, nb.back + 0.04, wall + 0.002], g, 'egg flap hinge leaf');
    const strap = hinge.clone().addScaledVector(lidDown, 0.08).addScaledVector(lidUp, 0.024);
    timberPiece(galv, 0.03, 0.005, 0.16, [s * 0.2, strap.y, strap.z], g, 'egg flap hinge strap', [alpha, 0, 0]);
  }
  timberPiece(timber, 0.02, 0.07, 0.014, [0, nb.front - 0.04, nb.z + 0.009], g, 'nest box turnbutton');

  // The clean-out door at the back, ledged, on two hinges, held by a turnbutton.
  const back = -hx;
  timberPiece(boards, 0.015, 0.52, 0.56, [back - 0.0065, 0.76, 0], g, 'clean-out door', [0, 0, 0], 1);
  for (const y of [0.6, 0.92]) {
    lengthwise(timberPiece(timber, 0.016, 0.07, 0.5, [back - 0.021, y, 0], g, 'door ledge').geometry);
    timberPiece(galv, 0.006, 0.03, 0.26, [back - 0.031, y, -0.13], g, 'door hinge strap');
    timberPiece(galv, 0.006, 0.07, 0.05, [back - 0.002, y, -0.305], g, 'door hinge plate');
    part(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8).translate(back - 0.016, y, -0.282), galv, g, 'door hinge knuckle');
  }
  timberPiece(timber, 0.014, 0.07, 0.02, [back - 0.006, 0.76, 0.3], g, 'door turnbutton');

  // The feeder and the drinker, standing in the run: each a galvanised can on its pan under a conical rain cover with a handle on top, the feed
  // showing round the feeder's foot and the water round the drinker's.
  const can = (x: number, z: number, height: number, name: string, round: THREE.Material) => {
    part(new THREE.CylinderGeometry(0.17, 0.16, 0.05, 20, 1, true).translate(x, 0.025, z), galv, g, `${name} pan`);
    part(new THREE.CylinderGeometry(0.16, 0.16, 0.005, 20).translate(x, 0.0025, z), galv, g, `${name} pan base`);
    part(new THREE.RingGeometry(0.108, 0.166, 20, 1).rotateX(-Math.PI / 2).translate(x, 0.035, z), round, g, `${name} ${round === water ? 'water' : 'feed'}`);
    part(new THREE.CylinderGeometry(0.11, 0.11, height, 20).translate(x, 0.02 + height / 2, z), galv, g, `${name} can`);
    part(new THREE.CylinderGeometry(0.03, 0.135, 0.07, 20).translate(x, height + 0.05, z), galv, g, `${name} rain cover`);
    part(new THREE.TorusGeometry(0.03, 0.005, 6, 12, Math.PI).translate(x, height + 0.085, z), galv, g, `${name} handle`);
  };
  const water = waterMaterial();
  can(H.feeder.x, H.feeder.z, 0.36, 'feeder', feedMaterial());
  can(H.drinker.x, H.drinker.z, 0.3, 'drinker', water);

  shadowed(g);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === net) o.castShadow = false; // the netting's shadow is too fine to see
  });
  return merge ? mergedByMaterial(g) : g;
}

/** The ark's sizes, metres: the tin `length` along x (the doorway is +x), its foot `halfSpan` out either side, rising `rise` above the `shoulder`. */
export const PIG_ARK = { length: 2.4, halfSpan: 0.756, rise: 1.0, shoulder: 0.15, foot: 0.03, door: { halfWidth: 0.28, y0: 0.12, y1: 0.75 }, board: 1.15 };

/** The arch's line, from the +z foot up over to the -z foot, `out` metres outside the tin's own: its points [z, y], their outward normals and the metres along it. */
function arch(out: number): { pts: Array<[number, number]>, normals: Array<[number, number]>, along: number[] } {
  const { halfSpan: A, rise: B, shoulder: Y0, foot } = PIG_ARK;
  const pts: Array<[number, number]> = [[A + out, foot], [A + out, Y0]];
  const normals: Array<[number, number]> = [[1, 0], [1, 0]];
  const N = 32;
  for (let k = 1; k < N; k++) {
    const t = (k * Math.PI) / N;
    const nz = Math.cos(t) / A;
    const ny = Math.sin(t) / B;
    const l = Math.hypot(nz, ny);
    pts.push([A * Math.cos(t) + (out * nz) / l, Y0 + B * Math.sin(t) + (out * ny) / l]);
    normals.push([nz / l, ny / l]);
  }
  pts.push([-A - out, Y0], [-A - out, foot]);
  normals.push([-1, 0], [-1, 0]);
  const along = [0];
  for (let i = 1; i < pts.length; i++) along.push((along[i - 1] ?? 0) + Math.hypot((pts[i]?.[0] ?? 0) - (pts[i - 1]?.[0] ?? 0), (pts[i]?.[1] ?? 0) - (pts[i - 1]?.[1] ?? 0)));
  return { pts, normals, along };
}

/** Builds a geometry from quads, each four corners in order round it with the normal at each and uvs [u, v] at each. */
class QuadBuilder {
  declare pos: number[];
  declare nor: number[];
  declare uvs: number[];
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uvs = [];
  }
  quad(c: ReadonlyArray<THREE.Vector3>, n: ReadonlyArray<THREE.Vector3>, uv: ReadonlyArray<readonly [number, number]>): void {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = c[i] ?? new THREE.Vector3();
      const q = n[i] ?? new THREE.Vector3();
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(q.x, q.y, q.z);
      this.uvs.push(uv[i]?.[0] ?? 0, uv[i]?.[1] ?? 0);
    }
  }
  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    return geo;
  }
}

/** One curved sheet of the arch from x0 to x1, `out` m outside the tin's line, its uvs in tiles of the corrugated texture (1.2 m across, 3 m down) from the nearer foot, so the rust is at both feet. */
function sheetGeometry(x0: number, x1: number, out: number): THREE.BufferGeometry {
  const { pts, normals, along } = arch(out);
  const total = along[along.length - 1] ?? 0;
  const b = new QuadBuilder();
  for (let i = 0; i + 1 < pts.length; i++) {
    const [z0 = 0, y0 = 0] = pts[i] ?? [];
    const [z1 = 0, y1 = 0] = pts[i + 1] ?? [];
    const n0 = new THREE.Vector3(0, normals[i]?.[1] ?? 0, normals[i]?.[0] ?? 0);
    const n1 = new THREE.Vector3(0, normals[i + 1]?.[1] ?? 0, normals[i + 1]?.[0] ?? 0);
    const v0 = Math.min(along[i] ?? 0, total - (along[i] ?? 0)) / 3;
    const v1 = Math.min(along[i + 1] ?? 0, total - (along[i + 1] ?? 0)) / 3;
    b.quad(
      [new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y0, z0), new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x0, y1, z1)],
      [n0, n0, n1, n1], [[x0 / 1.2, v0], [x1 / 1.2, v0], [x1 / 1.2, v1], [x0 / 1.2, v1]],
    );
  }
  return b.build();
}

/** A bar round the arch's edge, x from `xa` to `xb` and `ra` to `rb` out from the tin's line: the capping over the tin's cut end, closed at both feet. */
function capGeometry(xa: number, xb: number, ra: number, rb: number): THREE.BufferGeometry {
  const { pts, normals, along } = arch(0);
  const b = new QuadBuilder();
  const at = (i: number, x: number, r: number) => {
    const [z = 0, y = 0] = pts[i] ?? [];
    const [nz = 0, ny = 0] = normals[i] ?? [];
    return new THREE.Vector3(x, y + r * ny, z + r * nz);
  };
  const norm = (i: number, s: number) => new THREE.Vector3(0, (normals[i]?.[1] ?? 0) * s, (normals[i]?.[0] ?? 0) * s);
  const X = new THREE.Vector3(1, 0, 0);
  const nX = new THREE.Vector3(-1, 0, 0);
  for (let i = 0; i + 1 < pts.length; i++) {
    const u0 = (along[i] ?? 0) / 0.5;
    const u1 = (along[i + 1] ?? 0) / 0.5;
    const uv: Array<[number, number]> = [[u0, 0], [u0, 0.1], [u1, 0.1], [u1, 0]];
    b.quad([at(i, xa, rb), at(i, xb, rb), at(i + 1, xb, rb), at(i + 1, xa, rb)], [norm(i, 1), norm(i, 1), norm(i + 1, 1), norm(i + 1, 1)], uv); // outside
    b.quad([at(i, xb, ra), at(i, xa, ra), at(i + 1, xa, ra), at(i + 1, xb, ra)], [norm(i, -1), norm(i, -1), norm(i + 1, -1), norm(i + 1, -1)], uv); // inside
    b.quad([at(i, xb, rb), at(i, xb, ra), at(i + 1, xb, ra), at(i + 1, xb, rb)], [X, X, X, X], uv); // its outer side
    b.quad([at(i, xa, ra), at(i, xa, rb), at(i + 1, xa, rb), at(i + 1, xa, ra)], [nX, nX, nX, nX], uv); // its inner side
  }
  const down = new THREE.Vector3(0, -1, 0);
  for (const i of [0, pts.length - 1]) b.quad([at(i, xa, ra), at(i, xb, ra), at(i, xb, rb), at(i, xa, rb)], [down, down, down, down], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  return b.build();
}

/** A bed of straw `w` by `d` metres on the ground, its edges `edge` m high where they meet what holds them in, banked to the back (-x); uvs in half metres. */
function strawBed(w: number, d: number, random: Random, edge = 0.03): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, d, 22, 12).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const colours: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const inside = Math.min(1, Math.min(1 - Math.abs(x) / (w / 2), 1 - Math.abs(z) / (d / 2)) * 6); // 0 at the edge, 1 a sixth of the way in
    const pile = 0.05 * (0.5 - x / w); // banked up at the back, where the pig lies
    pos.setY(i, edge + inside * (0.015 + pile + random() * 0.035));
    uv.setXY(i, (uv.getX(i) * w) / 0.5, (uv.getY(i) * d) / 0.5);
    // Under the tin the sky reaches only through the doorway: the straw is lit there (+x, the middle) and dim at the back and under the sides.
    const open = Math.max(0, x / w + 0.5) ** 1.5 * (1 - (Math.abs(z) / (d / 2)) ** 2);
    const light = 0.24 + 0.42 * open;
    colours.push(light, light, light);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * The pig's ark (#1396), an 8 ft by 5 ft ark: three curved galvanised sheets lapped along its length on two timber runners, the tin's ends capped,
 * rust at its foot and under its bolts, a boarded back and a boarded front with a low doorway set inside the tin's edge, and straw on the ground
 * inside. 2.4 m of tin on runners 2.7 m long, 1.55 m wide, 1.16 m high.
 */
export function buildPigArk(random: Random, merge = true): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pigArk';
  const tin = textured(corrugatedTexture(random, '#868e92', 0.6, 0.85), { metalness: 0.45, roughness: 0.55, side: THREE.DoubleSide });
  const timber = textured(timberTexture(random, 'bare', [92, 76, 58])); // tanalised runners gone brown-grey
  const boards = textured(timberTexture(random, 'boards', '#7d7262'));
  const straw = textured(strawTexture(random), { roughness: 1, vertexColors: true }); // its colours the light that reaches it under the tin
  const galv = paletteMaterial('galvanised');
  const own = streamFor('pig ark'); // the straw's lie and the rust's run, so taking more of either moves nothing else
  const rust = streakMaterial(own);
  const { length: L, halfSpan: A, shoulder: Y0, door } = PIG_ARK;
  const runnerIn = A - 0.081; // the runners' inner faces

  // The runners: 150 by 75 mm, their front ends cut up to be towed by, the tin's feet bolted down their outer faces.
  const runner = panel([[-1.3, 0], [1.24, 0], [1.4, Y0], [-1.3, Y0]], 0.075);
  for (const s of [-1, 1]) part(lengthwise(runner.clone().translate(0, 0, s > 0 ? runnerIn : -A + 0.006)), timber, g, 'runner');

  // The tin: three sheets, the middle one lapped over the other two, each end capped.
  const sheets = [[-L / 2, -0.36, 0], [-0.44, 0.44, 0.007], [0.36, L / 2, 0]] as const;
  for (const [x0, x1, out] of sheets) part(sheetGeometry(x0, x1, out), tin, g, 'tin sheet');
  for (const s of [-1, 1]) part(capGeometry(s > 0 ? L / 2 - 0.035 : -L / 2 - 0.008, s > 0 ? L / 2 + 0.008 : -L / 2 + 0.035, -0.011, 0.012), galv, g, 'tin capping');
  const streaks = new Parts();
  for (const [x0, x1, out] of sheets) {
    for (const x of [x0 + (x1 - x0) * 0.25, x0 + (x1 - x0) * 0.75]) {
      for (const s of [-1, 1]) {
        const z = s * (A + out);
        part(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 8).rotateX(Math.PI / 2).translate(x, 0.09, z + s * 0.002), galv, g, 'runner bolt');
        addRustStreaks(streaks, rust, [{ x: x + (own() - 0.5) * 0.01, y: 0.085, z, normal: s > 0 ? '+z' : '-z', len: 0.04 + own() * 0.01, w: 0.025 + own() * 0.01 }]);
      }
    }
  }
  for (const [material, geos] of streaks.byMaterial) for (const geo of geos) part(geo, material, g, 'rust under a bolt');

  // The ends: boards cut to the arch 1 cm inside the tin and set 5 cm in from its capped edge, down between the runners to the ground; the front with
  // a low doorway over a board that keeps the straw in, framed with jambs and a lintel; the back closed, with two ledges across it.
  const inside = arch(-0.01).pts.slice(1, -1); // as far in as the capping reaches, so from in front the capping hides the join
  const outline: Array<[number, number]> = [[-runnerIn, 0], [runnerIn, 0], [runnerIn, Y0], ...inside, [-runnerIn, Y0]];
  const bt = PIG_ARK.board;
  part(panel(outline, 0.022, [rect(-door.halfWidth, door.y0, door.halfWidth, door.y1)]).rotateY(-Math.PI / 2).translate(bt, 0, 0), boards, g, 'front boards');
  part(panel(outline, 0.022).rotateY(-Math.PI / 2).translate(-bt + 0.022, 0, 0), boards, g, 'back boards');
  const jambTop = door.y1 + 0.05;
  for (const s of [-1, 1]) timberPiece(timber, 0.025, jambTop - door.y0, 0.06, [bt + 0.0125, (door.y0 + jambTop) / 2, s * (door.halfWidth + 0.03)], g, 'door jamb');
  lengthwise(timberPiece(timber, 0.03, 0.06, door.halfWidth * 2 + 0.12, [bt + 0.015, door.y1 + 0.03, 0], g, 'door lintel').geometry);
  for (const [y, half] of [[0.4, 0.66], [0.78, 0.55]] as const) lengthwise(timberPiece(timber, 0.03, 0.07, half * 2, [-bt - 0.015, y, 0], g, 'back ledge').geometry);

  // Straw: a bed on the ground from board to board and runner to runner, banked at the back (what the pig drags out of the door is painted on the
  // sty's ground, runGround.ts).
  part(strawBed(bt * 2 - 0.044, runnerIn * 2, own), straw, g, 'straw');

  shadowed(g);
  return merge ? mergedByMaterial(g) : g;
}

/** What the orchard kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'The orchard',
  about: 'The orchard\'s two houses, each in its fenced run: the hens\' house and the pig\'s ark, both facing +x, and the feed',
  pieces: [
    {
      name: 'buildHenHouse',
      about: 'The hens\' house: a boarded box on four short legs under a felt apex roof, pop-hole, slide and one ramp, nest box with its lid hinged at the wall, netted vents, and a feeder; facing +x, 1.0 by 1.4 m',
      takes: 'random, merge', sample: () => buildHenHouse(sampleRandom()),
    },
    {
      name: 'buildPigArk',
      about: 'The pig\'s ark: three curved galvanised sheets lapped on two timber runners, capped ends, a boarded back, a boarded front with a low doorway, straw inside; facing +x, 2.4 m long',
      takes: 'random, merge', sample: () => buildPigArk(sampleRandom()),
    },
    { name: 'feedTexture', about: 'Layers pellets and mixed corn, a tile every 10 cm', takes: 'random', sample: () => texturePanel(feedTexture(sampleRandom())) },
    { name: 'feedMaterial', about: 'The feed as one shared material: the hens\' feeder and the feed bucket', takes: 'nothing', sample: () => materialBall(feedMaterial()) },
  ],
};
