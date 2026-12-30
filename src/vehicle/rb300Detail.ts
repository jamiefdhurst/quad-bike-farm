import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bentTube, rod } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import { boltsMesh } from '../world/kits/fixings.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { cableTies } from './detail/cableTies.ts';
import type { Vec3 } from './detail/moulded.ts';
import { fairLine } from './detail/plastics.ts';
import { crackLine } from './rb300Body.ts';

// The RB300's finer detail (TODO 90, #2333), from the shared kit: the guard's grey, the winch's housing and roller fairlead, the signs of age (a cracked
// mudguard held with cable ties, oil weeping from the engine case) and what is on its bars. The rest of what stands on it is in rb300Body.ts.
// Each takes the quad's materials (`MAT`, as quadModel has them) and adds to the frame it is given. Nothing here moves a fixed point.

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string) => {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
};

const strip = <G extends THREE.BufferGeometry>(g: G): G => {
  g.deleteAttribute('uv');
  return g;
};

const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string) => {
  const m = mesh(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat, parent, name);
  m.position.set(x, y, z);
  return m;
};


/** The cage's grey: powder-coated steel gone dull (metalness 0.2, so the wear layer fades and grimes it and does not rust every weld). */
export function cageMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0x6d7276, roughness: 0.58, metalness: 0.2 });
}

/**
 * The winch's housing: a steel cover over the drum and its rope (the open front shows the rope on the drum), standing on the plate its arms carry (rb300Body.ts), and a roller fairlead where the rope goes out. The drum, rope, motor and hook are the model's own (`winch`), at
 * the fixed points; this only closes them in.
 */
export function addWinchHousing(root: THREE.Object3D, MAT: MatSet, x: number, y: number, z: number, fairleadZ: number): void {
  const cover = [
    rbox(0.012, 0.11, 0.15, 0.004, MAT.frame, x + 0.2, y, z + 0.02, root, 'winchSideRight'), // beyond the motor
    rbox(0.012, 0.11, 0.15, 0.004, MAT.frame, x - 0.17, y, z + 0.02, root, 'winchSideLeft'), // beyond the gearbox
  ];
  for (const c of cover) c.userData.keep = false;
  // The roller fairlead: a plate with four rollers round the opening, in front of the cover.
  rbox(0.13, 0.07, 0.012, 0.004, MAT.frame, x, y - 0.01, fairleadZ + 0.012, root, 'fairleadPlate');
  const roller = (w: number, h: number, rx: number, ry: number) => {
    const g = new THREE.CylinderGeometry(0.0085, 0.0085, w > h ? w : h, 8);
    if (w > h) g.rotateZ(Math.PI / 2);
    return mesh(strip(g), MAT.steel, root, 'fairleadRoller').position.set(x + rx, y - 0.01 + ry, fairleadZ + 0.024);
  };
  roller(0.09, 0.0, 0, 0.026);
  roller(0.09, 0.0, 0, -0.026);
  roller(0.0, 0.05, 0.043, 0);
  roller(0.0, 0.05, -0.043, 0);
  const bolts = boltsMesh([[x - 0.05, y + 0.025, 0], [x + 0.05, y + 0.025, 0], [x - 0.05, y - 0.045, 0], [x + 0.05, y - 0.045, 0]], [0, 0, 1], MAT.chrome, { size: 0.009, kind: 'hex', name: 'fairleadBolts' });
  bolts.position.z = fairleadZ + 0.019;
  root.add(bolts);
}

/**
 * Age: the left rear mudguard's black extension has cracked across, over the wheel, and is held with three black cable ties, and oil weeps
 * from the left engine case (a wet amber streak along its seam and three runs down from it).
 */
export function addRb300Wear(root: THREE.Object3D): void {
  const crack = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.6 });
  // A jagged crack from the paint's edge out to the lip, a hair proud of the plastic, and the ties flat across it, the last one's tail left long.
  const line = fairLine(crackLine(), 2).map(([x, y, z], i): Vec3 => [x, y + 0.0008, z + [0, 0.010, -0.007, 0.009, -0.005][i % 5]]);
  mesh(mergeGeometries(line.slice(1).map((p, i) => rod(line[i], p, 0.0022, 4))), crack, root, 'mudguardCrack');
  const ties = [0.22, 0.50, 0.78].map((k, i) => {
    const [a, b] = [line[0], line[line.length - 1]];
    const j = Math.round(k * (line.length - 1));
    return { at: new THREE.Vector3(line[j][0], line[j][1] - 0.0003, (a[2] + b[2]) / 2), along: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(b[1] - a[1], a[0] - b[0], 0).multiplyScalar(-1).normalize(), tail: i === 2 ? 0.035 : 0 };
  });
  cableTies(root, ties, { material: tieMat, name: 'mudguardTies' });
  // Oil weeping down the left case's face, from under the starter's cover.
  const oil = new THREE.MeshStandardMaterial({ color: 0x7a5420, roughness: 0.12, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const streak = (y: number, z: number, h: number, w: number) => mesh(new THREE.BoxGeometry(0.002, h, w).translate(0, y, z), oil, root, 'oilWeep').position.setX(0.1605);
  streak(0.392, 0.010, 0.014, 0.110);
  streak(0.372, 0.040, 0.040, 0.013);
  streak(0.368, -0.010, 0.048, 0.012);
  streak(0.384, -0.055, 0.026, 0.010);
}

/**
 * The bars' own parts on the RB300 (bars frame, +Z ahead): the bracket the speedo stands on, a bolted block where the bar crosses the
 * stem, and the cables: the brake's and throttle's down the column, and the speedo's drive from its back. They run ahead of the pod
 * and down to the column's shroud, never through the pod.
 */
export function addRb300BarParts(bars: THREE.Object3D, MAT: MatSet): void {
  mesh(bentTube([[0, -0.03, -0.012], [0, -0.005, 0.015], [0.0, 0.026, 0.056]], 0.0125, { bend: 0.03, steps: 5 }), MAT.frame, bars, 'speedoBracket');
  rbox(0.07, 0.034, 0.05, 0.01, MAT.frame, 0, -0.0345, -0.012, bars, 'barClamp');
  const cableGeo = (anchors: Parameters<typeof cableGeometry>[0], r: number) => cableGeometry(anchors, r, { sag: 0.05 });
  mesh(cableGeo([[0.262, 0.05, -0.012], [0.21, 0.045, 0.035], [0.1, 0.0, 0.06], [0.05, -0.05, 0.04], [0.04, -0.12, 0.01]], 0.0042), MAT.rubber, bars, 'brakeCable');
  mesh(cableGeo([[-0.25, 0.055, -0.04], [-0.15, 0.015, -0.04], [-0.07, -0.025, -0.025], [-0.04, -0.1, -0.01]], 0.0032), MAT.rubber, bars, 'throttleCable');
  mesh(cableGeo([[0.012, 0.035, 0.066], [0.02, -0.01, 0.07], [0.015, -0.06, 0.045], [0.0, -0.12, 0.015]], 0.0045), MAT.rubber, bars, 'speedoCable');
}
