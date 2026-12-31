import * as THREE from 'three';
import { mergeStatic } from './quadGeometry.ts';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import { boltsMesh, boltRow } from '../world/kits/fixings.ts';
import { rounded, merge, mesh, keepGroup } from './detail/parts.ts';
import { paintSurface } from './detail/paintSurface.ts';
import { bayMats, boxUv } from './engineBay.ts';
import { partMark } from './partMarks.ts';
import { YAK_BODY, YAK_BED, loftTop } from './yakBody.ts';

// The Yak's two bays (#924), as on the real one: its engine is mid-mounted under the bed, so the bed is tipped to get at it, and its
// bonnet covers only the cooling. Built from the detail kit in the body's frame (+z forward, +x the passenger's side, the left).
//
// Under the bed ('bedBay', built the first time the bed tips and drawn only while it is up, as every Yak body the lane's traffic keeps ready
// would otherwise carry it; a plain block in the engine's outline stands in for it below a lowered bed, utvModel.ts): the three-cylinder diesel lying across the frame, its rocker cover with the oil filler,
// the three injectors with their pipes round from the pump on its right end, the air cleaner's canister across the front with its hose
// to the inlet, the CVT's black cover down its left end, the exhaust manifold on its back going to the silencer, the dipstick's yellow
// loop, the fuel filter and its water trap on the right rail, and mud thrown up into the frame's corners. The frame, the bed's pivots
// and its strut are the model's own (utvModel.ts), as they show from underneath with the bed down.
//
// Under the bonnet ('bonnetBay', shown while it is up): the radiator's top tank and cap behind the grille, the coolant's reserve tank on
// the left, the brake fluid's reservoir on its master cylinder on the driver's side, and a moulded storage tray in the middle.

let own: Record<'cvt' | 'heat' | 'mud' | 'clear' | 'float' | 'element' | 'tray' | 'marks', THREE.MeshStandardMaterial> | null = null;
function ownMats() {
  own ??= {
    cvt: new THREE.MeshStandardMaterial({ color: 0x18191a, roughness: 0.55 }), // the CVT's cover: black moulded plastic with a little sheen
    heat: new THREE.MeshStandardMaterial({ color: 0x6a4a36, roughness: 0.7, metalness: 0.35, map: paintSurface('steel') }), // the manifold: blued and browned by the heat
    mud: new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 1 }), // dried clods thrown up off the wheels
    clear: new THREE.MeshStandardMaterial({ color: 0xd8dcd6, roughness: 0.15, transparent: true, opacity: 0.55 }), // the water trap's bowl
    float: new THREE.MeshStandardMaterial({ color: 0xb0261c, roughness: 0.5 }), // the red float ring in it
    element: new THREE.MeshStandardMaterial({ color: 0xd9d4c4, roughness: 0.8 }), // the fuel filter's paper canister
    tray: new THREE.MeshStandardMaterial({ color: 0x5a5b5d, roughness: 0.85, map: paintSurface('grime') }), // the storage tray's black moulding, scuffed
    marks: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }), // FULL and LOW on the reserve tank
  };
  return own;
}

/** The front bay's materials, which mud never reaches (the model's `cleanMaterials`, effects/mudCoat.ts). */
export function yakBayCleanMaterials(): THREE.MeshStandardMaterial[] {
  const o = ownMats();
  return [o.tray, o.marks];
}

/** A rounded box, textured where its material has a map, at (x, y, z) in `g`. */
function boxIn(g: THREE.Object3D) {
  return (w: number, h: number, d: number, r: number, mat: THREE.MeshStandardMaterial, x: number, y: number, z: number, name?: string) => {
    const m = mesh(mat.map ? boxUv(rounded(w, h, d, r, 1)) : rounded(w, h, d, r, 1), mat, g, name); // one segment round its edges: seen only up close, in a bay
    m.position.set(x, y, z);
    return m;
  };
}

function cylIn(g: THREE.Object3D) {
  return (r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rot: 'x' | 'z' | null = null, seg = 14, name?: string) => {
    const geo = new THREE.CylinderGeometry(r, r, h, seg);
    if (rot === 'x') geo.rotateZ(Math.PI / 2);
    if (rot === 'z') geo.rotateX(Math.PI / 2);
    return mesh(geo.translate(x, y, z), mat, g, name);
  };
}

/** Where the engine sits under the bed, so the model's frame, exhaust and transaxle are placed round it. */
export const YAK_ENGINE = { front: -0.72, back: -0.92, half: 0.22, y0: 0.33, top: 0.645 };

/** The engine bay under the bed, into `root`, as one group ('bedBay'), built and shown by poseUtvBed while the bed is up. */
export function buildBedBay(root: THREE.Object3D): THREE.Group {
  const m = bayMats();
  const o = ownMats();
  const g = keepGroup('bedBay');
  root.add(g);
  const box = boxIn(g);
  const cyl = cylIn(g);
  const E = YAK_ENGINE;
  const zc = (E.front + E.back) / 2;
  const depth = E.front - E.back;

  // The engine: block, head and rocker cover lying across the frame, the sump under, three cylinders side by side.
  box(E.half * 2, 0.2, depth, 0.02, m.block, 0, 0.43, zc); // the block
  for (const x of [-0.14, 0, 0.14]) box(0.1, 0.17, 0.02, 0.008, m.block, x, 0.43, E.front + 0.004); // the bosses down its face, one a cylinder
  box(0.38, 0.07, depth - 0.02, 0.012, m.steel, 0, 0.3, zc); // the sump
  box(E.half * 2 - 0.02, 0.07, depth + 0.01, 0.012, m.block, 0, 0.565, zc); // the head
  box(0.36, 0.045, 0.14, 0.02, m.rocker, 0, 0.62, zc + 0.03, 'rockerCover'); // the rocker cover, forward on the head so the injectors stand behind it
  g.add(boltsMesh([...boltRow([-0.15, 0.643, zc - 0.02], [0.15, 0.643, zc - 0.02], 3), ...boltRow([-0.15, 0.643, zc + 0.08], [0.15, 0.643, zc + 0.08], 3)], [0, 1, 0], m.steel, { size: 0.007 }));
  cyl(0.024, 0.026, m.yellow, 0.1, 0.65, zc + 0.04, null, 14, 'oilFiller'); // the oil filler cap on the rocker cover
  partMark(g, 'thermostatHousing', -0.2, 0.58, E.front - 0.01); // the thermostat's housing on the head's front, where the top hose comes back to it (#1461)
  partMark(g, 'valveAdjusters', 0.12, 0.645, zc + 0.03); // setting the valves by hand (#1464): the adjusters under the rocker cover
  partMark(g, 'crankNut', -E.half - 0.02, 0.43, zc); // and the crank nut on the engine's end
  // The engine out and in by hand (#1465): the sump the jack goes under, the engine mounts' bolts on the block's side.
  partMark(g, 'sump', 0, 0.33, zc);
  partMark(g, 'engineMounts', E.half + 0.01, 0.4, zc);
  // The injectors along the back of the head, and their pipes from the pump on the right end (the driver's side) of the block.
  const injZ = E.back + 0.025;
  for (const x of [-0.13, 0, 0.13]) {
    cyl(0.011, 0.05, m.alloy, x, 0.62, injZ, null, 10);
    cyl(0.016, 0.012, m.steel, x, 0.605, injZ, null, 8); // its clamp
  }
  box(0.07, 0.12, 0.1, 0.012, m.alloy, -0.27, 0.47, zc - 0.02, 'injectionPump');
  partMark(g, 'throttleCable', -0.27, 0.54, zc - 0.06); // the throttle cable on the pump's lever, for the job by hand (#1466)
  const pipes = [-0.13, 0, 0.13].map((x, i) => cableGeometry([[-0.27, 0.535, zc - 0.05 + i * 0.025], [-0.25, 0.655, injZ + 0.01 + i * 0.012], [x, 0.662, injZ], [x, 0.640, injZ]], 0.0035, { sag: 0 }));
  mesh(merge(pipes), m.steel, g);
  // The inlet manifold on the head's face, and the air cleaner's canister lying across the front of the bay with its hose to it.
  box(0.34, 0.045, 0.04, 0.01, m.alloy, 0, 0.55, E.front - 0.015);
  cyl(0.055, 0.26, m.plastic, -0.25, 0.6, -0.665, 'x', 18, 'airCleaner');
  cyl(0.058, 0.03, m.plastic, -0.37, 0.6, -0.665, 'x', 18); // its end cap, held by two clips
  partMark(g, 'airFilter', -0.4, 0.6, -0.665); // the element out of its end (#1462)
  for (const s of [-1, 1]) box(0.02, 0.012, 0.03, 0.004, m.steel, -0.36, 0.6 + s * 0.055, -0.665);
  const inlet = hoseGeometry([[-0.115, 0.6, -0.665], [-0.05, 0.6, -0.69], [0, 0.565, -0.71]], 0.028, { ribbed: true, radial: 8, steps: 5 });
  mesh(inlet.hose, m.rubber, g);
  if (inlet.clamps) mesh(inlet.clamps, m.steel, g);
  // The CVT's black cover down the left end, bolted round its rim, with its cooling duct forward into the back of the seat's base, where it breathes.
  box(0.09, 0.26, 0.4, 0.035, o.cvt, 0.27, 0.44, -0.86, 'cvtCover');
  partMark(g, 'beltCover', 0.317, 0.44, -0.86); // the drive jobs by hand (#1466): its bolts round the rim, and the belt inside
  partMark(g, 'driveBelt', 0.26, 0.44, -0.86);
  const rim = [];
  for (let i = 0; i < 4; i++) rim.push([0.317, 0.33, -0.7 - i * 0.107], [0.317, 0.55, -0.7 - i * 0.107]);
  g.add(boltsMesh(rim, [1, 0, 0], m.steel, { size: 0.007 }));
  const duct = hoseGeometry([[0.27, 0.55, -0.7], [0.29, 0.6, -0.58], [0.3, 0.6, -0.42]], 0.035, { clamps: false, radial: 8, steps: 6 });
  mesh(duct.hose, o.cvt, g);
  // The exhaust manifold on the head's back, heat-stained, into the down pipe to the silencer (the model's, under the back of the bed).
  box(0.32, 0.04, 0.04, 0.01, o.heat, -0.02, 0.535, E.back - 0.02, 'exhaustManifold');
  mesh(cableGeometry([[-0.16, 0.53, E.back - 0.03], [-0.25, 0.5, -1.0], [-0.27, 0.48, -1.1]], 0.024, { sag: 0, radial: 10 }), o.heat, g);
  // The dipstick: its tube up the block's front by the CVT, and the yellow loop you pull.
  mesh(cableGeometry([[0.18, 0.45, E.front - 0.005], [0.185, 0.6, E.front - 0.02], [0.19, 0.64, E.front - 0.03]], 0.006, { sag: 0 }), m.steel, g);
  mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 14).rotateY(Math.PI / 2).translate(0.19, 0.66, E.front - 0.03), m.yellow, g, 'dipstickLoop'); // facing the side, where you pull it from
  // The fuel filter on a bracket off the right rail: its alloy head, the paper canister, the clear water trap with its red float under.
  const fx = -0.37;
  const fz = -0.8;
  box(0.07, 0.03, 0.05, 0.008, m.alloy, fx, 0.55, fz);
  cyl(0.028, 0.08, o.element, fx, 0.495, fz, null, 16, 'fuelFilter');
  cyl(0.026, 0.05, o.clear, fx, 0.43, fz, null, 16, 'waterTrap');
  cyl(0.026, 0.008, o.float, fx, 0.425, fz, null, 16);
  cyl(0.006, 0.02, m.steel, fx, 0.4, fz, null, 8); // its drain tap
  box(0.03, 0.2, 0.04, 0.006, m.steel, -0.405, 0.46, fz - 0.035); // the bracket down to the rail
  mesh(merge([
    cableGeometry([[fx + 0.03, 0.555, fz], [-0.31, 0.56, -0.81], [-0.27, 0.53, zc - 0.02]], 0.005, { sag: 0.01 }),
    cableGeometry([[fx - 0.02, 0.555, fz + 0.02], [-0.4, 0.5, -0.7], [-0.41, 0.4, -0.64]], 0.005, { sag: 0.01 }), // from the tank, along the rail
  ]), m.rubber, g);
  // Mud thrown up off the wheels, dried in the corners: where the rails meet the cross members, on the CVT's foot and the sump's lip.
  const clods: THREE.BufferGeometry[] = [];
  const clod = (x: number, y: number, z: number, r: number, sx = 1.6, sy = 0.5) => clods.push(new THREE.IcosahedronGeometry(r, 0).scale(sx, sy, sx).translate(x, y, z));
  for (const s of [-1, 1]) {
    clod(s * 0.4, 0.39, -0.64, 0.03);
    clod(s * 0.43, 0.39, -1.1, 0.025, 2.4);
  }
  clod(0.27, 0.315, -0.95, 0.025, 2);
  clod(0.1, 0.27, E.back + 0.02, 0.02, 2.2);
  clod(-0.33, 0.39, -0.64, 0.02);
  mesh(merge(clods), o.mud, g);
  mergeStatic(g);
  return g;
}

/** The bay under the Yak's bonnet, into `root`, as one group ('bonnetBay') hidden while the bonnet is shut (poseBonnet shows it). */
export function buildBonnetBay(root: THREE.Object3D): THREE.Group {
  const m = bayMats();
  const o = ownMats();
  const g = keepGroup('bonnetBay');
  g.visible = false;
  root.add(g);
  const box = boxIn(g);
  const cyl = cylIn(g);
  const top = (x: number, z: number) => loftTop(YAK_BODY, x, z, 4); // the body's top under the bonnet, which everything stands on

  // The radiator behind the grille: its core's top edge and fins, the top tank across it and the filler neck with its cap.
  const rz = 1.3;
  const ry = top(0, rz);
  box(0.52, 0.06, 0.05, 0.006, m.core, 0, ry + 0.01, rz);
  const fins = [];
  for (let i = 0; i < 16; i++) fins.push(new THREE.BoxGeometry(0.005, 0.05, 0.058).translate(-0.24 + i * 0.032, ry + 0.012, rz));
  mesh(merge(fins), m.fin, g);
  box(0.54, 0.03, 0.07, 0.01, m.tank, 0, ry + 0.045, rz, 'radiatorTank');
  cyl(0.02, 0.018, m.tank, 0.14, ry + 0.066, rz, null, 14);
  cyl(0.028, 0.01, m.alloy, 0.14, ry + 0.079, rz, null, 16, 'radiatorCap'); // its top just under the shut bonnet's skin
  for (const s of [-1, 1]) box(0.012, 0.008, 0.016, 0.003, m.alloy, 0.14 + s * 0.032, ry + 0.079, rz); // the cap's ears
  // The top hose from the tank's right end back into the body, to the engine under the bed.
  const tz = top(-0.26, 1.12);
  const topHose = hoseGeometry([[-0.22, ry + 0.05, rz - 0.03], [-0.25, ry + 0.06, 1.2], [-0.27, tz - 0.04, 1.1]], 0.02); // down through the grommet into the body
  partMark(g, 'hoseClip', -0.22, ry + 0.05, rz - 0.03); // its clip on the tank (#1461)
  mesh(topHose.hose, m.rubber, g);
  if (topHose.clamps) mesh(topHose.clamps, m.steel, g);
  mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.014, 14).rotateX(0.32).translate(-0.266, tz + 0.004, 1.118), m.rubber, g); // the grommet it goes through, on the tub's slope

  // The coolant's reserve tank on the left: yellowed translucent plastic with FULL and LOW on its face, its cap and the overflow hose.
  const cx = 0.3;
  const cz = 1.12;
  const cy = top(cx, cz);
  box(0.08, 0.085, 0.12, 0.015, m.cream, cx, cy + 0.0425, cz, 'reserveTank');
  for (const y of [0.03, 0.065]) box(0.006, 0.004, 0.05, 0.001, o.marks, cx - 0.0415, cy + y, cz); // LOW and FULL, on its face to the middle
  cyl(0.018, 0.012, m.plastic, cx, cy + 0.09, cz + 0.03, null, 12, 'reserveCap');
  mesh(cableGeometry([[cx, cy + 0.093, cz + 0.03], [0.24, ry + 0.1, 1.24], [0.16, ry + 0.07, rz - 0.01]], 0.005, { sag: 0.02 }), m.rubber, g);
  box(0.1, 0.012, 0.13, 0.004, m.steel, cx, cy + 0.003, cz); // the bracket it stands in

  // The brake fluid on the driver's side by the dash: the master cylinder, its small reservoir with the black cap and the pipe away.
  const bx = -0.3;
  const bz = 0.84; // forward of the hinge's swing, so the bonnet's back edge clears it as it lifts
  const by = top(bx, bz);
  box(0.06, 0.04, 0.11, 0.008, m.alloy, bx, by + 0.018, bz, 'masterCylinder');
  box(0.05, 0.055, 0.05, 0.01, m.cream, bx, by + 0.065, bz + 0.01, 'brakeFluid');
  cyl(0.017, 0.012, m.plastic, bx, by + 0.098, bz + 0.01, null, 12);
  mesh(cableGeometry([[bx + 0.03, by + 0.02, bz + 0.05], [bx + 0.06, by + 0.015, bz + 0.1], [bx + 0.07, by - 0.06, bz + 0.13]], 0.004, { sag: 0 }), m.steel, g); // down into the body, to the wheels

  // The storage tray in the middle: a black moulded tub standing on the body, its lip round the top and a drain in its floor.
  const sx = 0.04;
  const sz = 0.9;
  const sy = top(sx, sz);
  const w = 0.4;
  const d = 0.36;
  box(w, 0.012, d, 0.004, o.tray, sx, sy + 0.004, sz, 'storageTray');
  for (const s of [-1, 1]) {
    box(0.014, 0.05, d, 0.004, o.tray, sx + s * (w / 2 - 0.007), sy + 0.03, sz);
    box(w, 0.05, 0.014, 0.004, o.tray, sx, sy + 0.03, sz + s * (d / 2 - 0.007));
  }
  cyl(0.012, 0.004, m.rubber, sx + 0.1, sy + 0.011, sz - 0.1, null, 10); // its drain plug
  // The loom along the left to the lamps, clipped to the body.
  mesh(cableGeometry([[0.37, top(0.37, 0.76) + 0.004, 0.76], [0.36, top(0.36, 1.0) + 0.004, 1.0], [0.33, top(0.33, 1.27) + 0.004, 1.27]], 0.006, { sag: 0 }), m.plastic, g);
  mergeStatic(g);
  return g;
}

/** The strut's top on the bed's underside, in the bed's frame, and its foot on the left rail, in the body's: set by the model. */
const STRUT_FOOT = new THREE.Vector3(0.36, 0.4, -1.3);
const STRUT_TOP = new THREE.Vector3(0.36, YAK_BED.floorY - 0.035, -0.9); // as the body's, the bed down
/** How long the strut's body is: its rod is in it almost to the end with the bed down (0.51 m apart) and out about as far again with it up (0.85 m). */
export const STRUT_BODY = 0.46;

/**
 * The bed's pivots on the frame and the gas strut that holds it up, into `root` and the bed: the strut is a group ('bedStrut') from its foot
 * on the left rail, its body a fixed length and its rod drawn to the bed's underside (poseBedStrut).
 */
export function buildBedPivots(
  root: THREE.Object3D,
  bed: THREE.Object3D,
  { mats, yc, zc }: { mats: { frame: THREE.Material }; yc: (y: number) => number; zc: (z: number) => number },
): THREE.Group {
  const m = bayMats();
  const H = YAK_BED.hinge;
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    parts.push(rounded(0.02, H.y - 0.33, 0.08, 0.005).translate(s * 0.4, (H.y + 0.33) / 2, H.z + 0.04)); // the pivot plate up off the rail's end
    parts.push(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 10).rotateZ(Math.PI / 2).translate(s * 0.4, H.y, H.z)); // the pin
  }
  parts.push(rounded(0.06, 0.04, 0.06, 0.008).translate(STRUT_FOOT.x + 0.03, STRUT_FOOT.y - 0.015, STRUT_FOOT.z)); // the strut's foot bracket on the rail
  mesh(merge(parts), mats.frame, root);
  // On the bed: a lug down to each pin, and the strut's top bracket under the floor.
  const lugs = [];
  for (const s of [-1, 1]) lugs.push(rounded(0.016, 0.06, 0.05, 0.004).translate(s * 0.37, yc(H.y + 0.02), zc(H.z + 0.01)));
  lugs.push(rounded(0.05, 0.03, 0.05, 0.006).translate(STRUT_TOP.x, yc(STRUT_TOP.y + 0.012), zc(STRUT_TOP.z)));
  mesh(merge(lugs), mats.frame, bed);
  bed.userData.strutTop = [STRUT_TOP.x, yc(STRUT_TOP.y), zc(STRUT_TOP.z)];
  const strut = keepGroup('bedStrut');
  strut.position.copy(STRUT_FOOT);
  mesh(new THREE.CylinderGeometry(0.02, 0.02, STRUT_BODY, 12).rotateX(Math.PI / 2).translate(0, 0, STRUT_BODY / 2), m.steel, strut, 'strutBody');
  const rod = keepGroup('strutRod');
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), m.alloy, rod);
  strut.add(rod);
  root.add(strut);
  return strut;
}

const _top = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
/** Points the strut from its foot at its top on the bed as the bed tips, the rod drawn out to reach it. */
export function poseBedStrut(model: THREE.Object3D): void {
  const strut = model.getObjectByName('bedStrut');
  const bed = model.getObjectByName('bed');
  if (!strut || !bed?.userData.strutTop) return;
  _top.fromArray(bed.userData.strutTop).applyQuaternion(bed.quaternion).add(bed.position).sub(strut.position);
  const len = _top.length();
  strut.quaternion.setFromUnitVectors(_z, _top.normalize());
  const rod = strut.getObjectByName('strutRod');
  // buildBedPivots always gives the strut its rod; the JavaScript threw here without one, and this throws the same, naming it.
  if (!rod) throw new TypeError('the bed strut has no rod');
  rod.scale.z = len;
}
