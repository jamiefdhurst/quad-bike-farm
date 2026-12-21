import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PuffPool, SMOKE_SHAPE, DUST_SHAPE } from '../src/effects/puffKit.ts';
import { stream } from '../src/core/random.ts';

// The puff kit's pool (#1896): one pool of soft particles with a rise, a spread, a fade and a colour, kept off the ground, which the smoke, the
// steam and the dust are made of. Everything it draws is made when it is.

const PARAMS = { opacity: 1, lifeMin: 2, lifeMax: 2, startSize: 0.1, endSize: 2, drag: 2, buoyancy: 0.6, windX: 0, windZ: 0, spread: 0, dripSize: 0.02 };
const pool = (shape = SMOKE_SHAPE, ground = () => 0, params = {}) => new PuffPool(new THREE.Scene(), ground, { ...PARAMS, ...params }, stream(1, 'puffKit'), shape);
const run = (p, seconds, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) p.simulate(dt); };

describe('the puff pool (#1896)', () => {
  it('builds nothing once it is made: puffing and moving them uses the same buffers and material', () => {
    const p = pool();
    const { geometry, material, points } = p;
    const arrays = Object.values(geometry.attributes).map((a) => a.array);
    for (let i = 0; i < SMOKE_SHAPE.max * 2; i++) p.emit(0, 1, 0, 0, 1, 0, 0, 2, 1, 0.5);
    run(p, 1);
    expect(p.geometry).toBe(geometry);
    expect(p.material).toBe(material);
    expect(p.points).toBe(points);
    expect(Object.values(geometry.attributes).map((a) => a.array)).toEqual(arrays);
    expect(arrays.every((a, i) => a === Object.values(geometry.attributes)[i].array)).toBe(true);
  });

  it('takes the oldest puff\'s place when it is full', () => {
    const p = pool();
    for (let i = 0; i < SMOKE_SHAPE.max + 3; i++) p.emit(i, 1, 0, 0, 0, 0, 0, 5, 1, 0.5);
    expect(p.pos[0]).toBe(SMOKE_SHAPE.max);
    expect(p.pos[3 * 3]).toBe(3);
  });

  it('rises, swells and fades out over its life, after a quick fade in', () => {
    const p = pool();
    p.emit(0, 1, 0, 0, 0, 0, 0, 2, 1, 0.5);
    p.simulate(0.02);
    const early = p.alpha[0];
    run(p, 0.3);
    const full = p.alpha[0];
    const size = p.size[0];
    const y = p.pos[1];
    run(p, 1);
    expect(early).toBeLessThan(full); // fading in
    expect(p.alpha[0]).toBeLessThan(full); // and out
    expect(p.size[0]).toBeGreaterThan(size);
    expect(p.pos[1]).toBeGreaterThan(y); // warm, it rises
    run(p, 1);
    expect(p.life[0]).toBe(-1);
  });

  it('spreads into the wind', () => {
    const p = pool(SMOKE_SHAPE, () => 0, { windX: 2, buoyancy: 0 });
    p.emit(0, 1, 0, 0, 0, 0, 0, 3, 1, 0.5);
    run(p, 1.5);
    expect(p.vel[0]).toBeGreaterThan(1.8); // nearly the wind's own speed after a second and a half
    expect(p.pos[0]).toBeGreaterThan(1);
  });

  it('rolls along the ground\'s grid rather than sinking into it, and a dust pool drifts downwind with age instead', () => {
    const ground = (x) => 1 + x * 0.5; // rising ground ahead
    const p = pool(SMOKE_SHAPE, ground, { windX: 2, buoyancy: -1 });
    p.emit(0, 1, 0, 0, 0, 0, 0, 3, 1, 0.5);
    for (let f = 0; f < 60; f++) {
      p.simulate(1 / 30);
      expect(p.pos[1]).toBeGreaterThanOrEqual(ground(p.pos[0]) + p.size[0] * 0.5 - 1e-6);
    }
    const d = pool(DUST_SHAPE);
    d.wind = { x: 1, z: 0 };
    d.emit(0, 1, 0, 0, 0, 0, 0, 3, 1, 1);
    run(d, 2);
    expect(d.pos[0]).toBeGreaterThan(0.5);
  });

  it('lets a drop fall until it lands', () => {
    const p = pool();
    p.emit(0, 1, 0, 0, 0, 0, 0, 3, 0.9, 0.7, true);
    run(p, 0.2);
    expect(p.pos[1]).toBeLessThan(1);
    expect(p.size[0]).toBeCloseTo(PARAMS.dripSize, 6);
    run(p, 1);
    expect(p.life[0]).toBe(-1);
  });

  it('sleeps with nothing in the air: not drawn, and its buffers not sent up', () => {
    const p = pool();
    p.emit(0, 1, 0, 0, 0, 0, 0, 0.5, 1, 0.5);
    p.simulate(0.1);
    expect(p.points.visible).toBe(true);
    run(p, 1);
    expect(p.awake).toBe(false);
    expect(p.points.visible).toBe(false);
    const version = p.geometry.attributes.position.version;
    run(p, 1);
    expect(p.geometry.attributes.position.version).toBe(version);
  });

  it('draws the dust with its own edge and the smoke with its own, each lit by a light the weather can dim', () => {
    expect(pool(DUST_SHAPE).material.defines).toHaveProperty('DUST_EDGE');
    expect(pool().material.defines).not.toHaveProperty('DUST_EDGE');
    for (const shape of [SMOKE_SHAPE, DUST_SHAPE]) expect(pool(shape).material.uniforms.uLight.value.getHex()).toBe(shape.light);
  });
});
