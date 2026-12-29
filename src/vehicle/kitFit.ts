import type * as THREE from 'three';
import type { Vec3 } from './detail/moulded.ts';

// Where the kit fitted to a quad goes, for a body its usual places don't suit (#2331): the Farm 300's nose, bumper and rack are the real one's shape, so its
// spotlamps, light bar and L plate stand on those and not where the other quads' are. A body says so on its bodyRoot; the kit's own modules read it.

export interface KitFit {
  /** The spotlamps: the tube their stalks clamp to, how far over it a lamp's middle is, and how far ahead of it a lamp's back is. */
  spot?: { y: number; z: number; rise: number; back: number };
  /** The light bar's feet: half the space between them, and the rack's top where they bolt on. */
  rail?: { x: number; y: number; z: number };
  /** The light bar's wire, from its back along the rack to the steering column, tied at each point between. */
  wire?: Vec3[];
  /** How high the middle of an L plate is, clear of the lamp. */
  lPlateY?: number;
}

/** What a model's body says of its kit, or nothing. */
export function kitFit(model: THREE.Object3D): KitFit {
  const fit: KitFit | undefined = (model.getObjectByName('bodyRoot') ?? model).userData.kitFit;
  return fit ?? {};
}
