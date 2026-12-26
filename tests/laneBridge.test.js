import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';

import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';

// The village's bridge (#688): the lane over the brook on the new farm, one stone wall each side of the road with its piers, and a real arch through them both (#1724).
const two = LAYOUT;
const lane = two.publicLane;

async function build() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildBrookCulvert } = await import('../src/world/brookProps.ts');
  const heights = createTerrainHeight(two, new Track(two.trackPoints));
  const scene = new THREE.Scene();
  const boxes = [];
  buildBrookCulvert({ layout: two, scene, heights, fixedBox: (x, y, z, hx, hy, hz) => boxes.push({ x, y, z, hx, hy, hz }), random: () => 0.5 });
  return { group: scene.getObjectByName('laneBridge'), boxes, heights };
}

describe('the lane\'s bridge over the brook', () => {
  it('is built on the new farm as a group of its own, and today\'s farm keeps its culvert', async () => {
    const { group } = await build();
    expect(group).toBeTruthy();
    expect(group.children.length).toBeGreaterThanOrEqual(3); // merged to a mesh a material
  });

  it('has a stone parapet along each side of the road, solid, with the carriageway between them open', async () => {
    const { boxes } = await build();
    const parapets = boxes.filter((b) => b.hz > 4);
    expect(parapets).toHaveLength(2);
    for (const p of parapets) {
      expect(Math.abs(p.x - lane.x)).toBeGreaterThan(lane.halfWidth + 0.2); // clear of the tarmac
      expect(Math.abs(p.x - lane.x)).toBeLessThan(lane.halfWidth + 1);
    }
    // Nothing solid across the road itself, so you ride over it.
    for (const b of boxes) expect(b.x - b.hx >= lane.x + lane.halfWidth || b.x + b.hx <= lane.x - lane.halfWidth, `box at ${b.x}`).toBe(true);
  });

  it('is one wall a side, headwall, arch and parapet in one: one collider each, from the brook\'s bed to over its coping (#1724)', async () => {
    const { boxes, heights } = await build();
    expect(boxes).toHaveLength(2);
    expect(boxes.map((b) => Math.sign(b.x - lane.x)).sort()).toEqual([-1, 1]);
    const road = heights.heightAt(lane.x, heights.brook.zAt(lane.x));
    for (const b of boxes) {
      expect(b.y - b.hy).toBeLessThan(heights.brook.levelAt(b.x) - 0.3);
      expect(b.y + b.hy).toBeGreaterThan(road + 1);
    }
  });

  it('has nothing painted dark or unlit in place of its arch (#1724)', async () => {
    const { group } = await build();
    group.traverse((o) => {
      if (!o.isMesh) return;
      expect(o.material.type, o.name).not.toBe('MeshBasicMaterial');
      const c = o.geometry.getAttribute('color');
      let most = 0;
      for (let i = 0; i < c.count; i++) most = Math.max(most, c.getX(i), c.getY(i), c.getZ(i));
      expect(most * Math.max(o.material.color.r, o.material.color.g, o.material.color.b), o.name).toBeGreaterThan(0.3);
    });
  });

  it('lets you see through it from bank to bank, and stops a line of sight above and beside the arch (#1724)', async () => {
    const { group, heights } = await build();
    const span = heights.brook.span();
    group.updateMatrixWorld(true);
    group.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; });
    const through = (dz, y) => {
      const from = new THREE.Vector3(span.x - 6, y, span.z + dz - 6 * span.slope);
      const dir = new THREE.Vector3(1, 0, span.slope).normalize();
      return new THREE.Raycaster(from, dir, 0, 12 * Math.hypot(1, span.slope)).intersectObject(group, true).length;
    };
    for (const dz of [-1, -0.5, 0, 0.5, 1]) expect(through(dz, span.spring + 0.15), `across ${dz}`).toBe(0);
    for (const dz of [-0.5, 0, 0.5]) expect(through(dz, span.crown - 0.2), `under the crown, ${dz}`).toBe(0);
    expect(through(0, span.crown + 0.12)).toBeGreaterThan(0);
    expect(through(2, span.spring + 0.3)).toBeGreaterThan(0);
  });

  it('has a bed under the arch with no gap in it to see out under the ground by, looking down through the water from either bank (#1724)', async () => {
    const { group, heights } = await build();
    const { BRIDGE_BED, BRIDGE_CUT, bridgeBank } = await import('../src/world/laneBridge.ts');
    const span = heights.brook.span();
    const bank = new THREE.Mesh(bridgeBank(span, heights.heightAt, heights.brook.levelAt(span.x) - BRIDGE_BED, () => 1)); // the ground's own, drawn with it
    group.updateMatrixWorld(true);
    const at = (dx, dz) => ({ x: span.x + dx, z: span.z + dz + span.slope * dx });
    const holes = [];
    let looked = 0;
    for (const s of [-1, 1]) for (const eyeZ of [-0.8, 0, 0.8]) for (let dx = -2.8; dx <= 2.8; dx += 0.4) for (let dz = -1.2; dz <= 1.2; dz += 0.1) {
      const [e, t] = [at(s * 6.2, eyeZ), at(dx, dz)];
      const from = new THREE.Vector3(e.x, span.spring + 0.8, e.z);
      const dir = new THREE.Vector3(t.x, span.spring - 0.13, t.z).sub(from).normalize();
      looked++;
      if (new THREE.Raycaster(from, dir, 0, 40).intersectObjects([group, bank], true).length) continue;
      const out = from.clone().addScaledVector(dir, (span.x - s * BRIDGE_CUT.to - from.x) / dir.x); // where the drawn ground begins again
      if (out.y < heights.heightAt(out.x, out.z) - 0.02) holes.push(`${s} ${eyeZ} ${dx.toFixed(1)},${dz.toFixed(1)}`);
    }
    expect(looked).toBeGreaterThan(2000);
    expect(holes).toEqual([]);
  });

  it('has no chink in its walls, under its coping or in its barrel for the sky to show through (#1724)', async () => {
    const { group, heights } = await build();
    const span = heights.brook.span();
    group.updateMatrixWorld(true);
    const z = (dx, dz) => span.z + dz + span.slope * dx;
    // Seen from one point every triangle is flat on a plane in front of it, so a line of sight is a point in it: thousands are looked down in a second.
    const sight = (from, s, names = ['bridgeStones', 'bridgeCore']) => {
      const cells = new Map();
      const on = (p, i) => { const d = -s * (p.getX(i) - from.x); return [(p.getZ(i) - from.z) / d, (p.getY(i) - from.y) / d, d]; };
      for (const name of names) {
        const p = group.getObjectByName(name).geometry.getAttribute('position');
        for (let i = 0; i < p.count; i += 3) {
          const t = [on(p, i), on(p, i + 1), on(p, i + 2)];
          if (t.some((q) => q[2] < 0.1)) continue;
          const area = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
          if (area * s >= 0) continue; // its back, which isn't drawn
          const [lo, hi] = [0, 1].map((k) => t.map((q) => q[k])).reduce((o, v) => [[...o[0], Math.floor(Math.min(...v) * 20)], [...o[1], Math.floor(Math.max(...v) * 20)]], [[], []]);
          for (let u = lo[0]; u <= hi[0]; u++) for (let v = lo[1]; v <= hi[1]; v++) { const k = u * 4096 + v; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
        }
      }
      const side = (a, b, u, v) => (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]);
      return (to) => {
        const d = -s * (to.x - from.x);
        const [u, v] = [(to.z - from.z) / d, (to.y - from.y) / d];
        return (cells.get(Math.floor(u * 20) * 4096 + Math.floor(v * 20)) ?? []).some(([a, b, c]) => {
          const w = [side(a, b, u, v), side(b, c, u, v), side(c, a, u, v)];
          return w.every((q) => q >= -1e-9) || w.every((q) => q <= 1e-9);
        });
      };
    };
    const holes = [];
    const road = heights.heightAt(lane.x, span.z);
    for (const s of [-1, 1]) for (const [eyeX, eyeY, eyeZ] of [[6.2, span.spring + 0.7, 0.9], [6.2, span.spring + 1.1, -1.5], [10, road + 0.6, 0]]) {
      const from = new THREE.Vector3(span.x + s * eyeX, eyeY, z(s * eyeX, eyeZ));
      const hits = sight(from, s);
      // Up the wall's face and past the foot of its coping, away from the arch's mouth.
      for (let dz = -4.4; dz <= 4.4; dz += 0.03) for (let up = 0.12; up <= 0.94; up += up > 0.8 ? 0.003 : 0.04) {
        const to = new THREE.Vector3(span.x + s * span.face, 0, z(s * span.face, dz));
        to.y = heights.heightAt(span.x + s * (span.inner - 0.1), to.z) + up;
        if (!hits(to)) holes.push(`wall ${s} ${eyeX} ${dz.toFixed(2)},${up.toFixed(2)}`);
      }
      // The face under the road, round the ring and down to the turf: stone all over, with nothing left to the core behind it.
      const stone = sight(from, s, ['bridgeStones']);
      const radius = (span.open ** 2 + (span.crown - span.spring) ** 2) / (2 * (span.crown - span.spring));
      for (let dz = -4.2; dz <= 4.2; dz += 0.03) for (let y = span.spring - 0.05; y < road; y += 0.015) {
        const to = new THREE.Vector3(span.x + s * span.face, y, z(s * span.face, dz));
        const off = Math.hypot(dz, Math.max(0, y - (span.crown - radius)));
        const turf = Math.max(...[4, 5].map((out) => heights.heightAt(span.x + s * out, to.z))) + 0.05;
        if (y < turf || off < radius + 0.03 || (Math.abs(dz) < span.open + 0.03 && y < span.spring)) continue;
        if (!stone(to)) holes.push(`face ${s} ${eyeX} ${dz.toFixed(2)},${(y - span.spring).toFixed(2)}`);
      }
      // Across the barrel: what misses it has to go clean out of the far mouth.
      for (let dx = -2.8; dx <= 2.8; dx += 0.15) for (let dz = -1.25; dz <= 1.25; dz += 0.05) {
        const to = new THREE.Vector3(span.x + dx, span.spring + 0.05 + (span.crown - span.spring) * Math.sqrt(Math.max(0, 1 - (dz / 1.3) ** 2)), z(dx, dz));
        if (hits(to)) continue;
        const k = (span.x - s * span.face - from.x) / (to.x - from.x);
        const out = from.clone().lerp(to, k);
        const off = Math.abs(out.z - z(-s * span.face, 0));
        if (off > span.open + 0.02 || out.y > span.crown + 0.02) holes.push(`barrel ${s} ${eyeX} ${dx.toFixed(2)},${dz.toFixed(2)}`);
      }
    }
    // Some 100,000 lines of sight; the slit this found under the coping let 500 through.
    expect(holes).toEqual([]);
  });

  it('stands its walls on the ground at both ends and off the tarmac, and is light enough for the village\'s budget (#1724)', async () => {
    const { group } = await build();
    let triangles = 0;
    group.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3; });
    expect(triangles).toBeLessThan(18000);
    const p = group.getObjectByName('bridgeStones').geometry.getAttribute('position');
    const road = createTerrainHeight(two, new Track(two.trackPoints)).heightAt;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - lane.x) < lane.halfWidth) expect(p.getY(i), `over the road at ${p.getX(i)}, ${p.getZ(i)}`).toBeLessThan(road(p.getX(i), p.getZ(i)) - 0.1);
  });

  it('has turf from the ground\'s edge on to each wall, in the place of the metre that isn\'t drawn (#1724)', async () => {
    const { BRIDGE_BED, bridgeBank, BRIDGE_CUT } = await import('../src/world/laneBridge.ts');
    const heights = createTerrainHeight(two, new Track(two.trackPoints));
    const span = heights.brook.span();
    const g = bridgeBank(span, heights.heightAt, heights.brook.levelAt(span.x) - BRIDGE_BED, () => 1);
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const seen = { edge: 0, wall: 0 };
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const out = Math.abs(x - span.x);
      const [z0, k] = [Math.floor(z), z - Math.floor(z)];
      const drawn = (xx) => heights.heightAt(xx, z0) * (1 - k) + heights.heightAt(xx, z0 + 1) * k;
      expect(n.getY(i)).toBeGreaterThan(0.2);
      if (Math.abs(out - BRIDGE_CUT.to) < 1e-4) { seen.edge++; expect(y, `the ground's edge at ${z}`).toBeCloseTo(drawn(x), 3); }
      if (out < span.face) seen.wall++; // into the stone
    }
    expect(seen.edge).toBeGreaterThan(30);
    expect(seen.wall).toBe(seen.edge);
    // The earth under it never comes up through it, but in the arch's mouth, where both go down under the bed.
    const { group } = await build();
    group.updateMatrixWorld(true);
    const bank = new THREE.Mesh(g);
    const down = new THREE.Vector3(0, -1, 0);
    const poking = [];
    for (const s of [-1, 1]) for (let v = 3.5; v < 4; v += 0.04) for (let u = -4.35; u <= 4.35; u += 0.05) {
      const x = span.x + s * v;
      const z = span.z + span.slope * s * v + u;
      const from = new THREE.Vector3(x, heights.heightAt(span.x + s * BRIDGE_CUT.to, z) + 0.5, z);
      const [turf] = new THREE.Raycaster(from, down, 0, 3).intersectObject(bank);
      const [earth] = new THREE.Raycaster(from, down, 0, 3).intersectObject(group.getObjectByName('bridgeCore'));
      expect(turf, `turf at ${x}, ${z}`).toBeTruthy();
      if (earth && earth.distance < turf.distance + 0.02) poking.push(`${s} ${v.toFixed(2)},${u.toFixed(2)}`);
    }
    expect(poking).toEqual([]);
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(p, g.index.getX(i)));
    expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0); // facing up
  });

  it('has a scene looking into the arch (#1724)', async () => {
    const { SCENES } = await import('../src/debug/scenes.ts');
    expect(SCENES.map((s) => s.id)).toContain('laneBridge');
  });

  it('has no two faces on one plane, which flicker as alpha fighting', async () => {
    const { group } = await build();
    group.position.set(0, 0, 0);
    const fights = coplanarOverlaps(group, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
});
