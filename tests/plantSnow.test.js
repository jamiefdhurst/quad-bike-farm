import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { coatMaterial, plantSnowShare, snowUniforms, PLANT_SNOW } from '../src/world/snowCoat.ts';
import { coatedStandIn } from '../src/world/snowCoatView.ts';
import { litFromAbove, plantMaterial, weedMaterial, moorPlantMaterial, treeLeafMaterial } from '../src/world/kits/nature.ts';
import { plantMaterial as woodPlantMaterial } from '../src/world/woodPlants.ts';

// Snow on a plant lit by normals that are leaned up. Read as the way a leaf faces, they turned a whole weed white under the first dusting.

/** A coated material's shader, from three's own. */
function compiled(material) {
  const lambert = material instanceof THREE.MeshLambertMaterial;
  const lib = lambert ? THREE.ShaderLib.lambert : THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
}
const coated = (m) => coatedStandIn(m, snowUniforms());

/** The mean share over the noise, as it lies over a leaf that is not a top rim, or with `rim` is. */
const mean = (o) => {
  let sum = 0;
  for (let i = 0; i < 100; i++) sum += plantSnowShare({ faceUp: 0, lit: 1, rim: 0, ...o, noise: (i + 0.5) / 100 });
  return sum / 100;
};

describe('the snow a plant holds', () => {
  it('is thin and patchy on an upright card however far its normal is leaned up, and more as the cover deepens', () => {
    expect(mean({ tops: 0 })).toBe(0);
    const thin = mean({ tops: 0.35 });
    const deep = mean({ tops: 1 });
    expect(thin).toBeGreaterThan(0.1);
    expect(thin).toBeLessThan(0.35);
    expect(deep).toBeGreaterThan(thin + 0.05);
    expect(deep).toBeLessThan(0.5); // green still shows
  });
  it('sits on the top rims first, and lies on a leaf that is flat', () => {
    expect(mean({ tops: 0.35, rim: 1 })).toBeGreaterThan(mean({ tops: 0.35 }) * 2);
    expect(mean({ tops: 1, rim: 1 })).toBeGreaterThan(0.95);
    expect(mean({ tops: 1, faceUp: 0.95 })).toBeGreaterThan(0.75);
  });
  it('leaves a trunk or a stake in the same material bare, lit as it is from the side', () => {
    expect(mean({ tops: 1, lit: 0 })).toBe(0);
  });
});

describe('the plant\'s snow shader', () => {
  it('is laid on every plant whose normals are leaned up or all point up, under a key of its own', () => {
    for (const m of [weedMaterial('nettle'), moorPlantMaterial(), litFromAbove(plantMaterial()), woodPlantMaterial(null)]) {
      const c = coated(m);
      expect(c.customProgramCacheKey()).toMatch(/\|snowplantlambert$/);
      const fs = compiled(c).fragmentShader;
      expect(fs).toContain('snowRim');
      expect(fs).toContain(`vSnowPos * ${PLANT_SNOW.leaf.toFixed(3)}`);
      expect(fs).not.toContain('float snowUp =');
    }
  });
  it('leaves the trees\' crowns, the plain plants and a cloth lit from above with the coat they had', () => {
    for (const m of [treeLeafMaterial('oak'), plantMaterial(), litFromAbove(new THREE.MeshStandardMaterial())]) {
      const c = coated(m);
      expect(c.customProgramCacheKey()).toMatch(/\|snow(lambert|standard)$/);
      expect(compiled(c).fragmentShader).toContain('float snowUp =');
    }
  });
  it('compiles a plain material to what it was before plants had their own', () => {
    const hash = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(16);
    const added = (m) => { // what the coat adds, and not three's own source, so a new three.js does not fail it
      coatMaterial(m, snowUniforms());
      const s = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>' };
      m.onBeforeCompile(s, null);
      return hash(s.vertexShader + s.fragmentShader);
    };
    expect([added(new THREE.MeshStandardMaterial()), added(new THREE.MeshLambertMaterial()), added(new THREE.MeshPhongMaterial())]).toEqual(['a29981d4', 'fab1cc70', 'fab1cc70']);
  });
});
