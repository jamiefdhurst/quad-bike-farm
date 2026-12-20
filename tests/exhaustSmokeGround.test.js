import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS } from '../src/effects/exhaustSmoke.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { stream } from '../src/core/random.ts';

// The smoke asks the ground once a live puff a frame and no more, and a smoke with nothing in the air does nothing (#1782).

const engine = (pulses) => ({
  params: DEFAULT_ENGINE_PARAMS, isRunning: true, temperature: 0.2, dayTemp: 4, throttle: 0.4, mixture: 0, fouling: 0, oilRich: 0, cylinders: 1, pulses, events: [], state: 'running',
});
const STILL = { x: 0, y: 0, z: 0 };

function counted() {
  const ground = { asks: 0 };
  const smoke = new ExhaustSmoke(new THREE.Scene(), () => { ground.asks++; return 0; }, { ...DEFAULT_SMOKE_PARAMS }, stream(1, 'test'));
  const tip = new THREE.Object3D();
  tip.position.set(0, 0.5, 0);
  tip.updateMatrixWorld(true);
  return { smoke, ground, tip };
}
const liveCount = (smoke) => smoke.life.reduce((n, l) => n + (l >= 0 ? 1 : 0), 0);

describe('exhaust smoke and the ground', () => {
  it('asks the ground at most once a live puff a frame', () => {
    const { smoke, ground, tip } = counted();
    for (let f = 0; f < 90; f++) {
      ground.asks = 0;
      smoke.update(1 / 30, engine([{ type: 'fire', strength: 1, t: 0 }, { type: 'fire', strength: 1, t: 0.01 }]), tip, STILL);
      expect(ground.asks).toBeLessThanOrEqual(liveCount(smoke) + 2); // + those that died this frame, which asked once before going
    }
    expect(liveCount(smoke)).toBeGreaterThan(10);
  });

  it('does nothing once the last puff has gone: no asks of the ground and no buffers sent up', () => {
    const { smoke, ground, tip } = counted();
    for (let f = 0; f < 30; f++) smoke.update(1 / 30, engine([{ type: 'fire', strength: 1, t: 0 }]), tip, STILL);
    const off = { ...engine([]), isRunning: false, throttle: 0 };
    for (let f = 0; f < 30 * 12 && liveCount(smoke) > 0; f++) smoke.update(1 / 30, off, tip, STILL);
    expect(liveCount(smoke)).toBe(0);
    smoke.simulate(1 / 30); // the pass that finds none left puts it to sleep
    const version = smoke.geometry.attributes.position.version;
    ground.asks = 0;
    for (let f = 0; f < 30; f++) smoke.simulate(1 / 30);
    expect(ground.asks).toBe(0);
    expect(smoke.geometry.attributes.position.version).toBe(version);
    // And the next puff wakes it.
    smoke.update(1 / 30, engine([{ type: 'fire', strength: 1, t: 0 }]), tip, STILL);
    expect(liveCount(smoke)).toBe(1);
    expect(smoke.size.some((s) => s > 0)).toBe(true);
  });
});
