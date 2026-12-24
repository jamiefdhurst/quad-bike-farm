import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { createFields } from '../src/world/fields.ts';
import { RoadMud, DEFAULT_ROAD_MUD_PARAMS } from '../src/world/roadMud.ts';
import { WearTiles } from '../src/world/wearTiles.ts';
import { groundBounds } from '../src/world/groundTiles.ts';
import { hardGround } from '../src/world/groundWear.ts';
import { createMudState, updateMudBuildUp } from '../src/effects/mudBuildUp.ts';
import { DEFAULT_MUD_PARAMS } from '../src/effects/quadMud.ts';
import { floorBlend } from '../src/world/barn.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';

// The yard's slab (#1404): concrete under the tyres, laid to one plane, and joined to the stone track at its south-west corner.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const fields = createFields(LAYOUT);
const s = LAYOUT.farmstead.slab;
const BAY = 6;
const inset = 0.5;
const corners = [[s.minX + inset, s.minZ + inset], [s.maxX - inset, s.minZ + inset], [s.minX + inset, s.maxZ - inset], [s.maxX - inset, s.maxZ - inset]];
const middle = [(s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2];

/** Points across the slab every `step` m, `edge` m in from its sides. */
function across(step, edge = 1) {
  const pts = [];
  for (let x = s.minX + edge; x <= s.maxX - edge; x += step) for (let z = s.minZ + edge; z <= s.maxZ - edge; z += step) pts.push([x, z]);
  return pts;
}

describe('the yard slab is concrete (#1404)', () => {
  it('in the middle and at each corner', () => {
    for (const [x, z] of [middle, ...corners]) expect(fields.tarmacAt(x, z), `(${x}, ${z})`).toBe(1);
    expect(fields.tarmacBoxes().some((b) => b.minX <= s.minX && b.maxX >= s.maxX && b.minZ <= s.minZ && b.maxZ >= s.maxZ)).toBe(true); // the wet shine's mask reaches it
  });

  it('wears no softer under the tyres, so a tyre crossing it gains no dirt', () => {
    const hard = hardGround({ yard: LAYOUT.yard, tarmacAt: fields.tarmacAt, stoneAt: fields.stoneAt, built: () => false });
    const wear = new WearTiles({ bounds: fields.wearBounds, ground: groundBounds(LAYOUT), exempt: hard, soak: fields.soakAt, lane: fields.laneAt });
    const mud = new RoadMud({ bounds: s, tarmacAt: fields.tarmacAt, params: { ...DEFAULT_ROAD_MUD_PARAMS } });
    const line = (t) => [s.minX + 1 + (s.maxX - s.minX - 2) * t, s.minZ + 1 + (s.maxZ - s.minZ - 2) * t]; // corner to corner
    // Fifty wet, spinning passes on the same line: grass would be bog by then.
    for (let pass = 0; pass < 50; pass++) for (let t = 0; t <= 1; t += 0.002) wear.trample(...line(t), 0.43, { spin: 2, wet: 1, dt: 0.05, weight: 2 });
    const state = createMudState();
    let tyre = 0;
    for (let t = 0; t <= 1; t += 0.002) {
      const [x, z] = line(t);
      const ground = Math.max(heights.mudAt(x, z), wear.softAt(x, z) * 0.8, mud.mudAt(x, z)); // as World.mudAt reads it
      tyre = mud.roll(tyre, x, z, 0.43, ground);
      const wheel = { contact: true, mud: ground, puddle: heights.puddleAt(x, z), driven: true };
      updateMudBuildUp(state, 0.05, [wheel, wheel, wheel, wheel], 8.6, 1, DEFAULT_MUD_PARAMS);
    }
    expect(tyre).toBe(0);
    expect(state.wheels).toBe(0);
    expect(state.body).toBe(0);
  });

  it('takes the mud a tyre brings on, smeared off as on the roads', () => {
    const mud = new RoadMud({ bounds: s, tarmacAt: fields.tarmacAt, params: { ...DEFAULT_ROAD_MUD_PARAMS } });
    let tyre = 0.8;
    const z = middle[1];
    for (let x = s.minX + 1; x < s.minX + 21; x += 0.25) tyre = mud.roll(tyre, x, z, 0.25, 0);
    expect(tyre).toBeLessThan(0.8 * 0.4); // most of it shed over the first 20 m, as on the drive (shedLength)
    expect(mud.smearAt(s.minX + 2, z)).toBeGreaterThan(0.05); // and left lying where it came off
    expect(mud.mudAt(s.minX + 2, z)).toBeGreaterThan(0); // counting as mud for grip
  });
});

describe('the yard slab is laid to one plane (#1404)', () => {
  const plane = heights.slab;

  it('has the plane under every point of it, so nothing is a hill', () => {
    expect(plane).toBeTruthy();
    for (const [x, z] of across(1.5)) {
      if (floorBlend(LAYOUT, x, z) > 0) continue; // the barn's own floor
      expect(Math.abs(heights.heightAt(x, z) - plane.at(x, z)), `(${x}, ${z})`).toBeLessThan(0.005);
    }
  });

  it('falls across a bay by no more than the plane does, which is the land\'s own fall', () => {
    const fall = Math.hypot(plane.fall.x, plane.fall.z);
    expect(fall).toBeLessThan(1 / 15); // no steeper than the land it is laid on
    for (const [x, z] of across(BAY)) {
      if (x + BAY > s.maxX || z + BAY > s.maxZ) continue;
      if ([[x, z], [x + BAY, z], [x, z + BAY]].some(([a, b]) => floorBlend(LAYOUT, a, b) > 0)) continue;
      const h = heights.heightAt(x, z);
      expect(Math.abs(heights.heightAt(x + BAY, z) - h), `(${x}, ${z}) east`).toBeLessThanOrEqual(Math.abs(plane.fall.x) * BAY + 0.005);
      expect(Math.abs(heights.heightAt(x, z + BAY) - h), `(${x}, ${z}) south`).toBeLessThanOrEqual(Math.abs(plane.fall.z) * BAY + 0.005);
    }
  });

  it('eases back into the land over a shoulder, with no step at its edge', () => {
    for (const [x, z] of [[s.minX - 0.2, middle[1]], [s.maxX + 0.2, middle[1]], [middle[0], s.minZ - 0.2], [middle[0], s.maxZ + 0.2]]) {
      expect(Math.abs(heights.heightAt(x, z) - plane.at(x, z)), `(${x}, ${z})`).toBeLessThan(0.02);
    }
  });

  it('meets the barn\'s floor at its doors', () => {
    const { x, z } = LAYOUT.yard; // the yard's anchor, out of the barn's doors at the gully
    expect(Math.abs(plane.at(x, z) - heights.heightAt(x, z))).toBeLessThan(0.005);
  });

  it('has everything placed on it standing on the plane or the barn\'s floor', () => {
    const off = [];
    for (const p of farmPlacements(LAYOUT, { fields })) {
      if (p.x < s.minX || p.x > s.maxX || p.z < s.minZ || p.z > s.maxZ) continue;
      for (const [x, z] of [[p.x, p.z], ...p.corners]) {
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
        const h = heights.heightAt(x, z);
        const onFloor = floorBlend(LAYOUT, x, z) > 0;
        // On the barn's floor or its ease into the yard, the ground is between the floor and the plane, never above or below both.
        const lo = Math.min(plane.at(x, z), onFloor ? heights.heightAt(LAYOUT.yard.x, LAYOUT.yard.z) : Infinity) - 0.005;
        const hi = Math.max(plane.at(x, z), onFloor ? heights.heightAt(LAYOUT.yard.x, LAYOUT.yard.z) : -Infinity) + 0.005;
        if (h < lo || h > hi) off.push(`${p.kind} ${p.name} at (${x.toFixed(1)}, ${z.toFixed(1)}): ${h.toFixed(3)}`);
      }
    }
    expect(off).toEqual([]);
  });
});

describe('the yard slab meets the stone track south (#1404)', () => {
  it('along the track\'s whole width, with no grass between', () => {
    const road = LAYOUT.roads.find((r) => r.id === 'stoneSouth');
    const [a, b] = road.points;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / len;
    const uz = (b[1] - a[1]) / len;
    const gaps = [];
    for (let o = -road.halfWidth + 0.15; o <= road.halfWidth - 0.15; o += 0.2) {
      // From the track's first point out along it for 12 m, each point is concrete or stone.
      for (let t = 0; t <= 12; t += 0.25) {
        const x = a[0] + ux * t - uz * o;
        const z = a[1] + uz * t + ux * o;
        if (fields.tarmacAt(x, z) < 0.5 && fields.stoneAt(x, z) < 0.5) gaps.push(`(${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
    expect(gaps).toEqual([]);
    expect(fields.tarmacAt(a[0], a[1])).toBe(1); // it starts on the slab
  });
});
