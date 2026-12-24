import { describe, it, expect, vi, beforeAll } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { stoneTexture, STONE_KINDS, HARDCORE_TILE } from '../src/world/kits/stone.ts';
import { hardcoreStones, WHEEL_LINE_OFFSET, WHEEL_LINE_HALF } from '../src/world/hardcoreTrack.ts';
import { createRandom } from '../src/core/random.ts';

// The stone tracks' hardcore (#1447): a texture of their own laid along them, and loose stones at the edges and on the crown, never in a wheel line.

/** A road's samples a metre apart along `points` ([x, z] corners), each with its way along (tx, tz) and its distance (s). */
function samplesAlong(points) {
  const out = [];
  let s = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < len; d += 1) out.push({ x: ax + ((bx - ax) * d) / len, z: az + ((bz - az) * d) / len, tx: (bx - ax) / len, tz: (bz - az) / len, s: s + d });
    s += len;
  }
  return out;
}

/** Points every 2 degrees round a quarter bend of radius `r` about (cx, cz), from due south of it to due east, as the road network smooths its corners. */
const bend = (cx, cz, r, n) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + ((i + 1) / n) * (Math.PI / 2); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });

/** How far across the road (x, z) is from its middle, signed, from the nearest sample. */
function acrossOf(samples, x, z) {
  let best = null;
  for (const p of samples) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (!best || d < best.d) best = { d, p };
  }
  const { p } = best;
  return -(x - p.x) * p.tz + (z - p.z) * p.tx;
}

describe('the stone tracks\' hardcore (#1447)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('is a kind of the stone kit, built as a strip across the track that repeats along it', () => {
    expect(STONE_KINDS).toContain('hardcore');
    const tex = stoneTexture(createRandom(3), 'hardcore');
    expect(tex.image.width).toBeGreaterThan(0);
    expect(tex.image.height).toBe(tex.image.width * (HARDCORE_TILE.along / HARDCORE_TILE.across));
    expect(HARDCORE_TILE.across / 2).toBeGreaterThan(WHEEL_LINE_OFFSET + WHEEL_LINE_HALF); // both wheel lines lie on it
  });

  it('lays loose stones along the edges and the crown, and none in a wheel line', () => {
    const road = { halfWidth: 1.75, samples: samplesAlong([[0, 0], [120, 0], ...bend(120, 60, 60, 40), [180, 200]]) };
    const stones = hardcoreStones(road, createRandom(7));
    expect(stones.length).toBeGreaterThan(150);
    let edge = 0;
    let crown = 0;
    for (const st of stones) {
      const across = Math.abs(acrossOf(road.samples, st.x, st.z));
      expect(Math.abs(across - WHEEL_LINE_OFFSET), `a stone ${st.size} m across at ${across.toFixed(2)} m from the middle`).toBeGreaterThan(WHEEL_LINE_HALF + st.size / 2);
      if (across > road.halfWidth - 0.5) edge++;
      if (across < 0.4) crown++;
    }
    expect(edge).toBeGreaterThan(stones.length * 0.5); // most at the edges, where the wheels throw them
    expect(crown).toBeGreaterThan(10); // and some loose on the crown
  });

  it('deals the same stones from the same stream', () => {
    const road = { halfWidth: 1.75, samples: samplesAlong([[0, 0], [60, 0]]) };
    expect(hardcoreStones(road, createRandom(9))).toEqual(hardcoreStones(road, createRandom(9)));
  });
});

describe('where a stone track leaves the yard (#1447)', () => {
  it('starts its trodden earth and its hardcore where it comes off the slab, not under the concrete', async () => {
    const { offSlab } = await import('../src/world/roads.ts');
    const samples = samplesAlong([[26, -45], [26, -60]]);
    const road = { samples, length: samples[samples.length - 1].s };
    const [from, to] = offSlab(road, { minX: -95, minZ: -48, maxX: 95, maxZ: 50 });
    expect(from).toBeGreaterThanOrEqual(3);
    expect(from).toBeLessThan(4.5);
    expect(to).toBe(road.length);
    expect(offSlab(road, null)).toEqual([0, road.length]);
  });
});

describe('the potholes\' water (#1447)', () => {
  it('lies over each pothole a little above the ground, facing up, its UVs 0 to 1', async () => {
    const { potholeWater } = await import('../src/world/hardcoreTrack.ts');
    for (const tilt of [0, 1.1, 2.6, -2]) {
      const mesh = potholeWater({ x: 5, z: -3, r: 0.4, tilt }, () => 2);
      const pos = mesh.geometry.getAttribute('position');
      const normal = mesh.geometry.getAttribute('normal');
      const uv = mesh.geometry.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        expect(pos.getY(i)).toBeCloseTo(2.05, 5);
        expect(Math.hypot(pos.getX(i), pos.getZ(i))).toBeLessThan(0.4 * 2.2);
        expect(normal.getY(i)).toBeGreaterThan(0.99);
        expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getX(i)).toBeLessThanOrEqual(1);
      }
      expect(mesh.material.transparent).toBe(true);
    }
  });
});

describe('the hardcore\'s draw distance (#1447)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it('hands every strip and pothole\'s water to the draw distance, cut off only past where the layer has faded out', async () => {
    const THREE = await import('three');
    const { buildHardcoreTracks } = await import('../src/world/hardcoreTrack.ts');
    const { DrawDistance } = await import('../src/world/tiledInstances.ts');
    const { roadNetwork } = await import('../src/world/roads.ts');
    const { DEFAULT_GRAPHICS_PARAMS } = await import('../src/core/graphics.ts');
    const { headlessContext } = await import('./helpers/worldModels.js');
    const c = headlessContext();
    const drawDistance = new DrawDistance(DEFAULT_GRAPHICS_PARAMS);
    const { group, water } = buildHardcoreTracks({ ...c, roads: roadNetwork(c.layout), drawDistance });
    const strips = [];
    group.traverse((o) => { if (o.name === 'hardcoreStrip') strips.push(o); });
    expect(strips.length).toBeGreaterThan(0);
    expect(water.length).toBeGreaterThan(0);
    const near = drawDistance.groups.find((g) => g.key === 'hardcoreDistance');
    expect(near, 'the strips and the water are registered at hardcoreDistance').toBeTruthy();
    for (const m of [...strips, ...water]) {
      expect(m.parent).toBe(near.group);
      expect(m.userData.tile.maxX).toBeGreaterThanOrEqual(m.userData.tile.minX);
    }
    // No chunk is cut while it can still be seen: the layer has faded into the ground's paint by the material's far distance.
    expect(DEFAULT_GRAPHICS_PARAMS.hardcoreDistance).toBeGreaterThanOrEqual(strips[0].material.uniforms.uFar.value);
    const box = new THREE.Box3().setFromObject(water[0]);
    const at = box.getCenter(new THREE.Vector3());
    drawDistance.update({ x: at.x, z: at.z });
    expect(water[0].visible).toBe(true);
    drawDistance.update({ x: at.x + 2000, z: at.z });
    expect([...strips, ...water].every((m) => !m.visible)).toBe(true);
  });
});
