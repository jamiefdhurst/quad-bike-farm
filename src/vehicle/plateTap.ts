import * as THREE from 'three';
import { box, merged, put, rib, rod, screwCross, screwHead, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';

// The fuel tap both the RB300 and the Farm 300 really have (#2366), off the RB300's parts drawing: a cast body up against the tank, a square plate
// screwed over its side by two corners, and a pressed lever with a hooked end out through the middle of the plate. Forward is ON, down RES, back OFF.

/** The tap on the left of the quad, its body reaching out to `at`, whose x is the plate's face. `reach` is how far in the body goes to the tank. */
export function buildPlateTap(MAT: MatSet, at: Vec3, reach: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...at);
  const out = new THREE.Matrix4().makeRotationY(Math.PI / 2); // +z of the plate's own frame is out to the left, +x of it back
  put(merged([rod([-reach, 0, 0], [-0.0030, 0, 0], 0.0150, 10), box(0.0120, 0.0300, 0.0300, -0.0085, 0, 0, 0.0020), rod([-0.0120, -0.0050, 0.0120], [-0.0140, -0.0130, 0.0270], 0.0042, 7)]), MAT.engine, g, 'fuelTapBody');
  const corners: Vec3[] = [[-0.0130, 0.0130, 0.0010], [0.0130, -0.0130, 0.0010]];
  put(merged([rib(0.0350, 0.0350, 0.0026, 0, 0, -0.0010), ...corners.map((c) => screwHead(...c, 0.0034))]).applyMatrix4(out), MAT.alloy, g);
  put(merged(corners.flatMap((c) => screwCross(...c, 0.0034))).applyMatrix4(out), MAT.hole, g);
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  g.add(tap);
  put(merged([
    turned([0, 0, 0], [1, 0, 0], [[0.0092, -0.001], [0.0092, 0.0050], [0.0074, 0.0066], [0.0001, 0.0068]], 12),
    box(0.0034, 0.0090, 0.0240, 0.0048, 0, 0.0150, 0.0010), box(0.0110, 0.0100, 0.0034, 0.0086, 0, 0.0268, 0.0010), box(0.0030, 0.0100, 0.0080, 0.0140, 0, 0.0290, 0.0010),
  ]), MAT.steel, tap);
  return g;
}
