import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { createFields } from '../src/world/fields.ts';
import * as landmarks from '../src/world/fieldLandmarks.ts';
import { PondIce, farmPonds } from '../src/world/pondIce.ts';
import { drawnGround } from '../src/world/riverWater.ts';
import * as ground from '../src/world/groundTexture.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne } from './helpers/pitHillWood.js';

// Far Field's pond where it meets its bank and the crop (#1686): its water, its ice and its wet margin lie on the ground, and the field's rows stop short of it.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const { pondSheet, landmarksOf, cropMargins } = landmarks;
const [pond] = landmarksOf(LAYOUT, 'farPond');
const [cx, cz] = pond.at;
const sheet = pondSheet(pond, heights.heightAt);
const TAU = Math.PI * 2;
const rim = (k) => sheet.drawn.map((r, i) => [cx + Math.cos((i / sheet.drawn.length) * TAU) * r * k * pond.rx, cz + Math.sin((i / sheet.drawn.length) * TAU) * r * k * pond.rz]);

describe('the pond\'s water', () => {
  it('stands over the ground at its rim by a few centimetres at most, the low side with the rest', () => {
    rim(1).forEach(([x, z], i) => expect(sheet.level - heights.heightAt(x, z), `at ${i}`).toBeLessThan(0.075));
  });

  it('is the same water to a wheel or a foot as the one you see, all round its rim', () => {
    for (const [x, z] of rim(1.03)) expect(heights.waterBodyAt(x, z)).toBe(0);
    for (const [x, z] of rim(0.97)) expect(heights.waterBodyAt(x, z)).toBeGreaterThan(0);
    const [ice] = farmPonds(LAYOUT, heights).filter((p) => p.name.startsWith('Far Field'));
    for (const k of [0.5, 0.8, 0.95, 1.02, 1.1]) for (const [x, z] of rim(k)) expect(heights.waterBodyAt(x, z)).toBeCloseTo(ice.waterAt(x, z), 9);
  });

  it('has ice only where it is drawn', () => {
    const ponds = farmPonds(LAYOUT, heights);
    const ice = new PondIce(ponds);
    ice.settle(-6);
    for (const [x, z] of rim(1.02)) {
      expect(ponds.find((p) => p.name === "Far Field's pond").waterAt(x, z)).toBe(0);
      expect(ice.coverAt(x, z)).toBe(0);
    }
    expect(ice.coverAt(cx, cz)).toBe(1);
  });
});

describe('the pond as it is built', () => {
  let group;
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    group = buildOne('buildFieldLandmarks').scene.children.find((o) => o.name === 'farPond');
  });
  afterAll(() => vi.unstubAllGlobals());

  it('has its wet margin on the ground as it is drawn: the field never shows through it', () => {
    const at = drawnGround(heights.heightAt);
    const discs = group.children.filter((o) => o.isMesh && o.userData.noShadow);
    expect(discs.length).toBe(2);
    for (const d of discs) {
      const [p, index] = [d.geometry.getAttribute('position'), d.geometry.getIndex()];
      const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      let under = 0;
      for (let i = 0; i < index.count; i += 3) {
        v.forEach((c, k) => c.fromBufferAttribute(p, index.getX(i + k)).add(d.position));
        const mid = v[0].add(v[1]).add(v[2]).divideScalar(3);
        if (mid.y < at(mid.x, mid.z)) under++;
      }
      expect(under).toBe(0);
    }
  });

  it('has lily pads that are split and curled, in greens of their own, all on the water', () => {
    const pads = group.getObjectByName('lilyPads');
    const [p, c] = [pads.geometry.getAttribute('position'), pads.geometry.getAttribute('color')];
    expect(p.count / 3).toBeLessThan(450);
    expect(new Set(Array.from({ length: p.count }, (_, i) => c.getY(i).toFixed(3))).size).toBeGreaterThan(40);
    const ys = Array.from({ length: p.count }, (_, i) => p.getY(i));
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.008);
    for (let i = 0; i < p.count; i++) expect(sheet.covers(p.getX(i), p.getZ(i)), `${i}`).toBe(true);
  });
});

describe('the crop round it', () => {
  const margins = cropMargins?.(LAYOUT.fieldLandmarks) ?? [];
  const mine = margins.find((m) => m.middle[0] === cx && m.middle[1] === cz);

  it('is kept 2 m and more off the water all round, and comes up within 11 m of it', () => {
    for (const [x, z] of rim(1)) {
      const [ux, uz] = [(x - cx) / Math.hypot(x - cx, z - cz), (z - cz) / Math.hypot(x - cx, z - cz)];
      expect(mine.at(x + ux * 2, z + uz * 2)).toBe(1);
      expect(mine.at(x + ux * 11, z + uz * 11)).toBe(0);
    }
  });

  it('is kept off what else stands in an arable field, and off nothing in a meadow', () => {
    const fields = createFields(LAYOUT);
    expect(margins.length).toBeGreaterThanOrEqual(3);
    for (const { middle: [x, z] } of margins) expect(fields.kinds[fields.areaOf(x, z)], `${x}, ${z}`).toBe('arable');
  });

  it('is painted over the rows, with the grass cut to the margin\'s own outline', () => {
    const fills = [];
    let path = [];
    const ctx = { beginPath: () => (path = []), moveTo: (x, y) => path.push([x, y]), lineTo: (x, y) => path.push([x, y]), closePath() {}, stroke() {}, ellipse() {}, fill: () => path.length && fills.push(path) };
    ground.paintCropMargins(ground.paintContext(ctx, { minX: cx - 20, maxX: cx + 20, minZ: cz - 20, maxZ: cz + 20 }, 1), margins);
    expect(fills[0]).toEqual(mine.outline.map(([x, z]) => [x - cx + 20, z - cz + 20]));
  });
});

describe('the stubble standing in the crop', () => {
  it('keeps out of the margins, and every clump outside them stands where it did', async () => {
    const source = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/world/props.ts', import.meta.url), 'utf8'));
    const make = source.slice(source.indexOf('      make(x, z) {'), source.indexOf('tints.push(tint);'));
    // Every number a clump takes is drawn before it is left out, or all the clumps after it would be dealt others.
    expect(make.lastIndexOf('random()')).toBeGreaterThan(0);
    expect(make.lastIndexOf('random()')).toBeLessThan(make.indexOf('margins.some'));
  });
});
