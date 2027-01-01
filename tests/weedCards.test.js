import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CARD_EDGE, moorPlantMaterial, plantMaterial, weedMaterial, weedModel } from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';

// A weed is a clump of flat cards: what one looks like from along it, and how the light clump on the lanes' verges stands.

describe('a weed\'s card seen from along it', () => {
  it('is faded out by its own face and not its leaned normal, before the cut-out is made, under a key of its own', () => {
    const m = weedMaterial('dock');
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    m.onBeforeCompile(shader, null);
    const fs = shader.fragmentShader;
    expect(fs).toContain('cross(dFdx(vViewPosition), dFdy(vViewPosition))');
    expect(fs.indexOf('cardFacing')).toBeLessThan(fs.indexOf('#include <alphatest_fragment>'));
    expect(fs).not.toContain('gl_FrontFacing ? 1.0 : - 1.0'); // still lit from above
    expect(m.customProgramCacheKey()).toBe('litFromAbove|edgeOn');
  });
  it('goes only when it is nearly edge-on, and a leaf at a time', () => {
    const [last, first] = CARD_EDGE;
    expect(first - last).toBeGreaterThan(0.1); // not all at once
    expect(first).toBeLessThan(Math.sin((15 * Math.PI) / 180)); // within 15 degrees of its edge
  });
  it('is the weeds\' alone: the Moor\'s cotton grass and the other plants keep their program', () => {
    expect(moorPlantMaterial().customProgramCacheKey()).toBe('litFromAbove');
    expect(plantMaterial().customProgramCacheKey()).not.toContain('edgeOn');
  });
});

describe('the light nettle of the lanes\' verges', () => {
  /** Each card, as the way it leans (flat, a vector as long as its lean is steep) and the way its width runs. */
  const cards = (seed) => {
    const p = weedModel('nettle', seeded(seed), { light: true }).getAttribute('position');
    const at = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
    return Array.from({ length: p.count / 6 }, (_, c) => {
      const [a, b, top, top2] = [at(c * 6), at(c * 6 + 1), at(c * 6 + 2), at(c * 6 + 5)];
      const along = top.add(top2).sub(a).sub(b).normalize();
      return { lean: new THREE.Vector3(along.x, 0, along.z), width: b.sub(a).setY(0).normalize() };
    });
  };
  const seeds = [1, 2, 3, 7, 11, 1422];

  it('stands its cards up across the way they lean, none sheared over along its own width into a fan', () => {
    for (const seed of seeds) for (const { lean, width } of cards(seed)) {
      expect(lean.length()).toBeLessThan(Math.sin(0.43));
      expect(Math.abs(lean.dot(width))).toBeLessThan(0.3);
    }
  });
  it('stands them round the whole turn, facing every way, at no more triangles', () => {
    for (const seed of seeds) {
      const all = cards(seed);
      expect(all.length).toBe(7); // as it was: fourteen triangles
      const turns = (list) => list.sort((a, b) => a - b).map((a, i, l) => (i ? a - l[i - 1] : a + Math.PI * 2 - l[l.length - 1]));
      expect(Math.max(...turns(all.map(({ lean }) => Math.atan2(lean.z, lean.x))))).toBeLessThan(1.7); // no side left open
      const faces = all.map(({ width }) => ((Math.atan2(width.z, width.x) % Math.PI) + Math.PI) % Math.PI).sort((a, b) => a - b);
      expect(Math.max(...faces.map((f, i) => (i ? f - faces[i - 1] : f + Math.PI - faces[6])))).toBeLessThan(1);
    }
  });
  it('takes as many random numbers as it did, so what its place builds after it stays put', () => {
    let n = 0;
    const next = seeded(5);
    weedModel('nettle', () => (n++, next()), { light: true });
    expect(n).toBe(7 * 7);
  });
});
