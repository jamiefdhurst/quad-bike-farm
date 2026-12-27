import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildVauclairModel, poseVauclairHatch, halfAt } from '../src/vehicle/vauclairModel.ts';
import { dentGeometry, onDoor } from '../src/vehicle/vauclairOutside.ts';
import { VAUCLAIR_SURFACE } from '../src/vehicle/vauclairPanels.ts';
import { VAUCLAIR_CLUSTER } from '../src/vehicle/dash.ts';
import { poseTorDoors } from '../src/vehicle/torModel.ts';
import { carEyeToGlass, poseCarControls, carLayout } from '../src/vehicle/carModel.ts';
import { VAUCLAIR_BODY, VAUCLAIR_RIDE_LIFT, VAUCLAIR_DOOR, VAUCLAIR_HATCH, VAUCLAIR_DENTS, VAUCLAIR_LINES, VAUCLAIR_SHELF } from '../src/vehicle/vauclairBody.ts';
import { MAKERS, MAKER_FOR } from '../src/vehicle/detail/decals.ts';
import { buildAllModels } from './helpers/vehicleModels.js';
import { carBody } from './helpers/carBody.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { quickRays } from './helpers/rays.js';

// Your Vauclair (#229): the Finch's checks (tests/finchModel.test.js) on the longer, lower car with its bustle, plus what makes it yours.
let model;
beforeAll(async () => {
  await buildAllModels(); // stubs the canvas for the dash and the trim
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }), style: {} }) });
  model = buildVauclairModel({});
  model.updateMatrixWorld(true);
  quickRays(model); // the hole tests fire thousands of rays at it (tests/helpers/rays.js)
});

const C = VAUCLAIR_BODY;
const LIFT = VAUCLAIR_RIDE_LIFT; // the body stands this far up on its wheels: world y is the numbers' y plus this

describe('your Vauclair at its real size', () => {
  it('has the parts the game looks for, the doors, the hatch and its struts, the pedals, and no choke you can see', () => {
    for (const n of ['bodyRoot', 'riderAnchor', 'seatLeft', 'seatRearLeft', 'seatRearRight', 'cameraAnchor', 'parkBrakeLever', 'chokeKnob', 'gearLever', 'handlebars', 'exhaustTip', 'seatBack_left', 'seatBack_driver',
      'doorLeft', 'doorRight', 'hatch', 'hatchStrutLeft', 'hatchStrutRight', 'pedalClutch', 'pedalBrake', 'pedalAccel', 'hazardSwitch', 'radio_cassette', 'ignitionKey', 'aerial']) {
      expect(model.getObjectByName(n), n).toBeTruthy();
    }
    expect(model.getObjectByName('chokeKnob').visible).toBe(false); // a diesel: glow plugs on the key
    expect(model.userData.carKind).toBe('vauclair');
  });

  it('wears the made-up maker on its badges, never the real one', () => {
    expect(MAKER_FOR.vauclair).toBe('vauclair');
    expect(MAKERS.vauclair.name).toBe('Vauclair');
  });

  it('has its doors hinge on their front edges and swing out at their own side', () => {
    const left = model.getObjectByName('doorLeft');
    const right = model.getObjectByName('doorRight');
    expect(left.position.z).toBeCloseTo(VAUCLAIR_DOOR.hinge, 3);
    poseTorDoors(model, { left: 1, right: 0 });
    expect(left.rotation.y).toBeLessThan(-1);
    expect(right.rotation.y).toBe(0);
    poseTorDoors(model, { left: 0, right: 1 });
    expect(right.rotation.y).toBeGreaterThan(1);
    poseTorDoors(model, { left: 0, right: 0 });
  });

  it('lifts its hatch, the bustle and the tail lamps with it, up and back, the struts following', () => {
    const hatch = model.getObjectByName('hatch');
    const foot = () => new THREE.Vector3(0, -(C.roofRear[1] - VAUCLAIR_HATCH.foot), C.tail - C.roofRear[0]).applyMatrix4(hatch.matrixWorld);
    poseVauclairHatch(model, 0);
    model.updateMatrixWorld(true);
    const shut = foot();
    poseVauclairHatch(model, 1);
    model.updateMatrixWorld(true);
    const open = foot();
    expect(open.y).toBeGreaterThan(shut.y + 0.5);
    for (const n of ['hatchStrutLeft', 'hatchStrutRight']) expect(model.getObjectByName(n).scale.z).toBeGreaterThan(0.3);
    poseVauclairHatch(model, 0);
    model.updateMatrixWorld(true);
  });

  it('puts the pedals right-hand-drive and works them', () => {
    const x = (n) => model.getObjectByName(n).position.x;
    expect(x('pedalClutch')).toBeGreaterThan(x('pedalBrake'));
    expect(x('pedalBrake')).toBeGreaterThan(x('pedalAccel'));
    for (let i = 0; i < 20; i++) poseCarControls(model, { clutch: 1, brake: 0, throttle: 0.5 });
    expect(model.getObjectByName('pedalClutch').rotation.x).toBeLessThan(-0.2);
    for (let i = 0; i < 20; i++) poseCarControls(model, {});
  });

  it('powers its radio with the key and the radio on, its switch pushed in, and turns its key', () => {
    const state = (over) => ({ ignition: true, keyOn: true, speedMph: 0, fuelLevel: 0.5, temperature: 80, rpm: 800, odoMiles: 100, indicatorLamps: {}, lightLamps: { lights: false, main: false }, clock: '07:45', ...over });
    for (let i = 0; i < 30; i++) model.userData.dash.update(state({ keyOn: false }));
    const radio = model.getObjectByName('radio_cassette');
    const push = model.getObjectByName('pushRadio');
    const out = push.position.z;
    expect(radio.userData.powered).toBe(false);
    for (let i = 0; i < 30; i++) model.userData.dash.update(state({ radioOn: true }));
    expect(radio.userData.powered).toBe(true);
    expect(push.position.z).toBeGreaterThan(out + 0.004);
    expect(model.getObjectByName('ignitionKey').rotation.z).toBeGreaterThan(0.5);
  });

  it("is lived in: bottles in the driver's door pocket (so they swing with the door), CD cases in the tray, and dents in the panels", () => {
    const door = model.getObjectByName('doorRight');
    let bottles = 0;
    door.traverse((o) => { if (o.name === 'bottle') bottles++; });
    expect(bottles).toBe(2);
    expect(model.userData.tray).toBeTruthy();
    expect(VAUCLAIR_DENTS.length).toBeGreaterThanOrEqual(2);
    // A dent's normals bow in from the panel's: lit as a hollow, its middle facing straight out.
    const g = dentGeometry(0.08, 0.8);
    const n = g.attributes.normal;
    expect(n.getX(0)).toBeCloseTo(1, 5);
    const p = g.attributes.position;
    let tipped = 0;
    for (let i = 1; i < n.count; i++) {
      tipped = Math.max(tipped, Math.hypot(n.getY(i), n.getZ(i)));
      expect(n.getY(i) * p.getY(i) + n.getZ(i) * p.getZ(i), `vertex ${i}`).toBeLessThanOrEqual(1e-9); // towards the middle: a hollow, not a bump
    }
    expect(tipped).toBeGreaterThan(0.3);
  });

  const upperLine = (z) => {
    const u = C.upper;
    for (let i = 1; i < u.length; i++) if (z >= u[i][0]) return u[i - 1][1] + ((u[i][1] - u[i - 1][1]) * (u[i - 1][0] - z)) / (u[i - 1][0] - u[i][0]);
    return u[u.length - 1][1];
  };

  const body = () => carBody(model, { skin: VAUCLAIR_SURFACE, lift: LIFT, arch: { z: C.wheelbase / 2, half: 0.4, top: 0.7 } });

  it('has no holes in its sides, from the nose to the tail and from the sill to the roof (the arches excepted: the tyres are fitted by the game)', () => {
    const slots = (y, z) => z > 1.87 && y > 0.61 && y < 0.72; // the grille's: from square to the side you look along them, in front of its back
    const { shot, holes } = body().sideHoles({ z0: C.tail + 0.0117, z1: C.nose - 0.05, y0: 0.35, y1: 1.33, step: 0.0131, skip: slots }); // close enough together to find a slit beside a lamp, which one every 5 cm stepped over
    expect(shot).toBeGreaterThan(25000);
    expect(holes).toEqual([]);
  }, 90000);

  it('has no gap round the glass of the side windows: closer together, over the windows alone, and round the back ones from above, below, behind and ahead', () => {
    const near = body().sideHoles({ z0: -1.4, z1: 0.75, y0: 0.86, y1: 1.31, step: 0.0171 });
    expect(near.shot).toBeGreaterThan(5000);
    expect(near.holes).toEqual([]);
    const slant = body().sideHoles({ z0: -1.45, z1: -0.55, y0: 0.9, y1: 1.27, step: 0.0231, slants: [[-0.9, 0], [0.5, 0], [0, 0.9], [0, -0.9], [-0.6, 0.6]] });
    expect(slant.shot).toBeGreaterThan(3000);
    expect(slant.holes).toEqual([]);
  }, 60000);

  it('has no holes in its back or its front (round the hatch, the lamps, the bumpers, the grille, the bonnet and the screen)', () => {
    const { shot, holes } = body().endHoles({ x: 0.7517, y0: 0.35, y1: 1.31, step: 0.0131 }); // from the back bumper's foot up
    expect(shot).toBeGreaterThan(14000);
    expect(holes).toEqual([]);
  }, 90000);

  it('has no holes below that either, between its wheels and ahead of the front ones, where the body comes further down', () => {
    const sills = body().sideHoles({ z0: -0.8, z1: 0.8, y0: 0.27, y1: 0.36, step: 0.0131 });
    const nose = body().sideHoles({ z0: 1.65, z1: C.nose - 0.12, y0: 0.29, y1: 0.36, step: 0.0131 });
    expect(sills.shot).toBeGreaterThan(1000);
    expect(nose.shot).toBeGreaterThan(50);
    expect([...sills.holes, ...nose.holes]).toEqual([]);
  }, 40000);

  it('shows nothing of its inside at any join between its panels, from standing and crouching all round it', () => {
    const L = VAUCLAIR_LINES;
    const on = (l, view) => l.map(([a, b]) => (view === 'side' ? [VAUCLAIR_SURFACE.side(b, a), b, a] : [a, b, VAUCLAIR_SURFACE.end(a, b, view === 'front' ? 1 : -1)]));
    const lines = {
      hatchTop: L.hatchTop, hatchSide: L.hatchSide, deckSide: L.deckSide, glassFoot: L.glassFoot, hatchFoot: on(L.hatchFoot, 'rear'), bonnetRear: L.bonnetRear, screenFoot: L.screenFoot, screenSide: L.screenSide,
      bonnetSide: L.bonnetSide.map(([x, z]) => [x, VAUCLAIR_SURFACE.top(x, z), z]), bonnetFront: on(L.bonnetFront, 'front'), indicator: L.indicator, lampFoot: on(L.lampFoot, 'front'), bumperFront: L.bumperFront, bumperRear: L.bumperRear,
      lampTop: L.lampTop, lampOuter: L.lampOuter, lampBottom: L.lampBottom, lampRearInner: on(L.lampRearInner, 'rear'), doorFront: on(L.doorFront, 'side'), doorTop: on(L.doorTop, 'side'), doorRear: on(L.doorRear, 'side'), doorFoot: on(L.doorFoot, 'side'),
    };
    const round = [[1.2, -2.8], [0, -3.3], [2, -1.2], [2.2, 0], [1.8, 1.2], [1.4, 2], [0.9, 3.2], [0, 3.5]].flatMap(([x, z]) => [[x, 1.65, z], [x, 0.7, z]]).flatMap(([x, y, z]) => (x ? [[x, y, z], [-x, y, z]] : [[x, y, z]]));
    const { shot, holes } = body().joinHoles(lines, round);
    expect(shot).toBeGreaterThan(20000);
    expect(holes.slice(0, 12)).toEqual([]);
  }, 90000);

  it('lets no daylight in but through its glass, looking every way from each seat', () => {
    expect(body().daylight()).toEqual([]);
  }, 60000);

  it('keeps everything inside its skin that is not fitted to the outside of it', () => {
    expect(body().outsideSkin({
      standsOff: /^(mirror|mirrorGlass|headlightBeam|wiperArm|wiperBlade|stayRod|stayHook|aerial|decal_badge|silencer\w*|mudflap|bumperFront|bumperRear)$/,
      past: (y) => y < 0.3, // under the car
      flared: /^$/,
    })).toEqual([]);
  }, 40000);

  it('has its windscreen as far ahead of the driver\'s eye as its numbers say, by the glass that is built', () => {
    model.updateMatrixWorld(true);
    const glass = [];
    model.traverse((o) => { if (o.isMesh && o.material.transparent && o.material.opacity < 0.9) glass.push(o); });
    const eye = model.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const hit = new THREE.Raycaster(eye, new THREE.Vector3(0, 0, 1), 0.3, 2).intersectObjects(glass, false)[0];
    expect(Math.abs(hit.point.z - VAUCLAIR_BODY.screenAt)).toBeLessThan(0.01);
    expect(Math.abs(hit.distance - carEyeToGlass('vauclair').glass)).toBeLessThan(0.01);
  });

  it('shows its dials from the driver\'s eye, with no part of the wheel, its column or a stalk in front of them', () => {
    model.updateMatrixWorld(true);
    const eye = model.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const column = model.getObjectByName('steeringColumn');
    const { group } = model.userData.dash;
    const back = group.matrixWorld.clone().invert();
    const box = new THREE.Box3(); // the cluster's own box, in its own frame
    group.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(back.clone().multiply(o.matrixWorld))); } });
    const hidden = [];
    for (let i = 3; i <= 21; i++) {
      for (let j = 4; j <= 9; j++) {
        if (j === 9 && (i === 3 || i === 21)) continue; // the housing's top corners, with nothing on them
        const p = new THREE.Vector3(box.min.x + ((box.max.x - box.min.x) * i) / 24, box.min.y + ((box.max.y - box.min.y) * j) / 10, box.min.z).applyMatrix4(group.matrixWorld);
        const hit = new THREE.Raycaster(eye, p.clone().sub(eye).normalize(), 0, p.distanceTo(eye) - 0.01).intersectObject(column, true)[0];
        if (hit) hidden.push(`${i},${j} ${hit.object.name || hit.object.parent.name}`);
      }
    }
    expect(hidden).toEqual([]);
  });

  it('has nothing under its bonnet that comes out through its skin', () => {
    const v = new THREE.Vector3();
    const out = [];
    model.getObjectByName('engineBay').traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const past = VAUCLAIR_SURFACE.f(Math.abs(v.x), v.y - VAUCLAIR_RIDE_LIFT, v.z);
        if (past > 0.001) out.push(`${(past * 1000).toFixed(0)} mm at ${v.toArray().map((n) => n.toFixed(2))}`);
      }
    });
    expect(out).toEqual([]);
  });

  it('wears its maker\'s badge on the grille and the wheel, and its name on the hatch', () => {
    const under = (name, parent) => { for (let o = model.getObjectByName(name); o; o = o.parent) if (o.name === parent) return true; return false; };
    expect(under('badge_grille', model.name)).toBe(true);
    expect(under('badge_wheel', 'handlebars')).toBe(true);
    for (const text of ['VAUCLAIR', '39D']) expect(under(`badge_${text}`, 'hatch'), text).toBe(true);
  });

  it('keeps both wipers on the glass from parked to the far end of their sweep, the driver\'s clear of the pillar beside it', () => {
    const wipers = [];
    model.traverse((o) => { if (o.userData.wiperSweep !== undefined && o.position.z > 0) wipers.push(o); });
    expect(wipers.length).toBe(2);
    const glass = [...VAUCLAIR_LINES.screenSide].map(([x, y]) => [y + LIFT, x]).sort((a, b) => a[0] - b[0]);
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

  it('has no two faces fighting for one plane where you can see them', () => {
    const fights = coplanarOverlaps(model, { gap: 0.003, minArea: 2e-5 }).filter((f) => f.area > 3e-4);
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2 at ${f.at.map((v) => v.toFixed(2)).join(',')}`)).toEqual([]);
  });

  it('has nothing of its body inside the tyres, at rest or at full bump', () => {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const p = new THREE.Vector3();
    const inside = [];
    const layout = carLayout('vauclair');
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      for (let q = o; q; q = q.parent) if (/^wheel_|^mirror|^seatBack|^belt|^hatch|^door/.test(q.name)) return;
      if (['3a3c3e'].includes(o.material.color.getHexString())) return; // the engine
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
              if (Math.abs(p.x - wh.x) > 0.08) continue;
              for (const cy of [C.R + 0.05, C.R]) if (Math.hypot(p.y - cy, p.z - wh.z) < C.R - 0.01) inside.push(`${o.name || o.parent?.name} #${o.material.color.getHexString()} at ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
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
    for (const wh of carLayout('vauclair').wheels) {
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(C.R, C.R, 0.165, 20).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial());
      tyre.position.set(wh.x, C.R + 0.05, wh.z);
      tyre.updateMatrixWorld(true);
      meshes.push(tyre);
    }
    const rc = new THREE.Raycaster();
    const holes = [];
    const eye = (s) => [s.x, s.y + LIFT + 0.66, s.z + 0.02];
    for (const e of [eye(C.seats.driver), eye(C.seats.left), eye(C.rear.rearLeft), eye(C.rear.rearRight)]) {
      for (let tz = -1.75; tz <= 0.7; tz += 0.0397) {
        for (let ty = 0.42; ty <= 0.88; ty += 0.0397) {
          for (const side of [1, -1]) {
            const o = new THREE.Vector3(...e);
            const target = new THREE.Vector3(side * 0.79, ty, tz);
            const d = target.clone().sub(o);
            const dist = d.length();
            rc.set(o, d.normalize());
            const h = rc.intersectObjects(meshes, false)[0];
            if (!h || Math.abs(h.point.x) > 0.84 || h.distance > dist + 0.12) holes.push(`eye ${e.map((v) => v.toFixed(2))} to z ${tz.toFixed(2)} y ${ty.toFixed(2)} side ${side}`);
          }
        }
      }
    }
    expect(holes.slice(0, 8)).toEqual([]);
  }, 60000);

  it('shows nothing but its black linings in the arches, looked up into from low down on both sides', () => {
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverseVisible((o) => { if (o.isMesh && !o.isSprite && !/^headlight/.test(o.name)) meshes.push(o); });
    const seen = new Set();
    let shot = 0;
    for (const side of [1, -1]) {
      for (const zc of [C.wheelbase / 2, -C.wheelbase / 2]) {
        for (const [x, y, dz] of [[1.5, 0.2, 0.4], [1.4, 0.15, -0.4], [1.8, 0.35, 0.65], [1.8, 0.3, -0.6], [1.3, 0.1, 0]]) {
          const from = new THREE.Vector3(side * x, y + C.lift, zc + dz);
          for (let z = -0.37; z <= 0.24; z += 0.0131) {
            for (let up = 0.4; up <= 0.6; up += 0.0131) {
              if (Math.hypot(z, up - 0.27) > 0.31) continue; // inside the arch's edge all round, over the tyre
              const way = new THREE.Vector3(side * 0.77, up + C.lift, zc + z).sub(from).normalize();
              const h = new THREE.Raycaster(from, way, 0, 6).intersectObjects(meshes, false)[0];
              shot++;
              const c = h?.object.material.color;
              if (!h || Math.max(c.r, c.g, c.b) > 0.02) seen.add(`${h ? `#${c.getHexString()}` : 'daylight'} side ${side} arch ${zc} from ${x},${y},${dz} at z ${z.toFixed(2)} y ${up.toFixed(2)}`);
            }
          }
        }
      }
    }
    expect(shot).toBeGreaterThan(5000);
    expect([...seen].slice(0, 8)).toEqual([]);
  });

  it('keeps the arches\' black linings out of the boot, looked into with the hatch up', () => {
    poseVauclairHatch(model, 1);
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverseVisible((o) => { if (o.isMesh && !o.isSprite && !/^headlight/.test(o.name)) meshes.push(o); });
    const seen = [];
    let shot = 0;
    for (const [x, y, z] of [[0, 1.5, -2.7], [0.4, 1.2, -2.3], [-0.4, 1.2, -2.3], [0, 1.1, -2.2]]) {
      const from = new THREE.Vector3(x, y + C.lift, z);
      for (let tx = -0.66; tx <= 0.66; tx += 0.0131) {
        for (let tz = -1.88; tz <= -1.42; tz += 0.0131) {
          const way = new THREE.Vector3(tx, 0.55 + C.lift, tz).sub(from).normalize();
          const h = new THREE.Raycaster(from, way, 0, 4).intersectObjects(meshes, false)[0];
          shot++;
          if (h && h.point.z > -1.9 && h.object.material.color.getHexString() === '18191a') seen.push(h.point.toArray().map((v) => v.toFixed(2)).join(' '));
        }
      }
    }
    poseVauclairHatch(model, 0);
    expect(shot).toBeGreaterThan(5000);
    expect(seen.slice(0, 8)).toEqual([]);
  });

  // Jamie's first look (#491) ---------------------------------------------------------------------------------------------------------------

  it('keeps the mud out of the inside: the vents and the rest of the dark fittings in there are clean materials', () => {
    const clean = new Set(model.userData.cleanMaterials);
    const vents = [];
    model.traverse((o) => { if (o.isMesh && o.name === 'vent') vents.push(o); });
    expect(vents.length).toBeGreaterThanOrEqual(4);
    for (const v of vents) expect(clean.has(v.material)).toBe(true);
    for (const n of ['pedalClutch', 'gearLever', 'parkBrakeLever']) model.getObjectByName(n).traverse((o) => { if (o.isMesh) expect(clean.has(o.material), n).toBe(true); });
  });

  it('puts the tray clear of the vents either side of it', () => {
    const t = model.userData.tray;
    const box = new THREE.Box3();
    model.traverse((o) => {
      if (!o.isMesh || o.name !== 'vent') return;
      box.setFromObject(o);
      const clear = box.max.x < t.x - t.half - 0.01 || box.min.x > t.x + t.half + 0.01;
      expect(clear, `vent ${box.min.x.toFixed(2)} to ${box.max.x.toFixed(2)}`).toBe(true);
    });
  });

  it('lays out its cluster with nothing running into anything else', () => {
    const { speedo, clock, fuel, water, pockets, lamps } = VAUCLAIR_CLUSTER;
    const left = (d) => d.cx - d.r - 2; // (a dial's black rim is 2 px proud of its face)
    const right = (d) => d.cx + d.r + 2;
    expect(left(speedo)).toBeGreaterThan(pockets[0] + 34 + 3);
    expect(right(speedo)).toBeLessThan(lamps[0] - 3);
    expect(left(clock)).toBeGreaterThan(lamps[1] + 3);
    expect(right(clock)).toBeLessThan(pockets[1] - 3);
    for (const [g, x] of [[fuel, pockets[0]], [water, pockets[1]]]) {
      expect(g.cx - g.r).toBeGreaterThan(x);
      expect(g.cx + g.r).toBeLessThan(x + 34);
    }
  });

  it('puts the dents on the doors in the doors, so they swing with them, and keeps every dent off the arches and the shut lines', () => {
    for (const d of VAUCLAIR_DENTS) {
      for (const zc of [C.wheelbase / 2, -C.wheelbase / 2]) expect(Math.hypot(d.z - zc, d.y - (C.R + 0.03)), `dent at ${d.z}`).toBeGreaterThan(C.R + 0.07 + d.r + 0.02);
      for (const edge of [VAUCLAIR_DOOR.hinge, VAUCLAIR_DOOR.rear]) expect(Math.abs(d.z - edge), `dent at ${d.z}`).toBeGreaterThan(d.r + 0.02);
    }
    const doorDents = (name) => { let n = 0; model.getObjectByName(name).traverse((o) => { if (o.name === 'dent') n++; }); return n; };
    expect(doorDents('doorLeft')).toBe(VAUCLAIR_DENTS.filter((d) => d.side > 0 && onDoor(d)).length);
    expect(doorDents('doorRight')).toBe(VAUCLAIR_DENTS.filter((d) => d.side < 0 && onDoor(d)).length);
    expect(doorDents('doorLeft')).toBeGreaterThan(0);
  });

  it('paints its fuel flap', () => {
    const flap = model.getObjectByName('fuelFlap');
    expect(flap.material.color.getHex()).not.toBe(0x1b1c1d);
    expect(flap.material).toBe(model.getObjectByName('wing').material);
  });

  it('keeps its parcel shelf under the glass and the deck, behind the seat back, and inside the back belts', () => {
    const deckUnder = (z) => (z <= C.hatchBottom[0] ? upperLine(z) : C.roofRear[1] + ((C.hatchBottom[1] - C.roofRear[1]) * (z - C.roofRear[0])) / (C.hatchBottom[0] - C.roofRear[0])) - 0.03;
    for (const z of [VAUCLAIR_SHELF.front, VAUCLAIR_SHELF.back]) expect(VAUCLAIR_SHELF.y + 0.006, `z ${z}`).toBeLessThan(deckUnder(z) - 0.01);
    expect(VAUCLAIR_SHELF.back).toBeGreaterThan(C.tail + 0.2); // nowhere near the tail
    expect(VAUCLAIR_SHELF.half).toBeLessThan(halfAt(C.rear.rearLeft.y + 0.6) - 0.03 - 0.03); // the back belts' tops hang outside it
  });

  it('keeps its hatch struts inside the body at every point of the hatch\'s swing', () => {
    const [, yr] = C.roofRear;
    for (const open of [0, 0.25, 0.5, 0.75, 1]) {
      poseVauclairHatch(model, open);
      model.updateMatrixWorld(true);
      for (const n of ['hatchStrutLeft', 'hatchStrutRight']) {
        const strut = model.getObjectByName(n);
        for (let t = 0; t <= 1; t += 0.1) {
          const p = new THREE.Vector3(0, 0, t).applyMatrix4(strut.matrixWorld); // along the strut (its length is its z scale)
          const y = p.y - LIFT;
          if (y > yr) continue; // up in the opening the hatch has left: open air
          expect(Math.abs(p.x), `${n} open ${open} at ${p.toArray().map((v) => v.toFixed(2))}`).toBeLessThan(halfAt(y) - 0.04);
        }
      }
    }
    poseVauclairHatch(model, 0);
    model.updateMatrixWorld(true);
  });
});

