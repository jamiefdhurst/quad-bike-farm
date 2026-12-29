import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cableGeometry } from '../world/kits/cables.ts';
import { drumGeometry } from './detail/brakes.ts';
import type { MatSet } from './detail/parts.ts';

// The red quad's finer detail (TODO 88), built from the shared kit (detail/): welded racks with tie-down hooks, the oil cooler and
// fan behind the grille, the footboards' diamond tread plates, the shift lever, cables from the bars, the rear drum brakes, a taped
// seat, the maker's badge. Each takes the quad's materials (`MAT`, as quadModel has them) and adds to the
// frame it is given. Nothing here moves a fixed point.

type Xyz = readonly number[];

const strip = <G extends THREE.BufferGeometry>(g: G): G => {
  g.deleteAttribute('uv');
  return g;
};

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string) => {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
};

/** Where a rack's welds and hooks go: pure, so a test can check them. Returns { welds: [[x, y, z]], hooks: [[x, y, z, side]] }. */
export function rackDetailPoints({ z0, z1, y, slats, W = 0.41 }: { z0: number; z1: number; y: number; slats: number; W?: number }): { welds: number[][]; hooks: number[][] } {
  const welds: number[][] = [];
  const hooks: number[][] = [];
  for (let i = 1; i < slats; i++) {
    const z = z0 + ((z1 - z0) * i) / slats;
    for (const x of [-W, -0.16, 0.16, W]) welds.push([x, x === W || x === -W ? y : y - 0.004, z]);
  }
  for (const s of [-1, 1]) {
    welds.push([s * W, y, z0 + Math.sign(z1 - z0) * 0.07], [s * W, y, z1 - Math.sign(z1 - z0) * 0.07]); // where the legs start
    for (const f of [0.3, 0.7]) hooks.push([s * (W + 0.02), y - 0.003, z0 + (z1 - z0) * f, s]);
  }
  return { welds, hooks };
}

/** A rack's weld beads at its joins and tie-down hooks on its outer rails, one merged mesh each, in the black of the frame. */
export function addRackDetail(root: THREE.Object3D, rack: { z0: number; z1: number; y: number; slats: number; W?: number }, MAT: MatSet): void {
  const { welds, hooks } = rackDetailPoints(rack);
  const bead = strip(new THREE.SphereGeometry(0.0105, 6, 4));
  mesh(mergeGeometries(welds.map(([x, y, z]) => bead.clone().translate(x, y, z))), MAT.frame, root, 'rackWelds');
  const hook = strip(new THREE.TorusGeometry(0.02, 0.0042, 5, 10, Math.PI)).rotateZ(Math.PI); // a U hanging below, its ends on the rail
  mesh(mergeGeometries(hooks.map(([x, y, z]) => hook.clone().translate(x, y, z))), MAT.frame, root, 'rackHooks');
}

/** The gear shift lever: a rod from a boss on the left of the engine out to a rubber-tipped peg by the footboard. Named for the wear. */
export function addShiftLever(root: THREE.Object3D, MAT: MatSet, at: Xyz = [0.15, 0.37, 0.04]): void {
  const g = new THREE.Group();
  g.name = 'gearLever';
  g.position.set(at[0], at[1], at[2]);
  root.add(g);
  mesh(strip(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10)).rotateZ(Math.PI / 2), MAT.alloy, g); // the boss on the case
  const end = new THREE.Vector3(0.15, -0.012, 0.075);
  const rod = strip(new THREE.CylinderGeometry(0.0065, 0.0065, end.length(), 8)).translate(0, end.length() / 2, 0);
  rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().normalize()));
  mesh(rod, MAT.steel, g);
  const peg = mesh(strip(new THREE.CylinderGeometry(0.0125, 0.0125, 0.05, 10)).rotateZ(Math.PI / 2), MAT.rubber, g);
  peg.position.copy(end);
}

/** Two cables from the bars' levers down the column to the shroud: a thicker brake cable on the left, the throttle on the right. */
export function addBarCables(bars: THREE.Object3D, MAT: MatSet, { cover = false }: { cover?: boolean } = {}): void {
  for (const s of [-1, 1]) {
    // Ahead of the pod (+z, away from the rider) and down past its foot, never through it: the pod's body is at x 0.15 to 0.2, z -0.07 to -0.03.
    const anchors = s > 0 ? [[0.262, 0.078, -0.01], [0.23, 0.085, 0.03], [0.14, 0.06, 0.045], [0.07, 0.0, 0.03], [0.04, -0.07, -0.005]] : [[-0.25, 0.07, -0.045], [-0.15, 0.045, -0.055], [-0.07, 0.0, -0.05], [-0.04, -0.07, -0.015]];
    if (cover) anchors.splice(s > 0 ? 2 : 1, 9, ...(s > 0 ? [[0.14, 0.066, 0.036], [0.075, 0.034, 0.012], [0.036, -0.034, -0.012]] : [[-0.150, 0.062, 0.006], [-0.075, 0.030, 0.006], [-0.036, -0.034, -0.014]])); // the Farm 300's go down inside its grey cover
    mesh(cableGeometry(anchors, s > 0 ? 0.0042 : 0.0032, { sag: 0.06 }), MAT.rubber, bars, s > 0 ? 'brakeCable' : 'throttleCable');
  }
}

/** The rear drum brake: the drum turns with the wheel (add to its `spin`), the backing plate stays (add to the wheel). */
export function addDrumBrake(wheel: THREE.Object3D, spin: THREE.Object3D, s: number, MAT: MatSet): void {
  const { plate } = drumGeometry({ r: 0.1, width: 0.05, side: s });
  const drum = strip(new THREE.LatheGeometry([[0.001, 0.032], [0.038, 0.032], [0.040, 0.025], [0.100, 0.025], [0.106, 0.012], [0.106, -0.012], [0.100, -0.025]].map(([r, y]) => new THREE.Vector2(r, y)), 22).rotateZ(-s * (Math.PI / 2))); // plain, as it is seen only past the rim
  mesh(drum.translate(-s * 0.065, 0, 0), MAT.engineDark, spin, 'brakeDrum');
  mesh(plate.translate(-s * 0.065, 0, 0), MAT.steel, wheel, 'brakePlate');
}

/** The dark cloth tape over a split in the rider's seat, in the seat's own flat frame (the caller tilts it with the seat). */
export function seatTape(MAT: MatSet, at: Xyz = [0.07, 0.9, -0.3]): THREE.Group {
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0x3f4246, roughness: 0.55 });
  const g = new THREE.Group();
  g.name = 'seatTape';
  g.position.set(at[0], at[1], at[2]);
  const strips = [
    strip(new THREE.BoxGeometry(0.05, 0.004, 0.17)).rotateY(0.4),
    strip(new THREE.BoxGeometry(0.04, 0.004, 0.09)).rotateY(-0.5).translate(0.015, 0.002, 0.1),
    strip(new THREE.BoxGeometry(0.04, 0.003, 0.03)).rotateY(0.4).rotateX(-0.35).translate(-0.045, 0.006, 0.07), // a corner lifting
  ];
  mesh(mergeGeometries(strips), tapeMat, g);
  mesh(strip(new THREE.BoxGeometry(0.008, 0.002, 0.13)).rotateY(0.4).translate(0.05, 0.0, -0.015), MAT.hole, g); // the split's dark edge, beside it
  return g;
}
