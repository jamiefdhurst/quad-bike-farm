import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';

// #258 on a real quad: the FARM300 and the loan quad built as QuadUnit builds them, so these fail if quad.js stops giving its faults their kinds.

let mods;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.js')),
    ...(await import('../src/engine/engineModel.js')),
    ...(await import('../src/vehicle/vehicleParams.js')),
    ...(await import('../src/vehicle/quadSpecs.js')),
    ...(await import('../src/vehicle/fuelSystem.js')),
    ...(await import('../src/vehicle/controls.js')),
    ...(await import('../src/engine/engineParams.js')),
    ...(await import('../src/vehicle/manualDrivetrain.js')),
  };
}, 60000);

function build(id) {
  const { Quad, EngineModel, DEFAULT_VEHICLE_PARAMS, QUAD_SPECS, EXTRA_SPECS, DEFAULT_FUEL_PARAMS, DEFAULT_CONTROLS_PARAMS, DEFAULT_ENGINE_PARAMS, DEFAULT_GEARBOX_PARAMS } = mods;
  const spec = [...QUAD_SPECS, ...EXTRA_SPECS].find((s) => s.id === id);
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  return new Quad({
    scene: new THREE.Scene(), physics, RAPIER, world: { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 }, spawn: { x: 0, y: 0.6, z: 0, yaw: 0 },
    engine: new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 }),
    params: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style,
    reverseStyle: spec.reverseStyle, chokeStyle: spec.chokeStyle, tapStyle: spec.tapStyle, controlsParams: { ...DEFAULT_CONTROLS_PARAMS },
    fuelParams: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel }, ...(spec.manual && { gearbox: { ...DEFAULT_GEARBOX_PARAMS, ...spec.gearbox } }),
  });
}

describe('a real quad only has the faults it has the parts for (#258)', () => {
  it('gives the geared FARM300 no belt, and the injected loan quad no carb or tap but a boot', () => {
    const farm = build('farm300').faults;
    expect([farm.canHave('belt'), farm.canHave('carb'), farm.canHave('clutch'), farm.hasClutch]).toEqual([false, true, true, true]);
    expect(farm.begin('belt')).toBe(false);
    const ursa = build('ursa').faults;
    expect([ursa.canHave('belt'), ursa.canHave('carb'), ursa.canHave('carbGum'), ursa.canHave('tapClog'), ursa.canHave('leak'), ursa.hasBoot]).toEqual([true, false, false, false, true, true]);
  });
});
