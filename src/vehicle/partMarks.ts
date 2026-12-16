import * as THREE from 'three';

// Empty markers named for the parts a job by hand works on (workshop/handJob.ts PARTS, #222), for the models that build their own carb,
// tap or air cleaner rather than through quadModel.ts's partMark. Nothing is drawn: you point at the part, and it glows where it is.

/** An empty marker named `name` at (x, y, z) in `parent`'s frame. */
export function partMark(parent: THREE.Object3D, name: string, x: number, y: number, z: number): THREE.Object3D {
  const mark = new THREE.Object3D();
  mark.name = name;
  mark.position.set(x, y, z);
  parent.add(mark);
  return mark;
}

/** Where a battery's markers go: each [x, y, z] in its parent's frame. */
export interface BatteryMarks {
  battery: readonly number[];
  red: readonly number[];
  black: readonly number[];
  holdDown?: readonly number[] | null;
}

/**
 * The markers for a battery a job by hand works on (#1468): `battery` its middle (lifted out and lowered in), `red` and `black` its two
 * terminals, and `holdDown` the bar bolted across it (none for a quad's, held by a rubber strap). Each [x, y, z] in `parent`'s frame.
 */
export function markBattery(parent: THREE.Object3D, { battery, red, black, holdDown = null }: BatteryMarks): void {
  const at = (name: string, p: readonly number[]) => partMark(parent, name, p[0], p[1], p[2]);
  at('battery', battery);
  at('batteryRed', red);
  at('batteryBlack', black);
  if (holdDown) at('batteryHoldDown', holdDown);
}

/**
 * A marker named `name` at the middle of the underside of `mesh`'s geometry, carried on the mesh: a carb's float bowl hangs under its
 * body (#1460). Works for a geometry built about its own middle or translated into place.
 */
export function markBelow(mesh: THREE.Mesh, name: string): THREE.Object3D {
  mesh.geometry.computeBoundingBox();
  const b = mesh.geometry.boundingBox;
  if (!b) throw new TypeError(`markBelow: ${name}'s geometry has no bounds`);
  return partMark(mesh, name, (b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
}
