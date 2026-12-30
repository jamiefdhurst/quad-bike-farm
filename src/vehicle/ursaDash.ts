import * as THREE from 'three';
import { merged, plate, turned } from './barPieces.ts';
import { charcoal } from './dashParts.ts';

// The shape of the loan quad's instruments (#2337), off a close photo of the real ones from the seat: a wide plate with its corners cut back, the upper
// ones the more, a raised rim round it, the black window in the middle and two round buttons at each side.
// In the dash's own frame, which the face's drawing (dash.ts) shares: x is the rider's left, -z looks at them, its millimetres count from ORIGIN.

export const URSA_DASH = { x: 56, y: 8, w: 228, h: 108, ox: 170, oy: 62 } as const;
/** The buttons' middles in the drawing's millimetres, two to a side. */
const BUTTONS = [[77.5, 52], [77.5, 80], [262.5, 52], [262.5, 80]] as const;

/** The plate's outline in the drawing's millimetres, `grow` in from its edge where it is less than nothing. */
export function dashOutline(grow: number): [number, number][] {
  const [l, r, t, b] = [56 - grow, 284 + grow, 8 - grow, 116 + grow];
  return [[l + 34, t], [r - 34, t], [r - 6, t + 26], [r, t + 36], [r, b - 24], [r - 16, b], [l + 16, b], [l, b - 24], [l, t + 36], [l + 6, t + 26]];
}
const outline = (grow: number): THREE.Vector2[] => dashOutline(grow).map(([x, y]) => new THREE.Vector2((170 - x) * 0.001, (62 - y) * 0.001));

/** The housing: the rim standing 5 mm out past the face, the buttons, and the tub behind. */
export function ursaDashHousing(): THREE.Mesh {
  const rim = new THREE.Shape(outline(0));
  rim.holes.push(new THREE.Path(outline(-6).reverse()));
  const edge = new THREE.ExtrudeGeometry(rim, { depth: 0.030, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelOffset: -0.002, bevelSegments: 1 }).translate(0, 0, -0.0390);
  const buttons = BUTTONS.map(([x, y]) => {
    const [u, v] = [(170 - x) * 0.001, (62 - y) * 0.001];
    return turned([u, v, -0.0370], [u, v, -1], [[0.0078, 0], [0.0078, 0.0014], [0.0068, 0.0030], [0.0040, 0.0038], [0.0001, 0.0040]], 14);
  });
  const tub = plate(outline(-1).map(({ x, y }): [number, number] => [x, y]), -0.0362, 0.0400, 0.0060); // shallow enough to clear the bars' cover as it turns under it
  const mesh = new THREE.Mesh(merged([edge, tub, ...buttons]), charcoal);
  mesh.name = 'dashHousing';
  return mesh;
}
