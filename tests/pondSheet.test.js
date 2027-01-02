import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { farmWaterAt } from '../src/world/waterAt.ts';
import { LANDMARK_TRUNK, landmarksOf, pondShape, pondSheet } from '../src/world/fieldLandmarks.ts';

// The water the placement rules and the hedges read at Far Field's pond is the water you see (#2139), not its dish out to the dry edge.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const waterAt = farmWaterAt(LAYOUT, heights);
const [pond] = landmarksOf(LAYOUT, 'farPond');
const [cx, cz] = pond.at;
const sheet = pondSheet(pond, heights.heightAt);

describe("Far Field's pond as the water rule reads it (#2139)", () => {
  it('leaves both alders on dry ground, a metre and more from the water round their trunks', () => {
    expect(pond.willows).toHaveLength(2);
    for (const [x, z] of pond.willows) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
        for (const r of [0, LANDMARK_TRUNK.farPond, LANDMARK_TRUNK.farPond + 1]) expect(waterAt(x + Math.cos(a) * r, z + Math.sin(a) * r), `(${x}, ${z})`).toBe(0);
      }
      expect(heights.heightAt(x, z)).toBeGreaterThan(sheet.level + 0.25); // up the bank from it
      expect(pondShape(pond).through(x, z)).toBeLessThan(1); // though in the dish the rule read before
    }
  });

  it('finds water everywhere under the sheet as it is drawn, to its edge and no further', () => {
    sheet.drawn.forEach((r, i) => {
      const a = (i / sheet.drawn.length) * Math.PI * 2;
      const at = (k) => waterAt(cx + Math.cos(a) * r * k * pond.rx, cz + Math.sin(a) * r * k * pond.rz);
      for (const k of [0, 0.5, 0.99]) expect(at(k), `${k} of the way out at ${i}`).toBe(1);
      expect(at(1.01), `past the edge at ${i}`).toBe(0);
    });
  });

  it('takes the edge as straight between its points, as the sheet is', () => {
    const n = sheet.drawn.length;
    const point = (i) => [Math.cos((i / n) * Math.PI * 2) * sheet.drawn[i % n] * pond.rx, Math.sin((i / n) * Math.PI * 2) * sheet.drawn[i % n] * pond.rz];
    for (let i = 0; i < n; i++) {
      const [[ax, az], [bx, bz]] = [point(i), point(i + 1)];
      for (const t of [0.25, 0.5, 0.75]) {
        const [ex, ez] = [ax + (bx - ax) * t, az + (bz - az) * t];
        expect(waterAt(cx + ex * 0.999, cz + ez * 0.999), `inside ${i} at ${t}`).toBe(1);
        expect(waterAt(cx + ex * 1.001, cz + ez * 1.001), `outside ${i} at ${t}`).toBe(0);
      }
    }
  });
});
