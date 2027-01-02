import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { sourceFiles, readSource } from '../tools/sourceFiles.mjs';
import { createRandom } from '../src/core/random.ts';

vi.stubGlobal('document', { createElement: () => fakeCanvas() });
const { rockGeometry, laidRock, layStoneUvs, STONE_SHAPE_NAMES } = await import('../src/world/kits/nature.ts');

// How the stone is laid on the farm's rocks (#1686): each triangle takes its texture from one side of the stone. Picked corner by corner, the corners of one
// triangle came from places whole tiles apart, and the texture showed as a pleated band between two sides.

/** The worst of `geo`'s triangles: how many times further apart two of its corners are on the texture than on the stone, a tile being a metre. */
function worst(geo) {
  const [p, uv, index] = [geo.getAttribute('position'), geo.getAttribute('uv'), geo.getIndex()];
  const count = index?.count ?? p.count;
  let most = 0;
  for (let t = 0; t < count; t += 3) {
    const at = [0, 1, 2].map((k) => index?.getX(t + k) ?? t + k);
    for (const [a, b] of [[at[0], at[1]], [at[1], at[2]], [at[2], at[0]]]) {
      const stone = Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b));
      if (stone > 1e-5) most = Math.max(most, Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b)) / stone);
    }
  }
  return most;
}

/** A geometry's triangles as the places, normals and tints of their corners. */
const triangles = (geo) => {
  const index = geo.getIndex();
  return ['position', 'normal', 'color'].map((name) => {
    const a = geo.getAttribute(name);
    return Array.from({ length: index.count }, (_, i) => [a.getX(index.getX(i)), a.getY(index.getX(i)), a.getZ(index.getX(i))]);
  });
};

describe.each(STONE_SHAPE_NAMES)('the stone laid on a %s', (shape) => {
  it('takes each triangle of it from one side, at any detail', () => {
    for (const detail of [0, 1, 2, 3]) for (const seed of [1, 2, 3, 4]) expect(worst(laidRock(createRandom(seed), detail, shape)), `${detail} ${seed}`).toBeLessThan(1.001);
  });

  it('does on one sized first, as the hill\'s are', () => {
    const geo = rockGeometry(createRandom(5), 2, shape).scale(1.5, 0.4, 0.9);
    layStoneUvs(geo, 3.1);
    expect(worst(geo)).toBeLessThan(1.001);
  });

  it('looks over a whole side of it, so none is smeared out to a streak', () => {
    const geo = laidRock(createRandom(3), 2, shape);
    const [p, uv, index] = [geo.getAttribute('position'), geo.getAttribute('uv'), geo.getIndex()];
    let [thin, all] = [0, 0];
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k));
      const v = [a, b, c].map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
      const area = new THREE.Triangle(...v).getArea();
      const tile = Math.abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a))) / 2;
      all += area;
      if (tile < area * 0.4) thin += area;
    }
    expect(thin / all).toBeLessThan(0.06);
  });

  it('changes nothing but where its texture comes from, and draws nothing more', () => {
    const [a, b] = [createRandom(9), createRandom(9)];
    const [bare, laid] = [rockGeometry(a, 2, shape), laidRock(b, 2, shape)];
    expect(triangles(laid)).toEqual(triangles(bare));
    expect(a()).toBe(b());
    expect(laid.getAttribute('position').count).toBeLessThan(bare.getAttribute('position').count * 2);
  });
});

it('leaves no place drawing a rock whose stone it has not laid on', () => {
  // The lane bridge lays its own, square on to each face (`rock` in laneBridge.ts), and a cobble's is drawn down over it (`cobbleGeometry`, in the kit).
  const bare = sourceFiles('src').filter((f) => !/kits\/nature\.ts$|laneBridge\.ts$/.test(f))
    .filter((f) => /\brockGeometry\(/.test(readSource(f)) && !/\blayStoneUvs\(/.test(readSource(f)));
  expect(bare).toEqual([]);
});
