import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { chances } from '../src/core/random.ts';

// A parked vehicle is taken out of the still merge whole the moment anything is done to it (#1402): the Bruin built as the game builds it, so these fail
// if quad.ts stops telling far detail that it is cranked, its key or choke worked, mounted, pushed or open at the bench.

let mods;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  mods = {
    ...(await import('../src/vehicle/quad.ts')),
    ...(await import('../src/engine/engineModel.ts')),
    ...(await import('../src/vehicle/vehicleParams.ts')),
    ...(await import('../src/vehicle/quadSpecs.ts')),
    ...(await import('../src/vehicle/fuelSystem.ts')),
    ...(await import('../src/vehicle/controls.ts')),
    ...(await import('../src/engine/engineParams.ts')),
  };
}, 60000);

// The Bruin, with the arguments QuadUnit gives it, on flat ground, and a far detail that notes each stir.
function bruin() {
  const { Quad, EngineModel, DEFAULT_VEHICLE_PARAMS, QUAD_SPECS, DEFAULT_FUEL_PARAMS, DEFAULT_CONTROLS_PARAMS, DEFAULT_ENGINE_PARAMS } = mods;
  const spec = QUAD_SPECS.find((s) => s.id === 'bruin');
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  physics.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0));
  const stirred = [];
  const farDetail = { wake: () => {}, stir: (root) => stirred.push(root) };
  const world = { heightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0, farDetail };
  const scene = new THREE.Scene();
  const q = new Quad({
    luck: chances(1, 'test'), scene, physics, RAPIER, world, spawn: { x: 0, y: 0.6, z: 0, yaw: 0 },
    engine: new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 }),
    params: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, bodyColor: spec.bodyColor, dashStyle: spec.dashStyle, style: spec.style,
    reverseStyle: spec.reverseStyle, chokeStyle: spec.chokeStyle, barLights: spec.barLights || false, tapStyle: spec.tapStyle,
    drive: spec.driveSwitch ? { lock: !!spec.diffLock } : null, controlsParams: { ...DEFAULT_CONTROLS_PARAMS }, fuelParams: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel },
  });
  if (!q.model.parent) scene.add(q.model);
  q.fixedUpdate(1 / 60);
  physics.step();
  /** How many frames of `n` stirred it. */
  const frames = (n = 1) => {
    const was = stirred.length;
    for (let i = 0; i < n; i++) q.update(1 / 60, 1, null);
    return stirred.length - was;
  };
  return { q, stirred, frames };
}

// A rider's keys with nothing held.
const keys = () => new Proxy({ wasPressed: () => false, isDown: () => false, takeWheelSteps: () => 0 }, { get: (t, k) => (k in t ? t[k] : () => 0) });

describe('a vehicle put somewhere', () => {
  it('reads as being there at once, before a frame has drawn it, so `tp me <vehicle>` straight after stands you beside it', () => {
    const { q } = bruin();
    q.placeAt(12, -7, 1.2);
    expect(q.position.x).toBeCloseTo(12, 5);
    expect(q.position.z).toBeCloseTo(-7, 5);
    expect(q.yaw).toBeCloseTo(1.2, 5);
  });
});

describe('a parked vehicle stirs the still merge at any touch (#1402)', () => {
  it('does not stir it while nobody does anything to it, from its first frame', () => {
    const { frames } = bruin();
    expect(frames(30)).toBe(0);
  });

  it('stirs it the frame its key or choke is worked, and not again while they are left', () => {
    const { q, frames } = bruin();
    frames(2);
    q.engine.toggleIgnition();
    expect(frames(1)).toBe(1);
    expect(frames(5)).toBe(0);
    q.choke = 0.5;
    expect(frames(1)).toBe(1);
    expect(frames(5)).toBe(0);
  });

  it('stirs it the frame its engine starts or stops, and not while it idles: a car idles by the spawn from the start', () => {
    const { q, frames } = bruin();
    frames(2);
    let running = true;
    Object.defineProperty(q.engine, 'isRunning', { get: () => running });
    expect(frames(1)).toBe(1);
    expect(frames(10)).toBe(0);
    running = false;
    expect(frames(1)).toBe(1);
    expect(frames(5)).toBe(0);
  });

  it('stirs it every frame it is cranked, pushed or open at the bench', () => {
    for (const [what, set] of [
      ['cranked', (q) => { q.starter = true; }],
      ['its cord, kickstart or handle drawn', (q) => { q.pullHeld = 0.3; }],
      ['its pull turning it over', (q) => { q.engine.pullLeft = 5; }],
      ['pushed', (q) => { q.pushDir = 1; }],
      ['at the bench', (q) => { q.inHand = true; }],
    ]) {
      const { q, frames } = bruin();
      frames(2);
      set(q);
      expect(frames(10), what).toBe(10);
    }
  });

  it('stirs it the moment it is mounted, the scene\'s child it stands in, and again as they get off, but not while they sit still with it off', () => {
    const { q, stirred, frames } = bruin();
    frames(2);
    q.setRider({}, keys());
    expect(stirred).toHaveLength(1);
    let root = q.model;
    while (root.parent?.parent) root = root.parent;
    expect(stirred[0]).toBe(root);
    expect(frames(1)).toBe(1); // the frame after: someone is aboard who was not
    expect(frames(5)).toBe(0); // sat still with the engine off: the game opens with you in the car, merged as before
    q.setRider(null, null);
    expect(frames(1)).toBe(1);
    expect(frames(5)).toBe(0);
  });
});
