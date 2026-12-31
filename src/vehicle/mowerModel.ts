import * as THREE from 'three';
import { MAT, addHeadlightBeams, addTailLights } from './quadModel.ts';
import { leaveOutFarOff } from './detail/parts.ts';
import { mergeStatic } from './quadGeometry.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { buildDash } from './dash.ts';
import { MOWER_DASH_AT, MOWER_FOOT, MOWER_RIDER, MOWER_STOOD, MOWER_SWEEPER, MOWER_TAIL, MOWER_WHEELS } from './mowerBody.ts';
import { L_PLATE_AT, type KitFit } from './kitFit.ts';
import { addFootPair } from './footMarks.ts';
import { addMowerFootrests, addMowerBonnet, addMowerNose, addMowerSeat, addMowerTower, mowerSheet } from './mowerPanels.ts';
import { addMowerDeck, addMowerFrame, addMowerHeightLever, addMowerSweeper, buildMowerHub, buildMowerSpin } from './mowerChassis.ts';
import { addMowerLevers, addMowerSteering, addMowerTap } from './mowerControls.ts';
import { addMowerEngine } from './mowerEngine.ts';
import { ageBike } from './ploverPanels.ts';
import { bothFaces } from './detail/plastics.ts';
import { trimMaterial } from './detail/trim.ts';
import { chokeSymbol } from './hornetDetail.ts';
import { CHOKE_MARK } from './tz65Detail.ts';

// The ride-on mower (#76, built again from photos in #2342): the Ridgeback Clipper 12, a small garden tractor. mowerBody.ts has the numbers measured off real
// ones, mowerPanels.ts its bodywork, mowerChassis.ts its wheels, frame, deck and sweeper, mowerEngine.ts its engine, mowerControls.ts what you drive it with and
// mowerDash.ts its dash. Same named parts as a quad's model so Quad drives it unchanged (see quadModel.ts). `handlebars` turns about the column's own axis, and
// the blade lever (`bladeLever`) is posed from whether the blade is engaged.
//
// +Z is forward and +X is the rider's left.

export const MOWER_GROUND_OFFSET = -0.3; // chassis origin to the ground at rest, metres
const REST = 0.1; // suspension rest length: matches the spec's suspensionRestLength
const wheelY = (r: number) => r + REST + MOWER_GROUND_OFFSET; // where each suspension mount sits in the chassis frame

/** Where the wheels, their mounts and the bodywork box are, for QuadPhysics. Small fronts and big rears, each with its own radius. */
export const MOWER_LAYOUT = {
  wheels: [
    { name: 'wheel_fl', x: MOWER_WHEELS.frontX, z: MOWER_WHEELS.frontZ, front: true, radius: MOWER_WHEELS.frontR, y: wheelY(MOWER_WHEELS.frontR) },
    { name: 'wheel_fr', x: -MOWER_WHEELS.frontX, z: MOWER_WHEELS.frontZ, front: true, radius: MOWER_WHEELS.frontR, y: wheelY(MOWER_WHEELS.frontR) },
    { name: 'wheel_rl', x: MOWER_WHEELS.rearX, z: MOWER_WHEELS.rearZ, front: false, radius: MOWER_WHEELS.rearR, y: wheelY(MOWER_WHEELS.rearR) },
    { name: 'wheel_rr', x: -MOWER_WHEELS.rearX, z: MOWER_WHEELS.rearZ, front: false, radius: MOWER_WHEELS.rearR, y: wheelY(MOWER_WHEELS.rearR) },
  ],
  topY: wheelY(MOWER_WHEELS.rearR),
  restSag: MOWER_STOOD, // how far its springs go down with it stood on them, as it is drawn (realSizes.ts)
  chassis: { hx: 0.3, hy: 0.2, hz: 0.9, y: 0.3 + MOWER_GROUND_OFFSET },
  tail: { hx: MOWER_SWEEPER.x, hy: 0.3, hz: (MOWER_TAIL - 0.9) / 2, y: 0.6 + MOWER_GROUND_OFFSET, z: -(MOWER_TAIL + 0.9) / 2 }, // the sweeper and its collector, for people to walk round
};

/** The invisible box you look at to get on. */
export const MOWER_PROXY = { w: 1.3, h: 1.2, d: 2.1 };

function buildWheel(w: (typeof MOWER_LAYOUT.wheels)[number], rimMat: THREE.Material, paint: THREE.Material) {
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  buildMowerSpin(spin, MAT, w.front, Math.sign(w.x), rimMat);
  buildMowerHub(wheel, MAT, w.front, Math.sign(w.x), paint);
  mergeStatic(spin);
  mergeStatic(wheel);
  ageBike(wheel, [paint], w.radius);
  return wheel;
}

export function buildMowerModel({ bodyColor = 0x2f5f35, dashStyle = 'mower' }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, vertexColors: true, roughness: 0.52, side: THREE.DoubleSide }); // chalky from years in the shed doorway; its shades are ageBike's
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x8d9392, roughness: 0.16, metalness: 0.5, emissive: 0x000000 });
  const seatMat = trimMaterial('vinyl', 0x1c1c1b, { roughness: 0.5 });
  const rimMat = paletteMaterial('paintedSteel', { colour: 0xd8d2bd, wear: 0.3 }); // cream
  const black = bothFaces(MAT.plastic);
  const grassMat = paletteMaterial('plastic', { colour: 0x3c5420, wear: 0 }); // wet cut grass, caked on
  const net = trimMaterial('cloth', 0x2b2c2a, { roughness: 0.95 });
  net.side = THREE.DoubleSide;
  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  quad.userData.steerGain = 1.1;
  quad.userData.drawnStood = true; // its ad's picture has its wheels up where they stand (vehiclePictures.ts)
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);
  root.userData.kitFit = { lPlate: L_PLATE_AT.clipper, spot: { y: 0.878, z: 0.795, rise: 0.082, back: -0.02, x: 0.105 } } satisfies KitFit; // the spotlamps on top of the nose, not in front of its lamps

  // Drawn as it stands in play, every height off the ground, then lifted to where that is in the body's own frame (MOWER_STOOD).
  const stood = new THREE.Group();
  root.add(stood);
  const sheet = mowerSheet();
  addMowerFrame(stood, MAT, paint);
  addMowerBonnet(stood, black, MAT.hole, paint, sheet);
  addMowerNose(stood, black, MAT.hole, MAT.chrome, lensMat, sheet);
  addMowerTower(stood, black, paint, MAT.steel, sheet);
  addMowerFootrests(stood, MAT, paint);
  addMowerDeck(stood, MAT, paint, grassMat);
  addMowerHeightLever(stood, MAT, paletteMaterial('paintedSteel', { colour: 0x8f9290 }));
  addMowerSweeper(stood, MAT, paint, net, grassMat);
  addMowerEngine(stood, MAT, paletteMaterial('paintedSteel', { colour: 0x6b5a4a, wear: 0.8 }), paletteMaterial('plastic', { colour: 0xb57a1e }), rimMat, sheet);
  addMowerLevers(stood, MAT, chokeSymbol(CHOKE_MARK));
  addMowerTap(stood, MAT, paletteMaterial('paintedSteel', { colour: 0xa08840 }));
  for (const o of stood.children.slice()) {
    o.position.y += MOWER_STOOD;
    root.add(o);
  }
  stood.removeFromParent();
  const seat = new THREE.Group();
  seat.name = 'seat';
  seat.position.set(0, MOWER_RIDER.y, MOWER_RIDER.z - 0.03); // a fixed point (tests/fixedPoints.json)
  addMowerSeat(seat, MAT, seatMat, paletteMaterial('plastic', { colour: 0xc99a3e, wear: 0.6 }));
  for (const o of seat.children) if (o instanceof THREE.Mesh) o.geometry.translate(0, MOWER_STOOD - seat.position.y, -seat.position.z);
  root.add(seat);

  // The steering wheel on its column, then the dash on the tower (it doesn't turn with the wheel).
  addMowerSteering(root, MAT);
  const dash = buildDash(dashStyle);
  const D = MOWER_DASH_AT;
  dash.group.position.set(D.at[0], D.at[1], D.at[2]);
  dash.group.rotation.x = D.tilt;
  dash.group.scale.setScalar(D.scale);
  dash.group.userData.keep = true;
  root.add(dash.group);
  const mount = new THREE.Object3D();
  mount.name = 'podMount';
  mount.position.set(0, 0.931 + MOWER_STOOD, 0.106); // on the tower's top, in front of the wheel
  mount.rotation.x = 0.35;
  root.add(mount);
  quad.userData.dash = dash;
  quad.userData.podMount = mount;

  // Anchors for people and the camera: one seat, nobody rides on the back.
  const riderAnchor = new THREE.Object3D();
  riderAnchor.name = 'riderAnchor';
  riderAnchor.position.set(0, MOWER_RIDER.y, MOWER_RIDER.z);
  riderAnchor.userData.perch = { forward: 0, drop: MOWER_RIDER.drop }; // up onto the seat, which is higher than the old one was
  root.add(riderAnchor);
  // Where a girl driving it puts her feet: the balls of them on the footboards' mats, near their front (npc/carFeet.ts places them, #193).
  const ball = [MOWER_FOOT.x, MOWER_FOOT.y + 0.014, MOWER_FOOT.z0 - 0.045] as const;
  addFootPair(root, 'riderAnchor', [...ball], [-ball[0], ball[1], ball[2]]);
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  cameraAnchor.position.set(0, MOWER_RIDER.camera, MOWER_RIDER.z);
  root.add(cameraAnchor);
  const pillionCameraAnchor = new THREE.Object3D();
  pillionCameraAnchor.name = 'pillionCameraAnchor';
  pillionCameraAnchor.position.copy(cameraAnchor.position);
  root.add(pillionCameraAnchor);

  // Wheels sit outside the body so they don't rock with it.
  for (const w of MOWER_LAYOUT.wheels) {
    const wheel = buildWheel(w, rimMat, paint);
    wheel.name = w.name;
    quad.add(wheel);
  }

  addHeadlightBeams(quad);
  addTailLights(quad);
  // Only the lenses and what a job finds by name matter by name, and a named mesh is never merged, so the rest are unnamed and each material's become one draw.
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.named && !o.userData.keep) o.name = '';
  });
  mergeStatic(root);
  mergeStatic(seat);
  for (const n of ['deck', 'heightLever', 'steeringWheel', 'bladeLever']) { const g = root.getObjectByName(n); if (g) mergeStatic(g); }
  // From across the farm its mats, knobs, bolts, belt, hoses and clippings can't be told apart, so they are left out there with the other vehicles' (world/farDetail.ts).
  leaveOutFarOff(root, [MAT.plastic, MAT.steel, MAT.rubber, MAT.chrome, MAT.engine, MAT.engineDark, grassMat]);
  const wheel = root.getObjectByName('steeringWheel');
  wheel?.traverse((o) => { if (o instanceof THREE.Mesh && o.material === MAT.plastic) o.userData.farOff = false; }); // but not its steering wheel
  ageBike(root, [paint], -MOWER_STOOD);
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}
