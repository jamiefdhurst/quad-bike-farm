import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork, dashes } from '../src/world/roads.ts';
import { grassStripPixels, tarmacPixels, buildRoadMesh, roadStrip, paintMarks, kerbFace } from '../src/world/roadMesh.ts';
import { gritPixels } from '../src/world/kits/stone.ts';
import { LANE_TARMAC_LIFT } from '../src/world/props.ts';

const net = roadNetwork(LAYOUT);
const heights = { heightAt: (x, z) => 0.01 * x + 0.02 * z };

describe('the grit along a passing place\'s outer edge (#1744)', () => {
  it('is thickest inside the strip, gone at its two sides, and each fleck there or not there, so snow lies on it', () => {
    const size = 64;
    const d = gritPixels({ size });
    const share = (x0, x1) => {
      let n = 0;
      for (let y = 0; y < size; y++) for (let x = x0; x < x1; x++) n += d[(y * size + x) * 4 + 3] / 255;
      return n / (size * (x1 - x0));
    };
    expect(share(34, 44)).toBeGreaterThan(0.2);
    expect(share(0, 6)).toBeLessThan(0.08);
    expect(share(size - 3, size)).toBeLessThan(0.08);
    expect([...new Set(d.filter((_, i) => i % 4 === 3))].sort()).toEqual([0, 255]);
  });
});

describe('the tarmac of a road', () => {
  const px = (data, size, x, y) => data[(y * size + x) * 4];
  const mean = (data, size, x0, x1) => {
    let sum = 0;
    let n = 0;
    for (let y = 0; y < size; y++) for (let x = x0; x < x1; x++) (sum += px(data, size, x, y)), n++;
    return sum / n;
  };

  it('is the same every time for a seed and different for another', () => {
    expect(Array.from(tarmacPixels({ size: 32 }))).toEqual(Array.from(tarmacPixels({ size: 32 })));
    expect(Array.from(tarmacPixels({ size: 32, seed: 5 }))).not.toEqual(Array.from(tarmacPixels({ size: 32 })));
  });

  it('is worn darker down the wheel tracks and paler and grittier at the edges', () => {
    const size = 128;
    const d = tarmacPixels({ size });
    const track = mean(d, size, Math.round(0.27 * size) - 1, Math.round(0.27 * size) + 2);
    const middle = mean(d, size, Math.round(0.5 * size) - 1, Math.round(0.5 * size) + 2);
    const edge = mean(d, size, 0, 3);
    expect(track).toBeLessThan(middle - 3);
    expect(edge).toBeGreaterThan(middle + 3);
  });

  it('has repairs when it is given patches, and none when it is not', () => {
    const plain = tarmacPixels({ size: 128 });
    const patched = tarmacPixels({ size: 128, patches: 4 });
    let changed = 0;
    for (let i = 0; i < plain.length; i += 4) if (Math.abs(plain[i] - patched[i]) > 4) changed++;
    expect(changed).toBeGreaterThan(300);
    expect(Array.from(tarmacPixels({ size: 128, patches: 0 }))).toEqual(Array.from(plain));
  });
});

describe('the dashes of a centre line', () => {
  it('lay a dash every on + off metres, the last one cut short at the end', () => {
    const d = dashes({ on: 3, off: 6, to: 20 });
    expect(d.map((m) => [m.s, m.len])).toEqual([[1.5, 3], [10.5, 3], [19, 2]]);
    expect(d[0]).toMatchObject({ a: -0.07, b: 0.07 });
  });
});

describe('the road mesh builder', () => {
  // The lane as it is laid on the farm has a give-way line and a bellmouth too (the junction's own tests): a plain stretch of it is read here.
  const plainLane = () => ({ ...net.road('lane'), markings: { centre: 'dashed' }, bellmouth: undefined, junction: undefined });
  it('lays the lane as a strip of carriageway the width of the road with its dashed line over it', () => {
    const scene = new THREE.Scene();
    const points = net.pointsAlong('lane', { step: 1, to: 60 });
    const meshes = buildRoadMesh({ scene, road: plainLane(), points, heights, texture: null });
    expect(meshes.length).toBe(2);
    expect(scene.children.length).toBe(2);
    const body = meshes[0].geometry.attributes.position;
    const xs = Array.from({ length: body.count }, (_, i) => body.getX(i));
    const zs = Array.from({ length: body.count }, (_, i) => body.getZ(i));
    const far = (i) => Math.min(...points.map((p) => Math.hypot(p.x - xs[i], p.z - zs[i]))); // how far each vertex is from the road's middle line
    for (let i = 0; i < body.count; i += 5) expect(far(i)).toBeLessThanOrEqual(LAYOUT.publicLane.halfWidth + 0.01); // and none is wider than the road
    expect(Math.max(...xs.map((_, i) => far(i)))).toBeGreaterThan(LAYOUT.publicLane.halfWidth - 0.6);
    // It lies on the ground, lifted: the road's own lift is the one traffic stands things on.
    const lift = net.road('lane').lift ?? LANE_TARMAC_LIFT; // the lane says its own, which traffic stands things on
    const crown = net.road('lane').camber ?? 0; // raised that much in the middle, falling to nothing at the edges
    for (let i = 0; i < body.count; i += 7) {
      const y = body.getY(i) - heights.heightAt(body.getX(i), body.getZ(i)) - lift;
      expect(y).toBeGreaterThan(-0.001);
      expect(y).toBeLessThan(crown + 0.001);
    }
    // The dashes sit a little above the carriageway.
    const line = meshes[1].geometry.attributes.position;
    for (let i = 0; i < line.count; i += 3) expect(line.getY(i)).toBeCloseTo(heights.heightAt(line.getX(i), line.getZ(i)) + lift + 0.02 + (net.road('lane').camber ?? 0), 3);
  });

  it('lays an edge line down each side when the road has one', () => {
    const scene = new THREE.Scene();
    const road = { ...plainLane(), markings: { centre: 'none', edge: true } };
    const meshes = buildRoadMesh({ scene, road, points: net.pointsAlong('lane', { step: 2, to: 30 }), heights, texture: null });
    expect(meshes.length).toBe(3);
    const line = meshes[1].geometry.attributes.position;
    const pts = net.pointsAlong('lane', { step: 2, to: 30 });
    const off = Array.from({ length: line.count }, (_, i) => Math.min(...pts.map((p) => Math.hypot(p.x - line.getX(i), p.z - line.getZ(i)))));
    expect(Math.max(...off)).toBeGreaterThan(LAYOUT.publicLane.halfWidth - 0.6);
    expect(Math.max(...off)).toBeLessThan(LAYOUT.publicLane.halfWidth);
  });

  it('draws a road with no centre line without one', () => {
    const scene = new THREE.Scene();
    const road = { ...plainLane(), markings: { centre: 'none' } };
    expect(buildRoadMesh({ scene, road, points: net.pointsAlong('lane', { step: 2, to: 30 }), heights, texture: null }).length).toBe(1);
  });

  it('builds strips, marks and a kerb along the village street for its pavements', () => {
    const samples = net.road('street').samples;
    const ctx = { samples, heights };
    const mat = new THREE.MeshBasicMaterial();
    const strips = roadStrip(ctx, -2.3, 2.3, 0.075, mat, { from: 14, skip: (p) => p.x < -20 });
    expect(strips.length).toBeGreaterThan(0);
    expect(paintMarks(ctx, dashes({ on: 2, off: 4, to: 30, width: 0.1 }), mat, 0.08)).toBeTruthy();
    expect(paintMarks(ctx, [], mat, 0.08)).toBeNull();
    expect(kerbFace(ctx, 2.3, 0.075, 0.16, mat, { from: 16 }).geometry.index.count).toBeGreaterThan(0);
  });
});

describe('paint laid on a road', () => {
  it('follows the tarmac over a rise in the middle of a dash, and never goes under it', () => {
    const samples = Array.from({ length: 30 }, (_, s) => ({ x: 0, z: s, tx: 0, tz: 1, s }));
    const hump = { heightAt: (x, z) => 0.2 * Math.max(0, 1 - Math.abs(z - 12) / 2) };
    const pos = paintMarks({ samples, heights: hump }, [{ s: 12, len: 4, a: -0.07, b: 0.07 }], new THREE.MeshBasicMaterial(), 0.1).geometry.getAttribute('position');
    const top = Math.max(...Array.from({ length: pos.count }, (_, i) => pos.getY(i)));
    expect(top).toBeCloseTo(0.3, 5); // the rise's own top, a dash straight from end to end passes 0.2 m under it
  });
});

describe('a worn single-track lane (#686)', () => {
  it('has tar bands and crumbling edges only when asked, and the plain tarmac is unchanged by them', () => {
    const plain = Array.from(tarmacPixels({ size: 64, seed: 3, patches: 2 }));
    const worn = Array.from(tarmacPixels({ size: 64, seed: 3, patches: 2, bands: 6, crumble: 0.08 }));
    expect(worn).not.toEqual(plain);
    expect(Array.from(tarmacPixels({ size: 64, seed: 3, patches: 2, bands: 0, crumble: 0 }))).toEqual(plain);
    // The crumbled edge is greener than the tarmac beside it.
    const green = (d, x, y) => d[(y * 64 + x) * 4 + 1] - d[(y * 64 + x) * 4];
    let bitten = 0;
    for (let y = 0; y < 64; y++) if (green(worn, 0, y) > 6) bitten++;
    expect(bitten).toBeGreaterThan(5);
  });

  it('has a grass strip of two greens, seeded', () => {
    const a = grassStripPixels({ size: 32 });
    expect(Array.from(a)).toEqual(Array.from(grassStripPixels({ size: 32 })));
    const greens = new Set();
    for (let i = 0; i < 32 * 32; i++) greens.add(Math.round(a[i * 4 + 1] / 16));
    expect(greens.size).toBeGreaterThan(2);
  });
});

describe('mud and gravel washed out of a gateway (#686)', () => {
  it('is seeded, opaque in the middle and gone at its border', async () => {
    const { washPixels } = await import('../src/world/roadMesh.ts');
    const a = washPixels({ size: 32 });
    expect(Array.from(a)).toEqual(Array.from(washPixels({ size: 32 })));
    const alpha = (x, y) => a[(y * 32 + x) * 4 + 3];
    expect(alpha(16, 16)).toBeGreaterThan(200);
    for (let i = 0; i < 32; i++) expect(alpha(i, 0)).toBe(0);
  });
});
