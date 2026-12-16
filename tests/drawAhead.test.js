import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { DrawAhead } from '../src/npc/drawAhead.ts';

// A change of clothes' new meshes drawn once before the swap, so their buffers are on the GPU when she first shows in them, and nothing of
// them seen until then (#1832).

const garment = (visible = true) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  m.castShadow = true;
  m.visible = visible;
  return m;
};

describe('a garment drawn ahead of the swap (#1832)', () => {
  it('is drawn in the scene writing no colour and no depth and casting no shadow, wherever she is and even if it starts hidden', () => {
    const stage = new THREE.Group();
    const ahead = new DrawAhead(stage);
    const m = garment(false);
    ahead.put(m);
    expect(m.parent).toBe(stage);
    expect(m.material.colorWrite).toBe(false);
    expect(m.material.depthWrite).toBe(false);
    expect(m.castShadow).toBe(false);
    expect(m.visible).toBe(true); // drawn, so uploaded, though it shows nothing
    expect(m.frustumCulled).toBe(false);
  });

  it('is taken off with every setting as it was, ready to be put on her', () => {
    const stage = new THREE.Group();
    const ahead = new DrawAhead(stage);
    const m = garment(false);
    m.frustumCulled = true;
    ahead.put(m);
    ahead.take(m);
    expect(m.parent).toBe(null);
    expect(m.material.colorWrite).toBe(true);
    expect(m.material.depthWrite).toBe(true);
    expect(m.castShadow).toBe(true);
    expect(m.visible).toBe(false);
    expect(m.frustumCulled).toBe(true);
    expect(ahead.has(m)).toBe(false);
    ahead.take(m); // twice is nothing
    expect(m.material.colorWrite).toBe(true);
  });

  it('does a group (the hood) piece by piece, and leaves alone one already on her', () => {
    const stage = new THREE.Group();
    const ahead = new DrawAhead(stage);
    const hood = new THREE.Group();
    const [a, b] = [garment(), garment(false)];
    hood.add(a, b);
    ahead.put(hood);
    for (const m of [a, b]) expect([m.material.colorWrite, m.material.depthWrite, m.castShadow, m.visible]).toEqual([false, false, false, true]);
    ahead.take(hood);
    expect([a.material.colorWrite, a.castShadow, a.visible, b.visible]).toEqual([true, true, true, false]);
    const worn = new THREE.Group().add(garment()).children[0];
    ahead.put(worn); // on her already: not taken off her
    expect(worn.parent).not.toBe(stage);
    expect(worn.material.colorWrite).toBe(true);
  });
});
