import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { materialBall, type Kit } from '../../world/kits/catalogue.ts';

// Black cable ties pulled tight across a crack (#144): a flat strap lying on the surface, the square head at one end, and its tail, cut
// short or left long and sticking out past the head. The RB300's own tied mudguard and a plastic cracked in play both use it.

export const TIE_MATERIAL = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.6 });

/** One tie: where it lies on the surface, the way it runs and the way out of the surface, its length and how far its tail sticks out. */
export interface CableTie { at: THREE.Vector3; along: THREE.Vector3; normal: THREE.Vector3; length?: number; tail?: number }

const strapGeo = new RoundedBoxGeometry(0.0045, 0.005, 1, 2, 0.0015 * 0.999); // scaled along its length per tie
const headGeo = new RoundedBoxGeometry(0.009, 0.009, 0.014, 2, 0.003 * 0.999);
const tailGeo = new RoundedBoxGeometry(0.0035, 0.004, 1, 1, 0.0012 * 0.999);

/**
 * Cable ties on `parent`, each `{ at, along, normal, length = 0.07, tail = 0 }` in `parent`'s frame: `at` the middle of the strap on the
 * surface, `along` the way the strap runs (across the crack), `normal` out of the surface. `tail` is how far the cut end sticks out past
 * the head (0 cut flush). Returns the group, named `name`.
 */
export function cableTies(parent: THREE.Object3D, ties: CableTie[], { material = TIE_MATERIAL(), name = 'cableTies' }: { material?: THREE.Material; name?: string } = {}): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  const basis = new THREE.Matrix4();
  for (const t of ties) {
    const z = t.along.clone().normalize();
    const n = t.normal.clone().addScaledVector(z, -t.normal.dot(z)).normalize(); // square to the strap
    const x = new THREE.Vector3().crossVectors(n, z);
    basis.makeBasis(x, n, z);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    const len = t.length ?? 0.07;
    const strap = new THREE.Mesh(strapGeo, material);
    strap.name = 'cableTie';
    strap.scale.z = len;
    strap.position.copy(t.at).addScaledVector(n, 0.0005);
    strap.quaternion.copy(q);
    group.add(strap);
    const head = new THREE.Mesh(headGeo, material);
    head.name = 'cableTieHead';
    head.position.copy(t.at).addScaledVector(z, len / 2 - 0.001).addScaledVector(n, 0.002);
    head.quaternion.copy(q);
    group.add(head);
    if (t.tail !== undefined && t.tail > 0) {
      // The tail comes out of the head's far side and stands a little off the surface, as a tie's stiff end does.
      const tail = new THREE.Mesh(tailGeo, material);
      tail.name = 'cableTieTail';
      tail.scale.z = t.tail;
      tail.position.copy(t.at).addScaledVector(z, len / 2 + 0.006 + t.tail / 2).addScaledVector(n, 0.004 + t.tail * 0.15);
      tail.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.3));
      group.add(tail);
    }
  }
  parent.add(group);
  return group;
}

/** What the cable ties kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Cable ties',
  about: 'Black cable ties laid across a crack or round a harness, each a strap, a head and sometimes a cut tail',
  pieces: [
    { name: 'TIE_MATERIAL', about: 'The ties\' black nylon', takes: 'nothing', sample: (): THREE.Object3D => materialBall(TIE_MATERIAL()) },
    {
      name: 'cableTies', about: 'Ties added to a parent, each lying on the surface with the strap across it (strap along x, out of the surface +y)',
      takes: 'parent, [{ at, along, normal, length, tail }], { material, name }', sample: (): THREE.Object3D => {
        const parent = new THREE.Group();
        cableTies(parent, [
          { at: new THREE.Vector3(0, 0, 0), along: new THREE.Vector3(1, 0, 0), normal: new THREE.Vector3(0, 1, 0) },
          { at: new THREE.Vector3(0, 0, 0.05), along: new THREE.Vector3(1, 0, 0), normal: new THREE.Vector3(0, 1, 0), tail: 0.012 },
        ]);
        return parent;
      },
    },
  ],
};
