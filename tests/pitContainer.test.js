import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { seeded } from '../src/world/propStreams.ts';

// The Old Pit's container as Jamie asked for it (#1596, from testing #1202): its chain locked through its padlock, no seeing in between its doors, and no plain
// rectangle on it. Measured on the built meshes, each piece found again as a shell of its own; and the same chain on the pit's lane gate.

const FRONT = 3.03; // the door end's face
const V = (...a) => new THREE.Vector3(...a);

/** Each separate piece of a merged mesh: its distinct corners and its box. */
function shells(mesh) {
  const pos = mesh.geometry.getAttribute('position');
  const ids = new Map();
  const points = [];
  const parent = [];
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const id = Array.from({ length: pos.count }, (_, i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 2e5)).join();
    if (!ids.has(key)) { ids.set(key, points.length); parent.push(points.length); points.push(V().fromBufferAttribute(pos, i)); }
    return ids.get(key);
  });
  for (let i = 0; i < pos.count; i += 3) { parent[find(id[i])] = find(id[i + 1]); parent[find(id[i])] = find(id[i + 2]); }
  const out = new Map();
  points.forEach((p, i) => { const root = find(i); if (!out.has(root)) out.set(root, []); out.get(root).push(p); });
  return [...out.values()].map((corners) => ({ corners, box: new THREE.Box3().setFromPoints(corners) }));
}

/** A chain link's ring from its corners: its middle, its long way, and the line round the middle of its wire. */
function ring(link) {
  const mid = link.corners.reduce((s, p) => s.add(p), V()).divideScalar(link.corners.length);
  const far = (way) => link.corners.reduce((best, p) => (way(p) > way(best) ? p : best)).clone().sub(mid);
  const long = far((p) => p.distanceTo(mid)).normalize();
  const off = (p) => p.clone().sub(mid).addScaledVector(long, -p.clone().sub(mid).dot(long));
  const wide = off(far((p) => off(p).length()).add(mid)).normalize(); // its widest corners
  const line = Array.from({ length: 48 }, (_, i) => mid.clone().addScaledVector(long, 0.0248 * Math.cos((i / 24) * Math.PI)).addScaledVector(wide, 0.016 * Math.sin((i / 24) * Math.PI)));
  return { mid, long, line };
}

/** How many times one closed line goes through another (Gauss's sum): 0 for two rings only lying near each other. */
function linked(a, b) {
  let sum = 0;
  const side = (l, i) => [l[i].clone().add(l[(i + 1) % l.length]).divideScalar(2), l[(i + 1) % l.length].clone().sub(l[i])];
  for (let i = 0; i < a.length; i++) {
    const [p, dp] = side(a, i);
    for (let j = 0; j < b.length; j++) {
      const [q, dq] = side(b, j);
      const r = p.clone().sub(q);
      sum += r.dot(dp.clone().cross(dq)) / r.length() ** 3;
    }
  }
  return Math.round(Math.abs(sum / (4 * Math.PI)));
}
/** How near the faces of two wires come: a link is drawn out long, so its own is 7 mm through (`wire`) at its ends, which is where it meets the next. */
const apart = (a, b) => Math.min(...a.line.flatMap((p) => b.line.map((q) => p.distanceTo(q)))) - a.wire - b.wire;

/** The chain and lock of a built thing, found in its meshes: the links in order along the chain, and the shackle's line, down its legs and through the body. */
function chainOf(chainMesh, lockMesh, shackleBar, across) {
  const rings = shells(chainMesh).filter((s) => s.corners.length > 20).map((s) => ({ ...ring(s), wire: 0.007, corners: s.corners }));
  const bend = shells(lockMesh).filter((s) => s.corners.length > 40).sort((a, b) => b.corners.length - a.corners.length)[0]; // the round bar; the plates have eight corners
  const box = bend.box;
  const c = box.getCenter(V());
  const r = box.getSize(V())[across] / 2 - shackleBar;
  const line = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; const p = V(c.x, box.min.y + Math.sin(a) * r, c.z); p[across] += Math.cos(a) * r; return p; });
  for (const s of [-1, 0, 1]) { const p = V(c.x, box.min.y - 0.03, c.z); p[across] += s * r; line.push(p); } // closed through the body, a little way down in it
  const plates = shells(lockMesh).filter((s) => s.corners.length === 8);
  return { rings, shackle: { line, wire: shackleBar }, bend: box, body: plates.reduce((b, s) => b.union(s.box), new THREE.Box3()) };
}

/** What a chain locked through its padlock has to be, wherever it is. */
function expectLocked({ rings, shackle, body }, bars, barRadius) {
  const through = rings.filter((l) => linked(l.line, shackle.line) === 1);
  expect(through).toHaveLength(2); // the two end links, each round the shackle
  for (const l of through) {
    expect(Math.abs(apart(l, shackle)), 'the lock hangs from them').toBeLessThan(0.0015);
    expect(Math.min(...l.line.map((p) => p.y))).toBeLessThan(Math.max(...shackle.line.map((p) => p.y)));
    expect(Math.min(...l.line.map((p) => p.y)) - 0.0045).toBeGreaterThan(body.max.y - 0.001); // and it is not in its body
  }
  expect(body.max.y).toBeLessThan(Math.min(...rings.map((l) => l.mid.y))); // it is the lowest thing on the chain
  // Every link through the next, all the way from one end to the other.
  const next = rings.map((a, i) => rings.flatMap((b, j) => (i !== j && a.mid.distanceTo(b.mid) < 0.06 && linked(a.line, b.line) === 1 ? [j] : [])));
  const ends = next.flatMap((n, i) => (n.length === 1 ? [i] : []));
  expect(ends).toHaveLength(2);
  expect(ends.every((i) => through.includes(rings[i]))).toBe(true);
  const seen = [ends[0]];
  for (let on = next[ends[0]].find((j) => !seen.includes(j)); on !== undefined; on = next[on].find((j) => !seen.includes(j))) {
    const gap = apart(rings[on], rings[seen[seen.length - 1]]); // less where the chain bends round a bar, as two links meet there on their sides, where the wire is finer
    expect(gap, `link ${seen.length}`).toBeLessThan(0.002);
    expect(gap, `link ${seen.length}`).toBeGreaterThan(-0.009);
    seen.push(on);
  }
  expect(seen).toHaveLength(rings.length);
  for (const bar of bars) { // it touches each bar, and goes into neither
    const gap = Math.min(...rings.flatMap((l) => l.corners.map((p) => Math.hypot(p.x - bar.x, p.z - bar.z)))) - barRadius;
    expect(Math.abs(gap)).toBeLessThan(0.002);
  }
}

let group;
const mesh = (name) => group.children.find((m) => m.name === name);
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildContainer, containerMaterials } = await import('../src/world/containerModel.ts');
  group = buildContainer(containerMaterials(seeded(3)), seeded(4)).group;
  group.updateMatrixWorld(true);
});

describe("the container's chain (#1596)", () => {
  it('has its two ends joined in the padlock\'s shackle, every link through the next, round both inner locking bars', () => {
    const bars = [-0.32, 0.32].map((z) => ({ x: FRONT + 0.025, z }));
    expectLocked(chainOf(mesh('chain'), mesh('lock'), 0.005, 'z'), bars, 0.017);
  });

  it('is clear of the leaves behind it', () => {
    const back = Math.min(...shells(mesh('chain')).map((s) => s.box.min.x));
    expect(back).toBeGreaterThan(FRONT - 0.03); // the lip of rubber over the join, the furthest out the leaves come there
  });
});

describe("the lane gate's chain (#1596)", () => {
  it('is locked the same way round its two closing stiles', async () => {
    const { Parts } = await import('../src/world/parts.ts');
    const { addChainAndLock, lockMaterials } = await import('../src/world/entranceKit.ts');
    const parts = new Parts();
    const mats = lockMaterials();
    for (const [k, m] of Object.entries(mats)) m.name = k;
    addChainAndLock(parts, mats, 0.91, 0.1);
    const g = parts.build();
    const of = (name) => g.children.find((m) => m.name === name);
    expectLocked(chainOf(of('chain'), of('lock'), 0.005, 'x'), [{ x: -0.05, z: 0 }, { x: 0.05, z: 0 }], 0.022);
    expect(Math.max(...shells(of('chain')).map((s) => s.box.max.y))).toBeLessThan(0.932); // under the rail above it (kits/gates.ts `yardLeaf`)
  });
});

describe("the container's doors (#1596)", () => {
  /** The leaves' steel stiles: the upright pieces of the frame as high as the opening and no deeper than a leaf. */
  const stiles = () => shells(mesh('frame')).filter((s) => { const d = s.box.getSize(V()); return d.y > 2.1 && d.y < 2.3 && d.z < 0.12 && s.box.min.x > FRONT - 0.15; });

  it('close to within a centimetre of each other', () => {
    const inner = stiles().filter((s) => Math.abs(s.box.getCenter(V()).z) < 0.1).sort((a, b) => a.box.min.z - b.box.min.z);
    expect(inner).toHaveLength(2);
    const gap = inner[1].box.min.z - inner[0].box.max.z;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThanOrEqual(0.01);
  });

  it('have rubber on each that meets and laps the other\'s, from sill to header', () => {
    const at = shells(mesh('rubber')).filter((s) => s.box.getSize(V()).y > 2 && Math.abs(s.box.getCenter(V()).z) < 0.05);
    const [left, right] = [at.filter((s) => s.box.getCenter(V()).z > 0), at.filter((s) => s.box.getCenter(V()).z < 0)];
    expect(Math.min(...left.map((s) => s.box.min.z))).toBeLessThan(Math.max(...right.map((s) => s.box.max.z)) - 0.005);
  });

  it('let no line from outside in round either of them', () => {
    const solid = group.children.filter((m) => !m.material.transparent);
    const ray = new THREE.Raycaster();
    const r = seeded(1596);
    const inside = [];
    for (let i = 0; i < 3000; i++) {
      // A point in one of the slits (the middle, a hinge side, the sill's or the header's) at the leaves' depth, and an eye anywhere in front of it: mostly nearly square on.
      const along = (r() - 0.5) * 2;
      const at = [
        V(FRONT - 0.06, 1.475 + along * 1.1, (r() - 0.5) * 0.02), V(FRONT - 0.06, 1.475 + along * 1.1, 1.072 + (r() - 0.5) * 0.03), V(FRONT - 0.06, 1.475 + along * 1.1, -1.072 + (r() - 0.5) * 0.03),
        V(FRONT - 0.06, 0.371 + (r() - 0.5) * 0.03, along * 1.07), V(FRONT - 0.06, 2.579 + (r() - 0.5) * 0.03, along * 1.07),
      ][i % 5];
      const lean = i % 3 ? 0.3 : 1.6;
      const way = V(-1, (r() - 0.5) * lean, (r() - 0.5) * lean).normalize();
      ray.set(at.clone().addScaledVector(way, -0.9), way);
      ray.far = 3;
      const hit = ray.intersectObjects(solid, false)[0];
      if (!hit || hit.point.x < FRONT - 0.12) inside.push(at.toArray().map((v) => v.toFixed(3)).join());
    }
    expect(inside).toEqual([]);
  });
});

describe("the container's faces (#1596)", () => {
  it('have no two on one plane, hidden or not', () => {
    const fights = coplanarOverlaps(group, { gap: 0.003, minArea: 2e-5, textured: true, visibleOnly: false });
    expect(fights.map((f) => `${f.a}/${f.b} ${'xyz'[f.axis]}${f.dir} at ${f.at.map((v) => v.toFixed(3))} area ${f.area.toFixed(5)}`)).toEqual([]);
  });

  it('are all in a texture, none a flat colour', () => {
    for (const m of group.children) expect(m.material.map, m.name).toBeTruthy();
  });

  it('give each side, the end and each leaf a part of the page of its own, in its real proportions', () => {
    const pos = mesh('skin').geometry.getAttribute('position');
    const uv = mesh('skin').geometry.getAttribute('uv');
    const { width, height } = { width: 2560, height: 1536 };
    const size = {};
    for (let i = 0; i < pos.count; i++) {
      const p = V().fromBufferAttribute(pos, i);
      const name = p.x > 2.92 ? (p.z > 0 ? 'leafA' : 'leafB') : p.x < -2.95 && Math.abs(p.z) < 1.1 ? 'end' : p.z > 1 ? 'sideA' : 'sideB';
      if (p.x > 2.98 && p.y > 0.95 && p.y < 1.15 && p.z < 0) continue; // the approval plate, on its own part
      size[name] ??= { world: new THREE.Box3(), page: new THREE.Box2() };
      size[name].world.expandByPoint(p);
      size[name].page.expandByPoint(new THREE.Vector2(uv.getX(i) * width, uv.getY(i) * height));
    }
    const names = Object.keys(size);
    expect(names.sort()).toEqual(['end', 'leafA', 'leafB', 'sideA', 'sideB']);
    for (const n of names) {
      const w = size[n].world.getSize(V());
      const p = size[n].page.getSize(new THREE.Vector2());
      expect((p.x / Math.max(w.x, w.z)) / (p.y / w.y), n).toBeCloseTo(1, 1); // as many pixels to the metre across as up, so a spot of rust is round
      for (const o of names) if (o !== n) expect(size[n].page.intersectsBox(size[o].page), `${n} and ${o}`).toBe(false);
    }
  });
});
