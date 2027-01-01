import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { seeded } from '../src/world/propStreams.ts';
import { PLANT } from '../src/world/plantSite.ts';

// The Old Pit's screening plant as Jamie asked for it (#1594, from testing #1202): no piece through another, the hopper's plates meeting at their corners, and a
// junction box with a stub of cable you can see. Measured on the built meshes, each piece found again as a shell of its own.
//
// What "passes through" means here: an edge of one piece goes in one side of a face of the other and out of it, by more than half a millimetre each way. Two
// pieces that only touch don't, so a belt lying on a roller is clear of it. Steel welded or bolted to steel in the same assembly may (a beam let into its
// leg); the belts, the box, its cable and its screws may not go through anything but what `JOINED` names, and no assembly through another but where they join.

const ground = (x) => -0.06 - 0.004 * x;
const SHAPES = [{ headX: 16, headY: 4.2, side: 1 }, { headX: 15.1, headY: 2.9, side: -1 }, { headX: 17.5, headY: 5.6, side: 1 }, { headX: 14, headY: 4.1, side: -1 }]; // the bench's, and a low, a long and a steep one

/** A geometry's triangles, as corners. */
function triangles(geo) {
  const pos = geo.getAttribute('position');
  const at = (i) => new THREE.Vector3().fromBufferAttribute(pos, geo.index ? geo.index.getX(i) : i);
  return Array.from({ length: (geo.index ? geo.index.count : pos.count) / 3 }, (_, t) => [at(t * 3), at(t * 3 + 1), at(t * 3 + 2)]);
}

/** Each separate piece of a mesh: its triangles that share corners. */
function shells(geo, name) {
  const ids = new Map();
  const parent = [];
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const id = (p) => {
    const key = `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`;
    if (!ids.has(key)) { ids.set(key, parent.length); parent.push(parent.length); }
    return ids.get(key);
  };
  const tris = triangles(geo).map((t) => ({ t, k: t.map(id) }));
  for (const { k } of tris) { parent[find(k[0])] = find(k[1]); parent[find(k[0])] = find(k[2]); }
  const out = new Map();
  for (const { t, k } of tris) {
    const root = find(k[0]);
    if (!out.has(root)) out.set(root, { name, tris: [] });
    out.get(root).tris.push({ t, box: new THREE.Box3().setFromPoints(t) });
  }
  return [...out.values()].map((s) => ({ ...s, box: s.tris.reduce((b, { box }) => b.union(box), new THREE.Box3()) }));
}

const [e1, e2, h, q, s, n] = Array.from({ length: 6 }, () => new THREE.Vector3());
/** Whether the edge from `a` to `b` goes in through the triangle and out the other side, half a millimetre each way. */
function pierces(a, b, [u, v, w]) {
  e1.subVectors(v, u);
  e2.subVectors(w, u);
  n.crossVectors(e1, e2);
  if (n.lengthSq() < 1e-16) return false;
  n.normalize();
  const [da, db] = [n.dot(q.subVectors(a, u)), n.dot(q.subVectors(b, u))];
  if (!((da > 5e-4 && db < -5e-4) || (da < -5e-4 && db > 5e-4))) return false;
  const dir = new THREE.Vector3().subVectors(b, a);
  h.crossVectors(dir, e2);
  const det = e1.dot(h);
  if (Math.abs(det) < 1e-14) return false;
  s.subVectors(a, u);
  const x = s.dot(h) / det;
  q.crossVectors(s, e1);
  const y = dir.dot(q) / det;
  return x > 1e-3 && y > 1e-3 && x + y < 1 - 1e-3;
}

/** Where two pieces pass through each other, or null. */
function through(a, b) {
  if (!a.box.intersectsBox(b.box)) return null;
  const both = a.box.clone().intersect(b.box);
  const [ta, tb] = [a.tris.filter((t) => t.box.intersectsBox(both)), b.tris.filter((t) => t.box.intersectsBox(both))];
  for (const p of ta) for (const r of tb) {
    if (!p.box.intersectsBox(r.box)) continue;
    for (const [x, y] of [[p.t, r.t], [r.t, p.t]]) for (let i = 0; i < 3; i++) if (pierces(x[i], x[(i + 1) % 3], y)) return x[i];
  }
  return null;
}
const where = (p) => `${p.name} at ${p.box.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(', ')}`;
const meet = (as, bs) => as.flatMap((a) => bs.filter((b) => b !== a && through(a, b)).map((b) => `${where(a)} through ${where(b)}`));

let model;
let mats;
const builds = new Map();
const built = (shape) => {
  const key = JSON.stringify(shape);
  if (!builds.has(key)) builds.set(key, model.buildScreeningPlant(mats, { ...shape, ground }));
  return builds.get(key);
};
const pieces = (shape) => built(shape).group.children.filter((o) => !o.material.transparent).flatMap((o) => shells(o.geometry, o.name));
/** The plant's assemblies, each as its pieces. */
const assembled = (shape) => Object.fromEntries(Object.entries(model.plantAssemblies(mats, { ...shape, ground }))
  .map(([name, parts]) => [name, [...parts.byMaterial].filter(([m]) => !m.transparent).flatMap(([m, geos]) => geos.flatMap((g) => shells(g, `${name} ${m.name}`)))]));

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  model = await import('../src/world/screeningPlantModel.ts');
  mats = model.plantMaterials(seeded(3), seeded(4));
});

const longest = (a, b) => (b.box.max.x - b.box.min.x) - (a.box.max.x - a.box.min.x);

describe("the plant's belts (#1594)", () => {
  it.each(SHAPES)('go through nothing, torn ends, return runs and all, with the head at $headX, $headY', (shape) => {
    const all = pieces(shape);
    const belts = all.filter((p) => p.name === 'belt');
    expect(belts.length).toBeGreaterThan(8);
    expect(meet(belts, all)).toEqual([]);
  });

  it('hang slack between their rollers, clear of the ground, and lie on every one of them', () => {
    for (const shape of SHAPES) {
      const belt = assembled(shape).conveyor2.filter((p) => p.name.endsWith('belt')).sort(longest)[0]; // the loop: round both drums and back
      const slope = Math.atan2(shape.headY - PLANT.tailY, shape.headX - PLANT.tailX);
      const off = (v) => (v.y - PLANT.tailY - Math.tan(slope) * (v.x - PLANT.tailX)) * Math.cos(slope);
      const points = belt.tris.flatMap(({ t }) => t);
      expect(Math.min(...points.map((v) => v.y - ground(v.x)))).toBeGreaterThan(0.05);
      expect(Math.min(...points.map(off))).toBeLessThan(-0.55); // it drops well below the line it would run along taut
      const top = points.filter((v) => off(v) > -0.02 && Math.abs(v.z) < 0.43);
      expect([Math.min(...top.map((v) => v.x)), Math.max(...top.map((v) => v.x))].map((x, i) => Math.abs(x - [PLANT.tailX, shape.headX][i]) < 0.2)).toEqual([true, true]); // joins the top run at both ends
    }
  });

  it('has its torn ends hanging below the frame, and one of each lying on the return run', () => {
    for (const shape of SHAPES) {
      const all = assembled(shape).conveyor2.filter((p) => p.name.endsWith('belt')).sort(longest);
      const tongues = all.filter((p) => p.box.max.z - p.box.min.z < 0.3);
      expect(tongues.length).toBe(8);
      const slope = (shape.headY - PLANT.tailY) / (shape.headX - PLANT.tailX);
      for (const t of tongues) expect(t.box.min.y, where(t)).toBeLessThan(PLANT.tailY + slope * (t.box.getCenter(new THREE.Vector3()).x - PLANT.tailX) - 0.27);
      const mesh = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(all[0].tris.flatMap(({ t }) => t)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const down = new THREE.Raycaster();
      const gap = tongues.map((t) => Math.min(...t.tris.flatMap(({ t: c }) => c).map((v) => { down.set(v, new THREE.Vector3(0, -1, 0)); return down.intersectObject(mesh)[0]?.distance ?? 9; })));
      expect(gap.filter((g) => g < 0.01).length).toBeGreaterThanOrEqual(2);
      expect(Math.min(...gap)).toBeGreaterThan(0);
    }
  });
});

/** The pairs of assemblies that are joined, and how: everything else is clear. */
const JOINED = {
  'hopper/crusher': 'the throat is welded into the feed plate',
  'hopper/junctionBox': 'its channels are bolted to the leg and the conduit clipped to the beam',
};

describe("the plant's pieces (#1594)", () => {
  it.each(SHAPES)('pass through no other assembly but where the two are joined, with the head at $headX, $headY', (shape) => {
    const a = assembled(shape);
    const names = Object.keys(a).filter((k) => k !== 'streaks' && k !== 'pad'); // (the pad has their feet in it)
    const bad = names.flatMap((one, i) => names.slice(i + 1).filter((two) => !JOINED[`${one}/${two}`]).flatMap((two) => meet(a[one], a[two])));
    expect(bad).toEqual([]);
  });

  it("keeps the hopper out of the crusher but for its throat, welded into the feed plate and its flanges, and the box's own pieces clear of the steel but for its channels and clips", () => {
    const a = assembled(SHAPES[0]);
    expect(meet(a.hopper, a.crusher).filter((l) => !/crusher (rustDark|crusher) at 0\.00, 2\.(19|20|25), 0\.00$/.test(l))).toEqual([]);
    const box = a.junctionBox.filter((p) => p.box.max.x < -1.23); // the box, its lid, its glands, the cable and its cores: all of it that isn't a channel or a clip
    expect(box.length).toBeGreaterThan(20);
    expect(meet(box, Object.entries(a).filter(([k]) => k !== 'junctionBox' && k !== 'streaks').flatMap(([, v]) => v))).toEqual([]);
  });

  it('has no two faces on one plane, hidden or not, with each conveyor and each of the hopper\'s plates turned square', () => {
    const a = model.plantAssemblies(mats, { ...SHAPES[0], ground });
    const slope = (t, h1) => Math.atan2(h1[1] - t[1], h1[0] - t[0]);
    const turns = {
      hopper: [[0, 0, 0], [0, 0, Math.atan2(1.15, 1.7)], [0, 0, -Math.atan2(1.15, 1.7)], [Math.atan2(0.95, 1.7), 0, 0], [-Math.atan2(0.95, 1.7), 0, 0]],
      crusher: [[0, 0, 0]], screen: [[0, 0, 0]], generator: [[0, 0, 0]], junctionBox: [[0, 0, 0]],
      conveyor1: [[0, 0, 0], [0, 0, -slope([0.3, 0.75], [5.4, 2.55])]], conveyor2: [[0, 0, 0], [0, 0, -slope([PLANT.tailX, PLANT.tailY], [16, 4.2])]],
    };
    const bad = Object.entries(turns).flatMap(([name, list]) => list.flatMap((turn) => {
      const group = a[name].build();
      group.rotation.set(...turn);
      return coplanarOverlaps(group, { gap: 0.002, minArea: 4e-5, textured: true, visibleOnly: false })
        .map((f) => `${name} turned ${turn.map((v) => v.toFixed(2))}: ${f.a}/${f.b} ${'xyz'[f.axis]}${f.dir > 0 ? '+' : '-'} at ${f.at.map((v) => v.toFixed(3))} area ${f.area.toFixed(5)}`);
    }));
    expect(bad).toEqual([]);
  });
});

describe("the plant's hopper (#1594)", () => {
  const at = (k, y) => [0.6 + (1.15 * (y - 2.2)) / 1.7, 0, 0.5 + (0.95 * (y - 2.2)) / 1.7][k]; // half its width and its depth at a height

  it('has its plates meet at every corner, from the throat to the rim: no line gets out between them', () => {
    const { group } = built(SHAPES[0]);
    const ray = new THREE.Raycaster();
    const out = [];
    for (let y = 2.35; y < 3.8; y += 0.05) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = -12; i <= 12; i++) {
      const to = new THREE.Vector3(sx * at(0, y) + i * 0.004, 0, sz * at(2, y) - i * 0.004 * sx * sz);
      ray.set(new THREE.Vector3(0, y, 0), to.normalize());
      ray.far = Math.hypot(at(0, y), at(2, y)) + 0.03;
      if (!ray.intersectObject(group).some((f) => f.distance > 0.35)) out.push(`${y.toFixed(2)}: ${to.x.toFixed(2)}, ${to.z.toFixed(2)}`);
    }
    expect(out).toEqual([]);
  });

  it('has every stone in its mouth held by a bar on both sides', () => {
    const { hopper } = assembled(SHAPES[0]);
    const bars = hopper.filter((p) => p.name === 'hopper rustDark' && Math.abs(p.box.max.y - 3.898) < 0.002 && p.box.max.x - p.box.min.x < 0.05);
    const stones = hopper.filter((p) => p.name === 'hopper hardcore');
    expect([bars.length, stones.length]).toEqual([10, 8]);
    for (const s of stones) {
      const held = bars.filter((b) => b.box.max.x > s.box.min.x + 0.002 && b.box.min.x < s.box.max.x - 0.002);
      expect(held.length, where(s)).toBe(2);
    }
  });

  it('has none of them run on past a corner', () => {
    const { group } = built(SHAPES[0]);
    const past = pieces(SHAPES[0]).filter((p) => /^(rust|crusher)$/.test(p.name) && p.box.max.y > 3.7 && p.box.min.y > 2 && p.box.max.x - p.box.min.x > 1 && p.box.getCenter(new THREE.Vector3()).length() < 4.2)
      .flatMap((p) => p.tris.flatMap(({ t }) => t).filter((v) => Math.abs(v.x) > at(0, v.y) + 0.03 || Math.abs(v.z) > at(2, v.y) + 0.03).map((v) => `${where(p)}: ${v.toArray().map((c) => c.toFixed(2))}`));
    expect(group.children.length).toBeGreaterThan(5);
    expect([...new Set(past)]).toEqual([]);
  });
});

describe("the plant's junction box (#1594)", () => {
  it.each(SHAPES.slice(0, 2))('shows you its lid and the cut cable\'s copper from where `tp me plant` puts you, and from the open side', (shape) => {
    const { group } = built(shape);
    const ray = new THREE.Raycaster();
    const a = model.plantAssemblies(mats, { ...shape, ground }).junctionBox;
    const bits = a.byMaterial.get(mats.red).flatMap((g) => shells(g, 'red'));
    const ends = bits.sort((p, r) => p.box.min.y - r.box.min.y).slice(0, 4);
    for (const eye of [new THREE.Vector3(-5, 1.66, 0), new THREE.Vector3(-3.2, 1.66, shape.side * 3.6)]) {
      const seen = ends.filter((p) => {
        const to = p.box.getCenter(new THREE.Vector3());
        ray.set(eye, to.clone().sub(eye).normalize());
        const hit = ray.intersectObject(group)[0];
        return hit && hit.object.name === 'red';
      });
      expect(seen.length).toBeGreaterThan(1);
    }
    expect(Math.min(...ends.map((p) => p.box.min.y))).toBeGreaterThan(0.5);
    expect(Math.max(...ends.map((p) => p.box.max.y))).toBeLessThan(1.1); // hanging from under a box at chest height
  });
});

describe("the cabin's pallet (#1594)", () => {
  // The two places the cabin is dealt by its plant (`cabinSpots` in pitPlaces.ts), on either side of it, in the plant's frame: [x, z, turn].
  const SPOTS = [1, -1].flatMap((side) => [[4.2, side * 2.6, side > 0 ? 0 : Math.PI, side], [PLANT.padX0 - 2.8, 0, Math.PI / 2, side]]);

  it.each(SPOTS)('is out from under the conveyor\'s legs, as is everything else of the cabin, with it at %f, %f turned %f', async (x, z, turn, side) => {
    const { buildCabin, cabinMaterials } = await import('../src/world/siteCabinModel.ts');
    const at = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const cabin = buildCabin(cabinMaterials(seeded(3))).group.children.filter((o) => !o.material.transparent).flatMap((o) => shells(o.geometry.clone().applyMatrix4(at), `cabin ${o.name}`));
    const boards = cabin.filter((p) => p.name === 'cabin wood' && p.box.min.y < 1);
    expect(boards.length).toBeGreaterThan(12);
    const plant = Object.entries(assembled({ headX: 16, headY: 4.2, side: -side })).filter(([k]) => k !== 'pad').flatMap(([, v]) => v);
    expect(meet(cabin, plant)).toEqual([]);
    const near = boards.flatMap((b) => plant.filter((q) => b.box.clone().expandByScalar(0.1).intersectsBox(q.box)).map((q) => `${where(b)} by ${where(q)}`));
    expect(near).toEqual([]);
  });
});
