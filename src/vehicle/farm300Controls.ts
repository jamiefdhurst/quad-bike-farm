import { part } from './part.ts';
import type * as THREE from 'three';

// How every quad's switch pod and throttle are posed: whatever built them, the game works lightsRocker, beamRocker, stopRocker, startButton and
// thumbThrottle by name. The builders are each vehicle's own (the red's are in farm300Bars.ts, #2366). In the bars' frame, +X the rider's left, the rider along -Z.

/** How far a pod's rockers tip, in radians, and how far a sliding choke goes, in metres. */
export const POD = { rock: 0.18, slide: 0.03 };

/** Poses the pod: the lights rocker (ON: bottom in), the HI / LO rocker (HI: top in), the stop rocker (RUN when the key is on) and the start button. */
export function poseBarPod(model: THREE.Object3D, { lights = 'low', keyOn = false, cranking = false }: { lights?: string; keyOn?: unknown; cranking?: unknown } = {}): void {
  const parts = (model.userData.barPod ??= {
    lights: model.getObjectByName('lightsRocker'),
    beam: model.getObjectByName('beamRocker'),
    stop: model.getObjectByName('stopRocker'),
    start: model.getObjectByName('startButton'),
  });
  if (!parts.lights) return;
  if (!parts.stop) {
    parts.lights.rotation.x = lights === 'off' ? -POD.rock : POD.rock; // a plain on / off rocker (the yellow's): top in for off, bottom in for on
    return;
  }
  if (parts.lights.userData.sideways) {
    parts.lights.rotation.y = lights === 'high' ? POD.rock : lights === 'off' ? -POD.rock : 0; // the RB300's: OFF left, dipped in the middle, main beam right
  } else if (parts.beam) {
    parts.lights.rotation.x = lights === 'off' ? -POD.rock : POD.rock;
    parts.beam.rotation.x = lights === 'high' ? -POD.rock : POD.rock;
  } else {
    parts.lights.rotation.x = lights === 'high' ? -POD.rock : lights === 'off' ? POD.rock : 0; // the blue's one rocker: HI at the top (top in), LO in the middle, OFF at the bottom
  }
  parts.stop.rotation.y = keyOn ? 0.14 : -0.14;
  parts.start.userData.z0 ??= parts.start.position.z;
  parts.start.position.z = parts.start.userData.z0 - (cranking ? 0.004 : 0);
}

/** Poses the thumb throttle: `amount` 0..1, the paddle pushed forward and down by the thumb. */
export function poseThumbThrottle(model: THREE.Object3D, amount: number): void {
  const lever = part(model, 'thumbThrottle');
  if (lever && lever.userData.keep) lever.rotation.x = amount * 0.5;
}
