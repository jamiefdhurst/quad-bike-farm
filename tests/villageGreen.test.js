import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { anyMeet, floatingParts } from './helpers/floatingParts.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { GroundGrid } from '../src/world/groundTiles.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { hedgeCorners, villageShape } from '../src/world/village.ts';
import { pavementEdgeAt, streetTurnAt } from '../src/world/villageFronts.ts';
import { homeHedges } from '../src/world/streetGardens.ts';
import { lampSpots, pubGardenSolids, streetFurnitureThings, streetSolids } from '../src/world/villagePlaces.ts';
import { placementBreaks, boxCorners } from '../src/world/farmPlacement.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// The village green (#1547): Jamie, "Village green is too bland - tree is too basic, bench looks strange with a floating plaque and the war memorial is set too far back and too
// small, it needs more here".

const S = villageShape(LAYOUT);
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const gr = S.v.green;
const things = streetFurnitureThings(S);
const thing = (name) => { const t = things.find((q) => q.name === `the village's ${name}`); expect(t, name).toBeDefined(); return t; };
const mine = () => things.filter((t) => / on the green$/.test(t.name));
/** A thing's box as a rectangle about it. */
const rect = (t) => {
  const [c, s] = [Math.abs(Math.cos(t.turn ?? 0)), Math.abs(Math.sin(t.turn ?? 0))];
  const [hx, hz] = [t.hx * c + t.hz * s, t.hx * s + t.hz * c];
  return { minX: t.x - hx, maxX: t.x + hx, minZ: t.z - hz, maxZ: t.z + hz };
};
const overlap = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;
/** How far (x, z) is from a turned box. */
const offBox = (t, x, z) => {
  const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
  const [dx, dz] = [x - t.x, z - t.z];
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - t.hx), Math.max(0, Math.abs(dx * s + dz * c) - t.hz));
};

beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
afterAll(() => vi.unstubAllGlobals());

const grid = new GroundGrid({ minX: Math.floor(gr.x) - 30, maxX: Math.ceil(gr.x) + 30, minZ: Math.floor(gr.z) - 20, maxZ: Math.ceil(gr.z) + 25 }, heights.heightAt);
const ground = (x, z) => grid.surfaceAt(x, z);
/** The green built where it stands, each thing a group of its own, not merged. */
async function green() {
  const { buildGreen, buildGreenBench, buildMemorial } = await import('../src/world/villageGreenProps.ts');
  const { makeVillageMaterials } = await import('../src/world/villageMaterials.ts');
  let s = 7;
  const M = makeVillageMaterials(() => (s = (s * 16807) % 2147483647) / 2147483647);
  const boxes = [];
  const ctx = { M, S, heights, root: new THREE.Group(), groups: [], fixedBox: (...a) => void boxes.push(a) };
  buildGreenBench(ctx);
  buildMemorial(ctx);
  buildGreen(ctx, { goods: new THREE.MeshStandardMaterial() });
  ctx.root.updateMatrixWorld(true);
  const named = (name) => { const o = ctx.root.getObjectByName(name); expect(o, name).toBeTruthy(); return o; };
  return { root: ctx.root, boxes, M, named, ctx };
}
const meshesOf = (o) => { const out = []; o.traverse((m) => { if (m.isMesh) out.push(m); }); return out; };

describe('the war memorial on the green', () => {
  it('stands within 4 m of the pavement, off it, facing the street as it bends there', () => {
    const m = thing('memorial on the green');
    const back = pavementEdgeAt(S, m.x, false) - m.z;
    expect(back - m.hz).toBeGreaterThan(1);
    expect(back).toBeLessThan(4);
    expect(m.turn).toBeCloseTo(streetTurnAt(S, m.x), 6);
  });

  it('is 4 to 5 m tall on its steps, its cross the widest thing over the plinth', async () => {
    const box = new THREE.Box3().setFromObject((await green()).named('memorial'));
    const m = thing('memorial on the green');
    const tall = box.max.y - ground(m.x, m.z);
    expect(tall).toBeGreaterThan(4);
    expect(tall).toBeLessThan(5);
  });

  it('is clear of the oak\'s crown', async () => {
    const { villageOaks } = await import('../src/world/villageGreenProps.ts');
    const leaves = meshesOf(villageOaks(S, ground)).find((o) => o.material.name === 'oakLeaves').geometry.getAttribute('position');
    const m = thing('memorial on the green');
    let near = Infinity;
    for (let i = 0; i < leaves.count; i++) near = Math.min(near, Math.hypot(leaves.getX(i) - m.x, leaves.getZ(i) - m.z));
    expect(near).toBeGreaterThan(0.6);
  });
});

describe('the bench on the green', () => {
  it('has its plaque on the back rail, every corner of its back in the slat and its face just proud of it', async () => {
    const { named } = await green();
    const plaque = named('benchPlaque');
    const slats = named('streetBenchBody');
    expect(anyMeet([plaque], [slats])).toBe(true);
    const { SLATS, BENCH } = await import('../src/world/streetCastings.ts');
    const slat = SLATS.at(-1);
    const pos = plaque.geometry.getAttribute('position');
    const [c, s] = [Math.cos(slat.lean), Math.sin(slat.lean)];
    const out = [];
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(plaque.matrix);
      const [dy, dz] = [p.y - slat.y, p.z - slat.z];
      out.push(dy * c - dz * s - BENCH.slat / 2);
      expect(Math.abs(dy * s + dz * c)).toBeLessThan(slat.wide / 2 - 0.005);
    }
    expect(Math.min(...out)).toBeLessThan(0);
    expect(Math.min(...out)).toBeGreaterThan(-0.003);
    expect(Math.max(...out)).toBeGreaterThan(0.002);
    expect(Math.max(...out)).toBeLessThan(0.006);
  });

  it('faces the street from under the oak\'s edge, with the way to it from the gap in the chain open to someone walking', async () => {
    const { greenGap } = await import('../src/world/villageGreen.ts');
    const b = thing('bench on the green');
    expect(Math.cos(b.turn - streetTurnAt(S, b.x))).toBeGreaterThan(0.9);
    const [p, q] = greenGap(S);
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(2);
    const from = { x: (p.x + q.x) / 2, z: pavementEdgeAt(S, (p.x + q.x) / 2, false) + 0.6 };
    const to = { x: b.x + Math.sin(b.turn) * 0.8, z: b.z + Math.cos(b.turn) * 0.8 };
    // A walk over a 10 cm grid, 0.35 m clear of everything solid: a grown-up's half width.
    const solid = [...mine(), ...things.filter((t) => /lamp post|oak/.test(t.name))];
    const free = (x, z) => solid.every((t) => offBox(t, x, z) > 0.35);
    const key = (i, k) => `${i},${k}`;
    const seen = new Set([key(0, 0)]);
    const queue = [[0, 0]];
    let there = false;
    while (queue.length && !there) {
      const [i, k] = queue.shift();
      const [x, z] = [from.x + i * 0.1, from.z + k * 0.1];
      if (Math.hypot(x - to.x, z - to.z) < 0.15) there = true;
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = [i + di, k + dk];
        if (seen.has(key(...n)) || Math.abs(n[0]) > 130 || n[1] > 4 || n[1] < -90 || !free(from.x + n[0] * 0.1, from.z + n[1] * 0.1)) continue;
        seen.add(key(...n));
        queue.push(n);
      }
    }
    expect(there).toBe(true);
  });
});

describe('what stands round the green', () => {
  it('is a chain round three sides, a flower bed, a notice board, a litter bin and a dog bin', () => {
    for (const name of ['flower bed', 'notice board', 'litter bin', 'dog bin']) thing(`${name} on the green`);
    expect(things.filter((t) => t.name === "the village's chain on the green").length).toBeGreaterThan(15);
  });

  it('has every chain\'s two ends in its posts, hanging between them clear of the grass', async () => {
    const { chainSpans, POST } = await import('../src/world/villageGreen.ts');
    const { chainLine } = await import('../src/world/villageGreenProps.ts');
    for (const span of chainSpans(S)) {
      const line = chainLine(span, ground);
      for (const [end, post] of [[line[0], span.a], [line.at(-1), span.b]]) {
        expect(Math.hypot(end.x - post.x, end.z - post.z)).toBeLessThan(POST.side / 2);
        expect(end.y - ground(post.x, post.z)).toBeGreaterThan(0.4);
        expect(end.y - ground(post.x, post.z)).toBeLessThan(POST.h);
      }
      for (const p of line) expect(p.y - ground(p.x, p.z)).toBeGreaterThan(0.25);
    }
  });

  it('stands on the ground, with nothing floating', async () => {
    const { named } = await green();
    for (const name of ['memorial', 'green-notices', 'green-dog-bin', 'green-litter-bin', 'green-bed', 'green-posts', 'streetBench']) {
      expect(floatingParts(named(name), (x, z) => ground(x, z) + 0.06), name).toEqual([]);
    }
  });

  it('is clear of the pavement, the lamp posts, the pub\'s garden, the houses\' hedges and each other', () => {
    const list = mine();
    expect(list.length).toBeGreaterThan(20);
    const hedges = S.buildings.filter((b) => b.kind === 'cottage').flatMap((b) => homeHedges(S, b).map((p) => {
      const at = hedgeCorners(b, p);
      return { minX: Math.min(...at.map((c) => c[0])), maxX: Math.max(...at.map((c) => c[0])), minZ: Math.min(...at.map((c) => c[1])), maxZ: Math.max(...at.map((c) => c[1])) };
    }));
    for (const t of list) {
      const r = rect(t);
      for (const [x, z] of boxCorners(t.x, t.z, t.hx, t.hz, t.turn)) expect(pavementEdgeAt(S, x, false) - z, t.name).toBeGreaterThan(0.3);
      for (const h of [...hedges, ...S.buildings.map((b) => b.outer)]) expect(overlap(r, h, 1.5), t.name).toBe(false);
      for (const g of pubGardenSolids(S)) expect(overlap(r, g, 1.5), t.name).toBe(false);
      for (const l of lampSpots(S)) expect(offBox(t, l.x, l.z), t.name).toBeGreaterThan(0.5);
    }
    const apart = list.filter((t) => !/chain|plinth|memorial|trunk/.test(t.name));
    for (const [i, a] of apart.entries()) for (const b of [...apart.slice(i + 1), thing('memorial on the green')]) expect(overlap(rect(a), rect(b), 0.3), `${a.name}, ${b.name}`).toBe(false);
  });

  it('breaks none of the farm\'s placement rules', () => {
    for (const t of mine()) expect(placementBreaks({ kind: t.kind, name: t.name, x: t.x, z: t.z, corners: boxCorners(t.x, t.z, t.hx, t.hz, t.turn), solid: true }, LAYOUT), t.name).toEqual([]);
  });

  it('has no two faces fighting', async () => {
    const { root } = await green();
    root.traverse((o) => { if (!o.isMesh && o.name !== 'benchPlaque') o.rotation.set(0, 0, 0); }); // each square to the axes the check looks along
    root.updateMatrixWorld(true);
    expect(coplanarOverlaps(root, { textured: true, gap: 0.0019 })).toEqual([]); // (the bench's own gap, as streetCastings.test.js holds it)
  });

  it('has a collider for each thing it lists, where it lists it', async () => {
    const { boxes } = await green();
    const list = mine();
    expect(boxes).toHaveLength(list.length);
    for (const t of list) expect(boxes.some(([x, , z, hx, , hz, yaw]) => x === t.x && z === t.z && hx === t.hx && hz === t.hz && (yaw ?? 0) === t.turn), t.name).toBe(true);
  });
});

describe('the oak', () => {
  it('is broad and full, off the ground enough to walk under, on the spot and the trunk it had, and the street\'s other two are the same tree', async () => {
    const { villageOaks } = await import('../src/world/villageGreenProps.ts');
    const group = villageOaks(S, heights.heightAt);
    const leaves = meshesOf(group).find((o) => o.material.name === 'oakLeaves').geometry.getAttribute('position');
    const spread = S.v.trees.map(() => ({ out: 0, top: -Infinity, low: Infinity }));
    for (let i = 0; i < leaves.count; i++) {
      const [x, y, z] = [leaves.getX(i), leaves.getY(i) + group.position.y, leaves.getZ(i)];
      const d = S.v.trees.map((t) => Math.hypot(t.x - x, t.z - z));
      const k = d.indexOf(Math.min(...d));
      const t = S.v.trees[k];
      const up = y - heights.heightAt(t.x, t.z);
      spread[k].out = Math.max(spread[k].out, d[k]);
      if (k === 0) { spread[k].top = Math.max(spread[k].top, up); if (d[k] < 4) spread[k].low = Math.min(spread[k].low, up); }
    }
    expect(spread[0].out).toBeGreaterThan(6.5); // 13 m and more across: the old one was 8
    expect(spread[0].top).toBeGreaterThan(8.5);
    expect(spread[0].low).toBeGreaterThan(1.9);
    for (const s of spread.slice(1)) expect(s.out).toBeGreaterThan(3.5);
  });

  it('is solid as stout as its trunk is, not as the old one was', async () => {
    const { villageOaks } = await import('../src/world/villageGreenProps.ts');
    const t = S.v.trees[0];
    const bark = meshesOf(villageOaks(S, heights.heightAt)).find((o) => o.name === 'villageOakBark');
    const pos = bark.geometry.getAttribute('position');
    let out = 0; // at the top of its flare, 75 cm up
    for (let i = 0; i < pos.count; i++) {
      const up = pos.getY(i) + bark.parent.position.y - heights.heightAt(t.x, t.z);
      const d = Math.hypot(pos.getX(i) - t.x, pos.getZ(i) - t.z);
      if (d > 3) continue;
      if (up > 0.7 && up < 0.85) out = Math.max(out, d);
    }
    const solid = Math.max(...things.filter((q) => q.name !== "the village's flower bed on the green" && Math.hypot(q.x - t.x, q.z - t.z) < 0.01).map((q) => q.hx));
    expect(out).toBeGreaterThan(0.45);
    expect(solid).toBeGreaterThan(out - 0.12);
    expect(solid).toBeLessThan(out + 0.12);
  });

  it('grows out of a bed with a low stone edge right round it', async () => {
    const { BED } = await import('../src/world/villageGreen.ts');
    const { named } = await green();
    const oak = S.v.trees[0];
    const pos = named('bedEdge').geometry.getAttribute('position');
    const round = new Set();
    for (let i = 0; i < pos.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(named('bedEdge').matrixWorld);
      const d = Math.hypot(p.x - oak.x, p.z - oak.z);
      expect(d).toBeLessThan(BED.r + 0.05);
      expect(d).toBeGreaterThan(BED.r - BED.edge - 0.08);
      round.add(Math.floor(((Math.atan2(p.z - oak.z, p.x - oak.x) + Math.PI) / (2 * Math.PI)) * 12) % 12);
    }
    expect(round.size).toBe(12);
  });
});

describe('a farm saved with things lying on the green', () => {
  it('has what was left where something stands now put beside it, once, and leaves what lies on the grass', () => {
    const { walls } = streetSolids(S);
    const inside = (p) => walls.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ);
    for (const t of mine()) {
      const save = { bales: [], lostThings: { lying: { cap: { x: t.x, z: t.z, yaw: 1 } } }, keys: { keys: { bruin: { at: 'grass', x: t.x, z: t.z } } }, tools: { tools: { spanner: { place: 'ground', x: t.x, z: t.z, y: heights.heightAt(t.x, t.z) + 0.02, yaw: 0 } } } };
      expect(inside(t), t.name).toBe(true);
      clearMoved(save, S, heights.heightAt);
      for (const q of [save.lostThings.lying.cap, save.keys.keys.bruin, save.tools.tools.spanner]) {
        expect(inside(q), t.name).toBe(false);
        expect(Math.hypot(q.x - t.x, q.z - t.z), t.name).toBeLessThan(6);
      }
      const once = structuredClone(save);
      clearMoved(save, S, heights.heightAt);
      expect(save).toEqual(once);
    }
    const grass = { x: gr.x + 14, z: gr.z + 4 };
    const save = { bales: [], lostThings: { lying: { cap: { ...grass, yaw: 1 } } } };
    clearMoved(save, S, heights.heightAt);
    expect(save.lostThings.lying.cap).toMatchObject(grass);
  });
});

describe('the green in the village', () => {
  it('is merged into the street, its oaks one tree a material that sways from the ground, and nothing of it left when the village is far', async () => {
    const { buildVillage } = await import('../src/world/villageProps.ts');
    const scene = new THREE.Scene();
    const built = buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
    const oaks = built.group.getObjectByName('village-oaks');
    expect(oaks.userData.apart).toBe(true);
    expect(meshesOf(oaks)).toHaveLength(2);
    for (const t of S.v.trees) expect(Math.abs(oaks.position.y - heights.heightAt(t.x, t.z))).toBeLessThan(1.7); // the sway is from the group's own foot
    expect(scene.children.filter((o) => o.name === 'village-oaks')).toHaveLength(0); // in the village's own group, hidden with it
  });
});
