import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { BODGE_KINDS, DEFAULT_BODGE_PARAMS as P } from '../src/vehicle/bodges.ts';
import { chances } from '../src/core/random.ts';

// A previous owner's bodges on a real quad (#165): the Bruin built as the game builds it, so these fail if quad.js stops wiring them in.
// The pull on the bars, the extra drive, 9 working the light bar's toggle with its note, and the bar running the battery down with the
// key off.

let mods;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.ts')),
    ...(await import('../src/engine/engineModel.ts')),
    ...(await import('../src/vehicle/vehicleParams.ts')),
    ...(await import('../src/vehicle/quadSpecs.ts')),
    ...(await import('../src/vehicle/fuelSystem.ts')),
    ...(await import('../src/vehicle/controls.ts')),
    ...(await import('../src/engine/engineParams.ts')),
  };
}, 60000);

// The Bruin, with the arguments QuadUnit gives it, on flat ground.
function bruin() {
  const { Quad, EngineModel, DEFAULT_VEHICLE_PARAMS, QUAD_SPECS, DEFAULT_FUEL_PARAMS, DEFAULT_CONTROLS_PARAMS, DEFAULT_ENGINE_PARAMS } = mods;
  const spec = QUAD_SPECS.find((s) => s.id === 'bruin');
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0));
  const world = { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 };
  const q = new Quad({
    luck: chances(1, 'test'), scene: new THREE.Scene(), physics, RAPIER, world, spawn: { x: 0, y: 0.6, z: 0, yaw: 0 },
    engine: new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 }),
    params: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style,
    reverseStyle: spec.reverseStyle, chokeStyle: spec.chokeStyle, barLights: spec.barLights || false, tapStyle: spec.tapStyle,
    drive: spec.driveSwitch ? { lock: !!spec.diffLock } : null, controlsParams: { ...DEFAULT_CONTROLS_PARAMS }, fuelParams: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel },
  });
  const step = (n = 1) => {
    for (let k = 0; k < n; k++) {
      q.fixedUpdate(1 / 60);
      physics.step();
    }
  };
  return { q, step };
}

// A rider's keys with nothing held, pressing only what is in `pressed` this frame.
const keys = (pressed = []) => new Proxy({ wasPressed: (k) => pressed.includes(k), isDown: () => false, takeWheelSteps: () => 0 }, { get: (t, k) => (k in t ? t[k] : () => 0) });

describe('a bodged quad', () => {
  it('can be bodged: the Bruin has a front rack', () => {
    expect(bruin().q.canBodge).toBe(true);
  });

  it('pulls the bars to the odd tyre\'s side when moving, and runs straight without it', () => {
    const steerAt = (kinds, tyre) => {
      const { q, step } = bruin();
      q.giveBodges(kinds, tyre);
      step(30);
      for (let k = 0; k < 5; k++) {
        q.physics.body.setLinvel({ x: 0, y: 0, z: 8 }, true); // rolling forward (+z) quicker than tyrePullSpeed
        step(1);
      }
      return q.physics.vehicle.wheelSteering(0);
    };
    expect(steerAt([], 2)).toBeCloseTo(0, 4);
    expect(steerAt(['oddTyre'], 2)).toBeCloseTo(P.tyrePull, 3); // rear left: positive is left
    expect(steerAt(['oddTyre'], 3)).toBeCloseTo(-P.tyrePull, 3);
  });

  it('gives a little more drive with the loud exhaust', () => {
    const driveWith = (kinds) => {
      const { q, step } = bruin();
      q.giveBodges(kinds);
      Object.defineProperty(q.drivetrain, 'driveForce', { get: () => 1000, set: () => {}, configurable: true });
      let force = 0;
      const apply = q.physics.applyControls.bind(q.physics);
      q.physics.applyControls = (c) => ((force = c.driveForce), apply(c));
      step(1);
      return force;
    };
    expect(driveWith(['exhaust']) / driveWith([])).toBeCloseTo(1 + P.exhaustDrive, 3);
  });

  it('switches its light bar with 9 and says so, and a quad without one has nothing to switch', () => {
    const { q } = bruin();
    q.input = keys(['Digit9']);
    q.handleFrameInput(1 / 60);
    expect(q.note).toBeFalsy();
    q.giveBodges(BODGE_KINDS, 2);
    q.handleFrameInput(1 / 60);
    expect([q.bodges.barOn, q.note?.text]).toEqual([true, 'Light bar switched on']);
    q.handleFrameInput(1 / 60);
    expect([q.bodges.barOn, q.note?.text]).toEqual([false, 'Light bar switched off']);
  });

  it('names both when 9 switches the spotlamps and the light bar together', () => {
    const { q } = bruin();
    q.giveBodges(BODGE_KINDS, 2);
    q.spotlamps.fit(1);
    q.input = keys(['Digit9']);
    q.handleFrameInput(1 / 60);
    expect([q.spotlamps.on, q.bodges.barOn, q.note?.text]).toEqual([true, true, 'Spotlamps and light bar on']);
  });

  it('lights the bar with the key off and runs the battery down, and with the key on it stays dark', () => {
    const { q } = bruin();
    q.giveBodges(BODGE_KINDS, 2);
    q.bodges.barOn = true;
    q.engine.battery = 0.8;
    for (let k = 0; k < 600; k++) q.updateDash(1 / 60);
    expect(q.bodges.barLevel).toBe(1);
    expect(q.engine.battery).toBeLessThan(0.8 - P.barDrain * 8);
    q.engine.toggleIgnition();
    const before = q.engine.battery;
    for (let k = 0; k < 120; k++) q.updateDash(1 / 60);
    expect(q.bodges.barLevel).toBe(0);
    expect(q.engine.battery).toBeGreaterThan(before - 0.001);
  });

  it('makes its engine louder each frame, and an engine moved out of it leaves the can behind', () => {
    const { q } = bruin();
    q.giveBodges(['exhaust']);
    q.updateDash(1 / 60);
    expect(q.engine.bodgeLoud).toBe(P.exhaustLoud);
    q.giveBodges([]);
    q.updateDash(1 / 60);
    expect(q.engine.bodgeLoud).toBe(0);
  });
});
