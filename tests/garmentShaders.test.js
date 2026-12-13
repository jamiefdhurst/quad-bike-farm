import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ownShadowMaterial, readyGarmentShaders } from '../src/npc/outfit.js';
import { CharacterRig } from '../src/npc/characterRig.js';
import { Fitter } from '../src/npc/fitter.js';
import { WeatherHost } from '../src/world/weatherHost.js';
import { WorldSnow } from '../src/world/snowCoatView.js';
import { DEFAULT_SNOW_COAT_PARAMS } from '../src/world/snowCoat.js';
import { loadCompanionGltf } from './helpers/girlModels.js';

// What the girls' clothes and rigs make in play has its shaders and shadow materials ready before it is first drawn (#1805).

const cutOut = () => new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.5 });

function weatherStandIn() {
  const g = { scene: new THREE.Scene(), weather: { cover: 0, snow: 0 }, snowCoatParams: { ...DEFAULT_SNOW_COAT_PARAMS }, world: { covered: () => false }, units: [] };
  g.worldSnow = new WorldSnow(g.snowCoatParams);
  const host = new WeatherHost(g);
  g.world.terrain = { mesh: { userData: {} } };
  return host;
}

describe("a shadow's own depth material, made as the mesh is built (#1805)", () => {
  it('is given to a mesh cut out by its map, and to no other', () => {
    const hair = new THREE.Mesh(new THREE.BoxGeometry(), cutOut());
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
    ownShadowMaterial(hair);
    ownShadowMaterial(shirt);
    expect(hair.customDepthMaterial?.isMeshDepthMaterial).toBe(true);
    expect(shirt.customDepthMaterial).toBeUndefined();
    const was = hair.customDepthMaterial;
    ownShadowMaterial(hair);
    expect(hair.customDepthMaterial).toBe(was); // one a mesh, kept
  });

  it("is made with a rig, with her bones' texture, so the first frame that draws her makes neither", async () => {
    const rig = new CharacterRig(await loadCompanionGltf(), 1.6);
    const skinned = [];
    const cut = [];
    rig.model.traverse((o) => {
      if (o.isSkinnedMesh) skinned.push(o);
      if (o.isMesh && o.material.map && o.material.alphaTest > 0) cut.push(o);
    });
    expect(skinned.length).toBeGreaterThan(0);
    for (const o of skinned) expect(o.skeleton.boneTexture?.isDataTexture).toBe(true);
    for (const o of cut) expect(o.customDepthMaterial?.isMeshDepthMaterial).toBe(true);
  });
});

describe("a garment's programs asked for before she wears it (#1805)", () => {
  const renderer = () => {
    const keys = [];
    return { keys, compile: (root) => root.traverse((o) => o.material && keys.push(o.material.customProgramCacheKey())) };
  };

  it("asks for its own program and, with no snow on yet, the snow coat's, then takes the coat off", () => {
    const host = weatherStandIn();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const plain = mesh.material.customProgramCacheKey();
    const r = renderer();
    readyGarmentShaders(mesh, r, host.g.scene, new THREE.PerspectiveCamera(), (root) => host.coatAhead(root));
    expect(r.keys).toEqual([plain, `${plain}|snowstandard`]);
    expect(mesh.material.customProgramCacheKey()).toBe(plain);
  });

  it("asks for the snow coat's too for one made while the coat is laid behind the card only for its programs", async () => {
    const host = weatherStandIn();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const r = renderer();
    await host.prepareSnowShaders(async () => readyGarmentShaders(mesh, r, host.g.scene, new THREE.PerspectiveCamera(), (root) => host.coatAhead(root)));
    expect(r.keys[1]).toMatch(/\|snowstandard$/);
    expect(mesh.material.customProgramCacheKey()).not.toMatch(/snow/);
  });

  it('asks for its own alone while the coat is on, as nothing made since is coated', () => {
    const host = weatherStandIn();
    host.coatSnow();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const r = renderer();
    readyGarmentShaders(mesh, r, host.g.scene, new THREE.PerspectiveCamera(), (root) => host.coatAhead(root));
    expect(r.keys).toHaveLength(1);
    expect(r.keys[0]).not.toMatch(/snow/);
  });

  it("asks for a refit's garments in one compile (and one coated), leaving each where it hangs", () => {
    const host = weatherStandIn();
    const her = new THREE.Group();
    const meshes = [0, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    her.add(...meshes);
    her.position.set(5, 0, 0);
    her.updateMatrixWorld(true);
    const r = renderer();
    let calls = 0;
    const compile = r.compile;
    r.compile = (root) => (calls++, compile(root));
    readyGarmentShaders(meshes, r, host.g.scene, new THREE.PerspectiveCamera(), (root) => host.coatAhead(root));
    expect(calls).toBe(2);
    expect(r.keys).toHaveLength(4);
    for (const m of meshes) {
      expect(m.parent).toBe(her);
      expect(m.matrixWorld.elements[12]).toBe(5);
    }
  });

  it('asks for nothing for a garment kept from her last fitting, whose programs it has', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const r = renderer();
    const props = new WeakMap([[mesh.material, { programs: new Map() }]]);
    r.properties = { get: (m) => props.get(m) ?? {} };
    readyGarmentShaders(mesh, r, new THREE.Scene(), new THREE.PerspectiveCamera());
    expect(r.keys).toHaveLength(0);
  });

  it('is the last thing done to a garment as it is readied, after her mud and her shake have patched its shader', () => {
    const order = [];
    const rig = { mudAhead: () => order.push('mud'), bodyShake: { weighAhead: () => order.push('shake') }, shadersAhead: () => order.push('shaders') };
    Fitter.prototype.ready.call({ rig }, new THREE.Mesh());
    expect(order).toEqual(['mud', 'shake', 'shaders']);
  });
});
