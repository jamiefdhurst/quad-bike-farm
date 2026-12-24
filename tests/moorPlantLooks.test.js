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
});
