import { LIFT } from '../src/world/laneGardenProps.ts';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { villageShape, TERRACE_LIFT } from '../src/world/village.ts';

// The front door of every house and cottage in Nether Thornby and on its lane, their flowers, and the farmhouse's front roof (#1511). Jamie: "the letterbox is too high, the handle and
// surround are mismatched and at the wrong height"; "House flowers are basic, the roof has some alpha-fighting on the front". All of it is measured from the
// meshes `buildHouse` and `buildCottage` make and from what is painted on the door, not from the numbers that placed them.
const S = villageShape(LAYOUT);
const HOUSES = [...S.buildings, ...S.laneBuildings].filter((b) => b.design || b.kind === 'cottage');
let painted; // every rectangle filled on the canvases: { fill, x, y, w, h }
let built;
let build; // one house, on what ground it's given

/** A canvas that keeps the rectangles filled on it. */
function recordingCanvas() {
  const canvas = fakeCanvas();
  const ctx = canvas.getContext('2d');
  const rects = [];
  const seen = new Proxy(ctx, {
    get: (t, k) => (k === 'fillRect' ? (x, y, w, h) => void rects.push({ fill: t.fillStyle, x, y, w, h }) : t[k]),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  painted.push(rects);
  return { ...canvas, getContext: () => seen };
}

beforeAll(async () => {
  painted = [];
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildHouse } = await import('../src/world/villageHouses.ts');
  const { buildCottage } = await import('../src/world/villageBuildings.ts');
  const { makeVillageMaterials } = await import('../src/world/villageMaterials.ts');
  const { doorTexture } = await import('../src/world/neighbourTextures.ts');
  vi.stubGlobal('document', { createElement: recordingCanvas });
  doorTexture(() => 0.5, '#2d4a3a', { brass: false });
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  build = (at, i, { heightAt = () => 0, yardTop, ...rest } = {}) => {
    const b = { ...at, x: 0, z: 0, yaw: 0 };
    const root = new THREE.Group();
    const M = makeVillageMaterials(() => 0.5, { doorColours: [b.door, ...(b.doors ?? [])], renders: [b.paint] });
    const solid = [];
    const ctx = { root, S, groups: [], heights: { heightAt }, fixedBox: (...a) => void solid.push(a), M, random: () => 0.5, night: [] };
    if (b.design) buildHouse(ctx, b, i, yardTop);
    else buildCottage(ctx, b, i, rest);
    root.updateMatrixWorld(true);
    return { b, root, M, solid };
  };
  built = HOUSES.map((at, i) => build(at, i));
}, 60000);

const box = (o) => new THREE.Box3().setFromObject(o);
const all = (root, test) => { const out = []; root.traverse((o) => { if (o.isMesh && test(o)) out.push(o); }); return out; };
/** A house's doors, each with the furniture on it. */
const doorsOf = ({ root }) => all(root, (o) => o.userData.door).map((door) => {
  const d = box(door);
  const near = (kind) => all(root, (o) => o.userData.furniture === kind).filter((o) => box(o).intersectsBox(d.clone().expandByScalar(0.045)));
  return { door, d, letterbox: near('letterbox'), knob: near('knob'), knocker: near('knocker') };
});
const farmhouse = () => built.find((h) => h.b.design === 'farmhouse');

describe('every front door (#1511)', () => {
  it('is about 0.9 by 2 m, set back in its frame', () => {
    expect(built.length).toBeGreaterThan(7);
    for (const h of built) for (const { door, d } of doorsOf(h)) {
      expect(d.max.x - d.min.x).toBeGreaterThan(0.85);
      expect(d.max.x - d.min.x).toBeLessThan(1.05);
      expect(d.max.y - d.min.y).toBeGreaterThan(1.88);
      expect(d.max.y - d.min.y).toBeLessThan(2.1);
      const frame = all(h.root, (o) => o.material === h.M.paint && box(o).max.y > 2 && box(o).min.y < 0.1 && Math.abs(box(o).max.x - d.min.x) < 0.02);
      expect(frame, h.b.id).toHaveLength(1);
      expect(box(frame[0]).max.z).toBeGreaterThan(box(door).max.z + 0.02);
    }
  });

  it('has its letterbox 0.9 to 1 m up, over its step and over the street\'s paving, its knob at about 1 m on the lock side and its knocker at eye height', () => {
    for (const h of built) {
      const doors = doorsOf(h);
      expect(doors.length, h.b.id).toBe(h.b.design === 'terrace' ? 3 : 1);
      for (const { d, letterbox, knob, knocker } of doors) {
        expect([letterbox.length, knob.length, knocker.length], h.b.id).toEqual([1, 1, 1]);
        const mid = (o) => box(o).getCenter(new THREE.Vector3());
        for (const over of [TERRACE_LIFT, d.min.y + 0.01]) { // the door's foot is a centimetre into its step
          expect(mid(letterbox[0]).y - over).toBeGreaterThan(0.89);
          expect(mid(letterbox[0]).y - over).toBeLessThan(1);
          expect(Math.abs(mid(knob[0]).y - over - 1)).toBeLessThan(0.07);
        }
        const middle = (d.min.x + d.max.x) / 2;
        expect(mid(letterbox[0]).x).toBeCloseTo(middle, 3);
        expect(mid(knocker[0]).x).toBeCloseTo(middle, 3);
        expect(d.max.x - mid(knob[0]).x).toBeGreaterThan(0.04); // on the lock stile, whole
        expect(d.max.x - mid(knob[0]).x).toBeLessThan(0.1);
        expect(mid(knocker[0]).y).toBeGreaterThan(1.45);
        expect(mid(knocker[0]).y).toBeLessThan(1.65);
      }
    }
  });

  it('has them all in one metal, touching the door', () => {
    for (const h of built) for (const { d, letterbox, knob, knocker } of doorsOf(h)) {
      const metals = new Set([...letterbox, ...knob, ...knocker].map((o) => o.material));
      expect(metals).toEqual(new Set([h.M.iron]));
      expect(box(letterbox[0]).min.z).toBeLessThan(d.max.z + 1e-6);
    }
  });

  it('has nothing painted on it but six panels, with the letterbox on the rail between them', () => {
    const [rects] = painted;
    expect(rects.length).toBeGreaterThan(120);
    expect(rects.filter((r) => /b8a24a|6b5d28|3a3218/i.test(r.fill))).toEqual([]); // the brass it had, letterbox and lock plate
    const fields = rects.filter((r) => r.fill === '#2d4a3a' && r.w < 100); // each panel's face and its raised field
    const outer = fields.filter((r) => !fields.some((q) => q !== r && q.x < r.x && q.y < r.y && q.x + q.w > r.x + r.w && q.y + q.h > r.y + r.h));
    expect(outer).toHaveLength(6);
    for (const h of built) for (const { d, letterbox } of doorsOf(h)) {
      const lb = box(letterbox[0]);
      const at = (y) => d.max.y - (y / 512) * (d.max.y - d.min.y);
      for (const p of outer) expect(at(p.y) < lb.min.y || at(p.y + p.h) > lb.max.y, h.b.id).toBe(true); // clear of every panel
    }
  });

  it('has a stone surround against its frame: a jamb each side, a lintel across both and a step', () => {
    for (const h of built) for (const { d } of doorsOf(h)) {
      const stone = all(h.root, (o) => o.material === h.M.dressed).map(box);
      const jamb = (side) => stone.filter((q) => q.max.y > 2 && q.min.y < 0.05 && q.max.x - q.min.x < 0.3 && (side < 0 ? q.max.x < d.min.x && q.max.x > d.min.x - 0.1 : q.min.x > d.max.x && q.min.x < d.max.x + 0.1));
      const [left, right] = [jamb(-1), jamb(1)];
      expect([left.length, right.length], h.b.id).toEqual([1, 1]);
      const lintel = stone.filter((q) => q.min.y > 2 && q.min.y < left[0].max.y && q.min.x < left[0].max.x - 0.05 && q.max.x > right[0].min.x + 0.05);
      expect(lintel.length, h.b.id).toBeGreaterThan(0);
      expect(stone.some((q) => q.max.y > 0.08 && q.max.y < 0.2 && q.min.x < d.min.x && q.max.x > d.max.x && q.max.z > d.max.z + 0.4)).toBe(true);
    }
  });

  it('keeps the farmhouse\'s surround under its porch\'s roof and the porch\'s ridge under the window over it', () => {
    const { root, M } = farmhouse();
    const roof = all(root, (o) => (o.material === M.slate || o.material === M.fascia) && Math.abs(o.position.x) < 0.7 && o.position.y < 3);
    expect(roof).toHaveLength(3); // two slopes and the ridge board
    const cill = all(root, (o) => o.material === M.stone && o.position.y > 2.8 && o.position.y < 3.1).map(box).filter((q) => q.min.x < 0 && q.max.x > 0 && q.max.x - q.min.x < 2 && q.max.z > 4);
    expect(cill).toHaveLength(1);
    for (const o of roof) expect(box(o).max.y).toBeLessThan(cill[0].min.y);
    const z = farmhouse().b.halfZ + 0.14; // just in front of the lintel's face there is nothing over it but the roof
    for (const x of [-0.66, -0.3, 0.3, 0.66]) {
      const down = new THREE.Raycaster(new THREE.Vector3(x, 2.84, z), new THREE.Vector3(0, -1, 0), 0, 2).intersectObject(root, true)[0];
      expect(down.object.material, `at ${x}`).toBe(M.slate);
    }
  });
});

describe('the farmhouse\'s door and its flowers (#1511)', () => {
  it('has a doormat on its step and a boot scraper by it, and nothing there is solid', () => {
    const { root, solid } = farmhouse();
    const [mat] = all(root, (o) => o.userData.doormat);
    const [blade] = all(root, (o) => o.userData.bootScraper);
    expect(box(mat).min.y).toBeLessThan(0.15);
    expect(box(mat).max.y).toBeGreaterThan(0.15);
    expect(box(mat).max.y).toBeLessThan(0.18);
    expect(blade.position.y).toBeLessThan(0.25);
    expect(solid).toHaveLength(1); // the house's own box
  });

  it('keeps its chimneys, its dormers and its back and side windows round them', () => {
    const { root, M, b } = farmhouse();
    expect(all(root, (o) => o.material === M.pot && box(o).max.y > b.ridge + 1.5)).toHaveLength(12); // three pots a stack, each with its rim
    expect(all(root, (o) => o.userData.window)).toHaveLength(9 + 2 + 4 + 4);
  });

  it('stands a half barrel and terracotta pots by it', () => {
    expect(all(farmhouse().root, (o) => o.userData.tub).map((o) => o.userData.tub).sort()).toEqual(['barrel', 'small', 'terracotta']);
  });

  it('stands the pots, the scraper and the porch on the ground they are on: the yard, the street\'s paving or a garden\'s flags', () => {
    const feet = (h) => all(h.root, (o) => o.userData.tub).map((o) => box(o).min.y);
    const at = (test) => HOUSES.findIndex(test);
    const one = (i, o) => build(HOUSES[i], i, o);
    const farm = one(at((b) => b.design === 'farmhouse'), { heightAt: (x, z) => (Math.abs(z) > 4 ? -0.3 : 0), yardTop: -0.21 });
    expect(feet(farm)).toHaveLength(3);
    for (const y of feet(farm)) expect(y).toBeCloseTo(-0.21, 1.9);
    const [blade] = all(farm.root, (o) => o.userData.bootScraper);
    expect(box(blade).min.y + 0.21).toBeLessThan(0.2);
    expect(box(blade).min.y + 0.21).toBeGreaterThan(0.1);
    const base = all(farm.root, (o) => o.material === farm.M.stone && o.position.z > farm.b.halfZ + 1.2 && o.position.y < 1).map(box);
    expect(base).toHaveLength(2);
    for (const q of base) expect(q.min.y).toBeLessThan(-0.21);
    const slope = (x, z) => z * 0.05;
    for (const [test, lift, o] of [[(b) => b.design && !b.approach && b.design !== 'farmhouse' && b.design !== 'terrace', TERRACE_LIFT], [(b) => !b.design, TERRACE_LIFT], [(b) => !b.design, 0, { hollow: true }], [(b) => b.approach && b.design === 'thatched', LIFT.flags]]) {
      const h = one(at(test), { heightAt: slope, ...o });
      expect(feet(h), h.b.id).toHaveLength(2);
      for (const y of feet(h)) expect(y, h.b.id).toBeCloseTo(slope(0, h.b.halfZ + 0.55) + lift, 1.9);
    }
  });

  it('grows no window box up through the cill over it', () => {
    let seen = 0;
    for (const h of built) {
      const cills = all(h.root, (o) => o.userData.cill).map(box);
      for (const o of all(h.root, (q) => q.userData.windowBox)) {
        seen++;
        const p = o.geometry.getAttribute('position');
        const v = (i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        for (let i = 0; i < p.count; i += 3) {
          const t = new THREE.Triangle(v(i), v(i + 1), v(i + 2));
          expect(cills.some((q) => q.intersectsTriangle(t)), `${h.b.id} ${i}`).toBe(false);
        }
      }
    }
    expect(seen).toBeGreaterThan(8);
  });

  it('plants every tub and window box with sprigs of three kinds or more at different heights, one mesh each in the one material', async () => {
    const { BEDDING_PAGE } = await import('../src/world/kits/nature.ts');
    let seen = 0;
    for (const h of built) for (const o of all(h.root, (q) => q.userData.tub || q.userData.windowBox)) {
      seen++;
      expect(o.material).toBe(h.M.bedding);
      const uv = o.geometry.getAttribute('uv');
      const pos = o.geometry.getAttribute('position');
      const heads = {}; // each kind's cards' tops (or, hanging, their ends)
      for (let i = 0; i < uv.count; i++) {
        if (uv.getY(i) < 0.97) continue;
        const kind = ['geranium', 'marigold', 'petunia', 'daisy', 'trail'].find((k) => uv.getX(i) > BEDDING_PAGE[k][0] && uv.getX(i) < BEDDING_PAGE[k][1]);
        if (kind) (heads[kind] ??= []).push(pos.getY(i));
      }
      const { trail, ...up } = heads;
      expect(Object.keys(up).length, h.b.id).toBeGreaterThanOrEqual(3);
      const tops = Object.values(up).flat();
      expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(0.07);
      const foot = o.userData.windowBox ? -0.085 : 0.33; // under the box's middle, or below the lip of a full-sized pot
      expect(Math.min(...trail)).toBeLessThan(foot);
    }
    expect(seen).toBeGreaterThan(20);
  });
});

/**
 * Faces of `root` seen from outside `inside` that lie within `gap` of each other, face the same way (within half a degree) at any angle, and overlap: as
 * `coplanarOverlaps`, but for a roof's slopes and boards too, which are square to no axis.
 */
function closeFaces(root, inside, gap, minArea = 2e-4) {
  const tris = [];
  const meshes = all(root, () => true);
  for (const o of meshes) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k).applyMatrix4(o.matrixWorld));
      const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
      if (n.length() / 2 < 1e-4) continue;
      tris.push({ o, v, n: n.normalize(), box: new THREE.Box3().setFromPoints(v).expandByScalar(gap) });
    }
  }
  const clip = (poly, a, b, n) => {
    const side = (q) => b.clone().sub(a).cross(q.clone().sub(a)).dot(n);
    const out = [];
    poly.forEach((q, i) => {
      const r = poly[(i + 1) % poly.length];
      const [sq, sr] = [side(q), side(r)];
      if (sq >= 0) out.push(q);
      if ((sq >= 0) !== (sr >= 0)) out.push(q.clone().lerp(r, sq / (sq - sr)));
    });
    return out;
  };
  const found = [];
  const ray = new THREE.Raycaster();
  for (let i = 0; i < tris.length; i++) for (let j = i + 1; j < tris.length; j++) {
    const [A, B] = [tris[i], tris[j]];
    if (A.o === B.o || A.n.dot(B.n) < 0.99996 || !A.box.intersectsBox(B.box)) continue;
    if (Math.abs(B.v[0].clone().sub(A.v[0]).dot(A.n)) > gap) continue;
    let poly = B.v.map((q) => q.clone().addScaledVector(A.n, -q.clone().sub(A.v[0]).dot(A.n)));
    for (let k = 0; k < 3 && poly.length; k++) poly = clip(poly, A.v[k], A.v[(k + 1) % 3], A.n);
    let area = 0;
    for (let k = 1; k + 1 < poly.length; k++) area += poly[k].clone().sub(poly[0]).cross(poly[k + 1].clone().sub(poly[0])).length() / 2;
    if (area < minArea) continue;
    const at = poly.reduce((s, q) => s.add(q), new THREE.Vector3()).divideScalar(poly.length);
    if (at.y < 0.01 || inside.containsPoint(at.clone().addScaledVector(A.n, 0.02))) continue; // on the ground or in the wall, where nobody sees it
    ray.set(at.clone().addScaledVector(A.n, 0.6), A.n.clone().negate());
    const [hit] = ray.intersectObjects(meshes, false);
    if (hit && Math.abs(hit.distance - 0.6) < gap + 0.002) found.push(`${area.toFixed(4)} m2 at ${at.toArray().map((q) => q.toFixed(2))} facing ${A.n.toArray().map((q) => q.toFixed(2))}`);
  }
  return found;
}

describe('the farmhouse\'s faces (#1511)', () => {
  it('has none in one plane, on its roof or anywhere you can see', () => {
    const { b, root } = farmhouse();
    const walls = new THREE.Box3(new THREE.Vector3(-b.halfX - 0.001, -1, -b.halfZ - 0.001), new THREE.Vector3(b.halfX + 0.001, b.wallHeight, b.halfZ + 0.001));
    const seen = coplanarOverlaps(root, { gap: 0.003, minArea: 2e-5, textured: true }).filter((o) => {
      const p = new THREE.Vector3(...o.at);
      p.setComponent(o.axis, p.getComponent(o.axis) + o.dir * 0.02);
      return o.at[1] > 0.01 && !walls.containsPoint(p);
    });
    expect(seen.map((o) => `${o.axis}${o.dir} ${o.area.toFixed(4)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });

  it('has none within 5 mm of another at any angle, which flicker from the lane', () => {
    const { b, root } = farmhouse();
    const walls = new THREE.Box3(new THREE.Vector3(-b.halfX - 0.001, -1, -b.halfZ - 0.001), new THREE.Vector3(b.halfX + 0.001, b.wallHeight, b.halfZ + 0.001));
    expect(closeFaces(root, walls, 0.0055)).toEqual([]);
  }, 30000);
});
