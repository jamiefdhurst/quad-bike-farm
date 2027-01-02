import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { buildHill } from '../src/world/hillProps.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// Where the Moor's stream rises: a trickle from the spring's seep that widens into its channel, where it was a full-width sheet with a square-cut end.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const [sx] = LAYOUT.moor.spring.at;
/** The stream's cross-sections as drawn: m east of the spring, how wide, how high over its bed, and how much of it shows. */
let sections;
let view;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const scene = new THREE.Scene();
  const stand = () => ({ scene: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), scenes: [], animations: [] });
  const desc = { setTranslation: () => desc, setRotation: () => desc };
  view = buildHill({
    scene, layout: LAYOUT, heights, fields: createFields(LAYOUT, new Track(LAYOUT.trackPoints), heights), random: streamFor('hill'), streamFor, later: [], anchors: [], gateParams: {},
    fixedBox: () => {}, physics: { createCollider: () => {} }, RAPIER: { ColliderDesc: new Proxy({}, { get: () => () => desc }) },
    drawDistance: { add: (o) => o }, scatter: { oaks: () => {}, bushes: () => {} }, models: new Proxy({}, { get: stand }),
  }).stream;
  const pos = view.mesh.geometry.getAttribute('position');
  const colour = view.mesh.geometry.getAttribute('color');
  sections = Array.from({ length: pos.count / 2 }, (_, i) => {
    const [x, z] = [pos.getX(i * 2), (pos.getZ(i * 2) + pos.getZ(i * 2 + 1)) / 2];
    return { d: x - sx, wide: pos.getZ(i * 2 + 1) - pos.getZ(i * 2), deep: pos.getY(i * 2) - heights.heightAt(x, z), shows: colour.getW(i * 2), y: pos.getY(i * 2) };
  });
});

describe('the head of the Moor\'s stream', () => {
  it('rises from the spring\'s seep, a hand wide and a few centimetres deep, and comes in from nothing', () => {
    const [first] = sections;
    expect(first.d).toBeLessThan(1.5); // the spring's wet lip runs out to about there
    expect(first.shows).toBeLessThan(0.001);
    const start = sections.filter((c) => c.d > 1.6 && c.d < 3);
    for (const c of start) {
      expect(c.wide).toBeLessThan(0.6);
      expect(c.deep).toBeLessThan(0.1);
      expect(c.deep).toBeGreaterThan(0.03);
    }
  });

  it('runs unbroken from the edge of the spring\'s own water, over its lip', () => {
    const [first] = sections;
    expect(first.d).toBeLessThan(0.7);
    expect(first.y).toBeGreaterThan(heights.heightAt(sx + first.d, LAYOUT.moor.spring.at[1]) + 0.1); // up on the lip, not under it
    expect(sections.filter((c) => c.d > 0.9).every((c) => c.shows > 0.99)).toBe(true);
  });

  it('widens and deepens all the way to its full channel, with no step, and is the channel\'s own water from there', () => {
    const head = sections.filter((c) => c.d < 25);
    for (let i = 1; i < head.length; i++) {
      expect(head[i].wide - head[i - 1].wide).toBeLessThan(0.45);
      expect(head[i].y).toBeLessThan(head[i - 1].y + 0.02); // it never runs uphill
    }
    const { hill } = heights;
    for (const c of sections.filter((q) => q.d >= 24 && q.d < 60)) {
      expect(c.wide).toBeCloseTo(hill.halfAt(sx + c.d) * 1.9, 3);
      expect(c.deep).toBeCloseTo(hill.waterDepthAt(sx + c.d), 3);
    }
  });

  it('takes none of a rise after rain where it starts, so a spate never stands over the spring', () => {
    view.update(0.1, 1, 0.22, 1);
    const pos = view.mesh.geometry.getAttribute('position');
    expect(pos.getY(0) - sections[0].y).toBeCloseTo(0, 3);
    const k = sections.findIndex((c) => c.d >= 25);
    expect(pos.getY(k * 2) - sections[k].y).toBeCloseTo(0.22, 3);
  });
});
