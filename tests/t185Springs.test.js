import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildAllModels } from './helpers/vehicleModels.js';
import { solids } from './helpers/sitSpots.js';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { QuadPhysics } from '../src/vehicle/quadPhysics.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { T185_LAYOUT } from '../src/vehicle/t185Model.ts';
import { forkZ, T185_BARS_AT, T185_FORK, T185_STOOD, T185_WHEELS } from '../src/vehicle/t185Body.ts';

// The old three-wheeler on its springs (#2341). The real one has none, and it is drawn as the real one stands, with its wheels where ours are in play: the fork's
// legs have to slide in the tubes on the bars and the back axle and the chain follow the wheels, whichever way the bars are turned, hanging or right down.

const SPEC = EXTRA_SPECS.find((s) => s.id === 't185');
const lock = (SPEC.vehicle.maxSteerDeg * Math.PI) / 180;
const HANGING = T185_WHEELS.radius;
const ROOM = 0.125; // how far up the real mudguards leave a tyre: about 4 cm past where it stands. A harder landing takes it up through them, as it did from standing before (#2341)
const TRAVEL = SPEC.vehicle.maxSuspensionTravel ?? DEFAULT_VEHICLE_PARAMS.maxSuspensionTravel;

it('is drawn with its wheels where they stand against the body in play', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  world.createCollider(RAPIER.ColliderDesc.cuboid(300, 0.5, 300).setTranslation(0, -0.5, 0));
  const quad = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS, ...SPEC.vehicle }, { x: 0, y: 0.4, z: 0, yaw: 0 }, 1, T185_LAYOUT);
  for (let i = 0; i < 400; i++) {
    quad.applyControls({ driveForce: 0, brake: 0, steer: 0, dt: 1 / 60 });
    quad.update(1 / 60);
    world.step();
  }
  const down = 0.4 - quad.body.translation().y; // how far it has settled from where its springs hang
  expect(Math.abs(down - T185_STOOD)).toBeLessThan(0.008);
});

describe.each([['hanging', 0], ['stood on its wheels', T185_STOOD], ['at the bottom of its travel (its mudguard checked only to the 12.5 cm it clears)', TRAVEL]])('the old three-wheeler %s', (_, lift) => {
  let model;
  const part = (name) => model.getObjectByName(name);
  const at = (o, x = 0, y = 0, z = 0) => part('bodyRoot').worldToLocal(o.localToWorld(new THREE.Vector3(x, y, z)));
  /** Puts the wheels where quad.ts does, the bars turned by `turn` and the back left wheel up by `tip` more than the right, and poses the springs. */
  const stand = (turn = 0, tip = 0, up = lift) => {
    const heights = T185_LAYOUT.wheels.map((w) => {
      const o = part(w.name);
      const y = HANGING + up + (w.front ? 0 : Math.sign(w.x) * tip);
      o.position.set(w.x, y, w.z);
      if (!w.front) return y;
      o.rotation.y = part('handlebars').rotation.y = turn;
      o.position.x += (w.z - T185_BARS_AT[2]) * Math.sin(turn);
      o.position.z += (w.z - T185_BARS_AT[2]) * (Math.cos(turn) - 1);
      return y;
    });
    poseSuspension(model, heights);
    model.updateMatrixWorld(true);
  };

  beforeAll(async () => {
    [{ model }] = await buildAllModels(['t185']);
    stand();
  }, 60000);

  it('has the back axle between the wheels, level or one up, and the chain on it, the engine’s sprocket staying put', () => {
    for (const tip of [0, 0.02]) {
      stand(0, tip);
      const middle = at(part('wheel_rl')).add(at(part('wheel_rr'))).divideScalar(2);
      expect(at(part('axleHousing')).distanceTo(middle)).toBeLessThan(0.001);
      expect(at(part('chainRearSprocket')).setX(0).distanceTo(middle)).toBeLessThan(0.001);
      const end = at(part('axleHousing'), T185_WHEELS.halfTrack);
      expect(end.distanceTo(at(part('wheel_rl')))).toBeLessThan(0.002);
      const engine = part('chainFrontSprocket');
      expect(at(engine).distanceTo(engine.position)).toBeLessThan(0.001);
    }
    stand();
  });

  it.each([-1, 0, 1])('has its legs in line with the tubes and up inside them, and never out of the top, the bars at %s of their lock', (side) => {
    stand(side * lock);
    const { tube, clamp, legs } = T185_FORK;
    for (const s of [1, -1]) {
      const leg = (y) => at(part('wheel_fl'), s * tube.x, y - T185_WHEELS.radius, forkZ(y) - T185_WHEELS.frontZ);
      const on = (y) => at(part('handlebars'), s * tube.x, y + T185_STOOD - T185_BARS_AT[1], forkZ(y) - T185_BARS_AT[2]);
      const line = new THREE.Line3(on(tube.y0), on(tube.y1));
      const top = leg(legs.at(-1)[1]);
      expect(line.closestPointToPoint(top, false, new THREE.Vector3()).distanceTo(top)).toBeLessThan(0.001);
      expect(top.y).toBeGreaterThan(on(tube.y0).y + 0.01);
      expect(top.y).toBeLessThan(on(clamp).y + 0.02);
    }
    stand();
  });

  it('keeps its tyres out of the red mudguards and off the frame, the engine and the exhaust, at either lock, for as far up as the real one has room', () => {
    const into = new Map();
    let tried = 0;
    for (const side of [-1, 0, 1]) {
      stand(side * lock, 0, Math.min(lift, ROOM));
      for (const name of side ? ['wheel_fl'] : ['wheel_fl', 'wheel_rl', 'wheel_rr']) {
        const mine = new Set();
        part(name).traverse((o) => mine.add(o));
        // The real one's wheels don't rise, so near the top of ours a tyre is up in the soft black flaps and nothing else.
        for (const f of model.getObjectsByProperty('name', 'flare')) mine.add(f);
        part('axleHousing').parent.traverse((o) => mine.add(o)); // and the axle is what it is on
        const rest = solids(model, mine);
        const tyre = part(name).getObjectByName('spin').children.find((o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y > 0.55);
        const pos = tyre.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 5) {
          tried++;
          const { depth, what } = rest.depth(tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
          if (depth > 0.002) into.set(`${name} in ${what} at ${side}`, Math.max(depth, into.get(`${name} in ${what} at ${side}`) ?? 0));
        }
        const axle = part(name).getWorldPosition(new THREE.Vector3());
        const ray = new THREE.Raycaster();
        const fender = part(name === 'wheel_fl' ? 'frontFender' : 'rearBody');
        for (let i = 0; i < pos.count; i += 11) {
          const p = tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
          const far = p.distanceTo(axle);
          ray.set(axle, p.sub(axle).normalize());
          ray.far = far + 0.003;
          if (ray.intersectObject(fender, false).length) into.set(`${name} through its mudguard at ${side}`, p.toArray().map((v) => v.toFixed(2)).join());
        }
      }
    }
    stand();
    expect(tried).toBeGreaterThan(500);
    expect([...into]).toEqual([]);
  }, 60000);

  it('keeps what turns with the bars off the tank and the frame, at either lock', () => {
    const into = new Map();
    for (const side of [-1, -0.5, 0.5, 1]) {
      stand(side * lock);
      const mine = new Set();
      for (const name of ['handlebars', 'wheel_fl']) part(name).traverse((o) => mine.add(o));
      const rest = solids(model, mine);
      part('handlebars').traverse((o) => {
        if (!o.isMesh || !o.visible || /Beam|Halo|Cable/.test(o.name)) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 4) {
          const p = o.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
          if (Math.abs(p.x) < 0.05 && p.y > 0.6) continue; // the stem and its bridges are on the frame's head
          const { depth, what } = rest.depth(p);
          if (depth > 0.003) into.set(`${o.name || o.material.color.getHexString()} in ${what} at ${side}`, Math.max(depth, into.get(`${o.name || o.material.color.getHexString()} in ${what} at ${side}`) ?? 0));
        }
      });
    }
    stand();
    expect([...into]).toEqual([]);
  }, 60000);
});
