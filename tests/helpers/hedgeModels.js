import fs from 'node:fs';
import * as THREE from 'three';
import { leafReach } from '../../src/world/hedgeSolid.ts';
import { decodePng, glbImage } from './png.js';

// The hedge and bush models read straight from their .glb files, for the tests that lay hedges as the game does without Three.js's loader
// (hedgeColliders.test.js, farmPlacement.test.js).

/** The model's vertices as a stand-in the code reads (traverse, matrixWorld and a position attribute), straight from the .glb. */
export function glbModel(name) {
  const b = fs.readFileSync(new URL(`../../public/models/${name}.glb`, import.meta.url));
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString());
  const acc = j.accessors[j.meshes[0].primitives[0].attributes.POSITION];
  const view = j.bufferViews[acc.bufferView];
  const off = 20 + n + 8 + (view.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = view.byteStride || 12;
  const sc = j.nodes.find((x) => x.mesh !== undefined).scale[0];
  const xyz = (i, k) => b.readFloatLE(off + i * stride + 4 * k) * sc;
  const verts = Array.from({ length: acc.count }, (_, i) => [xyz(i, 0), xyz(i, 1), xyz(i, 2)]);
  const position = { count: verts.length, getX: (i) => verts[i][0], getY: (i) => verts[i][1], getZ: (i) => verts[i][2] };
  const mesh = { isMesh: true, geometry: { attributes: { position } }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  const lo = [0, 1, 2].map((k) => Math.min(...verts.map((v) => v[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...verts.map((v) => v[k])));
  return { root: { traverse: (f) => f(mesh) }, verts, size: { x: hi[0] - lo[0], y: hi[1] - lo[1], z: hi[2] - lo[2] } };
}

/** The corners of the points' outline in plan (x, z): every limit checked here is a distance in a direction, so a corner is the farthest. */
export function outline(verts) {
  const pts = [...new Map(verts.map((v) => [`${v[0].toFixed(4)},${v[2].toFixed(4)}`, v])).values()].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[2] - o[2]) - (a[2] - o[2]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const p of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/** How far the hedge block's leaves reach (hedgeSolid.js `leafReach`), as props.js works it out from the model: `{ block }`. The hedges have no bushes (#1124). */
export function hedgeReach() {
  const hedge = glbModel('hedge');
  return { block: leafReach(hedge.root, hedge.size) };
}

/** The hedge block as the game loads it, a mesh of its real triangles and uvs in a group, for a test that fires rays at it; `leafAt(uv)` says whether its picture has leaf there. */
export function hedgeScene() {
  const b = fs.readFileSync(new URL('../../public/models/hedge.glb', import.meta.url));
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString());
  const read = (i, Type, size) => {
    const a = j.accessors[i];
    const v = j.bufferViews[a.bufferView];
    const from = b.byteOffset + 20 + n + 8 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new Type(b.buffer.slice(from, from + a.count * size * Type.BYTES_PER_ELEMENT));
  };
  const { attributes, indices } = j.meshes[0].primitives[0];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(read(attributes.POSITION, Float32Array, 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(read(attributes.TEXCOORD_0, Float32Array, 2), 2));
  geo.setIndex(new THREE.BufferAttribute(read(indices, Uint16Array, 1), 1));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
  mesh.scale.setScalar(j.nodes.find((x) => x.mesh !== undefined).scale[0]);
  const scene = new THREE.Group();
  scene.add(mesh);
  const picture = decodePng(glbImage(b));
  const leafAt = (uv) => {
    const [x, y] = [uv.x, uv.y].map((c, i) => Math.floor((c - Math.floor(c)) * [picture.width, picture.height][i]));
    return picture.data[(y * picture.width + x) * 4 + 3] >= 128; // the game draws the leaves cut out at half (assets.ts)
  };
  return { scene, leafAt };
}
