// What the chain, the tow rope and the winch read of a quad they pull (#1891): where a point of it is in the world, whether it is being
// towed, and its physics body to pull on.

import type * as THREE from 'three';

/** A point or a direction. */
export interface XYZ {
  x: number;
  y: number;
  z: number;
}

/** A Rapier body, as the tow kit pulls on it. */
export interface PulledBody {
  applyImpulseAtPoint(impulse: XYZ, point: XYZ, wake: boolean): void;
}

/** A quad on the end of a chain, rope or winch cable (vehicle/quad.ts). */
export interface TowedQuad {
  localToWorld(x: number, y: number, z: number): THREE.Vector3;
  towed?: boolean;
  physics: { body: PulledBody };
  // Who is on it and how fast it goes, for the girl steering what it pulls (npc/towSteer.ts).
  rider?: unknown;
  driver?: unknown;
  speed?: number;
}
