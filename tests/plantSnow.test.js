import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { coatMaterial, plantSnowShare, snowPlant, snowUniforms, PLANT_SNOW } from '../src/world/snowCoat.ts';
import { coatedStandIn } from '../src/world/snowCoatView.ts';
import { beddingMaterial, litFromAbove, plantMaterial, weedMaterial, moorPlantMaterial, treeLeafMaterial } from '../src/world/kits/nature.ts';
import { plantsMaterial } from '../src/world/laneGardenProps.ts';
import { plantMaterial as woodPlantMaterial } from '../src/world/woodPlants.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne } from './helpers/pitHillWood.js';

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

const fract = (v) => v - Math.floor(v);
/** The coat's own noise (`snowNoise`), which bunches round its middle. */
function noiseAt(x, y, z) {
  const h = (a, b, c) => { const [p, q, r] = [a, b, c].map((v) => fract(v * 0.3183099 + 0.1) * 17); return fract(p * q * r * (p + q + r)); };
  const [i, j, k] = [x, y, z].map(Math.floor);
  const [u, v, w] = [x, y, z].map((c) => { const f = fract(c); return f * f * (3 - 2 * f); });
  const mix = (a, b, t) => a + (b - a) * t;
  const row = (b, c) => mix(h(i, j + b, k + c), h(i + 1, j + b, k + c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}
const NOISE = Array.from({ length: 4000 }, (_, i) => noiseAt(3 + i * 0.37, 5 + i * 0.61, 2 + i * 0.23));

/** The mean share over the noise, as it lies over a leaf that is not a top rim, or with `rim` is. */
const mean = (o) => NOISE.reduce((sum, noise) => sum + plantSnowShare({ faceUp: 0, lit: 1, rim: 0, ...o, noise }), 0) / NOISE.length;

describe('the snow a plant holds', () => {
  it('is thin and patchy on an upright card however far its normal is leaned up, and more as the cover deepens', () => {
    expect(mean({ tops: 0 })).toBe(0);
    const thin = mean({ tops: 0.35 });
    const deep = mean({ tops: 1 });
    expect(thin).toBeGreaterThan(0.04);
    expect(thin).toBeLessThan(0.35);
    expect(deep).toBeGreaterThan(thin + 0.05);
    expect(deep).toBeLessThan(0.5); // green still shows
  });
  it('sits on the top rims first, and lies on a leaf that is flat', () => {
    expect(mean({ tops: 0.35, rim: 1 })).toBeGreaterThan(mean({ tops: 0.35 }) * 2);
    expect(mean({ tops: 1, rim: 1 })).toBeGreaterThan(0.95);
    expect(mean({ tops: 1, faceUp: 0.95 })).toBeGreaterThan(0.6);
  });
  it('leaves a trunk or a stake in the same material bare, lit as it is from the side', () => {
    expect(mean({ tops: 1, lit: 0 })).toBe(0);
  });
});

describe('the plant\'s snow shader', () => {
  it('is laid on every plant whose normals are leaned up or all point up, under a key of its own', () => {
    for (const m of [weedMaterial('nettle'), moorPlantMaterial(), snowPlant(litFromAbove(plantMaterial())), snowPlant(woodPlantMaterial(null))]) {
      const c = coated(m);
      expect(c.customProgramCacheKey()).toMatch(/\|snowplantlambert$/);
      const fs = compiled(c).fragmentShader;
      expect(fs).toContain('snowRim');
      expect(fs).toContain(`vSnowPos * ${PLANT_SNOW.leaf.toFixed(3)}`);
      expect(fs).not.toContain('float snowUp =');
    }
  });
  it('is laid on the blades by the pit\'s pond, in its field, by the river and in Brook Meadow, and not on the cowpats', () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const marked = new Map();
    for (const name of ['buildQuarry', 'buildHill']) {
      buildOne(name).scene.traverse((o) => {
        if (o.isInstancedMesh) marked.set(o.name || o.parent.name, o.material.userData.snowPlant === true);
      });
    }
    vi.unstubAllGlobals();
    for (const name of ['pit-reeds', 'pit-rushes', 'pit-sedge', 'pit-grass', 'pit-birch', 'pit-tussock', 'pit-thistle', 'reeds-tall', 'reeds-mid', 'reeds-rush', 'rushes', 'sedge', 'meadowTussocks', 'thistles', 'docks', 'brookRushes', 'brookSedge']) {
      expect(marked.get(name), name).toBe(true);
    }
    expect(marked.get('cowpats')).toBe(false);
  });
  it('leaves the trees\' crowns, the plain plants, and the gardens\' soil and a cloth lit from above with the coat they had', () => {
    for (const m of [treeLeafMaterial('oak'), plantMaterial(), beddingMaterial(), plantsMaterial(), litFromAbove(new THREE.MeshStandardMaterial())]) {
      const c = coated(m);
      expect(c.customProgramCacheKey()).toMatch(/\|snow(lambert|standard)$/);
      expect(compiled(c).fragmentShader).toContain('float snowUp =');
    }
  });
  it('lays no snow on a plain material with no cover, where the noise is low too, and from a tenth up just what it did', () => {
    const line = compiled(coated(new THREE.MeshStandardMaterial())).fragmentShader.match(/float snowLay = (.+);/)[1];
    const smoothstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const share = new Function('smoothstep', 'uSnowTops', 'snowPatch', `return ${line};`).bind(null, smoothstep);
    for (let noise = 0; noise <= 1; noise += 0.05) {
      expect(share(0, noise), `no cover, noise ${noise}`).toBe(0);
      expect(share(0.01, noise)).toBeLessThan(0.15); // and it comes in gently
      for (const tops of [0.1, 0.35, 1]) expect(share(tops, noise)).toBeCloseTo(smoothstep(0, 0.3, tops * 1.6 - (noise - 0.2)), 10);
    }
  });
  // Recorded again for one change meant to it: no snow at no cover, where it had left white spots (the test above).
  it('compiles a plain material to what it was before plants had their own', () => {
    const hash = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(16);
    const added = (m) => { // what the coat adds, and not three's own source, so a new three.js does not fail it
      coatMaterial(m, snowUniforms());
      const s = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>' };
      m.onBeforeCompile(s, null);
      return hash(s.vertexShader + s.fragmentShader);
    };
    expect([added(new THREE.MeshStandardMaterial()), added(new THREE.MeshLambertMaterial()), added(new THREE.MeshPhongMaterial())]).toEqual(['dcd80cf0', '3ad570c', '3ad570c']);
  });
});
