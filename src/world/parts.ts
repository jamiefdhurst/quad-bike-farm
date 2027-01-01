// Collects boxes, tubes and the like per material and builds one merged mesh each, so a whole machine is a few draw calls (the pit's props use
// it; the vehicles' detail kit is a different thing, in src/vehicle/detail).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldBox } from './outbuildingProps.ts';

const UP = new THREE.Vector3(0, 1, 0);

/** A transform from a position and a turn about y (and a tilt about z, if wanted). */
export const placement = (x: number, y: number, z: number, ry = 0, rz = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));

/** A point as [x, y, z]. */
export type Point3 = readonly number[];

/** `geo`'s every vertex in one colour, for a material that takes them. */
export function tinted(geo: THREE.BufferGeometry, r: number, g = r, b = g): THREE.BufferGeometry {
  const n = geo.getAttribute('position').count;
  const colour = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colour.set([r, g, b], i * 3);
  return geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
}

export class Parts {
  declare byMaterial: Map<THREE.Material, THREE.BufferGeometry[]>;

  constructor() {
    this.byMaterial = new Map();
  }

  /** The geometries in `material` so far, a fresh list the first time. */
  #listFor(material: THREE.Material): THREE.BufferGeometry[] {
    let list = this.byMaterial.get(material);
    if (!list) {
      list = [];
      this.byMaterial.set(material, list);
    }
    return list;
  }

  /** Adds `geo` (a fresh geometry) in `material`, placed by position and the Euler rotation (x, y, z) in radians. */
  add(material: THREE.Material, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    this.#listFor(material).push(geo);
    return this;
  }

  box(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, tile = 2, tileV = tile): this {
    return this.add(material, worldBox(w, h, d, tile, tileV), x, y, z, 0, ry, 0);
  }

  /**
   * A box whose texture carries on across its neighbours: the long faces take their u from where the box stands (and v from its height, in
   * `tileV` metres a tile), so a ribbed wall cut into pieces round its windows keeps its ribs in line and its rust at the foot. `alongZ` is for a
   * wall whose length runs along z (an end wall), the long faces then being the +x and -x ones.
   */
  wall(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, tile = 1, tileV = tile, alongZ = false): this {
    const geo = worldBox(w, h, d, tile, tileV);
    const uv = geo.getAttribute('uv');
    const dv = (y - h / 2) / tileV;
    if (alongZ) {
      for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) - (z + d / 2) / tile, uv.getY(i) + dv); // +x, u runs along -z
      for (let i = 4; i < 8; i++) uv.setXY(i, uv.getX(i) + (z - d / 2) / tile, uv.getY(i) + dv); // -x, u runs along +z
    } else {
      for (let i = 16; i < 20; i++) uv.setXY(i, uv.getX(i) + (x - w / 2) / tile, uv.getY(i) + dv); // +z, u runs along +x
      for (let i = 20; i < 24; i++) uv.setXY(i, uv.getX(i) - (x + w / 2) / tile, uv.getY(i) + dv); // -z, u runs along -x
    }
    return this.add(material, geo, x, y, z);
  }

  /** A beam from a to b (in the x-y plane, at depth z), `h` thick, `d` wide. */
  beam(material: THREE.Material, ax: number, ay: number, bx: number, by: number, h: number, d: number, z = 0, tile = 2): this {
    const len = Math.hypot(bx - ax, by - ay);
    return this.add(material, worldBox(len, h, d, tile), (ax + bx) / 2, (ay + by) / 2, z, 0, 0, Math.atan2(by - ay, bx - ax));
  }

  /** A cylinder with its axis along z (a wheel, a roller, a pin). */
  wheel(material: THREE.Material, r: number, width: number, x: number, y: number, z: number, segments = 14): this {
    return this.add(material, new THREE.CylinderGeometry(r, r, width, segments), x, y, z, Math.PI / 2, 0, 0);
  }

  /** A cylinder from point a to point b (arrays of x, y, z), radius r at a and r2 at b. */
  rod(material: THREE.Material, a: Point3, b: Point3, r: number, r2 = r, segments = 8): this {
    const [ax = NaN, ay = NaN, az = NaN] = a;
    const [bx = NaN, by = NaN, bz = NaN] = b;
    const dir = new THREE.Vector3(bx - ax, by - ay, bz - az);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(r2, r, len, segments);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    return this.add(material, geo, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  }

  /** A flat profile (points [x, y]) pushed out `depth` along z, centred on z = 0: a plate, a bucket's side, a counterweight. */
  extrude(material: THREE.Material, points: ReadonlyArray<readonly number[]>, depth: number, x = 0, y = 0, z = 0, ry = 0): this {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], p[1]))), { depth, bevelEnabled: false, steps: 1 });
    geo.translate(0, 0, -depth / 2);
    return this.add(material, geo, x, y, z, 0, ry, 0);
  }

  /** Adds all of another set of parts, moved by `matrix`, so a door or a window built on its own hinge becomes part of the same few meshes. */
  merge(other: Parts, matrix: THREE.Matrix4): this {
    for (const [material, geos] of other.byMaterial) {
      const list = this.#listFor(material);
      for (const g of geos) list.push(g.clone().applyMatrix4(matrix));
    }
    return this;
  }

  /** The parts as a group of meshes, one per material. */
  build({ castShadow = true }: { castShadow?: boolean } = {}): THREE.Group {
    const group = new THREE.Group();
    for (const [material, geos] of this.byMaterial) {
      const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g)); // an extrusion is not indexed and a box is, and a merge wants them alike
      const mesh = new THREE.Mesh(mergeGeometries(flat, false), material);
      mesh.name = material.name || '';
      mesh.castShadow = castShadow && !material.transparent; // glass and decals cast no shadow, which also saves a draw call in the sun's pass
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
