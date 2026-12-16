// The vehicle mover's tilt-bed trailer, built once behind the start card and used for every delivery and collection (#1801). Each visit used to
// build a new one with its straps and winch rope, hundreds of geometries in the frame she set off (1,463 things for two deliveries in a smoke run).
// Now the straps are laid over each load's tyres in place (`writeRibbon`), their buckles and hooks moved, and the winch's rope stretched to the
// load's front, so a visit makes nothing. Only one of the deliveries and collections is out at a time (collectionHost.js `otherOut`), and the
// transporter scene borrows it when neither is.

import * as THREE from 'three';
import { buildPlantTrailerModel, PLANT_TRAILER, tieDownPoints } from '../vehicle/plantTrailerModel.js';
import { STRAP, strapPath, ribbonGeometry, writeRibbon, ratchetModel, hookModel, placeFacing, ratchetAt, strapMat, ratchetMat, pickupPlace } from '../vehicle/transporterModel.js';
import { addCable, PART_MAT } from '../vehicle/trailerParts.js';
import { addWinchHook } from '../vehicle/detail/winches.ts';

const STRAP_SETS = 6; // straps it carries: one over each tyre, and no vehicle the mover brings stands on more than six
const STRAP_POINTS = 13; // the points of a strap's path (strapPath's ring, eleven over the tyre, ring)

/** Where the winch's rope starts, under its drum, in the deck's frame. */
function winchFrom(trailer) {
  const winch = trailer.getObjectByName('bed').userData.winch;
  return new THREE.Vector3(0, winch.position.y - 0.02, winch.position.z - 0.08);
}

export class MoverRig {
  constructor() {
    this.trailer = buildPlantTrailerModel();
    this.group = new THREE.Group();
    this.group.name = 'transporter'; // far detail's (world/farDetail.js VEHICLE_NAMES), measured where it is at each look
    this.group.userData.moves = true;
    this.group.add(this.trailer);
    this.bed = this.trailer.getObjectByName('bed');
    this.deck = this.bed.userData.deck;
    this.straps = new THREE.Group();
    this.straps.name = 'straps';
    this.deck.add(this.straps);
    // A strap's webbing (laid to each tyre in place), its buckle and a hook at each end.
    const flat = Array.from({ length: STRAP_POINTS }, (_, i) => [0, 0, i * 0.01]);
    this.sets = Array.from({ length: STRAP_SETS }, () => {
      const strap = new THREE.Mesh(ribbonGeometry(flat), strapMat);
      strap.name = 'strap';
      strap.castShadow = true;
      this.straps.add(strap);
      const set = { strap, ratchet: ratchetModel(), front: hookModel(), rear: hookModel() };
      for (const o of [set.ratchet, set.front, set.rear]) this.straps.add(o);
      return set;
    });
    // The winch's rope, made a metre long down +z and stretched to each load's front, with its stop and hook at the end.
    const tmp = new THREE.Group();
    const { hook, stop } = addWinchHook(tmp, [0, 0, 0], [0, 0, 1], { steel: ratchetMat }, 'winchHook');
    const rope = tmp.getObjectByName('winchRopeOut');
    this.rope = new THREE.Group();
    this.rope.add(rope);
    this.ropeEnd = new THREE.Group();
    for (const o of [stop, hook]) {
      o.position.z -= 1;
      this.ropeEnd.add(o);
    }
    this.hook = hook;
    this.straps.add(this.rope, this.ropeEnd);
    // The breakaway cable from the coupling to the towbar, and the lights' lead looped from the coupling to the socket: drawn only where the pickup stands
    // still on the ball in front of it (the transporter scene), as transporterModel.js `buildTransporter` draws them.
    this.cables = new THREE.Group();
    this.cables.name = 'transporterCables';
    this.cables.visible = false;
    const at = pickupPlace();
    const C = PLANT_TRAILER.coupling;
    addCable(this.cables, [[0.06, C.y + 0.04, C.z - 0.18], [0, 0.36 + at.y, at.z - 2.92]], 0.004, 0.08, PART_MAT.chain);
    addCable(this.cables, [[-0.04, C.y + 0.07, C.z - 0.3], [0.1, C.y + 0.02, C.z - 0.05], [0.14, 0.38 + at.y, at.z - 3.0]], 0.007, 0.12, PART_MAT.cable);
    this.group.add(this.cables);
  }

  /**
   * Straps over `wheels` ([{ name, x, z, radius }], each tyre's middle across and along the deck, standing on it) to the rings ahead of and behind each,
   * and the winch's rope to `front` m along the deck at `height` above it. Returns [{ wheel, points, front, rear }], as `strapWheels` does.
   */
  fit(wheels, front, height) {
    const P = PLANT_TRAILER;
    const rings = tieDownPoints();
    const out = [];
    for (const w of wheels) {
      const path = strapPath({ x: w.x, y: P.deckY + w.radius, z: w.z, r: w.radius }, rings);
      if (!path || out.length >= this.sets.length) continue;
      const set = this.sets[out.length];
      writeRibbon(set.strap.geometry, path.points, STRAP.width);
      const pts = path.points;
      placeFacing(this.straps, set.ratchet, ratchetAt(pts[0], pts[1]), pts[1]);
      placeFacing(this.straps, set.front, pts[0], pts[1]);
      placeFacing(this.straps, set.rear, pts[pts.length - 1], pts[pts.length - 2]);
      out.push({ wheel: w.name, ...path });
    }
    this.sets.forEach((set, i) => {
      for (const o of [set.strap, set.ratchet, set.front, set.rear]) o.visible = i < out.length;
    });
    const from = winchFrom(this.trailer);
    const to = new THREE.Vector3(0, P.deckY + height, front + 0.02);
    this.rope.position.copy(from);
    this.rope.scale.set(1, 1, from.distanceTo(to));
    this.straps.updateMatrixWorld(true);
    this.rope.lookAt(this.straps.localToWorld(to.clone()));
    this.ropeEnd.position.copy(to);
    this.straps.visible = true;
    this.bed.rotation.x = 0;
    return out;
  }
}
