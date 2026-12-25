import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { neighbourFarmShape } from '../src/world/neighbourFarm.ts';
import { createRandom } from '../src/core/random.ts';

// The neighbour's slurry store put right (#1489): its pipe, its valve, its ladder's hoops, its sign, its panels and the marks that came through its apron.
// Most of these read the built shape rather than names, so they say what was wrong before as well as what is right now.

const S = neighbourFarmShape(LAYOUT);
const store = S.slurry;
const y0 = 3;

/** A mesh's separate lumps, each as its corners in the world: triangles that share a corner are one lump. */
function lumps(mesh) {
  const pos = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.index;
  const parent = new Map();
  const find = (k) => { while (parent.get(k) !== k) k = parent.get(k); return k; };
  const v = new THREE.Vector3();
  const points = new Map();
  const keyAt = (i) => {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const k = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    if (!parent.has(k)) { parent.set(k, k); points.set(k, v.clone()); }
    return k;
  };
  const n = index ? index.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => find(keyAt(index ? index.getX(i + j) : i + j)));
    parent.set(b, a);
    parent.set(find(c), a);
  }
  const out = new Map();
  for (const [k, p] of points) {
    const root = find(k);
    if (!out.has(root)) out.set(root, []);
    out.get(root).push(p);
  }
  return [...out.values()];
}

describe('the neighbour\'s slurry store put right (#1489)', () => {
  let dairy;
  let dm;
  let g;
  let parts; // every lump: { box, near, far, mesh }, near and far its least and greatest distance from the store's middle
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    dairy = await import('../src/world/dairyKit.ts');
    dm = dairy.dairyMaterials(createRandom(4), new THREE.MeshStandardMaterial());
    g = dairy.buildSlurryStore(store, y0, dm);
    g.updateMatrixWorld(true);
    parts = g.children.flatMap((mesh) => lumps(mesh).map((points) => {
      const out = points.map((p) => Math.hypot(p.x - store.x, p.z - store.z));
      return { mesh, points, box: new THREE.Box3().setFromPoints(points), near: Math.min(...out), far: Math.max(...out) };
    }));
  });
  /** The fittings: what stands outside the wall and doesn't go round it. */
  const fittings = () => parts.filter((p) => p.box.max.x - p.box.min.x < 5 && p.far > store.r + 0.005);

  it('holds every fitting to the wall or the ground through what it touches: no pipe short of the wall and no wheel in the air', () => {
    const all = fittings();
    expect(all.length).toBeGreaterThan(20);
    const held = new Set(all.filter((p) => p.near < store.r || p.box.min.y < y0 + 0.031));
    for (let grew = true; grew;) {
      grew = false;
      for (const p of all) {
        if (held.has(p)) continue;
        const reach = p.box.clone().expandByScalar(0.001);
        if ([...held].some((q) => reach.intersectsBox(q.box))) { held.add(p); grew = true; }
      }
    }
    const loose = all.filter((p) => !held.has(p)).map((p) => `${p.mesh.name || p.mesh.geometry.type} at ${p.box.getCenter(new THREE.Vector3()).sub(new THREE.Vector3(store.x, y0, store.z)).toArray().map((v) => v.toFixed(2))}`);
    expect(loose).toEqual([]);
  });

  it('takes the loading pipe into the wall through a flange wider than itself, with bolts in its face and a bracket under it', () => {
    const west = fittings().filter((p) => p.box.max.x < store.x - 1.2);
    const pipe = west.filter((p) => p.far - p.near > 0.3 && p.near < store.r - 0.02);
    expect(pipe.length, 'a pipe that starts in the wall').toBeGreaterThan(0);
    const y = pipe[0].box.getCenter(new THREE.Vector3()).y;
    const across = (p) => p.box.max.y - p.box.min.y;
    const flange = west.find((p) => p.near < store.r && p.far < store.r + 0.05 && across(p) > across(pipe[0]) * 1.5 && Math.abs(p.box.getCenter(new THREE.Vector3()).y - y) < 0.01);
    expect(flange, 'its flange on the wall').toBeTruthy();
    const bolts = west.filter((p) => across(p) < 0.04 && p.near < flange.far && p.far > flange.far && flange.box.clone().expandByScalar(0.03).containsBox(p.box));
    expect(bolts.length, 'bolts in the flange').toBeGreaterThanOrEqual(6);
    const under = west.filter((p) => p.near < store.r && p.box.max.y < y && p !== flange && !bolts.includes(p) && p.far > store.r + 0.2);
    expect(under.length, 'a bracket off the wall under it').toBeGreaterThan(0);
  });

  it('puts the valve\'s handwheel on a stem that goes down into the valve', () => {
    const west = fittings().filter((p) => p.box.max.x < store.x - 1.2);
    const size = (p) => p.box.getSize(new THREE.Vector3());
    const wheel = west.filter((p) => size(p).y < 0.04 && size(p).x > 0.18 && size(p).z > 0.18 && p.box.min.y > y0 + 0.65).sort((a, b) => b.box.min.y - a.box.min.y)[0]; // the highest: a flange is as flat and wide
    expect(wheel, 'a handwheel').toBeTruthy();
    const middle = wheel.box.getCenter(new THREE.Vector3());
    const stem = west.find((p) => size(p).x < 0.04 && size(p).z < 0.04 && p.box.min.y < middle.y - 0.2 && p.box.max.y > wheel.box.max.y && Math.hypot(p.box.getCenter(new THREE.Vector3()).x - middle.x, p.box.getCenter(new THREE.Vector3()).z - middle.z) < 0.01);
    expect(stem, 'a stem up through the wheel').toBeTruthy();
    const valve = west.find((p) => size(p).x > 0.12 && p !== wheel && p.box.max.y > stem.box.min.y && p.box.min.y < stem.box.min.y && p.box.containsPoint(new THREE.Vector3(middle.x, stem.box.min.y + 0.002, middle.z)));
    expect(valve, 'the stem in the valve').toBeTruthy();
  });

  it('takes the ladder\'s hoops round the climber\'s back, open to the wall, each joined to both stiles', () => {
    const lz = store.z + store.r + 0.35;
    const climber = (y) => new THREE.Vector3(store.x, y0 + y, lz + 0.3); // outside the ladder, facing the wall
    const ray = new THREE.Raycaster();
    const hoops = parts.filter((p) => p.box.max.y - p.box.min.y < 0.09 && p.box.max.x - p.box.min.x > 0.6 && p.box.min.y > y0 + 2 && p.box.max.x - p.box.min.x < 1.2);
    expect(hoops.length).toBeGreaterThanOrEqual(3);
    for (const h of hoops) {
      const y = (h.box.min.y + h.box.max.y) / 2 - y0;
      for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7]]) {
        ray.set(climber(y), new THREE.Vector3(dx, 0, dz).normalize());
        expect(ray.intersectObject(g, true)[0]?.distance ?? Infinity, `the hoop at ${y.toFixed(2)} towards ${dx},${dz}`).toBeLessThan(0.6);
      }
      expect(h.box.min.z, 'nothing of it on the wall\'s side of the ladder').toBeGreaterThan(lz - 0.03);
      for (const e of [-1, 1]) expect(Math.min(...h.points.map((p) => Math.hypot(p.x - (store.x + e * 0.22), p.z - lz))), `the hoop at ${y.toFixed(2)} to its stile`).toBeLessThan(0.025);
    }
  });

  it('fixes the danger sign flat on the wall by the ladder, with no post', () => {
    const sign = g.children.find((o) => o.material === dm.danger);
    const part = parts.find((p) => p.mesh === sign);
    expect(part.near, 'its back in the wall').toBeLessThan(store.r);
    expect(part.far, 'its face').toBeLessThan(store.r + 0.03);
    expect(Math.abs(part.box.getCenter(new THREE.Vector3()).x - store.x)).toBeLessThan(1.5);
    const beside = part.box.clone().expandByScalar(0.05);
    const posts = parts.filter((p) => p !== part && p.box.max.y - p.box.min.y > 1 && p.far > store.r + 0.005 && p.box.max.x - p.box.min.x < 0.3 && beside.intersectsBox(p.box));
    expect(posts).toHaveLength(0);
    // Its lettered face looks out from the wall, the texture the right way up on it.
    const uv = sign.geometry.getAttribute('uv');
    const pos = sign.geometry.getAttribute('position');
    const face = [16, 17, 18, 19].map((i) => ({ u: uv.getX(i), v: uv.getY(i), x: pos.getX(i), y: pos.getY(i) }));
    for (const c of face) {
      expect(c.u > 0.5).toBe(c.x > 0);
      expect(c.v > 0.5).toBe(c.y > 1.55);
    }
  });

  it('makes no two panels of the ring the same, and gives no two that meet the same one the other way round', () => {
    const ring = dairy.slurryPanels(24, createRandom(1));
    expect(new Set(ring.map((p) => `${p.cell} ${p.flip}`)).size).toBe(24);
    for (const n of [13, 24, 25]) dairy.slurryPanels(n, createRandom(2)).forEach((p, i, all) => expect(p.cell, `panel ${i} of ${n}`).not.toBe(all[(i + 1) % n].cell));
    const wall = g.children.find((o) => o.material === dm.slurryWall);
    const uv = wall.geometry.getAttribute('uv');
    const perPanel = uv.count / 24;
    const seen = Array.from({ length: 24 }, (_, i) => uv.getX(i * perPanel).toFixed(3) + ' ' + uv.getY(i * perPanel).toFixed(3));
    expect(new Set(seen).size, 'as built').toBe(24);
  });

  it('paints each of the twelve panels its own marks', async () => {
    const { concreteTexture, PANEL_CELLS } = await import('../src/world/kits/concrete.ts');
    const said = [];
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { if (k === 'clip') said.push([]); else said.at(-1)?.push([k, ...a].join(' ')); return { addColorStop() {} }; }), set: (t, k, v) => { t[k] = v; return true; } });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    concreteTexture(createRandom(3), 'panel');
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    expect(said).toHaveLength(PANEL_CELLS.cols * PANEL_CELLS.rows);
    expect(new Set(said.map((s) => s.join('\n'))).size).toBe(said.length);
  });

  it('lets none of the yard\'s marks through the apron: no offset that grows with the slope, and the apron clear above them with its edge in the ground', async () => {
    const { buildYardMarks } = await import('../src/world/neighbourYardProps.ts');
    const { mesh } = buildYardMarks(S, createRandom(911), y0 + 0.015); // on the slab's top (neighbourFarmProps.ts)
    // An offset by slope pulls the sheet forward by its slope across a pixel: at 1.7 m up and 12 m off that is 17 cm of ground, through anything 1 cm higher (#1489).
    expect(mesh.material.polygonOffsetFactor).toBe(0);
    const apron = parts.find((p) => p.far > store.r + 3 && p.box.max.y < y0 + 0.2);
    expect(apron.box.max.y - mesh.position.y, 'the apron over the marks').toBeGreaterThan(0.008);
    expect(apron.box.min.y, 'its edge').toBeLessThan(y0);
  });

  it('takes as many numbers from the yard\'s stream as it did, so nothing dealt after it moves', () => {
    let n = 0;
    const random = createRandom(4);
    dairy.dairyMaterials(() => { n++; return random(); }, new THREE.MeshStandardMaterial());
    expect(n).toBe(10579);
  });

  it('grows no weeds where the ladder is climbed or the tanker\'s hose goes on', () => {
    const weeds = g.children.find((m) => m.name === 'storeWeeds');
    const at = (mesh) => Math.atan2(mesh.position.x - store.x, mesh.position.z - store.z);
    const pipe = at(g.children.find((m) => m.name === 'loadingPipe'));
    const pos = weeds.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getX(i), pos.getZ(i));
      expect(a > pipe - 0.1 && a < 0.15, `a weed ${a.toFixed(2)} round from the ladder`).toBe(false);
    }
  });

  it('lays the spill clear above the apron and the joints it crosses', () => {
    const top = (name) => new THREE.Box3().setFromObject(g.children.find((m) => m.name === name)).max.y;
    expect(top('slurrySpill')).toBeGreaterThan(Math.max(top('storeApron'), top('storeApronJoints')) + 0.0035);
  });

  it('has no faces fighting for one plane', () => {
    expect(coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true }).map((f) => `${f.axis} at ${f.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
});
