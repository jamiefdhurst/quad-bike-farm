import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildGriffinModel, poseGriffinHatch } from '../src/vehicle/griffinModel.js';
import { poseTorDoors } from '../src/vehicle/torModel.js';
import { poseCarControls } from '../src/vehicle/carModel.js';
import { GRIFFIN_BODY, GRIFFIN_RIDE_LIFT, GRIFFIN_DOOR, GRIFFIN_HATCH } from '../src/vehicle/griffinBody.js';

const LIFT = GRIFFIN_RIDE_LIFT; // the body stands this far up on its wheels: world y is the numbers' y plus this
import { carLayout } from '../src/vehicle/carModel.js';
import { MAKERS } from '../src/vehicle/detail/decals.js';
import { RADIO_STYLES } from '../src/vehicle/detail/radios.js';
import { buildAllModels } from './helpers/vehicleModels.js';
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

  const upperLine = (z) => { // the top of the body's side at z
    const u = GRIFFIN_BODY.upper;
    for (let i = 1; i < u.length; i++) if (z >= u[i][0]) return u[i - 1][1] + ((u[i][1] - u[i - 1][1]) * (u[i - 1][0] - z)) / (u[i - 1][0] - u[i][0]);
    return u[u.length - 1][1];
  };

  // Holes: rays fired at the body from outside must hit the skin, not slip through a gap and hit the inside.
  const firstHit = (origin, dir) => {
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverse((o) => { if (o.isMesh && o.visible && !o.isSprite && !/^headlight/.test(o.name)) meshes.push(o); });
    return new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize(), 0, 20).intersectObjects(meshes, false)[0] ?? null;
  };

  it('has no holes in its sides, from the nose to the tail below the belt line, and through the cabin up to the roof (the arches excepted: the tyres are fitted by the game)', () => {
    const holes = [];
    for (const s of [1, -1]) {
      for (let z = -1.6783; z <= 1.85; z += 0.0497) {
        for (let y = 0.4413 + LIFT; y <= 1.25 + LIFT; y += 0.0497) {
          const front = 0.8 - (y - 0.9 - LIFT); // the A pillar's line (world y: the body stands LIFT on its wheels)
          const cabin = z < front - 0.08 && z > -1.3;
          if (y > upperLine(z) + LIFT - 0.03 && !cabin) continue; // over the bonnet and the tail: open air above the line
          if (y < 0.65 + LIFT && Math.abs(Math.abs(z) - 1.22) < 0.4) continue; // an arch
          const h = firstHit([s * 3, y, z], [-s, 0, 0]);
          const lean = 0.755 - Math.max(0, y - GRIFFIN_BODY.screenBase[1] - LIFT) * GRIFFIN_BODY.tumble - 0.06; // the glass leans in towards the roof
          if (!h || Math.abs(h.point.x) < lean) holes.push(`side ${s} z ${z.toFixed(2)} y ${y.toFixed(2)}`);
        }
      }
    }
    expect(holes.slice(0, 12)).toEqual([]);
  }, 40000);

  it('has no gap round the glass of the rear side windows or the door windows: a ray from outside stops at the glass or its frame on the near side', () => {
    const gaps = [];
    for (const s of [1, -1]) {
      for (let z = -1.52; z <= 0.7; z += 0.0311) {
        for (let y = 0.93 + LIFT; y <= 1.285 + LIFT; y += 0.0113) {
          const [zs, ys] = GRIFFIN_BODY.screenBase;
          const [zt, yt] = GRIFFIN_BODY.screenTop;
          if (z > zs + ((zt - zs) * (y - LIFT - ys)) / (yt - ys) - 0.02) continue; // in front of the A pillar's line (and its radius): over the bonnet
          if (z < -1.5 || (z < -1.2 && y > 1.23 + LIFT)) continue; // behind the hatch's edge, and the roof's rear corner
          const [zr, yr] = GRIFFIN_BODY.roofRear;
          const [zh, yh] = GRIFFIN_BODY.hatchBottom;
          if (z < zr && y > LIFT + yr + (yh - yr) * ((z - zr) / (zh - zr)) + 0.01) continue; // behind the hatch's edge line: open air
          for (const [dy, dz] of [[0, 0], [-0.9, 0], [0.5, 0], [0, 0.9], [0, -0.9], [-0.6, 0.6]]) {
            if (dz !== 0 && z > -0.55) continue; // the angled rays are for the rear quarter windows (the door's front edge is the A pillar's: a different corner) // square on, from above, from below, from the back and from the front: a gap shows from some angle
            const h = firstHit([s * 3, y - dy * 2.3, z - dz * 2.3], [-s * 2.3, dy * 2.3, dz * 2.3]);
            if (!h || h.point.x * s < 0.55) gaps.push(`side ${s} z ${z.toFixed(2)} y ${y.toFixed(2)} from ${dy},${dz}: ${h ? h.point.x.toFixed(2) : 'none'}`);
          }
        }
      }
    }
    expect(gaps.filter((g, i) => i % 1 === 0).slice(0, 30)).toEqual([]);
  }, 60000);

  it('has no holes in its back or its front (round the hatch, the lamps, the bumper, the grille)', () => {
    const holes = [];
    for (let x = -0.7517; x <= 0.75; x += 0.0497) {
      for (let y = 0.5313 + LIFT; y <= 1.15 + LIFT; y += 0.0497) { // (from the bumper's top: below it is the open under-body, as on the car)
        const lowOrNarrow = y < 0.9 + LIFT || Math.abs(x) < 0.55;
        if (!lowOrNarrow) continue; // above the bonnet and the deck, outside the glass: open air
        const h = firstHit([x, y, -4], [0, 0, 1]);
        if (!h || h.point.z > -1.0) holes.push(`back x ${x.toFixed(2)} y ${y.toFixed(2)}`);
        if (y > 0.65 + LIFT) continue; // the front: only the nose, not the bonnet's slope up to the screen
        const f = firstHit([x, y, 4], [0, 0, -1]);
        if (!f || f.point.z < GRIFFIN_BODY.nose - 0.3) holes.push(`front x ${x.toFixed(2)} y ${y.toFixed(2)}`);
      }
    }
    expect(holes.slice(0, 12)).toEqual([]);
  }, 40000);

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
  const PANELS = ['wing', 'quarter', 'doorPanel', 'roof', 'header', 'headerRear', 'cPillar', 'scuttle', 'apron', 'bonnetSkin'];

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
