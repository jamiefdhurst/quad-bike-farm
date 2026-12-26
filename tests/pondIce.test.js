import { describe, it, expect, beforeAll } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { PondIce, RiverIce, IceSet, farmPonds, farmRivers, DEFAULT_POND_ICE_PARAMS, DEFAULT_RIVER_ICE_PARAMS, RIVER_MIDDLE } from '../src/world/pondIce.ts';
import { PuddleIce, DEFAULT_PUDDLE_ICE_PARAMS } from '../src/world/puddleIce.ts';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { waterGulp } from '../src/engine/water.ts';
import { BrakeState } from '../src/vehicle/brakeState.ts';
import { stream } from '../src/core/random.ts';

// Ice on the farm's ponds and on the edges of its river and stream (#248), on the real farm's water.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const ponds = farmPonds(LAYOUT, heights);
const rivers = farmRivers(heights);

const frozenPonds = () => {
  const ice = new PondIce(ponds, { ...DEFAULT_POND_ICE_PARAMS });
  ice.settle(-6);
  return ice;
};

describe('the brook by the lane\'s bridge (#1724)', () => {
  it('freezes level with its water, and doesn\'t climb to the road', () => {
    const river = rivers.find((r) => r.name === 'the river');
    const lane = LAYOUT.publicLane;
    for (let x = lane.x - 12; x <= lane.x + 12; x += 0.25) {
      expect(river.surfaceAt(x), `at ${x}`).toBeCloseTo(heights.brook.levelAt(x), 1);
      expect(Math.abs(river.surfaceAt(x + 0.25) - river.surfaceAt(x)), `past ${x}`).toBeLessThan(0.08);
    }
  });
});

describe('the ponds', () => {
  it('are the Wet Meadow pond, the wood\'s, the pit\'s and Far Field\'s, each with water in it', () => {
    const names = ponds.map((p) => p.name);
    expect(names).toContain('the Wet Meadow pond');
    expect(names).toContain("Far Field's pond");
    for (const p of ponds) expect(p.waterAt(p.x, p.z), p.name).toBeGreaterThan(0.9);
  });

  it('Far Field\'s pond is water to a wheel, not only a dish', () => {
    const far = ponds.find((p) => p.name === "Far Field's pond");
    expect(heights.puddleAt(far.x, far.z)).toBeGreaterThan(0.9);
  });

  it('freeze over in a frost, all but the margin at the bank, and stay open when it is mild', () => {
    const ice = frozenPonds();
    for (let n = 0; n < ponds.length; n++) {
      const p = ponds[n];
      expect(ice.coverAt(p.x, p.z), p.name).toBe(1);
      expect(ice.frozen(n)).toBe(true);
      // Walk out from the middle to the bank: somewhere the water is still there but the ice has stopped.
      let open = false;
      for (let r = 0; r < p.rx * 1.3; r += 0.05) {
        const x = p.x + r;
        if (p.waterAt(x, p.z) > 0.02 && ice.coverAt(x, p.z) === 0) open = true;
      }
      expect(open, `${p.name} has an open margin`).toBe(true);
    }
    const mild = new PondIce(ponds);
    mild.settle(4);
    expect(mild.coverAt(ponds[0].x, ponds[0].z)).toBe(0);
  });

  it('break through where the wheel is, leaving the rest of the pond frozen', () => {
    const ice = frozenPonds();
    const p = ponds[0];
    let hit = null;
    for (let k = 0; k < 600 && hit !== 'break'; k++) hit = ice.load(p.x, p.z, 2000, 4, 1 / 60) ?? hit;
    expect(hit).toBe('break');
    expect(ice.coverAt(p.x, p.z)).toBe(0);
    expect(ice.coverAt(p.x + DEFAULT_POND_ICE_PARAMS.cell * 1.5, p.z)).toBeGreaterThan(0);
  });
});

describe('a quad on a frozen pond', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  // Drives through the middle of Far Field's pond at 5 m/s for a second, on flat ground with the pond's water and ice under it; returns the
  // water it takes up the intake per second at its worst and how wet its brakes end up.
  function drive(ice) {
    const p = ponds.find((q) => q.name === "Far Field's pond");
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(400, 0.5, 400).setTranslation(p.x, -0.5, p.z).setFriction(1));
    const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: p.x - 3, y: 0.5, z: p.z, yaw: Math.PI / 2 }, 1, QUAD_LAYOUT);
    const brakes = new BrakeState(undefined, stream(1, 'test'));
    let gulp = 0;
    for (let k = 0; k < 90; k++) {
      phys.applyControls({ driveForce: 0, brake: 0, steer: 0, puddleAt: heights.puddleAt, iceAt: ice ? (x, z) => ice.coverAt(x, z) : undefined, dt: 1 / 60 });
      phys.update(1 / 60);
      world.step();
      const puddle = Math.max(...phys.wheelInfo.map((w) => w.puddle));
      if (k > 30) {
        gulp = Math.max(gulp, waterGulp(puddle, 5, DEFAULT_ENGINE_PARAMS));
        brakes.update(1 / 60, { puddle, speed: 5 });
      }
    }
    return { gulp, wet: brakes.wet };
  }

  it('takes no water up the intake and gets no wet brakes on the ice', () => {
    const { gulp, wet } = drive(new IceSet([frozenPonds()]));
    expect(gulp).toBe(0);
    expect(wet).toBe(0);
  });

  it('through a broken patch, or on open water, it does', () => {
    const open = drive(null);
    expect(open.gulp).toBeGreaterThan(0);
    expect(open.wet).toBeGreaterThan(0);
    const ice = frozenPonds();
    ice.breakAll();
    const broken = drive(new IceSet([ice]));
    expect(broken.gulp).toBeGreaterThan(0);
    expect(broken.wet).toBeGreaterThan(0);
  });
});

describe('the river and the stream', () => {
  const ice = new RiverIce(rivers, { ...DEFAULT_RIVER_ICE_PARAMS });

  it('are the river and the stream, with banks found along them', () => {
    expect(rivers.map((r) => r.name)).toContain('the river');
    expect(ice.puddles.filter((s) => s.half > 0).length).toBeGreaterThan(20);
  });

  it('grow ice only in a hard frost', () => {
    ice.settle(-1);
    expect(ice.thickness.every((t, i) => !ice.isIce(i))).toBe(true);
    ice.settle(-6);
    expect(ice.puddles.some((s, i) => s.half > 0 && ice.isIce(i))).toBe(true);
  });

  it('never read as ice in the middle, however hard the frost and however wide the shelf is tuned', () => {
    const hard = new RiverIce(rivers, { ...DEFAULT_RIVER_ICE_PARAMS, shelf: 1 });
    hard.setAll(1);
    // Along each river's real middle line every 0.25 m, wherever there is water: never ice, even where it runs at a slant across a stretch.
    for (const r of rivers) {
      for (let x = r.minX; x <= r.maxX; x += 0.25) {
        const z = r.zAt(x);
        if (r.waterAt(x, z) < 0.3) continue;
        expect(hard.coverAt(x, z), `${r.name} at x ${x.toFixed(2)}`).toBe(0);
      }
    }
    let edged = 0;
    for (let i = 0; i < hard.puddles.length; i++) {
      const s = hard.puddles[i];
      if (s.half <= 0) continue;
      // Halfway out to the bank is still open; close in to the bank is ice.
      expect(hard.coverAt(s.x, s.zc + s.side * s.half * (1 - RIVER_MIDDLE) * 0.9)).toBe(0);
      if (hard.coverAt(s.x, s.zc + s.side * s.half * 0.95) > 0.5) edged++;
    }
    expect(edged).toBeGreaterThan(20);
  });

  it('a wheel on the shelf is on ice, and breaks it', () => {
    ice.settle(-6);
    const i = ice.puddles.findIndex((s, k) => s.half > 1 && ice.isIce(k));
    const s = ice.puddles[i];
    const z = s.zc + s.side * s.half * 0.95;
    expect(ice.coverAt(s.x, z)).toBeGreaterThan(0.5);
    let hit = null;
    for (let k = 0; k < 300 && hit !== 'break'; k++) hit = ice.load(s.x, z, 2000, 2, 1 / 60) ?? hit;
    expect(hit).toBe('break');
    expect(ice.coverAt(s.x, z)).toBe(0);
  });
});

describe('the ice as one', () => {
  it('reads the puddles, the ponds and the rivers, and loads whichever is under the wheel', () => {
    const puddles = new PuddleIce(heights.puddles, LAYOUT.puddleRadius, { ...DEFAULT_PUDDLE_ICE_PARAMS });
    const pondIce = frozenPonds();
    const set = new IceSet([puddles, pondIce, new RiverIce(rivers)]);
    const p = ponds[0];
    expect(set.coverAt(p.x, p.z)).toBe(1);
    let hit = null;
    for (let k = 0; k < 600 && hit !== 'break'; k++) hit = set.load(p.x, p.z, 2000, 4, 1 / 60) ?? hit;
    expect(hit).toBe('break');
    expect(set.take().some((e) => e.type === 'break')).toBe(true);
  });
});
