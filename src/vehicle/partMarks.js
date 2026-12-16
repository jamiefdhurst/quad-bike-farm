import * as THREE from 'three';

// Empty markers named for the parts a job by hand works on (workshop/handJob.ts PARTS, #222), for the models that build their own carb,
// tap or air cleaner rather than through quadModel.js's partMark. Nothing is drawn: you point at the part, and it glows where it is.

/** An empty marker named `name` at (x, y, z) in `parent`'s frame. */
export function partMark(parent, name, x, y, z) {
  const mark = new THREE.Object3D();
  mark.name = name;
  mark.position.set(x, y, z);
  parent.add(mark);
  return mark;
}

/**
 * The markers for a battery a job by hand works on (#1468): `battery` its middle (lifted out and lowered in), `red` and `black` its two
 * terminals, and `holdDown` the bar bolted across it (none for a quad's, held by a rubber strap). Each [x, y, z] in `parent`'s frame.
 * @param {import('three').Object3D} parent
 * @param {{ battery: number[], red: number[], black: number[], holdDown?: number[] | null }} marks
 */
export function markBattery(parent, { battery, red, black, holdDown = null }) {
  partMark(parent, 'battery', ...battery);
  partMark(parent, 'batteryRed', ...red);
  partMark(parent, 'batteryBlack', ...black);
  if (holdDown) partMark(parent, 'batteryHoldDown', ...holdDown);
}

/**
 * A marker named `name` at the middle of the underside of `mesh`'s geometry, carried on the mesh: a carb's float bowl hangs under its
 * body (#1460). Works for a geometry built about its own middle or translated into place.
 */
export function markBelow(mesh, name) {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  return partMark(mesh, name, (b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
}
