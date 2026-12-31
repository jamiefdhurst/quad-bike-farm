import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { addOldBuddleia, oldBuddleiaMaterials } from './helpers/oldBuddleia.js';
import { addBuddleia, buddleiaMaterials } from '../src/world/entranceKit.ts';
import { Parts } from '../src/world/parts.ts';
import { seeded } from '../src/world/propStreams.ts';

// The Old Pit's buddleia (#1567): shoots of long leaves and flower heads painted on cards round arching canes, in one draw call for however many bushes.

const triangles = (group) => { let n = 0; group.traverse((o) => { if (o.isMesh) n += (o.geometry.index ?? o.geometry.getAttribute('position')).count / 3; }); return n; };
const bushes = (heights) => {
  const parts = new Parts();
  heights.forEach((h, i) => addBuddleia(parts, buddleiaMaterials(), i * 5, 0, 0, h, seeded(7 + i)));
  return parts.build();
};

describe('a buddleia (#1567)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('leaves its place\'s stream where the old one did, so nothing built after it moves', () => {
    for (const seed of [1, 5, 23, 99, 1002]) {
      const [now, was] = [seeded(seed), seeded(seed)];
      addBuddleia(new Parts(), buddleiaMaterials(), 1, 0, 2, 2.2, now);
      addOldBuddleia(new Parts(), oldBuddleiaMaterials(), 1, 0, 2, 2.2, was);
      expect(now()).toBe(was());
    }
  });

  it('is one draw call however many stand in a place, where each place\'s took four', () => {
    const group = bushes([2.6, 2.2, 2.9, 2.3]);
    expect(group.children).toHaveLength(1);
    expect(triangles(group) / 4).toBeLessThan(1700);
  });

  it('stands about its height, as wide as it is tall, with its foot in the ground', () => {
    for (const h of [1, 1.8, 2.2, 2.9]) {
      const box = new THREE.Box3().setFromObject(bushes([h]));
      const size = box.getSize(new THREE.Vector3());
      expect(box.min.y).toBeLessThan(0);
      expect(box.max.y).toBeGreaterThan(h * 0.8);
      expect(box.max.y).toBeLessThan(h * 1.35);
      for (const wide of [size.x, size.z]) expect(wide / h).toBeGreaterThan(0.8);
      for (const wide of [size.x, size.z]) expect(wide / h).toBeLessThan(2.1);
    }
  });

  it('is not the same bush twice, and is the same one every load', () => {
    const shape = (x) => { const parts = new Parts(); addBuddleia(parts, buddleiaMaterials(), x, 0, 0, 2, seeded(3)); return parts.build().children[0].geometry.getAttribute('position').array.slice(0, 600).map((v, i) => v - (i % 3 ? 0 : x)); };
    expect(Math.max(...shape(0).map((v, i) => Math.abs(v - shape(4)[i])))).toBeGreaterThan(0.1);
    expect(shape(4)).toEqual(shape(4));
  });
});
