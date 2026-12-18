// The inspection pit made solid (#329): Rapier boxes for its floor round the opening, its walls, its floor and steps (pitShape.ts), over ground
// that terrain.ts has lowered under it, and a plate for the cover that grows and shrinks as it winds. Until the pit is bought the plate fills the
// whole opening, so the barn's floor is whole.

import { pitBoxes, lidBox, coverLength, type Pit, type PitBox } from './pitShape.ts';

/** A Rapier collider's description, as the pit builds one. */
interface PitColliderDesc {
  setTranslation(x: number, y: number, z: number): PitColliderDesc;
  setRotation(q: { x: number, y: number, z: number, w: number }): PitColliderDesc;
  setFriction(f: number): PitColliderDesc;
}

/** Rapier, as the pit makes a box with it. */
export interface PitRapier {
  ColliderDesc: { cuboid(hx: number, hy: number, hz: number): PitColliderDesc };
}

/** The physics world, as the pit adds and takes away its colliders. */
export interface PitPhysics<C = unknown> {
  createCollider(desc: PitColliderDesc): C;
  removeCollider(collider: C, wakeUp: boolean): void;
}

const quat = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export class PitBody<C = unknown> {
  declare physics: PitPhysics<C>;
  declare RAPIER: PitRapier;
  declare pit: Pit;
  declare floorY: number;
  declare colliders: C[];
  declare lid: C | null;
  declare lidCovers: number | null;

  /** `floorY`: the ground's height at the pit, which the barn keeps flat. */
  constructor(physics: PitPhysics<C>, RAPIER: PitRapier, pit: Pit, floorY: number) {
    this.physics = physics;
    this.RAPIER = RAPIER;
    this.pit = pit;
    this.floorY = floorY;
    this.colliders = pitBoxes(pit, floorY).map((b) => this.add(b));
    this.lid = null;
    this.lidCovers = null;
    this.setCover(coverLength(pit));
  }

  add(b: PitBox): C {
    return this.physics.createCollider(
      this.RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.x, b.y, b.z).setRotation(quat(b.yaw)).setFriction(0.9),
    );
  }

  /** The cover's plate over `covered` metres from the -x end; none when it is wound right back. Remade only when it has moved a centimetre. */
  setCover(covered: number): void {
    const end = covered <= 0 || covered >= coverLength(this.pit);
    if (this.lidCovers !== null && (covered === this.lidCovers || (!end && Math.abs(covered - this.lidCovers) < 0.01))) return;
    if (this.lid) this.physics.removeCollider(this.lid, true);
    const b = lidBox(this.pit, this.floorY, covered);
    this.lid = b ? this.add(b) : null;
    this.lidCovers = covered;
  }
}
