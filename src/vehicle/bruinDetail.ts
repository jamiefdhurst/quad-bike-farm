import * as THREE from 'three';
import { discGeometry, caliperGeometry } from './detail/brakes.ts';

// The Tamuras' front brakes (TODO 89), on the Bruin and the Ursa.

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name?: string) => {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
};

/** A front disc (add to the wheel's `spin`) and its caliper (add to the wheel). */
export function addFrontBrake(wheel: THREE.Object3D, spin: THREE.Object3D, s: number): void {
  const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.7 });
  const { disc, dark } = discGeometry({ r: 0.1, holes: 10 });
  disc.translate(-s * 0.065, 0, 0);
  mesh(disc, mat(0x9a9da0), spin, 'brakeDisc');
  if (dark) mesh(dark.translate(-s * 0.065, 0, 0), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }), spin);
  mesh(caliperGeometry({ r: 0.1, angle: 0.6, side: s }).translate(-s * 0.065, 0, 0), mat(0x2a2c2f), wheel, 'brakeCaliper');
}

