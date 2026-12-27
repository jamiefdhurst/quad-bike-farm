import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildFinchModel, poseFinchHatch } from '../src/vehicle/finchModel.ts';
import { poseTorDoors } from '../src/vehicle/torModel.ts';
import { poseCarControls } from '../src/vehicle/carModel.ts';
import { FINCH_BODY, FINCH_RIDE_LIFT, FINCH_DOOR, FINCH_HATCH, FINCH_LINES, FINCH_TRIM } from '../src/vehicle/finchBody.ts';
import { FINCH_SURFACE } from '../src/vehicle/finchPanels.ts';

const LIFT = FINCH_RIDE_LIFT; // the body stands this far up on its wheels: world y is the numbers' y plus this
import { carLayout } from '../src/vehicle/carModel.ts';
import { MAKERS } from '../src/vehicle/detail/decals.ts';
import { RADIO_STYLES } from '../src/vehicle/detail/radios.ts';
import { buildAllModels } from './helpers/vehicleModels.js';
import { carBody, joinLines } from './helpers/carBody.js';
import { quickRays } from './helpers/rays.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

let model;
beforeAll(async () => {
  await buildAllModels(); // stubs the canvas for the dash and the trim
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), style: {} }) });
  model = buildFinchModel({});
  model.updateMatrixWorld(true);
  quickRays(model); // the hole tests fire thousands of rays at it (tests/helpers/rays.js)
});

const world = (name) => model.getObjectByName(name).getWorldPosition(new THREE.Vector3());

describe('the Finch at its real size', () => {
  it('has the parts the game looks for, the doors, the hatch and its struts, and the pedals', () => {
    for (const n of ['bodyRoot', 'riderAnchor', 'seatLeft', 'seatRearLeft', 'seatRearRight', 'cameraAnchor', 'parkBrakeLever', 'chokeKnob', 'gearLever', 'handlebars', 'exhaustTip', 'seatBack_left', 'seatBack_driver',
      'doorLeft', 'doorRight', 'hatch', 'hatchStrutLeft', 'hatchStrutRight', 'pedalClutch', 'pedalBrake', 'pedalAccel', 'hazardSwitch', 'radio_cassette', 'ignitionKey']) {
      expect(model.getObjectByName(n), n).toBeTruthy();
    }
  });

  it('has its doors hinge on their front edges and swing out at their own side, the dirt on them going with them', () => {
    const left = model.getObjectByName('doorLeft');
    const right = model.getObjectByName('doorRight');
    expect(left.position.z).toBeCloseTo(FINCH_DOOR.hinge, 3);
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
    const foot = () => new THREE.Vector3(0, -(FINCH_BODY.roofRear[1] - FINCH_HATCH.foot), FINCH_BODY.tail - FINCH_BODY.roofRear[0]).applyMatrix4(hatch.matrixWorld); // the lower edge
    poseFinchHatch(model, 0);
    model.updateMatrixWorld(true);
    const shut = foot();
    poseFinchHatch(model, 1);
    model.updateMatrixWorld(true);
    const open = foot();
    expect(open.y).toBeGreaterThan(shut.y + 0.5); // the lower edge swings up
    expect(open.z).toBeLessThan(shut.z + 0.0001); // and not forward
    for (const n of ['hatchStrutLeft', 'hatchStrutRight']) {
      const strut = model.getObjectByName(n);
      expect(strut.scale.z).toBeGreaterThan(0.3); // it has stretched between its two ends
    }
    poseFinchHatch(model, 0);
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

  it('has a cassette radio of the shared kind, dark until the radio is on with the key, a rocker wired to it, and a key that turns', () => {
    expect(RADIO_STYLES.cassette).toBeTruthy();
    const state = (over) => ({ ignition: true, keyOn: true, speedMph: 0, fuelLevel: 0.5, temperature: 80, rpm: 800, odoMiles: 100, indicatorLamps: {}, lightLamps: { lights: false, main: false }, ...over });
    for (let i = 0; i < 30; i++) model.userData.dash.update(state({ keyOn: false }));
    const radio = model.getObjectByName('radio_cassette');
    const rocker = model.getObjectByName('rockerRadio');
    const off = rocker.rotation.x;
    expect(radio.userData.powered).toBe(false);
    expect(model.getObjectByName('ignitionKey').rotation.z).toBeCloseTo(0, 2);
    for (let i = 0; i < 30; i++) model.userData.dash.update(state({ radioOn: true }));
    expect(radio.userData.powered).toBe(true);
    expect(rocker.rotation.x).toBeGreaterThan(off + 0.2);
    expect(model.getObjectByName('ignitionKey').rotation.z).toBeGreaterThan(0.5);
    expect(model.userData.liveMaterials).toContain(radio.userData.faceMaterial); // the mud coat leaves its display alone
  });

  it('shows its dials and its lamps from the driver\'s eye, with no part of the wheel, its column or a stalk in front of them', () => {
    const { group } = model.userData.dash;
    const eye = world('cameraAnchor');
    const column = model.getObjectByName('steeringColumn');
    group.updateWorldMatrix(true, true);
    const box = new THREE.Box3(); // the cluster's own box, in its own frame
    const back = group.matrixWorld.clone().invert();
    group.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(back.clone().multiply(o.matrixWorld))); } });
    const hidden = [];
    let rays = 0;
    for (let i = 1; i <= 23; i++) { // (all but the silver panel's rim: its bottom edge is behind the column's top, and its top corners are behind the wheel's)
      for (let j = 2; j <= 10; j++) {
        const p = new THREE.Vector3(box.min.x + ((box.max.x - box.min.x) * i) / 24, box.min.y + ((box.max.y - box.min.y) * j) / 10, box.min.z).applyMatrix4(group.matrixWorld);
        const ray = new THREE.Raycaster(eye, p.clone().sub(eye).normalize(), 0, p.distanceTo(eye) - 0.01);
        rays++;
        const hit = ray.intersectObject(column, true)[0];
        if (hit) hidden.push(`${i},${j} ${hit.object.name || hit.object.parent.name}`);
      }
    }
    expect(rays).toBe(207);
    expect(hidden).toEqual([]);
  });

  it('wears the Thorne badge on its grille, its hatch and its steering wheel', () => {
    const written = [];
    const context = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (text) => written.push(text) : () => ({ addColorStop() {}, width: 10 })), set: () => true });
    const before = globalThis.document;
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context, style: {} }) });
    buildFinchModel({});
    vi.stubGlobal('document', before);
    expect(written.filter((t) => t === MAKERS.thorne.name).length).toBeGreaterThanOrEqual(3);
  });

  it('is lighter going by on the road: no belts, dials, pedals or atlas inside, the same body, seats, lamps and wheels', () => {
    const passing = buildFinchModel({ passing: true });
    const drawn = (m) => {
      let n = 0;
      m.traverseVisible((o) => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
      return n;
    };
    for (const name of ['belt_driver', 'dash', 'pedalBrake', 'gearLever', 'engineBay', 'hazardSwitch']) expect(passing.getObjectByName(name), name).toBeUndefined();
    for (const name of ['wing', 'doorRight', 'hatch', 'seatBack_driver', 'steeringColumn', 'headlightBeam', 'wheel_fl', 'wheel_rr']) expect(passing.getObjectByName(name), name).toBeDefined();
    expect(drawn(passing)).toBeLessThan(drawn(model) - 10000);
  });

  it('is the size of the car it stands for (within 8%: tests/vehicleModels.test.js) and wears a made-up maker\'s name', () => {
    expect(MAKERS.thorne.name).toBe('Thorne');
    expect(carLayout('finch').wheels).toHaveLength(4);
  });

  const body = () => carBody(model, { skin: FINCH_SURFACE, lift: LIFT, arch: { z: 1.12, half: 0.36, top: 0.65 } });

  it('has no holes in its sides, from the nose to the tail and from the sill to the roof (the arches excepted: the tyres are fitted by the game)', () => {
    const grille = (y, z) => z > 1.66 && y > 0.56 && y < 0.755; // the opening it and the lamps sit in: from square to the side you look along it, in front of its back and out past the other lamp
    const { shot, holes } = body().sideHoles({ z0: -1.8383, z1: 1.8, y0: 0.4013, y1: 1.36, step: 0.0131, skip: grille }); // close enough together to find a slit a millimetre or two wide (#2355)
    expect(shot).toBeGreaterThan(24000);
    expect(holes).toEqual([]);
  }, 90000);

  it('has no holes in its back or its front (round the hatch, the lamps, the bumper, the grille, the bonnet and the screen)', () => {
    const { shot, holes } = body().endHoles({ x: 0.7517, y0: 0.3613, y1: 1.33, step: 0.0131 }); // (from the bumper's top: below it is the open under-body, as on the car)
    expect(shot).toBeGreaterThan(14000);
    expect(holes).toEqual([]);
  }, 90000);

  it('shows nothing of its inside at any join between its panels, from standing and crouching all round it', () => {
    const L = FINCH_LINES;
    const { tailLamp: lamp, sill } = FINCH_TRIM;
    const lampAt = (y) => [[lamp.x, y], [0.69, y]];
    const lampRound = (y) => [[lamp.z, y], [lamp.z - 0.05, y]];
    const { shot, holes } = body().joinHoles(joinLines(FINCH_SURFACE, {
      side: {
        doorFront: L.doorFront, doorPillar: L.doorPillar, gutter: L.gutter, doorRear: L.doorRear, doorFoot: [[-0.486, sill.top], [0.599, sill.top]],
        lampEnd: [[lamp.z, lamp.top], [lamp.z, lamp.foot]], lampTopSide: lampRound(lamp.top), lampFootSide: lampRound(lamp.foot),
      },
      front: { face: L.face, headlamp: L.headlamp, indicator: L.indicator, valanceSide: L.valanceSide },
      rear: { lampInner: [[lamp.x, lamp.top], [lamp.x, 0.566]], lampTop: lampAt(lamp.top), lampFoot: lampAt(lamp.foot), hatchFoot: [[lamp.x, 0.566], [0, 0.566]], tailValanceSide: L.tailValanceSide },
      above: { bonnetRear: L.bonnetRear, bonnetSide: L.bonnetSide, wingTop: L.wingTop },
      at: { screen: L.screen, hatchTop: L.hatchTop, hatchSide: L.hatchSide },
    }), { back: /^grille/ });
    expect(shot).toBeGreaterThan(150000);
    expect(holes.slice(0, 12)).toEqual([]);
  }, 90000);

  it('lets no daylight in but through its glass, looking every way from each seat', () => {
    expect(body().daylight()).toEqual([]);
  }, 60000);

  it('keeps everything inside its skin that is not fitted to the outside of it', () => {
    const black = []; // the bumpers are what is passed over below, and nothing else black is to show between them and the car
    const out = body().outsideSkin({
      // What stands off the skin, by name, and what is a handle, a lamp or a plate laid on it: those go no more than 2.5 cm out.
      standsOff: /^(mirror|mirrorGlass|finchLPlate|headlightBeam|wiperArm|wiperBlade|stayRod|stayHook)$/,
      past: (y, z) => y < 0.34 || (y > 0.46 && y < 0.56 && Math.abs(z) > 1.45), // under the car, and the bumpers' height
      each: (o, v, y) => {
        if (o.material.color?.getHex() !== 0x1b1c1d || y <= 0.5 || y >= 0.56 || v.z >= -1.6) return;
        const off = FINCH_SURFACE.f(v.x, y, v.z);
        if (off > 0.001 && off < 0.015) black.push(`${v.x.toFixed(2)}, ${y.toFixed(2)}, ${v.z.toFixed(2)}`);
      },
    });
    expect(out).toEqual([]);
    expect(black.slice(0, 6)).toEqual([]);
  }, 40000);

  it('has no two faces fighting for one plane where you can see them', () => {
    const fights = coplanarOverlaps(model, { gap: 0.003, minArea: 2e-5 }).filter((f) => f.area > 3e-4); // 3 cm2 or more, to 3 mm: the boot's carpet and trim fought at the edge
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2 at ${f.at.map((v) => v.toFixed(2)).join(',')}`)).toEqual([]);
  });

  it('has nothing of its body inside the tyres, at rest or at full bump (a tyre is 0.27 m radius, 0.145 wide)', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const p = new THREE.Vector3();
    const inside = [];
    const layout = carLayout('finch');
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
              for (const cy of [FINCH_BODY.R + 0.05, FINCH_BODY.R + 0.0]) if (Math.hypot(p.y - cy, p.z - wh.z) < FINCH_BODY.R - 0.01) inside.push(`${o.name || o.parent?.name} #${o.material.color.getHexString()} at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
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
    for (const wh of carLayout('finch').wheels) {
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(FINCH_BODY.R, FINCH_BODY.R, 0.145, 20).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial());
      tyre.position.set(wh.x, FINCH_BODY.R + 0.05, wh.z);
      tyre.updateMatrixWorld(true);
      meshes.push(tyre);
    }
    const rc = new THREE.Raycaster();
    const holes = [];
    const eyes = [[FINCH_BODY.seats.driver.x, 1.21, -0.38], [FINCH_BODY.seats.left.x, 1.21, -0.38], [FINCH_BODY.rear.rearLeft.x, 1.23, -1.08], [FINCH_BODY.rear.rearRight.x, 1.23, -1.08]];
    for (const eye of eyes) {
      for (let tz = -1.55; tz <= 0.6; tz += 0.0397) {
        for (let ty = 0.42; ty <= 0.84; ty += 0.0397) {
          for (const side of [1, -1]) {
            const o = new THREE.Vector3(...eye);
            const target = new THREE.Vector3(side * 0.77, ty, tz);
            const d = target.clone().sub(o);
            const dist = d.length();
            rc.set(o, d.normalize());
            const h = rc.intersectObjects(meshes, false)[0];
            if (!h || Math.abs(h.point.x) > 0.82 || h.distance > dist + 0.12) holes.push(`eye ${eye} to z ${tz.toFixed(2)} y ${ty.toFixed(2)} side ${side}`);
          }
        }
      }
    }
    expect(holes.slice(0, 8)).toEqual([]);
  }, 60000);
});
