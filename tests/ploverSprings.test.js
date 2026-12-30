import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { solids } from './helpers/sitSpots.js';
import { PLOVER_SPEC } from '../src/vehicle/quadSpecs.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { PLOVER_LAYOUT } from '../src/vehicle/ploverModel.ts';
import { forkZ, PLOVER_BARS_AT, PLOVER_FORK, PLOVER_WHEELS } from '../src/vehicle/ploverBody.ts';

// The old bike on its springs (#2340). It is drawn with them hanging, and in play its wheels stand about 6 cm higher against the frame: the fork's legs have
// to go up into their shrouds, the gaiters with them, and the chain with the back wheel, whichever way the bars are turned. The mudguards don't move.

const lock = (PLOVER_SPEC.vehicle.maxSteerDeg * Math.PI) / 180;
const HANGING = PLOVER_WHEELS.radius;
const LIFTS = [['hanging', 0], ['stood on its wheels', 0.06], ['at the bottom of its travel', PLOVER_SPEC.vehicle.maxSuspensionTravel]];

describe.each(LIFTS)('the old bike %s', (_, lift) => {
  let model;
  const part = (name) => model.getObjectByName(name);
  const at = (o, x = 0, y = 0, z = 0) => part('bodyRoot').worldToLocal(o.localToWorld(new THREE.Vector3(x, y, z)));
  /** Puts the wheels where quad.ts does, the bars turned by `turn`, and poses the springs. */
  const stand = (turn = 0) => {
    for (const w of PLOVER_LAYOUT.wheels) {
      const o = part(w.name);
      o.position.set(w.x, HANGING + lift, w.z);
      if (!w.front) continue;
      o.rotation.y = part('handlebars').rotation.y = turn;
      o.position.x += (w.z - PLOVER_BARS_AT[2]) * Math.sin(turn);
      o.position.z += (w.z - PLOVER_BARS_AT[2]) * (Math.cos(turn) - 1);
    }
    poseSuspension(model, [HANGING + lift, HANGING + lift]);
    model.updateMatrixWorld(true);
  };

  beforeAll(async () => {
    [{ model }] = await buildAllModels(['plover']);
    stand();
  }, 60000);

  it('has the back axle in the middle of the chain’s sprocket, the engine’s sprocket staying put', () => {
    stand();
    expect(at(part('chainRearSprocket')).setX(0).distanceTo(at(part('wheel_rl')))).toBeLessThan(0.001);
    const engine = part('chainFrontSprocket');
    expect(at(engine).distanceTo(engine.position)).toBeLessThan(0.001);
    expect(Math.abs(part('chainDrive').scale.y - 1)).toBeLessThan(0.06); // near enough its drawn length
  });

  it.each([-1, 0, 1])('has its lower legs in line with the shrouds, up inside them, the gaiters down to them, the bars at %s of their lock', (side) => {
    stand(side * lock);
    const [wheel, bars] = [part('wheel_fl'), part('handlebars')];
    const [lo, hi] = PLOVER_FORK.gaiter;
    for (const s of [1, -1]) {
      const leg = (y) => at(wheel, s * PLOVER_FORK.x, y - PLOVER_WHEELS.radius, forkZ(y) - PLOVER_WHEELS.frontZ);
      const tube = (y) => at(bars, s * PLOVER_FORK.x, y - PLOVER_BARS_AT[1], forkZ(y) - PLOVER_BARS_AT[2]);
      const line = new THREE.Line3(tube(hi), tube(PLOVER_FORK.upperTop));
      for (const y of [0.32, PLOVER_FORK.lowerTop]) expect(line.closestPointToPoint(leg(y), false, new THREE.Vector3()).distanceTo(leg(y))).toBeLessThan(0.001);
      expect(leg(PLOVER_FORK.lowerTop).y).toBeGreaterThan(hi + 0.06);
      expect(leg(PLOVER_FORK.lowerTop).y).toBeLessThan(PLOVER_FORK.lowerYoke); // and never up through the yoke
      const box = new THREE.Box3().setFromObject(part('gaiters'), true);
      expect(Math.abs(box.min.y - leg(lo).y), 'the gaiters’ feet').toBeLessThan(0.02);
    }
    stand();
  });

  it('keeps both tyres out of the mudguards and off the frame, the engine and the exhaust, at either lock', () => {
    const into = new Map();
    let tried = 0;
    for (const side of [-1, 0, 1]) {
      stand(side * lock);
      for (const name of ['wheel_fl', 'wheel_rl']) {
        const mine = new Set();
        part(name).traverse((o) => mine.add(o));
        const rest = solids(model, mine);
        const tyre = part(name).getObjectByName('spin').children.find((o) => o.geometry.userData.tyre || new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y > 0.6);
        const pos = tyre.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          tried++;
          const { depth, what } = rest.depth(tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
          if (depth > 0.002) into.set(`${name} in ${what} at ${side}`, Math.max(depth, into.get(`${name} in ${what} at ${side}`) ?? 0));
        }
        // The mudguards are skins: nothing of one between the axle and the tread, or within 3 mm past it.
        const axle = part(name).getWorldPosition(new THREE.Vector3());
        const ray = new THREE.Raycaster();
        const fender = part(name === 'wheel_fl' ? 'frontFender' : 'rearFender');
        const [was, both] = [fender.material.side, THREE.DoubleSide];
        fender.material.side = both;
        for (let i = 0; i < pos.count; i += 11) {
          const p = tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
          const far = p.distanceTo(axle);
          ray.set(axle, p.sub(axle).normalize());
          ray.far = far + 0.003;
          if (ray.intersectObject(fender, false).length) into.set(`${name} through its mudguard at ${side}`, p.toArray().map((v) => v.toFixed(2)).join());
        }
        fender.material.side = was;
      }
    }
    stand();
    expect(tried).toBeGreaterThan(500);
    expect([...into]).toEqual([]);
  }, 60000);
});
