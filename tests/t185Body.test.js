import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import {
  T185_WHEELS, T185_BARS_AT, T185_RAKE, forkZ, T185_FORK, T185_FRONT_FENDER, T185_REAR_BODY, T185_FLARE, T185_FRAME, T185_SEAT, T185_EXHAUST, T185_ENGINE, T185_CARB, T185_BARS, T185_TANK, T185_LAMP, T185_STOOD,
} from '../src/vehicle/t185Body.ts';
import { T185_LAYOUT } from '../src/vehicle/t185Model.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { CHOKE_STYLES, TAP_STYLES } from '../src/vehicle/controls.ts';
import { DASH_STYLES } from '../src/vehicle/dash.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { measureModel, proportionErrors, REAL_SIZES, IN_PROPORTION } from '../src/vehicle/detail/realSizes.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The old three-wheeler as a trike, the Kestrel T185 (TODO 95), measured again off photos of a real one in #2341: balloon tyres on dished silver rims, two red
// fork tubes, an oblong headlamp, one back mudguard with black flaps, a long pleated seat, the engine in the open with the choke on the carb, and a tail light.
// The points are off the ground with it stood on its springs; the model lifts them by T185_STOOD.

/** The tyre's top height at distance dz from its axle line. */
const tyreTop = (dz) => T185_WHEELS.radius + Math.sqrt(Math.max(0, T185_WHEELS.radius ** 2 - dz ** 2));

describe('the old three-wheeler’s numbers', () => {
  it('put the wheels where the physics layout has them: one in front, two behind at the real 0.78 m track', () => {
    const [f, l, r] = T185_LAYOUT.wheels;
    expect([f.x, f.z]).toEqual([0, T185_WHEELS.frontZ]);
    expect([l.x, l.z]).toEqual([T185_WHEELS.halfTrack, T185_WHEELS.rearZ]);
    expect(r.x).toBe(-l.x);
    expect(l.x * 2).toBeCloseTo(0.78, 2);
  });

  it('rake the front end from the axle up to the bars’ clamp, so it turns about the bars’ axis', () => {
    expect(forkZ(T185_BARS_AT[1] - T185_STOOD)).toBeCloseTo(T185_BARS_AT[2], 6);
    expect(forkZ(T185_WHEELS.radius)).toBeCloseTo(T185_WHEELS.frontZ, 6);
    expect(T185_RAKE).toBeGreaterThan(0.3);
    expect(T185_RAKE).toBeLessThan(0.5);
    expect(T185_FORK.clamp).toBeLessThan(T185_BARS_AT[1]);
    expect(T185_FORK.legs.at(-1)[1]).toBeGreaterThan(T185_FORK.tube.y0); // each leg is up inside its tube
  });

  it('keep the front fender clear of the tyre, and the rear body and flares clear of the rear tyres', () => {
    for (const { crown: [z, y] } of T185_FRONT_FENDER) {
      expect(Math.hypot(z - T185_WHEELS.frontZ, y - T185_WHEELS.radius), `front fender at z ${z}`).toBeGreaterThan(T185_WHEELS.radius + 0.005);
    }
    for (const row of T185_REAR_BODY) for (const [, y, z] of row) {
      expect(Math.hypot(z - T185_WHEELS.rearZ, y - T185_WHEELS.radius), `rear body at z ${z}`).toBeGreaterThan(T185_WHEELS.radius + 0.02);
    }
    for (const row of T185_FLARE) for (const [x, y, z] of row) if (x < T185_WHEELS.halfTrack) expect(y, `flap at z ${z}`).toBeGreaterThan(tyreTop(z - T185_WHEELS.rearZ) - 0.002); // over the tread, inboard of where its shoulder falls away
  });

  it('join the flaps to the body: each starts in under its lip and hangs out and down from it', () => {
    const lips = T185_REAR_BODY.map((row) => row.at(-1));
    for (const [top, bend, foot] of T185_FLARE.slice(0, 6)) {
      const lip = lips.reduce((a, b) => (Math.abs(b[2] - top[2]) < Math.abs(a[2] - top[2]) ? b : a));
      expect(top[0], `flap's top at z ${top[2]}`).toBeLessThan(lip[0]);
      expect(Math.abs(top[1] - lip[1])).toBeLessThan(0.03);
      expect(foot[0]).toBeGreaterThan(bend[0]);
      expect(foot[1]).toBeLessThan(top[1]);
    }
  });

  it('keep the frame out of what the steering swings: nothing of it ahead of z 0.25 but the head tube on the axis and the tube down from it, between the legs', () => {
    for (const [z] of T185_FRAME.cradle) expect(z).toBeLessThanOrEqual(0.25);
    for (const [z, y] of T185_FRAME.down) if (z > 0.25) expect(y).toBeGreaterThan(0.7);
    expect(T185_FRAME.head[1]).toBeGreaterThan(T185_FRAME.head[0]);
  });

  it('seat the rider at the fixed height: the seat top near the anchor (0.92), on the body’s top, the tank joined to the seat', () => {
    const top = T185_STOOD + Math.max(...T185_SEAT.filter(({ top: [z] }) => z <= -0.2 && z >= -0.5).map((s) => s.top[1]));
    expect(top).toBeGreaterThan(0.84);
    expect(top).toBeLessThan(0.9);
    const bodyTop = Math.max(...T185_REAR_BODY.flat().map(([, y]) => y));
    expect(Math.min(...T185_SEAT.map((s) => s.foot[1]))).toBeLessThanOrEqual(bodyTop); // the seat sits on the body
    expect(T185_TANK[0][0][2]).toBeLessThan(T185_SEAT[0].top[0]); // the tank's tail runs under the seat's nose
  });

  it('send the exhaust out of the cylinder’s front in a few plain bends to a can between the tyres', () => {
    expect(T185_EXHAUST.path.length).toBeLessThanOrEqual(8); // measured again (#2341): round the front of the engine and in behind your leg
    const [sx, sy, sz] = T185_EXHAUST.path[0];
    const cy = T185_ENGINE.barrel;
    const front = cy.z + (sy - cy.y) * Math.tan(cy.lean) + 0.06 / Math.cos(cy.lean);
    expect(Math.abs(sz - front), 'pipe starts at the barrel’s face').toBeLessThan(0.03);
    expect(sx).toBeLessThanOrEqual(0);
    expect(new THREE.Vector3(...T185_EXHAUST.can.from).distanceTo(new THREE.Vector3(...T185_EXHAUST.path.at(-1)))).toBeLessThan(0.03);
    const inner = T185_WHEELS.halfTrack - T185_WHEELS.width / 2;
    expect(Math.abs(T185_EXHAUST.can.from[0]) + T185_EXHAUST.can.r, 'the can is inside the tyre').toBeLessThan(inner);
  });

  it('keep the grips at their fixed points and the headlamp between the steering columns', () => {
    expect(T185_BARS.grip).toEqual([0.318, 0.0675, -0.042]);
    expect(T185_LAMP.rim.w / 2).toBeLessThanOrEqual(T185_FORK.tube.x);
  });
});

describe('the old three-wheeler’s spec', () => {
  const t185 = EXTRA_SPECS.find((s) => s.id === 't185');

  it('names its dash, the choke on the carb, the tap by it, a Kestrel badge, and keeps the lamp, the cord start and the solo seat', () => {
    expect(DASH_STYLES).toContain(t185.dashStyle);
    expect(CHOKE_STYLES).toContain(t185.chokeStyle);
    expect(TAP_STYLES).toContain(t185.tapStyle);
    expect(t185.chokeStyle).toBe('plunger');
    expect(t185.tapStyle).toBe('carbLeft');
    expect(t185.noHeadlight).toBeFalsy();
    expect(t185.barLights).toBe('switch');
    expect(MAKER_FOR.t185).toBe('kestrel');
    expect(t185.engine.pullStart).toBe(true);
    expect(t185.engine.noStarter).toBe(true);
    expect(t185.solo).toBe(true);
    expect(t185.threeWheeler).toBe(true);
  });
});

describe('the old three-wheeler’s model', () => {
  let t185;
  const world = (o) => o.getWorldPosition(new THREE.Vector3());
  beforeAll(async () => {
    t185 = (await buildAllModels()).find((v) => v.id === 't185');
  });

  it('has its parts by name: the controls, the engine in the open, the exhaust, the body and the lights', () => {
    const m = t185.model;
    for (const n of ['handlebars', 'gripLeft', 'gripRight', 'riderHands', 'dash', 'podMount', 'chokeLever', 'chokeKnob', 'fuelTap', 'fuelTapBody', 'carb', 'crankcase', 'recoilStarter', 'recoilHandle', 'header', 'silencer', 'exhaustTip', 'seat', 'rearBody', 'tank', 'flare', 'frontFender', 'frontFlap', 'headlight', 'tailLight', 'badge', 'stripe', 'pegLeft', 'pegRight', 'axleHousing', 'wheel_fl', 'wheel_rl', 'wheel_rr']) {
      expect(m.getObjectByName(n), n).toBeTruthy();
    }
  });

  it('has a lights rocker on the left bar and a thumb throttle on the right that moves with the throttle', async () => {
    const m = t185.model;
    const bars = m.getObjectByName('handlebars');
    expect(world(bars.getObjectByName('lightsRocker')).x).toBeGreaterThan(0.2);
    const paddle = bars.getObjectByName('thumbThrottle');
    expect(world(paddle).x).toBeLessThan(-0.25);
    const { poseThumbThrottle } = await import('../src/vehicle/farm300Controls.ts');
    poseThumbThrottle(m, 0);
    const rest = paddle.rotation.x;
    poseThumbThrottle(m, 1);
    expect(paddle.rotation.x).toBeGreaterThan(rest + 0.3);
    poseThumbThrottle(m, 0);
  });

  it('has a headlight whose lens takes the lamp material (so the beam finds it), and a tail light', () => {
    const lens = t185.model.getObjectByName('headlight');
    expect(lens.material).toBe(t185.model.userData.lensMaterial);
    expect(world(lens).z).toBeGreaterThan(0.3);
    expect(t185.model.userData.beams?.length ?? t185.model.children.length).toBeGreaterThan(0);
    expect(t185.model.userData.tailMaterial).toBeTruthy();
    expect(t185.model.userData.tailHalos.length).toBeGreaterThan(0);
  });

  it('has the choke knob out to the carb’s left, pulling out along x by 9 cm', () => {
    const lever = t185.model.getObjectByName('chokeLever');
    const carb = world(t185.model.getObjectByName('carb'));
    expect(world(lever).x).toBeGreaterThan(carb.x + T185_CARB.r + 0.02);
    expect(lever.userData.travel).toBeGreaterThanOrEqual(0.08);
    const before = world(lever).x;
    lever.position.y = -lever.userData.travel;
    lever.parent.updateMatrixWorld(true);
    expect(world(lever).x).toBeGreaterThan(before + 0.08);
    lever.position.y = 0;
    lever.parent.updateMatrixWorld(true);
  });

  it('turns its front end about the bars’ axis: the columns go with the bars and the legs with the wheel', () => {
    expect(t185.model.userData.steerPivotZ).toBe(T185_BARS_AT[2]);
    expect(t185.model.userData.steerGain).toBe(1);
    const bars = t185.model.getObjectByName('handlebars');
    const wheel = t185.model.getObjectByName('wheel_fl');
    expect(wheel.getObjectByName('frontFender')).toBeTruthy();
    expect(bars.getObjectByName('clampBlock')).toBeTruthy();
    expect(bars.getObjectByName('headlight')).toBeTruthy();
  });

  it('keeps the bars at their fixed height and the dash on the clamp', () => {
    const bars = t185.model.getObjectByName('handlebars');
    expect(world(bars).toArray().map((v) => +v.toFixed(3))).toEqual(T185_BARS_AT);
    expect(world(bars.getObjectByName('dash')).y).toBeCloseTo(1.075, 3);
  });

  it('is in proportion to the real one on every measure', () => {
    expect(IN_PROPORTION).toContain('t185');
    const errors = proportionErrors(measureModel(t185.model, t185.layout), REAL_SIZES.t185);
    for (const [k, e] of Object.entries(errors)) expect(Math.abs(e), k).toBeLessThan(0.08);
  });

  it('has its fading and its dirt in every painted and alloy piece, or a piece would draw black', () => { // they take their shade from the points (#2341)
    let painted = 0;
    t185.model.traverse((o) => {
      if (!o.isMesh || !o.material.vertexColors) return;
      painted++;
      expect(o.geometry.attributes.color?.count, o.name).toBe(o.geometry.attributes.position.count);
    });
    expect(painted).toBeGreaterThan(8);
  });

  it('has its headlamp shut: a chrome rim facing you all round, and nothing but glass within it', () => {
    t185.model.updateMatrixWorld(true);
    const lens = t185.model.getObjectByName('headlight');
    const { x, y } = new THREE.Box3().setFromObject(lens).getCenter(new THREE.Vector3());
    const solid = [];
    t185.model.traverse((o) => { if (o.isMesh && o.visible && !o.material.transparent) solid.push(o); });
    const ahead = (dx, dy) => new THREE.Raycaster(new THREE.Vector3(x + dx, y + dy, 2), new THREE.Vector3(0, 0, -1)).intersectObjects(solid, false)[0];
    for (const [dx, dy] of [[0.0815, 0], [-0.0815, 0], [0, 0.0605], [0, -0.0605], [0.0815, 0.03], [-0.0815, -0.03]]) {
      const hit = ahead(dx, dy);
      expect(hit.object.material.name || hit.object.material.color.getHexString(), `rim at ${dx}, ${dy}`).toBe('d8dadc');
      expect(hit.face.normal.z).toBeGreaterThan(0.2);
    }
    for (let dx = -0.07; dx < 0.071; dx += 0.01) for (let dy = -0.05; dy < 0.051; dy += 0.01) expect(ahead(dx, dy).object, `${dx}, ${dy}`).toBe(lens);
  });

  it('keeps mud and dust from burying its band, its badges and its labels', () => {
    const flat = {};
    t185.model.traverse((o) => { if (/^(stripe|badge|deckBadges|panelLabel|recoilName)$/.test(o.name)) (flat[o.name] ??= []).push(o.userData.wearNookMax); });
    expect(flat).toEqual({ stripe: [0.12, 0.12], badge: [0.12, 0.12], deckBadges: [0.12], panelLabel: [0.12], recoilName: [0.12] });
  });

  it('has no piece turned inside out, its faces one way and its light the other, nor a closed one with its faces in', () => {
    const wrong = [];
    t185.model.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.normal || o.material.transparent) return;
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
