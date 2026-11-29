import { describe, it, expect, beforeAll } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics, QUAD_LAYOUT, quadLayout, SHARED_WHEELS } from '../src/vehicle/quadPhysics.js';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.js';
import { QUAD_SPECS, EXTRA_SPECS } from '../src/vehicle/quadSpecs.js';
import { HORNET_WHEELS } from '../src/vehicle/hornetBody.js';
import { RACER_WHEELS } from '../src/vehicle/racerBody.js';
import { REAL_SIZES, realWheels } from '../src/vehicle/detail/realSizes.js';
import { buildAllModels } from './helpers/vehicleModels.js';

// A quad's own wheel layout (#235): the Hornet and the Adder on their real ones' track and tyres, every other quad on the shared layout.

// Settles a quad on flat ground for two seconds and gives where its chassis rests.
function restHeight(layout) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setFriction(1));
  const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: 0, y: 0.5, z: 0, yaw: 0 }, 1, layout);
  phys.applyParams();
  for (let k = 0; k < 120; k++) {
    phys.applyControls({ driveForce: 0, brake: 1, steer: 0, dt: 1 / 60 });
    phys.update(1 / 60);
    world.step();
  }
  return phys.body.translation().y;
}

describe('a quad’s own wheel layout', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it('is the shared layout when a quad names none', () => {
    const shared = quadLayout();
    expect(shared.wheels.map(({ name, x, z, front }) => ({ name, x, z, front }))).toEqual(QUAD_LAYOUT.wheels.map(({ name, x, z, front }) => ({ name, x, z, front })));
    expect(shared.wheels.every((w) => w.y === QUAD_LAYOUT.topY && w.radius === DEFAULT_VEHICLE_PARAMS.wheelRadius)).toBe(true);
    expect(shared.chassis).toEqual(QUAD_LAYOUT.chassis);
    const own = [...QUAD_SPECS, ...EXTRA_SPECS].filter((s) => s.wheels).map((s) => s.id);
    expect(own.sort()).toEqual(['adder', 'hornet']);
  });

  it('puts the Hornet and the Adder on their real ones’ track and tyres', () => {
    for (const [id, w] of [['hornet', HORNET_WHEELS], ['adder', RACER_WHEELS]]) {
      const real = REAL_SIZES[id];
      const layout = quadLayout(w);
      expect(w).toMatchObject(realWheels(real));
      const xs = layout.wheels.map((v) => v.x);
      expect((Math.max(...xs) - Math.min(...xs)) / 1.24, id).toBeCloseTo(real.track / real.wheelbase, 2);
      expect(layout.wheels.every((v) => Math.abs((2 * v.radius) / 1.24 - real.tyre / real.wheelbase) < 0.005), id).toBe(true);
      expect(layout.chassis.hx, id).toBeCloseTo(QUAD_LAYOUT.chassis.hx - (SHARED_WHEELS.x - w.x), 6); // the bodywork box narrows with the track
    }
  });

  it('rides the body at the shared height on the smaller tyres, so the seat, grips and pegs stay where they were', () => {
    const shared = restHeight(QUAD_LAYOUT);
    for (const w of [HORNET_WHEELS, RACER_WHEELS]) expect(Math.abs(restHeight(quadLayout(w)) - shared)).toBeLessThan(0.005);
  });

  it('keeps the girls’ feet clear of the narrower tyres', async () => {
    const models = await buildAllModels();
    for (const id of ['hornet', 'adder']) {
      const { model, layout, spec } = models.find((m) => m.id === id);
      for (const name of ['pegLeft', 'pegRight']) {
        const p = model.getObjectByName(name).position;
        for (const w of layout.wheels) {
          const width = w.front ? spec.wheels.front : spec.wheels.rear;
          const clearZ = Math.abs(p.z - w.z) - w.radius; // in front of or behind the tyre
          const clearX = Math.abs(w.x) - width / 2 - Math.abs(p.x); // or inboard of it
          expect(Math.max(clearZ, clearX), `${id} ${name} by ${w.name}`).toBeGreaterThan(0.2); // room for a boot on the peg
        }
      }
    }
  }, 60000);
});
