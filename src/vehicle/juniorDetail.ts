import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MatSet } from './detail/parts.ts';
import { laid, merged, put } from './quadPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import { bothFaces, bothSides, otherSide } from './detail/plastics.ts';
import { bolts } from './hornetChassis.ts';
import { decalSheet, MAKERS, MAKER_FOR, type DecalOpts, type SheetPlace } from './detail/decals.ts';
import { needs } from '../core/needs.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { flapGeometry, frontGeometry, noseGeometry, rearGeometry, tailGeometry, tankGeometry } from './juniorBody.ts';

// The kids' quad's plastics (#2336): the skins of the measured nets in juniorBody.ts, pink where the photos' machine is red, with the vents
// pressed in its ridge, the black flaps along its back mudguards, the screws that hold it on and what is printed on it. What they stand on is in
// juniorChassis.ts.

const flip = (pts: readonly Vec3[]): Vec3[] => pts.map(([x, y, z]): Vec3 => [-x, y, z]);

/** The faded blue of the seat, its own copy for each quad, so that frost on one's seat is not on them all. */
export const juniorSeatMaterial = (): THREE.MeshStandardMaterial => paletteMaterial('plastic', { colour: 0x4d6cae }).clone();

/** The ridge, the four mudguards with what is moulded in one with them, the tank, the deck behind the seat and the flaps. */
export function addJuniorBody(root: THREE.Object3D, MAT: MatSet, paint: THREE.Material): void {
  const [front, rear] = [frontGeometry(), rearGeometry()];
  for (const s of [1, -1]) {
    const tag = s > 0 ? 'l' : 'r';
    put(s > 0 ? front : otherSide(front), paint, root, `fender_f${tag}`);
    put(s > 0 ? rear : otherSide(rear), paint, root, `fender_r${tag}`);
  }
  put(noseGeometry(), paint, root, 'frontBody');
  put(tankGeometry(), paint, root, 'tank');
  put(new THREE.CylinderGeometry(0.030, 0.037, 0.012, 20).rotateX(0.02).translate(0, 0.8815, 0.452), MAT.rubber, root); // the rubber the column and the cables go down through
  put(tailGeometry(), paint, root, 'tail');
  put(bothSides(flapGeometry()), bothFaces(MAT.rubber), root, 'mudFlap');
  // Three slots pressed through the face of the ridge, one above the other, and the cross-head screws: in the two hollows at the ridge's foot, at the
  // tongue under the tank and along the flaps' edges.
  const slope = Math.atan2(0.757 - 0.8164, 0.597 - 0.5477); // the face's own, under the turn of its top
  put(merged([0.804, 0.785, 0.766].map((y) => new THREE.PlaneGeometry(0.046, 0.0075).rotateX(-Math.PI / 2 - slope).translate(0, y + 0.0012, 0.5477 + ((0.8164 - y) / 0.0594) * 0.0493 + 0.0009))), MAT.hole, root, 'noseSlots');
  const left: Vec3[] = [[0.066, 0.668, 0.657], [0.115, 0.606, 0.196], [0.292, 0.674, -0.853], [0.446, 0.646, -0.770], [0.452, 0.640, -0.610]];
  const out: Vec3[] = [[0.45, 0.70, 0.55], [1, 0, 0], [0, 0.95, -0.3], [0.45, 0.85, -0.1], [0.45, 0.85, 0]];
  root.add(bolts([...left, ...flip(left)], [...out, ...flip(out)], MAT.steel, { size: 0.0075, kind: 'dome', washer: false }));
}

const NAME = MAKERS[MAKER_FOR.asp ?? '']?.name;
/** What is printed on it: the maker on the seat, its engine's size on the tank with three slanting bars, its name low on the nose and the warning on the back mudguard. */
const JUNIOR_DECALS: readonly { kind: string; opts?: DecalOpts }[] = [
  { kind: 'lettering', opts: { text: NAME, ink: '#3f5f9c', ground: '#e8e8e2' } },
  { kind: 'size', opts: { text: '50', ink: '#c22a3a', ground: '#f2f2ee', colours: ['#f2f2ee', '#3a62ad', '#22252b'] } },
  { kind: 'size', opts: { text: '50', ink: '#c22a3a', ground: '#f2f2ee', colours: ['#f2f2ee', '#3a62ad', '#22252b'], lead: true } }, // the bars are ahead of the figures on either side
  { kind: 'lettering', opts: { text: 'Asp', ink: '#f2f2ee', ground: '#2f529a' } },
  { kind: 'warning' },
];

/** Its stickers, all on one sheet and in one mesh, laid on the skins they are stuck to. */
export function addJuniorDecals(root: THREE.Object3D): void {
  root.updateWorldMatrix(true, true);
  const print = decalSheet(JUNIOR_DECALS);
  const [maker, right, left, name, warning] = print.places;
  const stuck: THREE.BufferGeometry[] = [];
  const seat = needs(root.getObjectByName('seat'), 'juniorDetail: the kids\' quad\'s seat');
  const stick = (p: SheetPlace, wide: number, on: string, sides: readonly number[], from: Vec3, way: Vec3, across: Vec3, steps: [number, number]) => {
    for (const s of sides) {
      const part = root.getObjectByName(on.replace('*', s > 0 ? 'l' : 'r'));
      if (!part) throw new TypeError(`juniorDetail: the kids' quad has no ${on}`);
      // Words that run along it run forwards on the left and backwards on the right, so they read from either side; those across it read from ahead or behind.
      const g = laid([wide, wide / p.shape], part, [s * from[0], from[1], from[2]], [s * way[0], way[1], way[2]], [across[0], s * across[1], s * across[2]], steps, { crop: p.v, across: p.u });
      if (!g) throw new RangeError(`juniorDetail: a decal hangs over the edge of ${on}`);
      stuck.push(g);
    }
  };
  stick(maker, 0.290, 'seat', [1, -1], [0.6, 0.740, -0.490], [-1, 0, 0], [0, 0.20, -1], [12, 3]);
  put(mergeGeometries(stuck.splice(0)).applyMatrix4(new THREE.Matrix4().copy(seat.matrixWorld).invert().multiply(root.matrixWorld)), print.material, seat, 'seatDecals'); // on the seat, as it comes off with it
  for (const [p, s] of [[left, 1], [right, -1]] as const) stick(p, 0.200, 'tank', [s], [0.6, 0.722, 0.165], [-1, 0, 0], [0, 0.02, -1], [6, 3]);
  stick(name, 0.070, 'frontBody', [1], [0, 0.655, 1.2], [0, 0, -1], [1, 0, 0], [4, 3]);
  stick(warning, 0.075, 'fender_r*', [-1], [0.330, 1.2, -0.500], [0, -1, 0], [0, 0, -1], [4, 3]);
  put(mergeGeometries(stuck), print.material, root, 'decals');
}
