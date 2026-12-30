import * as THREE from 'three';
import { MAT, addHeadlightBeams, addTailLights } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { T185_BARS_AT, T185_PEGS, T185_RIDER, T185_STOOD, T185_WHEELS } from './t185Body.ts';
import { addT185FrontFender, addT185Rear, addT185Seat, addT185Tank, t185Sheet } from './t185Panels.ts';
import { addT185Frame, addT185Pegs, addT185RearEnd, buildT185Fork, buildT185Spin, poseT185Springs } from './t185Chassis.ts';
import { addT185Engine } from './t185Engine.ts';
import { addT185Bars } from './t185Bars.ts';
import { ageBike } from './ploverPanels.ts';
import { addFootPair } from './footMarks.ts';
import { trimMaterial } from './detail/trim.ts';
import { L_PLATE_AT } from './kitFit.ts';

// The neighbour's old three-wheeler (TODO 95, built again from photos in #2341): the Kestrel T185. t185Body.ts has the numbers measured off a real one,
// t185Panels.ts its bodywork, t185Chassis.ts its frame and wheels, t185Engine.ts its engine and t185Bars.ts what turns with the bars. A tall, narrow stance, so it
// tips if you throw it round. Same named parts as a quad's model so Quad drives it unchanged (see quadModel.ts). The front end turns about the bars' vertical
// axis (`userData.steerPivotZ`, read by quad.ts).
//
// +Z is forward and +X is the rider's left.

export const T185_GROUND_OFFSET = -0.4; // chassis origin to the ground at rest, metres
const R = T185_WHEELS.radius; // wheel radius
const REST = 0.2; // suspension rest length: matches the spec's suspensionRestLength
const wheelY = R + REST + T185_GROUND_OFFSET; // where each suspension mount sits in the chassis frame
const FRONT_Z = T185_WHEELS.frontZ;
const REAR_Z = T185_WHEELS.rearZ;
const HALF_TRACK = T185_WHEELS.halfTrack;

/** Where the wheels, their mounts and the bodywork box are, for QuadPhysics: one wheel at the front, two at the back. */
export const T185_LAYOUT = {
  wheels: [
    { name: 'wheel_fl', x: 0, z: FRONT_Z, front: true, stiffness: 2 }, // the lone front wheel carries about twice what a rear one does
    { name: 'wheel_rl', x: HALF_TRACK, z: REAR_Z, front: false },
    { name: 'wheel_rr', x: -HALF_TRACK, z: REAR_Z, front: false },
  ],
  restSag: T185_STOOD, // how far its springs go down with it stood on them, which its real size is measured with (realSizes.ts)
  topY: wheelY,
  chassis: { hx: 0.3, hy: 0.2, hz: 0.9, y: 0.2 },
};

/** The invisible box you look at to get on. */
export const T185_PROXY = { w: 1.3, h: 1.2, d: 2.0 };

function buildWheel(w: { front: boolean; x: number }, paint: THREE.Material) {
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  buildT185Spin(spin, MAT, w.front, Math.sign(w.x));
  if (w.front) {
    buildT185Fork(wheel, MAT, paint);
    addT185FrontFender(wheel, MAT, paint);
  }
  mergeStatic(wheel);
  ageBike(wheel, [paint], T185_WHEELS.radius);
  return wheel;
}

export function buildAtcModel({ bodyColor = 0xb4553f, dashStyle = 't185' }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, vertexColors: true, roughness: 0.52, side: THREE.DoubleSide }); // chalky from years in the sun; its shades are ageBike's
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.12, metalness: 0.15, emissive: 0x000000 });
  const seatMat = trimMaterial('vinyl', 0x1f1e1d, { roughness: 0.6 });
  seatMat.side = THREE.DoubleSide; // its own, so frost on one seat is not on them all
  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  quad.userData.riderLean = true; // the rider shifts their weight into corners by themselves (riderLean.js)
  quad.userData.steerGain = 1; // the bars and the front wheel turn together, about the same axis
  quad.userData.steerPivotZ = T185_BARS_AT[2];
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  root.userData.kitFit = { lPlate: L_PLATE_AT.t185 };
  body.add(root);

  // Drawn as it stands in play, every height off the ground, then lifted to where that is in the body's own frame (T185_STOOD).
  const stood = new THREE.Group();
  root.add(stood);
  const sheet = t185Sheet();
  addT185Frame(stood, MAT);
  addT185Tank(stood, MAT, paint, sheet);
  addT185Seat(stood, MAT, seatMat);
  addT185Rear(stood, MAT, paint, sheet);
  addT185Engine(stood, MAT, sheet);
  addT185Pegs(stood, MAT);
  for (const o of stood.children.slice()) {
    if (o.name === 'seat' && o instanceof THREE.Mesh) o.geometry.translate(0, T185_STOOD, 0); // its place is a fixed point (tests/fixedPoints.json)
    else o.position.y += T185_STOOD;
    root.add(o);
  }
  stood.removeFromParent();
  const sprung = addT185RearEnd(root, MAT);

  // The bars, the tubes the fork slides in and the headlamp, turning with the steering; the key's switch and the pod's mount are on them.
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  bars.position.set(T185_BARS_AT[0], T185_BARS_AT[1], T185_BARS_AT[2]);
  addT185Bars(bars, MAT, paint, lensMat);
  const dash = buildDash(dashStyle);
  const place = DASH_PLACE[dashStyle] ?? DASH_PLACE.t185;
  dash.group.position.set(0, 0.075, 0.0);
  dash.group.rotation.x = place.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  bars.userData.dash = dash;
  const hands = new THREE.Object3D();
  hands.name = 'riderHands';
  bars.add(hands);
  const mount = new THREE.Object3D();
  mount.name = 'podMount';
  mount.position.set(0, 0.095, 0.0);
  mount.rotation.x = 0.35;
  bars.add(mount);
  bars.userData.podMount = mount;
  root.add(bars);
  quad.userData.dash = bars.userData.dash;
  quad.userData.podMount = bars.userData.podMount;

  // Anchors for people and the camera. One seat: nobody rides on the back.
  const riderAnchor = new THREE.Object3D();
  riderAnchor.name = 'riderAnchor';
  riderAnchor.position.set(0, T185_RIDER.y, T185_RIDER.z);
  riderAnchor.userData.perch = { forward: 0, drop: T185_RIDER.drop }; // down onto the seat, which is lower than the old one was
  root.add(riderAnchor);
  const sole = T185_PEGS.y + 0.004; // (a sole's heel hangs lower than its ball)
  addFootPair(root, 'riderAnchor', [T185_PEGS.x, sole, T185_PEGS.z], [-T185_PEGS.x, sole, T185_PEGS.z]);
  const pillionCameraAnchor = new THREE.Object3D();
  pillionCameraAnchor.name = 'pillionCameraAnchor';
  pillionCameraAnchor.position.set(...T185_RIDER.eye);
  root.add(pillionCameraAnchor);
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  cameraAnchor.position.set(...T185_RIDER.eye);
  root.add(cameraAnchor);

  // Wheels sit outside the body so they don't rock with it.
  for (const w of T185_LAYOUT.wheels) {
    const wheel = buildWheel(w, paint);
    wheel.name = w.name;
    wheel.userData.hubOut = w.front ? 0.090 : 0.024; // where its nuts are, deep in the dish
    quad.add(wheel);
    if (w.front) quad.userData.suspension = { links: [], shocks: [], follow: (wheelAt: readonly number[]) => poseT185Springs(sprung, wheel, wheelAt) };
  }

  addHeadlightBeams(quad);
  addTailLights(quad);
  mergeStatic(root);
  mergeStatic(bars);
  ageBike(root, [paint, MAT.engine, MAT.alloy], -T185_STOOD);
  // From across the farm its bolts, levers, cables and small castings aren't to be made out, so they are left out there (world/farDetail.ts).
  const FINE: THREE.Material[] = [MAT.steel, MAT.rubber, MAT.engineDark, MAT.plastic, MAT.alloy];
  for (const o of [...root.children, ...bars.children]) {
    if (o instanceof THREE.Mesh && !/^(grip|peg|badge|flare|recoilStarter|clutchCover)/.test(o.name) && FINE.includes(o.material)) o.userData.farOff = true;
  }
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}
