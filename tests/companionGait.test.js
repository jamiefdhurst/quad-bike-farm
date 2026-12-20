import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { Companion, STATES } from '../src/npc/companion.ts';
import { DEFAULT_GAIT_PARAMS as P, slipSeconds } from '../src/npc/groundGait.ts';
import { chances } from '../src/core/random.ts';

// The ground in her walk as the companion does it (#190): a stand-in girl walking on flat ground at height 2, her steps fed to
// stepGait as the walking state does, with no ground reader (so dry and calm unless a slip is forced).

function girl() {
  const play = vi.fn();
  const her = Object.assign(Object.create(Companion.prototype), {
    chance: chances(1, 'test'),
    root: new THREE.Object3D(),
    heading: 0,
    world: { heightAt: () => 2 },
    rig: { play, setTimeScale: () => {} },
    params: { slipCatch: 0.7 },
    fsm: { is: () => false },
    react: vi.fn(() => true),
    ground: null,
  });
  her.root.position.set(0, 2, 0);
  return { her, play };
}

/** She walks a stride on, a frame at a time, then stands still for `seconds`; returns whether stepGait had her down each frame. */
function walkOn(her, seconds = 0) {
  const downs = [];
  her.stepGait(0.016); // where she is now
  her.root.position.z += P.stride + 0.01;
  downs.push(her.stepGait(0.016));
  for (let t = 0; t < seconds; t += 0.05) downs.push(her.stepGait(0.05));
  return downs;
}

describe('her walk on the ground, in the companion (#190)', () => {
  it('a slip she does not catch stops her, rolls her onto her side above the ground, and stands her up to walk on', () => {
    const { her, play } = girl();
    her.slipNext(false);
    const downs = walkOn(her, P.downSeconds + 0.3);
    expect(her.react).toHaveBeenCalledWith('slip', expect.objectContaining({ force: true }));
    expect(play).toHaveBeenCalledWith('Idle', expect.anything());
    expect(downs.at(-1)).toBe(true); // the walking state doesn't move her on
    expect(her.root.position.y).toBeGreaterThan(2.1);
    expect(Math.abs(new THREE.Euler().setFromQuaternion(her.root.quaternion, 'YXZ').z)).toBeGreaterThan(1.2);
    for (let t = 0; t < slipSeconds(false, P); t += 0.05) her.stepGait(0.05);
    expect(her.gait.slip).toBe(null);
    expect(her.root.position.y).toBe(2);
    expect(her.root.rotation.z).toBe(0);
    expect(play).toHaveBeenLastCalledWith('Walking', expect.anything());
  });

  it('called away while she is down, she is stood up on the ground at once', () => {
    const { her } = girl();
    her.slipNext(false);
    walkOn(her, P.downSeconds + 0.2);
    expect(her.root.position.y).toBeGreaterThan(2.1);
    STATES.walking.exit.call(her);
    expect(her.gait.slip).toBe(null);
    expect(her.root.position.y).toBe(2);
    expect(Math.abs(new THREE.Euler().setFromQuaternion(her.root.quaternion, 'YXZ').z)).toBeLessThan(1e-9);
  });

  it('a slip she catches leaves her clip alone, so her stride carries on where it was', () => {
    const { her, play } = girl();
    her.slipNext(true);
    const downs = walkOn(her, P.catchSeconds + 0.3);
    expect(her.react).toHaveBeenCalledWith('slip', expect.anything());
    expect(her.gait.slip).toBe(null);
    expect(downs.every((d) => d === false)).toBe(true);
    expect(play).not.toHaveBeenCalled();
    expect(her.root.position.y).toBe(2);
  });

  it('picks round a puddle the game says is in her way', () => {
    const { her } = girl();
    her.ground = { puddles: () => [{ x: 0.3, z: 3 }], water: 1.36 };
    expect(her.puddleTurn({ x: 0, z: 0 }, 0, { x: 0, z: 20 }).turn).toBeLessThan(-0.2);
    her.ground = null;
    expect(her.puddleTurn({ x: 0, z: 0 }, 0, { x: 0, z: 20 }).turn).toBe(0);
  });
});
