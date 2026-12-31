import type * as THREE from 'three';
import type { Vec3 } from './detail/moulded.ts';

// Where the kit fitted to a quad goes, for a body its usual places don't suit (#2331): the Farm 300's nose, bumper and rack are the real one's shape, so its
// spotlamps, light bar and L plate stand on those and not where the other quads' are. A body says so on its bodyRoot; the kit's own modules read it.

export interface KitFit {
  /** The spotlamps: the tube their stalks clamp to, how far over it a lamp's middle is, and how far ahead of it a lamp's back is; `x` is how far out they stand, where the lamps' own places won't do. */
  spot?: { y: number; z: number; rise: number; back: number; x?: number };
  /** The light bar's feet: half the space between them, and the rack's top where they bolt on. */
  rail?: { x: number; y: number; z: number };
  /** The light bar's wire, from its back along the rack to the steering column, tied at each point between. */
  wire?: Vec3[];
  /** The light bar's switch box, in the handlebars' frame, and the middle of the tube it is clamped to. */
  toggle?: { x: number; y: number; z: number; tubeY: number };
  /** An L plate. */
  lPlate?: PlateAt;
}

/** Where the middle of an L plate goes on the back of a body, how far its top leans in, and how far it is turned out to the right of the machine, where the panel is (radians). */
export interface PlateAt { x: number; y: number; z: number; lean: number; turn?: number }

/** Where one lies on the back of each quad: its tapes on a panel or a bar, nothing through its face and the tail lamp clear. Found by rays over each model's back. */
export const L_PLATE_AT: Record<string, PlateAt> = {
  utility: { x: 0, y: 0.57, z: -0.899, lean: 0.35 }, // on the toolbox under the lamp, over the drawbar's struts
  bruin: { x: 0, y: 0.65, z: -0.9602, lean: 0.17 }, // from the lower edge of the tail, under the lamp
  ursa: { x: 0.31, y: 0.765, z: -0.9088, lean: 0, turn: -0.13 }, // hung from the edge of its tail beside the lamp, on the side the silencer isn't
  rb300: { x: 0, y: 0.7385, z: -0.9065, lean: 0 }, // hung from the hoop round its toolbox, between the lamps
  hornet: { x: 0, y: 0.565, z: -0.816, lean: 0 }, // on the black flap under its tail lamp
  racer: { x: -0.235, y: 0.742, z: -0.699, lean: 0, turn: 0.17 }, // from the tail's edge on the right, clear of the lamp, the grab loop and the silencer
  junior: { x: 0, y: 0.52, z: -0.8945, lean: 0 }, // hung from the loop at its tail, under the stop cord
  t185: { x: 0.26, y: 0.58, z: -0.8385, lean: 0.3 }, // on the flap behind the left tyre, clear of the lamp in its loop
  clipper: { x: 0, y: 0.69, z: -1.620, lean: 0.38 }, // on the net at the back of its collector, over the lamps
};

/** What a model's body says of its kit, or nothing. */
export function kitFit(model: THREE.Object3D): KitFit {
  const fit: KitFit | undefined = (model.getObjectByName('bodyRoot') ?? model).userData.kitFit;
  return fit ?? {};
}
