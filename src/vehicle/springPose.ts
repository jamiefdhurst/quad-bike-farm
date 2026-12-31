import type * as THREE from 'three';

// How a bike's parts follow its back wheel up and down (#2340, shared with the farm bike in #2339): drawn with the springs hanging, posed each frame.

/** Turns `part` about `from` ([y, z], a sprocket or a pivot) so that what is drawn reaching to `end` (the axle) reaches it `up` metres higher, a little longer or shorter as our wheel goes straight up and down. */
export function reachAxle(part: THREE.Object3D, up: number, [y, z]: readonly [number, number], end: readonly [number, number]): void {
  const [dz, was, now] = [z - end[1], end[0] - y, end[0] + up - y];
  const turn = Math.atan2(now, dz) - Math.atan2(was, dz);
  const long = Math.hypot(now, dz) / Math.hypot(was, dz);
  part.rotation.x = turn;
  part.scale.set(1, long, long);
  part.position.set(0, y - long * (y * Math.cos(turn) - z * Math.sin(turn)), z - long * (y * Math.sin(turn) + z * Math.cos(turn)));
}
