import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { pullCordAt } from '../src/npc/companionControlHands.js';
import { Companion } from '../src/npc/companion.js';

/** A stand-in quad: a model with a cord handle at `x` (its left is +x), and an engine as the cord needs it. */
function quad({ x = 0.3, handle = true, noStarter = false, starterDead = true, pullStart = true } = {}) {
  const model = new THREE.Group();
  if (handle) {
    const h = new THREE.Object3D();
    h.name = 'recoilHandle';
    h.position.set(x, 0.3, 0.1);
    model.add(h);
  }
  return {
    model,
    engine: { params: { pullStart, noStarter }, starterDead },
    localToWorld: (a, b, c) => model.localToWorld(new THREE.Vector3(a, b, c)),
  };
}

describe('standing at the cord to pull it (#193)', () => {
  it('only when she will pull it: no starter, or a flat battery and she would rather pull than give up', () => {
    expect(pullCordAt(quad({ starterDead: true }), true).x).toBeCloseTo(0.3);
    expect(pullCordAt(quad({ starterDead: true }), false)).toBe(null); // she gives up on a flat battery: no walk round to the cord
    expect(pullCordAt(quad({ noStarter: true, starterDead: false }), false).x).toBeCloseTo(0.3); // nothing else will start it
    expect(pullCordAt(quad({ starterDead: false }), true)).toBe(null); // the starter will do
    expect(pullCordAt(quad({ pullStart: false }), true)).toBe(null);
    expect(pullCordAt(quad({ handle: false }), true)).toBe(null);
    expect(pullCordAt(quad({ x: 0.02 }), true)).toBe(null); // in the middle: no side to stand on
  });

  it('puts her on the cord\'s side, facing it, for a girl who pulls; on her near side as before for one who would not', () => {
    const world = { heightAt: () => 0 };
    const q = quad({ x: -0.3 });
    const jess = { world, params: { startPullWhenFlat: 1 }, root: { parent: null }, scene: {}, nearSide: () => 1 };
    const s = Companion.prototype.startPoint.call(jess, q);
    expect(s.side).toBe(-1);
    expect(s.position.x).toBeLessThan(-0.5);
    const amy = { ...jess, params: { startPullWhenFlat: 0 }, root: { parent: jess.scene } };
    const a = Companion.prototype.startPoint.call(amy, quad({ x: -0.3 }));
    expect(a.side).toBe(1); // her near side, by the bars
  });
});
