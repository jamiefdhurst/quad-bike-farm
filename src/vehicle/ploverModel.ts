import * as THREE from 'three';
import { MAT as SHARED, addHeadlightBeams, addTailLights } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { OWN_PLATES } from './ownPlates.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { PLOVER_BARS_AT, PLOVER_PEGS, PLOVER_RIDER, PLOVER_STOOD, PLOVER_WHEELS } from './ploverBody.ts';
import type { KitFit } from './kitFit.ts';
import { addFootPair } from './footMarks.ts';
import { addPloverFrame, addPloverPegs, addPloverStand, blackenStandSpring, buildPloverFork, buildPloverRearBrake, buildPloverSpin, posePloverSprings, posePloverStand } from './ploverChassis.ts';
import { addPloverEngine } from './ploverEngine.ts';
import { trimMaterial } from './detail/trim.ts';
import { addPloverFrontFender, addPloverRear, addPloverSaddle, addPloverTank, ageBike } from './ploverPanels.ts';
import { addPloverBars, legAt } from './ploverBars.ts';

// The old bike (#38, TODO 143): the Ashby Plover 125, a 1949 single (ploverBody.ts has the numbers; its pressings, engine,
// chassis, bars and dash are in files of their own). Same named parts as a quad's model so Quad drives it unchanged (see quadModel.ts). It has two wheels in a line and leans: the chassis
// rolls under the balance in bikeLean.ts (`userData.bike` tells Quad to run it). The whole front end turns about the bars' vertical axis
// (`userData.steerPivotZ`, which quad.ts reads). Its own parts: `kickStart` (the pedal), `advanceLever` (the lever on the left bar, its `advanceArm`
// child swung by the engine's setting), `tickler` (the carb's button)
// and `stand`, posed by `userData.stand` (down when it is parked: centreStand.ts).
//
// +Z is forward and +X is the rider's left.

export const PLOVER_GROUND_OFFSET = -0.44; // chassis origin to the ground at rest, metres
/** An old engine's alloy: the shared one, taking its oil and dirt from the shades on its points (ageBike). */
const stained = (mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => Object.assign(mat.clone(), { vertexColors: true });
const MAT = { ...SHARED, engine: stained(SHARED.engine), alloy: stained(SHARED.alloy) };
const R = PLOVER_WHEELS.radius; // wheel radius
const REST = 0.12; // suspension rest length: matches the spec's suspensionRestLength
const wheelY = R + REST + PLOVER_GROUND_OFFSET; // where each suspension mount sits in the chassis frame

/** Where the wheels, their mounts and the bodywork box are, for QuadPhysics. Two wheels in a line; bikeLean.js holds it up. */
export const PLOVER_LAYOUT = {
  wheels: [
    { name: 'wheel_fl', x: 0, z: PLOVER_WHEELS.frontZ, front: true },
    { name: 'wheel_rl', x: 0, z: PLOVER_WHEELS.rearZ, front: false },
  ],
  topY: wheelY,
  restSag: PLOVER_STOOD, // how far its springs go down with it stood on them, for its ad's picture (vehiclePictures.ts) and its size (realSizes.ts)
  chassis: { hx: 0.18, hy: 0.25, hz: 0.75, y: 0.22 },
};

/** The invisible box you look at to get on. */
export const PLOVER_PROXY = { w: 0.9, h: 1.3, d: 1.9 };

function buildWheel(w: { front: boolean }, paint: THREE.Material) {
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  buildPloverSpin(spin, MAT, paint);
  if (w.front) buildPloverFork(wheel, MAT, paint);
  else buildPloverRearBrake(wheel, MAT, paint);
  mergeStatic(wheel);
  ageBike(wheel, [paint], PLOVER_WHEELS.radius);
  return wheel;
}

export function buildPloverModel({ bodyColor = 0x7f9a74, dashStyle = 'plover', reg = null }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string; reg?: string | null } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, vertexColors: true, roughness: 0.27, side: THREE.DoubleSide }); // its shades are ageBike's
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.12, metalness: 0.15, emissive: 0x000000 });
  const seatMat = trimMaterial('vinyl', 0x24211e, { roughness: 0.5 });
  seatMat.side = THREE.DoubleSide; // black leather, its own so frost on one seat is not on them all
  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  quad.userData.bike = true;
  quad.userData.roundPanels = true; // its rust is laid in small squares (rustyDamage.ts)
  quad.userData.steerGain = 1; // the bars and the front wheel turn together, about the same axis
  quad.userData.steerPivotZ = PLOVER_BARS_AT[2];
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);
  root.userData.kitFit = { spot: { y: 0.890, z: 0.480, rise: 0.086, back: -0.012, x: 0.094 } } satisfies KitFit; // a pair of lamps beside the headlamp's ears, on their bolts

  const registration = reg ?? OWN_PLATES.plover;
  const { chain, guard } = addPloverFrame(root, MAT, paint);
  addPloverTank(root, MAT, paint);
  addPloverSaddle(root, MAT, paint, seatMat);
  addPloverRear(root, MAT, paint, registration);
  addPloverEngine(root, MAT);
  const brakeRod = addPloverPegs(root, MAT, paint);
  const stand = addPloverStand(root, paint);
  quad.userData.stand = (down: number, wheelAt: readonly number[]) => posePloverStand(stand, down, wheelAt); // quad.ts says how far down it is

  // The bars and the upper fork, turning with the steering; the headlamp, the speedo, the front mudguard and the pod's mount are on them.
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  bars.position.set(PLOVER_BARS_AT[0], PLOVER_BARS_AT[1], PLOVER_BARS_AT[2]);
  const gaiters = addPloverBars(bars, MAT, paint, lensMat);
  addPloverFrontFender(bars, MAT, paint, registration, legAt); // bolted to the shrouds, so it stays when the wheel rises
  const dash = buildDash(dashStyle);
  // The fallback names a place the table hasn't got, so an unknown style failed at `place.tilt` in the JavaScript; this fails the same, naming it.
  const place = DASH_PLACE[dashStyle] ?? DASH_PLACE.smiths;
  if (!place) throw new TypeError(`no dash place for ${dashStyle}`);
  dash.group.position.set(0, 0.086, 0.125);
  dash.group.rotation.x = place.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  bars.userData.dash = dash;
  bars.userData.heldAt = new THREE.Vector3(0.120, 0.036, -0.030); // on the bar itself, left of the speedo, for a job that takes hold of it
  const hands = new THREE.Object3D();
  hands.name = 'riderHands';
  bars.add(hands);
  const mount = new THREE.Object3D();
  mount.name = 'podMount';
  mount.position.set(0, 0.105, -0.028);
  mount.rotation.x = 0.35;
  bars.add(mount);
  bars.userData.podMount = mount;
  root.add(bars);
  quad.userData.dash = bars.userData.dash;
  quad.userData.podMount = bars.userData.podMount;

  // Anchors for people and the camera. One saddle: nobody rides on the back.
  const riderAnchor = new THREE.Object3D();
  riderAnchor.name = 'riderAnchor';
  riderAnchor.position.set(0, PLOVER_RIDER.y, PLOVER_RIDER.z);
  riderAnchor.userData.perch = { forward: 0, drop: PLOVER_RIDER.drop }; // down onto the saddle, which is as low as the real one's
  root.add(riderAnchor);
  const sole = [PLOVER_PEGS.x, PLOVER_PEGS.y + PLOVER_PEGS.r - 0.010, PLOVER_PEGS.z] as const; // (a sole's heel hangs lower than its ball)
  addFootPair(root, 'riderAnchor', [...sole], [-sole[0], sole[1], sole[2]]);
  const pillionCameraAnchor = new THREE.Object3D();
  pillionCameraAnchor.name = 'pillionCameraAnchor';
  pillionCameraAnchor.position.set(0, PLOVER_RIDER.camera, PLOVER_RIDER.z);
  root.add(pillionCameraAnchor);
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  cameraAnchor.position.set(0, PLOVER_RIDER.camera, PLOVER_RIDER.z);
  root.add(cameraAnchor);

  // Wheels sit outside the body so they don't rock with it.
  for (const w of PLOVER_LAYOUT.wheels) {
    const wheel = buildWheel(w, paint);
    wheel.name = w.name;
    quad.add(wheel);
    if (w.front) quad.userData.suspension = { links: [], shocks: [], follow: (wheelAt: readonly number[]) => posePloverSprings({ gaiters, chain, guard, brakeRod }, wheel, wheelAt) };
  }

  addHeadlightBeams(quad);
  addTailLights(quad);
  mergeStatic(root);
  mergeStatic(bars);
  ageBike(root, [paint, MAT.engine, MAT.alloy]);
  blackenStandSpring(stand);
  // From across the farm its bolts, levers, cables and small castings aren't to be made out, so they are left out there (world/farDetail.ts).
  const FINE: THREE.Material[] = [MAT.steel, MAT.rubber, MAT.engineDark, MAT.plastic, MAT.alloy];
  for (const o of [...root.children, ...bars.children]) {
    if (o instanceof THREE.Mesh && !/^(grip|peg|badge|magnetoCover|primaryCover|numberPlate)/.test(o.name) && FINE.includes(o.material)) o.userData.farOff = true;
  }
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}
