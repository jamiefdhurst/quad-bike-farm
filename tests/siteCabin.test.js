import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { seeded } from '../src/world/propStreams.ts';

// The Old Pit's cabin as Jamie asked for it (#1593, from testing #1202): no board through another or through the bars, the door filling its opening with no
// light past it, and a real air-conditioning unit standing on its bracket. Measured on the built meshes, each piece found again as a shell of its own.

const WALL = { x: 1.8, z: 1.2 }; // the outside of the end and the front walls
const DOOR = { x0: 0.55, x1: 1.45, y0: 0.47, y1: 2.5 };

/** Each separate piece of a merged mesh: its distinct corners, the ways its faces look, its edges' ways and its box. */
function shells(mesh) {
  const pos = mesh.geometry.getAttribute('position');
  const ids = new Map();
  const points = [];
  const parent = [];
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const id = Array.from({ length: pos.count }, (_, i) => {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 2e4)).join();
    if (!ids.has(key)) {
      ids.set(key, points.length);
      parent.push(points.length);
      points.push(new THREE.Vector3().fromBufferAttribute(pos, i));
    }
    return ids.get(key);
  });
  for (let i = 0; i < pos.count; i += 3) { parent[find(id[i])] = find(id[i + 1]); parent[find(id[i])] = find(id[i + 2]); }
  const out = new Map();
  const way = (list, v) => { if (!list.some((n) => Math.abs(n.dot(v)) > 0.9999)) list.push(v); };
  for (let i = 0; i < pos.count; i += 3) {
    const root = find(id[i]);
    if (!out.has(root)) out.set(root, { name: mesh.name, corners: new Set(), faces: [], edges: [] });
    const s = out.get(root);
    const [a, b, c] = [0, 1, 2].map((k) => points[id[i + k]]);
    for (let k = 0; k < 3; k++) s.corners.add(points[id[i + k]]);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.length() < 1e-9) continue;
    way(s.faces, n.normalize());
    for (const e of [b.clone().sub(a), c.clone().sub(b), a.clone().sub(c)]) way(s.edges, e.normalize());
  }
  return [...out.values()].map((s) => ({ ...s, corners: [...s.corners], box: new THREE.Box3().setFromPoints([...s.corners]) }));
}

/** How far two convex pieces are into each other, in metres (less than 0 where they are clear), by every way they could be parted. */
function depth(a, b) {
  if (!a.box.intersectsBox(b.box)) return -1;
  let least = Infinity;
  const ways = [...a.faces, ...b.faces, ...a.edges.flatMap((e) => b.edges.map((f) => e.clone().cross(f))).filter((v) => v.length() > 1e-3).map((v) => v.normalize())];
  const span = (s, w) => s.corners.reduce(([lo, hi], p) => { const d = p.dot(w); return [Math.min(lo, d), Math.max(hi, d)]; }, [Infinity, -Infinity]);
  for (const w of ways) {
    const [[a0, a1], [b0, b1]] = [span(a, w), span(b, w)];
    least = Math.min(least, a1 - b0, b1 - a0);
    if (least < 0) return least;
  }
  return least;
}

let model;
let group;
let of;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  model = await import('../src/world/siteCabinModel.ts');
  group = model.buildCabin(model.cabinMaterials(seeded(3))).group;
  const made = new Map();
  of = (name) => {
    if (!made.has(name)) {
      const mesh = group.children.find((m) => m.name === name);
      made.set(name, mesh ? shells(mesh) : []);
    }
    return made.get(name);
  };
});

const where = (s) => `${s.name} at ${s.box.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(2))}`;
const outside = (s) => s.box.max.x > WALL.x - 0.01 || Math.abs(s.box.min.z) > WALL.z - 0.01 || Math.abs(s.box.max.z) > WALL.z - 0.01;
/** The boards outside: the ply, the nailed planks, the leaning ones and the pallet's. */
const boards = () => ['relic-ply', 'relic-plank', 'wood'].flatMap((n) => of(n)).filter((s) => s.corners.length === 8 && outside(s));

describe("the cabin's boards (#1593)", () => {
  it('are each clear of every other, but for the two millimetres the pallet\'s are nailed into its bearers', () => {
    const all = boards();
    expect(all.length).toBeGreaterThan(18); // two of ply and the table's top, the planks nailed up, four leaning, the pallet's
    const through = [];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (depth(a, b) > 0.0025) through.push(`${where(a)} and ${where(b)}: ${depth(a, b).toFixed(3)}`); }));
    expect(through).toEqual([]);
  });

  it('are clear of the bars, their legs, the frames and their ledges, the walls and the skids', () => {
    const rest = ['bar', 'dark', 'trim', 'clad', 'rust', 'concrete'].flatMap((n) => of(n)).filter((s) => s.corners.length <= 24 && !s.corners.some((p) => !Number.isFinite(p.x)));
    const through = boards().flatMap((a) => rest.filter((b) => depth(a, b) > 1e-4).map((b) => `${where(a)} and ${where(b)}: ${depth(a, b).toFixed(4)}`));
    expect(through).toEqual([]);
  });

  it('lie flat on their windows\' frames, nowhere more than a centimetre off the nearest of it', () => {
    const nailed = [...of('relic-ply').filter((s) => s.box.min.y > 1), ...of('relic-plank')];
    expect(nailed.length).toBeGreaterThanOrEqual(5);
    for (const s of nailed) {
      const back = s.box.min.x > WALL.x ? s.box.min.x - WALL.x : s.box.min.z > WALL.z ? s.box.min.z - WALL.z : -WALL.z - s.box.max.z;
      const frame = of('trim').filter((t) => { const b = t.box.clone().expandByScalar(0.01); return b.intersectsBox(s.box); });
      expect(frame.length, where(s)).toBeGreaterThan(1);
      expect(back, where(s)).toBeLessThan(0.05);
    }
  });
});

describe("the cabin's downpipe (#1593)", () => {
  it('comes down clear of the chair tipped over under it', () => {
    const near = (s) => s.box.max.x < -0.8 && s.box.max.y < 1.1 && s.box.min.z > WALL.z;
    const chair = of('relic-plastic').filter(near);
    const pipe = of('bar').filter((s) => s.box.max.x < -1.6 && s.box.min.z > WALL.z + 0.05 && s.box.min.y < 1);
    expect([chair.length, pipe.length]).toEqual([expect.any(Number), 2]);
    expect(chair.length).toBeGreaterThan(8);
    expect(pipe.flatMap((a) => chair.filter((b) => depth(a, b) > -0.005).map((b) => `${where(a)} and ${where(b)}: ${depth(a, b).toFixed(3)}`))).toEqual([]);
  });
});

describe("the cabin's door (#1593)", () => {
  const leaf = () => of('clad').filter((s) => Math.abs(s.box.max.z - s.box.min.z - 0.045) < 1e-3)[0];

  it('fills its opening to within a centimetre at every edge, and never touches it', () => {
    const { min, max } = leaf().box;
    for (const gap of [min.x - DOOR.x0, DOOR.x1 - max.x, min.y - DOOR.y0, DOOR.y1 - max.y]) {
      expect(gap).toBeGreaterThan(0.002);
      expect(gap).toBeLessThanOrEqual(0.01);
    }
  });

  it('lets no line of light past it, from anywhere outside', () => {
    const solid = group.children.filter((m) => !m.material.transparent);
    const ray = new THREE.Raycaster();
    const random = seeded(1593);
    const { min, max } = leaf().box;
    const past = [];
    for (let i = 0; i < 2400; i++) {
      // A point in the slit round the leaf, at the leaf's face, and an eye anywhere in front of it: mostly nearly square on, as that is what sees through a slit.
      const t = random();
      const k = random();
      const at = [
        [DOOR.x0 + (min.x - DOOR.x0) * k, DOOR.y0 + (DOOR.y1 - DOOR.y0) * t], [max.x + (DOOR.x1 - max.x) * k, DOOR.y0 + (DOOR.y1 - DOOR.y0) * t],
        [DOOR.x0 + (DOOR.x1 - DOOR.x0) * t, DOOR.y0 + (min.y - DOOR.y0) * k], [DOOR.x0 + (DOOR.x1 - DOOR.x0) * t, max.y + (DOOR.y1 - max.y) * k],
      ][i % 4];
      const slit = new THREE.Vector3(at[0], at[1], max.z);
      const lean = i % 3 ? 0.35 : 1.5;
      const way = new THREE.Vector3((random() - 0.5) * lean, (random() - 0.5) * lean, -1).normalize();
      ray.set(slit.clone().addScaledVector(way, -0.004), way); // from the slit's mouth, past what stands in front of it
      ray.far = 3;
      const hit = ray.intersectObjects(solid, false)[0];
      if (!hit || hit.point.z < 1.09) past.push(`${slit.toArray().map((v) => v.toFixed(3))} towards ${way.toArray().map((v) => v.toFixed(2))}`);
    }
    expect(past).toEqual([]);
  }, 60000);
});

describe("the cabin's air-conditioning unit (#1593)", () => {
  it('stands on its bracket, and its bracket on the wall, within 2 mm', () => {
    expect(of('unit').length).toBeGreaterThan(20);
    const mine = (s) => s.box.max.x < -WALL.x + 0.01;
    const feet = of('relic-rust').filter((s) => mine(s) && s.box.min.y > 1.3);
    const steel = of('rust').filter((s) => mine(s) && s.box.min.y > 0.9);
    const arms = steel.filter((s) => s.box.max.x - s.box.min.x > 0.3 && s.box.max.y - s.box.min.y < 0.01);
    const legs = steel.filter((s) => s.box.max.y - s.box.min.y > 0.3 && s.box.max.x - s.box.min.x < 0.01);
    expect([feet.length, arms.length, legs.length]).toEqual([4, 2, 2]); // each foot a flange and its channel
    const low = Math.min(...of('unit').map((s) => s.box.min.y));
    for (const arm of arms) {
      const on = feet.filter((f) => f.box.max.z > arm.box.min.z && f.box.min.z < arm.box.max.z);
      expect(Math.abs(Math.min(...on.map((f) => f.box.min.y)) - arm.box.max.y)).toBeLessThan(0.002);
      expect(Math.abs(Math.max(...on.map((f) => f.box.max.y)) - low)).toBeLessThan(0.006); // and the case on its feet, its tray turned up round them
    }
    for (const leg of legs) expect(Math.abs(leg.box.max.x + WALL.x)).toBeLessThan(0.002);
  });

  it('has a round throat in its face with a fan in it, rings round that, and louvres on its face and its end', async () => {
    const face = (s) => Math.abs(s.box.min.x + WALL.x + 0.33) < 0.03;
    const rings = of('bar').filter((s) => face(s) && s.corners.length > 100);
    expect(rings.length).toBeGreaterThanOrEqual(6);
    const slats = of('unit').filter((s) => s.corners.length === 8 && s.box.max.y - s.box.min.y < 0.03);
    expect(slats.length).toBeGreaterThanOrEqual(18);
    const blades = of('relic-plastic').filter((s) => s.box.max.x < -WALL.x - 0.2 && s.box.min.y > 1.45 && s.box.getCenter(new THREE.Vector3()).z < 0.2);
    expect(blades.length).toBeGreaterThanOrEqual(3);
  });

  it('has no two faces on one plane, nor has the door, hidden or not, its sloping parts each turned square in turn', async () => {
    const { AIRCON_LEANS } = await import('../src/world/siteCabinAircon.ts');
    const turns = [0, AIRCON_LEANS.brace, AIRCON_LEANS.louvre, -AIRCON_LEANS.louvre, -AIRCON_LEANS.brace];
    for (const lean of turns) for (const axis of lean ? ['x', 'z'] : ['x']) {
      const turned = new THREE.Group();
      for (const m of group.children) turned.add(Object.assign(new THREE.Mesh(m.geometry.clone()[axis === 'x' ? 'rotateX' : 'rotateZ'](-lean), m.material), { name: m.name }));
      turned.updateMatrixWorld(true);
      const back = (at) => new THREE.Vector3(...at).applyAxisAngle(new THREE.Vector3(+(axis === 'x'), 0, +(axis === 'z')), lean);
      const here = (p) => p.x < -WALL.x + 0.001 && p.y > 0.9 && p.y < 2.1 || (p.x > 0.45 && p.x < 1.55 && p.z > 1.09 && p.z < 1.3 && p.y > 0.42 && p.y < 2.6);
      const found = coplanarOverlaps(turned, { gap: 0.002, minArea: 2e-5, textured: true, visibleOnly: false }).filter((f) => here(back(f.at)));
      expect(found.map((f) => `${f.a}/${f.b} ${f.area.toFixed(5)} at ${back(f.at).toArray().map((v) => v.toFixed(3))}`), `turned ${lean.toFixed(2)} about ${axis}`).toEqual([]);
    }
  }, 60000);
});
