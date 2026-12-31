import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { chances } from '../src/core/random.ts';
import { AG_FORK, AG_WHEELS } from '../src/vehicle/shepherdBody.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';

// The farm bike's two stands and its springs in play (#2339), as the old bike's are (tests/ploverStand.test.js): the bike built as the game builds it and stood on
// flat ground. Parked, both stands are down with their feet flat on the ground; ridden, wheeled along, towed, carried or on its side they are folded back.

let mods;
let SPEC;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.ts')), ...(await import('../src/vehicle/quadUnit.ts')), ...(await import('../src/engine/engineModel.ts')),
    ...(await import('../src/engine/engineParams.ts')), ...(await import('../src/vehicle/quadSpecs.ts')), ...(await import('../src/vehicle/vehiclePictures.ts')),
  };
  SPEC = mods.EXTRA_SPECS.find((s) => s.id === 'shepherd');
}, 60000);

const DT = 1 / 60;
/** The bike on level ground at y 0, and `run(seconds)`, the physics and the drawing in step. */
function shepherd() {
  const { Quad, quadOptions, EngineModel, DEFAULT_ENGINE_PARAMS } = mods;
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0));
  const world = { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 };
  const scene = new THREE.Scene();
  const q = new Quad({
    luck: chances(1, 'test'), scene, physics, RAPIER, world, spawn: { x: 0, y: 0.5, z: 0, yaw: 0 },
    engine: new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...SPEC.engine }, { random: () => 0.5 }), ...quadOptions(SPEC),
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
const legs = (model) => ['standLeft', 'standRight'].map((n) => model.getObjectByName(n));
const boxOf = (o) => new THREE.Box3().setFromObject(o, true);
/** Where a leg's foot is along the bike, from its own middle. */
const footZ = (model, leg) => model.worldToLocal(leg.localToWorld(new THREE.Vector3(0, -0.3, 0))).z;
const isDown = (model) => {
  model.updateMatrixWorld(true);
  for (const leg of legs(model)) {
    expect(Math.abs(boxOf(leg).min.y), `${leg.name}'s foot, off the ground`).toBeLessThan(0.006);
    // Its foot is flat: the lowest of it is as wide as the foot.
    const low = [];
    leg.traverse((o) => { if (o.isMesh) for (let i = 0; i < o.geometry.attributes.position.count; i++) { const p = new THREE.Vector3().fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld); if (p.y < 0.008) low.push(p); } });
    expect(new THREE.Box3().setFromPoints(low).getSize(new THREE.Vector3()).x, `${leg.name}'s foot, flat`).toBeGreaterThan(0.045);
  }
};
const isUp = (model) => {
  model.updateMatrixWorld(true);
  for (const leg of legs(model)) {
    const box = boxOf(leg);
    expect(box.min.y, `${leg.name}, clear of the ground`).toBeGreaterThan(0.17);
    expect(footZ(model, leg), `${leg.name}, folded back`).toBeLessThan(-0.45);
  }
};
const girl = () => ({ controls: { throttle: 0, brake: 1, steer: 0, reverse: false } });
const keys = () => new Proxy({ wasPressed: () => false, isDown: () => false, takeWheelSteps: () => 0 }, { get: (t, k) => (k in t ? t[k] : () => 0) });

describe('the farm bike’s stands', () => {
  it('are both down from its first frame, with no swing, one each side of it, and on the ground when the springs have settled', () => {
    const { q, run } = shepherd();
    run(DT);
    expect(q.stand.moving).toBe(false);
    run(2);
    isDown(q.model);
    const [l, r] = legs(q.model).map((leg) => boxOf(leg).getCenter(new THREE.Vector3()).x);
    expect(l).toBeGreaterThan(0.1);
    expect(r).toBeLessThan(-0.1);
  });

  it.each([['you get', (q, on) => q.setRider(on ? {} : null, on ? keys() : null)], ['a girl gets', (q, on) => q.setDriver(on ? girl() : null)]])('fold back as %s on and go down again after, smoothly, never into the ground', (_, mount) => {
    const { q, run } = shepherd();
    run(2);
    for (const on of [true, false]) {
      mount(q, on);
      const leg = legs(q.model)[0];
      let last = leg.quaternion.clone();
      const steps = [];
      let low = Infinity;
      run(1.5, () => {
        steps.push(leg.quaternion.angleTo(last));
        last = leg.quaternion.clone();
        q.model.updateMatrixWorld(true);
        for (const l of legs(q.model)) low = Math.min(low, boxOf(l).min.y);
      });
      expect(Math.max(...steps), 'a jump').toBeLessThan(0.16);
      expect(steps.filter((s) => s > 1e-4).length, 'frames they swing for').toBeGreaterThan(15);
      expect(low, 'into the ground').toBeGreaterThan(-0.012);
      (on ? isUp : isDown)(q.model);
    }
  });

  it.each([
    ['wheeled along', (q) => { q.pushDir = 1; }], ['towed', (q) => { q.towed = true; }],
    ['held on a trailer', (q) => { q.pinned = { pos: q.model.position.clone(), quat: q.model.quaternion.clone() }; }],
    ['on its side', (q) => { vi.spyOn(q, 'isTipped', 'get').mockReturnValue(true); }],
  ])('are folded while the bike is %s', (_, set) => {
    const { q, run } = shepherd();
    run(2);
    set(q);
    run(1);
    isUp(q.model);
  });

  it('lean over with the bike in a turn, folded, as its body, its seat and the places you and she sit do', () => {
    const { q, run } = shepherd();
    run(2);
    const on = { controls: { throttle: 0, brake: 0, steer: 0, reverse: false } };
    q.setDriver(on);
    run(1);
    q.physics.body.setLinvel({ x: 0, y: 0, z: 8 }, true);
    on.controls.steer = 0.8;
    const parts = ['bodyRoot', 'tank', 'seat', 'standLeft', 'standRight', 'riderAnchor', 'pillionAnchor'].map((n) => q.model.getObjectByName(n));
    const turned = (o) => o.getWorldQuaternion(new THREE.Quaternion());
    const against = (o) => turned(parts[0]).invert().multiply(turned(o)); // how it stands to the body
    q.model.updateMatrixWorld(true);
    const upright = parts.map(against);
    let most = 0;
    let apart = 0;
    run(1.2, () => {
      q.model.updateMatrixWorld(true);
      most = Math.max(most, Math.abs(new THREE.Vector3(1, 0, 0).transformDirection(parts[0].matrixWorld).y));
      parts.forEach((p, i) => { apart = Math.max(apart, against(p).angleTo(upright[i])); });
      for (const leg of legs(q.model)) expect(boxOf(leg).min.y, `${leg.name}, off the ground`).toBeGreaterThan(0.03);
    });
    expect(most, 'how far it leans').toBeGreaterThan(0.2);
    expect(apart, 'a part left behind, radians').toBeLessThan(0.01);
  });

  it('are down in its small ad’s picture', () => isDown(mods.pictureModel(SPEC).model));
});

describe('the farm bike’s springs', () => {
  it('take its wheels up with their fork, gaiters, swing arm, case and chain, all still joined to them', () => {
    const { model } = mods.pictureModel(SPEC);
    const on = (n) => model.getObjectByName(n);
    const place = (up) => {
      for (const [n, z] of [['wheel_fl', AG_WHEELS.frontZ], ['wheel_rl', AG_WHEELS.rearZ]]) on(n).position.set(0, AG_WHEELS.radius + up, z);
      poseSuspension(model, [AG_WHEELS.radius + up, AG_WHEELS.radius + up]);
      model.updateMatrixWorld(true);
      const world = on('bodyRoot').matrixWorld.clone().invert();
      return { front: on('wheel_fl').position.clone(), gaiters: boxOf(on('gaiters')).applyMatrix4(world), arm: new THREE.Box3().setFromPoints([on('swingarm').localToWorld(new THREE.Vector3(0.103, 0.335, -0.65))]).applyMatrix4(world), case: boxOf(on('chainGuard')).applyMatrix4(world) };
    };
    const [a, b] = [place(0), place(0.12)];
    expect(a.front.z - b.front.z).toBeGreaterThan(0.045); // back along the fork's slope
    expect(b.gaiters.min.y - a.gaiters.min.y).toBeGreaterThan(0.09); // squeezed up by the leg under them
    expect(b.gaiters.min.y).toBeLessThan(AG_FORK.lowerTop + 0.12); // and still over its top
    for (const k of ['arm', 'case']) expect(b[k].min.y - a[k].min.y, k).toBeGreaterThan(0.02);
    expect(b.case.max.y).toBeGreaterThan(a.case.max.y + 0.03);
  });
});
