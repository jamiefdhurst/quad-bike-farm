import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { FRONT, LAMP, NOSE_LOW, URSA } from '../src/vehicle/ursaDeck.ts';
import { QUAD_SPECS, EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { BODY_STYLES } from '../src/vehicle/quadModel.ts';
import { CHOKE_STYLES, TAP_STYLES } from '../src/vehicle/controls.ts';
import { DASH_STYLES } from '../src/vehicle/dash.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { measureModel, proportionErrors, REAL_SIZES, IN_PROPORTION, OUT_ON_PURPOSE } from '../src/vehicle/detail/realSizes.ts';
import { spitPropensity } from '../src/engine/spitBack.ts';
import { CarbIcing } from '../src/vehicle/carbIcing.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The loan quad as the Tamura Ursa 450 (TODO 96): its own body, bars and dials since it was built from photos (#2337), no choke (it is fuel injected), and nothing worn.

describe('the loan quad’s numbers', () => {
  it('put the lamps inside the mudguards’ edges, deep in the paint round them', () => {
    const nose = FRONT[FRONT.length - 1];
    expect(LAMP.x + LAMP.r, 'the lamp ends inside the mudguard').toBeLessThan(URSA.half - 0.08);
    expect(LAMP.r).toBeGreaterThan(0.03);
    expect(LAMP.z, 'behind the front of the nose').toBeLessThan(Math.max(...NOSE_LOW.map(([, , z]) => z)) - 0.05);
    expect(LAMP.y, 'under its front edge').toBeLessThan(Math.min(...nose.slice(0, 4).map(([, y]) => y)));
  });
});

describe('the loan quad’s spec', () => {
  const loan = EXTRA_SPECS.find((s) => s.id === 'ursa');

  it('is a Ursa-bodied, fuel injected quad with no choke, a lights switch and a Tamura badge', () => {
    expect(BODY_STYLES).toContain(loan.style);
    expect(loan.style).toBe('ursa');
    expect(DASH_STYLES).toContain(loan.dashStyle);
    expect(CHOKE_STYLES).toContain(loan.chokeStyle);
    expect(TAP_STYLES).toContain(loan.tapStyle);
    expect(loan.chokeStyle).toBe('none');
    expect(loan.engine.injected).toBe(true);
    expect(loan.engine.coldIdleRpm).toBeGreaterThan(0);
    expect(MAKER_FOR.ursa).toBe('tamura');
    expect(loan.bodyWear).toBe(0);
    expect(QUAD_SPECS.find((s) => s.id === 'bruin').style).toBe('bruin'); // and the blue keeps its own
  });
});

describe('the loan quad has no carb for the carb’s troubles', () => {
  const loan = EXTRA_SPECS.find((s) => s.id === 'ursa');

  it('has no fuel tap, so the dripping float and the sediment bowl cannot happen either', () => {
    expect(loan.fuel.noTap).toBe(true);
    expect(loan.fuel.startTap).toBe('on');
    expect(loan.tapStyle).toBe('none');
  });

  it('never spits back through a carb, however lean and cold, and a carb ice that is switched off never builds', () => {
    const p = { injected: true, spitBase: 0.8, spitLeanFrom: 0.1, spitLeanFull: 0.5, spitColdBelow: 0.5 };
    expect(spitPropensity({ lean: 1, temperature: 0 }, p)).toBe(0);
    expect(spitPropensity({ lean: 1, temperature: 0 }, { ...p, injected: false })).toBeGreaterThan(0.5);
    const ice = new CarbIcing(undefined, false);
    for (let i = 0; i < 600; i++) ice.update(0.1, { throttle: 0.4, temperature: 4, damp: 1, running: true, warm: 0 });
    expect(ice.ice).toBe(0);
  });
});

describe('the loan quad’s model', () => {
  let loan;
  beforeAll(async () => {
    loan = (await buildAllModels()).find((v) => v.id === 'ursa');
  });

  it('has no choke lever anywhere, and keeps the lights rocker, the thumb throttle and the pod', () => {
    const m = loan.model;
    expect(m.getObjectByName('chokeLever')).toBeFalsy();
    expect(m.getObjectByName('fuelTap')).toBeFalsy();
    expect(m.getObjectByName('fuelTapBody')).toBeFalsy();
    for (const n of ['lightsRocker', 'thumbThrottle', 'controlPod', 'stopRocker', 'startButton', 'handlebars', 'dash', 'frontPanel', 'rearPanel', 'headlightLeft', 'headlightRight', 'exhaustTip', 'tankDecal', 'dealerDecal', 'tailLamp']) {
      expect(m.getObjectByName(n), n).toBeTruthy();
    }
  });

  it('has four painted mudguards, a black bumper under its nose, and black rims', () => {
    const m = loan.model;
    const dark = (o) => Math.max(o.material.color.r, o.material.color.g, o.material.color.b) < 0.2;
    for (const tag of ['fl', 'fr', 'rl', 'rr']) {
      expect(m.getObjectByName(`flare_${tag}`), tag).toBeTruthy();
      expect(dark(m.getObjectByName(`flare_${tag}`)), tag).toBe(false);
    }
    expect(dark(m.getObjectByName('bumper'))).toBe(true);
    const rims = [];
    m.getObjectByName('wheel_fl').traverse((o) => { if (o.isMesh && o.material.metalness < 0.9 && dark(o)) rims.push(o); });
    expect(rims.length).toBeGreaterThan(0);
  });

  it('is in proportion to the real one on every measure', () => {
    expect(IN_PROPORTION).toContain('ursa');
    const errors = proportionErrors(measureModel(loan.model, loan.layout), REAL_SIZES.ursa);
    for (const [k, e] of Object.entries(errors)) expect(Math.abs(e), k).toBeLessThan(OUT_ON_PURPOSE.ursa[k] ?? 0.08); // its width and track, as published since #2337: its wheels stay where its handling has them
  });

  it('keeps the rack and mug anchors at their fixed heights', () => {
    const at = (n) => loan.model.getObjectByName(n).getWorldPosition(new THREE.Vector3());
    expect(at('rackAnchor').y).toBeCloseTo(0.84, 3);
    expect(at('mugAnchor').y).toBeCloseTo(0.935, 3);
  });
});
