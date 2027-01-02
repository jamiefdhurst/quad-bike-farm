import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { coatedStandIn } from '../src/world/snowCoatView.ts';
import { snowUniforms } from '../src/world/snowCoat.ts';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The white flecks on far trees and hedges (#765). Two causes, each held here: the trees cut from the plants' atlas lost their leaves as their picture
// shrank, and the sky showed through what was left; and the hedges' edges were softened by alpha to coverage, which lets what is behind through a whole hedge.

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    async loadAsync() {
      const scene = new THREE.Group();
      scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture(), transparent: true, depthWrite: false })));
      return { scene };
    }
  },
}));

/** A material's fragment shader, from three's own. */
function fragment(material) {
  const lib = material instanceof THREE.MeshLambertMaterial ? THREE.ShaderLib.lambert : THREE.ShaderLib.standard;
  const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader.fragmentShader;
}
const count = (text, part) => text.split(part).length - 1;
/** What keeps a small leaf picture from losing its leaves: its alpha raised by how small it is drawn. */
const RAISED = /\.a \* mix\(1\.0, leafEase\(|\.a \*= leafEase\(/;

const trees = new Map();
let hedges;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const [{ loadModels }, { LEAF_KINDS, treeLeafMaterial }, { willowMaterial }, { fieldOakMaterial }, { buildWoods }, { pitKit }] = await Promise.all([
    import('../src/world/assets.ts'), import('../src/world/kits/nature.ts'), import('../src/world/kits/willow.ts'), import('../src/world/kits/oak.ts'),
    import('../src/world/woodsProps.ts'), import('../src/world/quarryProps.ts'),
  ]);
  hedges = await loadModels();
  for (const kind of LEAF_KINDS) trees.set(kind, treeLeafMaterial(kind));
  trees.set('willow', willowMaterial());
  trees.set('farm oak', fieldOakMaterial());
  const c = headlessContext();
  buildWoods(c);
  c.scene.getObjectByName('woodTrees').traverse((o) => { if (o.isMesh) trees.set('Hollow Wood', o.material); });
  const kit = pitKit();
  kit.hawthorns[0].traverse((o) => { if (o.isMesh) trees.set('pit hawthorn', o.material); });
  kit.birch.traverse((o) => { if (o.isMesh) trees.set('pit birch', o.material); });
});

describe('no white flecks on far trees and hedges (#765)', () => {
  it('cuts the hedges\' and bushes\' leaves with a hard edge, never by alpha to coverage, and keeps them from thinning', () => {
    for (const name of ['hedge', 'bush']) {
      const m = hedges[name].scene.children[0].material;
      expect(m.alphaToCoverage, name).toBe(false);
      expect(m.alphaTest, name).toBe(0.5); // what the autumn and the far hedges' tint know a leaf by
      expect(fragment(m), name).toMatch(RAISED);
    }
  });

  it('keeps the leaves of every tree seen from far off as their picture shrinks', () => {
    expect([...trees.keys()]).toEqual(['oak', 'ash', 'alder', 'willow', 'farm oak', 'Hollow Wood', 'pit hawthorn', 'pit birch']);
    for (const [name, m] of trees) {
      const text = fragment(m);
      expect(text, name).toMatch(RAISED);
      expect(count(text, 'float leafEase('), name).toBe(1);
      expect(text, name).toContain('return 1.0 + 0.25 * max(0.0, 0.5 * log2('); // a quarter for each time the picture is halved
      expect(text.indexOf('leafEase(vMapUv'), `${name}: raised before the cut`).toBeLessThan(text.indexOf('#include <alphatest_fragment>'));
      expect(m.alphaToCoverage, name).toBe(false);
      expect(m.transparent, name).toBe(false);
    }
  });

  it('takes the atlas\'s black clear ground back out of a small picture, or a far crown goes dark', () => {
    for (const [name, m] of trees) expect(fragment(m), name).toMatch(/\.rgb \/ (pow\()?max\(\w+\.a, 0\.1\)/);
  });

  it('leaves the trees close to you alone, or a near birch is solid slabs', () => {
    for (const [name, m] of trees) {
      if (name === 'farm oak') continue; // grown with its own raising, all the way in
      const text = fragment(m);
      const [, from, to] = text.match(/float filled = smoothstep\((\d+\.\d), (\d+\.\d), length\(vViewPosition\)\);/) ?? [];
      expect(Number(from), name).toBeGreaterThanOrEqual(25);
      expect(Number(from), name).toBeLessThan(Number(to)); // none of it near, all of it far off, never the other way about
      expect(Number(to), name).toBeLessThanOrEqual(120); // and all of it well before the wood is on the skyline
      expect(text, name).toContain('vec4(treeLeaf.rgb / pow(max(treeLeaf.a, 0.1), filled / 3.0), treeLeaf.a * mix(1.0, leafEase('); // both, so at 0 it is three's own
    }
  });

  it('still does it under the snow\'s coat', () => {
    for (const [name, m] of trees) expect(fragment(coatedStandIn(m, snowUniforms())), name).toMatch(RAISED);
  });

  it('keeps what a material did before it, and what the wind puts on after', async () => {
    const { keepsFullFarOff } = await import('../src/world/leafCutOut.ts');
    const { litFromAbove, plantMaterial } = await import('../src/world/kits/nature.ts');
    const { swayMaterials } = await import('../src/effects/windSway.ts');
    const full = '#include <map_fragment>';
    const before = { uniform: { value: 1 } };
    const own = new THREE.MeshLambertMaterial();
    own.onBeforeCompile = (shader) => { Object.assign(shader.uniforms, before); shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '/* its own light */'); };
    own.customProgramCacheKey = () => 'own';
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    keepsFullFarOff(own).onBeforeCompile(shader, null);
    expect(shader.uniforms.uniform).toBe(before.uniform);
    expect(shader.fragmentShader).toContain('/* its own light */');
    expect(shader.fragmentShader).not.toContain(full);
    expect(own.customProgramCacheKey()).toBe('own|fullFarOff');

    const lit = keepsFullFarOff(litFromAbove(plantMaterial()));
    const still = lit.customProgramCacheKey();
    expect(still).not.toBe(litFromAbove(plantMaterial()).customProgramCacheKey()); // the small plants', lit the same way and not eased
    expect(still).not.toBe(keepsFullFarOff(plantMaterial()).customProgramCacheKey()); // nor Hollow Wood's, eased and not lit that way
    expect(fragment(lit)).toBe(fragment(keepsFullFarOff(litFromAbove(plantMaterial()))));
    expect(fragment(lit)).not.toBe(fragment(keepsFullFarOff(plantMaterial())));
    swayMaterials(new THREE.Mesh(new THREE.BufferGeometry(), lit), 'tree', 9);
    const swayed = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    lit.onBeforeCompile(swayed, null);
    expect(swayed.fragmentShader).toMatch(RAISED);
    expect(swayed.vertexShader).toContain('uSwayMetres');
    expect(lit.customProgramCacheKey()).toContain(still);
  });

  it('gives each its own program, and leaves the small plants\' material and the netting as they were', async () => {
    const { plantMaterial } = await import('../src/world/kits/nature.ts');
    const { hexNettingMaterial } = await import('../src/world/kits/fencing.ts');
    const plain = plantMaterial();
    expect(fragment(plain)).toBe(THREE.ShaderLib.lambert.fragmentShader);
    for (const [name, m] of trees) expect(m.customProgramCacheKey(), name).not.toBe(plain.customProgramCacheKey());
    expect(trees.get('farm oak').customProgramCacheKey()).toContain('fieldOak');
    expect(hexNettingMaterial().alphaToCoverage).toBe(true); // wire you look through, not a crown
  });
});
