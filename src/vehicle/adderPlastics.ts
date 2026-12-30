import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MatSet } from './detail/parts.ts';
import { laid, merged, put } from './quadPieces.ts';
import { bevelBox, type Vec3 } from './detail/moulded.ts';
import { bothFaces, netSkin, otherSide } from './detail/plastics.ts';
import { diamondMesh } from './detail/sports.ts';
import { bolts } from './hornetChassis.ts';
import { decalSheet, MAKERS, MAKER_FOR, type DecalOpts, type SheetPlace } from './detail/decals.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { ADDER_RADIATOR, adderBlue } from './adderChassis.ts';
import { capRing, bodyGeometry, guardGeometry, noseGeometry, rearGeometry, seamGeometry, tailGeometry, ventEdge } from './adderDeck.ts';

// The Adder's plastics (#2335): the skins of the measured nets in adderDeck.ts, orange where the photos' machine is yellow and blue where it is
// blue, with the slats and the mesh in its nose, what is dark behind them, the graphics and the screws that hold it on. What they stand on is in
// adderChassis.ts.

const flip = (pts: readonly Vec3[]): Vec3[] => pts.map(([x, y, z]): Vec3 => [-x, y, z]);
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The two slats across the nose's opening: how far down it each is, and how deep they are. */
export const ADDER_SLATS = { at: [0.31, 0.66], deep: 0.017 } as const;

/** A point a part of the way down a line. */
function down(line: readonly Vec3[], t: number): Vec3 {
  const long = line.slice(1).map((p, i) => Math.hypot(p[1] - line[i][1], p[2] - line[i][2]));
  let left = t * long.reduce((a, b) => a + b, 0);
  for (const [i, l] of long.entries()) {
    if (left <= l) return lerp3(line[i], line[i + 1], left / l);
    left -= l;
  }
  return line[line.length - 1];
}

/** What fills the nose's opening: a blue slat between each two of its three gaps, and in each gap a sheet of mesh just inside the skin. */
function ventFill(): { slats: THREE.BufferGeometry[]; mesh: THREE.BufferGeometry[]; funnel: THREE.BufferGeometry } {
  const line = ventEdge();
  const S = ADDER_SLATS;
  const slats = S.at.map((t) => {
    const [a, b] = [down(line, t - 0.02), down(line, t + 0.02)];
    const lean = Math.atan2(a[2] - b[2], a[1] - b[1]);
    const [x, y, z] = lerp3(a, b, 0.5);
    return bevelBox(x * 2 + 0.004, S.deep, 0.010, 0.003).translate(0, 0, -0.004).rotateX(lean).translate(0, y, z);
  });
  const inside = ([x, y, z]: Vec3): Vec3 => [x, y - 0.0055, z - 0.0055];
  const stops = [0, ...S.at, 1];
  const mesh = stops.slice(1).map((t, i) => {
    const [a, b] = [inside(down(line, stops[i])), inside(down(line, t))];
    return diamondMesh([flip([a])[0], a, b, flip([b])[0]], 0.0180, 0.0015);
  });
  // The dark funnel from the opening's edge back to the radiator, so that nothing shows through the mesh but its fins.
  const [cap] = [ADDER_RADIATOR.cap];
  const [top, low]: Vec3[] = [line[0], line[line.length - 1]];
  const rim: Vec3[] = [[-top[0] - 0.003, top[1] + 0.004, top[2] - 0.006], [top[0] + 0.003, top[1] + 0.004, top[2] - 0.006], [line[3][0] + 0.003, line[3][1], line[3][2] - 0.008], [low[0] + 0.003, low[1] - 0.004, low[2] - 0.004], [-low[0] - 0.003, low[1] - 0.004, low[2] - 0.004], [-line[3][0] - 0.003, line[3][1], line[3][2] - 0.008]];
  const back: Vec3[] = [[-0.074, cap[1] - 0.012, cap[2] + 0.010], [0.074, cap[1] - 0.012, cap[2] + 0.010], [0.074, 0.743, 0.5415], [0.074, 0.682, 0.602], [-0.074, 0.682, 0.602], [-0.074, 0.743, 0.5415]];
  const shut = (r: Vec3[]) => [...r, r[0]];
  return { slats, mesh, funnel: netSkin([shut(rim), shut(back)], { crease: 0.3 }) };
}

/** Everything moulded: the blue nose and top with the vents, the orange body with its bowl, the four mudguards, and the deck behind the seat. */
export function addAdderPlastics(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const [guard, rear] = [guardGeometry(), rearGeometry()];
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(s > 0 ? guard : otherSide(guard), paint, root, `fender_f${tag}`);
    put(s > 0 ? rear : otherSide(rear), paint, root, `fender_r${tag}`);
  }
  put(bodyGeometry(), paint, root, 'tank');
  put(tailGeometry(), paint, root, 'tail');
  const vent = ventFill();
  put(merged([noseGeometry(), ...vent.slats]), bothFaces(adderBlue()), root, 'nose');
  put(merged([vent.funnel, seamGeometry()]), bothFaces(MAT.hole), root);
  put(merged([...vent.mesh, capRing()]), MAT.rubber, root); // black as the hoses are, and left out with them from where the far detail starts
  // The screws the photos have: the two in the nose's chin, one at each split under the seat and each mudguard's foot, and the pair on the deck behind it.
  const at: Vec3[] = [[0.078, 0.601, 0.7685], [0.143, 0.724, 0.050], [0.330, 0.5265, 0.2170], [0.130, 0.8435, -0.7030]];
  const face: Vec3[] = [[0, 0.4, 0.9], [0.93, 0.36, 0], [0, 0.2, -1], [0, 0.8, 0.6]];
  root.add(bolts([...at, ...flip(at)], [...face, ...flip(face)], MAT.steel, { size: 0.0095, kind: 'rivet', washer: false }));
}

/** The seat's blue vinyl, its own copy for each quad, so that frost on one's seat is not on them all. */
export const adderSeatBlue = (): THREE.MeshStandardMaterial => paletteMaterial('plastic', { colour: 0x1f4aa0 }).clone();

/** The blues the graphics are printed in, darkest first. */
const INK = ['#1b2f86', '#2f86c8', '#8fd0ea'] as const;
/** What is printed on it: the maker's name, with the engine's size and without, the model's, the blaze and the warning. */
export const ADDER_DECALS: readonly { kind: string; opts?: DecalOpts }[] = [
  { kind: 'lettering', opts: { text: MAKERS[MAKER_FOR.adder ?? '']?.name, ink: '#f4f4f0' } },
  { kind: 'lettering', opts: { text: `${MAKERS[MAKER_FOR.adder ?? '']?.name} 250`, ink: INK[0] } },
  { kind: 'lettering', opts: { text: 'Adder', ink: INK[0], ground: '#f4f4f0' } },
  { kind: 'flash', opts: { colours: [INK[1], INK[0], INK[2]] } },
  { kind: 'warning' },
];

/** The graphics, all on one sheet: the maker's name on the nose's chin and down each side of it, the blaze by your knees, the model's name up the rear mudguards, and the warning behind the left front one. */
export function addAdderDecals(root: THREE.Object3D): void {
  root.updateWorldMatrix(true, true);
  const print = decalSheet(ADDER_DECALS);
  const [maker, size, name, blaze, warning] = print.places;
  const stuck: THREE.BufferGeometry[] = [];
  const stick = (p: SheetPlace, wide: number, on: string, sides: readonly number[], from: Vec3, way: Vec3, across: Vec3, steps: [number, number], tall = 1) => {
    for (const s of sides) {
      const part = root.getObjectByName(on.replace('*', s > 0 ? 'l' : 'r'));
      if (!part) throw new TypeError(`adderPlastics: the Adder has no ${on}`);
      // Words that run along it run forwards on the left and backwards on the right, so they read from either side; those across it read from ahead or behind.
      const g = laid([wide, (wide / p.shape) * tall], part, [s * from[0], from[1], from[2]], [s * way[0], way[1], way[2]], [across[0], s * across[1], s * across[2]], steps, { crop: p.v, across: p.u });
      if (!g) throw new RangeError(`adderPlastics: a decal hangs over the edge of ${on}`);
      stuck.push(g);
    }
  };
  const both = [1, -1];
  stick(maker, 0.126, 'nose', [1], [0, 0.6005, 1.2], [0, 0, -1], [1, 0, 0], [6, 2]);
  stick(size, 0.180, 'tank', both, [0.156, 1.0, 0.538], [0, -1, 0], [0.19, 0, -0.98], [10, 2]);
  stick(blaze, 0.200, 'tank', both, [0.6, 0.800, 0.222], [-1, 0, 0], [0, 0.12, -1], [8, 5]);
  stick(name, 0.200, 'fender_r*', both, [0.345, 1.205, -0.142], [0, -0.81, -0.58], [0.03, 0.58, -0.81], [10, 3], 1.1);
  stick(blaze, 0.130, 'fender_r*', both, [0.318, 1.2, -0.612], [0, -1, 0], [0.12, 0, -1], [6, 4], 1.1);
  stick(warning, 0.080, 'fender_f*', [1], [0.330, 0.620, -0.300], [0, 0, 1], [-1, 0, 0], [4, 3]);
  put(mergeGeometries(stuck), print.material, root, 'decals').userData.farOff = true; // a word is under a pixel high from where the far detail starts
}
