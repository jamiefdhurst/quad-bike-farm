import * as THREE from 'three';
import { MAT, addHeadlightBeams, addTailLights } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { stained } from './ploverModel.ts';
import { AG_WHEELS, AG_BARS_AT, AG_RIDER, AG_PILLION, AG_PILLION_PEGS, AG_STRAP } from './shepherdBody.ts';
import { addPillionFootMarks } from './footMarks.ts';
import { ageBike } from './ploverPanels.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { trimMaterial } from './detail/trim.ts';
import { addShepherdFrame, addShepherdPegs, addShepherdStands, buildShepherdFork, buildShepherdRearHub, buildShepherdSpin, poseShepherdSprings, poseShepherdStands } from './shepherdChassis.ts';
import { addShepherdEngine } from './shepherdEngine.ts';
import { addShepherdFrontFender, addShepherdRear, addShepherdSeat, addShepherdTank } from './shepherdPanels.ts';
import { addShepherdBars } from './shepherdBars.ts';

// The farm bike (#75): the Ridgeback Shepherd 200, a shepherd's trail bike (shepherdBody.ts has the numbers; its
// panels, chassis, engine, bars and dash are in files of their own). Same named parts as a quad's model so Quad drives it unchanged (see quadModel.ts). It has two wheels in a line and leans: the chassis
// rolls under the balance in bikeLean.ts (`userData.bike` tells Quad to run it). The whole front end turns about the bars' vertical axis
// (`userData.steerPivotZ`, which quad.ts reads). It is the first two-wheeler with room on the back: a `pillionAnchor` on the long dual seat, with
// a grab strap's two ends (`pillionGripLeft` and `pillionGripRight`, out of the girls' reach) and her own pegs.
//
// +Z is forward and +X is the rider's left.

export const AG_GROUND_OFFSET = -0.44; // chassis origin to the ground at rest, metres
const R = AG_WHEELS.radius; // wheel radius
const REST = 0.12; // suspension rest length: matches the spec's suspensionRestLength
const wheelY = R + REST + AG_GROUND_OFFSET; // where each suspension mount sits in the chassis frame

/** Where the wheels, their mounts and the bodywork box are, for QuadPhysics. Two wheels in a line; bikeLean.js holds it up. */
export const AG_LAYOUT = {
  wheels: [
    { name: 'wheel_fl', x: 0, z: AG_WHEELS.frontZ, front: true },
    { name: 'wheel_rl', x: 0, z: AG_WHEELS.rearZ, front: false },
  ],
  topY: wheelY,
  chassis: { hx: 0.18, hy: 0.25, hz: 0.8, y: 0.22 },
};

/** The invisible box you look at to get on. */
export const AG_PROXY = { w: 0.9, h: 1.35, d: 2.0 };

/** The bright tube of its bars, its racks and its guards, the swing arm and the fork's legs: painted silver. */
const SILVER = paletteMaterial('paintedSteel', { colour: 0x9da1a4 });
/** The engine's castings and its covers, taking their oil and dirt from the shades on their points (ageBike). */
const CASTINGS = stained(MAT.engine);
const COVERS = stained(MAT.alloy);
const TWINE = paletteMaterial('plastic', { colour: 0xe2702a }); // a loop of baler twine on the rack

/**
 * Leaves out the triangles nobody can see: a piece turned about an axis closes its end at a tenth of a millimetre from it, so every other triangle there has two
 * corners on top of each other. The ring of those corners is drawn in to its middle, so no slit is left. What the clock and the chain share with other bikes is
 * left alone. (These paid for the gaiters' folds and the front hub's flange.)
 */
function dropSlivers(o: THREE.Object3D, done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()): void {
  if (o.name === 'dash' || o.name === 'chainDrive') return;
  const from: unknown = o instanceof THREE.Mesh ? o.geometry : null;
  if (o instanceof THREE.Mesh && from instanceof THREE.BufferGeometry && done.has(from)) o.geometry = done.get(from);
  else if (o instanceof THREE.Mesh && from instanceof THREE.BufferGeometry && !from.groups.length) {
    const { index } = from;
    const at = Array.from({ length: from.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(from.attributes.position, i));
    const kept: number[] = [];
    const ends: THREE.Vector3[] = []; // a corner of each one left out, by its closed end
    const n = index ? index.count : at.length;
    for (let i = 0; i < n; i += 3) {
      const [p, q, r] = [i, i + 1, i + 2].map((k) => (index ? index.getX(k) : k));
      const close = [[p, q], [q, r], [r, p]].find(([a, b]) => at[a].distanceTo(at[b]) < SLIVER);
      if (!close) kept.push(p, q, r);
      else if (!ends.some((e) => e.distanceTo(at[close[0]]) < SLIVER)) ends.push(at[close[0]].clone());
    }
    if (kept.length < n) {
      const g = from.clone().setIndex(kept);
      for (const end of ends) {
        const ring = at.flatMap((v, i) => (v.distanceTo(end) < SLIVER ? [i] : []));
        const middle = new THREE.Box3().setFromPoints(ring.map((i) => at[i])).getCenter(new THREE.Vector3());
        for (const i of ring) g.attributes.position.setXYZ(i, middle.x, middle.y, middle.z);
      }
      o.geometry = index ? g : g.toNonIndexed();
      done.set(from, o.geometry);
    }
  }
  for (const child of o.children) dropSlivers(child, done);
}
/** Two corners nearer than this, in metres, are one: the ring is 0.2 mm across. */
const SLIVER = 0.00025;

function buildWheel(w: { front: boolean }) {
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  buildShepherdSpin(spin, MAT, w.front);
  if (w.front) buildShepherdFork(wheel, MAT, SILVER);
  else buildShepherdRearHub(wheel, MAT);
  mergeStatic(wheel);
  return wheel;
}

export function buildAgModel({ bodyColor = 0x2f5fa0, dashStyle = 'trail' }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, vertexColors: true, roughness: 0.36, side: THREE.DoubleSide });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.10, metalness: 0.15, emissive: 0x000000 });
  const { h, s } = new THREE.Color(bodyColor).getHSL({ h: 0, s: 0, l: 0 });
  const seatMat = trimMaterial('vinyl', s > 0.3 && h > 0.55 && h < 0.7 ? 0x38357f : 0x232326, { roughness: 0.62 }); // navy with the blue, as the real one's is, and black with the others; its own so frost on one seat is not on them all
  seatMat.side = THREE.DoubleSide;
  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  quad.userData.bike = true;
  quad.userData.roundPanels = true; // its rust is laid in small squares (rustyDamage.ts)
  quad.userData.steerGain = 1; // the bars and the front wheel turn together, about the same axis
  quad.userData.steerPivotZ = AG_BARS_AT[2];
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);

  const { arm, chain } = addShepherdFrame(root, MAT, SILVER);
  addShepherdTank(root, MAT, paint);
  addShepherdSeat(root, MAT, seatMat);
  addShepherdRear(root, MAT, paint, SILVER, TWINE);
  addShepherdEngine(root, { ...MAT, engine: CASTINGS, alloy: COVERS });
  addShepherdPegs(root, MAT);
  const stands = addShepherdStands(root, MAT);
  quad.userData.stand = (down: number, wheelAt: readonly number[]) => poseShepherdStands(stands, down, wheelAt); // quad.ts says how far down they are
  addPillionFootMarks(root, 'pillionAnchor', [AG_PILLION_PEGS.x + 0.07, AG_PILLION_PEGS.y + 0.01, AG_PILLION_PEGS.z], 0.32); // her feet on the ends of her own pegs, her right shin clear of the silencer's guard, and side-saddle out past it (#611)

  // The bars and the upper fork, turning with the steering; the headlamp, the front rack and mudguard, the speedo and the pod's mount are on them.
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  bars.position.set(AG_BARS_AT[0], AG_BARS_AT[1], AG_BARS_AT[2]);
  const gaiters = addShepherdBars(bars, MAT, lensMat, SILVER);
  addShepherdFrontFender(bars, MAT, paint);
  const dash = buildDash(dashStyle);
  const place = DASH_PLACE[dashStyle] ?? DASH_PLACE.trail;
  dash.group.position.set(0, 0.1, 0.0);
  dash.group.rotation.x = place.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  bars.userData.dash = dash;
  const hands = new THREE.Object3D();
  hands.name = 'riderHands';
  bars.add(hands);
  const mount = new THREE.Object3D();
  mount.name = 'podMount';
  mount.position.set(0, 0.13, -0.03);
  mount.rotation.x = 0.35;
  bars.add(mount);
  bars.userData.podMount = mount;
  root.add(bars);
  quad.userData.dash = bars.userData.dash;
  quad.userData.podMount = bars.userData.podMount;

  // Anchors for people and the camera: the rider at the front of the long seat, and her behind.
  const riderAnchor = new THREE.Object3D();
  riderAnchor.name = 'riderAnchor';
  riderAnchor.position.set(0, AG_RIDER.y, AG_RIDER.z);
  root.add(riderAnchor);
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  cameraAnchor.position.set(0, AG_RIDER.camera, AG_RIDER.z);
  root.add(cameraAnchor);
  const pillionAnchor = new THREE.Object3D();
  pillionAnchor.name = 'pillionAnchor';
  pillionAnchor.position.set(0, AG_PILLION.y, AG_PILLION.z);
  // The seat rises to a hump behind (#2339), the front of the rack beside it: she sits up on it.
  pillionAnchor.userData.perch = { forward: 0, drop: -AG_PILLION.lift };
  root.add(pillionAnchor);
  const pillionCameraAnchor = new THREE.Object3D();
  pillionCameraAnchor.name = 'pillionCameraAnchor';
  pillionCameraAnchor.position.set(0, AG_PILLION.camera, AG_PILLION.z);
  root.add(pillionCameraAnchor);
  // The strap's two ends, where her hands go when nobody is in front of her.
  for (const s of [-1, 1]) {
    const grip = new THREE.Object3D();
    grip.name = s > 0 ? 'pillionGripLeft' : 'pillionGripRight';
    grip.position.set(s * AG_STRAP.half, AG_STRAP.y - 0.004, AG_STRAP.z);
    grip.userData.strap = true;
    root.add(grip);
  }

  // Wheels sit outside the body so they don't rock with it.
  for (const w of AG_LAYOUT.wheels) {
    const wheel = buildWheel(w);
    wheel.name = w.name;
    quad.add(wheel);
    if (w.front) quad.userData.suspension = { links: [], shocks: [], follow: (wheelAt: readonly number[]) => poseShepherdSprings({ gaiters, arm, chain }, wheel, wheelAt) };
  }

  addHeadlightBeams(quad);
  addTailLights(quad);
  quad.userData.tailMaterial.color.setHex(0xa3181a); // its lens is a clear red one, bright with the lamp off
  mergeStatic(root);
  mergeStatic(bars);
  dropSlivers(quad);
  ageBike(root, [paint, CASTINGS, COVERS]);
  // From across the farm its cables, small castings and clips aren't to be made out, nor the chain shut in its case, so they are left out there (world/farDetail.ts).
  const FINE: THREE.Material[] = [MAT.steel, MAT.rubber, MAT.plastic, MAT.hole, COVERS];
  for (const o of [...root.children, ...bars.children, ...chain.children]) {
    if (o instanceof THREE.Mesh && (o.name === 'chain' || (!/^(grip|peg|badge|mudFlap|numberPlate|exhaustPipe)/.test(o.name) && FINE.includes(o.material)))) o.userData.farOff = true;
  }
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = !(o.userData.farOff || o.material === CASTINGS || /^(tankFlash|badge|chain|silencerBaffle)$/.test(o.name)); // what stands inside the outline adds nothing to its shadow
      o.receiveShadow = true;
    }
  });
  return quad;
}
