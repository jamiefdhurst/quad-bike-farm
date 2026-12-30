import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { HORNET_VBARS, HORNET_FOOTREST, HORNET_BUMPER, HORNET_CARB, HORNET_LAMP, HORNET_TAP, HORNET_THROTTLE, barAt, hornetCross, TYRE_OUTER, HORNET_WHEELS } from '../src/vehicle/hornetBody.ts';
import { WHEELS } from '../src/vehicle/quadPhysics.ts';
import { HORNET_BAY } from '../src/vehicle/hornetChassis.ts';
import { hornetBarAt } from '../src/vehicle/hornetBars.ts';
import { WING } from '../src/vehicle/hornetDeck.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { BODY_STYLES } from '../src/vehicle/quadModel.ts';
import { CHOKE_STYLES, TAP_STYLES, chokeReach } from '../src/vehicle/controls.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { measureModel, proportionErrors, REAL_SIZES, realWheels } from '../src/vehicle/detail/realSizes.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The yellow quad as a Hornet-style sport quad (TODO 91, and built again from photos in #2334): plastics inside the tyres' edges, an open
// engine bay with the choke plunger and the fuel tap at the side of the carb, and a key-only dash. What was once checked on the numbers its old
// plastics and exhaust were swept from is checked on the model itself.

describe('the Hornet body numbers', () => {
  it('are its own real one’s track and tyres on the shared wheelbase, and the spec carries them to the physics (#235)', () => {
    expect(HORNET_WHEELS).toMatchObject(realWheels(REAL_SIZES.hornet));
    expect(HORNET_WHEELS.zFront).toBe(WHEELS[0].z);
    expect(HORNET_WHEELS.zRear).toBe(WHEELS[2].z);
    expect(QUAD_SPECS.find((s) => s.id === 'hornet').wheels).toBe(HORNET_WHEELS);
  });

  it('puts the kids’ quad’s footrests on the lower frame rail and the Adder’s bumper’s ends on the cradle', () => {
    expect(HORNET_FOOTREST.x0).toBe(HORNET_FOOTREST.rail.x);
    expect(Math.abs(HORNET_FOOTREST.y - HORNET_FOOTREST.rail.y)).toBeLessThan(0.03);
    // the pegs' fixed point (x 0.29, z -0.06) is on the plate
    expect(HORNET_FOOTREST.x0).toBeLessThan(0.29);
    expect(HORNET_FOOTREST.x1).toBeGreaterThan(0.29);
    expect(HORNET_FOOTREST.z0).toBeLessThan(-0.06);
    expect(HORNET_FOOTREST.z1).toBeGreaterThan(-0.06);
    expect(HORNET_BUMPER.rail).toEqual({ x: 0.19, y: 0.36, z: 0.92 }); // buildFrame's lower rail corner
  });

  it('runs the kids’ quad’s throttle cable from the column to its carb’s cap', () => {
    const end = HORNET_THROTTLE.at(-1);
    expect(end[0]).toBe(HORNET_CARB.x);
    expect(end[2]).toBe(HORNET_CARB.z);
    expect(end[1]).toBeGreaterThan(HORNET_CARB.capY);
    expect(HORNET_THROTTLE[0][0]).toBeLessThan(0); // down the right of the tank
  });

  it('puts the kids’ quad’s choke plunger on its carb’s left and the tap on the left too', () => {
    expect(HORNET_CARB.plunger.x).toBeGreaterThan(HORNET_CARB.r);
    expect(HORNET_TAP.pos[0]).toBeGreaterThan(0);
  });
});

describe('the V bars the Adder and the kids’ quad wear', () => {
  const V = HORNET_VBARS;

  it('run level across the middle then rise steeply (over 40 degrees) to the grips’ fixed point, which does not move', () => {
    expect(V.grip).toEqual([0.318, 0.0675, -0.042]);
    expect(barAt(0).y).toBe(V.centreY);
    expect(barAt(V.run).y).toBe(V.centreY);
    expect(barAt(V.grip[0]).y).toBeCloseTo(V.grip[1], 6);
    const rise = Math.atan2(V.grip[1] - V.centreY, V.grip[0] - V.run);
    expect(rise).toBeGreaterThan((40 * Math.PI) / 180);
  });

  it('join the arms with a level crossbar that is no higher than the arms’ own rise, and put the perch outboard of it', () => {
    const c = hornetCross();
    expect(c.y).toBeLessThan(V.grip[1]); // no hoop over the V
    expect(c.y).toBeGreaterThan(V.centreY);
    expect(V.perchX).toBeGreaterThan(V.crossX + 0.02);
    expect(V.perchX).toBeLessThan(V.grip[0]);
  });

  it('keep the Adder’s lamp straight on the bars’ middle, in front of the clamp, low and close', () => {
    expect(HORNET_LAMP.z - HORNET_LAMP.d / 2).toBeLessThan(0.02);
    expect(HORNET_LAMP.z - HORNET_LAMP.d / 2).toBeGreaterThan(-0.02);
    expect(HORNET_LAMP.y + HORNET_LAMP.h / 2).toBeLessThan(0.05); // no higher than the arms at the grips, so it never stands up out of the bars
  });
});

describe('the yellow quad’s spec', () => {
  const yellow = QUAD_SPECS.find((s) => s.id === 'hornet');

  it('names a body style, a choke and a tap that exist, with a Tamura badge', () => {
    expect(BODY_STYLES).toContain(yellow.style);
    expect(yellow.style).toBe('hornet');
    expect(CHOKE_STYLES).toContain(yellow.chokeStyle);
    expect(TAP_STYLES).toContain(yellow.tapStyle);
    expect(MAKER_FOR.hornet).toBe('tamura');
  });

  it('has its choke on the carb: reached only all but stopped, and it takes a hand off the bars', () => {
    expect(yellow.chokeStyle).toBe('plunger');
    expect(chokeReach('plunger', 0.2).ok).toBe(true);
    expect(chokeReach('plunger', 0.2).steer).toBeLessThan(1);
    expect(chokeReach('plunger', 5).ok).toBe(false);
  });

  it('has a plain on / off lights switch on P, and its pull-start is on O now (P is the lights on every other vehicle)', async () => {
    expect(yellow.barLights).toBe('switch');
    const { RADIAL_ITEMS } = await import('../src/input/gamepad.ts');
    expect(RADIAL_ITEMS.find((i) => i.label === 'Pull-start').key).toBe('KeyO');
    expect(RADIAL_ITEMS.find((i) => i.label === 'Lights').key).toBe('KeyP');
  });

});

describe('the yellow quad’s model', () => {
  let yellow;
  const world = (o) => o.getWorldPosition(new THREE.Vector3());
  beforeAll(async () => {
    yellow = (await buildAllModels()).find((v) => v.id === 'hornet');
  });

  it('has the parts the game looks for and the new ones by name', () => {
    for (const n of ['chokeLever', 'chokeKnob', 'fuelTap', 'fuelTapBody', 'carb', 'intakeBoot', 'airbox', 'fuelHose', 'throttleCable', 'throttleCableLower', 'headlight', 'nose', 'tail', 'footPlate', 'pegLeft', 'pegRight', 'seat', 'pillionSeat', 'decals']) {
      expect(yellow.model.getObjectByName(n), n).toBeTruthy();
    }
  });

  it('has the lamp straight on the handlebars, the key in a small pod on the clamp block (no stalk), a level crossbar and a cable each side', () => {
    const bars = yellow.model.getObjectByName('handlebars');
    expect(bars.getObjectByName('headlight'), 'the headlight steers with the bars').toBeTruthy();
    expect(yellow.model.getObjectByName('nose').getObjectByName('headlight')).toBeFalsy();
    for (const n of ['headlightHousing', 'lampMount', 'clampBlock', 'crossbar', 'brakeCable', 'throttleCable']) expect(bars.getObjectByName(n), n).toBeTruthy();
    expect(bars.getObjectByName('barPad'), 'the pad round the crossbar, as the photos have it').toBeTruthy();
    expect(yellow.model.getObjectByName('brakeCableLower')).toBeTruthy();
    bars.updateMatrixWorld(true);
    const box = (n) => new THREE.Box3().setFromObject(bars.getObjectByName(n));
    // the key's housing sits on the clamp block: they overlap or touch, and the housing is nowhere near 10 cm above it
    const dash = new THREE.Box3().setFromObject(bars.getObjectByName('dash'));
    expect(box('clampBlock').expandByScalar(0.004).intersectsBox(dash), 'the key pod meets the clamp block').toBe(true);
    expect(dash.max.y - box('clampBlock').max.y).toBeLessThan(0.045);
    // the crossbar is level, no higher than the grips, and the lamp is on the clamp's mount
    const cross = box('crossbar');
    expect(cross.max.y - cross.min.y).toBeLessThan(0.03);
    expect(cross.max.y - bars.position.y, 'the crossbar is no higher than the grips').toBeLessThan(0.0675);
    expect(box('lampMount').expandByScalar(0.004).intersectsBox(box('headlightHousing'))).toBe(true);
    expect(box('lampMount').expandByScalar(0.004).intersectsBox(box('clampBlock'))).toBe(true);
  });

  it('has a lights rocker on the left bar that a plain switch can pose, with no stop rocker or start button', async () => {
    const rocker = yellow.model.getObjectByName('lightsRocker');
    expect(rocker).toBeTruthy();
    expect(yellow.model.getObjectByName('stopRocker')).toBeFalsy();
    const { poseBarPod, POD } = await import('../src/vehicle/farm300Controls.ts');
    poseBarPod(yellow.model, { lights: 'off' });
    expect(rocker.rotation.x).toBeCloseTo(-POD.rock, 6);
    poseBarPod(yellow.model, { lights: 'low' });
    expect(rocker.rotation.x).toBeCloseTo(POD.rock, 6);
    expect(rocker.position.x).toBeGreaterThan(0); // on the left
    // against the left grip, round the bar, where the photos have it and a thumb finds it
    const housing = new THREE.Box3().setFromObject(yellow.model.getObjectByName('lightsSwitchHousing'));
    expect(housing.clone().expandByScalar(0.004).intersectsBox(new THREE.Box3().setFromObject(yellow.model.getObjectByName('gripLeft')))).toBe(true);
    expect(housing.containsPoint(world(yellow.model.getObjectByName('handlebars')).add(new THREE.Vector3(0.298, hornetBarAt(0.298).y, hornetBarAt(0.298).z)))).toBe(true);
  });

  it('has a thumb throttle on the right whose paddle moves with the throttle, in a housing that is the right lever’s perch', async () => {
    const paddle = yellow.model.getObjectByName('thumbThrottle');
    expect(paddle).toBeTruthy();
    expect(yellow.model.getObjectByName('thumbHousing').position.x).toBeLessThan(0);
    const { poseThumbThrottle } = await import('../src/vehicle/farm300Controls.ts');
    poseThumbThrottle(yellow.model, 0);
    const rest = paddle.rotation.x;
    poseThumbThrottle(yellow.model, 1);
    expect(paddle.rotation.x).toBeGreaterThan(rest + 0.3);
    poseThumbThrottle(yellow.model, 0);
  });

  it('has no number plate: the old sport nose’s round plate and its backing are gone', () => {
    yellow.model.traverse((o) => {
      if (o.isMesh && o.geometry.type === 'CircleGeometry') expect(o.geometry.parameters.radius, 'a plate-sized disc').not.toBeCloseTo(0.11, 2);
    });
  });

  it('keeps the wheels the widest thing: no fender reaches the tyre’s outer edge', () => {
    for (const [tag, outer] of [['fl', TYRE_OUTER.front], ['fr', TYRE_OUTER.front], ['rl', TYRE_OUTER.rear], ['rr', TYRE_OUTER.rear]]) {
      const box = new THREE.Box3().setFromObject(yellow.model.getObjectByName(`fender_${tag}`));
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), tag).toBeLessThan(outer);
    }
  });

  it('has the choke knob on the carb’s left, pulling out along x, and the tap beside it', () => {
    const lever = yellow.model.getObjectByName('chokeLever');
    const carb = world(yellow.model.getObjectByName('carb'));
    const at = world(lever);
    expect(at.x).toBeGreaterThan(carb.x + HORNET_BAY.r);
    expect(Math.abs(at.y - carb.y)).toBeLessThan(0.03);
    expect(Math.abs(at.z - carb.z)).toBeLessThan(0.05);
    expect(lever.userData.baseY).toBe(0);
    // the game pulls it by moving its y down (quad.js): that must go outwards
    const before = world(lever).x;
    lever.position.y = -0.045;
    lever.parent.updateMatrixWorld(true);
    expect(world(lever).x).toBeGreaterThan(before + 0.04);
    lever.position.y = 0;
    const tap = world(yellow.model.getObjectByName('fuelTap'));
    expect(tap.x).toBeGreaterThan(0.1);
    expect(Math.hypot(tap.x - carb.x, tap.z - carb.z)).toBeLessThan(0.3);
  });

  it('has the tap on its plate under the tank’s lower edge, not floating', () => {
    const tank = new THREE.Box3().setFromObject(yellow.model.getObjectByName('tank'));
    const body = new THREE.Box3().setFromObject(yellow.model.getObjectByName('fuelTapBody'));
    expect(body.intersectsBox(tank)).toBe(true);
  });

  it('keeps every fender surface clear of the tyre under it: no wheel pokes through a wing (4 cm to spare for the tread and a little travel)', () => {
    const at = new THREE.Vector3();
    for (const [names, z0, wide] of [[['fender_fl', 'fender_fr'], HORNET_WHEELS.zFront, HORNET_WHEELS.front], [['fender_rl', 'fender_rr'], HORNET_WHEELS.zRear, HORNET_WHEELS.rear]]) for (const name of names) {
      const mesh = yellow.model.getObjectByName(name);
      const p = mesh.geometry.attributes.position;
      let min = Infinity;
      for (let i = 0; i < p.count; i++) {
        at.fromBufferAttribute(p, i);
        if (Math.abs(Math.abs(at.x) - HORNET_WHEELS.x) > wide / 2) continue;
        min = Math.min(min, Math.hypot(at.y - 0.3, at.z - z0) - HORNET_WHEELS.radius);
      }
      expect(min, `${name} clearance over its tyre`).toBeGreaterThan(0.03);
    }
  });

  it('leaves the engine bay open between the fenders, a long gap that the carb sits inside', () => {
    const box = (n) => new THREE.Box3().setFromObject(yellow.model.getObjectByName(n));
    const [front, rear, carb] = ['fender_fl', 'fender_rl', 'carb'].map(box);
    expect(front.min.z - rear.max.z).toBeGreaterThan(0.4);
    expect(carb.min.z).toBeGreaterThan(rear.max.z);
    expect(carb.max.z).toBeLessThan(front.min.z);
  });

  it('runs its exhaust under the wing and stops the can inside it and short of the tail’s bar', () => {
    const can = new THREE.Box3().setFromObject(yellow.model.getObjectByName('silencer'));
    const wing = WING.filter((row) => row[2][2] > can.min.z - 0.05 && row[2][2] < can.max.z);
    expect(can.max.y).toBeLessThan(Math.min(...wing.map((row) => row[2][1])));
    expect(-can.min.x).toBeLessThan(TYRE_OUTER.rear - HORNET_WHEELS.rear);
    expect(can.min.z).toBeGreaterThan(new THREE.Box3().setFromObject(yellow.model.getObjectByName('grabBar')).min.z + 0.1);
  });

  it('is within 8% of the real Hornet’s length and height, and the tyre', () => {
    const e = proportionErrors(measureModel(yellow.model, yellow.layout), REAL_SIZES.hornet);
    for (const k of ['length', 'height', 'tyre']) expect(Math.abs(e[k]), k).toBeLessThan(0.08);
  });
});
