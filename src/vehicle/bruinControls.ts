import type * as THREE from 'three';

// How the drive lever by your left knee is posed, on the two quads that have one (#919): on the real ones it is the whole gear lever, and here it works
// only the range, as their reverse is the button on the bars. Each quad builds its own by the name `rangeLever` (bruinBars.ts, ursaBars.ts).

/** How far it leans, forward for H and back for L. */
const LEAN = 0.3;

/** Leans the range lever forward in H and back in L (the Bruin's and the Ursa's). */
export function poseRangeLever(model: THREE.Object3D, low: unknown): void {
  const lever = (model.userData.rangeLever ??= model.getObjectByName('rangeLever') ?? false);
  if (lever) lever.rotation.x = low ? -LEAN : LEAN;
}
