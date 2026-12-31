import * as THREE from 'three';

// Where a girl's feet go in a car's seats (#610, the back seats #1608): empty markers for npc/carFeet.ts to put the balls of her feet on. A car's seat is
// only about 22 cm above its floor, so the sitting clip's shins, hanging straight down, went 20 cm through it. In front of the passenger's
// seat the two marks lie on the floor's top (or its mat's), a little either side of the seat's middle; at the wheel the left one is on the
// clutch's pad and the right one on the accelerator's, carried with them as they swing. A mark's +Y is the face the sole goes flat on.

/** The top of the cars' cabin floor, in the model's frame: its carpet is a 3 cm slab at 0.26. */
export const CAR_FLOOR_TOP = 0.275;

/** How far in front of the passenger's seat anchor the balls of her feet go: where her shins reach the floor with her thighs as she sits. */
export const FOOT_REACH = 0.78;
/** Metres either side of the seat's middle, a little wider than her hip joints, so her knees stay apart. */
export const FOOT_APART = 0.1;
/** How far in front of the driver's seat anchor the pedals' pads are: both girls reach them with their thighs as they sit (it was 0.9 to 0.94). */
export const PEDAL_REACH = 0.86;
/** How far in front of a back seat's anchor the balls of her feet go: just behind the front seat's frame on the floor, so her knees come up (#1608). */
export const REAR_FOOT_REACH = 0.56;
/**
 * Metres each knee goes out to its side in a back seat (8 in the front, carFeet.js KNEES_OUT): a little wider, so her raised far thigh runs
 * out from under the sash rather than along it. At 0.08 the sash stood 84 mm off Jess in her coat over it; 0.11 and 0.14 both pass (#1608).
 */
export const REAR_KNEES_OUT = 0.11;

/** Radians the marks on the pedals are tipped back from the pads' faces (tipped 0.6 from flat), so her heel comes down on the floor (#610). */
export const PAD_EASE = 0.15;

/** The mark's name for a foot ('L' or 'R') in the seat whose anchor is `anchor` (riderAnchor, seatLeft). */
export const footMarkName = (anchor: string, side: string, variant = ''): string => `foot${side}_${anchor}${variant ? `_${variant}` : ''}`;

type Xyz = readonly number[];
type At = { x: number; z: number };

function mark(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const m = new THREE.Object3D();
  m.name = name;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/**
 * Adds the marks for the seats of a car: `seats` { driver, left } as its body file has them (x, y, z of each seat's anchor), and
 * `matTop` the height of what the passenger's feet stand on (the floor's top, or its mat's). The pedals must be built first (cabModel.js
 * addPedals). `rear` { rearLeft, rearRight } gives the back seats theirs on the floor behind the front seats, where her knees come up (#1608).
 */
export function addFootMarks(root: THREE.Object3D, { seats, matTop, rear = null }: { seats: { left: At }; matTop: number; rear?: Record<string, At> | null }): void {
  // She faces +z, so her left is +x.
  const seat = seats.left;
  mark(root, footMarkName('seatLeft', 'L'), seat.x + FOOT_APART, matTop, seat.z + FOOT_REACH);
  mark(root, footMarkName('seatLeft', 'R'), seat.x - FOOT_APART, matTop, seat.z + FOOT_REACH);
  addPedalMarks(root);
  for (const [anchor, at] of Object.entries(rear ?? {})) {
    const name = `seat${anchor[0].toUpperCase()}${anchor.slice(1)}`;
    mark(root, footMarkName(name, 'L'), at.x + FOOT_APART, matTop, at.z + REAR_FOOT_REACH).userData.kneesOut = REAR_KNEES_OUT;
    mark(root, footMarkName(name, 'R'), at.x - FOOT_APART, matTop, at.z + REAR_FOOT_REACH);
  }
}

/** Where both feet go on the floor in front of a seat: the middle of the two, how far apart, how her knees lie (npc/carFeet.ts FootMarks), and on pedals how far up and tipped back her toes are. */
export interface FloorFeet { x: number; z: number; apart: number; kneesOut: number; kneesOver?: number; up?: number; tilt?: number }

/** Marks for both feet of the seat whose anchor is `anchor`, on the floor at `y`: for a cab whose seats each have their own room (the Crag's, #2330). */
export function addFloorMarks(root: THREE.Object3D, anchor: string, { x, z, apart, kneesOut, kneesOver, up = 0, tilt = 0 }: FloorFeet, y: number): void {
  const feet = [mark(root, footMarkName(anchor, 'L'), x + apart, y + up, z), mark(root, footMarkName(anchor, 'R'), x - apart, y + up, z)];
  for (const foot of feet) foot.rotation.x = -tilt;
  Object.assign(feet[0].userData, { kneesOut, kneesOver });
}

/** The driver's marks, on the pads of the clutch and the accelerator (cabModel.ts addPedals, which must be built first). */
export function addPedalMarks(root: THREE.Object3D): void {
  for (const [pedal, side] of [['pedalClutch', 'L'], ['pedalAccel', 'R']]) {
    const pad = root.getObjectByName(pedal)?.children.find((o) => o instanceof THREE.Group);
    if (!pad) continue;
    // On the pad's face (its box is 16 mm thick), toward its foot: the arm meets the middle of the face, and her toes stop short of it. Laid
    // back a little, as a foot on a pedal has its heel on the floor rather than the whole sole along the pad.
    mark(pad, footMarkName('riderAnchor', side), 0, 0.008, -0.045).rotation.x = PAD_EASE;
  }
}

/** Metres between her two feet, side-saddle, both on the one footrest: the front one forward, the back one behind (#611). */
export const SIDE_APART = 0.12;
/** Side-saddle her knees go together, a little in from where the clip has them, rather than out (npc/carFeet.ts placeFeet). */
const SIDE_KNEES = -0.03;

/**
 * Where her feet go on the back of a quad or a bike (#611): with the sitting clip's legs, hanging straight down from her knees, her shins went
 * 2 to 5 cm into the rear fenders and bulkheads. Astride, each foot goes on the rest on its own side at `[x, y, z]` (and `-x`), its top face
 * in `parent`'s frame; side-saddle (the `sideL` and `sideR` marks: her legs over the left side or the right), both on that side's, one ahead
 * of the other, `sideX` out from the middle. `kneesOut`: how far out her knees go astride, if not as usual. The marks are for the seat whose anchor is named `anchor`.
 */
export function addPillionFootMarks(parent: THREE.Object3D, anchor: string, [x, y, z]: Xyz, sideX = x, kneesOut?: number): void {
  mark(parent, footMarkName(anchor, 'L'), x, y, z).userData.kneesOut = kneesOut;
  mark(parent, footMarkName(anchor, 'R'), -x, y, z);
  // Turned to her left, her right foot is the front one; to her right, her left.
  mark(parent, footMarkName(anchor, 'L', 'sideL'), sideX, y, z - SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(parent, footMarkName(anchor, 'R', 'sideL'), sideX, y, z + SIDE_APART / 2);
  mark(parent, footMarkName(anchor, 'L', 'sideR'), -sideX, y, z + SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(parent, footMarkName(anchor, 'R', 'sideR'), -sideX, y, z - SIDE_APART / 2);
}

/** Marks for both feet of a seat at given points ([x, y, z] each, the top of what she rests them on), as the front rack or a mudguard has them. */
export function addFootPair(parent: THREE.Object3D, anchor: string, left: Xyz, right: Xyz, variant = ''): void {
  mark(parent, footMarkName(anchor, 'L', variant), left[0], left[1], left[2]);
  mark(parent, footMarkName(anchor, 'R', variant), right[0], right[1], right[2]);
}

/**
 * A quad's pillion marks from its own rear bodywork (#611): her feet up on the front corners of the rear fenders, either side of the pillion
 * seat, knees up, as a passenger perched on a high back seat sits; the footwells in front are out of reach past the heel guards that rise
 * behind them. Side-saddle, her feet go together on that side's fender top.
 * `root` is the built quad, its parts named.
 */
export function addQuadPillionMarks(root: THREE.Object3D): void {
  const fender = root.getObjectByName('rearPanel') ?? root.getObjectByName('fender_rl');
  if (!fender) return;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fender);
  const x = Math.min(box.max.x - 0.1, 0.46);
  const top = [x, box.max.y, box.max.z - 0.08];
  mark(root, footMarkName('pillionAnchor', 'L'), top[0], top[1], top[2]);
  mark(root, footMarkName('pillionAnchor', 'R'), -top[0], top[1], top[2]);
  // Side-saddle her feet rest together on that side's fender top, out from the seat: hung down outside it, her shins went through a utility's
  // wheel flare and a sport quad's fender.
  const out = x;
  const low = box.max.y;
  const z = -0.52;
  mark(root, footMarkName('pillionAnchor', 'L', 'sideL'), out, low, z - SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(root, footMarkName('pillionAnchor', 'R', 'sideL'), out, low, z + SIDE_APART / 2);
  mark(root, footMarkName('pillionAnchor', 'L', 'sideR'), -out, low, z + SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(root, footMarkName('pillionAnchor', 'R', 'sideR'), -out, low, z - SIDE_APART / 2);
}

/**
 * Where her feet go sat on a quad's front rack, her legs over the nose (#611): on the top of its bumper (the Bruin's bar, the RB300's lamp
 * cage), either side of its middle. A quad with nothing there leaves them hanging, which clears its nose.
 */
export function addQuadRackMarks(root: THREE.Object3D): void {
  const bumper = root.getObjectByName('bumperBar') ?? root.getObjectByName('cageLoop');
  if (!root.getObjectByName('rackAnchor') || !bumper) return;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(bumper);
  const x = Math.min(box.max.x - 0.08, 0.3);
  const z = box.max.z + 0.1; // the balls of her feet past its front edge, the arch on it: her shins hang straight, clear of the nose behind
  addFootPair(root, 'rackAnchor', [x, box.max.y, z], [-x, box.max.y, z]);
}
