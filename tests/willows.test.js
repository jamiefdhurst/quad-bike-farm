import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne, heights } from './helpers/pitHillWood.js';
import { roadNetwork } from '../src/world/roads.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { ATLAS, ATLAS_WIDTH, WILLOW_ATLAS } from '../src/world/kits/nature.ts';
import { crackWillowFrame, crackWillowModel, farWillowModel, pollardFrame, pollardModel, willowStream, WILLOW_SHAPES } from '../src/world/kits/willow.ts';
import { AUTUMN_TINTS } from '../src/world/autumn.ts';
import { WILLOW_TRUNK } from '../src/world/riverPlaces.ts';

// The river's crack willows and pollards (#564): the old ones were a cap on a trunk with a ring of strands hung from nothing. Every spray's foot is held to
// wood that is drawn, every branch's to the limb that bears it, and the trees along the river are instanced and out of a rider's way.

const shapes = Array.from({ length: WILLOW_SHAPES }, (_, i) => i);
const tris = (geo) => geo.attributes.position.count / 3;
const MODELS = [...shapes.map((i) => [`crack willow ${i}`, () => crackWillowModel(willowStream(i))]), ['pollard', () => pollardModel(willowStream('pollard'))]];

/** How far each spray's foot (the middle of its lower edge) is from the nearest wood as drawn, m. */
function footGaps(geo) {
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  const { solid, spray } = geo.userData;
  const at = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
  const wood = Array.from({ length: solid }, (_, t) => {
    const tri = new THREE.Triangle(at(t * 3), at(t * 3 + 1), at(t * 3 + 2));
    return { tri, mid: tri.getMidpoint(new THREE.Vector3()), r: Math.max(...[tri.a, tri.b, tri.c].map((v) => v.distanceTo(tri.getMidpoint(new THREE.Vector3())))) };
  });
  const gaps = [];
  const near = new THREE.Vector3();
  for (let t = solid; t < tris(geo); t += spray) {
    const foot = new Map();
    for (let i = t * 3; i < (t + spray) * 3; i++) if (uv.getY(i) < 1e-6) foot.set(`${p.getX(i)},${p.getY(i)},${p.getZ(i)}`, at(i));
    const ends = [...foot.values()];
    const mid = ends[0].clone().add(ends[1]).multiplyScalar(0.5);
    let gap = Infinity;
    for (const w of wood) if (w.mid.distanceTo(mid) - w.r < gap) gap = Math.min(gap, w.tri.closestPointToPoint(mid, near).distanceTo(mid));
    gaps.push(gap);
  }
  return gaps;
}

/** How far outside its parent's skin a stem starts, m: under 0 is inside it. */
function outside(stem, parent) {
  const foot = stem.pts[0];
  let best = Infinity;
  for (let i = 0; i + 1 < parent.pts.length; i++) {
    const [a, b] = [parent.pts[i], parent.pts[i + 1]];
    const line = new THREE.Line3(a, b);
    const t = line.closestPointToPointParameter(foot, true);
    best = Math.min(best, line.at(t, new THREE.Vector3()).distanceTo(foot) - (parent.radii[i] + (parent.radii[i + 1] - parent.radii[i]) * t));
  }
  return best;
}

beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
afterAll(() => vi.unstubAllGlobals());

describe('a willow is joined up (#564)', () => {
  it.each(MODELS)('%s: no leaf spray has its foot off the wood', (_name, make) => {
    const gaps = footGaps(make());
    expect(gaps.length).toBeGreaterThan(500);
    expect(gaps.filter((g) => g > 0.02)).toEqual([]);
  });

  it.each(shapes)('crack willow %i: no limb, branch or twig starts outside the piece that bears it, and every one goes back to the trunk', (i) => {
    const stems = crackWillowFrame(willowStream(i));
    expect(stems.filter((s) => s.part === 'branch').length).toBeGreaterThan(20);
    const bears = { limb: ['trunk'], branch: ['limb'], twig: ['limb', 'branch'] };
    for (const s of stems) {
      if (s.part === 'trunk') continue;
      const parent = stems[s.on];
      expect(bears[s.part]).toContain(parent.part);
      expect(outside(s, parent), `a ${s.part} on a ${parent.part}`).toBeLessThan(0);
    }
  });

  it('the pollard: every knob is sunk in the trunk\'s head and every shoot starts inside a knob', () => {
    const { trunk, knobs, shoots } = pollardFrame(willowStream('pollard'));
    for (const k of knobs) expect(outside({ pts: [k.at] }, trunk)).toBeLessThan(k.r * 0.5);
    for (const s of shoots) expect(s.pts[0].distanceTo(knobs[s.on].at)).toBeLessThan(knobs[s.on].r);
    expect(shoots.length).toBeGreaterThan(30);
  });
});

describe('a willow\'s size and cost (#564)', () => {
  it.each(MODELS)('%s: under 6,000 triangles near and a third of that or less far, and as tall far as near', (name, make) => {
    const near = make();
    const far = farWillowModel(near, name === 'pollard' ? 4 : undefined);
    expect(tris(near)).toBeLessThan(6000);
    expect(tris(far)).toBeLessThan(tris(near) / 3);
    const box = (g) => { g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()); };
    expect(box(far).y / box(near).y).toBeGreaterThan(0.85); // the far one the same size, so nothing jumps
    expect(box(far).y / box(near).y).toBeLessThan(1.15);
  });
  it.each(MODELS)('%s: hangs no leaf where cattle would have browsed it, 2.15 m and less', (_name, make) => {
    const geo = make();
    const p = geo.attributes.position;
    let low = Infinity;
    for (let i = geo.userData.solid * 3; i < p.count; i++) low = Math.min(low, p.getY(i));
    expect(low).toBeGreaterThanOrEqual(2.149);
  });
  it('is a tree\'s height: the crack willow 6.5 to 9 m at its own size, the pollard 3.8 to 5.4 m on a 2 m trunk', () => {
    const top = (g) => { g.computeBoundingBox(); return g.boundingBox.max.y; };
    for (const i of shapes) {
      expect(top(crackWillowModel(willowStream(i)))).toBeGreaterThan(6.5);
      expect(top(crackWillowModel(willowStream(i)))).toBeLessThan(9);
      for (const s of crackWillowFrame(willowStream(i)).filter((t) => t.part === 'trunk')) s.pts.forEach((p, k) => p.y > 0.4 && expect(Math.hypot(p.x, p.z) + s.radii[k]).toBeLessThan(WILLOW_TRUNK + 0.15));
    }
    expect(top(pollardModel(willowStream('pollard')))).toBeGreaterThan(3.8);
    expect(top(pollardModel(willowStream('pollard')))).toBeLessThan(5.4);
  });
  it('is cut from the last 256 px of the plants\' atlas, clear of every column drawn before', () => {
    expect(WILLOW_ATLAS.leaves.map((u) => u * ATLAS_WIDTH)).toEqual([768, 864]);
    expect(WILLOW_ATLAS.bark.map((u) => u * ATLAS_WIDTH)).toEqual([892, 1012]);
    for (const [k, [, u1]] of Object.entries(ATLAS)) expect(u1, k).toBeLessThanOrEqual(WILLOW_ATLAS.leaves[0]);
    const uv = crackWillowModel(willowStream(0)).attributes.uv;
    for (let i = 0; i < uv.count; i++) expect(uv.getX(i)).toBeGreaterThanOrEqual(WILLOW_ATLAS.leaves[0]);
  });
  it('turns yellow in autumn, its leaves and not its bark', () => {
    const [green, gold] = [undefined, AUTUMN_TINTS.willowLeaves].map((leaf) => crackWillowModel(willowStream(0), { leaf }));
    const { solid } = green.userData;
    const at = (g, tri) => [0, 1, 2].map((k) => g.attributes.color.array[tri * 9 + k]);
    expect(at(gold, solid - 1)).toEqual(at(green, solid - 1));
    const [r, , b] = at(gold, solid);
    expect(r).toBeGreaterThan(b * 2);
    expect([...gold.attributes.position.array]).toEqual([...green.attributes.position.array]); // the same tree in every season
  });
});

describe('the willows along the river (#564)', () => {
  let hill;
  beforeAll(() => { hill = buildOne('buildHill'); });
  const near = (name) => {
    const found = [];
    hill.scene.traverse((o) => { if (o.name === `${name}Near`) found.push(...o.children); });
    return found;
  };

  it('are instanced, near and far, in one material that leans in the wind: 13 crack willows in three shapes and two pollards', () => {
    const count = (list) => list.reduce((n, o) => n + o.count, 0);
    for (const [name, n] of [['willows', 13], ['pollards', 2]]) {
      expect(near(name).every((o) => o.isInstancedMesh)).toBe(true);
      expect(count(near(name)), name).toBe(n);
    }
    expect(new Set(near('willows').map((o) => o.geometry)).size).toBe(WILLOW_SHAPES);
    const materials = new Set([...near('willows'), ...near('pollards')].map((o) => o.material));
    expect(materials.size).toBe(1);
    expect([...materials][0].userData.sway).toBe('tree');
    expect([...materials][0].alphaTest).toBeGreaterThan(0);
    const swaps = [];
    hill.scene.traverse((o) => o.userData.farSwap && ['willows', 'pollards'].includes(o.name) && swaps.push(o.name));
    expect(swaps.sort()).toEqual(['pollards', 'willows', 'willows', 'willows']);
  });

  it('hang nothing lower than 2.5 m where you ride: between the crossing\'s posts and a metre either side, on a track, on the farm bridge or in a gateway', () => {
    const { crossing, bridge } = LAYOUT.hill.river;
    const roads = roadNetwork(LAYOUT);
    const ridden = (x, z) => Math.abs(x - crossing.x) < crossing.half + 1 || !!roads.surfaceAt(x, z) || Math.hypot(x - bridge.x, z - bridge.z) < 7
      || LAYOUT.hill.river.worn.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 5);
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const low = [];
    let seen = 0;
    for (const o of [...near('willows'), ...near('pollards')]) {
      const p = o.geometry.attributes.position;
      for (let k = 0; k < o.count; k++) {
        o.getMatrixAt(k, m);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m);
          if (!ridden(v.x, v.z)) continue;
          seen++;
          if (v.y - heights.heightAt(v.x, v.z) < 2.5) low.push(v.toArray().map((n) => +n.toFixed(1)));
        }
      }
    }
    expect(low).toEqual([]);
    expect(seen, 'the crowns reach over none of it: this checks nothing').toBeGreaterThan(0);
  });
});
