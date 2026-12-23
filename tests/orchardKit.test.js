import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The orchard's hen house and pig ark (#682): no two faces on one plane (which flicker as alpha fighting), and their real sizes.
const build = async (name, merge = false) => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const kit = await import('../src/world/orchardKit.ts');
  return kit[name](() => 0.5, merge); // unmerged: the coplanar check compares part with part
};
const size = (g) => new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());

describe('the hen house', () => {
  it('has no two faces on one plane', async () => {
    const g = await build('buildHenHouse');
    const fights = coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
  it('is a hen house\'s size: about 1.5 by 1.4 m on the ground and under 2 m high, with a pop-hole, a ramp, a nest box and a feeder', async () => {
    const g = await build('buildHenHouse');
    const s = size(g);
    expect(s.y).toBeGreaterThan(1.2);
    expect(s.y).toBeLessThan(2);
    expect(s.x).toBeLessThan(2.6);
    let meshes = 0;
    g.traverse((o) => o.isMesh && meshes++);
    expect(meshes).toBeGreaterThan(40); // trim, cleats, hatch, hinges, vent and the rest: not a box
  });
});

describe('the pig ark', () => {
  it('has no two faces on one plane', async () => {
    const g = await build('buildPigArk');
    const fights = coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
  it('is an ark\'s size: about 2.4 m long and 1.5 m wide under a roof 1.2 to 1.5 m high, on skids', async () => {
    const g = await build('buildPigArk');
    const s = size(g);
    expect(s.x).toBeGreaterThan(2.4);
    expect(s.x).toBeLessThan(3.4);
    expect(s.z).toBeGreaterThan(1.4);
    expect(s.z).toBeLessThan(1.8);
    expect(s.y).toBeGreaterThan(1);
    expect(s.y).toBeLessThan(1.6);
  });
});

describe('the gap check (#1396)', () => {
  const part = (w, h, d, x, y, z, rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    m.position.set(x, y, z);
    m.rotation.set(...rot);
    return m;
  };
  it('joins two boards that cross with no corner near the other, and finds one 3 cm off and a pair floating together', async () => {
    const { partGaps } = await import('./helpers/partGaps.js');
    const g = new THREE.Group();
    g.add(part(0.1, 0.4, 0.1, 0, 0.2, 0)); // a post on the ground
    g.add(part(1, 0.05, 0.05, 0, 0.3, 0)); // a rail through it
    g.add(part(0.05, 0.05, 1, 0, 0.6, 0.6)); // 3 cm clear of nothing near: off on its own
    g.add(part(0.2, 0.05, 0.05, 2, 1, 0));
    g.add(part(0.05, 0.2, 0.05, 2, 1.1, 0)); // two joined to each other, in the air
    const { clear, floating } = partGaps(g);
    expect(clear.map((c) => c.part)).toEqual(['BoxGeometry#2']);
    expect(floating).toEqual(['BoxGeometry#2', 'BoxGeometry#3', 'BoxGeometry#4']);
    const near = new THREE.Group();
    near.add(part(0.1, 0.4, 0.1, 0, 0.2, 0));
    near.add(part(0.1, 0.4, 0.1, 0.13, 0.2, 0)); // 3 cm beside it
    expect(partGaps(near).clear.map((c) => c.nearest)).toEqual([0.03, 0.03]);
  });
});

// No part of either house stands more than 2 cm clear of every other, and every part is joined through the others to the ground (#1396). On
// main's houses this found the ark's chain hook 6.6 cm off its skid and the hen house's nest-box step 6 cm off the nest box.
describe('every part of the houses is joined to the rest (#1396)', () => {
  for (const name of ['buildHenHouse', 'buildPigArk']) {
    it(`${name}: nothing stands clear, nothing floats`, async () => {
      const { partGaps } = await import('./helpers/partGaps.js');
      const g = await build(name);
      const { clear, floating } = partGaps(g);
      expect(clear).toEqual([]);
      expect(floating).toEqual([]);
    });
  }

  it('the hen house has one ramp up to its pop-hole, no perch beside it, and its feeder standing on the ground', async () => {
    const g = await build('buildHenHouse');
    const named = (n) => g.children.filter((m) => m.name === n);
    expect(named('ramp').length).toBe(1);
    expect(g.children.filter((m) => /perch|hanging/.test(m.name))).toEqual([]);
    const ramp = new THREE.Box3().setFromObject(named('ramp')[0]);
    expect(ramp.min.y).toBeLessThan(0.001); // its foot on the ground
    expect(ramp.max.y).toBeGreaterThan(0.45); // its top at the pop-hole's sill
    expect(new THREE.Box3().setFromObject(named('feeder pan base')[0]).min.y).toBeCloseTo(0, 6);
  });

  it('the ark\'s straw lies on the ground, out to the runners and the boards, with no floor under it', async () => {
    const g = await build('buildPigArk');
    const straw = new THREE.Box3().setFromObject(g.children.find((m) => m.name === 'straw'));
    expect(straw.min.y).toBeLessThan(0.035); // at the edges, against the runners and boards
    expect(g.children.filter((m) => /floor/.test(m.name))).toEqual([]);
    const runners = g.children.filter((m) => m.name === 'runner').map((m) => new THREE.Box3().setFromObject(m));
    const inner = Math.min(...runners.map((b) => Math.min(Math.abs(b.min.z), Math.abs(b.max.z))));
    expect(straw.max.z).toBeCloseTo(inner, 3);
    expect(-straw.min.z).toBeCloseTo(inner, 3);
  });
});

describe('the houses as the game draws them', () => {
  it('are a handful of draw calls each, not a mesh a part, with every part still in them', async () => {
    for (const name of ['buildHenHouse', 'buildPigArk']) {
      const parts = await build(name, false);
      const merged = await build(name, true);
      const count = (g) => { let n = 0; let tris = 0; g.traverse((o) => { if (o.isMesh) { n++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } }); return [n, tris]; };
      const [pn, pt] = count(parts);
      const [mn, mt] = count(merged);
      expect(pn, name).toBeGreaterThan(20);
      expect(mn, name).toBeLessThanOrEqual(8);
      expect(mt, name).toBe(pt);
      expect(size(merged).x, name).toBeCloseTo(size(parts).x, 6);
    }
  });
});

