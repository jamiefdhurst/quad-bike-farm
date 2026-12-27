import { describe, it, expect, vi, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildGriffinModel, poseGriffinHatch } from '../src/vehicle/griffinModel.ts';
import { poseTorDoors } from '../src/vehicle/torModel.ts';
import { carEyeToGlass, poseCarControls } from '../src/vehicle/carModel.ts';
import { GRIFFIN_BODY, GRIFFIN_RIDE_LIFT, GRIFFIN_DOOR, GRIFFIN_HATCH, GRIFFIN_LINES, GRIFFIN_TRIM } from '../src/vehicle/griffinBody.ts';
import { GRIFFIN_SURFACE, griffinPanels } from '../src/vehicle/griffinPanels.ts';

const griffinOutside = readFileSync(new URL('../src/vehicle/griffinOutside.ts', import.meta.url), 'utf8');
const LIFT = GRIFFIN_RIDE_LIFT; // the body stands this far up on its wheels: world y is the numbers' y plus this
import { carLayout } from '../src/vehicle/carModel.ts';
import { MODELS } from '../src/vehicle/vehicleBodies.ts';
import { MAKERS } from '../src/vehicle/detail/decals.ts';
import { RADIO_STYLES } from '../src/vehicle/detail/radios.ts';
import { buildAllModels } from './helpers/vehicleModels.js';
import { carBody, joinLines } from './helpers/carBody.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { quickRays } from './helpers/rays.js';

let model;
beforeAll(async () => {
  await buildAllModels(); // stubs the canvas for the dash and the trim
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), style: {} }) });
  model = buildGriffinModel({});
  model.updateMatrixWorld(true);
  quickRays(model); // the hole tests fire thousands of rays at it (tests/helpers/rays.js)
});

const world = (name) => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());

describe('the Griffin at its real size', () => {
  it('has the parts the game looks for, the doors, the hatch and its struts, and the pedals', () => {
    for (const n of ['bodyRoot', 'riderAnchor', 'seatLeft', 'seatRearLeft', 'seatRearRight', 'cameraAnchor', 'parkBrakeLever', 'chokeKnob', 'gearLever', 'handlebars', 'exhaustTip', 'seatBack_left', 'seatBack_driver',
      'doorLeft', 'doorRight', 'hatch', 'hatchStrutLeft', 'hatchStrutRight', 'pedalClutch', 'pedalBrake', 'pedalAccel', 'hazardSwitch', 'radio_headunit', 'ignitionKey', 'lightsKnob']) {
      expect(model.getObjectByName(n), n).toBeTruthy();
    }
  });

  it('has its doors hinge on their front edges and swing out at their own side, the dirt on them going with them', () => {
    const left = model.getObjectByName('doorLeft');
    const right = model.getObjectByName('doorRight');
    expect(left.position.z).toBeCloseTo(GRIFFIN_DOOR.hinge, 3);
    expect(left.userData.mudRest).toEqual([left.position.x, 0, left.position.z]);
    poseTorDoors(model, { left: 1, right: 0 });
    expect(left.rotation.y).toBeLessThan(-1);
    expect(right.rotation.y).toBe(0);
    poseTorDoors(model, { left: 0, right: 1 });
    expect(right.rotation.y).toBeGreaterThan(1);
    poseTorDoors(model, { left: 0, right: 0 });
  });

  it('lifts its hatch up and back on a hinge at the roof, the struts following it, and shuts again', () => {
    const hatch = model.getObjectByName('hatch');
    const foot = () => new THREE.Vector3(0, -(GRIFFIN_BODY.roofRear[1] - GRIFFIN_HATCH.foot), GRIFFIN_BODY.tail - GRIFFIN_BODY.roofRear[0]).applyMatrix4(hatch.matrixWorld); // the lower edge
    poseGriffinHatch(model, 0);
    model.updateMatrixWorld(true);
    const shut = foot();
    poseGriffinHatch(model, 1);
    model.updateMatrixWorld(true);
    const open = foot();
    expect(open.y).toBeGreaterThan(shut.y + 0.5); // the lower edge swings up
    expect(open.z).toBeLessThan(shut.z + 0.0001); // and not forward
    for (const n of ['hatchStrutLeft', 'hatchStrutRight']) {
      const strut = model.getObjectByName(n);
      expect(strut.scale.z).toBeGreaterThan(0.3); // it has stretched between its two ends
    }
    poseGriffinHatch(model, 0);
    model.updateMatrixWorld(true);
  });

  it('puts the pedals right-hand-drive: the clutch nearest the tunnel, the accelerator by the door, and works them', () => {
    const x = (n) => model.getObjectByName(n).position.x;
    expect(x('pedalClutch')).toBeGreaterThan(x('pedalBrake'));
    expect(x('pedalBrake')).toBeGreaterThan(x('pedalAccel'));
    for (let i = 0; i < 20; i++) poseCarControls(model, { clutch: 1, brake: 0, throttle: 0.5 });
    expect(model.getObjectByName('pedalClutch').rotation.x).toBeLessThan(-0.2);
    expect(model.getObjectByName('pedalBrake').rotation.x).toBeCloseTo(0, 2);
    expect(model.getObjectByName('pedalAccel').rotation.x).toBeLessThan(-0.08);
    for (let i = 0; i < 20; i++) poseCarControls(model, {});
  });

  it('has a headunit radio of the shared kind, dark until the radio is on with the key, and a key that turns', () => {
    expect(RADIO_STYLES.headunit).toBeTruthy();
    const state = (over) => ({ ignition: true, keyOn: true, speedMph: 0, fuelLevel: 0.5, temperature: 80, rpm: 800, odoMiles: 100, indicatorLamps: {}, lightLamps: { lights: false, main: false }, ...over });
    for (let i = 0; i < 30; i++) model.userData.dash.update(state({ keyOn: false }));
    const radio = model.getObjectByName('radio_headunit');
    expect(radio.userData.powered).toBe(false);
    expect(model.getObjectByName('ignitionKey').rotation.z).toBeCloseTo(0, 2);
    for (let i = 0; i < 30; i++) model.userData.dash.update(state({ radioOn: true }));
    expect(radio.userData.powered).toBe(true);
    expect(model.getObjectByName('ignitionKey').rotation.z).toBeGreaterThan(0.5);
    expect(model.userData.liveMaterials).toContain(radio.userData.faceMaterial); // the mud coat leaves its display alone
  });

  it('has a clock on the dash that follows the game\'s time of day and goes dark with no power', () => {
    const state = (over) => ({ ignition: true, keyOn: true, speedMph: 0, fuelLevel: 0.5, temperature: 80, rpm: 800, odoMiles: 100, indicatorLamps: {}, lightLamps: { lights: false, main: false }, clock: '09:30', ...over });
    const clockMat = model.userData.liveMaterials[0].map; // the first live material is the clock's display
    model.userData.dash.update(state({}));
    const v = clockMat.version;
    model.userData.dash.update(state({})); // the same minute: nothing to redraw
    expect(clockMat.version).toBe(v);
    model.userData.dash.update(state({ clock: '09:31' }));
    expect(clockMat.version).toBeGreaterThan(v);
    const v2 = clockMat.version;
    model.userData.dash.update(state({ clock: '09:31', ignition: false }));
    expect(clockMat.version).toBeGreaterThan(v2);
  });

  it('is the size of the car it stands for (within 8%: tests/vehicleModels.test.js) and wears a made-up maker\'s name', () => {
    expect(MAKERS.ashby.name).toBe('Ashby');
    expect(carLayout('griffin').wheels).toHaveLength(4);
  });

  const body = () => carBody(model, { skin: GRIFFIN_SURFACE, lift: LIFT, arch: { z: 1.2215, half: 0.375, top: 0.665 } });

  it('has no holes in its sides, from the nose to the tail and from the sill to the roof (the arches excepted: the tyres are fitted by the game)', () => {
    const { shot, holes } = body().sideHoles({ z0: -1.7783, z1: 1.92, y0: 0.3613, y1: 1.37, step: 0.0131 }); // close enough together to find a slit a millimetre or two wide (#2355)
    expect(shot).toBeGreaterThan(26000);
    expect(holes).toEqual([]);
  }, 90000);

  it('has no gap round the glass of the side windows: closer together, over the windows alone', () => {
    const { shot, holes } = body().sideHoles({ z0: -1.33, z1: 0.77, y0: 0.86, y1: 1.35, step: 0.0171 });
    expect(shot).toBeGreaterThan(5000);
    expect(holes).toEqual([]);
  }, 60000);

  it('has none round the glass of its rear side windows from above, below, behind or ahead either', () => {
    const { shot, holes } = body().sideHoles({ z0: -1.45, z1: -0.55, y0: 0.9, y1: 1.285, step: 0.0231, slants: [[-0.9, 0], [0.5, 0], [0, 0.9], [0, -0.9], [-0.6, 0.6]],
      skip: (y, z) => z < -1.2 && y > 1.2 }); // the roof's rear corner, under the spoiler
    expect(shot).toBeGreaterThan(3000);
    expect(holes).toEqual([]);
  }, 60000);

  it('has no holes in its back or its front (round the hatch, the lamps, the bumper, the grille, the bonnet and the screen)', () => {
    const { shot, holes } = body().endHoles({ x: 0.7517, y0: 0.3613, y1: 1.35, step: 0.0131 });
    expect(shot).toBeGreaterThan(15000);
    expect(holes).toEqual([]);
  }, 90000);

  it('shows nothing of its inside at any join between its panels, from standing and crouching all round it', () => {
    const L = GRIFFIN_LINES;
    const { shot, holes } = body().joinHoles(joinLines(GRIFFIN_SURFACE, {
      side: { doorFront: L.doorFront, doorTop: L.doorTop, doorRear: L.doorRear, doorFoot: L.doorFoot, bumperFrontSide: L.bumperFrontSide, bumperRearSide: L.bumperRearSide, bumperCorner: [[-1.5, 0.668], [-1.516, 0.639]] },
      front: { grooveTop: [[0.05, 0.497], [0.3, 0.497], [0.66, 0.497]], grooveFoot: [[0.05, 0.489], [0.3, 0.489], [0.66, 0.489]], lowGroove: [[0.05, 0.29], [0.3, 0.29], [0.6, 0.29]], bonnetFront: L.bonnetFront, lampSide: L.lampSide, lampFoot: L.lampFoot, grilleFoot: L.grilleFoot },
      rear: { hatchFoot: [[0.533, 0.637], [0, 0.636]], lampFoot: [[0.533, 0.637], [0.68, 0.635]], groove: [[0.05, 0.575], [0.35, 0.575], [0.66, 0.575]], lowGrooveRear: [[0.05, 0.36], [0.35, 0.36], [0.6, 0.36]], recess: GRIFFIN_TRIM.recess, recessTop: [[0.249, 0.823], [0, 0.823]] },
      above: { bonnetSide: L.bonnetSide, gutter: L.gutter },
      at: { screenTop: L.screenTop, screenSide: L.screenSide, screenFoot: L.screenFoot, bonnetRear: L.bonnetRear, hatchTop: L.hatchTop, hatchSide: L.hatchSide, tailInner: L.tailInner, tailOuter: L.tailOuter },
    }));
    expect(shot).toBeGreaterThan(130000);
    expect(holes.slice(0, 12)).toEqual([]);
  }, 90000);

  it('has the recess its rear plate sits in bent to the tail, 12 mm in all the way across', () => {
    const { position: at, index } = griffinPanels().recess;
    const deep = []; // at the middle of each of its triangles: one can have its corners right and still cut deep between them
    for (let i = 0; i < index.length; i += 3) deep.push(GRIFFIN_SURFACE.f(...[0, 1, 2].map((k) => (at[index[i] * 3 + k] + at[index[i + 1] * 3 + k] + at[index[i + 2] * 3 + k]) / 3)));
    expect(Math.min(...deep)).toBeGreaterThan(-0.0175); // (its wall runs on 2 mm behind it)
    const across = at.filter((v, i) => i % 3 === 0).map((x) => Math.round(x * 1000)); // no more than 9 cm between its columns, so it can't sag between them
    const columns = [...new Set(across)].sort((a, b) => a - b);
    columns.slice(1).forEach((x, i) => expect(x - columns[i]).toBeLessThan(90));
  });

  it('has no daylight between a bumper\'s end and the trim over the wheel, seen along the car from ahead and behind as well as square on', () => {
    const open = [];
    const solid = [];
    model.traverse((o) => { if (o.isMesh && !o.isSprite && o.visible) solid.push(o); });
    for (const [end, line, low] of [['front', GRIFFIN_LINES.bumperFrontSide, 0.3], ['rear', GRIFFIN_LINES.bumperRearSide, 0.4]]) { // `low`: under this you see beneath the bumper's foot
      for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k <= 10; k++) for (const dz of [-0.006, 0, 0.006]) {
        const [z, y] = [line[i][0] + ((line[i + 1][0] - line[i][0]) * k) / 10 + dz, line[i][1] + ((line[i + 1][1] - line[i][1]) * k) / 10];
        if (y < low) continue;
        const at = new THREE.Vector3(GRIFFIN_SURFACE.side(y, z) + 0.01, y + GRIFFIN_RIDE_LIFT, z);
        for (const eye of [[2.9, 0.69, -0.2], [2.9, 0.69, 0.4], [2.6, 0.9, z * 1.6], [2.9, 0.5, z]]) {
          const from = new THREE.Vector3(...eye);
          if (!new THREE.Raycaster(from, at.clone().sub(from).normalize()).intersectObjects(solid, false).length) open.push(`${end} ${z.toFixed(3)} ${y.toFixed(3)} from ${eye}`);
        }
      }
    }
    expect(open).toEqual([]);
  });

  it('lets no daylight in but through its glass, looking every way from each seat', () => {
    expect(body().daylight()).toEqual([]);
  }, 60000);

  it('keeps everything inside its skin that is not fitted to the outside of it', () => {
    expect(body().outsideSkin({
      standsOff: /^(mirror|mirrorGlass|headlightBeam|wiperArm|wiperBlade|stayRod|stayHook|aerial|jessSpoiler|decal_badge|silencer\w*|mudflap)$/,
      past: (y) => y < 0.3, // under the car
      flared: /^(archTrim|bumper)$/, // which stand out from the paint round the wheels, as the photos measure
    })).toEqual([]);
  }, 40000);

  it('has its windscreen as far ahead of the driver\'s eye as its numbers say, by the glass that is built', () => {
    model.updateMatrixWorld(true);
    const glass = [];
    model.traverse((o) => { if (o.isMesh && o.material.transparent && o.material.opacity < 0.9) glass.push(o); });
    const eye = model.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const hit = new THREE.Raycaster(eye, new THREE.Vector3(0, 0, 1), 0.3, 2).intersectObjects(glass, false)[0];
    expect(Math.abs(hit.point.z - GRIFFIN_BODY.screenAt)).toBeLessThan(0.01);
    expect(Math.abs(hit.distance - carEyeToGlass('griffin').glass)).toBeLessThan(0.01);
  });

  it('shows its dials from the driver\'s eye, with no part of the wheel, its column or a stalk in front of them, hers or the wheel it left the factory with', () => {
    for (const car of [model, buildGriffinModel({ own: false })]) {
      car.updateMatrixWorld(true);
      const eye = car.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
      const column = car.getObjectByName('steeringColumn');
      const { group } = car.userData.dash;
      const back = group.matrixWorld.clone().invert();
      const box = new THREE.Box3(); // the cluster's own box, in its own frame
      group.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(back.clone().multiply(o.matrixWorld))); } });
      const hidden = [];
      for (let i = 3; i <= 21; i++) {
        for (let j = 4; j <= 9; j++) {
          const p = new THREE.Vector3(box.min.x + ((box.max.x - box.min.x) * i) / 24, box.min.y + ((box.max.y - box.min.y) * j) / 10, box.min.z).applyMatrix4(group.matrixWorld);
          const hit = new THREE.Raycaster(eye, p.clone().sub(eye).normalize(), 0, p.distanceTo(eye) - 0.01).intersectObject(column, true)[0];
          if (hit) hidden.push(`${i},${j} ${hit.object.name || hit.object.parent.name}`);
        }
      }
      expect(hidden).toEqual([]);
    }
  });

  it('has nothing under its bonnet that comes out through its skin', () => {
    const v = new THREE.Vector3();
    const out = [];
    model.getObjectByName('engineBay').traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const past = GRIFFIN_SURFACE.f(Math.abs(v.x), v.y - GRIFFIN_RIDE_LIFT, v.z);
        if (past > 0.001) out.push(`${(past * 1000).toFixed(0)} mm at ${v.toArray().map((n) => n.toFixed(2))}`);
      }
    });
    expect(out).toEqual([]);
  });

  it('wears the Ashby badge on its grille, its hatch and the wheel it left the factory with (Jess has swapped hers for a small one)', () => {
    const badges = [];
    model.traverse((o) => { if (o.name === 'decal_badge') badges.push(o); });
    const onWheel = [];
    buildGriffinModel({ own: false }).getObjectByName('handlebars').traverse((o) => { if (o.name === 'decal_badge') onWheel.push(o); });
    expect(onWheel).toHaveLength(1);
    const at = badges.map((o) => o.getWorldPosition(new THREE.Vector3()).z).sort((a, b) => a - b);
    expect(at).toHaveLength(2);
    expect(at[0]).toBeLessThan(-1.6);
    expect(at[1]).toBeGreaterThan(1.9);
    expect(griffinOutside.match(/decalMesh\('badge', \{ maker: 'ashby' \}/g)).toHaveLength(2);
  });

  it('is lighter going by on the road: no belts, dials, pedals or engine inside, the same body, seats, lamps and wheels', () => {
    const passing = buildGriffinModel({ own: false, passing: true });
    const drawn = (m) => {
      let n = 0;
      m.traverseVisible((o) => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
      return n;
    };
    for (const name of ['belt_driver', 'dash', 'pedalBrake', 'gearLever', 'engineBay', 'hazardSwitch']) expect(passing.getObjectByName(name), name).toBeUndefined();
    for (const name of ['wing', 'doorRight', 'hatch', 'seatBack_driver', 'steeringColumn', 'headlightBeam', 'wheel_fl', 'wheel_rr']) expect(passing.getObjectByName(name), name).toBeDefined();
    expect(drawn(passing)).toBeLessThan(drawn(model) - 10000);
  });

  it('is built that way for the road: the traffic\'s Griffin leaves its small things out', () => {
    const tris = (m) => { let n = 0; m.traverse((o) => { if (o.isMesh) n += (o.geometry.index ?? o.geometry.attributes.position).count / 3; }); return n; };
    expect(tris(MODELS.griffin.build(0x336699, 'L1 ABC'))).toBeLessThan(tris(buildGriffinModel({ own: false })) - 15000);
  });

  it('keeps both wipers on the glass from parked to the far end of their sweep, the driver\'s clear of the pillar beside it', () => {
    const wipers = [];
    model.traverse((o) => { if (o.userData.wiperSweep !== undefined && o.position.z > 0) wipers.push(o); });
    expect(wipers.length).toBe(2);
    const glass = [...GRIFFIN_LINES.screenSide].map(([x, y]) => [y + LIFT, x]).sort((a, b) => a[0] - b[0]);
    const edge = (y) => { const i = Math.max(1, glass.findIndex(([h]) => h >= y)); const [a, b] = [glass[i - 1], glass[i]]; return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); };
    for (const w of wipers) {
      for (const t of [0, 0.5, 1]) {
        w.rotation.z = w.userData.wiperPark + w.userData.wiperSweep * t;
        w.updateMatrixWorld(true);
        const v = new THREE.Vector3();
        let out = -1;
        w.traverse((o) => {
          if (!o.isMesh) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y > 1.08 && v.y < 1.4) out = Math.max(out, Math.abs(v.x) - edge(v.y)); }
        });
        expect(out, `at ${t} of its sweep`).toBeLessThan(0);
      }
      w.rotation.z = w.userData.wiperPark;
      w.updateMatrixWorld(true);
    }
  });

  it('has its exhaust smoke start at the can\'s mouth', () => {
    const lip = new THREE.Box3().setFromObject(model.getObjectByName('silencerLip'));
    expect(Math.abs(world('exhaustTip').z - lip.min.z)).toBeLessThan(0.01);
  });

  it('keeps its carpet inside the paint along the sills', () => {
    const ray = new THREE.Raycaster();
    const solid = [];
    model.traverse((o) => { if (o.isMesh) solid.push(o); });
    for (const s of [-1, 1]) {
      for (let z = -0.6; z < 0.75; z += 0.013) {
        for (const y of [0.335, 0.341, 0.352, 0.366]) {
          ray.set(new THREE.Vector3(s * 1.2, y, z), new THREE.Vector3(-s, 0, 0));
          const hit = ray.intersectObjects(solid, false)[0];
          if (hit) expect(hit.object.material.color.getHex(), `${y}, ${z.toFixed(3)}`).not.toBe(0x4c4b4e);
        }
      }
    }
  });

  it('has no two faces fighting for one plane where you can see them', () => {
    const fights = coplanarOverlaps(model, { gap: 0.003, minArea: 2e-5 }).filter((f) => f.area > 3e-4); // 3 cm2 or more, to 3 mm: the boot's carpet and trim fought at the edge
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2 at ${f.at.map((v) => v.toFixed(2)).join(',')}`)).toEqual([]);
  });

  it('has nothing of its body inside the tyres, at rest or at full bump (a tyre is 0.274 m radius, 0.155 wide)', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const p = new THREE.Vector3();
    const inside = [];
    const layout = carLayout('griffin');
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      for (let q = o; q; q = q.parent) if (/^wheel_|^mirror|^seatBack|^belt|^hatch/.test(q.name)) return;
      if (['3a3c3e'].includes(o.material.color.getHexString())) return; // the engine (under the bonnet, far from the rear wheels)
      const pos = o.geometry.attributes.position;
      const idx = o.geometry.index;
      const n = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < n; t++) {
        const g = (k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
        a.fromBufferAttribute(pos, g(0)).applyMatrix4(o.matrixWorld);
        b.fromBufferAttribute(pos, g(1)).applyMatrix4(o.matrixWorld);
        c.fromBufferAttribute(pos, g(2)).applyMatrix4(o.matrixWorld);
        for (let i = 0; i <= 8; i++) {
          for (let j = 0; j <= 8 - i; j++) {
            const u = i / 8;
            const w = j / 8;
            p.set(a.x * (1 - u - w) + b.x * u + c.x * w, a.y * (1 - u - w) + b.y * u + c.y * w, a.z * (1 - u - w) + b.z * u + c.z * w);
            for (const wh of layout.wheels) {
              if (Math.abs(p.x - wh.x) > 0.07) continue;
              for (const cy of [GRIFFIN_BODY.R + 0.05, GRIFFIN_BODY.R + 0.0]) if (Math.hypot(p.y - cy, p.z - wh.z) < GRIFFIN_BODY.R - 0.01) inside.push(`${o.name || o.parent?.name} #${o.material.color.getHexString()} at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
            }
          }
        }
      }
    });
    expect(inside.slice(0, 6)).toEqual([]);
  });

  it('shows no sky through the body below the window sills from any seat, with stand-in tyres at rest height', () => {
    const meshes = [];
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh || !o.visible || o.isSprite || /^headlight/.test(o.name)) return;
      for (let q = o; q; q = q.parent) if (/^wheel_|^belt|^seatBack/.test(q.name)) return;
      meshes.push(o);
    });
    for (const wh of carLayout('griffin').wheels) {
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(GRIFFIN_BODY.R, GRIFFIN_BODY.R, 0.155, 20).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial());
      tyre.position.set(wh.x, GRIFFIN_BODY.R + 0.05, wh.z);
      tyre.updateMatrixWorld(true);
      meshes.push(quickRays(tyre));
    }
    const rc = new THREE.Raycaster();
    const holes = [];
    const eyes = [[GRIFFIN_BODY.seats.driver.x, 1.21, -0.32], [GRIFFIN_BODY.seats.left.x, 1.21, -0.32], [GRIFFIN_BODY.rear.rearLeft.x, 1.23, -1.12], [GRIFFIN_BODY.rear.rearRight.x, 1.23, -1.12]];
    for (const eye of eyes) {
      for (let tz = -1.65; tz <= 0.7; tz += 0.0397) {
        for (let ty = 0.45; ty <= 0.9; ty += 0.0397) {
          if (Math.abs(Math.abs(tz) - 1.22) < 0.4 && ty < 0.5) continue; // the arch's opening shows the wheel well
          for (const side of [1, -1]) {
            const o = new THREE.Vector3(...eye);
            const target = new THREE.Vector3(side * 0.77, ty, tz);
            const d = target.clone().sub(o);
            const dist = d.length();
            rc.set(o, d.normalize());
            rc.far = dist + 0.12; // a hit beyond this counts as a hole anyway, so the meshes past it need not be tried
            const h = rc.intersectObjects(meshes, false)[0];
            if (!h || Math.abs(h.point.x) > 0.82 || h.distance > dist + 0.12) holes.push(`eye ${eye} to z ${tz.toFixed(2)} y ${ty.toFixed(2)} side ${side}`);
          }
        }
      }
    }
    expect(holes.slice(0, 8)).toEqual([]);
  }, 60000);
});

// A Griffin that isn't Jess's (#1574): bought off the small ads, in an ad's photo or passing on the road, it is in the ad's colour all over,
// with none of her additions.
describe("a Griffin that is nobody's", () => {
  const BLUE = 0x2f5fa8;
  const named = (m, n) => {
    const found = [];
    m.traverse((o) => { if (o.name === n) found.push(o); });
    return found;
  };
  const JESS = ['jessSticker', 'jessStrip', 'jessSpoiler', 'primerWing'];
  const PANELS = ['wing', 'quarter', 'doorPanel', 'roof', 'cPillar', 'bonnetSkin', 'fuelFlap']; // (the scuttle and the nose under the bonnet are black plastic on every one, #2318)

  it("is built with Jess's sticker, name, spoiler and primer wing when it is hers", () => {
    const hers = buildGriffinModel({ bodyColor: BLUE });
    for (const n of JESS) expect(named(hers, n).length, n).toBeGreaterThan(0);
  });

  it('has no sticker, name strip, spoiler or primer wing, and every body panel is in its own paint', () => {
    const car = buildGriffinModel({ bodyColor: BLUE, own: false });
    for (const n of JESS) expect(named(car, n), n).toEqual([]);
    for (const n of PANELS) {
      const meshes = named(car, n).filter((o) => o.isMesh);
      expect(meshes.length, n).toBeGreaterThan(0);
      for (const m of meshes) expect(m.material.color.getHex(), n).toBe(BLUE);
    }
    expect(named(car, 'wing').filter((o) => o.isMesh).length).toBe(2); // both wings painted
  });
});
