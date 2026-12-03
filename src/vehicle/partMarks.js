import * as THREE from 'three';

// Empty markers named for the parts a job by hand works on (workshop/handJob.js PARTS, #222), for the models that build their own carb,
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
 * A marker named `name` at the middle of the underside of `mesh`'s geometry, carried on the mesh: a carb's float bowl hangs under its
 * body (#1460). Works for a geometry built about its own middle or translated into place.
 */
export function markBelow(mesh, name) {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  return partMark(mesh, name, (b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
}
