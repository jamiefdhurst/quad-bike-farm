import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { PLOVER_WHEELS, PLOVER_RAKE, forkZ, PLOVER_BARS_AT, PLOVER_FORK, PLOVER_FRAME, PLOVER_SEAT, PLOVER_BARS, PLOVER_EXHAUST, PLOVER_CARB, PLOVER_RIDER } from '../src/vehicle/ploverBody.ts';
import { PLOVER_SPEC } from '../src/vehicle/quadSpecs.ts';
import { CHOKE_STYLES, TAP_STYLES } from '../src/vehicle/controls.ts';
import { DASH_STYLES } from '../src/vehicle/dash.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { PLOVER_LAYOUT } from '../src/vehicle/ploverModel.ts';
import { measureModel, proportionErrors, REAL_SIZES, IN_PROPORTION, PROPORTION_TOLERANCE } from '../src/vehicle/detail/realSizes.ts';
import { fenderGeometry } from '../src/vehicle/ploverDetail.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The old bike (#38) as an Ashby Plover 125 after a 1949 Plover: the numbers read off the photos, the parts it must have by name, the
// controls the game poses, and the front end turning about the bars' axis.

describe('the old bike’s numbers', () => {
  it('put the wheels where the physics layout has them, a wheelbase of 1.31 m', () => {
    expect(PLOVER_LAYOUT.wheels.map((w) => w.z)).toEqual([PLOVER_WHEELS.frontZ, PLOVER_WHEELS.rearZ]);
    expect(PLOVER_WHEELS.frontZ - PLOVER_WHEELS.rearZ).toBeCloseTo(1.31, 6);
  });

  it('rake the forks back about 30 degrees, with the axis they turn about crossing the fork’s inside the head tube', () => {
    const deg = Math.atan(PLOVER_RAKE) * (180 / Math.PI);
    expect(deg).toBeGreaterThan(24);
    expect(deg).toBeLessThan(30);
    expect(forkZ(PLOVER_WHEELS.radius)).toBeCloseTo(PLOVER_WHEELS.frontZ, 6);
    // Measured again off the photos (#2340): the fork leans more than was drawn, so the upright axis meets it lower than the bars, half way up the head.
    expect(Math.abs(forkZ((PLOVER_FRAME.head[0] + PLOVER_FRAME.head[1]) / 2 + 0.017) - PLOVER_BARS_AT[2])).toBeLessThan(0.01);
    expect(PLOVER_FORK.gaiter[1]).toBeLessThan(PLOVER_FORK.upperTop); // the stanchion shows above the gaiter
  });

  it('join the frame’s tubes end to end, down to the rear axle', () => {
    const F = PLOVER_FRAME;
    expect(F.top.at(-1)).toEqual(F.seatStay[0]);
    expect(F.seatStay.at(-1)).toEqual(F.cradle.at(-1));
    expect(F.seatStay.at(-1)).toEqual([PLOVER_WHEELS.rearZ, PLOVER_WHEELS.radius]);
    expect(F.downtube.at(-1)).toEqual(F.cradle[0]);
  });

  it('seat the rider at the saddle with the grips narrower than the real bars (about 70 cm across)', () => {
    const top = Math.max(...PLOVER_SEAT.map((s) => s.y1));
    const sat = PLOVER_RIDER.y - PLOVER_RIDER.drop; // the saddle measured is lower than the anchor, which stays, so a rider sits down from it (#2340)
    expect(sat - top).toBeGreaterThan(0.02);
    expect(sat - top).toBeLessThan(0.08);
    expect(PLOVER_RIDER.camera - PLOVER_RIDER.y).toBeCloseTo(0.79, 6);
    const reach = PLOVER_BARS_AT[2] + PLOVER_BARS.grip[2] - PLOVER_RIDER.z;
    expect(reach).toBeGreaterThan(0.45);
    expect(reach).toBeLessThan(0.7);
  });

  it('put the exhaust and the carb on the right (-x) and have the silencer reach back over the rear wheel', () => {
    for (const [x] of PLOVER_EXHAUST.path) expect(x).toBeLessThan(0);
    expect(PLOVER_CARB.x).toBeLessThan(0);
    expect(PLOVER_EXHAUST.can.to[2]).toBeLessThan(PLOVER_WHEELS.rearZ + 0.2);
    expect(PLOVER_EXHAUST.can.r1).toBeGreaterThan(PLOVER_EXHAUST.can.r0); // it tapers up to the back
  });

  it('sweep a fender clear of its wheel: the crown over the tyre, the valance outside its width', () => {
    const g = fenderGeometry({ r: 0.35, width: 0.12, flange: 0.07, from: -42, to: 118 });
    const pos = g.attributes.position;
    let crown = Infinity;
    let valance = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getY(i), pos.getZ(i));
      if (Math.abs(pos.getX(i)) < 0.01) crown = Math.min(crown, r);
      else if (r < PLOVER_WHEELS.radius) valance = Math.min(valance, Math.abs(pos.getX(i))); // the part of the valance that hangs below the tyre's top
    }
    expect(crown).toBeGreaterThan(PLOVER_WHEELS.radius + 0.01);
    expect(valance).toBeGreaterThan(PLOVER_WHEELS.width / 2 + 0.01);
  });
});

describe('the old bike’s spec', () => {
  it('names a dash, a choke on the carb, a tap, an Ashby badge, no starter motor and a kickstart', () => {
    expect(DASH_STYLES).toContain(PLOVER_SPEC.dashStyle);
    expect(CHOKE_STYLES).toContain(PLOVER_SPEC.chokeStyle);
    expect(TAP_STYLES).toContain(PLOVER_SPEC.tapStyle);
    expect(MAKER_FOR.plover).toBe('ashby');
    expect(PLOVER_SPEC.engine.noStarter).toBe(true);
    expect(PLOVER_SPEC.engine.kickStart).toBe(true);
    expect(PLOVER_SPEC.engine.manualTiming).toBe(true);
    expect(PLOVER_SPEC.solo).toBe(true);
    expect(PLOVER_SPEC.gearbox.gears).toBe(3);
  });
});

describe('the old bike’s model', () => {
  let bike;
  const world = (o) => o.getWorldPosition(new THREE.Vector3());
  beforeAll(async () => {
    bike = (await buildAllModels()).find((v) => v.id === 'plover');
  });

  it('has its dirt in every painted and alloy piece, or a piece would draw black', () => { // they take their shade from the points (#2340)
    let painted = 0;
    bike.model.traverse((o) => {
      if (!o.isMesh || !o.material.vertexColors) return;
      painted++;
      expect(o.geometry.attributes.color?.count, o.name).toBe(o.geometry.attributes.position.count);
    });
    expect(painted).toBeGreaterThan(8);
  });

  it('is in proportion to the real bike', () => {
    expect(IN_PROPORTION).toContain('plover');
    const errors = proportionErrors(measureModel(bike.model, bike.layout), REAL_SIZES.plover);
    for (const [k, e] of Object.entries(errors)) expect(Math.abs(e), k).toBeLessThan(PROPORTION_TOLERANCE);
  });

  it('has its parts by name: the controls the game poses, the lamp, the engine in the open and the exhaust', () => {
    const m = bike.model;
    for (const n of ['handlebars', 'gripLeft', 'gripRight', 'riderHands', 'dash', 'podMount', 'chokeLever', 'chokeKnob', 'fuelTap', 'fuelTapBody', 'carb', 'crankcase', 'kickStart', 'advanceLever', 'advanceArm', 'tickler', 'headlight', 'tailLight', 'exhaustTip', 'silencer', 'seat', 'frontFender', 'rearFender', 'tank', 'pegLeft', 'pegRight', 'badge', 'riderAnchor', 'cameraAnchor', 'wheel_fl', 'wheel_rl']) {
      expect(m.getObjectByName(n), n).toBeTruthy();
    }
  });

  it('takes the headlamp’s beam from a lens on the bars and has no pillion', () => {
    let lenses = 0;
    bike.model.traverse((o) => {
      if (o.isMesh && o.material === bike.model.userData.lensMaterial) lenses++;
    });
    expect(lenses).toBe(1);
    expect(bike.model.getObjectByName('pillionAnchor')).toBeFalsy();
    expect(bike.model.userData.bike).toBe(true);
    expect(bike.model.userData.roundPanels).toBe(true);
  });

  it('has the kickstart on the right, the advance lever on the left bar, and the choke out to the right of the carb', () => {
    expect(world(bike.model.getObjectByName('kickStart')).x).toBeLessThan(-0.05);
    expect(world(bike.model.getObjectByName('advanceLever')).x).toBeGreaterThan(0.05);
    expect(world(bike.model.getObjectByName('chokeLever')).x).toBeLessThan(world(bike.model.getObjectByName('carb')).x - 0.05);
    expect(world(bike.model.getObjectByName('tickler')).y).toBeGreaterThan(world(bike.model.getObjectByName('carb')).y);
  });

  it('turns the whole front end about the bars’ axis', () => {
    expect(bike.model.userData.steerPivotZ).toBe(PLOVER_BARS_AT[2]);
    expect(bike.model.getObjectByName('handlebars').position.toArray()).toEqual(PLOVER_BARS_AT);
  });

  it('keeps mud and dust from burying the tank’s cream and its badge', () => {
    const flat = []; bike.model.traverse((o) => { if (o.name === 'tankPanel' || o.name === 'badge') flat.push(o.userData.wearNookMax); });
    expect(flat).toEqual([0.12, 0.12, 0.12, 0.12]);
  });

  it('has no piece turned inside out, its faces one way and its light the other', () => {
    const wrong = [];
    bike.model.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.normal) return;
      const { index, attributes: { position, normal } } = o.geometry;
      const at = (a, k) => new THREE.Vector3().fromBufferAttribute(a, index ? index.getX(k) : k);
      let bad = 0;
      for (let k = 0; k < (index ? index.count : position.count); k += 3) {
        const [a, b, c] = [0, 1, 2].map((i) => at(position, k + i));
        const face = b.sub(a).cross(c.sub(a)).normalize();
        if (face.dot([0, 1, 2].reduce((s, i) => s.add(at(normal, k + i)), new THREE.Vector3()).normalize()) < -0.2) bad++;
      }
      if (bad > 8) wrong.push(`${o.name || o.parent.name}: ${bad}`); // (a few slivers where a tube is pinched shut are every model's)
    });
    expect(wrong).toEqual([]);
  });
});
