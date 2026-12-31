import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { chances } from '../src/core/random.ts';

// The old bike's centre stand in play (#2340): the bike built as the game builds it and stood on flat ground on its own springs. Parked, its stand is down with
// both feet on the ground; ridden, wheeled along, towed, carried or on its side it is folded up under the frame, clear of the ground and the back wheel.

let mods;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.ts')), ...(await import('../src/vehicle/quadUnit.ts')), ...(await import('../src/engine/engineModel.ts')),
    ...(await import('../src/engine/engineParams.ts')), ...(await import('../src/vehicle/quadSpecs.ts')), ...(await import('../src/vehicle/vehiclePictures.ts')),
  };
}, 60000);

const DT = 1 / 60;
/** A bike on level ground at y 0, and `run(seconds)`, the physics and the drawing in step. */
function plover() {
  const { Quad, quadOptions, EngineModel, DEFAULT_ENGINE_PARAMS, PLOVER_SPEC } = mods;
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0));
  const world = { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 };
  const scene = new THREE.Scene();
  const q = new Quad({
    luck: chances(1, 'test'), scene, physics, RAPIER, world, spawn: { x: 0, y: 0.5, z: 0, yaw: 0 },
    engine: new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...PLOVER_SPEC.engine }, { random: () => 0.5 }), ...quadOptions(PLOVER_SPEC),
  });
  if (!q.model.parent) scene.add(q.model);
  const run = (seconds, each = () => {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      q.fixedUpdate(DT);
      physics.step();
      q.recordTransform();
      q.update(DT, 1, null);
      each();
    }
    q.model.updateMatrixWorld(true);
  };
  return { q, run };
}
/** What is drawn of the stand, in the world; empty if nothing is. */
const standBox = (model) => new THREE.Box3().setFromObject(model.getObjectByName('stand'), true);
/** The lowest it comes on one side, over what of it is out at the feet. */
function footY(model, side) {
  let low = Infinity;
  model.updateMatrixWorld(true);
  model.getObjectByName('stand').traverse((o) => {
    if (!o.isMesh) return;
    const { position } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      if (p.x * side > 0.06) low = Math.min(low, p.y);
    }
  });
  return low;
}
const isDown = (model) => {
  for (const side of [1, -1]) expect(Math.abs(footY(model, side)), `the foot on side ${side}, off the ground`).toBeLessThan(0.004);
  expect(standBox(model).getCenter(new THREE.Vector3()).z, 'its legs forward of its pivot').toBeGreaterThan(model.getObjectByName('stand').getWorldPosition(new THREE.Vector3()).z);
};
const isUp = (model) => {
  const box = standBox(model);
  expect(box.min.y, 'clear of the ground').toBeGreaterThan(0.06);
  expect(box.max.y, 'under the frame').toBeLessThan(0.2);
  expect(box.min.z, 'ahead of the back wheel').toBeGreaterThan(-0.655 + 0.31 + 0.05);
};
/** A girl at the controls, doing nothing. */
const girl = () => ({ controls: { throttle: 0, brake: 1, steer: 0, reverse: false } });
/** Your keys, none held. */
const keys = () => new Proxy({ wasPressed: () => false, isDown: () => false, takeWheelSteps: () => 0 }, { get: (t, k) => (k in t ? t[k] : () => 0) });

describe('the old bike’s centre stand', () => {
  it('is down from its first frame as the farm loads, with no swing, and stands on the ground when the springs have settled', () => {
    const { q, run } = plover();
    run(DT);
    expect(q.stand.moving).toBe(false);
    run(2);
    isDown(q.model);
    expect(q.stand.moving).toBe(false);
  });

  it('has the wheels as far up as its numbers say when it is parked', async () => {
    const { PLOVER_STOOD, PLOVER_WHEELS } = await import('../src/vehicle/ploverBody.ts');
    const { q, run } = plover();
    run(2);
    for (const y of q.wheelHeights) expect(Math.abs(y - PLOVER_WHEELS.radius - PLOVER_STOOD)).toBeLessThan(0.01);
  });

  it.each([['you get', (q, on) => q.setRider(on ? {} : null, on ? keys() : null)], ['a girl gets', (q, on) => q.setDriver(on ? girl() : null)]])('folds up as %s on and goes down again after, smoothly, never into the ground', (_, mount) => {
    const { q, run } = plover();
    run(2);
    for (const on of [true, false]) {
      mount(q, on);
      let last = q.model.getObjectByName('stand').rotation.x;
      const steps = [];
      let low = Infinity;
      run(1.5, () => {
        const now = q.model.getObjectByName('stand').rotation.x;
        steps.push(Math.abs(now - last));
        last = now;
        low = Math.min(low, footY(q.model, 1), footY(q.model, -1));
      });
      expect(Math.max(...steps), 'a jump').toBeLessThan(0.12);
      expect(steps.filter((s) => s > 0).length, 'frames it swings for').toBeGreaterThan(15);
      expect(low, 'into the ground').toBeGreaterThan(-0.004);
      (on ? isUp : isDown)(q.model);
    }
  });

  it.each([
    ['wheeled along', (q) => { q.pushDir = 1; }], ['towed', (q) => { q.towed = true; }],
    ['held on a trailer', (q) => { q.pinned = { pos: q.model.position.clone(), quat: q.model.quaternion.clone() }; }],
  ])('is folded while the bike is %s', (_, set) => {
    const { q, run } = plover();
    run(2);
    set(q);
    run(1);
    isUp(q.model);
  });

  it('is folded with the bike on its side', () => {
    const { q, run } = plover();
    run(2);
    vi.spyOn(q, 'isTipped', 'get').mockReturnValue(true);
    run(1);
    isUp(q.model);
  });

  it('has the still merge put the bike back whole for all of its swing, and leaves it be after (#1402)', () => {
    const { q, run } = plover();
    run(2);
    expect(q.stirred()).toBe(false);
    q.towed = true; // (which stirs nothing itself)
    const stirs = [];
    run(1, () => stirs.push([q.stand.moving, q.stirred()]));
    expect(stirs.filter(([moving]) => moving).length).toBeGreaterThan(15);
    for (const [moving, stirred] of stirs) expect(stirred).toBe(moving);
  });

  it('stays down while it is worked on at the bench', () => {
    const { q, run } = plover();
    run(2);
    q.inHand = true;
    run(1);
    isDown(q.model);
  });

  it('is down in its small ad’s picture, on the ground its tyres are on', () => {
    const { model } = mods.pictureModel(mods.PLOVER_SPEC);
    isDown(model);
    expect(Math.abs(new THREE.Box3().setFromObject(model.getObjectByName('wheel_rl').getObjectByName('spin'), true).min.y)).toBeLessThan(0.004);
  });

  it('has a black spring by its left leg, all of it, and legs that are not', () => {
    const { model } = mods.pictureModel(mods.PLOVER_SPEC);
    const [mesh] = model.getObjectByName('stand').children;
    const { position, color } = mesh.geometry.attributes;
    const [black, green] = [[], []];
    for (let i = 0; i < position.count; i++) (Math.max(color.getX(i), color.getY(i), color.getZ(i)) <= 0.11 ? black : green).push(new THREE.Vector3().fromBufferAttribute(position, i));
    const box = new THREE.Box3().setFromPoints(black);
    expect(box.min.x).toBeGreaterThan(0.025); // none of it on the other leg, the bar's far end or a foot
    expect(box.max.x).toBeLessThan(0.055);
    expect(box.max.y - box.min.y).toBeGreaterThan(0.05);
    expect(green.some((p) => box.clone().expandByScalar(-0.006).containsPoint(p)), 'green in the spring').toBe(false);
  });

  it('is on no other vehicle but the farm bike, which has one a side (tests/shepherdStand.test.js)', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    expect(ALL_SPECS.filter((s) => mods.pictureModel(s).model.userData.stand).map((s) => s.id).sort()).toEqual(['plover', 'shepherd']);
  }, 60000);
});
