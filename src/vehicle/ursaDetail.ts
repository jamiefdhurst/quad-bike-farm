import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boltsMesh } from '../world/kits/fixings.ts';
import { bentTube, rod } from './quadGeometry.ts';
import { decalMesh, MAKER_FOR } from './detail/decals.ts';
import type { MatSet } from './detail/parts.ts';
import { URSA_BUMPER, URSA_DECK, URSA_FACE, URSA_RACKS, bumperPoints } from './ursaBody.ts';

// The loan quad's own parts (TODO 96): its bumper, rack blocks, grille and tail, which were the Bruin's too until that was built again from
// photos (#2332), and the stickers, the dealer's among them.

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string) => {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
};

const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string) => {
  const m = mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat, parent, name);
  m.position.set(x, y, z);
  return m;
};

const tube = (a: readonly number[], b: readonly number[], r: number, mat: THREE.Material, parent: THREE.Object3D, radial = 8) => mesh(rod(a, b, r, radial), mat, parent);

/**
 * The front: a steel bumper (a cross bar, two uprights from the rack's front rail, wings back to the fender faces) in black plastic
 * end blocks bolted to the faces, a skid plate under the nose, the grille between the lamps and the maker's badge on it. The lamps
 * themselves are the model's (they share its lens material).
 */
export function addUrsaFront(root: THREE.Object3D, MAT: MatSet): void {
  const steel = MAT.frame; // black
  const face = URSA_FACE;
  const B = URSA_BUMPER;
  const P = bumperPoints(B);
  for (const side of [P.left, P.right]) {
    mesh(bentTube([side.upper, side.knee, side.lower], 0.016, { bend: 0.05, steps: 5 }), steel, root, 'bumperUpright');
    mesh(bentTube([side.wing, side.end], 0.016, { bend: 0.03 }), steel, root, 'bumperWing');
  }
  tube([P.right.end[0], B.y, B.z - 0.04], [P.left.end[0], B.y, B.z - 0.04], 0.017, steel, root).name = 'bumperBar';
  tube([P.right.lower[0], B.y, B.z - 0.04], [P.left.lower[0], B.y, B.z - 0.04], 0.012, steel, root); // a second bar low behind the first, the way the real one braces
  // The end blocks, reaching back into the fender faces (the face is at URSA_FACE.z), and the bolts through them.
  for (const s of [-1, 1]) {
    rbox(0.075, 0.06, 0.15, 0.014, MAT.plastic, s * (B.endX + 0.03), B.y, face.z + 0.055, root, 'bumperBlock'); // its top is below the lamps' surrounds
    const bolts = boltsMesh([[s * (B.endX + 0.03), B.y + 0.02, 0], [s * (B.endX + 0.03), B.y - 0.02, 0]], [0, 0, 1], MAT.chrome, { size: 0.011, kind: 'hex', name: 'bumperBolts' });
    bolts.position.z = face.z + 0.13;
    root.add(bolts);
  }
  rbox(0.54, 0.018, 0.3, 0.006, MAT.plastic, 0, 0.445, 0.76, root, 'skidPlate'); // under the nose, from the face back under the radiator

  // The grille, in plain boxes (the kit's rounded grille costs 3,000 triangles a quad for what shows from two metres): a dark back, a
  // frame, three vertical bars in the middle and a fine run of fins either side where the real one has mesh.
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.deleteAttribute('uv');
    return g.translate(x, y, z);
  };
  const g = new THREE.Group();
  g.name = 'grille';
  g.position.set(0, face.grilleY, face.z - 0.004);
  root.add(g);
  const frame = [box(0.3, 0.012, 0.03, 0, 0.0725, 0.01), box(0.3, 0.012, 0.03, 0, -0.0725, 0.01), box(0.012, 0.145, 0.03, 0.144, 0, 0.01), box(0.012, 0.145, 0.03, -0.144, 0, 0.01)];
  for (const x of [-0.07, 0.07]) frame.push(box(0.01, 0.133, 0.024, x, 0, 0.007));
  mesh(mergeGeometries(frame), MAT.plastic, g, 'grilleFrame');
  mesh(box(0.28, 0.134, 0.004, 0, 0, -0.002), MAT.hole, g, 'grilleDark');
  const bars = [-0.03, 0, 0.03].map((x) => box(0.016, 0.134, 0.022, x, 0, 0.009));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bars.push(box(0.065, 0.004, 0.012, s * 0.108, -0.055 + i * 0.022, 0.004));
  mesh(mergeGeometries(bars), MAT.engineDark, g, 'grilleBars');
  const badge = decalMesh('badge', { maker: MAKER_FOR.ursa }, { width: 0.05, name: 'badge' });
  badge.position.set(0, face.grilleY, face.z + 0.0155); // on the middle bar's front face, a millimetre off it
  root.add(badge);
}

/**
 * The two black mounts on the front rack's front rail, a block each with its bolts, which the bumper's uprights hang from. They stand
 * on the rail and are bolted through it.
 */
export function addUrsaRackBlocks(root: THREE.Object3D, MAT: MatSet): void {
  const R = URSA_RACKS.front;
  for (const s of [-1, 1]) {
    rbox(0.12, 0.04, 0.1, 0.012, MAT.plastic, s * URSA_BUMPER.upright, R.y - 0.008, R.z1 - 0.02, root, 'rackBlock');
    const bolts = boltsMesh([[s * URSA_BUMPER.upright - 0.035, 0, R.z1 - 0.02], [s * URSA_BUMPER.upright + 0.035, 0, R.z1 - 0.02]], [0, 1, 0], MAT.chrome, { size: 0.011, kind: 'flange', name: 'rackBlockBolts' });
    bolts.position.y = R.y + 0.012;
    root.add(bolts);
  }
}

/**
 * The rear: a black panel on the rear deck's face carrying the tail lamp and a reflector either side, and a cross beam under it with
 * the hitch plate (the hitch is the model's). The lamp lens is `MAT.tail`, which the tail light code finds.
 */
export function addUrsaRear(root: THREE.Object3D, MAT: MatSet): void {
  const z = URSA_DECK.rear.zf;
  rbox(0.3, 0.1, 0.06, 0.014, MAT.plastic, 0, 0.64, z - 0.02, root, 'tailPanel');
  rbox(0.16, 0.05, 0.016, 0.008, MAT.tail, 0, 0.645, z - 0.056, root, 'tailLamp');
  const reflector = new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.15, metalness: 0.3 });
  for (const s of [-1, 1]) rbox(0.05, 0.026, 0.01, 0.005, reflector, s * 0.105, 0.67, z - 0.05, root, 'tailReflector');
  tube([-0.3, 0.46, z - 0.06], [0.3, 0.46, z - 0.06], 0.018, MAT.frame, root, 8).name = 'rearBeam';
  for (const s of [-1, 1]) tube([s * 0.3, 0.46, z - 0.06], [s * 0.3, 0.6, z + 0.0], 0.014, MAT.frame, root, 6); // up into the deck's face either side
}

/** The model's name along each side of the tank cover, the dealer's sticker on the rear fender's top beside the seat, and a warning label. */
export function addUrsaDecals(root: THREE.Object3D): void {
  for (const s of [-1, 1]) {
    const name = decalMesh('stripes', { colours: ['#1c3b78', '#e4572e'], text: 'Ursa 450', ink: '#ffffff' }, { width: 0.26, name: 'tankDecal' });
    name.position.set(s * 0.193, 0.79, 0.3); // the tank cover's side, a millimetre proud
    name.rotation.y = s * (Math.PI / 2);
    root.add(name);
  }
  const dealer = decalMesh('dealer', {}, { width: 0.12, name: 'dealerDecal' });
  dealer.position.set(0.445, URSA_DECK.rear.top - URSA_DECK.rear.crown * 0.55 + 0.001, -0.42); // flat on the left rear fender's top beside the seat
  dealer.rotation.x = -Math.PI / 2;
  root.add(dealer);
  const warn = decalMesh('warning', {}, { width: 0.08, name: 'warningDecal' });
  warn.position.set(-0.445, URSA_DECK.rear.top - URSA_DECK.rear.crown * 0.55 + 0.001, -0.42);
  warn.rotation.x = -Math.PI / 2;
  warn.rotation.z = Math.PI;
  root.add(warn);
}
