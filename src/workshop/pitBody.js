// The inspection pit made solid (#329): Rapier boxes for its floor round the opening, its walls, its floor and steps (pitShape.js), over ground
// that terrain.js has lowered under it, and a plate for the cover that grows and shrinks as it winds. Until the pit is bought the plate fills the
// whole opening, so the barn's floor is whole.

import { pitBoxes, lidBox, coverLength } from './pitShape.js';

const quat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export class PitBody {
  /** `floorY`: the ground's height at the pit, which the barn keeps flat. */
  constructor(physics, RAPIER, pit, floorY) {
    this.physics = physics;
    this.RAPIER = RAPIER;
    this.pit = pit;
    this.floorY = floorY;
    this.colliders = pitBoxes(pit, floorY).map((b) => this.add(b));
    this.lid = null;
    this.lidCovers = null;
    this.setCover(coverLength(pit));
  }

  add(b) {
    return this.physics.createCollider(
      this.RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.x, b.y, b.z).setRotation(quat(b.yaw)).setFriction(0.9),
    );
  }

  /** The cover's plate over `covered` metres from the -x end; none when it is wound right back. Remade only when it has moved a centimetre. */
  setCover(covered) {
    const end = covered <= 0 || covered >= coverLength(this.pit);
    if (this.lidCovers !== null && (covered === this.lidCovers || (!end && Math.abs(covered - this.lidCovers) < 0.01))) return;
    if (this.lid) this.physics.removeCollider(this.lid, true);
    const b = lidBox(this.pit, this.floorY, covered);
    this.lid = b ? this.add(b) : null;
    this.lidCovers = covered;
  }
}
