import * as THREE from 'three';
import { merged, plate, turned } from './barPieces.ts';
import { charcoal } from './dashParts.ts';

// The shape of the Bruin's instruments (#2366), off a close photo of the real ones and one from the seat: a hooded D, flat along the bottom and arched
// over the top, its face sunk behind the hood with the black window in the middle and two round buttons at each side.
// In the dash's own frame, which the face's drawing (dash.ts) shares: x is the rider's left, -z looks at them, its millimetres count from ORIGIN.

export const BRUIN_FACE = { x: 70, y: 15, w: 220, h: 96, ox: 180, oy: 62 } as const;
/** The buttons' middles in the drawing's millimetres, two to a side. */
export const BRUIN_BUTTONS = [[88, 60], [88, 85], [272, 60], [272, 85]] as const;

/** The hood's outline in the drawing's millimetres, `grow` out from the face: nothing drawn on the face goes past it, or it comes out through the hood. */
export function hoodOutline(grow: number): [number, number][] {
  const right: [number, number][] = [[180, 13], [212, 15], [242, 22], [266, 36], [284, 57], [292, 84], [291, 106], [285, 111]];
  const all = [...right, ...right.slice(1).reverse().map(([x, y]): [number, number] => [360 - x, y])];
  const [cx, cy] = [180, 66];
  return all.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy);
    return [cx + (x - cx) * (1 + grow / l), cy + (y - cy) * (1 + grow / l)];
  });
}
const outline = (grow: number): [number, number][] => hoodOutline(grow).map(([x, y]) => [(180 - x) * 0.001, (62 - y) * 0.001]);

/** The housing: the hood standing 11 mm out past the face, the sunk face and its buttons, and the tub behind. */
export function bruinDashHousing(): THREE.Mesh {
  const hood = new THREE.Shape(outline(6).map(([x, y]) => new THREE.Vector2(x, y)));
  hood.holes.push(new THREE.Path(outline(-0.5).reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  const rim = new THREE.ExtrudeGeometry(hood, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelOffset: -0.002, bevelSegments: 1 }).translate(0, 0, -0.046);
  const at = (x: number, y: number): [number, number] => [(180 - x) * 0.001, (62 - y) * 0.001];
  const buttons = BRUIN_BUTTONS.map(([x, y]) => {
    const [u, v] = at(x, y);
    return turned([u, v, -0.0370], [u, v, -1], [[0.0082, 0], [0.0082, 0.0016], [0.0074, 0.0030], [0.0040, 0.0038], [0.0001, 0.0040]], 14);
  });
  // The tub behind the hood, shallow enough to clear the bars' cover as it turns under it; the cowl (bruinDeck.ts) closes round it.
  const tub = plate(outline(2), -0.0355, 0.0400, 0.0060);
  const mesh = new THREE.Mesh(merged([rim, tub, ...buttons]), charcoal);
  mesh.name = 'dashHousing';
  return mesh;
}
