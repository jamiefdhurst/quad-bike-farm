import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { FIELD_OAKS, fieldOakFrame, fieldOakModel, fieldOakStream } from '../src/world/kits/oak.ts';
import { dealOaks, fieldOaks, oakSeason } from '../src/world/fieldOaks.ts';
import { Scatter } from '../src/world/scatter.ts';
import { hedgeOakSpots, landTreeSpots, OAK_LEAN, OAK_TRUNK } from '../src/world/treeSpots.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { streamFor } from '../src/world/propStreams.ts';

// The farm's oaks (#2463), grown in four shapes where two downloaded models stood. Every spray is held to a twig and every stem to the one that bears it, as the
// willows' are (#564), and each shape to the room the old model it stands for filled, so no crown hangs into a way the old one cleared and no trunk leaves its collider.

const shapes = FIELD_OAKS.map((o, i) => [o.name, i]);
const tris = (geo) => geo.attributes.position.count / 3;
const corner = (geo, i) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, i);
let models;
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  models = FIELD_OAKS.map((_, i) => fieldOakModel(fieldOakStream(i), i));
});
afterAll(() => vi.unstubAllGlobals());

/** Spray `k` of a model as the line up its middle: [its foot, its head]. */
function spray(geo, k) {
  const at = (geo.userData.solid + k * 2) * 3;
  const ends = [new Map(), new Map()];
  for (let i = at; i < at + 6; i++) {
    const p = corner(geo, i);
    ends[geo.attributes.uv.getY(i) < 0.5 ? 0 : 1].set(p.toArray().map((v) => v.toFixed(5)).join(), p);
  }
  return ends.map((e) => { const [a, b] = [...e.values()]; return a.clone().add(b).multiplyScalar(0.5); });
}
/** How near the lines `a` to `b` and `c` to `d` come to each other, m. */
function between(a, b, c, d) {
  const line = new THREE.Line3(c, d);
  const near = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i <= 40; i++) {
    const p = a.clone().lerp(b, i / 40);
    best = Math.min(best, line.closestPointToPoint(p, true, near).distanceTo(p));
  }
  return best;
}
/** How far outside the skin of the line `pts`, `radii` thick at each point, `p` is, m: under 0 is inside it. */
function outside(p, pts, radii) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const line = new THREE.Line3(pts[i], pts[i + 1]);
    const t = line.closestPointToPointParameter(p, true);
    best = Math.min(best, line.at(t, new THREE.Vector3()).distanceTo(p) - (radii[i] + (radii[i + 1] - radii[i]) * t));
  }
  return best;
}

describe('a farm oak is joined up (#2463)', () => {
  it('comes in three shapes or more, each its own tree', () => {
    expect(FIELD_OAKS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(models.map((m) => m.near.attributes.position.array.slice(0, 9000).join())).size).toBe(FIELD_OAKS.length);
  });

  it.each(shapes)('%s: no leaf spray is off a twig: each one\'s foot is on a twig that is drawn', (_name, i) => {
    const geo = models[i].near;
    const twigs = fieldOakFrame(fieldOakStream(i), i).stems.filter((s) => s.part === 'twig');
    const n = (tris(geo) - geo.userData.solid) / 2;
    expect(n).toBeGreaterThan(800);
    const off = [];
    for (let k = 0; k < n; k++) {
      const [foot, head] = spray(geo, k);
      const gap = Math.min(...twigs.map((t) => between(foot, foot.clone().lerp(head, 0.15), t.pts[0], t.pts[1])));
      if (gap > 0.01) off.push(+gap.toFixed(3));
    }
    expect(off).toEqual([]);
  });

  it.each(shapes)('%s: no limb, branch, shoot or twig starts off the piece that bears it, and every one goes back to the trunk', (_name, i) => {
    const { stems, trunk } = fieldOakFrame(fieldOakStream(i), i);
    const bears = { leader: ['trunk'], limb: ['trunk', 'leader'], branch: ['limb'], shoot: ['limb', 'branch'], twig: ['limb', 'branch', 'shoot'] };
    for (const part of Object.keys(bears)) expect(stems.some((s) => s.part === part), part).toBe(true);
    for (const s of stems) {
      const parent = stems[s.on];
      expect(bears[s.part]).toContain(parent?.part ?? 'trunk');
      // The leader is drawn as the top of the trunk, one stem, so what grows from either is held to that.
      const [pts, radii] = !parent || parent.part === 'leader' ? [trunk.pts, trunk.radii] : [parent.pts, parent.pts.map((_, k) => parent.r0 + ((parent.r1 - parent.r0) * k) / (parent.pts.length - 1))];
      expect(outside(s.pts[0], pts, radii), `a ${s.part} on a ${parent?.part ?? 'trunk'}`).toBeLessThan(0.01);
      let [up, steps] = [s, 0];
      while (up && up.on >= 0) { up = stems[up.on]; steps++; expect(steps).toBeLessThan(8); }
      expect(up).toBeDefined();
    }
  });
});

// What the two old models measured at a scale of 1 (tree-oak-a.glb and tree-oak-b.glb, before they went): the box their leaves filled, and the lowest leaf by how far out it
// was, half a metre at a time. None reached past 2.53 m.
const OLD = [
  { min: [-2.19, 2.35, -2.22], max: [2.12, 7.02, 2.35], low: [2.7, 2.35, 2.47, 2.78, 3.14, 3.5] },
  { min: [-2.22, 2.89, -1.85], max: [2.24, 7.4, 2.42], low: [3.54, 3.07, 2.89, 3.11, 3.25, 4.12] },
];
/** Which of a builder's two lists shape `i` is dealt from. */
const listOf = (i) => Math.floor(i / (FIELD_OAKS.length / 2));

describe('a farm oak stands in the old model\'s room (#2463)', () => {
  it.each(shapes)('%s: under 6,000 triangles near and 750 far, as tall and as wide as the old model within a tenth', (_name, i) => {
    const { near, far } = models[i];
    expect(tris(near)).toBeLessThan(6000);
    expect(tris(far)).toBeLessThanOrEqual(750);
    const box = new THREE.Box3();
    for (let k = near.userData.solid * 3; k < near.attributes.position.count; k++) box.expandByPoint(corner(near, k));
    const size = box.getSize(new THREE.Vector3()).toArray();
    const old = OLD[listOf(i)];
    for (const k of [0, 2]) expect(Math.abs(size[k] / (old.max[k] - old.min[k]) - 1), 'xyz'[k]).toBeLessThan(0.1);
    expect(Math.abs(box.max.y / old.max[1] - 1)).toBeLessThan(0.03);
  });

  it.each(shapes)('%s: hangs no leaf lower, however far out, than the old model did, and reaches no further', (_name, i) => {
    const geo = models[i].near;
    const { low } = OLD[listOf(i)];
    const under = [];
    for (let k = geo.userData.solid * 3; k < geo.attributes.position.count; k++) {
      const p = corner(geo, k);
      if (!(p.y >= (low[Math.floor(Math.hypot(p.x, p.z) * 2)] ?? Infinity) - 1e-4)) under.push(p.toArray());
    }
    expect(under).toEqual([]);
  });

  it.each(shapes)('%s: has its trunk in its collider: its middle where `OAK_LEAN` says, about as thick as `OAK_TRUNK`', (_name, i) => {
    const { trunk } = fieldOakFrame(fieldOakStream(i), i);
    const [lx, lz] = OAK_LEAN[listOf(i)];
    const held = trunk.pts.map((p, k) => ({ p, r: trunk.radii[k] })).filter(({ p }) => p.y > 0.5 && p.y < 2);
    expect(held.length).toBeGreaterThan(1);
    for (const { p, r } of held) {
      expect(Math.hypot(p.x - lx, p.z - lz)).toBeLessThan(0.06);
      expect(Math.abs(r - OAK_TRUNK)).toBeLessThan(0.07);
    }
  });
});

describe('the farm\'s oaks by season (#2463)', () => {
  const colourAt = (geo, tri) => [0, 1, 2].map((k) => geo.attributes.color.array[tri * 9 + k]);
  const leafOf = (geo) => colourAt(geo, geo.userData.solid);

  it('turns their leaves and not their bark in autumn, some orange and some gold, and dulls them in winter, near and far alike', () => {
    const [green, autumn, winter] = ['green', 'autumn', 'winter'].map((s) => fieldOaks(s));
    expect([oakSeason({}), oakSeason({ autumn: true }), oakSeason({ winter: true })]).toEqual(['green', 'autumn', 'winter']);
    green.forEach((g, i) => {
      for (const d of ['near', 'far']) {
        const [r, , b] = leafOf(autumn[i][d].geometry);
        expect(r).toBeGreaterThan(b * 2);
        expect(Math.max(...leafOf(winter[i][d].geometry))).toBeLessThan(1);
        expect(colourAt(autumn[i][d].geometry, 0)).toEqual(colourAt(g[d].geometry, 0));
        expect(autumn[i][d].geometry.attributes.position.array.join()).toBe(g[d].geometry.attributes.position.array.join()); // the same tree in every season
      }
    });
    const turned = autumn.map((o) => leafOf(o.near.geometry)).map(([r, g]) => g / r);
    expect(Math.max(...turned) - Math.min(...turned)).toBeGreaterThan(0.1);
  });

  it('draws them all in one material that leans in the wind and takes the snow, and casts their shadows', async () => {
    const { coatable, materialKind } = await import('../src/world/snowCoat.ts');
    const materials = new Set(['green', 'autumn'].flatMap((s) => fieldOaks(s)).flatMap((o) => [o.near.material, o.far.material]));
    expect(materials.size).toBe(1);
    const [material] = materials;
    expect(material.userData.sway).toBe('tree');
    expect(material.alphaTest).toBeGreaterThan(0);
    expect(material.userData.snowPlant, 'leaf by leaf, not a white dome').toBe(true);
    expect(coatable({ kind: materialKind(material), transparent: material.transparent })).toBe(true);
    const scatter = new Scatter();
    scatter.oaks([[new THREE.Matrix4()], []]);
    const scene = new THREE.Scene();
    scatter.build(scene);
    for (const name of ['trees', 'treesFar']) expect(scene.getObjectByName(name).children.map((m) => m.castShadow)).toEqual([true]);
  });
});

// Where each builder places its oaks, and their trunks' colliders, are held to main's numbers from before #2463: the pit's, the hill's, the wood's and the lanes' by
// pitHillWoodStill and laneVillageMoorStill, and the farm's hedges' and the fields' over the lane here (the river has none on this farm). Then the one step between them and what is drawn.
/** FNV-1a over a string, as hex. */
function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
/** Main's, taken on main at 1be93a740 with this test's own stand-ins: an oak's matrix, a collider and a hook for each of 82, and the same for the fields' trees but the ashes' matrices. */
const MAIN = { hedges: { count: 246, hash: '4d720d3c' }, land: { count: 158, hash: '0a83fd16' } };

describe('every oak stands where it stood (#2463)', () => {
  const text = (list, dp = 5) => list.map((m) => m.elements.map((v) => (Math.abs(v) < 1e-6 ? 0 : v).toFixed(dp)).join()).sort();
  let lists;
  let spots;
  beforeAll(() => {
    spots = hedgeOakSpots(LAYOUT, createFields(LAYOUT), streamFor('buildTrees'));
    lists = [[], []];
    for (const o of spots) lists[o.v].push(new THREE.Matrix4().compose(new THREE.Vector3(o.ox, 0, o.oz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.yaw), new THREE.Vector3(o.s, o.s, o.s)));
  });

  it("stands the hedges' oaks and the fields' trees over the lane where main stood them, each matrix, collider and winch hook", async () => {
    const { buildTrees } = await import('../src/world/props.ts');
    const { standHedgeTrees } = await import('../src/world/hedgeTrees.ts');
    const heights = { heightAt: (x, z) => x * 0.01 + z * 0.02 }; // a slope of its own, so each stands at a height that says where it is
    const built = (build) => {
      const out = [];
      const add = (...a) => out.push(a.map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join());
      const cylinder = (half, r) => ({ setTranslation: (x, y, z) => ({ collider: [half, r, x, y, z] }) });
      build({
        layout: LAYOUT, heights, fields: createFields(LAYOUT), random: streamFor('buildTrees'), scene: new THREE.Scene(),
        RAPIER: { ColliderDesc: { cylinder } }, physics: { createCollider: (c) => add('collider', ...c.collider) }, anchors: { push: (a) => add('hook', a.x, a.y, a.z, a.r) },
        scatter: { oaks: (...args) => args.at(-1).forEach((list, v) => list.forEach((m) => add(`oak ${v}`, ...m.elements))) },
      });
      return { count: out.length, hash: fnv(out.join(';')) };
    };
    const land = (c) => standHedgeTrees(c, landTreeSpots(LAYOUT, streamFor('landTrees')), 'landTrees');
    expect({ hedges: built(buildTrees), land: built(land) }).toEqual(MAIN);
  });

  it('draws every tree a builder hands over once, at the matrix it was handed, in a shape of its own list, whatever order they come in', () => {
    expect(spots.length).toBeGreaterThan(30);
    const dealt = dealOaks(lists);
    const half = FIELD_OAKS.length / 2;
    expect(text(dealt.slice(0, half).flat())).toEqual(text(lists[0]));
    expect(text(dealt.slice(half).flat())).toEqual(text(lists[1]));
    expect(dealt.every((l) => l.length > 2), 'every shape is used').toBe(true);
    expect(dealOaks(lists.map((l) => [...l].reverse())).map((l) => text(l))).toEqual(dealt.map((l) => text(l)));
  });

  it('and the scatter draws those same matrices, near and far', () => {
    const scatter = new Scatter();
    scatter.oaks(lists);
    const scene = new THREE.Scene();
    scatter.build(scene);
    for (const name of ['trees', 'treesFar']) {
      const drawn = scene.getObjectByName(name).children.flatMap((m) => Array.from({ length: m.count }, (_, i) => { const x = new THREE.Matrix4(); m.getMatrixAt(i, x); return x; }));
      expect(text(drawn, 2)).toEqual(text(lists.flat(), 2));
    }
  });
});
