import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { chances } from '../src/core/random.ts';

// The Clipper at work with its blade (#1400): the real Quad built from its spec as QuadUnit builds it, on flat ground, its blade driven by
// the real MowHost, held flat out for two minutes with the blade off, spinning over grass cut yesterday, and cutting long grass. Jamie found
// it crawling and overheating with the blade on, as the blade's load went to the engine as `resistLoad` and lugged it like a hill. Measured
// on main's code first, on a sunny 12 °C day (ambient 0.8, the day #861's heat was set on): cutting long grass it held 2.71 m/s, but at
// 2,811 rpm against 3,409 with the blade off, the engine lugged as on a hill. `PRINT=1` prints each run's figures.

let mods;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.ts')),
    ...(await import('../src/vehicle/quadUnit.ts')),
    ...(await import('../src/engine/engineModel.ts')),
    ...(await import('../src/engine/engineParams.ts')),
    ...(await import('../src/vehicle/quadSpecs.ts')),
    ...(await import('../src/world/mowing.ts')),
    ...(await import('../src/world/mowHost.ts')),
    ...(await import('../src/items/logSplitter.ts')),
  };
}, 60000);

const DT = 1 / 60;
const SUNNY = { warmth: 0.8, dayTemp: 12 };

/** A vehicle from its spec on ground sloping up ahead at `grade`, warm and running, with a driver whose controls the test sets. */
function running(id, { warmth = 0.5, dayTemp = 12, grade = 0 } = {}) {
  const { Quad, quadOptions, EngineModel, DEFAULT_ENGINE_PARAMS, EXTRA_SPECS, QUAD_SPECS, HARTLEY_SPEC } = mods;
  const spec = [...QUAD_SPECS, ...EXTRA_SPECS, HARTLEY_SPEC].find((s) => s.id === id);
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const tilt = Math.atan(grade);
  physics.createCollider(RAPIER.ColliderDesc.cuboid(1000, 0.5, 1000).setTranslation(0, -0.5, 0).setRotation({ x: -Math.sin(tilt / 2), y: 0, z: 0, w: Math.cos(tilt / 2) }));
  const world = { warmth, temperature: dayTemp, heightAt: (x, z) => z * grade, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 };
  const engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 });
  const q = new Quad({ scene: new THREE.Scene(), physics, RAPIER, world, engine, spawn: { x: 0, y: 0.6 - 300 * grade, z: -300, yaw: 0 }, luck: chances(1, 'test'), ...quadOptions(spec) });
  q.fuel.litres = spec.fuel?.tankCapacity ?? 20;
  q.fuel.tap = 'on';
  engine.setTemperature(1);
  engine.setIgnition(true);
  for (let t = 0; t < 4; t += DT) engine.update(DT, q.engineControls()); // (a diesel's glow plugs)
  const controls = { throttle: 0, brake: 0, steer: 0, starter: true };
  q.setDriver({ controls });
  const step = (before = () => {}) => {
    before();
    q.fixedUpdate(DT);
    physics.step();
    q.updateFuel(DT);
    engine.update(DT, q.engineControls());
  };
  for (let t = 0; t < 10 && !engine.isRunning; t += DT) step();
  controls.starter = false;
  for (let t = 0; t < 2; t += DT) step();
  expect(engine.isRunning, `${id} started`).toBe(true);
  return { q, engine, controls, step, spec };
}

/** The Clipper flat out for `seconds`, its blade `off`, `spinning` over grass cut yesterday or `cutting` long grass. What it ends at. */
function mow(blade, { seconds = 120, warmth = 0.5, dayTemp = 12, dull = 0, grade = 0 } = {}) {
  const { MowGrid, MowHost, DEFAULT_MOW_PARAMS } = mods;
  const { q, engine, controls, step, spec } = running('clipper', { warmth, dayTemp, grade });
  const params = { ...DEFAULT_MOW_PARAMS };
  // A long strip of lawn ahead, cut yesterday for `spinning`; anywhere off a lawn is long grass.
  const grid = new MowGrid(blade === 'spinning' ? [{ id: 'strip', rect: { minX: -5, maxX: 5, minZ: -310, maxZ: 300 } }] : [], params);
  if (blade === 'spinning') grid.cutAll(0);
  const unit = { spec, quad: q };
  const game = { units: [unit], jobBoard: { has: () => false, complete: () => false }, farm: { day: 1 }, hud: { toast: () => {} }, audioHub: { useCue: () => {} }, farmJobs: { say: () => {} } };
  const host = new MowHost(game, { grid, params, surfaceAt: () => ({ grass: 1 }), view: { update: () => {}, refresh: () => {} } });
  const input = { wasPressed: () => false };
  if (blade !== 'off') host.toggleBlade(unit);
  host.bladeOf(unit).dull = dull;
  controls.throttle = 1;
  let peakC = 0;
  for (let t = 0; t < seconds; t += DT) {
    step(() => host.update(DT, unit, input));
    peakC = Math.max(peakC, engine.metalC);
  }
  const r = { speed: q.forwardSpeed, rpm: engine.rpm, load: engine.workLoad ?? engine.driveLoad, metalC: engine.metalC, peakC, hotC: engine.params.pinkFromC, cutting: host.bladeOf(unit).out.cutting };
  if (process.env.PRINT) process.stderr.write(`\n#1400 ${JSON.stringify({ warmth, dayTemp, dull, grade, seconds })} ${blade}: ${r.speed.toFixed(2)} m/s, ${Math.round(r.rpm)} rpm, load ${r.load.toFixed(2)}, ${r.metalC.toFixed(1)} °C\n`);
  return r;
}

describe('the Clipper mowing on the flat (#1400)', () => {
  it('cuts long grass for two minutes at a walking pace, at least 1.2 m/s, and stays below its overheat temperature', () => {
    const r = mow('cutting', SUNNY);
    expect(r.cutting).toBe(true);
    expect(r.speed).toBeGreaterThanOrEqual(1.2);
    expect(r.speed).toBeLessThan(1.8); // about 1.5 m/s: the deck holds it there (main's code went 2.71)
    expect(r.peakC).toBeLessThan(r.hotC); // the gauge's red (pinkFromC) on an air-cooled engine
  });

  it('holds its revs with the blade cutting, as a governed engine does, rather than lugging as on a hill', () => {
    const off = mow('off', SUNNY);
    const cutting = mow('cutting', SUNNY);
    expect(cutting.rpm / off.rpm).toBeGreaterThan(0.97); // main's code: 2,811 against 3,409, 82%
    expect(cutting.load).toBeGreaterThan(off.load); // and it works harder for it
    expect(cutting.metalC).toBeGreaterThan(off.metalC);
  });

  it('goes near its top speed with the blade spinning over short grass', () => {
    const off = mow('off', SUNNY);
    const spinning = mow('spinning', SUNNY);
    expect(spinning.speed / off.speed).toBeGreaterThan(0.9);
  });

  it('stays below its red mowing a whole lawn on a warm sunny day, levelled off', () => {
    const warm = { warmth: 0.8, dayTemp: 18 };
    const five = mow('cutting', { ...warm, seconds: 300 });
    const six = mow('cutting', { ...warm, seconds: 360 });
    expect(six.peakC).toBeLessThan(six.hotC);
    expect(six.metalC - five.metalC).toBeLessThan(0.5); // steady: under half a degree in the last minute
  });

  it("still climbs the garden lawn's steepest part (8%) at a walking pace with the blade cutting", () => {
    expect(mow('cutting', { grade: 0.08, seconds: 60 }).speed).toBeGreaterThan(1.2);
  });
});

// What main's code gave the tractor pushing a round through, measured before #1400 with this file's own run.
const SPLITTER_PRESSING_RPM = 905.525;

describe('the log splitter on the tractor keeps its own feed (#1400)', () => {
  it('loads the engine through pto.load as both its drive and resisting load, and none of it governed', () => {
    const { DEFAULT_SPLITTER_PARAMS: P } = mods;
    const { q } = running('hartley');
    q.pto.throttle = P.pumpThrottle;
    q.pto.load = P.pressLoad;
    const c = q.engineControls();
    expect([c.throttle, c.driveLoad, c.resistLoad, c.governedLoad]).toEqual([P.pumpThrottle, P.pressLoad, P.pressLoad, 0]);
  });

  it("holds the tractor's revs down pushing a round through, as before", () => {
    const { DEFAULT_SPLITTER_PARAMS: P } = mods;
    const revs = (load) => {
      const { q, engine, step } = running('hartley');
      q.pto.throttle = P.pumpThrottle;
      q.pto.load = load;
      for (let t = 0; t < 5; t += DT) step();
      return engine.rpm;
    };
    const free = revs(0);
    const pressing = revs(P.pressLoad);
    if (process.env.PRINT) process.stderr.write(`\n#1400 splitter: ${free} rpm pumping free, ${pressing} pressing\n`);
    expect(pressing).toBeLessThan(free * 0.9); // the revs sag (logSplitter.ts, pressLoad)
    expect(pressing).toBeCloseTo(SPLITTER_PRESSING_RPM, 0);
  });
});

it('is drawn with its wheels where they stand against the body in play (#2342)', async () => {
  const { MOWER_STOOD, MOWER_WHEELS } = await import('../src/vehicle/mowerBody.ts');
  const { MOWER_GROUND_OFFSET } = await import('../src/vehicle/mowerModel.ts');
  const { q, controls, step } = running('clipper');
  controls.brake = 1;
  for (let t = 0; t < 4; t += DT) step();
  q.update(DT);
  for (const [name, hangs] of [['wheel_fl', MOWER_WHEELS.frontR], ['wheel_rl', MOWER_WHEELS.rearR]]) {
    expect(Math.abs(q.model.getObjectByName(name).position.y - MOWER_GROUND_OFFSET - hangs - MOWER_STOOD), name).toBeLessThan(0.008);
  }
});
