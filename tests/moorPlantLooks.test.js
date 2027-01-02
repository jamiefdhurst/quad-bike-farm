import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createHash } from 'node:crypto';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { tussockModel, MOOR_TUSSOCK } from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';

// The Moor's tussocks and rushes as the real plants, cut from the plants' atlas (#1430).

describe('the Moor\'s plants through the year (#1430)', () => {
  it('gives the Moor\'s tussock a straw skirt and a raised base, and leaves the meadow\'s as it was', () => {
    const meadow = tussockModel(seeded(5));
    const again = tussockModel(seeded(5), { height: 0.48, blades: 32, width: 0.05, straw: 0, base: false });
    expect(Array.from(again.getAttribute('position').array)).toEqual(Array.from(meadow.getAttribute('position').array));
    const moor = tussockModel(seeded(5), MOOR_TUSSOCK);
    const low = (g) => { const p = g.getAttribute('position'); let n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.08) n++; return n; };
    expect(low(moor)).toBeGreaterThan(low(meadow) * 1.5); // the stool: old straw packed low round the foot
    expect(moor.getAttribute('position').count).toBeGreaterThan(meadow.getAttribute('position').count * 0.9);
  });
});

describe('the Moor\'s plants keep their numbers and draw distance (#1430)', () => {
  let groups;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildMoorProps } = await import('../src/world/moorProps.ts');
    const draw = new DrawDistance({ ...DEFAULT_GRAPHICS_PARAMS });
    const stub = new Proxy(function () {}, { get: () => stub, apply: () => stub });
    const c = { ...headlessContext(), drawDistance: draw, fixedBox: () => {}, physics: stub, RAPIER: stub };
    const moor = buildMoorProps(c);
    moor.setDate({ month: 0, dom: 10 });
    groups = draw.groups;
  });
  const count = (name) => {
    const g = groups.find((x) => x.group.name === name);
    let n = 0;
    g.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) n += o.count; });
    expect(g.key).toBe('roughDistance');
    return n;
  };
  it('has the 44,000 heather clumps, the 6,500 bracken and the flushes\' tussocks and rushes', () => {
    expect(count('moor heather')).toBe(44000);
    expect(count('moor bracken')).toBe(6500);
    expect(count('moor tussocks') + count('moor rushes')).toBe(651);
  });
  it('stands the tussocks, rushes and cotton grass where main had them', () => { // pinned from a hash of every placement that matched main's
    const hash = createHash('sha1');
    for (const name of ['moor tussocks', 'moor rushes', 'moor cotton grass']) {
      groups.find((x) => x.group.name === name).group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) for (let i = 0; i < o.count; i++) hash.update(Array.from(o.instanceMatrix.array.slice(i * 16, i * 16 + 16), (v) => v.toFixed(4)).join());
      });
    }
    expect(hash.digest('hex').slice(0, 12)).toBe('22d58ff37a16');
  });
  it('stands every clump of heather and bracken where main had it, the same size and turned the same way (#2210)', () => {
    const hashOf = (name) => { // sorted, as a tile may be drawn in another order
      const at = [];
      groups.find((x) => x.group.name === name).group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) for (let i = 0; i < o.count; i++) at.push(Array.from(o.instanceMatrix.array.slice(i * 16, i * 16 + 16), (v) => v.toFixed(4)).join());
      });
      return createHash('sha1').update(at.sort().join('\n')).digest('hex').slice(0, 12);
    };
    expect([hashOf('moor heather'), hashOf('moor bracken')]).toEqual(['cc4fcb316f60', 'dfd7c65c966a']);
  });
});

describe('the heather is a tangle of shoots on woody stems (#2210)', () => {
  const shapes = async () => {
    const { heatherModel, HEATHER_SHAPES } = await import('../src/world/kits/nature.ts');
    return HEATHER_SHAPES.map((shape, i) => heatherModel(seeded(11 + i), shape));
  };
  /** The model's cards: each four corners, foot first, as [foot left, foot right, top right, top left]. */
  const cardsOf = (geo) => {
    const p = geo.getAttribute('position');
    const at = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
    return Array.from({ length: p.count / 6 }, (_, c) => [at(c * 6), at(c * 6 + 1), at(c * 6 + 2), at(c * 6 + 5)]);
  };
  it('has no closed hull: every edge of every card is its own, and it costs no more triangles than the dome it takes the place of', async () => {
    for (const geo of await shapes()) {
      expect(geo.getAttribute('position').count / 3).toBeLessThanOrEqual(80);
      const key = (v) => v.toArray().map((n) => n.toFixed(3)).join();
      const edges = new Map();
      for (const c of cardsOf(geo)) c.forEach((v, i) => { const e = [key(v), key(c[(i + 1) % 4])].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1); });
      expect(Math.max(...edges.values())).toBe(1); // a hull's faces share their edges
    }
  });
  it('stands every sprig by a branch of the one root, near upright and in the ground', async () => {
    for (const geo of await shapes()) {
      const cards = cardsOf(geo);
      const stems = cards.slice(0, geo.userData.stems);
      const sprigs = cards.slice(geo.userData.stems, -geo.userData.rim);
      expect(stems.length).toBeGreaterThanOrEqual(5);
      expect(sprigs.length).toBeGreaterThan(stems.length * 2);
      for (const s of stems) expect(Math.hypot(s[0].x, s[0].z)).toBeLessThan(0.05); // each from the root
      for (const s of sprigs) {
        const foot = s[0].clone().lerp(s[1], 0.5);
        const ways = stems.map((c) => c[1].clone().setY(0).normalize().dot(foot.clone().setY(0).normalize()));
        expect(Math.max(...ways)).toBeGreaterThan(Math.cos(0.9)); // round one of the branches
        expect(foot.y).toBeLessThan(0.01); // in the ground, not over it
        expect(s[3].clone().sub(s[0]).normalize().y).toBeGreaterThan(0.8);
      }
    }
  });
  it('closes its edge with the rim: low billows all the way round with no gap, faced outward, their feet in the ground', async () => {
    for (const geo of await shapes()) {
      const cards = cardsOf(geo);
      const rim = cards.slice(-geo.userData.rim);
      const sprigs = cards.slice(geo.userData.stems, -geo.userData.rim);
      const spans = rim.map((c) => {
        const foot = c[0].clone().lerp(c[1], 0.5);
        const out = foot.clone().setY(0).normalize();
        expect(foot.y).toBeLessThan(0);
        expect(Math.abs(c[1].clone().sub(c[0]).normalize().dot(out))).toBeLessThan(0.6); // along the edge, not across it
        return c.slice(0, 2).map((p) => Math.atan2(p.z, p.x));
      });
      for (let way = -3.1; way < 3.1; way += 0.1) { // seen from any side there is rim in front
        const near = spans.some(([p, q]) => { const wide = Math.abs(Math.atan2(Math.sin(q - p), Math.cos(q - p))); return [p, q].every((e) => Math.abs(Math.atan2(Math.sin(way - e), Math.cos(way - e))) <= wide + 0.06); });
        expect(near).toBe(true);
      }
      const mean = (list) => list.reduce((sum, c) => sum + c[2].y, 0) / list.length;
      expect(mean(rim)).toBeLessThan(mean(sprigs.filter((c) => Math.hypot(c[0].x + c[1].x, c[0].z + c[1].z) / 2 < 0.7)));
    }
  });
  it('carries how the ground bends with a clump\'s light, and gives both back', async () => {
    const { lingBends } = await import('../src/world/kits/nature.ts');
    for (const [light, x, z] of [[0.62, 0, 0], [0.8, 0.06, -0.1], [0.99, -0.14, 0.14]]) {
      const packed = Math.fround(lingBends(light, x, z));
      const bend = Math.floor(packed / 4); // as the shader reads it
      expect(packed % 4).toBeCloseTo(light, 3);
      expect((bend % 16 - 8) * 0.02).toBeCloseTo(x, 5);
      expect((Math.floor(bend / 16) - 8) * 0.02).toBeCloseTo(z, 5);
    }
  });
});
