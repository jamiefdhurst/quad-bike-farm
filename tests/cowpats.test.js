import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { riversidePlaces } from '../src/world/riverPlaces.ts';
import { seeded } from '../src/world/propStreams.ts';
import { PAT_AGES, PAT_PAGE, cowpatModel, patHeight, patMaterial } from '../src/world/kits/nature.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne } from './helpers/pitHillWood.js';

// Brook Meadow's cowpats (#1686): one cowpat for the whole farm, in three ages each with a shape of its own, folded as it fell and let into the ground at its rim.

const pats = PAT_AGES.map((age) => [age, cowpatModel(seeded(3), age)]);
const box = (geo) => { geo.computeBoundingBox(); return geo.boundingBox; };

describe('a cowpat (#1686)', () => {
  it('comes fresh, crusted and old, each its own shape', () => {
    expect(PAT_AGES).toEqual(['fresh', 'crusted', 'old']);
    const shapes = PAT_AGES.map((age) => [...Array(12).keys()].map((i) => patHeight(age, 0.1 * Math.cos(i / 2), 0.1 * Math.sin(i / 2)).h.toFixed(4)).join());
    expect(new Set(shapes).size).toBe(3);
  });

  it.each(pats)('%s: is 20 to 45 cm across its dung, low, and goes down into the ground at its rim', (age, geo) => {
    let reach = 0;
    for (let a = 0; a < 6.28; a += 0.05) for (let r = 0; r < 0.3; r += 0.005) if (patHeight(age, r * Math.cos(a), r * Math.sin(a)).h > 0) reach = Math.max(reach, r);
    expect(reach).toBeGreaterThan(0.1);
    expect(reach).toBeLessThan(0.28);
    expect(box(geo).min.y).toBeLessThan(-0.01);
  });

  it.each(pats)('%s: roots every blade of its grass in the ground or well down in the dung', (age, geo) => {
    const p = geo.getAttribute('position');
    const skin = 48 * 11 * 6; // the dung's own triangles come first
    expect(p.count).toBeGreaterThan(skin);
    for (let v = skin; v < p.count; v += 9) for (const k of [v, v + 1]) expect(p.getY(k)).toBeLessThan(Math.max(-0.005, patHeight(age, p.getX(k), p.getZ(k)).h - 0.008));
  });

  it.each(pats)('%s: is never an even disc: its rim wanders in and out and its top is folded', (age) => {
    const rim = [];
    for (let a = 0; a < 6.28; a += 0.1) {
      let r = 0.28;
      while (r > 0 && patHeight(age, r * Math.cos(a), r * Math.sin(a)).h <= 0) r -= 0.002;
      rim.push(r);
    }
    expect(Math.max(...rim) / Math.min(...rim)).toBeGreaterThan(1.15);
    const along = [...Array(60).keys()].map((i) => patHeight(age, 0.002 * i, 0.01).groove);
    expect(Math.max(...along) - Math.min(...along)).toBeGreaterThan(0.4);
  });

  it.each(pats)('%s: is painted from its own part of the page, inside it', (age, geo) => {
    const [u0, u1] = PAT_PAGE[age];
    const uv = geo.getAttribute('uv');
    let own = 0;
    for (let i = 0; i < uv.count; i++) {
      const white = uv.getX(i) < 0.02 && uv.getY(i) > 0.9; // the patch the blades of grass are coloured on
      if (white) continue;
      own++;
      expect(uv.getX(i)).toBeGreaterThanOrEqual(u0);
      expect(uv.getX(i)).toBeLessThanOrEqual(u1);
    }
    expect(own).toBeGreaterThan(300);
  });

  it('has grass at its edge, longest and thickest round the oldest', () => {
    const [fresh, crusted, old] = pats.map(([, geo]) => box(geo).max.y);
    expect(old).toBeGreaterThan(crusted);
    expect(crusted).toBeGreaterThan(fresh);
    expect(old).toBeGreaterThan(0.1);
  });

  it('is one material, and not a plant\'s, so the snow covers it as it does a stone', () => {
    expect(patMaterial()).toBe(patMaterial());
    expect(patMaterial().userData.snowPlant).toBeUndefined();
  });
});

describe('Brook Meadow\'s cowpats (#1686)', () => {
  const places = riversidePlaces(LAYOUT, createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).brook);

  it('are 170, dealt an age each, a good few of every one', () => {
    expect(places.dung).toHaveLength(170);
    for (const age of PAT_AGES) expect(places.dung.filter((p) => p.age === age).length, age).toBeGreaterThan(30);
  });

  describe('as they are built', () => {
    let scene;
    beforeAll(() => {
      vi.stubGlobal('document', { createElement: () => fakeCanvas() });
      ({ scene } = buildOne('buildHill'));
    });
    afterAll(() => vi.unstubAllGlobals());

    it('stand every one where it was dealt, in one material', () => {
      const meshes = [];
      for (const group of scene.children) if (group.name === 'cowpats') group.traverse((o) => o.isInstancedMesh && meshes.push(o));
      expect(meshes.reduce((n, m) => n + m.count, 0)).toBe(170);
      expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
      const at = new Set(places.dung.map((p) => `${p.x.toFixed(2)} ${p.z.toFixed(2)}`));
      for (const m of meshes) for (let i = 0; i < m.count; i++) expect(at.has(`${m.instanceMatrix.array[i * 16 + 12].toFixed(2)} ${m.instanceMatrix.array[i * 16 + 14].toFixed(2)}`)).toBe(true);
    });
  });
});
