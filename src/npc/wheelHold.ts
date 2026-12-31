import * as THREE from 'three';

// How a girl's hands go round a steering wheel's rim as she drives (#2342). On handlebars her fingers go forward over the bar; at the
// sides of a wheel the rim runs forward too, so there they lay along it, open. Here they go across the rim wherever it has turned to.

export const WHEEL_CURL = 1.45; // radians a finger joint: closed round a rim 3 cm thick
const ALONG = 0.8; // how much of what would lie along the rim is taken out of the way her fingers point
const _along = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Whether a grip is a place on a wheel's rim (an empty the wheel holds) rather than a handlebar's rubber (a mesh). */
export function isWheelGrip(grip: THREE.Object3D): boolean {
  return !(grip instanceof THREE.Mesh);
}

/** Which way her fingers point on the rim at `grip`, in the vehicle's frame (turned by `vehicle` in the world): in over it, down and a little forward. */
export function wheelFingers(out: THREE.Vector3, grip: THREE.Object3D, side: number, vehicle: THREE.Quaternion): THREE.Vector3 {
  out.set(-side * 0.7, -0.75, 0.4).normalize();
  _along.set(0, 0, 1).transformDirection(grip.matrixWorld).applyQuaternion(_q.copy(vehicle).invert());
  return out.addScaledVector(_along, -ALONG * out.dot(_along)).normalize();
}
