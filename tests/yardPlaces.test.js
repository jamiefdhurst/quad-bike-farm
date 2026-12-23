import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { dutchBarnShape } from '../src/world/outbuildings.ts';
import { farmPlacements, PLACEMENT_SOURCES, boxCorners, overlapDepth } from '../src/world/farmPlacement.ts';
import {
  farmsteadKitThings, gardenSides, yardExits, yardFurniturePlaces, stackyardPlaces, yardLightPole, weedSpots, gatePosts, baleJitter, GEAR_AT, SQUARE_BALE, WEED_REACH,
  YARD_POST,
} from '../src/world/yardPlaces.ts';
import { DRYSTONE, piecesAlong } from '../src/world/wallLay.ts';
import { buildGardenWall } from '../src/world/farmsteadProps.ts';
import { buildYardGates, buildYardFurniture, buildStackyardKit } from '../src/world/yardKit.ts';
import { buildYardLights } from '../src/world/yardLights.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The farmstead's kit as numbers (#1227): the five builders stand their things on yardPlaces.ts, and the placement list reads the same, so what the
// game makes solid is what the rules see. Each builder is built here from its own stream and its colliders are held to the places listed.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const k = LAYOUT.farmstead.yard;
const clear = LAYOUT.farmstead.keptClear;
const listed = farmsteadKitThings(LAYOUT);
const stream = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** The colliders `builder` makes on the farm, each as [x, y, z, hx, hy, hz, turn]. */
function colliders(builder, name) {
  const boxes = [];
  builder({ scene: new THREE.Scene(), layout: LAYOUT, heights, fixedBox: (x, y, z, hx, hy, hz, turn = 0) => boxes.push([x, y, z, hx, hy, hz, turn]), random: streamFor(name), drawDistance: null });
  return boxes;
}
/** Whether a collider stands where a listed thing does: its middle, its half-sizes across and its turn. */
const same = (b, t, hx = t.hx, hz = t.hz) => Math.hypot(b[0] - t.x, b[2] - t.z) < 1e-9 && Math.abs(b[3] - hx) < 1e-9 && Math.abs(b[5] - hz) < 1e-9 && Math.abs(b[6] - t.turn) < 1e-9;
/** Whether a point lies in a listed thing's box, `m` m to spare, in the box's own frame (boxCorners' axes); not `overlapDepth`, which stops at a touch. */
const inBox = (t, x, z, m = 1e-9) => {
  const c = Math.cos(t.turn);
  const s = Math.sin(t.turn);
  return Math.abs((x - t.x) * c - (z - t.z) * s) <= t.hx + m && Math.abs((x - t.x) * s + (z - t.z) * c) <= t.hz + m;
};

describe('the farmstead\'s kit, listed where its builders stand it (#1227)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is read by the placement list, all five builders, with nothing of theirs left under partly or notYet', () => {
    const names = ['buildGardenWall', 'buildYardGates', 'buildYardFurniture', 'buildStackyardKit', 'buildYardLights'];
    for (const n of names) {
      expect(PLACEMENT_SOURCES.read, n).toContain(n);
      expect(Object.keys(PLACEMENT_SOURCES.partly), n).not.toContain(n);
      expect(Object.keys(PLACEMENT_SOURCES.notYet), n).not.toContain(n);
      expect(listed[n].length, n).toBeGreaterThan(0);
    }
    const all = farmPlacements(LAYOUT).map((t) => t.name);
    for (const n of names) for (const t of listed[n]) expect(all, t.name).toContain(t.name);
  });

  it('lists the garden\'s wall piece by piece, each where the walls kit stands its collider', () => {
    const boxes = colliders(buildGardenWall, 'buildGardenWall');
    const walls = listed.buildGardenWall;
    expect(walls).toHaveLength(boxes.length);
    expect(piecesAlong(gardenSides(LAYOUT.farmstead.garden), DRYSTONE.piece)).toHaveLength(boxes.length);
    walls.forEach((t, i) => expect(same(boxes[i], t), `piece ${i}`).toBe(true));
    expect(walls.every((t) => t.solid && t.kind === 'wall')).toBe(true);
  });

  it('lists each yard gate\'s posts where their colliders stand, and the leaf hung open on each, as its gateway\'s own', () => {
    const boxes = colliders(buildYardGates, 'buildYardGates');
    const exits = yardExits(k.gates);
    expect(exits).toHaveLength(gatePosts(k.gates).length);
    exits.forEach((e, i) => expect(Math.hypot(boxes[i][0] - e.x, boxes[i][2] - e.z), `post ${i}`).toBeLessThan(1e-9));
    for (const b of boxes) expect(b[3]).toBe(YARD_POST.w / 2);
    const posts = listed.buildYardGates.filter((t) => /post/.test(t.name));
    const leaves = listed.buildYardGates.filter((t) => /leaf/.test(t.name));
    expect(posts).toHaveLength(boxes.length);
    expect(leaves).toHaveLength(boxes.length);
    for (const t of [...posts, ...leaves]) expect(t.gate).toBe(true);
    for (const t of leaves) expect(t.solid).toBe(false);
    // Each leaf's hinge end is at its post's face, and it lies back along the fence, away from the gateway's middle.
    exits.forEach((e, i) => {
      const t = leaves[i];
      expect(Math.hypot(t.x - e.gate.x, t.z - e.gate.z)).toBeGreaterThan(Math.hypot(e.x - e.gate.x, e.z - e.gate.z));
    });
  });

  it('lists the pallets and the tyres where their colliders stand, and the barn wall\'s gear on the yard side of the wall', () => {
    const boxes = colliders(buildYardFurniture, 'buildYardFurniture');
    const P = yardFurniturePlaces(k, clear);
    expect(boxes).toHaveLength(2);
    expect(same(boxes[0], P.pallets)).toBe(true);
    expect(same(boxes[1], P.tyres)).toBe(true);
    expect(P.pallets.solid && P.tyres.solid).toBe(true);
    expect(P.gear).toHaveLength(3);
    // The gear's frame: x along the wall, z out of it (the backplate is sunk a centimetre into it), as the builder turns it.
    const out = [Math.sin(k.wall.yaw), Math.cos(k.wall.yaw)];
    for (const g of P.gear) expect((g.x - k.wall.x) * out[0] + (g.z - k.wall.z) * out[1], g.name).toBeGreaterThan(0);
    // Each piece's ends where the builder stands it (`GEAR_AT`, in the wall's frame, turned as the builder turns it) lie in a listed box.
    const { reel, nozzle, bucket, brush, shovel, pallet } = GEAR_AT;
    const c = Math.cos(k.wall.yaw);
    const s = Math.sin(k.wall.yaw);
    const ends = [
      [reel[0] + nozzle[0] - 0.07, reel[1] + nozzle[1]], [reel[0] + 0.25, reel[1] + 0.05], [bucket[0] - 0.15, bucket[1] + 0.15], [bucket[0] + 0.15, bucket[1] - 0.15],
      [brush - 0.24, 0.2], [shovel + 0.12, 0.3], [pallet - 0.6, 0.13], [pallet + 0.6, 0.13],
    ];
    for (const [fx, fz] of ends) {
      const [x, z] = [k.wall.x + fx * c + fz * s, k.wall.z - fx * s + fz * c];
      expect(P.gear.some((g) => inBox(g, x, z)), `the gear at ${fx}, ${fz} along and out of the wall`).toBe(true);
    }
  });

  it('lists the weeds by the patches they are dealt in: every nettle, whatever is drawn, stands inside one', () => {
    const patches = yardFurniturePlaces(k, clear).weeds;
    for (const seed of [1, 7, 99, 2024, 31337]) {
      for (const p of weedSpots(LAYOUT, stream(seed))) {
        const r = WEED_REACH - 1e-6; // a card's corners at its largest
        const corners = [[p.x - r, p.z - r], [p.x + r, p.z - r], [p.x + r, p.z + r], [p.x - r, p.z + r]];
        expect(corners.every(([x, z]) => patches.some((t) => inBox(t, x, z))), `a nettle at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(true);
      }
    }
  });

  it('keeps the nettles at the gateposts out of the farmstead\'s kept-clear places, and lists their patches clear of them', () => {
    for (const seed of [1, 7, 99, 2024, 31337]) {
      for (const p of weedSpots(LAYOUT, stream(seed))) {
        for (const r of clear) {
          const into = Math.min(p.x + WEED_REACH - r.minX, r.maxX - p.x + WEED_REACH, p.z + WEED_REACH - r.minZ, r.maxZ - p.z + WEED_REACH);
          expect(into, `a nettle at ${p.x.toFixed(2)}, ${p.z.toFixed(2)} in the ${r.name}`).toBeLessThanOrEqual(1e-9);
        }
      }
    }
    for (const t of yardFurniturePlaces(k, clear).weeds.filter((w) => /gate post/.test(w.name))) {
      for (const r of clear) {
        expect(overlapDepth(boxCorners(t.x, t.z, t.hx, t.hz, 0), [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]]), r.name).toBeLessThanOrEqual(1e-9);
      }
    }
  });

  it('lists the stackyard\'s stack, round bales and spike where their colliders stand, and every bale of the stack inside its place\'s reach', () => {
    const boxes = colliders(buildStackyardKit, 'buildStackyardKit');
    const S = stackyardPlaces(k);
    expect(boxes).toHaveLength(2 + k.round.length);
    expect(same(boxes[0], S.stack)).toBe(true);
    S.round.forEach((t, i) => expect(same(boxes[1 + i], t), `round bale ${i}`).toBe(true));
    expect(same(boxes.at(-1), S.spike)).toBe(true);
    expect(S.slots).toHaveLength(24);
    expect(S.bales).toHaveLength(22);
    // Each bale as the builder jitters it, from many streams: out a little and turned 3 to 5 degrees, never past its place's listed reach.
    const B = SQUARE_BALE;
    for (const seed of [3, 11, 404, 8080]) {
      const random = stream(seed);
      let b = 0;
      for (const slot of S.slots) {
        const j = baleJitter(random);
        if (slot.taken) continue;
        const t = S.bales[b++];
        for (const [x, z] of boxCorners(slot.x + j[0], slot.z + j[1], B.l / 2, B.twine / 2, j[2])) expect(inBox(t, x, z), `bale ${b} at seed ${seed}`).toBe(true);
      }
    }
  });

  it('stands the stack under the Dutch barn\'s open west bay on purpose, clear of its stanchions, its clad back and its own bales (the rule\'s finding, #2112)', () => {
    const S = stackyardPlaces(k);
    const d = dutchBarnShape(LAYOUT);
    for (const t of [S.stack, ...S.bales, S.dropped]) {
      const c = boxCorners(t.x, t.z, t.hx, t.hz, t.turn);
      const xs = c.map(([x]) => x);
      const zs = c.map(([, z]) => z);
      expect(Math.min(...xs), t.name).toBeGreaterThan(d.open.minX);
      expect(Math.max(...xs), t.name).toBeLessThan(d.open.maxX - 0.3); // the stanchion between the open bay and the next
      expect(Math.min(...zs), t.name).toBeGreaterThan(d.outer.minZ + 0.2 + 0.1); // the clad back, 0.2 m through (the dropped bale is 0.19 m off it)
      expect(Math.max(...xs), t.name).toBeLessThan(d.stack.minX);
    }
  });

  it('lists the floodlight pole by its concrete collar, where its collider stands', () => {
    const boxes = colliders(buildYardLights, 'buildYardLights');
    const p = yardLightPole(LAYOUT);
    expect(boxes).toHaveLength(1);
    expect(same(boxes[0], { x: p.x, z: p.z, turn: 0 }, p.collider, p.collider)).toBe(true);
    const [pole] = listed.buildYardLights;
    expect(pole).toMatchObject({ x: p.x, z: p.z, hx: p.collar, round: true, solid: true });
  });
});
