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

/** Lines of sight on to the bridge's `group` from one point, from the side `s` of it: `sightsOf(group)(from, s, names)(to)` is whether the one through `to` meets the front of any of those meshes. */
function sightsOf(group) {
  // Seen from one point every triangle is flat on a plane in front of it, so a line of sight is a point in it: thousands are looked down in a second.
  return (from, s, names = ['bridgeStones', 'bridgeCore']) => {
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
    const sight = sightsOf(group);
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

  it('sets its coping on the wall and not through it: every stone under it stops at its foot, and the joint there is shut (#1724)', async () => {
    const { group, heights } = await build();
    const { COPING, LANE_BRIDGE_WALL } = await import('../src/world/laneBridge.ts');
    const span = heights.brook.span();
    const z0 = heights.brook.zAt(lane.x);
    const p = group.getObjectByName('bridgeStones').geometry.getAttribute('position');
    const through = [];
    let above = 0;
    for (let i = 0; i < p.count; i += 3) {
      const at = [i, i + 1, i + 2];
      if (at.some((k) => Math.abs(p.getZ(k) - z0) > LANE_BRIDGE_WALL.reach - 0.3)) continue; // the piers go up past it
      const up = at.map((k) => p.getY(k) - heights.heightAt(lane.x + Math.sign(p.getX(k) - lane.x) * (span.inner - 0.1), p.getZ(k)) - COPING.foot);
      if (Math.min(...up) > -0.005) above++;
      else if (Math.max(...up) > 0.008) through.push(`${p.getX(i).toFixed(2)},${p.getZ(i).toFixed(2)} ${Math.max(...up).toFixed(3)}`);
    }
    expect(above).toBeGreaterThan(500);
    expect(through).toEqual([]);
    // From the brook's side and the road's, low and high, at the coping's foot and 5 cm either side of it.
    const sight = sightsOf(group);
    const shut = [];
    for (const s of [-1, 1]) for (const [side, off, up] of [[s, 6, -1.4], [s, 9, -0.4], [-s, 1.5, 0.4], [-s, 2.5, -0.5]]) {
      const from = new THREE.Vector3(lane.x + s * 3.15 + side * off, heights.heightAt(lane.x, z0) + COPING.foot + up, z0 + 0.7);
      const hits = sight(from, side, ['bridgeStones']);
      for (let dz = -4.6; dz <= 4.6; dz += 0.02) for (let y = -0.05; y <= 0.05; y += 0.004) {
        const bend = LANE_BRIDGE_WALL.splay * THREE.MathUtils.smoothstep(Math.abs(dz), LANE_BRIDGE_WALL.bend, LANE_BRIDGE_WALL.reach);
        const to = new THREE.Vector3(lane.x + s * (3.15 + bend) + side * 0.27, 0, z0 + dz);
        to.y = heights.heightAt(lane.x + s * (span.inner - 0.1), to.z) + COPING.foot + y;
        if (!hits(to)) shut.push(`${s} ${side} ${off} ${dz.toFixed(2)},${y.toFixed(3)}`);
      }
    }
    expect(shut).toEqual([]);
  });

  it('has one bed from the ground\'s on the one side to the ground\'s on the other, with no step or slot at either mouth (#1724)', async () => {
    const { group, heights } = await build();
    const { BRIDGE_BED, BRIDGE_CUT, bridgeBank } = await import('../src/world/laneBridge.ts');
    const span = heights.brook.span();
    const level = heights.brook.levelAt(span.x);
    const bank = new THREE.Mesh(bridgeBank(span, heights.heightAt, level - BRIDGE_BED, () => 1));
    group.updateMatrixWorld(true);
    const drawn = (x, z) => { const [x0, z0] = [Math.floor(x), Math.floor(z)]; const [a, b] = [x - x0, z - z0]; return (heights.heightAt(x0, z0) * (1 - b) + heights.heightAt(x0, z0 + 1) * b) * (1 - a) + (heights.heightAt(x0 + 1, z0) * (1 - b) + heights.heightAt(x0 + 1, z0 + 1) * b) * a; };
    const down = new THREE.Vector3(0, -1, 0);
    const steps = [];
    for (const u of [-0.8, -0.4, 0, 0.4, 0.8]) {
      let last = null;
      // Every 10 cm along it, and every centimetre across the mouths.
      for (let v = -5; v <= 5; v += Math.abs(Math.abs(v) - 3.5) < 0.7 ? 0.01 : 0.1) {
        const [x, z] = [span.x + v, span.z + span.slope * v + u];
        const out = Math.abs(v) >= BRIDGE_CUT.to;
        const hit = out ? null : new THREE.Raycaster(new THREE.Vector3(x, level - 0.02, z), down, 0, 2).intersectObjects([group.getObjectByName('bridgeStones'), bank])[0];
        const y = out ? drawn(x, z) : hit?.point.y ?? -99;
        if (last !== null && Math.abs(y - last) > 0.05) steps.push(`${u} at ${v.toFixed(2)}: ${(last - level).toFixed(2)} to ${(y - level).toFixed(2)}`);
        last = y;
      }
    }
    expect(steps).toEqual([]);
  });

  it('runs each ring stone back into the arch, with no notch to see into between the ring and the barrel (#1724)', async () => {
    const { group, heights } = await build();
    const span = heights.brook.span();
    const sight = sightsOf(group);
    const rise = span.crown - span.spring;
    const radius = (span.open ** 2 + rise ** 2) / (2 * rise);
    const sweep = Math.asin(span.open / radius);
    const holes = [];
    // Straight out from the arch's middle, under the ring and just in from it: stone all the way out to the ring's own face.
    const stones = group.getObjectByName('bridgeStones');
    group.updateMatrixWorld(true);
    for (const s of [-1, 1]) for (let v = -0.3; v < 0.045; v += 0.01) for (let a = -sweep; a <= sweep; a += 0.02) {
      const from = new THREE.Vector3(span.x + s * (span.face + v), span.crown - radius, span.z + span.slope * s * (span.face + v));
      const [hit] = new THREE.Raycaster(from, new THREE.Vector3(0, Math.cos(a), Math.sin(a)), 0, 4).intersectObject(stones);
      if (!hit || hit.distance > radius + 0.01) holes.push(`${s} under the ring ${v.toFixed(2)} ${a.toFixed(2)}`);
    }
    // And straight across to each jamb under it, down to the water: one flat stone, with no edge of the front one coming through it as a dark slot.
    const water = heights.brook.levelAt(span.x);
    for (const s of [-1, 1]) for (const e of [-1, 1]) for (let y = water + 0.02; y < span.spring - 0.02; y += 0.03) {
      const back = [];
      for (let v = -0.3; v < 0.045; v += 0.005) {
        const from = new THREE.Vector3(span.x + s * (span.face + v), y, span.z + span.slope * s * (span.face + v));
        const [hit] = new THREE.Raycaster(from, new THREE.Vector3(0, 0, e), 0, 4).intersectObject(stones);
        if (!hit || hit.distance > span.open + 0.012) holes.push(`${s} ${e} in the jamb ${v.toFixed(3)} ${(y - water).toFixed(2)}: ${hit?.distance.toFixed(3)}`);
        if (hit && v > -0.18 && v < 0.025) back.push(hit.distance);
      }
      if (Math.max(...back) - Math.min(...back) > 0.001) holes.push(`${s} ${e} a slot in the jamb ${(y - water).toFixed(2)}`);
    }
    for (const s of [-1, 1]) for (const [off, up, dz] of [[6, 0.5, 0.9], [6, 0.5, -0.9], [8, 1.5, 1.4], [8, 1.5, -1.4], [5, 0.2, 0]]) {
      const at = (v, y, u) => new THREE.Vector3(span.x + s * v, y, span.z + span.slope * s * v + u);
      const hits = sight(at(span.face + off, span.spring + up, dz), s, ['bridgeStones']);
      for (let v = -0.4; v <= 0.05; v += 0.015) {
        for (let a = -sweep; a <= sweep; a += 0.012) if (!hits(at(span.face + v, span.crown - radius + Math.cos(a) * (radius + 0.012), Math.sin(a) * (radius + 0.012)))) holes.push(`${s} ${off} ${dz} ${v.toFixed(2)} ${a.toFixed(2)}`);
        for (const e of [-1, 1]) for (let y = 0.02; y < span.spring - heights.brook.levelAt(span.x); y += 0.02) if (!hits(at(span.face + v, span.spring - y, e * (span.open + 0.012)))) holes.push(`${s} ${off} ${dz} ${v.toFixed(2)} jamb ${e} ${y.toFixed(2)}`);
      }
    }
    expect(holes).toEqual([]);
  });

  it('stands its piers square on the corner, whole stones with no slot up it, sunk in the ground (#1724)', async () => {
    const { group, heights } = await build();
    const { LANE_BRIDGE_WALL } = await import('../src/world/laneBridge.ts');
    const z0 = heights.brook.zAt(lane.x);
    const stones = group.getObjectByName('bridgeStones');
    group.updateMatrixWorld(true);
    const deep = [];
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const [px, pz, h] = [lane.x + s * (3.15 + LANE_BRIDGE_WALL.splay), z0 + e * (LANE_BRIDGE_WALL.reach + 0.12), LANE_BRIDGE_WALL.pier / 2 + 0.022];
      const [ground, road] = [heights.heightAt(px, pz), heights.heightAt(lane.x + s * 2.8, pz)];
      for (const [cx, cz] of [[s, e], [s, -e], [-s, e], [-s, -e]]) {
        // In at the corner on the slant, every 5 mm up it: worn a little, but never back further than its joints.
        for (let y = ground + 0.15; y < road + LANE_BRIDGE_WALL.high + 0.2; y += 0.005) {
          const dir = new THREE.Vector3(-cx, 0, -cz).normalize();
          const from = new THREE.Vector3(px + cx * h, y, pz + cz * h).addScaledVector(dir, -0.4);
          const [hit] = new THREE.Raycaster(from, dir, 0, 2).intersectObject(stones);
          if (!hit || hit.distance > 0.4 + 0.034) deep.push(`${s} ${e} ${cx},${cz} at ${(y - ground).toFixed(3)}: ${hit?.distance.toFixed(3)}`);
        }
        const [foot] = new THREE.Raycaster(new THREE.Vector3(px + cx * (h + 0.4), heights.heightAt(px + cx * h, pz + cz * h) - 0.12, pz + cz * h * 0.8), new THREE.Vector3(-cx, 0, 0), 0, 0.5).intersectObject(stones);
        expect(foot, `its foot in the ground at ${cx},${cz}`).toBeTruthy();
      }
    }
    expect(deep).toEqual([]);
  });

  it('shades its turf as the drawn ground beside it: the same points, heights and normals along the edge they share (#1724)', async () => {
    const { BRIDGE_BED, BRIDGE_CUT, bridgeBank } = await import('../src/world/laneBridge.ts');
    const { tileMeshData } = await import('../src/world/groundTiles.ts');
    const heights = createTerrainHeight(two, new Track(two.trackPoints));
    const span = heights.brook.span();
    const g = bridgeBank(span, heights.heightAt, heights.brook.levelAt(span.x) - BRIDGE_BED, () => 1);
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    const tile = { minX: 376, maxX: 394, minZ: 278, maxZ: 296 };
    const grid = { minX: tile.minX, minZ: tile.minZ, at: (gx, gz) => heights.heightAt(tile.minX + gx, tile.minZ + gz) };
    const ground = tileMeshData(grid, tile, 1, [0, 0, 0, 0], () => 1);
    const at = (x, z) => { const i = ((x - tile.minX) * (tile.maxZ - tile.minZ + 1) + z - tile.minZ) * 3; return { y: ground.positions[i + 1], n: new THREE.Vector3().fromArray(ground.normals, i) }; };
    let shared = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(Math.abs(p.getX(i) - span.x) - BRIDGE_CUT.to) > 1e-4) continue;
      const [x, z] = [Math.round(p.getX(i)), p.getZ(i)];
      const [a, b, k] = [at(x, Math.floor(z)), at(x, Math.floor(z) + 1), z - Math.floor(z)];
      expect(p.getY(i), `height at ${x}, ${z}`).toBeCloseTo(a.y * (1 - k) + b.y * k, 3);
      const want = a.n.clone().lerp(b.n, k); // as the graphics card draws it between the two
      for (const [j, axis] of ['x', 'y', 'z'].entries()) expect(n.getComponent(i, j), `${axis} of the normal at ${x}, ${z}`).toBeCloseTo(want.getComponent(j), 3);
      shared++;
    }
    expect(shared).toBeGreaterThan(30);
  });

  it('has its twigs and leaves lying on the water against the arch\'s foot (#1724)', async () => {
    const { group, heights } = await build();
    const span = heights.brook.span();
    const p = group.getObjectByName('bridgePlants').geometry.getAttribute('position');
    const water = heights.brook.levelAt(span.x - span.face - 0.2);
    const [x0, z0] = [span.x - span.face, span.z - span.slope * span.face - span.open];
    let lying = 0;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (x > x0 || x < x0 - 0.7 || Math.abs(z - z0) > 0.5 || y > water + 0.3) continue;
      expect(y - water, `at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeLessThan(0.07);
      expect(y - water).toBeGreaterThan(-0.05);
      lying++;
    }
    expect(lying).toBeGreaterThan(300);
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
