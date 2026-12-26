import * as THREE from 'three';
import { add } from './cabModel.ts';
import type { Skin } from './carSkin.ts';
import { mirrored, panelGeometry } from './skinPanels.ts';
import type { Panel } from './skinPanels.ts';

// How a vehicle's cut panels (skinPanels.ts) and the small things bolted to them go on its model (#2329): the Finch's and the Crag's both.

/** One cut piece on `parent`, its points measured from `from` (a door's hinge, say). */
export function putPanel(parent: THREE.Object3D, piece: Panel, mat: THREE.Material, name?: string, from: readonly number[] = [0, 0, 0]): THREE.Mesh {
  return add(panelGeometry(piece, [from[0], from[1], from[2]]), mat, parent, name);
}

/** The left's piece on both sides, one mesh each. */
export function putPair(parent: THREE.Object3D, piece: Panel, mat: THREE.Material, name?: string): void {
  putPanel(parent, piece, mat, name);
  putPanel(parent, mirrored(piece), mat, name);
}

/** Lays a flat thing on `skin` at a point: turned to face the skin's way out (about y, then x) and stood `off` from it. The right side is the left's mirror. */
export function layOn(skin: Skin): (o: THREE.Object3D, at: readonly number[], off?: number) => void {
  return (o, at, off = 0) => {
    const n = skin.normal([Math.abs(at[0]), at[1], at[2]]);
    const nx = at[0] < 0 ? -n[0] : n[0];
    o.position.set(at[0] + nx * off, at[1] + n[1] * off, at[2] + n[2] * off);
    o.rotation.order = 'YXZ';
    o.rotation.set(-Math.asin(n[1]), Math.atan2(nx, n[2]), 0);
  };
}
