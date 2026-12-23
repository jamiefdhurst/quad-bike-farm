import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { rockGeometry, rockMaterial, fieldStoneMaterial, STONE_SHAPES, STONE_SHAPE_NAMES, MOSS_GLSL } from '../src/world/kits/nature.ts';
import { stoneTexture, STONE_KINDS } from '../src/world/kits/stone.ts';
import { createRandom } from '../src/core/random.ts';

// The farm's stones (#899): one stone in four shapes with grain, lichen, moss to the north and soil at its foot.

const size = (geo) => new THREE.Box3().setFromBufferAttribute(geo.attributes.position).getSize(new THREE.Vector3());

describe('the field stone (#899)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('comes in four shapes, none of them an even ball', () => {
    expect(STONE_SHAPE_NAMES).toHaveLength(4);
    const ratios = STONE_SHAPE_NAMES.map((shape) => {
      const s = size(rockGeometry(createRandom(11), 2, shape));
      return [s.y / Math.max(s.x, s.z), Math.max(s.x, s.z) / Math.min(s.x, s.z)];
    });
    for (const [flat, long] of ratios) expect(flat < 0.85 || long > 1.2).toBe(true); // squat or drawn out, never as high as it is wide all round
    const [boulder, slab, long] = ratios;
    expect(slab[0]).toBeLessThan(boulder[0] * 0.75); // the slab flat
    expect(long[1]).toBeGreaterThan(Math.max(1.4, boulder[1] * 1.2)); // the long one drawn out
    for (const [a, b] of [[0, 1], [0, 2], [1, 2], [0, 3], [1, 3], [2, 3]]) expect(Math.hypot(ratios[a][0] - ratios[b][0], ratios[a][1] - ratios[b][1]), `${a} ${b}`).toBeGreaterThan(0.05);
  });

  it('draws nothing more from its stream for its shape, so a place that changes the shape deals the rest the same', () => {
    const counts = STONE_SHAPE_NAMES.map((shape) => {
      const r = createRandom(5);
      let n = 0;
      rockGeometry(() => (n++, r()), 2, shape);
      return n;
    });
    expect(new Set(counts).size).toBe(1);
    expect(Object.keys(STONE_SHAPES)).toEqual(STONE_SHAPE_NAMES);
  });

  it('browns and darkens at its foot, where it meets the soil', () => {
    const geo = rockGeometry(createRandom(2), 2, 'boulder');
    const p = geo.attributes.position;
    const c = geo.attributes.color;
    let foot = 0;
    let footN = 0;
    let top = 0;
    let topN = 0;
    for (let i = 0; i < p.count; i++) {
      const warm = c.getZ(i) / c.getX(i); // blue against red: lower is browner
      if (p.getY(i) < 0.03) { foot += warm; footN++; } else if (p.getY(i) > 0.4) { top += warm; topN++; }
    }
    expect(foot / footN).toBeLessThan(top / topN - 0.1);
  });

  it('has a field kind of stone with its beds and lichen, and moss on the north side in the rocks\' material', () => {
    expect(STONE_KINDS).toContain('field');
    expect(stoneTexture(createRandom(1), 'field')).toBeTruthy();
    const m = rockMaterial(createRandom(1), 'field');
    const shader = { fragmentShader: '#include <map_fragment>\n#include <lights_physical_fragment>\n', vertexShader: '' };
    m.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('inverseTransformDirection( normal, viewMatrix )');
    expect(shader.fragmentShader).toContain('- mossN.z'); // the north, -z
    expect(shader.fragmentShader).toContain('#include <lights_physical_fragment>'); // put in before the light, not instead of it
    expect(MOSS_GLSL).toContain('diffuseColor.rgb');
    expect(m.customProgramCacheKey()).toBe('mossyStone');
    expect(fieldStoneMaterial()).toBe(fieldStoneMaterial()); // one, shared
  });
});
