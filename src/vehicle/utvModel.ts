import { part } from './part.ts';
import * as THREE from 'three';
import { markBattery } from './partMarks.ts';
import { buildDash } from './dash.ts';
import { addHeadlightBeams, addTailLights, addSignalLamps } from './quadModel.ts';
import { mergeStatic, rod } from './quadGeometry.ts';
import { beltShown, buildBuckledBelt, webbingMaterial } from './detail/belts.ts';
import { buildBedBay, buildBedPivots, poseBedStrut, yakBayCleanMaterials } from './yakBay.ts';
import { bayMaterials } from './engineBay.ts';
import { addYakPanels, type YakMats } from './yakPanels.ts';
import { addYakCab, addYakDoors, addYakSeat, addYakStickers, addYakTail, yakSheet } from './yakCab.ts';
import { addYakColumn, addYakDash, addYakHandbrake, addYakPedals, type Icon, type IconKind } from './yakControls.ts';
import { addYakWires, addYakBed, addYakGate, GATE_HINGE_Y, poseYakWires } from './yakBedModel.ts';
import { addYakChassis, buildYakSpin } from './yakChassis.ts';
import { addFloorMarks } from './footMarks.ts';
import type { KitFit } from './kitFit.ts';
import { YAK_WHEELS, YAK_BED, YAK_DOOR, YAK_FEET, YAK_FLOOR } from './yakBody.ts';

// The farm UTV (TODO 99): the Ridgeback Yak 4010, a side-by-side (yakBody.ts has the numbers, yakPanels.ts, yakCab.ts, yakControls.ts, yakBedModel.ts and yakChassis.ts its parts),
// procedural like the quads and the tractor. A diesel, with a bench seat for
// three under a roll cage and flat roof, a windscreen, a mesh behind the seat and door nets that swing out, a steering wheel on the right (it's British), a pedal pair on the floor, a plate in the dash with the
// forward and reverse lever, the 4WD and diff lock knobs, the light switch and the bed's tipper, and a steel tipping bed behind the seat with a drop-down tailgate. Same named parts as a quad's model so Quad
// drives it unchanged (see quadModel.ts), plus the ones only it has:
//
//   quad
//   ├── body                       rocked by vibration
//   │   └── bodyRoot               ground-referenced: y = 0 is the ground at rest, so it sits at UTV_GROUND_OFFSET in the chassis
//   │       ├── bonnet, fenders, dash panel, floor, bench seat (seatLeft, seatMid anchors), roll cage, roof, exhaust
//   │       ├── dash                       the digital cluster, on the dash panel in front of the driver, not turning with the wheel
//   │       ├── driveLever, driveSwitchRocker, diffLockButton, lightRocker, tipLever    the plate in the dash (poseUtvControls, poseUtvBed)
//   │       ├── steeringColumn > handlebars    the wheel; turns about the column's axis (and holds riderHands, gripLeft, gripRight)
//   │       ├── bed                        hinged at the back: tips up (rotation.x negative). Holds bedSeat and the tailgate
//   │       │   └── tailgate               hinged at its bottom edge: 0 shut, -pi/2 lying flat
//   │       └── riderAnchor, cameraAnchor  the driver's hips and eyes
//   └── wheel_fl / wheel_fr / wheel_rl / wheel_rr   (each with a 'spin' child)
//
// +Z is forward and +X is the driver's left (the driver sits on the right, at -X).

export const UTV_GROUND_OFFSET = -0.6; // chassis origin to the ground at rest, metres
const R = YAK_WHEELS.radius; // 25 inch tyres
const REST = 0.2; // suspension rest length: matches the spec's suspensionRestLength

const wheelY = R + REST + UTV_GROUND_OFFSET; // where each wheel's suspension mount sits in the chassis frame

/** Where the wheels, their mounts and the bodywork box are, for QuadPhysics. */
export const UTV_LAYOUT = {
  spawnSag: 0.14, // how far the springs sink under its weight when it first lands, measured: it starts already sunk
  wheels: [
    { name: 'wheel_fl', x: YAK_WHEELS.x, z: YAK_WHEELS.z, front: true, radius: R, y: wheelY },
    { name: 'wheel_fr', x: -YAK_WHEELS.x, z: YAK_WHEELS.z, front: true, radius: R, y: wheelY },
    { name: 'wheel_rl', x: YAK_WHEELS.x, z: -YAK_WHEELS.z, front: false, radius: R, y: wheelY },
    { name: 'wheel_rr', x: -YAK_WHEELS.x, z: -YAK_WHEELS.z, front: false, radius: R, y: wheelY },
  ],
  topY: wheelY,
  chassis: { hx: 0.62, hy: 0.28, hz: 1.45, y: 0.52 + UTV_GROUND_OFFSET },
};

/** The invisible box you look at to get on: ground to roof, wider than the body so it's easy to target. */
export const UTV_PROXY = { w: 1.9, h: 2.1, d: 3.6 };

/**
 * Where people sit and stand, in the model's frame at rest (metres, y up from the ground). The seats are on the bench (the driver, you,
 * at -X); the bed's seat is the open tailgate, facing backwards with her legs hanging. `stand` is where she stands on the ground to
 * climb up: beside her seat, or behind the tailgate.
 */
// The hips sit about 0.12 m in front of the backrest's face (-0.43), as a person's do; they were 0.23 m, which sat everyone too far
// forward (Jamie). The worn belts' chest and lap points moved back with them (SEAT_BACK).
const SEAT_BACK = -0.11;
export const UTV_SEATS = {
  driver: { x: -0.34, y: 0.76, z: -0.31 },
  mid: { x: 0, y: 0.76, z: -0.31 },
  left: { x: 0.34, y: 0.76, z: -0.31 },
  bed: { x: 0, y: 0.8, z: -1.81 }, // on the open tailgate, hips over its middle (the tailgate is at -1.64)
};
export const UTV_STAND = {
  left: { x: 1.35, z: -0.1 },
  mid: { x: 1.35, z: -0.1 }, // the middle seat is reached from the left, over the other girl's knees, or from the left when she's not there
  bed: { x: 0, z: -2.61 },
  driver: { x: -1.35, z: -0.1 }, // the wheel is on the right, so a girl driving climbs in from that side (x is negative)
};

/**
 * Where things stand in the bed, as the bed's own frame (x across, z from the hinge at the back, y up from its floor): two rows of three
 * in the clear between the wheel wells (they take up |x| 0.45 to 0.75 for 0.71 to 1.45 m behind the cab), the long things turned along it.
 */
export const BED_CARGO_SPOTS = [-0.3, 0, 0.3].flatMap((x) => [0.81, 0.28].map((z) => ({ x, z })));
export const BED_CARGO_YAWS = { jumpLeads: 0 }; // by the item's model name; the leads are roundish
export const BED_CARGO_YAW = Math.PI / 2; // and everything else
export const BED_FLOOR_Y = 0.125; // the top of the floor, in the bed's frame
/** The invisible box you look at to put something in the bed, in the bed's frame. */
export const BED_PROXY = { w: 1.5, h: 0.6, d: 1.15, x: 0, y: 0.3, z: 0.55 };

/** The most the bed tips, and the tailgate's open angle (radians). */
export const BED_MAX_TIP = 0.82;
export const TAILGATE_OPEN = -Math.PI / 2 - 0.04;

const HINGE = YAK_BED.hinge; // the bed's pivot, at the back of its floor

const MAT = {
  rubber: new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.95 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.6 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.55, metalness: 0.3 }), // the black cage and chassis
  cast: new THREE.MeshStandardMaterial({ color: 0x55585b, roughness: 0.6, metalness: 0.4 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.14, metalness: 1.0 }),
  plastic: new THREE.MeshStandardMaterial({ color: 0x232426, roughness: 0.7 }), // dash, bumper, bed: black moulded plastic
  floor: new THREE.MeshStandardMaterial({ color: 0x2c2d2f, roughness: 0.9 }),
  tail: new THREE.MeshStandardMaterial({ color: 0xa3211a, roughness: 0.3 }),
  knob: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 }),
  rust: new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.7, metalness: 0.5 }),
  indicator: new THREE.MeshStandardMaterial({ color: 0x5c2c08, roughness: 0.25 }), // the indicator lenses, front and back: dark amber until they flash (addSignalLamps gives each side its own and lights it)
  reverse: new THREE.MeshStandardMaterial({ color: 0x4d5254, roughness: 0.2 }), // the reverse lens on each tail lamp: smoked until it lights
  buckleRed: new THREE.MeshStandardMaterial({ color: 0xc8261e, roughness: 0.45 }), // the red release button on a seat belt buckle
  grille: new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.6 }),
  bumper: new THREE.MeshStandardMaterial({ color: 0x323437, roughness: 0.85, bumpScale: 0.6 }), // moulded black plastic with a grain (its map is made when the first model is built)
  glovebox: new THREE.MeshStandardMaterial({ color: 0x3a3c3f, roughness: 0.62 }),
  rim: new THREE.MeshStandardMaterial({ color: 0x9ea2a4, roughness: 0.5, metalness: 0.4 }), // the wheels: silver painted steel, as the photographed one's
  roof: new THREE.MeshStandardMaterial({ color: 0xb4b6b0, roughness: 0.55 }), // the flat grey roof panel
  glass: new THREE.MeshStandardMaterial({ color: 0xaec4cc, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), // the windscreen
  net: new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }), // the mesh behind the seat and in the door nets
  reflector: new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.1, metalness: 1 }),
  lit: new THREE.MeshBasicMaterial({ transparent: true }), // and the symbols lit behind their switches
  print: new THREE.MeshStandardMaterial({ roughness: 0.6 }), // what is printed on the dash's plate (each its own copy, with its picture)
};

/** Where each seat's belt anchors (shoulder, x) and buckles (x): the driver's from the right, the others' from the left. */
export const BELTS = {
  driver: { anchor: -0.5, buckle: -0.2 },
  mid: { anchor: 0.17, buckle: -0.12 },
  left: { anchor: 0.5, buckle: 0.2 },
};
const BELTED = ['driver', 'mid', 'left'] as const; // BELTS' seats, in its order

/** A fine moulded grain for the bumper's black plastic: random light and dark flecks, tiled. */
function grainTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = context2d(c);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, size, size);
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const v = Math.floor(60 + rand() * 140);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1 + (rand() > 0.7 ? 1 : 0), 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2);
  return tex;
}

/** A new canvas's 2D context: there always is one, and the JavaScript threw on the next line without it, as this does, naming it. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new TypeError('utvModel: no 2D context to draw on');
  return g;
}

function add(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/** What the wheels are drawn in: the model's own, so every Yak's are one. */
const wheelMats = (): Pick<YakMats, 'rubber' | 'rim' | 'cast' | 'steel' | 'plastic'> => ({ rubber: MAT.rubber, rim: MAT.rim, cast: MAT.cast, steel: MAT.steel, plastic: MAT.plastic });

// Wheels ---------------------------------------------------------------------

function buildWheel(w: { x: number; front: boolean }) {
  const side = Math.sign(w.x);
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  buildYakSpin(spin, wheelMats(), w.front, side);
  mergeStatic(wheel);
  return wheel;
}

// Splashes ----------------------------------------------------------------------

let splash: THREE.MeshStandardMaterial | null = null;
/** A dried mud splash texture: a band of brown splats thickest at its foot and thinning up, on a clear ground. */
function splashMaterial(): THREE.MeshStandardMaterial {
  if (!splash) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    // A new canvas always gives a 2D context; the JavaScript threw on a missing one at the next line, and this throws the same, naming it.
    if (!g) throw new TypeError('utvModel: no 2D context for the mud splashes');
    let seed = 5;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 420; i++) {
      const y = 128 * Math.pow(rand(), 0.55); // more towards the foot (the bottom of the picture)
      const r = 1.2 + rand() * (4 - y / 40);
      g.fillStyle = `rgba(${70 + rand() * 30},${50 + rand() * 20},${30 + rand() * 12},${0.35 + rand() * 0.5})`;
      g.beginPath();
      g.ellipse(rand() * 256, 128 - y, r * (0.7 + rand()), r * (0.8 + rand() * 1.2), rand() * 3, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 18; i++) { // drips run up from the splats
      const x = rand() * 256;
      g.fillStyle = 'rgba(78,56,34,0.5)';
      g.fillRect(x, 128 - 30 - rand() * 40, 1.4, 20 + rand() * 30);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    splash = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  return splash;
}

/**
 * Mud flung up the sides: splash bands standing up the flanks, a millimetre off what stands furthest out of them: the bed's two sides and its tailgate (in their own
 * frames, so they tip and swing with them), and the rocker panels and the body's flanks (in the body's).
 */
function addYakSplashes(root: THREE.Object3D, bed: THREE.Object3D, gate: THREE.Object3D, yc: (y: number) => number, zc: (z: number) => number): void {
  const B = YAK_BED;
  const band = (w: number, h: number, parent: THREE.Object3D, x: number, y: number, z: number, ry: number, name: string) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), splashMaterial());
    m.name = name;
    m.position.set(x, y, z);
    m.rotation.y = ry;
    parent.add(m);
    return m;
  };
  const mid = (B.front + B.gate) / 2;
  for (const s of [-1, 1]) {
    band(Math.abs(B.front - B.gate) - 0.1, 0.25, bed, s * (B.half + 0.0012), yc(B.floorY + 0.145), zc(mid), s * Math.PI / 2, 'mudBedSide');
    band(1.1, 0.095, root, s * 0.7015, 0.386, 0.0, s * Math.PI / 2, 'mudBody');
  }
  band(B.half * 2 - 0.1, 0.2, gate, 0, 0.11, 0.0152, 0, 'mudGate'); // on the tailgate's inner face (its foot)
}

// The UTV ----------------------------------------------------------------------

export function buildUtvModel({ bodyColor = 0x367c2b, dashStyle = 'utv' }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.42, side: THREE.DoubleSide });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x191a1b, roughness: 0.55 }); // black vinyl, as in the photos
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xb9beb8, roughness: 0.06, metalness: 0.1, emissive: 0x000000, transparent: true, opacity: 0.42 }); // a clear lamp's glass, its bowl showing through

  MAT.bumper.bumpMap ??= grainTexture();
  const beltWebbing = webbingMaterial();
  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  quad.userData.steerGain = 6; // the wheel turns about six times as far as the road wheels do, as a car's does
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  root.userData.kitFit = { lPlate: { x: 0, y: 0.640, z: -1.556, lean: 0 } } satisfies KitFit; // hung from the bar its tail lamps are on, over the tow ball
  body.add(root);

  const M: YakMats = {
    paint, plastic: MAT.plastic, bumper: MAT.bumper, frame: MAT.frame, steel: MAT.steel, chrome: MAT.chrome, rubber: MAT.rubber, cast: MAT.cast, dark: MAT.grille, floor: MAT.floor, seat: seatMat, lens: lensMat, dash: MAT.glovebox,
    reflector: MAT.reflector, indicator: MAT.indicator, tail: MAT.tail, reverse: MAT.reverse, net: MAT.net, glass: MAT.glass, roof: MAT.roof, rim: MAT.rim, rust: MAT.rust, knob: MAT.knob, red: MAT.buckleRed, print: MAT.print, lit: MAT.lit,
  };
  const sheet = yakSheet();
  addYakPanels(root, M); // the front, the bonnet over its bay, the mudguards and the sills
  addYakChassis(root, M);
  quad.userData.cleanMaterials = [...yakBayCleanMaterials(), ...bayMaterials()];

  // The cab: the floor and the bench with the battery and the tank's filler in the boxes under it, then the dash with every control.
  addYakSeat(root, M);
  markBattery(root, { battery: [0.4, 0.5, -0.2], red: [0.4, 0.59, -0.15], black: [0.4, 0.59, -0.25], holdDown: [0.4, 0.59, -0.2] }); // in the left-hand box, for taking it out by hand (#1468)
  addYakDash(root, M, sheet);
  // The seat belts (detail/belts.ts buildBuckledBelt): each seat's D-loop hangs from the rear cage's bar, the reel sits in the seat back's crease
  // and the buckle on its strap in the crease on the other side of the seat. Stowed they hang down the backrest, worn they run across whoever
  // sits there to the tongue clicked into the buckle (poseUtvBelts).
  for (const seat of BELTED) {
    const belt = BELTS[seat];
    const hip = [UTV_SEATS[seat].x, UTV_SEATS[seat].y - 0.05, UTV_SEATS[seat].z + SEAT_BACK]; // the sitter's hips sink into the cushion: the belt lies lower
    const top = [belt.anchor, 1.42, -0.54]; // the D-loop on the rear hoop's bar, above the seat back's top
    const low = [belt.anchor, 0.8, -0.385]; // the reel stands out of the seat back's face, low in the crease: the bottom anchor
    const buckle = [belt.buckle, 0.8, -0.38];
    const face = (y: number) => -0.43 - (y - 1.06) * 0.12 + 0.01; // the backrest's face at height y (it leans back 0.12), a centimetre proud of the cloth
    const stowedRun = [top, [belt.anchor, 1.375, -0.485], [belt.anchor, 1.3, face(1.3)], [belt.anchor, 1.05, face(1.05)], [belt.anchor, 0.9, face(0.9)], [belt.anchor, 0.84, -0.37]];
    add(rod([belt.anchor, 1.45, -0.58], [belt.anchor, 1.43, -0.54], 0.008, 6), MAT.steel, root); // the strap bracket down from the bar to the loop
    root.add(buildBuckledBelt(seat, { top, low, buckle, hip, stowedRun, mats: { webbing: beltWebbing } }));
  }

  addYakCab(root, M);
  addYakTail(root, M);
  addYakStickers(root, sheet, () => 0.6965);
  quad.userData.doorNets = addYakDoors(root, M);
  addYakColumn(root, M, sheet);
  addYakPedals(root, M);
  addYakHandbrake(root, M);

  // The instruments, in their hood in the dash's band ahead of the wheel.
  const dash = buildDash(dashStyle);
  dash.group.position.set(-0.34, 1.06, 0.44);
  dash.group.rotation.x = 0.42;
  dash.group.scale.setScalar(0.95);
  dash.group.userData.keep = true;
  root.add(dash.group);
  quad.userData.dash = dash;
  quad.userData.podMount = null;

  // Quad still poses these two; neither belongs on a diesel with no tap and no choke.
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.visible = false;
  root.add(tap);
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  choke.visible = false;
  root.add(choke);

  // The seats' anchors: hips on the cushion's top. The driver's is yours; the other two are where the girls sit.
  const anchors: [string, { x: number; y: number; z: number }][] = [['riderAnchor', UTV_SEATS.driver], ['seatMid', UTV_SEATS.mid], ['seatLeft', UTV_SEATS.left]];
  for (const [name, seat] of anchors) {
    const a = new THREE.Object3D();
    a.name = name;
    a.position.set(seat.x, seat.y, seat.z);
    root.add(a);
  }
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  cameraAnchor.position.set(UTV_SEATS.driver.x, UTV_SEATS.driver.y + 0.7, UTV_SEATS.driver.z - 0.04); // eyes 0.7 m above the cushion
  root.add(cameraAnchor);
  // Where your eyes are riding in the middle or the left of the bench.
  const eyes: [string, { x: number; y: number; z: number }][] = [['cameraMid', UTV_SEATS.mid], ['cameraLeft', UTV_SEATS.left]];
  for (const [name, seat] of eyes) {
    const a = new THREE.Object3D();
    a.name = name;
    a.position.set(seat.x, seat.y + 0.7, seat.z - 0.04);
    root.add(a);
  }

  for (const [name, feet] of Object.entries(YAK_FEET)) addFloorMarks(root, name, feet, YAK_FLOOR + 0.002); // where the girls' feet go

  // The bed (yakBedModel.ts) on its hinge at the back, its mudguards on it.
  const bed = new THREE.Group();
  bed.name = 'bed';
  bed.position.set(0, HINGE.y, HINGE.z);
  root.add(bed);
  const zc = (z: number) => z - HINGE.z; // a world z, as the bed's own
  const yc = (y: number) => y - HINGE.y;
  addYakBed(bed, M, sheet, yc, zc);
  // The tailgate, hinged along its bottom edge: shut, it stands up; open, it lies flat behind the bed (where a girl can sit).
  const gate = new THREE.Group();
  gate.name = 'tailgate';
  gate.userData.keep = true;
  gate.position.set(0, yc(GATE_HINGE_Y), zc(YAK_BED.gate));
  addYakGate(gate, M, sheet);
  bed.add(gate);
  addYakWires(bed, M, yc, zc);
  poseYakWires(bed, gate);
  addYakSplashes(root, bed, gate, yc, zc);
  buildBedPivots(root, bed, { mats: MAT, yc, zc }); // its pivots on the frame and the strut that holds it up (yakBay.ts)
  bed.userData.mudRest = [0, HINGE.y, HINGE.z]; // the dirt on the bed and the tailgate stays on them as they tip and swing (effects/mudCoat.ts)
  gate.userData.mudRest = [0, GATE_HINGE_Y, YAK_BED.gate];
  addSignalLamps(quad, MAT.indicator, MAT.reverse);
  addTailLights(quad, MAT.tail); // before the bed is merged: the cab's lamps become the quad's own tail material, lit by the headlight supply
  // The tailgate's seat: hips on its middle when it's down, facing backwards (a girl riding where she shouldn't).
  const bedSeat = new THREE.Object3D();
  bedSeat.name = 'bedSeat';
  bedSeat.position.set(UTV_SEATS.bed.x, yc(UTV_SEATS.bed.y), zc(UTV_SEATS.bed.z));
  bedSeat.rotation.y = Math.PI;
  bed.add(bedSeat);
  mergeStatic(gate);
  mergeStatic(bed);
  bed.userData.keep = true;
  // Where a jerry can or the toolbox stands in the bed, and a box to look at to put one there. They ride the bed as it tips.
  BED_CARGO_SPOTS.forEach((c, i) => {
    const a = new THREE.Object3D();
    a.name = `bedCargo${i}`;
    a.position.set(c.x, BED_FLOOR_Y, c.z);
    bed.add(a);
  });
  const bedProxy = new THREE.Mesh(new THREE.BoxGeometry(BED_PROXY.w, BED_PROXY.h, BED_PROXY.d), new THREE.MeshBasicMaterial({ visible: false }));
  bedProxy.name = 'bedProxy';
  bedProxy.position.set(BED_PROXY.x, BED_PROXY.y, BED_PROXY.z);
  bed.add(bedProxy);

  // Wheels sit outside the body so they don't rock with it.
  for (const w of UTV_LAYOUT.wheels) {
    const wheelModel = buildWheel(w);
    wheelModel.name = w.name;
    quad.add(wheelModel);
  }

  addHeadlightBeams(quad);
  mergeStatic(root);
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}


/** The console's parts, as consoleParts finds them (a part not there is undefined, and `got` names it when it is posed). */
interface ConsoleParts {
  lever?: THREE.Object3D; range?: THREE.Object3D; fourWd?: THREE.Object3D; lock?: THREE.Object3D; lights?: THREE.Object3D; tip?: THREE.Object3D;
  horn?: THREE.Object3D; park?: THREE.Object3D; icons: Partial<Record<IconKind, Icon>>;
}

/** A part the UTV always has, where it is posed: the JavaScript threw there without it, as this does, naming it. */
function got<T>(o: T | undefined, name: string): T {
  if (o === undefined) throw new TypeError(`utvModel: no ${name} to pose`);
  return o;
}

/** The console's parts, looked up once. */
function consoleParts(model: THREE.Object3D): ConsoleParts {
  return (model.userData.controls ??= {
    lever: model.getObjectByName('driveLever'),
    range: model.getObjectByName('rangeLever'),
    fourWd: model.getObjectByName('utv_fourWd'),
    lock: model.getObjectByName('utv_lock'),
    lights: model.getObjectByName('utv_lights'),
    tip: model.getObjectByName('utv_tip'),
    horn: model.getObjectByName('hornPad'),
    park: model.getObjectByName('parkBrakeLever'),
    icons: got(model.getObjectByName('consolePod'), 'consolePod').userData.icons,
  });
}

/** Poses the bed and tailgate: `tip` is how far the bed has risen (0..1), `gate` how open the tailgate is (0 shut, 1 flat). The console's bed rocker follows the bed. */
export function poseUtvBed(model: THREE.Object3D, { tip, gate }: { tip: number; gate: number }): void {
  got(part(model, 'bed'), 'bed').rotation.x = -BED_MAX_TIP * tip;
  poseBedStrut(model); // the strut that holds it up, drawn out to its underside (#924)
  let bay = model.getObjectByName('bedBay');
  if (!bay && tip > 0.001) bay = buildBedBay(got(part(model, 'bodyRoot'), 'bodyRoot')); // the engine in full, the first time the bed goes up
  if (bay) bay.visible = tip > 0.001;
  const tailgate = got(part(model, 'tailgate'), 'tailgate');
  tailgate.rotation.x = TAILGATE_OPEN * gate;
  poseYakWires(got(part(model, 'bed'), 'bed'), tailgate);
  const parts = consoleParts(model);
  got(parts.tip, 'bed rocker').rotation.x = 0.3 - 0.6 * tip; // the lower half goes in as the bed goes up
  got(parts.icons.tip, 'bed symbol').set(tip > 0.02);
}

/**
 * Poses the console: the F / N / R lever (up for forward, down for reverse), the range lever (up for H, down for L), the two round knobs and the lights rocker (up or down, the selected half in: the lower half
 * for 4WD, the lock and the bed up, and for the lights the top for off, the middle for dipped and the lower for main beam) with their
 * symbols lit (the lamp green for dipped and blue for main beam), the horn pad on the wheel and the parking brake handle.
 */
const LIGHT_TILT: Record<string, number> = { off: 0.3, low: 0, high: -0.3 };

export function poseUtvControls(
  model: THREE.Object3D,
  { reverse, neutral, low = false, lights, horn, fourWd, locked, park }: {
    reverse?: boolean; neutral?: boolean; low?: boolean; lights?: string; horn?: boolean; fourWd?: boolean; locked?: boolean; park?: boolean;
  },
): void {
  const parts = consoleParts(model);
  got(parts.lever, 'driveLever').rotation.x = reverse ? -0.45 : neutral ? 0 : 0.45;
  got(parts.range, 'rangeLever').rotation.x = low ? -0.35 : 0.35; // up in H, down in L
  got(parts.fourWd, '4WD knob').rotation.x = fourWd ? -0.3 : 0.3;
  got(parts.lock, 'diff lock knob').rotation.x = locked ? -0.3 : 0.3;
  got(parts.lights, 'lights rocker').rotation.x = (lights === undefined ? undefined : LIGHT_TILT[lights]) ?? 0;
  got(parts.icons.fourWd, '4WD symbol').set(!!fourWd);
  got(parts.icons.lock, 'diff lock symbol').set(!!locked);
  got(parts.icons.lights, 'lights symbol').set(lights ?? 'off');
  got(parts.horn, 'hornPad').position.y = horn ? -0.008 : 0;
  const lever = got(parts.park, 'parkBrakeLever');
  lever.rotation.x += ((park ? -0.45 : 0.08) - lever.rotation.x) * 0.3; // pulled up when on, let down when off, eased
}

/** Swings the door nets, each side on its own: `open` is { left, right }, each 0 (shut) to 1 (swung out on the front post). */
export function poseUtvDoors(model: THREE.Object3D, open: { left: number; right: number }): void {
  const nets: { left?: THREE.Object3D; right?: THREE.Object3D } | undefined = model.userData.doorNets;
  if (!nets) return;
  got(nets.left, 'left door net').rotation.y = -YAK_DOOR.open * open.left; // hinged at the front, the free end at the back swings out to the side
  got(nets.right, 'right door net').rotation.y = YAK_DOOR.open * open.right;
}

/** A seat's belt as poseUtvBelts finds it: its stowed and worn webbing, or null if the model has no belt there. */
type BeltParts = { stowed?: THREE.Object3D; worn?: THREE.Object3D } | null;

/** Shows each seat's belt worn (across whoever is in it) or stowed down the backrest. `belted` is { driver, mid, left } of booleans. */
export function poseUtvBelts(model: THREE.Object3D, belted: Record<string, unknown>): void {
  // Every seat in `belted` that has a belt in this model (the 200TDi's back bench has three more than the UTV), found once each.
  const parts: Record<string, BeltParts> = (model.userData.belts ??= {});
  for (const seat in belted) {
    if (seat in parts) continue;
    const g = model.getObjectByName(`belt_${seat}`);
    parts[seat] = g ? { stowed: g.getObjectByName('stowed'), worn: g.getObjectByName('worn') } : null;
  }
  for (const seat in parts) {
    const p = parts[seat];
    if (!p) continue;
    const worn = got(p.worn, `belt_${seat}'s worn webbing`);
    worn.visible = beltShown(worn.parent, belted[seat]); // stowed while it is first laid over a girl (npc/beltSurface.ts layBelt)
    got(p.stowed, `belt_${seat}'s stowed webbing`).visible = !worn.visible;
  }
}
