import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { gpuMemory } from '../tools/gpuMemory.mjs';

// A made-up scene whose every byte on the graphics card is known (#1894).
function madeUpScene() {
  const scene = new THREE.Scene();
  // 100 positions of three floats (1,200 bytes) and 60 indices of two bytes (120).
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(300), 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(60), 1));
  geo.name = 'shed';
  // A picture of 256 by 256 in RGBA bytes with its smaller copies (a third more), shared by two meshes: counted once.
  const bark = new THREE.Texture({ width: 256, height: 256 });
  bark.name = 'bark';
  // 64 by 32 floats, one channel: no smaller copies for a data texture.
  const data = new THREE.DataTexture(new Float32Array(64 * 32), 64, 32, THREE.RedFormat, THREE.FloatType);
  data.name = 'heights';
  const a = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: bark, roughnessMap: data }));
  const b = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: bark }));
  b.visible = false; // hidden, but still on the card
  scene.add(a, b);
  // A hundred trees of one small geometry: 3 floats by 3 (36 bytes) and ten matrices of 16 floats (640).
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  tri.name = 'leaf';
  scene.add(Object.assign(new THREE.InstancedMesh(tri, new THREE.MeshBasicMaterial(), 10), { name: 'trees' }));
  // The sun's shadow map as three makes it for PCF: a 512 colour target and a depth texture of four bytes a texel.
  const sun = new THREE.DirectionalLight();
  sun.name = 'sun';
  sun.castShadow = true;
  sun.shadow.map = new THREE.WebGLRenderTarget(512, 512);
  sun.shadow.map.depthTexture = new THREE.DepthTexture(512, 512, THREE.UnsignedIntType);
  scene.add(sun);
  // A mirror's picture, 128 by 64 with a depth buffer, shown on the glass: named as a mirror, not counted again through the glass's material.
  const mirror = new THREE.WebGLRenderTarget(128, 64, { depthBuffer: true });
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mirror.texture })));
  // A clone of the bark, as a prop made from the same picture: one copy on the card.
  const clone = bark.clone();
  clone.name = 'bark again';
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: clone })));
  // A picture nothing has drawn yet, 32 square: in the scene but not on the card.
  const unseen = new THREE.Texture({ width: 32, height: 32 });
  unseen.generateMipmaps = false;
  unseen.name = 'unseen';
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: unseen })));
  return { scene, mirror, unseen };
}

describe('what the graphics card holds (#1894)', () => {
  const { scene, mirror, unseen } = madeUpScene();
  const onCard = (t) => t !== unseen;
  const m = gpuMemory(scene, { targets: [{ target: mirror, kind: 'mirror', name: 'mirror' }], screen: { width: 100, height: 50, samples: 4 }, info: { geometries: 2, textures: 5 }, onCard });

  it('counts each geometry once, its instances beside it', () => {
    expect(m.geometries.count).toBe(2);
    expect(m.geometries.mb * 1e6).toBe(1200 + 120 + 36 + 640);
    expect(m.biggestGeometries.map((g) => g.name)).toEqual(['shed', 'trees instances', 'leaf']);
  });

  it('counts each texture once by its size, format, type and smaller copies', () => {
    expect(m.textures.count).toBe(2);
    expect(m.textures.mb * 1e6).toBeCloseTo(256 * 256 * 4 * (4 / 3) + 64 * 32 * 4, 6);
    expect(m.biggestTextures.map((t) => t.name)).toEqual(['sun shadow', 'bark', 'mirror', 'heights']); // the targets listed with the textures
  });

  it('counts a picture shared by two textures once, and leaves out one not yet on the card', () => {
    expect(m.biggestTextures.some((t) => t.name === 'bark again')).toBe(false);
    expect(m.notOnCard).toEqual({ count: 1, mb: (32 * 32 * 4) / 1e6 });
    expect(gpuMemory(scene, { onCard: () => false }).textures.count).toBe(0);
    expect(gpuMemory(scene, { onCard: () => false }).shadows.count).toBe(0); // a target three.js hasn't made isn't counted either
  });

  it('counts the shadow maps and the mirrors apart, each target once', () => {
    expect(m.shadows).toEqual({ count: 1, mb: (512 * 512 * 4 * 2) / 1e6 });
    expect(m.mirrors).toEqual({ count: 1, mb: (128 * 64 * 4 * 2) / 1e6 });
    expect(m.targets.count).toBe(0);
  });

  it('adds the screen and gives three.js\'s own counts beside', () => {
    expect(m.screen.mb * 1e6).toBe(100 * 50 * (8 * 4 + 8));
    expect(m.three).toEqual({ geometries: 2, textures: 5 });
    const parts = ['geometries', 'textures', 'shadows', 'mirrors', 'targets', 'screen'].reduce((s, k) => s + m[k].mb, 0); // not `notOnCard`
    expect(m.mb).toBeCloseTo(parts, 9);
  });

  it('lists the biggest first and no more than it is asked for', () => {
    const one = gpuMemory(scene, { top: 1 });
    expect(one.biggestTextures).toHaveLength(1);
    expect(one.biggestTextures[0].name).toBe('sun shadow'); // the shadow map, 2 MB, is bigger than the bark's 0.35
    expect(one.targets.count).toBe(1); // the mirror not named as one is a target found on its glass
  });

  it('runs from its own text alone, as puppeteer sends it to the page', () => {
    const again = (0, eval)(`(${gpuMemory.toString()})`);
    expect(again(scene).mb).toBeCloseTo(gpuMemory(scene).mb, 9);
  });
});
