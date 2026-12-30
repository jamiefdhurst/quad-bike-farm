import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { solids } from './helpers/sitSpots.js';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { MOTO_LAYOUT } from '../src/vehicle/miniMotoModel.ts';
import { legZ, TZ_BARS_AT, TZ_FORK, TZ_SWINGARM, TZ_WHEELS } from '../src/vehicle/tz65Body.ts';

// The mini moto on its springs (#2338). It is drawn with them hanging, and in play its wheels stand 7 to 9 cm higher against the frame: the arm, the
// chain and the fork's legs have to go up with them, from hanging right to the bottom of their travel, whichever way the bars are turned.

const spec = EXTRA_SPECS.find((s) => s.id === 'tz65').vehicle;
const lock = (spec.maxSteerDeg * Math.PI) / 180;
const HANGING = TZ_WHEELS.radius;
const LIFTS = [['hanging', 0], ['stood on its wheels', 0.07], ['at the bottom of its travel', spec.maxSuspensionTravel]];

describe.each(LIFTS)('the mini moto %s', (_, lift) => {
  let model;
  const part = (name) => model.getObjectByName(name);
  const at = (o, x = 0, y = 0, z = 0) => part('bodyRoot').worldToLocal(o.localToWorld(new THREE.Vector3(x, y, z)));
  /** Puts the wheels where quad.ts does, the bars turned by `turn`, and poses the springs. */
  const stand = (turn = 0) => {
    for (const w of MOTO_LAYOUT.wheels) {
      const o = part(w.name);
      o.position.set(w.x, HANGING + lift, w.z);
      if (!w.front) continue;
      o.rotation.y = part('handlebars').rotation.y = turn;
      o.position.x += (w.z - TZ_BARS_AT[2]) * Math.sin(turn);
      o.position.z += (w.z - TZ_BARS_AT[2]) * (Math.cos(turn) - 1);
    }
    poseSuspension(model, [HANGING + lift, HANGING + lift]);
    model.updateMatrixWorld(true);
  };

  beforeAll(async () => {
    [{ model }] = await buildAllModels(['tz65']);
    stand();
  }, 60000);

  it('has the back axle in the end of its arm and in the middle of the chain’s sprocket, the engine’s sprocket staying put', () => {
    stand();
    const axle = at(part('wheel_rl'));
    const [az, ay] = TZ_SWINGARM.axle;
    const [pz, py] = TZ_SWINGARM.pivot;
    expect(at(part('swing'), 0, ay - py, az - pz).distanceTo(axle)).toBeLessThan(0.001);
    expect(at(part('chainRearSprocket')).setX(0).distanceTo(axle)).toBeLessThan(0.001);
    const engine = part('chainFrontSprocket');
    expect(at(engine).distanceTo(engine.position)).toBeLessThan(0.001);
    expect(at(part('swing')).distanceTo(new THREE.Vector3(0, py, pz))).toBeLessThan(0.001);
    for (const o of [part('swing'), part('chainDrive')]) expect(Math.abs(o.scale.y - 1)).toBeLessThan(0.06); // near enough its drawn length
  });

  it.each([-1, 0, 1])('has its lower legs in line with the gold tubes, up inside them, the bars at %s of their lock', (side) => {
    stand(side * lock);
    const [wheel, bars] = [part('wheel_fl'), part('handlebars')];
    for (const s of [1, -1]) {
      const leg = (y) => at(wheel, s * TZ_FORK.x, y - TZ_WHEELS.radius, legZ(y) - TZ_WHEELS.frontZ);
      const tube = (y) => at(bars, s * TZ_FORK.x, y - TZ_BARS_AT[1], legZ(y) - TZ_BARS_AT[2]);
      const line = new THREE.Line3(tube(TZ_FORK.upperBottom), tube(TZ_FORK.upperTop));
      for (const y of [0.3, TZ_FORK.lowerTop]) expect(line.closestPointToPoint(leg(y), false, new THREE.Vector3()).distanceTo(leg(y))).toBeLessThan(0.001);
      expect(leg(TZ_FORK.lowerTop).y).toBeGreaterThan(TZ_FORK.upperBottom + 0.06);
      expect(leg(TZ_FORK.lowerTop).y).toBeLessThan(TZ_FORK.lowerClamp); // and never up through the clamp
    }
    stand();
  });

  it('keeps the front tyre under the mudguard, and it and the legs’ guards off the frame, the engine and the radiator at either lock', () => {
    const mine = new Set();
    part('wheel_fl').traverse((o) => mine.add(o));
    const into = new Map();
    let tried = 0;
    const ray = new THREE.Raycaster();
    for (const side of [-1, 0, 1]) {
      stand(side * lock);
      const rest = solids(model, mine);
      // Nothing of the mudguard between the axle and the tyre's tread, or within a centimetre past it.
      const axle = part('wheel_fl').getWorldPosition(new THREE.Vector3());
      const tyre = part('wheel_fl').getObjectByName('spin').children.find((o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y > 0.43);
      for (let i = 0; i < tyre.geometry.attributes.position.count; i += 7) {
        const p = tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(tyre.geometry.attributes.position, i));
        const far = p.distanceTo(axle);
        if (far < 0.2) continue;
        ray.set(axle, p.sub(axle).normalize());
        ray.far = far + 0.01;
        expect(ray.intersectObject(part('frontFender'), false).length, `the tyre in the mudguard at ${side}`).toBe(0);
      }
      part('wheel_fl').traverse((o) => {
        if (!o.isMesh || (o.name !== 'forkGuards' && o.parent.name !== 'spin')) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 5) {
          tried++;
          const { depth, what } = rest.depth(o.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
          if (depth > 0.004 && what !== 'forkTubes') into.set(`${o.name || 'wheel'} in ${what} at ${side}`, Math.max(depth, into.get(`${o.name || 'wheel'} in ${what} at ${side}`) ?? 0));
        }
      });
    }
    stand();
    expect(tried).toBeGreaterThan(500);
    expect([...into]).toEqual([]);
  }, 60000);
});

describe('the mini moto’s front', () => {
  it('has its cables behind the number board and never through it', async () => {
    const [{ model }] = await buildAllModels(['tz65']);
    model.updateMatrixWorld(true);
    const board = model.getObjectByName('numberPlate');
    const material = board.material.side;
    board.material.side = THREE.DoubleSide;
    const ray = new THREE.Raycaster();
    let behind = 0;
    const cables = [model.getObjectByName('throttleCable')];
    model.traverse((o) => { if (o.isMesh && o.userData.part === 'clutchCable') cables.push(o); });
    for (const cable of cables) {
      const pos = cable.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const p = cable.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
        ray.set(new THREE.Vector3(p.x, p.y, 3), new THREE.Vector3(0, 0, -1));
        const hit = ray.intersectObject(board, false).filter((h) => h.point.y < TZ_BARS_AT[1] - 0.005);
        if (!hit.length) continue;
        behind++;
        expect(p.z, `at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}`).toBeLessThan(Math.min(...hit.map((h) => h.point.z)));
      }
    }
    board.material.side = material;
    expect(behind).toBeGreaterThan(10);
  }, 60000);
});
