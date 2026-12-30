import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bentTube, rod } from './quadGeometry.ts';
import type { Point } from './quadGeometry.ts';

// What the mini moto's first model (TODO 94) was put together with, which the farm bike, the old bike, the mower and the Yak still are
// (the three-wheeler keeps its choke knob's rubber and mark): a mesh, a rounded box, a tube, a bent pipe and the choke's knob. The mini moto itself is in tz65Plastics.ts, tz65Engine.ts, tz65Chassis.ts and
// tz65Bars.ts since it was built again from photos (#2338).

export const mesh = <G extends THREE.BufferGeometry>(geo: G, mat: THREE.Material, parent: THREE.Object3D, name?: string): THREE.Mesh<G, THREE.Material> => {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
};
export const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string): THREE.Mesh => {
  const m = mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat, parent, name);
  m.position.set(x, y, z);
  return m;
};
export const tube = (a: Point, b: Point, r: number, mat: THREE.Material, parent: THREE.Object3D, radial = 8): THREE.Mesh => mesh(rod(a, b, r, radial), mat, parent);
export const pipe = (corners: readonly Point[], r: number, mat: THREE.Material, parent: THREE.Object3D, opts?: Parameters<typeof bentTube>[2]): THREE.Mesh =>
  mesh(bentTube(corners, r, opts), mat, parent);

export const CHOKE_KNOB = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
export const CHOKE_MARK = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.6 });
