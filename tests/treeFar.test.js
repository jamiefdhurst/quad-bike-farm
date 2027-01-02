import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { simplifyGeometry, thinCards, fitCards, FAR_BARK_TRIANGLES, FAR_LEAF_KEEP } from '../src/world/treeFar.ts';
import { FIELD_OAKS } from '../src/world/kits/oak.ts';
import { fieldOaks } from '../src/world/fieldOaks.ts';
import { instanceModel } from '../src/world/assets.ts';
import { Scatter } from '../src/world/scatter.ts';
import { HedgeSwap } from '../src/world/hedgeFar.ts';

// The wood's oaks far away (#683): the farm's own oaks (#2463; two downloaded models before) and the light ones drawn in their place.
const tris = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
const models = {};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  for (const { near, far } of fieldOaks()) models[near.name] = { near, far };
});

const meshesOf = (root) => {
  const out = [];
  root.traverse((o) => o.isMesh && out.push(o));
  return out;
};
const bounds = (root) => new THREE.Box3().setFromObject(root);
const OAKS = FIELD_OAKS.map((o) => `oak ${o.name}`);
/** An oak's wood or its leaves, as a geometry of their own. */
const part = (mesh, leaves) => {
  const cut = mesh.geometry.userData.solid * 3;
  const out = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(mesh.geometry.attributes)) out.setAttribute(n, new THREE.BufferAttribute(leaves ? a.array.slice(cut * a.itemSize) : a.array.slice(0, cut * a.itemSize), a.itemSize));
  return out;
};

describe('the far oak', () => {
  it.each(OAKS)('%s keeps its size and has about a tenth of the triangles (500 to 750 of up to 6,000)', (name) => {
    const { near, far } = models[name];
    const count = (root) => meshesOf(root).reduce((s, m) => s + tris(m.geometry), 0);
    expect(count(near)).toBeGreaterThan(5000);
    expect(count(far)).toBeLessThanOrEqual(750);
    expect(count(far)).toBeGreaterThan(200);
    const a = bounds(near).getSize(new THREE.Vector3());
    const b = bounds(far).getSize(new THREE.Vector3());
    expect(b.y).toBeGreaterThan(a.y * 0.9);
    expect(b.y).toBeLessThan(a.y * 1.1);
    expect(b.x).toBeGreaterThan(a.x * 0.8);
    expect(b.x).toBeLessThan(a.x * 1.25);
    expect(meshesOf(far).length).toBe(meshesOf(near).length);
    meshesOf(far).forEach((m, i) => expect(m.material).toBe(meshesOf(near)[i].material));
  });

  it.each(OAKS)('%s is as tall and as wide as the near one about the same middle, so it does not jump as it changes over (#1570)', (name) => {
    const [a, b] = [bounds(models[name].near), bounds(models[name].far)];
    const [sa, sb] = [a.getSize(new THREE.Vector3()), b.getSize(new THREE.Vector3())];
    for (const k of ['x', 'y', 'z']) expect(Math.abs(sb[k] / sa[k] - 1), k).toBeLessThan(0.1);
    expect(a.getCenter(new THREE.Vector3()).distanceTo(b.getCenter(new THREE.Vector3()))).toBeLessThan(sa.y * 0.05);
  });

  it.each(OAKS)('%s keeps its trunk as thick as the near one, and its boughs up into the crown (#1570)', (name) => {
    // Its width where planes at a few heights cut its triangles, along x and along z.
    const widths = (geo, h) => {
      const at = (i) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, geo.index ? geo.index.array[i] : i);
      const box = new THREE.Box3();
      for (let t = 0; t < tris(geo) * 3; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
        const [p, q] = [at(t + a), at(t + b)];
        if ((p.y - h) * (q.y - h) < 0) box.expandByPoint(p.lerp(q, (h - p.y) / (q.y - p.y)));
      }
      const s = box.getSize(new THREE.Vector3());
      return [s.x, s.z];
    };
    const [near, far] = [part(models[name].near, false), part(models[name].far, false)];
    const mean = (geo, hs) => hs.flatMap((h) => widths(geo, h)).reduce((a, b) => a + b, 0) / hs.length / 2;
    const trunk = [0.1, 0.5, 1, 1.5, 2];
    expect(mean(far, trunk) / mean(near, trunk), 'trunk').toBeGreaterThan(0.9);
    expect(mean(far, trunk) / mean(near, trunk), 'trunk').toBeLessThan(1.1);
    const boughs = [3, 3.5, 4, 4.5];
    expect(mean(far, boughs) / mean(near, boughs), 'boughs').toBeGreaterThan(0.7);
    expect(tris(far)).toBeLessThanOrEqual(190); // no more than oak b had
  });

  it.each(OAKS)('%s keeps the size its leaf cards were grown to as they are fitted to the near crown', (name) => {
    const leaves = part(models[name].near, true);
    const thin = thinCards(leaves, 6, 2.2);
    const areaOf = (geo) => {
      const p = geo.attributes.position;
      const v = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
      let t = 0;
      for (let i = 0; i < p.count; i += 3) t += v(i + 1).sub(v(i)).cross(v(i + 2).sub(v(i))).length() / 2;
      return t;
    };
    expect(areaOf(fitCards(thin, 0, leaves, 0)) / areaOf(thin)).toBeCloseTo(1, 2);
    expect(areaOf(part(models[name].far, true)) / areaOf(thin), 'the far oak as it is drawn').toBeCloseTo(1, 2);
  });

  it('simplifies the trunk to the target and keeps it standing and round', () => {
    const bark = part(models[OAKS[0]].near, false);
    const out = simplifyGeometry(bark);
    expect(tris(out)).toBeLessThanOrEqual(FAR_BARK_TRIANGLES);
    expect(tris(out)).toBeGreaterThan(60);
    for (const n of ['position', 'normal', 'uv']) expect(out.attributes[n].count).toBe(out.attributes.position.count);
    for (let i = 0; i < out.attributes.normal.count; i++) expect(Math.hypot(out.attributes.normal.getX(i), out.attributes.normal.getY(i), out.attributes.normal.getZ(i))).toBeCloseTo(1, 3);
    for (const v of out.index.array) expect(v).toBeLessThan(out.attributes.position.count);
    out.computeBoundingBox();
    bark.computeBoundingBox();
    expect(out.boundingBox.max.y).toBeGreaterThan(bark.boundingBox.max.y * 0.7);
  });

  it('thins the leaf cards to one in four, each grown to fill the gap, with the same texture coordinates', () => {
    const leaves = part(models[OAKS[2]].near, true);
    // The model's cards are pairs of triangles that share an edge, in order: the thinning relies on it.
    const p = leaves.attributes.position;
    const at = (i) => [p.getX(i), p.getY(i), p.getZ(i)].join();
    let pairs = 0;
    for (let c = 0; c < p.count; c += 6) {
      const a = new Set([at(c), at(c + 1), at(c + 2)]);
      if ([at(c + 3), at(c + 4), at(c + 5)].filter((v) => a.has(v)).length >= 2) pairs++;
    }
    expect(pairs / (p.count / 6)).toBe(1);
    const out = thinCards(leaves);
    expect(tris(out)).toBeLessThanOrEqual(Math.ceil(tris(leaves) / FAR_LEAF_KEEP) + 2);
    expect(out.attributes.uv.count).toBe(out.attributes.position.count);
    expect(Object.keys(out.attributes).sort()).toEqual(Object.keys(leaves.attributes).sort());
  });

  it('is scattered into the same tiles as the near oak, so the swap by distance changes whole tiles', () => {
    const { near, far } = models[OAKS[0]];
    const matrices = [[0, 0], [10, 3], [140, 20], [141, -30], [-90, 200]].map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 0, z));
    const nearTiles = instanceModel(near, matrices);
    const farTiles = instanceModel(far, matrices);
    const keys = (g) => [...new Set(g.children.map((m) => m.userData.tile.key))].sort();
    expect(keys(farTiles)).toEqual(keys(nearTiles));
    const swap = new HedgeSwap(nearTiles, farTiles);
    swap.update({ x: 0, z: 0 }, 70, true);
    const visible = (g, key) => g.children.filter((m) => m.userData.tile.key === key).every((m) => m.visible);
    for (const key of keys(nearTiles)) {
      const tile = nearTiles.children.find((m) => m.userData.tile.key === key).userData.tile;
      const d = Math.hypot(Math.max(tile.minX, 0, -tile.maxX), Math.max(tile.minZ, 0, -tile.maxZ));
      expect(visible(nearTiles, key), `near ${key}`).toBe(d <= 70);
      expect(visible(farTiles, key), `far ${key}`).toBe(d > 70);
    }
  });

  it('draws every tree within the distance in full, whichever model stands first in its tile (#1570)', () => {
    // An oak at the far end of a tile and a tall tree of another kind at the near end, as by the Old Pit's farm gate: the tile was measured to the oak alone.
    const stand = (x, z) => new THREE.Matrix4().makeTranslation(x, 0, z);
    const scatter = new Scatter();
    scatter.add(models[OAKS[0]].near, [stand(55, 5)], { far: () => models[OAKS[0]].far });
    scatter.add(models[OAKS[2]].near, [stand(5, 5)], { far: () => models[OAKS[2]].far });
    const scene = new THREE.Scene();
    const swap = scatter.build(scene);
    const near = scene.getObjectByName('trees');
    for (const [x, full] of [[-60, true], [-80, false]]) {
      swap.update({ x, z: 5 }, 70, true);
      expect(near.children.every((m) => m.visible === full), `from ${x}`).toBe(true);
    }
  });
});
