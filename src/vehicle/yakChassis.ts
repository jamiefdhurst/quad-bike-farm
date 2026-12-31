import * as THREE from 'three';
import { box, merged, put, strip } from './quadPieces.ts';
import { bentTube, rod, springGeometry } from './quadGeometry.ts';
import { boltHead, turned } from './barPieces.ts';
import { forSide } from './detail/plastics.ts';
import { treadTyre } from './detail/tread.ts';
import { partMark } from './partMarks.ts';
import { both, type YakMats } from './yakPanels.ts';
import { YAK_BED, YAK_HITCH, YAK_WHEELS } from './yakBody.ts';

// What the Yak stands on (#2344): its frame, axles and springs, the exhaust, the tow hitch and its wheels, black pressed steel with four nuts and a dark hub cap in
// tyres with the photographed one's blocks. The frame's rails, its cross members and the engine's place are where the jobs and the bays have them (yakBay.ts).

const tyres: { f?: THREE.BufferGeometry; r?: THREE.BufferGeometry } = {};
const tyre = (front: boolean): THREE.BufferGeometry =>
  (tyres[front ? 'f' : 'r'] ??= treadTyre('allTerrain', { radius: YAK_WHEELS.radius, width: front ? YAK_WHEELS.front : YAK_WHEELS.rear, rimR: YAK_WHEELS.rim, count: 24, segments: 26 }));

/** A wheel in its `spin` group, `side` 1 on the left: the rim's barrel, the pressed disc with its hand holes, the hub, its cap and four nuts, all inside the tyre's face. */
export function buildYakSpin(spin: THREE.Object3D, M: Pick<YakMats, 'rubber' | 'rim' | 'cast' | 'steel' | 'plastic'>, front: boolean, side: number): void {
  const W = front ? YAK_WHEELS.front : YAK_WHEELS.rear;
  const R = YAK_WHEELS.rim;
  const face = W / 2;
  put(tyre(front), M.rubber, spin, 'tyre');
  const turn = (from: number, profile: [number, number][], seg = 28): THREE.BufferGeometry => turned([side * from, 0, 0], [side * (from + 1), 0, 0], profile, seg);
  // The barrel: a rolled lip each side, stepping down to its well.
  const L = W * 0.9 + 0.04; // its lips stand just outside the tyre's beads
  put(turn(-face * 0.9, [[R - 0.016, 0.012], [R + 0.004, 0.006], [R + 0.008, 0], [R + 0.013, 0.004], [R + 0.010, 0.012], [R - 0.010, 0.022], [R - 0.024, 0.055], [R - 0.024, L - 0.095], [R - 0.010, L - 0.062], [R + 0.010, L - 0.052], [R + 0.013, L - 0.044], [R + 0.008, L - 0.040], [R + 0.003, L - 0.045], [R - 0.016, L - 0.058], [R - 0.030, L - 0.092], [R - 0.030, 0.058], [R - 0.016, 0.028], [R - 0.016, 0.012]], 28), M.rim, spin, 'wheelRim');
  // The disc, dished in from the barrel to the hub's flange.
  const d = face - 0.088;
  put(turn(d, [[R - 0.028, 0], [R - 0.031, 0.020], [R - 0.044, 0.027], [0.092, 0.018], [0.080, 0.021], [0.030, 0.021], [0.030, 0.016], [0.078, 0.016], [0.090, 0.013], [R - 0.046, 0.021], [R - 0.036, 0.014], [R - 0.034, 0]], 24), M.rim, spin, 'wheelDisc');
  put(turn(d - 0.02, [[0.0005, 0], [0.052, 0], [0.052, 0.0365], [0.0005, 0.0365]], 18), M.cast, spin, 'wheelHub');
  put(turn(d, [[0.066, 0.0205], [0.066, 0.0235], [0.036, 0.0245], [0.034, 0.0205]], 24), M.rim, spin, 'wheelFlange');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const [y, z] = [Math.sin(a) * 0.0555, Math.cos(a) * 0.0555];
    put(merged([boltHead([side * (d + 0.021), y, z], [side * (d + 0.036), y, z], 0.0105), turned([side * (d + 0.036), y, z], [side * (d + 1), y, z], [[0.0075, 0], [0.0065, 0.004], [0.0005, 0.005]], 8)]), M.steel, spin, 'wheelNut');
  }
  put(turn(d, [[0.030, 0.020], [0.031, 0.036], [0.029, 0.044], [0.022, 0.049], [0.0005, 0.051]], 20), M.plastic, spin, 'wheelCap');
}

/** How high the wheels' middles stand in the model on its springs at rest (8.8 cm up, measured): the axles are drawn to them there. */
const HUB = YAK_WHEELS.radius + 0.088;

export function addYakChassis(root: THREE.Object3D, M: YakMats): void {
  const half = [ // the left half, mirrored
    rod([0.42, 0.36, -1.6], [0.42, 0.36, 1.26], 0.031, 8), box(0.03, 0.34, 0.03, 0.42, 0.53, -0.61, 0.003), // the rail and the post up to the seat's back
    bentTube([[0.36, 0.40, 1.24], [0.36, 0.60, 1.20], [0.36, 0.80, 1.08], [0.36, 0.83, 0.70], [0.42, 0.70, 0.62], [0.42, 0.40, 0.62]], 0.018, { bend: 0.08, steps: 3, radial: 8 }),
  ];
  put(merged([
    ...half, ...half.map((g) => forSide(g.clone(), -1)), ...[1.18, 0.62, -0.3, -0.62, -1.5].map((z) => rod([-0.42, 0.36, z], [0.42, 0.36, z], 0.026, 8)), box(0.84, 0.012, 1.5, 0, 0.312, 0.40, 0.002),
  ]), M.frame, root);
  // The axles: the front final drive with a half shaft each side in its bellows, on a lower arm and a strut; the transaxle behind the engine, its tubes, and a sprung arm each side.
  const front = [
    rod([0.09, 0.39, 0.98], [0.66, HUB, 0.98], 0.014, 8), bentTube([[0.38, 0.355, 0.82], [0.545, 0.378, 0.98], [0.38, 0.355, 1.14]], 0.013, { bend: 0.03, steps: 2, radial: 7 }), rod([0.535, 0.38, 0.98], [0.492, 0.80, 0.955], 0.013, 8),
    rod([0.524, 0.48, 0.974], [0.504, 0.69, 0.961], 0.021, 10), box(0.028, 0.15, 0.05, 0.545, 0.425, 0.98, 0.004),
  ];
  const rear = [
    rod([0.10, 0.435, -0.98], [0.70, HUB, -0.98], 0.032, 10), rod([0.40, 0.375, -0.45], [0.44, 0.415, -0.98], 0.017, 8), rod([0.475, 0.42, -1.02], [0.465, 0.70, -1.06], 0.013, 8), rod([0.472, 0.51, -1.034], [0.467, 0.66, -1.055], 0.022, 10),
    box(0.26, 0.03, 0.04, 0.31, 0.40, -0.895, 0.004), // the engine's mounts to the rails
  ];
  const spring = (y: number, x: number, z: number): THREE.BufferGeometry => strip(springGeometry(0.17, 0.036, 0.0062, 5)).translate(x, y, z);
  const boots = [turned([0.13, 0.394, 0.98], [1, 0.394, 0.98], [[0.036, 0], [0.041, 0.010], [0.032, 0.018], [0.036, 0.026], [0.027, 0.034], [0.029, 0.042], [0.0142, 0.052]], 12), turned([0.51, 0.418, 0.98], [-1, 0.350, 0.98], [[0.036, 0], [0.041, 0.010], [0.032, 0.018], [0.036, 0.026], [0.027, 0.034], [0.029, 0.042], [0.0142, 0.052]], 12)];
  put(merged([both(merged([...front, ...rear, spring(0.655, 0.514, 0.967), spring(0.655, 0.468, -1.05)])), box(0.24, 0.14, 0.20, 0, 0.385, 0.98, 0.02), box(0.32, 0.20, 0.22, 0.08, 0.44, -1.04, 0.02), box(0.36, 0.012, 0.14, 0, 0.545, -1.04, 0.003)]), M.steel, root);
  put(both(merged(boots)), M.rubber, root);
  // The engine under the bed (#924): a plain block in its outline from the start, and the engine in full (yakBay.ts) built inside its faces the first time the bed tips.
  put(box(0.40, 0.26, 0.18, 0, 0.465, -0.82, 0.02), M.cast, root);
  // The exhaust: from the manifold's down pipe (yakBay.ts) to the silencer lying across under the back of the bed, and out behind it.
  put(merged([turned([-0.375, 0.485, -1.30], [1, 0.485, -1.30], [[0.0005, 0], [0.052, 0.002], [0.064, 0.012], [0.066, 0.020], [0.066, 0.245], [0.064, 0.253], [0.052, 0.263], [0.0005, 0.265]], 20), rod([-0.27, 0.48, -1.10], [-0.27, 0.485, -1.245], 0.022, 10), turned([-0.27, 0.48, -1.115], [-0.27, 0.4804, -1.245], [[0.022, 0], [0.034, 0.001], [0.034, 0.009], [0.022, 0.010]], 12)]), M.rust, root, 'silencer');
  put(merged([bentTube([[-0.33, 0.47, -1.35], [-0.33, 0.47, -1.46], [-0.27, 0.47, -1.51], [-0.27, 0.48, -1.575]], 0.019, { bend: 0.05, steps: 4, radial: 10 }), turned([-0.27, 0.48, -1.568], [-0.27, 0.48, -2], [[0.0192, 0], [0.0205, 0.003], [0.0205, 0.034], [0.0165, 0.034], [0.016, 0.009], [0.0005, 0.009]], 14), box(0.08, 0.03, 0.12, -0.10, 0.47, -1.20, 0.003)]), M.steel, root);
  partMark(root, 'exhaustJoint', -0.27, 0.48, -1.1); // the exhaust jobs by hand (#1463): where the pipe from the manifold goes into the silencer
  const tip = new THREE.Object3D();
  tip.name = 'exhaustTip';
  tip.position.set(-0.27, 0.48, -1.605); // smoke leaves along its -Z, which is straight back
  root.add(tip);
  // The tow hitch: a plate on the last cross member, a drawbar and a ball, with the loops for a trailer's chains.
  const H = YAK_HITCH;
  put(merged([box(0.24, 0.12, 0.012, 0, H.y - 0.01, H.z + 0.062, 0.002), box(0.03, 0.05, 0.05, 0.10, H.y - 0.045, H.z + 0.09, 0.003), box(0.03, 0.05, 0.05, -0.10, H.y - 0.045, H.z + 0.09, 0.003)]), M.frame, root, 'hitchPlate');
  put(merged([box(0.052, 0.034, 0.17, 0, H.y - 0.012, H.z - 0.015, 0.004)]), M.frame, root, 'drawbar');
  put(turned([0, H.y + 0.004, H.z - 0.04], [0, 1, H.z - 0.04], [[0.022, 0], [0.022, 0.008], [0.0125, 0.012], [0.0115, 0.034], [0.018, 0.042], [0.0245, 0.052], [0.026, 0.062], [0.0235, 0.074], [0.015, 0.084], [0.0005, 0.087]], 18), M.chrome, root, 'hitchBall');
  put(both(new THREE.TorusGeometry(0.017, 0.0042, 7, 14).rotateY(Math.PI / 2).translate(0.075, H.y - 0.03, H.z + 0.045)), M.steel, root);
  if (YAK_BED.gate < H.z - 0.05) throw new RangeError('yakChassis: the hitch is under the tailgate no longer');
}
