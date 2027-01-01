import { describe, it, expect, beforeAll, vi } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { oakShareAt } from '../src/world/fieldOaks.ts';
import { Scatter } from '../src/world/scatter.ts';
import { FarInstances } from '../src/world/farBatch.ts';
import { farBush, thinClumps, FAR_CLUMP_KEEP } from '../src/world/treeFar.ts';

// Every builder's oaks and bushes scattered once, with their far versions beyond treeFullDistance (#837), on the farm's real bush and its own oaks (#2463).
const tris = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
const models = {};

function loadGlb(name) {
  const buf = fs.readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
  const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Promise((resolve, reject) => new GLTFLoader().parse(data, '', resolve, reject));
}

beforeAll(async () => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('document', {
    createElement: () => fakeCanvas(),
    createElementNS: () => ({ style: {}, width: 4, height: 4, addEventListener(type, fn) { this['_' + type] = fn; }, removeEventListener() {}, set src(_) { setTimeout(() => this._load?.({}), 0); } }),
  });
  URL.createObjectURL = () => 'blob:stand-in';
  URL.revokeObjectURL = () => {};
  for (const [key, file] of [['bush', 'bush']]) models[key] = { scene: (await loadGlb(file)).scene };
}, 60000);

const at = (x, z) => new THREE.Matrix4().makeTranslation(x, 0, z);
const meshesOf = (root) => {
  const out = [];
  root.traverse((o) => o.isMesh && out.push(o));
  return out;
};

describe('the far bush', () => {
  it('keeps one leaf clump in two whole, with the texture coordinates and normals as they were, about the same size, with its material', () => {
    const near = models.bush.scene;
    const far = farBush(near);
    const count = (root) => meshesOf(root).reduce((s, m) => s + tris(m.geometry), 0);
    expect(count(near)).toBe(360);
    expect(count(far)).toBeLessThanOrEqual(Math.ceil(360 / FAR_CLUMP_KEEP) + 30);
    expect(count(far)).toBeGreaterThan(120);
    const geo = meshesOf(near)[0].geometry;
    const thin = thinClumps(geo);
    expect(Object.keys(thin.attributes).sort()).toEqual(Object.keys(geo.attributes).sort());
    // every normal and texture coordinate of the far bush is one the near bush has: nothing averaged
    const has = (attr) => new Set(Array.from({ length: attr.count }, (_, i) => Array.from({ length: attr.itemSize }, (_, c) => attr.array[i * attr.itemSize + c].toFixed(5)).join()));
    for (const n of ['normal', 'uv']) {
      const known = has(geo.attributes[n]);
      for (const v of has(thin.attributes[n])) expect(known.has(v)).toBe(true);
    }
    const a = new THREE.Box3().setFromObject(near).getSize(new THREE.Vector3());
    const b = new THREE.Box3().setFromObject(far).getSize(new THREE.Vector3());
    for (const k of ['x', 'y', 'z']) {
      expect(b[k]).toBeGreaterThan(a[k] * 0.95);
      expect(b[k]).toBeLessThan(a[k] * 1.15);
    }
    meshesOf(far).forEach((m, i) => expect(m.material).toBe(meshesOf(near)[i].material));
  });
});

describe('Scatter', () => {
  it('draws the oaks two builders put in one tile as one batch a material, not one for each builder', () => {
    const scatter = new Scatter();
    scatter.oaks([[at(5, 5), at(20, 10)], []]); // the boundary tree line, say
    scatter.oaks([[at(30, 40)], [at(12, 50)]]); // and a lane's hedgerow oaks in the same 60 m tile
    const scene = new THREE.Scene();
    scatter.build(scene);
    const near = scene.getObjectByName('trees');
    const far = scene.getObjectByName('treesFar');
    expect(new Set(near.children.map((m) => m.material)).size).toBe(1); // bark and leaves in the one material (#2463)
    expect(new Set(near.children.map((m) => m.geometry)).size, 'one tile: one batch for each shape in it, whoever placed it').toBe(near.children.length);
    expect(near.children.reduce((n, m) => n + m.count, 0)).toBe(4);
    expect(near.children.length).toBeLessThan(4);
    expect(far.children.length).toBe(near.children.length);
  });

  it('keeps a bush that casts a shadow apart from the bushes under trees or along a hedge, which do not', () => {
    const scatter = new Scatter();
    scatter.bushes(models, [at(1, 1), at(2, 2)]);
    scatter.bushes(models, [at(3, 3)], { castShadow: true });
    scatter.bushes(models, [at(4, 4)]);
    const scene = new THREE.Scene();
    scatter.build(scene);
    const near = scene.getObjectByName('trees').children;
    expect(near.map((m) => [m.castShadow, m.count]).sort()).toEqual([[false, 3], [true, 1]]);
  });

  it('swaps a whole tile for its far oaks and bushes beyond the distance, and back as you come near', () => {
    const scatter = new Scatter();
    scatter.oaks([[at(10, 10), at(200, 10)], [at(205, 30)]]);
    scatter.bushes(models, [at(15, 12), at(210, 12)]);
    const scene = new THREE.Scene();
    const swap = scatter.build(scene);
    const near = scene.getObjectByName('trees').children;
    const far = scene.getObjectByName('treesFar').children;
    const inTile = (list, x) => list.filter((m) => m.userData.tile.key === `${Math.floor(x / 60)},0`);
    swap.update({ x: 0, z: 0 }, 70, true);
    expect(inTile(near, 10).every((m) => m.visible) && inTile(far, 10).every((m) => !m.visible)).toBe(true);
    expect(inTile(near, 200).every((m) => !m.visible) && inTile(far, 200).every((m) => m.visible)).toBe(true);
    expect(inTile(far, 200).length).toBe(3); // an oak of each list's, and the bush
    swap.update({ x: 190, z: 0 }, 70, true);
    expect(inTile(near, 200).every((m) => m.visible) && inTile(far, 200).every((m) => !m.visible)).toBe(true);
  });

  it('draws the far oaks and bushes as one InstancedMesh a big tile a material, holding exactly the instances of its far 60 m tiles (#1076)', () => {
    const scatter = new Scatter();
    scatter.oaks([[at(10, 10), at(70, 10), at(130, 10), at(340, 10)], [at(75, 30)]]);
    scatter.bushes(models, [at(15, 12), at(135, 12)]);
    const scene = new THREE.Scene();
    const swap = scatter.build(scene);
    const far = [...scene.getObjectByName('treesFar').children];
    const before = new Map(far.map((m) => [m, Array.from({ length: m.count }, (_, i) => { const x = new THREE.Matrix4(); m.getMatrixAt(i, x); return x.elements.map((v) => v.toFixed(4)).join(' '); })]));
    const batched = new FarInstances([swap]);
    expect(scene.getObjectByName('treesFar').children.filter((m) => far.includes(m))).toEqual([]); // the 60 m meshes are no longer drawn
    const big = (x) => batched.batches.filter((b) => b.ranges.some((r) => r.mesh.userData.tile.minX >= x && r.mesh.userData.tile.minX < x + 240));
    expect(new Set(big(0).map((b) => b.mesh.geometry)).size).toBe(big(0).length); // one batch a shape in the first big tile (the oaks' and the bush's)
    expect(new Set(big(0).map((b) => b.mesh.material)).size).toBe(2); // in two materials
    const drawn = (b) => Array.from({ length: b.mesh.count }, (_, i) => { const x = new THREE.Matrix4(); b.mesh.getMatrixAt(i, x); return x.elements.map((v) => v.toFixed(4)).join(' '); }).sort();
    const expected = (b, keys) => b.ranges.filter((r) => keys.includes(r.mesh.userData.tile.key)).flatMap((r) => before.get(r.mesh)).sort();
    for (const [x, keys] of [[-20, ['2,0', '5,0']], [200, ['0,0', '1,0', '5,0']]]) { // from x -20 the tile at 60 to 75 is under 100 m, 130 is past it
      swap.update({ x, z: 0 }, 100, true);
      batched.sync();
      for (const b of batched.batches) {
        expect(drawn(b)).toEqual(expected(b, keys));
        expect(b.mesh.visible).toBe(b.mesh.count > 0);
      }
    }
    expect(batched.sync()).toBe(0);
  });

  it('draws the far oaks in tiles twice across away from where you start, each instance still once (#1490)', () => {
    const scatter = new Scatter();
    const inOneShape = (x) => at(x, [10, 20, 30, 40, 50].find((z) => oakShareAt(x, z) < 0.5)); // the list is dealt into shapes by place (#2463), and a batch is one shape's
    const spots = [10, 300, 970, 1210, 1450].map(inOneShape);
    scatter.oaks([spots, []]);
    const scene = new THREE.Scene();
    const swap = scatter.build(scene);
    swap.update({ x: -5000, z: 0 }, 100, true); // all of them far
    const xs = (batched) => {
      const bark = batched.batches[0].mesh.material;
      return batched.batches.filter((b) => b.mesh.material === bark).map((b) => b.ranges.map((r) => Math.round(r.mesh.userData.tile.minX / 10) * 10));
    };
    const batched = new FarInstances([swap], { home: { x: 0, z: 0 } });
    expect(xs(batched)).toEqual([[10], [300], [970, 1210], [1450]]);
    expect(batched.batches.reduce((n, b) => n + b.mesh.count, 0)).toBe(spots.length * new Set(batched.batches.map((b) => b.mesh.material)).size);
  });

  it('builds nothing and gives no swap when no builder placed anything', () => {
    const scatter = new Scatter();
    scatter.oaks([[], []]);
    const scene = new THREE.Scene();
    expect(scatter.build(scene)).toBe(null);
    expect(scene.children.length).toBe(0);
  });
});
