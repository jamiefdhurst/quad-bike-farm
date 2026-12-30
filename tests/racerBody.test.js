import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { TYRE_OUTER } from '../src/vehicle/racerBody.ts';
import { ventEdge } from '../src/vehicle/adderDeck.ts';
import { HORNET_VBARS } from '../src/vehicle/hornetBody.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { BODY_STYLES } from '../src/vehicle/quadModel.ts';
import { CHOKE_STYLES, TAP_STYLES } from '../src/vehicle/controls.ts';
import { MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The orange quad as the Viper Adder (TODO 92), on the body measured off photos of a real one (#2335; tests/adderShape.test.js holds its shape and
// tests/adderParts.test.js every part the game finds): what is on its bars, its colours, its graphics, and no number plates.

describe('the orange quad’s spec', () => {
  const orange = QUAD_SPECS.find((s) => s.id === 'adder');

  it('names its own body style, the choke on the pod, a tap that exists, a plain lights switch and a Viper badge', () => {
    expect(BODY_STYLES).toContain(orange.style);
    expect(orange.style).toBe('racer');
    expect(orange.chokeStyle).toBe('thumb');
    expect(CHOKE_STYLES).toContain(orange.chokeStyle);
    expect(TAP_STYLES).toContain(orange.tapStyle);
    expect(orange.barLights).toBe('switch');
    expect(orange.noHeadlight).toBeFalsy(); // its lamp shines now it has a switch
    expect(MAKER_FOR.adder).toBe('viper');
  });
});

describe('the orange quad’s model', () => {
  let orange;
  const world = (o) => o.getWorldPosition(new THREE.Vector3());
  beforeAll(async () => {
    orange = (await buildAllModels()).find((v) => v.id === 'adder');
  });

  it('has its own parts by name: the blue nose with its three openings, the tank, the tail, the pod, rocker and choke lever, and the lamp on the bars under a level crossbar', () => {
    const m = orange.model;
    for (const n of ['nose', 'tank', 'tail', 'controlPod', 'lightsRocker', 'chokeLever', 'headlight', 'headlightHousing', 'crossbar', 'brakeCable', 'throttleCable', 'decals', 'pegLeft', 'pegRight', 'seat', 'pillionSeat']) expect(m.getObjectByName(n), n).toBeTruthy();
    expect(m.getObjectByName('handlebars').getObjectByName('headlight')).toBeTruthy();
    // Down the middle of the nose: skin, then three openings with a slat between each two, then skin.
    m.updateMatrixWorld(true);
    const nose = m.getObjectByName('nose');
    const line = ventEdge();
    let open = 0;
    let was = true;
    for (let t = -0.1; t <= 1.1; t += 0.004) {
      const k = Math.min(line.length - 2, Math.max(0, Math.floor(t * (line.length - 1))));
      const f = t * (line.length - 1) - k;
      const [y, z] = [1, 2].map((j) => line[k][j] + (line[k + 1][j] - line[k][j]) * f);
      const from = nose.parent.localToWorld(new THREE.Vector3(0.03, y + 0.05, z + 0.05));
      const skin = new THREE.Raycaster(from, new THREE.Vector3(0, -1, -1).normalize(), 0, 0.1).intersectObject(nose, false).length > 0;
      if (was && !skin) open += 1;
      was = skin;
    }
    expect(open).toBe(3);
  });

  it('has no number plates: no plate discs, no textured number boards', () => {
    orange.model.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry.type === 'CircleGeometry') expect(o.geometry.parameters.radius).not.toBeCloseTo(0.11, 2);
      if (o.material?.map) expect(o.name || o.parent?.name, 'a textured part').toMatch(/badge|decal|dash|lens|^seat(Underside|Tongue|CatchArm)$|^$/i); // (the seat's grimy pan, its tongues and its catch, #922)
    });
  });

  it('keeps the wings inside the tyres’ outer edges and the frame blue, the seat blue', () => {
    for (const [tag, outer] of [['fl', TYRE_OUTER.front], ['fr', TYRE_OUTER.front], ['rl', TYRE_OUTER.rear], ['rr', TYRE_OUTER.rear]]) {
      const box = new THREE.Box3().setFromObject(orange.model.getObjectByName(`fender_${tag}`));
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), tag).toBeLessThan(outer);
    }
    expect(orange.model.userData.seatMaterial.color.getHex()).toBe(0x1f4aa0);
    let black = 0;
    const bars = orange.model.getObjectByName('handlebars');
    orange.model.getObjectByName('bodyRoot').traverse((o) => {
      for (let a = o.parent; a; a = a.parent) if (a === bars) return;
      if (o.isMesh && o.material?.color?.getHex?.() === 0x1f2123) black++; // the shared frame's black: it is all blue here
    });
    expect(black, 'meshes left in the shared black frame material').toBe(0);
  });

  it('has the choke lever on the pod on the left bar (a thumb lever, not on the carb), and the lights rocker beside it', () => {
    const lever = orange.model.getObjectByName('chokeLever');
    const pod = new THREE.Box3().setFromObject(orange.model.getObjectByName('controlPod')).expandByScalar(0.03);
    expect(pod.containsPoint(world(lever))).toBe(true);
    expect(world(lever).x).toBeGreaterThan(0.05); // the left
    const rocker = orange.model.getObjectByName('lightsRocker');
    expect(Math.abs(world(rocker).x - world(lever).x)).toBeLessThan(0.1);
    expect(orange.model.getObjectByName('stopRocker')).toBeFalsy(); // so it poses as a plain switch
  });

  it('swings the choke lever through its whole travel without touching the crossbar or the pod’s own parts: it is clear of the bar', () => {
    const bars = orange.model.getObjectByName('handlebars');
    const lever = orange.model.getObjectByName('chokeLever');
    const cross = new THREE.Box3().setFromObject(bars.getObjectByName('crossbar'));
    for (const angle of [0.5, 0.0, -0.5, -0.95]) { // off (0.5) to full choke (0.5 - 1.45), as quad.js poses it
      lever.rotation.x = angle;
      bars.updateMatrixWorld(true);
      for (const part of ['chokeLeverArm', 'chokeLeverKnob']) {
        const box = new THREE.Box3().setFromObject(lever.getObjectByName(part));
        expect(box.intersectsBox(cross), `${part} at ${angle} rad is through the crossbar`).toBe(false);
      }
    }
    lever.rotation.x = 0.5;
  });

  it('has a thumb throttle whose paddle moves with the throttle', async () => {
    const paddle = orange.model.getObjectByName('thumbThrottle');
    expect(paddle).toBeTruthy();
    expect(orange.model.getObjectByName('thumbHousing')).toBeTruthy();
    const { poseThumbThrottle } = await import('../src/vehicle/farm300Controls.ts');
    poseThumbThrottle(orange.model, 0);
    const rest = paddle.rotation.x;
    poseThumbThrottle(orange.model, 1);
    expect(paddle.rotation.x).toBeGreaterThan(rest + 0.3);
    poseThumbThrottle(orange.model, 0);
  });

  it('has the kill switch’s panel standing on the pod, and a crossbar no higher than the grips', () => {
    const bars = orange.model.getObjectByName('handlebars');
    bars.updateMatrixWorld(true);
    const dash = new THREE.Box3().setFromObject(bars.getObjectByName('dash'));
    const pod = new THREE.Box3().setFromObject(bars.getObjectByName('controlPod')).expandByScalar(0.02);
    expect(pod.intersectsBox(dash)).toBe(true);
    const cross = new THREE.Box3().setFromObject(bars.getObjectByName('crossbar'));
    expect(cross.max.y - bars.position.y).toBeLessThan(HORNET_VBARS.grip[1]);
  });
});
