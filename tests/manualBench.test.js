import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { chances } from '../src/core/random.ts';

// The workshop manual (#221) against the bench: every quad built as QuadUnit builds it (as tests/faultKindsQuad.test.js does), and every job
// the bench's own jobAvailable would offer on it has a page in its chapter, so with the steps on the card off there is always somewhere to
// read them, and a page for nothing the bench never offers it. The fitments (spotlamps, snorkel, snow blade) hang on the real models and
// are left to manual.test.js.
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
    ...(await import('../src/vehicle/manualDrivetrain.ts')),
    ...(await import('../src/workshop/benchJobs.ts')),
    ...(await import('../src/workshop/manual.ts')),
  };
}, 60000);

function build(spec) {
  const { Quad, EngineModel, DEFAULT_VEHICLE_PARAMS, DEFAULT_FUEL_PARAMS, DEFAULT_CONTROLS_PARAMS, DEFAULT_ENGINE_PARAMS, DEFAULT_GEARBOX_PARAMS } = mods;
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  return new Quad({
    luck: chances(1, 'test'), scene: new THREE.Scene(), physics, RAPIER, world: { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 }, spawn: { x: 0, y: 0.6, z: 0, yaw: 0 },
    engine: new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 }),
    params: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style,
    reverseStyle: spec.reverseStyle, chokeStyle: spec.chokeStyle, tapStyle: spec.tapStyle, controlsParams: { ...DEFAULT_CONTROLS_PARAMS },
    fuelParams: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel }, chainDrive: !!spec.chainDrive, ...(spec.manual && { gearbox: { ...DEFAULT_GEARBOX_PARAMS, ...spec.gearbox } }),
  });
}

const FITMENTS = ['spotlamps', 'snorkel', 'snowBlade', 'snowBladeOff', 'electrics'];

describe("the workshop manual has a page for every job the bench offers a quad, and none it doesn't", () => {
  it('matches the bench on every quad', () => {
    const { QUAD_SPECS, EXTRA_SPECS, JOB_KINDS, jobAvailable, DEFAULT_BENCH_PARAMS, factsOf, hasPage } = mods;
    for (const spec of [...QUAD_SPECS, ...EXTRA_SPECS]) {
      const q = build(spec);
      const f = factsOf(spec);
      for (const kind of JOB_KINDS.filter((k) => !FITMENTS.includes(k) && k !== 'topEnd' && k !== 'newTyres' && k !== 'plasticTie')) {
        const bench = jobAvailable(kind, q.engine, DEFAULT_BENCH_PARAMS, q.faults.hasChain, q.faults.hasValves, q.faults.hasClutch, null, null, null, null, q.faults.canHave('belt'));
        expect(hasPage(kind, f), `${spec.id} ${kind}: the bench ${bench ? 'offers it' : 'never offers it'}`).toBe(bench);
      }
    }
  });

  it('gives the rusty quad a chapter of its own from its donor, with the barn find\'s pages, which no ordinary quad has', () => {
    const { QUAD_SPECS, bookChapters, ManualBook } = mods;
    const donor = QUAD_SPECS[0];
    const rusty = { ...donor, id: 'rusty', name: 'Rusty quad' };
    const chapters = bookChapters(QUAD_SPECS, rusty);
    expect(chapters[0]).toMatchObject({ id: 'rusty', name: `${donor.name}, the barn find` });
    const book = new ManualBook(chapters);
    for (const kind of ['tarp', 'fuel', 'brake', 'pull', 'plug']) expect(book.openAt('rusty', kind), kind).toBe(true);
    for (const c of chapters.slice(1)) for (const kind of ['tarp', 'pull']) expect(c.pages.some((p) => p.kind === kind), `${c.id} ${kind}`).toBe(false);
  });
});
