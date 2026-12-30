import * as THREE from 'three';
import { box, merged, put, rib, rod, screwCross, screwHead, turned } from './barPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import type { MatSet } from './detail/parts.ts';

// The fuel tap both the RB300 and the Farm 300 really have (#2366), off the RB300's parts drawing: a cast body up against the tank, a square plate
// screwed over its side by two corners, and a pressed lever with a hooked end out through the middle of the plate. Forward is ON, down RES, back OFF.
// And the round knob on a plate that the Hornet and the Adder have (#2367).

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

/**
 * The two sport quads' tap (#2367), off a close photo of the Hornet's: a cast body behind its silver plate, its neck up into the tank, two screws in the plate's corners, and a
 * round black knob with a finger's bar across it that points the way it is turned. `side` +1 on the left; `at` is where the farm's tap always was.
 */
export function buildKnobTap(root: THREE.Object3D, MAT: MatSet, [x, y, z]: Vec3, side: number): void {
  const out = new THREE.Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(x, y, z); // +z of it is out of the quad's side
  put(merged([rod([0, 0, -0.0300], [0, 0, 0.0200], 0.0135, 10), rib(0.0300, 0.0240, 0.0200, 0, 0, -0.0120), rod([0, -0.0100, -0.0040], [0, -0.0190, -0.0040], 0.0060, 8), rod([0, 0.0100, -0.0120], [0, 0.0420, -0.0120], 0.0085, 6)]).applyMatrix4(out), MAT.engine, root, 'fuelTapBody');
  const corners: Vec3[] = [[-0.0185, 0.0160, 0.0250], [0.0185, -0.0120, 0.0250]];
  put(merged([box(0.0440, 0.0400, 0.0030, 0, 0.0020, 0.0232, 0.0006), ...corners.map((c) => screwHead(...c, 0.0034))]).applyMatrix4(out), MAT.alloy, root);
  put(merged(corners.flatMap((c) => screwCross(...c, 0.0034))).applyMatrix4(out), MAT.hole, root);
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(x + side * 0.033, y, z);
  root.add(tap);
  // Forward is ON: the bar's long end and its white-ended pointer are that way.
  put(merged([
    turned([side * -0.0085, 0, 0], [side, 0, 0], [[0.0150, 0], [0.0150, 0.0060], [0.0135, 0.0080], [0.0001, 0.0080]], 14),
    box(0.0120, 0.0080, 0.0330, side * 0.0045, 0, 0.0030, 0.0018), ...[-0.0060, 0.0020, 0.0100].map((d) => rib(0.0130, 0.0094, 0.0018, side * 0.0040, 0, d)),
  ]), MAT.plastic, tap);
}
