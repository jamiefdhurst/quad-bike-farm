import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildDash } from './dash.ts';
import { mergeStatic, rod, type Point } from './quadGeometry.ts';
import { leaveOutFarOff } from './detail/parts.ts';
import { trimMaterial } from './detail/trim.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { addFootPair } from './footMarks.ts';
import { ageBike } from './ploverPanels.ts';
import { HARTLEY_DASH_AT, HARTLEY_FOOT, HARTLEY_STOOD, MF_GUARD, MF_WHEELS } from './hartleyBody.ts';
import { addHartleyBonnet, addHartleyCowl, addHartleyFootplates, addHartleyLamps, addHartleyMudguards, addHartleyNose, hartleySheet, type HartleyMats } from './hartleyPanels.ts';
import { addHartleyEngine, addHartleyExhaust, addHartleyStack } from './hartleyEngine.ts';
import { addHartleyAxle, addHartleyCastings, addHartleyLinkage, buildHartleyStubs, buildHartleyWheel, rockHartleyAxle } from './hartleyChassis.ts';
import { addHartleyLevers, addHartleyPedals, addHartleySeat, addHartleySteering, cowlAt } from './hartleyControls.ts';
import { hartleyDashPlate } from './hartleyDash.ts';
import { addHeadlightBeams, addTailLights } from './quadModel.ts';
import { baleSpikeCarriage, SPIKE_RAIL_Z, SPIKE_PLATE_Z } from '../world/kits/baleSpike.ts';

// The tractor (TODO 8, built again from photos in #2343): the Hartley 35, a small three-cylinder diesel of about 1960. hartleyBody.ts has the numbers measured off
// real ones, hartleyPanels.ts its tinwork, hartleyEngine.ts its engine and exhaust, hartleyChassis.ts its castings, linkage, axles and wheels, hartleyControls.ts
// what you drive it with and its seat, and hartleyDash.ts its instruments. Same named parts as a quad's model so Quad drives it unchanged (see quadModel.ts), and
// the bale spike and the log splitter that go on its links.
//
// +Z is forward and +X is the rider's left.

// The bale spike's mast, behind the lift housing, and its plate on the carriage, where the spike starts (it points out of the back): the spike and
// its plate are the bale spike kit's, which the stackyard's spare is built from too (#1420).
export { SPIKE_RAIL_Z, SPIKE_PLATE_Z };
// The log splitter that takes the spike's place (items/logSplitter.ts), in the model's frame (y above the ground, the back at -z): a beam out
// of the back with the ram's plate at its near end and the wedge at the far end; a round stands on its end between them.
export const SPLITTER = { beamY: 0.95, beamTop: 1.02, faceZ: -2.05, stroke: 0.85, wedgeZ: -3.03, roundZ: -2.79, roundY: 1.17, roundR: 0.15 };
export const TRACTOR_GROUND_OFFSET = -0.8; // chassis origin to the ground at rest, metres
const REAR_R = MF_WHEELS.rearR; // big rear wheels
const FRONT_R = MF_WHEELS.frontR; // small front ones
const REST = 0.12; // suspension rest length: matches the spec's suspensionRestLength

const wheelY = (r: number) => r + REST + TRACTOR_GROUND_OFFSET; // where each suspension mount sits in the chassis frame

/** Where the wheels, their mounts and the bodywork box are, for QuadPhysics. */
/** Where whoever drives it sits: her hips, on the cushion. */
export const TRACTOR_SEAT = { x: 0, y: 1.15, z: -0.8 };

export const TRACTOR_LAYOUT = {
  spawnSag: 0.155, // how far the springs sink under its weight when it first lands, measured: it starts already sunk
  wheels: [
    { name: 'wheel_fl', x: MF_WHEELS.frontX, z: MF_WHEELS.frontZ, front: true, radius: FRONT_R, y: wheelY(FRONT_R) },
    { name: 'wheel_fr', x: -MF_WHEELS.frontX, z: MF_WHEELS.frontZ, front: true, radius: FRONT_R, y: wheelY(FRONT_R) },
    { name: 'wheel_rl', x: MF_WHEELS.rearX, z: MF_WHEELS.rearZ, front: false, radius: REAR_R, y: wheelY(REAR_R) },
    { name: 'wheel_rr', x: -MF_WHEELS.rearX, z: MF_WHEELS.rearZ, front: false, radius: REAR_R, y: wheelY(REAR_R) },
  ],
  topY: wheelY(REAR_R),
  restSag: HARTLEY_STOOD, // how far its springs go down with it stood on them, as it is drawn (realSizes.ts)
  chassis: { hx: 0.55, hy: 0.5, hz: 1.5, y: 0.95 + TRACTOR_GROUND_OFFSET },
};

/** The tops of the rear wheel arches, where a girl sits (chassis frame, metres), and where she stands on the ground to climb up. */
export const MUDGUARD = { x: MF_WHEELS.rearX, top: REAR_R + MF_GUARD.r, z: MF_WHEELS.rearZ, standX: 1.5, standZ: -0.35 };
/** Metres forward of the wheel arch's crown a girl's hips go, sat on it (#611). */
const MUDGUARD_PERCH = 0.45;

/** The invisible box you look at to get on: ground to roof, wider than the body so it's easy to target. */
export const TRACTOR_PROXY = { w: 2.0, h: 2.0, d: 3.2 };

// Which way each gear's lever leans, as a gate: [forward/back, left/right] in radians (reverse back-right, 1 and 2 left, 3 right).
const GATE: Record<string, [number, number]> = { '-1': [0.3, -0.22], 0: [0, 0], 1: [-0.3, 0.22], 2: [0.3, 0.22], 3: [-0.3, -0.22] };
// How far the range lever leans forward (high) or back (low), radians.
const RANGE_LEAN = 0.3;

const MAT = {
  rubber: new THREE.MeshStandardMaterial({ color: 0x262421, roughness: 0.95 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.6 }),
  rust: new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.7, metalness: 0.5 }),
  castDark: new THREE.MeshStandardMaterial({ color: 0x5b5e5f, roughness: 0.65, metalness: 0.35 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.14, metalness: 1.0 }),
  black: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb02a20, roughness: 0.45 }),
};

function add(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string) {
  const m = add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

function tube(a: Point, b: Point, r: number, mat: THREE.Material, parent: THREE.Object3D, radial = 8) {
  return add(rod(a, b, r, radial), mat, parent);
}

// The tractor ------------------------------------------------------------------

export function buildTractorModel({ bodyColor = 0xb02a20, dashStyle = 'tractor' }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, vertexColors: true, roughness: 0.46, side: THREE.DoubleSide }); // its shades are ageBike's
  const grey = new THREE.MeshStandardMaterial({ color: 0x8f9394, vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }); // the engine, the castings and the wheels, all sprayed the one grey
  const bolt = grey.clone(); // its bolts are the same grey, on their own so they can be left out from across the farm
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cbcb, roughness: 0.10, metalness: 0.35, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x9a120c, roughness: 0.2, emissive: 0x2a0000 }); // the guards' tail lamps: addTailLights makes them light with the headlamps and brighter on the brake
  const seatMat = trimMaterial('vinyl', 0x55585a, { roughness: 0.6 }).clone(); // its own, so the frost on this seat is not on anything else's
  const M: HartleyMats = {
    paint, grey, bolt, lens: lensMat, tail: tailMat, seat: seatMat, dark: MAT.castDark, black: MAT.black, rubber: MAT.rubber, steel: MAT.steel, chrome: MAT.chrome, red: MAT.red, hole: paletteMaterial('plastic', { colour: 0x0b0b0b }),
    rust: paletteMaterial('paintedSteel', { colour: 0x6b432c, wear: 0.9 }), brass: paletteMaterial('paintedSteel', { colour: 0xb39a5a, wear: 0.2 }), galvanised: paletteMaterial('galvanised', { wear: 0.4 }),
  };

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  quad.userData.drawnStood = true; // its ad's picture has its wheels up where they stand (vehiclePictures.ts)
  quad.userData.metalBody = true; // painted steel panels, not plastic: they chip and rust rather than fade (effects/wearLayer.ts)
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);

  // Drawn as it stands in play, every height off the ground, then lifted to where that is in the body's own frame (HARTLEY_STOOD).
  const stood = new THREE.Group();
  root.add(stood);
  const sheet = hartleySheet();
  addHartleyBonnet(stood, M, sheet);
  addHartleyNose(stood, M, sheet);
  addHartleyLamps(stood, M);
  addHartleyCowl(stood, M, sheet);
  addHartleyMudguards(stood, M);
  addHartleyFootplates(stood, M);
  addHartleyEngine(stood, M);
  addHartleyStack(stood, M);
  addHartleyExhaust(stood, M);
  addHartleyCastings(stood, M);
  addHartleyLinkage(stood, M);
  addHartleyAxle(stood, M);
  addHartleyLevers(stood, M);
  addHartleyPedals(stood, M);
  addHartleySeat(stood, M);
  for (const o of stood.children.slice()) {
    o.position.y += HARTLEY_STOOD;
    root.add(o);
  }
  stood.removeFromParent();
  addHartleySteering(root, M);

  // The instruments, set into the cowl's own metal: a pressed plate in its paint, with the dials, the key and the lamps on it.
  const dash = buildDash(dashStyle);
  const D = HARTLEY_DASH_AT;
  dash.group.position.set(D.at[0], D.at[1], D.at[2]);
  dash.group.rotation.x = D.tilt;
  dash.group.scale.setScalar(D.scale);
  dash.group.userData.keep = true;
  root.add(dash.group);
  quad.userData.dash = dash;
  add(hartleyDashPlate(), paint, dash.group, 'dashPlate');
  // An accessory pod stands on a short steel post on the cowl ahead of the panel (at its right, so the dials stay clear), leaning back to you.
  const [px, pz] = [-0.128, 0.092];
  const foot = cowlAt(px, pz).y + HARTLEY_STOOD;
  const podPost = add(new THREE.CylinderGeometry(0.0095, 0.0130, 0.130, 10), MAT.steel, root);
  podPost.position.set(px, foot + 0.050, pz);
  podPost.userData.keep = true;
  podPost.visible = false; // only there while a pod stands on it (Quad.fitPod): a bare stub looked like something floating
  quad.userData.podPost = podPost;
  const podMount = new THREE.Object3D();
  podMount.name = 'podMount';
  podMount.position.set(px, foot + 0.115, pz); // the post's top
  podMount.rotation.x = 0.35;
  podMount.userData.keep = true;
  root.add(podMount);
  quad.userData.podMount = podMount;

  // The bale spike (items/baleSpike.ts): a mast of two rails braced back to the lift housing, and a carriage that runs up and down it with
  // a spike pointing out of the back. The carriage is posed by poseBaleSpike; the whole group is hidden while a trailer is on the drawbar.
  const spikeMast = new THREE.Group();
  spikeMast.name = 'baleSpike';
  spikeMast.userData.keep = true;
  for (const s of [-1, 1]) {
    tube([s * 0.3, 0.45, SPIKE_RAIL_Z], [s * 0.3, 2.2, SPIKE_RAIL_Z], 0.028, MAT.red, spikeMast);
    tube([s * 0.3, 1.45, SPIKE_RAIL_Z], [s * 0.4, 0.52, -1.45], 0.02, MAT.steel, spikeMast); // a stay down the back of the rail to the lower link's end: it stays behind the guards (they end at z -1.6 and the stay is at x 0.3 to 0.4, inside their 0.43), so nothing crosses them from any side
    tube([s * 0.3, 0.55, SPIKE_RAIL_Z], [s * 0.4, 0.5, -1.45], 0.02, MAT.steel, spikeMast);
  }
  rbox(0.60, 0.045, 0.014, 0.004, MAT.red, 0, 1.0, SPIKE_RAIL_Z + 0.030, spikeMast); // the bar the top link pulls on, ahead of the carriage
  tube([0, 1.0, SPIKE_RAIL_Z + 0.030], [0, 0.880 + HARTLEY_STOOD, -1.105], 0.016, MAT.steel, spikeMast);
  rbox(0.68, 0.05, 0.05, 0.015, MAT.red, 0, 2.2, SPIKE_RAIL_Z, spikeMast);
  rbox(0.6, 0.05, 0.05, 0.015, MAT.red, 0, 0.5, SPIKE_RAIL_Z, spikeMast); // and a foot bar across the bottom, so the rails are one frame
  const carriage = new THREE.Group();
  carriage.name = 'spikeCarriage';
  baleSpikeCarriage(carriage, { plate: MAT.rust, block: MAT.red, spike: MAT.steel, boss: MAT.castDark }); // the spike and its plate, the stackyard's spare's too
  carriage.position.y = 1.1;
  carriage.userData.keep = true;
  spikeMast.add(carriage);
  mergeStatic(carriage);
  mergeStatic(spikeMast);
  root.add(spikeMast);

  // The log splitter (hidden until it is fitted in the spike's place; posed by poseLogSplitter): a frame on the lower links, a beam, a hydraulic
  // cylinder over it with the ram's plate on the rod, and a wedge at the far end that the plate pushes a round onto.
  const splitter = new THREE.Group();
  splitter.name = 'logSplitter';
  splitter.userData.keep = true;
  const by = SPLITTER.beamY;
  for (const s of [-1, 1]) {
    tube([s * 0.4, 0.5, -1.45], [s * 0.3, by, -1.85], 0.022, MAT.steel, splitter);
    tube([s * 0.3, by, -1.85], [s * 0.030, 0.880 + HARTLEY_STOOD, -1.105], 0.02, MAT.steel, splitter); // up and forward to the top link's pin
  }
  rbox(0.7, 0.1, 0.1, 0.02, MAT.red, 0, by, -1.85, splitter);
  const beamLen = 1.4;
  rbox(0.14, 0.14, beamLen, 0.012, MAT.red, 0, by, -1.8 - beamLen / 2, splitter);
  rbox(0.34, 0.05, 0.4, 0.01, MAT.steel, 0, SPLITTER.beamTop - 0.005, SPLITTER.wedgeZ, splitter); // the base the wedge stands on
  add(new THREE.CylinderGeometry(0.095, 0.095, 0.26, 3), MAT.chrome, splitter).position.set(0, SPLITTER.beamTop + 0.15, SPLITTER.wedgeZ); // the wedge, edge towards the ram
  rbox(0.16, 0.06, 0.16, 0.01, MAT.steel, 0, by + 0.09, -1.95, splitter); // the cylinder's mounts on the beam
  rbox(0.16, 0.06, 0.16, 0.01, MAT.steel, 0, by + 0.09, -2.7, splitter);
  add(new THREE.CylinderGeometry(0.055, 0.055, 1.06, 12).rotateX(Math.PI / 2), MAT.black, splitter).position.set(0, by + 0.19, -2.25);
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 12).rotateX(Math.PI / 2), MAT.steel, splitter).position.set(0, by + 0.19, -1.72);
  for (const dz of [-0.4, 0.1]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12).rotateX(Math.PI / 2), MAT.chrome, splitter).position.set(0, by + 0.19, -2.25 + dz);
  tube([0.07, by + 0.2, -1.8], [0.2, by + 0.2, -1.5], 0.011, MAT.black, splitter, 6); // the hoses back to the tractor
  tube([-0.07, by + 0.2, -1.8], [-0.2, by + 0.2, -1.5], 0.011, MAT.black, splitter, 6);
  const ram = new THREE.Group();
  ram.name = 'splitterRam';
  ram.userData.keep = true;
  const fz = SPLITTER.faceZ;
  rbox(0.34, 0.26, 0.05, 0.012, MAT.steel, 0, SPLITTER.beamTop + 0.13, fz + 0.025, ram); // the plate
  rbox(0.2, 0.1, 0.24, 0.01, MAT.rust, 0, by + 0.05, fz + 0.14, ram); // and its block, which rides the beam
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 8).rotateX(Math.PI / 2), MAT.chrome, ram).position.set(0, by + 0.19, fz + 0.25 + 0.03); // the rod
  splitter.add(ram);
  splitter.visible = false;
  mergeStatic(ram);
  mergeStatic(splitter);
  root.add(splitter);

  // Anchors for people and the camera. A girl can sit on top of each rear wheel arch (npc/mudguardRide.ts).
  const guards: [string, number][] = [['mudguardLeft', 1], ['mudguardRight', -1]];
  for (const [name, s] of guards) {
    const a = new THREE.Object3D();
    a.name = name;
    a.position.set(s * MUDGUARD.x, MUDGUARD.top, MUDGUARD.z);
    // She sits forward on the guard's shoulder rather than its crown, so her legs hang in front of it, clear of the guard and the tyre (#611):
    // `forward` along the anchor, and `drop` below its top to the guard there, less the 12 cm more a curved perch needs than the hay seat's raise
    // (her seat hangs 18 cm below her hips: npc/sitSpots.ts HIP_CLEAR).
    a.userData.perch = { forward: MUDGUARD_PERCH, drop: MUDGUARD.top - (REAR_R + Math.sqrt(MF_GUARD.r ** 2 - MUDGUARD_PERCH ** 2)) - 0.12 };
    root.add(a);
  }
  const riderAnchor = new THREE.Object3D();
  riderAnchor.name = 'riderAnchor';
  riderAnchor.position.set(TRACTOR_SEAT.x, TRACTOR_SEAT.y, TRACTOR_SEAT.z);
  root.add(riderAnchor);
  // Where a girl driving it puts her feet: on the footplates, just behind the pedals (npc/carFeet.ts places them, #193).
  const F = HARTLEY_FOOT;
  const ball = [F.x0 + 0.075, F.y + HARTLEY_STOOD, F.z1 - 0.215] as const;
  addFootPair(root, 'riderAnchor', [...ball], [-ball[0], ball[1], ball[2]]);
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  cameraAnchor.position.set(0, 1.86, -0.84); // eyes 0.7 m above the seat
  root.add(cameraAnchor);

  // Wheels sit outside the body so they don't rock with it.
  for (const w of TRACTOR_LAYOUT.wheels) {
    const wheel = buildHartleyWheel(w, M);
    wheel.name = w.name;
    mergeStatic(wheel);
    ageBike(wheel, [grey], w.radius);
    quad.add(wheel);
  }

  const rock = rockHartleyAxle(root);
  const stubs = buildHartleyStubs(M);
  for (const g of stubs) {
    ageBike(g, [grey], MF_WHEELS.frontR);
    root.add(g);
  }
  quad.userData.suspension = { links: [], shocks: [], follow: (wheelAt: readonly number[]) => { stubs.forEach((g, i) => { g.position.y = wheelAt[i]; }); rock(wheelAt[0], wheelAt[1]); } }; // the layout's first two wheels are the front ones, left then right

  addHeadlightBeams(quad);
  addTailLights(quad, tailMat);
  mergeStatic(root);
  foldTopLink(quad);
  // From across the farm its hoses, wires, bolts and dials can't be told apart, so they are left out there with the other vehicles' (world/farDetail.ts).
  leaveOutFarOff(root, [MAT.rubber, MAT.steel, MAT.chrome, M.hole, M.brass, MAT.castDark, bolt]);
  ageBike(root, [paint, grey, bolt], -HARTLEY_STOOD);
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}

/** A part a tractor always has, where it is posed: the JavaScript threw there without it, as this does, naming it. */
function got(o: THREE.Object3D | undefined, name: string): THREE.Object3D {
  if (!o) throw new TypeError(`tractorModel: no ${name} to pose`);
  return o;
}

/** The levers and pedals poseTractorControls moves, found once (undefined where the model has none). */
interface ControlParts {
  lever?: THREE.Object3D; throttle?: THREE.Object3D; clutch?: THREE.Object3D; brakes?: THREE.Object3D; accel?: THREE.Object3D;
  park?: THREE.Object3D; stop?: THREE.Object3D; range?: THREE.Object3D;
}

/**
 * Poses the levers and pedals from the controls: the gear lever in its gate, the hand throttle, the clutch, the brake and accelerator pedals,
 * the hand brake, the stop knob (`stop` 0..1, pulled out) and the range lever (forward in high, back in low).
 */
export function poseTractorControls(
  model: THREE.Object3D,
  { gear, hand, pedal, brake = 0, throttle = 0, park = 0, stop = 0, low = false }:
    { gear: number; hand: number; pedal: number; brake?: number; throttle?: number; park?: number; stop?: number; low?: boolean },
): void {
  const parts: ControlParts = (model.userData.controlParts ??= {
    lever: model.getObjectByName('gearLever'),
    throttle: model.getObjectByName('handThrottle'),
    clutch: model.getObjectByName('clutchPedal'),
    brakes: model.getObjectByName('brakePedals'),
    accel: model.getObjectByName('accelPedal'),
    park: model.getObjectByName('parkBrakeLever'),
    stop: model.getObjectByName('stopKnob'),
    range: model.getObjectByName('rangeLever'),
  });
  const [fb, lr] = GATE[gear] ?? GATE[0];
  got(parts.lever, 'gearLever').rotation.set(fb, 0, lr);
  if (parts.range) parts.range.rotation.x = low ? -RANGE_LEAN : RANGE_LEAN;
  got(parts.throttle, 'handThrottle').rotation.x = 0.7 - 1.4 * hand;
  got(parts.clutch, 'clutchPedal').rotation.x = -0.45 * pedal;
  got(parts.brakes, 'brakePedals').rotation.x = -0.4 * Math.min(1, brake);
  got(parts.accel, 'accelPedal').rotation.x = -0.3 * Math.min(1, throttle);
  got(parts.park, 'parkBrakeLever').rotation.x = 0.15 - 0.5 * park; // the lever pulled back and up to hold it on
  const knob = got(parts.stop, 'stopKnob');
  knob.userData.z0 ??= knob.position.z;
  knob.position.z = knob.userData.z0 - 0.06 * stop; // pulled out towards the driver (the shank points that way)
}

/** The tractor's own top link hangs folded down only while nothing is on its links. */
function foldTopLink(model: THREE.Object3D): void {
  const fitted = ['baleSpike', 'logSplitter'].some((name) => model.getObjectByName(name)?.visible);
  const link = model.getObjectByName('topLink');
  if (link) link.visible = !fitted;
}

/** Poses the bale spike's carriage at `plateY` metres up and its lever in the cab at `lift` (0 to 1), and hides the whole fitting while `shown` is false (a trailer on the drawbar). */
export function poseBaleSpike(model: THREE.Object3D, plateY: number, shown = true, lift = 0): void {
  const mast = model.getObjectByName('baleSpike');
  if (!mast) return;
  got(model.getObjectByName('spikeLever'), 'spikeLever').rotation.x = 0.6 - 1.2 * lift;
  if (mast.visible !== shown) {
    mast.visible = shown;
    foldTopLink(model);
  }
  got(model.getObjectByName('spikeCarriage'), 'spikeCarriage').position.y = plateY;
}

/** Poses the log splitter on the back: `ram` is 0 (back) to 1 (the full stroke), and the whole fitting shows only while `shown`. */
export function poseLogSplitter(model: THREE.Object3D, ram = 0, shown = true): void {
  const g = model.getObjectByName('logSplitter');
  if (!g) return;
  if (g.visible !== shown) {
    g.visible = shown;
    foldTopLink(model);
  }
  got(model.getObjectByName('splitterRam'), 'splitterRam').position.z = -SPLITTER.stroke * ram;
}
