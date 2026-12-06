import * as THREE from 'three';

// Where a girl's feet go in a car's front seats (#610): empty markers for npc/carFeet.js to put the balls of her feet on. A car's seat is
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

/** Radians the marks on the pedals are tipped back from the pads' faces (tipped 0.6 from flat), so her heel comes down on the floor (#610). */
export const PAD_EASE = 0.15;

/** The mark's name for a foot ('L' or 'R') in the seat whose anchor is `anchor` (riderAnchor, seatLeft). */
export const footMarkName = (anchor, side, variant = '') => `foot${side}_${anchor}${variant ? `_${variant}` : ''}`;

function mark(parent, name, x, y, z) {
  const m = new THREE.Object3D();
  m.name = name;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

/**
 * Adds the marks for the front seats of a car: `seats` { driver, left } as its body file has them (x, y, z of each seat's anchor), and
 * `matTop` the height of what the passenger's feet stand on (the floor's top, or its mat's). The pedals must be built first (cabModel.js
 * addPedals). The back seats have none yet: there her knees have to come up, which the worn belts aren't laid for (#1608).
 */
export function addFootMarks(root, { seats, matTop }) {
  // She faces +z, so her left is +x.
  const seat = seats.left;
  mark(root, footMarkName('seatLeft', 'L'), seat.x + FOOT_APART, matTop, seat.z + FOOT_REACH);
  mark(root, footMarkName('seatLeft', 'R'), seat.x - FOOT_APART, matTop, seat.z + FOOT_REACH);
  for (const [pedal, side] of [['pedalClutch', 'L'], ['pedalAccel', 'R']]) {
    const pad = root.getObjectByName(pedal)?.children.find((o) => o.isGroup);
    if (!pad) continue;
    // On the pad's face (its box is 16 mm thick), toward its foot: the arm meets the middle of the face, and her toes stop short of it. Laid
    // back a little, as a foot on a pedal has its heel on the floor rather than the whole sole along the pad.
    mark(pad, footMarkName('riderAnchor', side), 0, 0.008, -0.045).rotation.x = PAD_EASE;
  }
}

/** Metres between her two feet, side-saddle, both on the one footrest: the front one forward, the back one behind (#611). */
export const SIDE_APART = 0.12;
/** Side-saddle her knees go together, a little in from where the clip has them, rather than out (npc/carFeet.js placeFeet). */
const SIDE_KNEES = -0.03;

/**
 * Where her feet go on the back of a quad or a bike (#611): with the sitting clip's legs, hanging straight down from her knees, her shins went
 * 2 to 5 cm into the rear fenders and bulkheads. Astride, each foot goes on the rest on its own side at `[x, y, z]` (and `-x`), its top face
 * in `parent`'s frame; side-saddle (the `sideL` and `sideR` marks: her legs over the left side or the right), both on that side's, one ahead
 * of the other, `sideX` out from the middle. The marks are for the seat whose anchor is named `anchor`.
 */
export function addPillionFootMarks(parent, anchor, [x, y, z], sideX = x) {
  mark(parent, footMarkName(anchor, 'L'), x, y, z);
  mark(parent, footMarkName(anchor, 'R'), -x, y, z);
  // Turned to her left, her right foot is the front one; to her right, her left.
  mark(parent, footMarkName(anchor, 'L', 'sideL'), sideX, y, z - SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(parent, footMarkName(anchor, 'R', 'sideL'), sideX, y, z + SIDE_APART / 2);
  mark(parent, footMarkName(anchor, 'L', 'sideR'), -sideX, y, z + SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(parent, footMarkName(anchor, 'R', 'sideR'), -sideX, y, z - SIDE_APART / 2);
}

/** Marks for both feet of a seat at given points ([x, y, z] each, the top of what she rests them on), as the front rack or a mudguard has them. */
export function addFootPair(parent, anchor, left, right, variant = '') {
  mark(parent, footMarkName(anchor, 'L', variant), ...left);
  mark(parent, footMarkName(anchor, 'R', variant), ...right);
}

/**
 * A quad's pillion marks from its own rear bodywork (#611): her feet up on the front corners of the rear fenders, either side of the pillion
 * seat, knees up, as a passenger perched on a high back seat sits; the footwells in front are out of reach past the heel guards that rise
 * behind them. Side-saddle, her feet go together on that side's fender top on a utility, and hang outside a sport quad's narrow fender.
 * `root` is the built quad, its parts named.
 */
export function addQuadPillionMarks(root) {
  const fender = root.getObjectByName('rearPanel') ?? root.getObjectByName('fender_rl');
  if (!fender) return;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(fender);
  const x = Math.min(box.max.x - 0.1, 0.46);
  const top = [x, box.max.y, box.max.z - 0.08];
  mark(root, footMarkName('pillionAnchor', 'L'), ...top);
  mark(root, footMarkName('pillionAnchor', 'R'), -top[0], top[1], top[2]);
  // A utility's wide deck has its wheel's flare under it, so her feet rest on its top, out from the seat; a sport quad's narrow fender
  // leaves room to hang them down outside it.
  const deck = fender.name === 'rearPanel';
  const out = deck ? x : box.max.x + 0.12;
  const low = deck ? box.max.y : box.max.y - 0.32;
  const z = deck ? -0.52 : box.max.z - 0.12;
  mark(root, footMarkName('pillionAnchor', 'L', 'sideL'), out, low, z - SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(root, footMarkName('pillionAnchor', 'R', 'sideL'), out, low, z + SIDE_APART / 2);
  mark(root, footMarkName('pillionAnchor', 'L', 'sideR'), -out, low, z + SIDE_APART / 2).userData.kneesOut = SIDE_KNEES;
  mark(root, footMarkName('pillionAnchor', 'R', 'sideR'), -out, low, z - SIDE_APART / 2);
}

/**
 * Where her feet go sat on a quad's front rack, her legs over the nose (#611): on the top of its bumper (the Bruin's bar, the RB300's lamp
 * cage), either side of its middle. A quad with nothing there leaves them hanging, which clears its nose.
 */
export function addQuadRackMarks(root) {
  const bumper = root.getObjectByName('bumperBar') ?? root.getObjectByName('cageLoop');
  if (!root.getObjectByName('rackAnchor') || !bumper) return;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(bumper);
  const x = Math.min(box.max.x - 0.08, 0.3);
  const z = box.max.z + 0.1; // the balls of her feet past its front edge, the arch on it: her shins hang straight, clear of the nose behind
  addFootPair(root, 'rackAnchor', [x, box.max.y, z], [-x, box.max.y, z]);
}
