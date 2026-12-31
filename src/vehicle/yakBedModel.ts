import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, laid, merged, put } from './quadPieces.ts';
import { bentTube, rod, sweepGeometry } from './quadGeometry.ts';
import { along, boltHead, plate, printed, turned } from './barPieces.ts';
import { keepGroup } from './detail/parts.ts';
import { type Vec3 } from './detail/moulded.ts';
import { forSide } from './detail/plastics.ts';
import { type SheetPlace } from './detail/decals.ts';
import { boxUv } from './engineBay.ts';
import { both, flareGeometry, type YakMats } from './yakPanels.ts';
import { type YakSheet } from './yakCab.ts';
import { YAK_BED } from './yakBody.ts';

// The Yak's bed (#2344): pressed steel with a long bead down each side, a sloping foot inside that the tyres run under, a tread-plate floor, a tailgate with a pressed
// bead and a T-handled latch at each end, and the rear mudguards, which are bolted to it and go up with it. In the bed's own frame, which `yc` and `zc` take the body's to.

/** A tread plate's pattern: low studs, each lying across the next, over `w` by `d` about the middle of a flat floor. */
export function treadStuds(w: number, d: number, pitch: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const [cols, rows] = [Math.floor(w / pitch), Math.floor(d / pitch)];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const [x, z] = [(i + 0.5 - cols / 2) * pitch, (j + 0.5 - rows / 2) * pitch];
      const s = (i + j) % 2 ? 1 : -1;
      const [l, t, up] = [pitch * 0.33, pitch * 0.085, 0.0032];
      const ring: [number, number][] = [[l, s * l], [-t, s * t], [-l, -s * l], [t, -s * t]]; // the long way on one slant, then on the other
      for (let k = 0; k < 4; k++) {
        const [a, b] = [ring[k], ring[(k + 1) % 4]];
        const [p, q] = s > 0 ? [a, b] : [b, a];
        pos.push(x + p[0], 0, z + p[1], x + q[0], 0, z + q[1], x, up, z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { // wound to look up
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
  }
  return g;
}

/** A side's section, [x, y]: the bead along its foot, the flat with the name on it, the groove, the rail, and inside, the foot sloping in over the tyre. */
const SIDE: [number, number][] = [
  [0.628, 0.745], [0.645, 0.752], [0.645, 0.768], [0.633, 0.779], [0.633, 0.842], [0.645, 0.853], [0.645, 0.978], [0.633, 0.986], [0.633, 1.002], [0.645, 1.010], [0.645, 1.062],
  [0.639, 1.068], [0.606, 1.068], [0.600, 1.062], [0.600, 1.044], [0.614, 1.034], [0.614, 0.955], [0.588, 0.892], [0.522, 0.840], [0.500, 0.800], [0.500, 0.745],
];
/** The same over the wheel, where the mudguard hides that its foot is cut away for the tyre to rise. */
const OVER_WHEEL: [number, number][] = [...SIDE.slice(4, 19), [0.500, 0.802], [0.500, 0.784], [0.514, 0.784], [0.534, 0.832], [0.592, 0.874], [0.620, 0.878], [0.622, 0.842]];
const WELL = { front: -0.74, back: -1.30 };
/** The front wall's, [z, y], a little higher than the sides. */
const FRONT: [number, number][] = [
  [-0.628, 0.745], [-0.628, 1.094], [-0.634, 1.100], [-0.670, 1.100], [-0.676, 1.092], [-0.676, 1.072], [-0.654, 1.062], [-0.654, 0.965], [-0.690, 0.905], [-0.700, 0.858], [-0.752, 0.784], [-0.752, 0.745],
];
/** The tailgate's, [z, y] from its hinge, its outside towards -z. */
const GATE: [number, number][] = [
  [0.008, -0.014], [-0.016, -0.014], [-0.023, -0.002], [-0.017, 0.012], [-0.006, 0.020], [-0.006, 0.092], [-0.021, 0.112], [-0.026, 0.132], [-0.022, 0.152], [-0.006, 0.172], [-0.004, 0.262],
  [-0.019, 0.268], [-0.019, 0.290], [-0.012, 0.300], [0.012, 0.300], [0.014, 0.262], [0.014, 0.012],
];
/** Where the tailgate's hinge is over the ground: its inner face, lying open, is level with the floor. */
export const GATE_HINGE_Y = YAK_BED.floorY + 0.005;

export function addYakBed(bed: THREE.Object3D, M: YakMats, sheet: YakSheet, yc: (y: number) => number, zc: (z: number) => number): void {
  const B = YAK_BED;
  const deep = B.front - B.gate;
  const mid = (B.front + B.gate) / 2;
  const at = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.translate(0, yc(0), zc(0));
  put(at(merged([box(1.02, 0.02, deep - 0.09, 0, B.floorY + 0.008, mid - 0.04, 0.003), treadStuds(1.0, deep - 0.12, 0.060).translate(0, B.floorY + 0.018, mid - 0.04)])), M.paint, bed, 'bedFloor');
  put(at(along(FRONT, -0.61, 0.61, 0.002)), M.paint, bed, 'bedFront');
  const side = merged([
    plate(SIDE, B.gate + 0.012, WELL.back - B.gate - 0.012, 0.001), plate(OVER_WHEEL, WELL.back, WELL.front - WELL.back, 0.001), plate(SIDE, WELL.front, B.front - WELL.front, 0.001), box(0.052, 0.336, 0.034, 0.621, 0.905, B.gate + 0.022, 0.004), // its folded corner post at the back
    box(0.03, 0.34, 0.05, 0.626, 0.92, B.front - 0.012, 0.004),
  ]);
  for (const s of [1, -1]) put(at(forSide(side, s).clone()), M.paint, bed, 'bedSide');
  // Under it: a rail each side to the hinges, two cross members, and the red loop you let it down by.
  put(at(merged([
    ...[1, -1].map((s) => box(0.045, 0.05, deep - 0.06, s * 0.36, 0.725, mid, 0.003)), ...[-0.72, -1.1, -1.58].map((z) => box(1.0, 0.03, 0.04, 0, 0.735, z, 0.003)),
    bentTube([[0.60, 0.748, -0.70], [0.60, 0.705, -0.70], [0.60, 0.698, -0.86], [0.60, 0.745, -0.90]], 0.0075, { bend: 0.03, radial: 6 }),
  ])), M.paint, bed);
  // The mudguards, bolted along the sides.
  const { skin, bolts } = flareGeometry('rear');
  for (const s of [1, -1]) put(boxUv(at(forSide(skin, s).clone())), M.bumper, bed, 'flare_rear');
  const ties = [-0.80, -1.5].map((z) => bentTube([[0.612, 0.985, z - 0.02], [0.585, 0.980, z - 0.02], [0.585, 0.980, z + 0.02], [0.612, 0.985, z + 0.02]], 0.004, { bend: 0.012, radial: 5 }));
  put(at(both(merged([bolts, ...ties, ...[0.80, 0.96].map((y) => boltHead([0.646, y, B.gate + 0.022], [0.652, y, B.gate + 0.022], 0.008)), rod([0.60, GATE_HINGE_Y, B.gate - 0.002], [0.655, GATE_HINGE_Y, B.gate - 0.002], 0.009, 8)]))), M.steel, bed);
  // The maker's name along each side.
  put(at(mergeGeometries([1, -1].map((s) => sideName(sheet.badge, s)))), sheet.material, bed, 'sideName').userData.wearNookMax = 0.12;
}
function sideName(place: SheetPlace, s: number): THREE.BufferGeometry {
  return printed(place, 0.36, 0, 0, 0).rotateY((s * Math.PI) / 2).translate(s * 0.6470, 0.916, -0.90);
}

/** Where a gate wire is pinned: on the gate's end, up from its hinge, and on the bed's corner post in the body's frame. */
const WIRE_AT = 0.272;
const WIRE_POST: Vec3 = [0.6525, 0.96, YAK_BED.gate + 0.022];
const WIRE_LONG = 0.3619; // metres: just taut with the tailgate level
const WIRE_RINGS = 16;
const WIRE_SIDES = 5;
/** The two wires that hold the tailgate level when it is down and hang in a loop when it is shut: each drawn where it goes as it is posed. */
export function addYakWires(bed: THREE.Object3D, M: YakMats, yc: (y: number) => number, zc: (z: number) => number): void {
  for (const s of [1, -1]) {
    const wire = keepGroup('gateWire');
    wire.position.set(s * WIRE_POST[0], yc(WIRE_POST[1]), zc(WIRE_POST[2]));
    put(sweepGeometry(Array.from({ length: WIRE_RINGS }, (_, i): Vec3 => [0, 0, i / 20]), 0.003, { radial: WIRE_SIDES, caps: false }), M.steel, wire);
    bed.add(wire);
  }
}
const toGate = new THREE.Vector3();
const middle = new THREE.Vector3();
const along3 = new THREE.Vector3();
const [side3, up3] = [new THREE.Vector3(), new THREE.Vector3()];
/** Draws each wire from its post to the tailgate's end, wherever that has swung to: straight when it is down, hung in a loop outside the post when it is shut. */
export function poseYakWires(bed: THREE.Object3D, gate: THREE.Object3D): void {
  if (bed.userData.wiresAt === gate.rotation.x) return;
  bed.userData.wiresAt = gate.rotation.x;
  for (const wire of bed.children) {
    if (wire.name !== 'gateWire') continue;
    const mesh = wire.children[0];
    if (!(mesh instanceof THREE.Mesh)) continue;
    const s = Math.sign(wire.position.x);
    toGate.set(s * 0.606, WIRE_AT, -0.006).applyQuaternion(gate.quaternion).add(gate.position).sub(wire.position);
    const slack = Math.sqrt(Math.max(0, WIRE_LONG ** 2 - toGate.lengthSq()));
    const point = (t: number, out: THREE.Vector3): THREE.Vector3 => {
      const hang = 4 * t * (1 - t);
      const round = Math.min(1, t / 0.08) * (t < 0.85 ? 0.012 + 0.0465 * t : (0.0515 * (1 - t)) / 0.15); // outside the corner post, then round behind it to the gate's end
      return out.copy(toGate).multiplyScalar(t).add(middle.set((s * round * slack) / WIRE_LONG, -hang * slack * 0.5, Math.sin(t * Math.PI * 2) * slack * 0.09));
    };
    const p = mesh.geometry.attributes.position;
    const n = mesh.geometry.attributes.normal;
    const each = p.count / WIRE_RINGS;
    for (let i = 0; i < WIRE_RINGS; i++) {
      const t = i / (WIRE_RINGS - 1);
      along3.copy(point(Math.min(1, t + 0.01), up3)).sub(point(Math.max(0, t - 0.01), side3)).normalize();
      side3.set(1, 0, 0).addScaledVector(along3, -along3.x).normalize();
      up3.crossVectors(along3, side3);
      const at = point(t, along3);
      for (let k = 0; k < each; k++) {
        const a = (k / WIRE_SIDES) * Math.PI * 2;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        const [x, y, z] = [side3.x * c + up3.x * d, side3.y * c + up3.y * d, side3.z * c + up3.z * d];
        n.setXYZ(i * each + k, x, y, z);
        p.setXYZ(i * each + k, at.x + x * 0.003, at.y + y * 0.003, at.z + z * 0.003);
      }
    }
    p.needsUpdate = n.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }
}

export function addYakGate(gate: THREE.Object3D, M: YakMats, sheet: YakSheet): void {
  const skin = put(along(GATE, -0.594, 0.594, 0.002), M.paint, gate, 'gateSkin');
  put(rod([-0.594, 0, 0], [0.594, 0, 0], 0.0085, 8), M.steel, gate, 'gateHinge');
  for (const s of [1, -1]) {
    // The latch: a steel pin through the top edge and a black grip hanging from it.
    put(merged([box(0.055, 0.010, 0.022, s * 0.525, 0.258, -0.020, 0.002), rod([s * 0.525, 0.258, -0.024], [s * 0.525, 0.226, -0.030], 0.0065, 7), turned([s * 0.525, 0.230, -0.030], [s * 0.525, 0.10, -0.034], [[0.0005, 0], [0.011, 0.001], [0.0125, 0.006], [0.0125, 0.082], [0.010, 0.088], [0.0005, 0.089]], 10)]), M.dark, gate, 'gateLatch');
  }
  // What the wire that holds it level is pinned to; the wire itself is drawn from the bed's post to here as it swings (poseYakWires).
  put(both(boltHead([0.592, WIRE_AT, -0.006], [0.610, WIRE_AT, -0.006], 0.009)), M.steel, gate);
  const onto = new THREE.Mesh(skin.geometry, M.floor);
  const wide = 0.36;
  const name = laid([wide, wide / sheet.badge.shape], onto, [0, 0.216, -0.5], [0, 0, 1], [-1, 0, 0], [2, 10], { across: sheet.badge.u, crop: sheet.badge.v });
  if (!name) throw new TypeError('yakBedModel: the tailgate has no room for its name');
  put(name.translate(0, 0, -0.0008).toNonIndexed(), sheet.material, gate, 'gateBadge').userData.wearNookMax = 0.12;
}
