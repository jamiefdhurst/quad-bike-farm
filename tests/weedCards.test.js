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
