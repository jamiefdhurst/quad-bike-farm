import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { JUNIOR_TYRES, JUNIOR_TYRE_OUTER, JUNIOR_WHEELS } from '../src/vehicle/juniorBody.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { BODY_STYLES } from '../src/vehicle/quadModel.ts';
import { CHOKE_STYLES, TAP_STYLES } from '../src/vehicle/controls.ts';
import { DASH_STYLES } from '../src/vehicle/dash.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The kids' quad as the Viper Asp 50 (TODO 93, and built again from photos in #2336): pink plastics, a scooped blue seat, the engine in the open with
// the choke on the carb, a thumb throttle, a key on the clamp, stickers and no lights. What was once checked on the numbers its old plastics and
// exhaust were swept from is checked on the model itself; where each part is, is in tests/juniorShape.test.js.

describe('the kids’ quad’s spec', () => {
  const kids = EXTRA_SPECS.find((s) => s.id === 'asp');

  it('names its own body style and dash, the choke on the carb, the tap by it, no lamps, a Viper badge and a faded pink', () => {
    expect(BODY_STYLES).toContain(kids.style);
    expect(kids.style).toBe('junior');
    expect(DASH_STYLES).toContain(kids.dashStyle);
    expect(CHOKE_STYLES).toContain(kids.chokeStyle);
    expect(TAP_STYLES).toContain(kids.tapStyle);
    expect(kids.chokeStyle).toBe('plunger');
    expect(kids.noHeadlight).toBe(true);
    expect(kids.barLights).toBeFalsy();
    expect(MAKER_FOR.asp).toBe('viper');
    expect(kids.bodyWear).toBeGreaterThan(0.55);
    expect(kids.scale).toBe(0.65);
    expect(kids.solo).toBe(true);
  });
});

describe('the kids’ quad’s model', () => {
  let kids;
  const world = (o) => o.getWorldPosition(new THREE.Vector3());
  beforeAll(async () => {
    kids = (await buildAllModels()).find((v) => v.id === 'asp');
  });

  it('has its parts by name and none for lights: no lamp, no lights rocker, no pod', () => {
    const m = kids.model;
    for (const n of ['frontBody', 'tail', 'mudFlap', 'seat', 'carb', 'chokeLever', 'chokeKnob', 'fuelTap', 'fuelTapBody', 'thumbThrottle', 'thumbHousing', 'crossbar', 'clampBlock', 'dash', 'barPad', 'decals', 'pegLeft', 'pegRight', 'brakeCable', 'throttleCable']) {
      expect(m.getObjectByName(n), n).toBeTruthy();
    }
    for (const n of ['headlight', 'headlightHousing', 'lampMount', 'lightsRocker', 'stopRocker', 'pillionSeat', 'grabStrap']) expect(m.getObjectByName(n), `no ${n}`).toBeFalsy();
  });

  it('has no number plate and no lamp anywhere (nothing that takes the headlamp lens’s material)', () => {
    kids.model.traverse((o) => {
      if (o.isMesh && o.geometry.type === 'CircleGeometry') expect(o.geometry.parameters.radius).not.toBeCloseTo(0.11, 2);
      if (o.isMesh && o.material === kids.model.userData.lensMaterial) throw new Error(`a lamp lens: ${o.name}`);
    });
  });

  it('keeps every mudguard clear of the tyre under it with fatter tyres than the other sport quads', () => {
    // (2 cm to spare: the real one has no springs and its mudguards sit close, and the game's tyres are 4% bigger than its own)
    expect(JUNIOR_TYRES.front).toBeGreaterThan(0.22);
    const at = new THREE.Vector3();
    for (const [names, z0, wide] of [[['fender_fl', 'fender_fr'], JUNIOR_WHEELS.zFront, JUNIOR_TYRES.front], [['fender_rl', 'fender_rr'], JUNIOR_WHEELS.zRear, JUNIOR_TYRES.rear]]) for (const name of names) {
      const p = kids.model.getObjectByName(name).geometry.attributes.position;
      let min = Infinity;
      for (let i = 0; i < p.count; i++) {
        at.fromBufferAttribute(p, i);
        if (at.y > 0.3 && Math.abs(Math.abs(at.x) - JUNIOR_WHEELS.x) < wide / 2) min = Math.min(min, Math.hypot(at.y - 0.3, at.z - z0) - JUNIOR_WHEELS.radius);
      }
      expect(min, `${name} clearance over its tyre`).toBeGreaterThan(0.02);
    }
  });

  it('keeps the silencer small, under the seat between the back mudguards, and nothing of the seat under the hips higher than their anchor', () => {
    const box = (n) => new THREE.Box3().setFromObject(kids.model.getObjectByName(n));
    const can = box('silencer');
    expect(can.max.z - can.min.z).toBeLessThan(0.31);
    expect(can.max.y).toBeLessThan(box('seat').min.y + 0.01);
    expect(can.max.x).toBeLessThan(JUNIOR_TYRE_OUTER.rear - JUNIOR_TYRES.rear);
    const anchor = kids.model.getObjectByName('riderAnchor');
    expect(anchor.position.y).toBe(0.9);
    const p = kids.model.getObjectByName('seat').geometry.attributes.position;
    let top = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) + 0.18) < 0.1) top = Math.max(top, p.getY(i));
    expect(top).toBeLessThan(0.9);
    expect(0.9 - anchor.userData.perch.drop / 0.65 - top, 'the hips come down to it').toBeLessThan(0.06);
  });

  it('keeps the fenders inside the tyres’ outer edges, and the seat blue and faded', () => {
    for (const [tag, outer] of [['fl', JUNIOR_TYRE_OUTER.front], ['fr', JUNIOR_TYRE_OUTER.front], ['rl', JUNIOR_TYRE_OUTER.rear], ['rr', JUNIOR_TYRE_OUTER.rear]]) {
      const box = new THREE.Box3().setFromObject(kids.model.getObjectByName(`fender_${tag}`));
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), tag).toBeLessThan(outer);
    }
    const c = kids.model.userData.seatMaterial.color;
    expect(c.b).toBeGreaterThan(c.r); // blue
    expect(Math.max(c.r, c.g, c.b)).toBeLessThan(0.8);
  });

  it('has the choke knob on the carb’s left, pulling out along x, and the key’s housing on the clamp block', () => {
    const lever = kids.model.getObjectByName('chokeLever');
    const carb = world(kids.model.getObjectByName('carb'));
    expect(world(lever).x).toBeGreaterThan(carb.x + 0.03);
    const before = world(lever).x;
    lever.position.y = -lever.userData.travel;
    expect(lever.userData.travel).toBeGreaterThanOrEqual(0.08);
    lever.parent.updateMatrixWorld(true);
    expect(world(lever).x).toBeGreaterThan(before + 0.08);
    lever.position.y = 0;
    const bars = kids.model.getObjectByName('handlebars');
    bars.updateMatrixWorld(true);
    const dash = new THREE.Box3().setFromObject(bars.getObjectByName('dash'));
    expect(new THREE.Box3().setFromObject(bars.getObjectByName('clampBlock')).expandByScalar(0.004).intersectsBox(dash), 'the key meets the clamp').toBe(true);
  });

  it('has a thumb throttle that moves with the throttle', async () => {
    const paddle = kids.model.getObjectByName('thumbThrottle');
    const { poseThumbThrottle } = await import('../src/vehicle/farm300Controls.ts');
    poseThumbThrottle(kids.model, 0);
    const rest = paddle.rotation.x;
    poseThumbThrottle(kids.model, 1);
    expect(paddle.rotation.x).toBeGreaterThan(rest + 0.3);
    poseThumbThrottle(kids.model, 0);
  });
});
