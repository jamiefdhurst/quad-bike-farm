import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { DEFAULT_GRAPHICS_PARAMS } from '../src/core/graphics.ts';
import { heatherDress, brackenLie } from '../src/world/moorCover.ts';
import { heatherModel, heatherCanopyModel, bloomHeather, brackenModel, lieBetween, tussockModel, columnSpan, MOOR_TUSSOCK } from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';

// The Moor's heather, bracken and tussocks as the real plants, cut from the plants' atlas (#1430).
const top = (geo) => { geo.computeBoundingBox(); return geo.boundingBox.max.y; };
const uIn = (geo, col, span = columnSpan(col)) => { const uv = geo.getAttribute('uv'); let n = 0; for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= span[0] && uv.getX(i) <= span[1]) n++; return n; };

describe('the Moor\'s plants through the year (#1430)', () => {
  it('has the bracken standing in summer and lying flat in winter, easing between in the autumn', () => {
    expect(brackenLie({ month: 6, dom: 15 })).toBe(0);
    expect(brackenLie({ month: 0, dom: 15 })).toBe(1);
    expect(brackenLie({ month: 11, dom: 1 })).toBe(1);
    const october = brackenLie({ month: 9, dom: 20 });
    expect(october).toBeGreaterThan(0);
    expect(october).toBeLessThan(1);
  });
  it('lies the winter bracken lower than the summer\'s, the same fronds', () => {
    const standing = brackenModel(seeded(4), { lie: 0 });
    const fallen = brackenModel(seeded(4), { lie: 1 });
    expect(fallen.getAttribute('position').count).toBe(standing.getAttribute('position').count);
    expect(top(fallen)).toBeLessThan(top(standing) * 0.5);
    const shown = standing.clone();
    lieBetween(shown, standing, fallen, 1);
    expect(top(shown)).toBeCloseTo(top(fallen), 5);
    expect(top(standing)).toBeGreaterThan(0.5); // knee to waist high before the instance's scale
    expect(uIn(standing, 'bracken')).toBe(standing.getAttribute('uv').count); // every frond cut from the bracken column
  });
  it('flowers the heather from the middle of July to the end of September, and not in winter or spring', () => {
    expect(heatherDress({ month: 0, dom: 15 }).bloom).toBe(0);
    expect(heatherDress({ month: 4, dom: 15 }).bloom).toBe(0);
    expect(heatherDress({ month: 7, dom: 15 }).bloom).toBe(1);
    expect(heatherDress({ month: 10, dom: 15 }).bloom).toBe(0);
    const g = heatherModel(seeded(2));
    const onLeft = () => { const uv = g.getAttribute('uv'); let n = 0; for (let i = 0; i < uv.count; i++) if (uv.getX(i) < 0.5) n++; return n; }; // the tuft page: its flowering half on the right
    const sprays = g.getAttribute('uv').count;
    expect(onLeft()).toBe(sprays);
    bloomHeather(g, 1);
    expect(onLeft()).toBe(0);
    bloomHeather(g, 0);
    expect(onLeft()).toBe(sprays);
  });
  it('makes heather darker at its foot and an old clump open in the middle', () => {
    const g = heatherModel(seeded(3));
    const pos = g.getAttribute('position');
    const col = g.getAttribute('color');
    let low = 0; let lowN = 0; let high = 0; let highN = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0.08) { low += col.getY(i); lowN++; } else if (pos.getY(i) > 0.25) { high += col.getY(i); highN++; }
    }
    expect(low / lowN).toBeLessThan((high / highN) * 0.85);
    const near = (geo) => { const p = geo.getAttribute('position'); let n = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.3 && p.getY(i) > 0.25) n++; return n; };
    expect(near(heatherCanopyModel(seeded(3), { leggy: 1 }))).toBeLessThan(near(heatherCanopyModel(seeded(3)))); // an old patch's cushions ring a bare middle
    g.computeBoundingBox(); expect(g.boundingBox.max.x - g.boundingBox.min.x).toBeGreaterThan(1.3); // a patch of cushions run together, so the stands touch
  });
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
  it('has the 44,000 heather clumps, young and old, the 6,500 bracken and the flushes\' tussocks and rushes', () => {
    expect(count('moor heather') + count('moor heather old')).toBe(44000);
    expect(count('moor bracken')).toBe(6500);
    expect(count('moor tussocks') + count('moor rushes')).toBe(651);
  });
});
