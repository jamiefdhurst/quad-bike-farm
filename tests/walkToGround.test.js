// A girl sent to a point with no height of its own walks to it on the ground, so where she looks as she goes has a height too: the
// gate climb's { x, z } once left both girls' necks and heads NaN for the rest of the game.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Companion } from '../src/npc/companion.js';

const sent = (point) => {
  let data = null;
  const girl = { world: { heightAt: (x, z) => 0.1 * x - 0.05 * z }, fsm: { transition: (name, d) => (data = { name, ...d }) } };
  Companion.prototype.walkTo.call(girl, point, 1);
  return data;
};

describe('walkTo', () => {
  it('puts a point with no height on the ground', () => {
    const d = sent({ x: 20, z: -10 });
    expect(d.name).toBe('walking');
    const { position, facing } = d.target();
    expect(position.toArray()).toEqual([20, 2.5, -10]);
    expect(facing).toBe(1);
  });

  it('keeps a point that has one', () => {
    const at = new THREE.Vector3(3, 7, 4);
    expect(sent(at).target().position).toBe(at);
  });
});
