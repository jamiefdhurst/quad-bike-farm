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
export const footMarkName = (anchor, side) => `foot${side}_${anchor}`;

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
