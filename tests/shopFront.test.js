import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { floatingParts } from './helpers/floatingParts.js';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { frameWorld } from '../src/world/buildingFrame.ts';
import { TERRACE_LIFT, villageShape } from '../src/world/village.ts';
import { pavementEdgeAt, streetTurnAt } from '../src/world/villageFronts.ts';
import { buildingPartThings, lampSpots, shopParts, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { buildShopFront } from '../src/world/shopFrontProps.ts';
import { shopFrontThings, HOOP, NEWS, OFFICE_SIGN, PRODUCE, STAND, TICKETS } from '../src/world/shopFront.ts';
import { BOARD_FACE, HANGING_FACE, LETTER, hornPieces, officeOutline, wordLines, wordWide } from '../src/world/postOfficeFace.ts';
import { GOODS, GOODS_SHEET, SIGNS, SIGN_SHEET, ticketPatch } from '../src/world/shopFrontTextures.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// What stands before Pargeter's Stores (#1544): the post office's sign over the street and its panel on the name board, the vegetable stand, the coal and the logs, the bike rack, the
// newspaper board and the litter bin.

const [ox, oz] = fromPlan([0, 0]).map((v) => -v); // (what a place in game metres is short of its place on the plan)
const S = villageShape(LAYOUT);
const b = S.shop;
const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
const paving = (x, z) => h(x, z) + TERRACE_LIFT;
const things = shopFrontThings(b);
const door = -(b.door.x - b.x); // along its front, which faces north
const signs = new THREE.MeshStandardMaterial();
const goods = new THREE.MeshStandardMaterial({ vertexColors: true });

beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
afterAll(() => vi.unstubAllGlobals());

const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/** The shop's front built where it stands, each thing a group of its own, not merged. */
function front() {
  const boxes = [];
  const ctx = { M: makeVillageMaterials(seeded()), heights: { heightAt: h }, root: new THREE.Group(), groups: [], fixedBox: (...a) => void boxes.push(a), S };
  buildShopFront(ctx, { signs, goods });
  ctx.root.updateMatrixWorld(true);
  return { root: ctx.root, boxes, M: ctx.M };
}
/** Every vertex of `o` in the world. */
function* points(o) {
  const meshes = [];
  o.traverse((m) => { if (m.isMesh) meshes.push(m); });
  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) yield { v: new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld), m };
  }
}
/** A world place in the shop's own frame. */
const local = (x, z) => ({ x: b.x - x, z: b.z - z });

describe('the post office\'s signs', () => {
  const inside = (outline, [x, y]) => outline.every(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -1e-9;
  });

  it.each([['the hanging sign', HANGING_FACE], ['the name board\'s panel', BOARD_FACE]])('%s: the horn and every letter are inside its gold line, and off each other', (_name, face) => {
    const edge = officeOutline(face, face.line + 0.012);
    const horn = hornPieces(face).flatMap((p) => p.points);
    for (const p of horn) expect(inside(edge, p), `horn at ${p}`).toBe(true);
    const words = face.words.map((w) => {
      const half = (w.cap * LETTER.stroke) / 2;
      const all = wordLines(w).flat().flatMap(([x, y]) => [[x - half, y - half], [x + half, y + half], [x - half, y + half], [x + half, y - half]]);
      for (const p of all) expect(inside(edge, p), `${w.text} at ${p}`).toBe(true);
      return { minX: Math.min(...all.map((p) => p[0])), maxX: Math.max(...all.map((p) => p[0])), minY: Math.min(...all.map((p) => p[1])), maxY: Math.max(...all.map((p) => p[1])) };
    });
    const hornBox = { minX: Math.min(...horn.map((p) => p[0])), maxX: Math.max(...horn.map((p) => p[0])), minY: Math.min(...horn.map((p) => p[1])), maxY: Math.max(...horn.map((p) => p[1])) };
    const all = [hornBox, ...words];
    all.forEach((a, i) => all.slice(i + 1).forEach((c) => expect(a.minX < c.maxX && a.maxX > c.minX && a.minY < c.maxY && a.maxY > c.minY).toBe(false)));
  });

  it('refuse a letter nobody has drawn', () => expect(() => wordWide('BANK')).toThrow(RangeError));

  it('are painted each on its own part of the sheet, and the goods\' pictures on theirs', () => {
    for (const [patches, size] of [[Object.values(SIGNS), SIGN_SHEET], [[...Object.values(GOODS)], GOODS_SHEET]]) {
      patches.forEach((p, i) => {
        expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
        expect(p.x + p.w).toBeLessThanOrEqual(size.w);
        expect(p.y + p.h).toBeLessThanOrEqual(size.h);
        for (const q of patches.slice(i + 1)) expect(p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y).toBe(false);
      });
    }
    const t = GOODS.tickets;
    for (let i = 0; i < 9; i++) { const p = ticketPatch(i); expect(p.x >= t.x && p.x + p.w <= t.x + t.w && p.y >= t.y && p.y + p.h <= t.y + t.h).toBe(true); }
    for (const what of PRODUCE.flat()) expect(TICKETS[what]).toMatch(/£|p/);
    expect(new Set(PRODUCE.flat()).size).toBe(9);
    expect(NEWS.headline.join(' ')).toBe('PRIZE MARROW HOLDS UP BUS');
  });

  it('read the right way round on both sides of the sign over the street, which look along it each way, and from the street on the board', () => {
    const wall = front().root.children[0].children.find((g) => g.name === 'shop-signs');
    const faces = wall.children.filter((m) => m.material === signs);
    expect(faces).toHaveLength(3);
    const ways = faces.map((m) => {
      const [pos, uv] = ['position', 'uv'].map((n) => m.geometry.getAttribute(n));
      const n = new THREE.Vector3().fromBufferAttribute(m.geometry.getAttribute('normal'), 0).transformDirection(m.matrixWorld);
      const right = new THREE.Vector3(0, 1, 0).cross(n);
      const at = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      for (let i = 1; i < pos.count; i++) {
        const d = at(i).sub(at(0));
        if (Math.abs(d.dot(right)) > 1e-3) expect(Math.sign(d.dot(right))).toBe(Math.sign(uv.getX(i) - uv.getX(0)));
        if (Math.abs(d.y) > 1e-3) expect(Math.sign(d.y)).toBe(Math.sign(uv.getY(i) - uv.getY(0)));
      }
      return n;
    });
    const turn = streetTurnAt(S, b.x);
    const along = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    expect(ways.map((n) => Math.round(n.dot(along)))).toEqual(expect.arrayContaining([-1, 1]));
    expect(ways.some((n) => n.z < -0.99)).toBe(true); // the board's, to the street
  });

  it('hang from the wall over the paving, out of anyone\'s way, clear of the window beside them and the downpipe', () => {
    const wall = front().root.children[0].children.find((g) => g.name === 'shop-signs');
    let low = Infinity;
    for (const { v } of points(wall)) {
      const p = local(v.x, v.z);
      if (p.z < b.halfZ + 0.12) continue; // on the wall
      low = Math.min(low, v.y - paving(v.x, v.z));
      expect(p.x).toBeLessThan(b.halfX - 0.3);
      expect(p.x).toBeGreaterThan(4.4);
      expect(p.z - b.halfZ).toBeLessThan(1.1); // well short of the pavement
    }
    expect(low).toBeGreaterThan(3.5);
    expect(OFFICE_SIGN.arm).toBeLessThan(b.wallHeight - 0.2);
  });
});

describe('what stands before the shop', () => {
  const rects = things.map((t) => ({ name: t.name, minX: t.x - t.hx, maxX: t.x + t.hx, minZ: t.z - t.hz, maxZ: t.z + t.hz }));
  const overlap = (a, c, m = 0) => a.minX < c.maxX + m && a.maxX > c.minX - m && a.minZ < c.maxZ + m && a.maxZ > c.minZ - m;

  it('is a stand, coal, logs, two hoops, a paper board and a bin, either side of the door', () => {
    expect(things.map((t) => t.name).sort()).toEqual(['bike rack', 'bike rack', 'coal', 'litter bin', 'logs', 'newspaper board', 'vegetable stand']);
    expect(things.some((t) => t.x < door) && things.some((t) => t.x > door)).toBe(true);
  });

  it('keeps to the shop\'s own frontage, short of the pavement you walk along', () => {
    for (const r of rects) {
      expect(r.minX, r.name).toBeGreaterThan(-b.halfX);
      expect(r.maxX, r.name).toBeLessThan(b.halfX);
      for (const x of [r.minX, r.maxX]) {
        const gap = b.z - b.halfZ - pavementEdgeAt(S, b.x - x, true);
        expect(gap - (r.maxZ - b.halfZ), `${r.name} from the pavement`).toBeGreaterThan(0.3);
      }
    }
  });

  it('leaves the door, its step and the way to it from the street clear, and the place you are put before the shop', () => {
    const way = { minX: door - 0.85, maxX: door + 1.05, minZ: b.halfZ, maxZ: b.halfZ + 6 };
    for (const r of rects) expect(overlap(r, way), r.name).toBe(false);
    const you = { minX: 1.1, maxX: 1.9, minZ: b.halfZ + 1.8, maxZ: b.halfZ + 2.6 }; // villageHost.ts `debugGoTo`
    for (const r of rects) expect(overlap(r, you), r.name).toBe(false);
  });

  it('is clear of the bow window\'s glass, the pillar box, the phone box, the lamp posts and each other', () => {
    const { bay, pillarBox } = shopParts(b);
    const base = { minX: bay.x - 2.25, maxX: bay.x + 2.25, minZ: b.halfZ, maxZ: b.halfZ + 0.56 }; // its stone base in front of the wall
    const post = VILLAGE_SOLID.pillarBox;
    const others = [base, { minX: pillarBox.x - post, maxX: pillarBox.x + post, minZ: pillarBox.z - post, maxZ: pillarBox.z + post },
      ...[...lampSpots(S), S.v.phone].map((l) => { const p = local(l.x, l.z); return { minX: p.x - 0.5, maxX: p.x + 0.5, minZ: p.z - 0.5, maxZ: p.z + 0.5 }; })];
    rects.forEach((r, i) => {
      for (const o of others) expect(overlap(r, o), r.name).toBe(false);
      for (const q of rects.slice(i + 1)) expect(overlap(r, q, 0.09), `${r.name} and ${q.name}`).toBe(false);
    });
    // Nothing under the window comes up past the foot of its glass.
    const glass = h(b.x, b.z) + 0.71;
    for (const g of front().root.children[0].children.filter((o) => ['shop-coal', 'shop-logs'].includes(o.name))) for (const { v } of points(g)) expect(v.y, g.name).toBeLessThan(glass);
  });

  it('leaves room for a bike either side of each hoop', () => {
    const [p, q] = things.filter((t) => t.name === 'bike rack');
    expect(Math.abs(p.x - q.x)).toBeGreaterThanOrEqual(0.7);
    expect(HOOP.h).toBeCloseTo(0.75, 1);
    expect(p.z - b.halfZ - 0.9).toBeGreaterThan(0.5); // a bike's length about it, clear of the window
  });
});

describe('the shop\'s things as they stand', () => {
  let o;
  beforeAll(() => { o = front(); });

  it('stay inside what they are listed as, and as high', () => {
    const groups = o.root.children[0].children.filter((g) => g.name !== 'shop-signs');
    expect(groups).toHaveLength(things.length);
    groups.forEach((g, i) => {
      const t = things[i];
      let high = 0;
      for (const { v } of points(g)) {
        const p = local(v.x, v.z);
        expect(Math.abs(p.x - t.x), `${t.name} along`).toBeLessThan(t.hx + 0.05);
        expect(Math.abs(p.z - t.z), `${t.name} out`).toBeLessThan(t.hz + 0.05);
        high = Math.max(high, v.y - g.getWorldPosition(new THREE.Vector3()).y);
      }
      expect(Math.abs(high - t.h), `${t.name} is ${high.toFixed(2)} high`).toBeLessThan(0.08);
    });
  });

  it('are on the paving and in it no deeper than a foot is sunk, with no part floating', () => {
    for (const g of o.root.children[0].children) {
      if (g.name === 'shop-signs') continue;
      const lows = [...points(g)].map(({ v }) => v.y - paving(v.x, v.z));
      const low = Math.min(...lows);
      expect(low, g.name).toBeLessThan(0.001);
      expect(low, g.name).toBeGreaterThan(-0.05);
      expect(floatingParts(g, paving), g.name).toEqual([]);
    }
  });

  it('put each of the stand\'s feet and each side of a hoop, the board and the bin on the ground', () => {
    const feet = { 'shop-vegetable-stand': [-0.955, 0, 0.955].flatMap((x) => [0.085, 0.415, 0.745, 1.075].map((z) => [x, z - 0.59])), 'shop-bike-rack': [[0, -0.4], [0, 0.4]], 'shop-newspaper-board': [-1, 1].flatMap((x) => [-1, 1].map((z) => [x * 0.268, z * 0.17])) };
    for (const [name, spots] of Object.entries(feet)) {
      for (const g of o.root.children[0].children.filter((q) => q.name === name)) {
        const all = [...points(g)].map(({ v }) => ({ p: g.worldToLocal(v.clone()), up: v.y - paving(v.x, v.z) }));
        for (const [x, z] of spots) expect(Math.min(...all.filter(({ p }) => Math.hypot(p.x - x, p.z - z) < 0.08).map((q) => q.up)), `${name} at ${x}, ${z}`).toBeLessThan(0.001);
      }
    }
  });

  it('fill every crate over its slats, and none of it falls out', () => {
    const stand = o.root.children[0].children.find((g) => g.name === 'shop-vegetable-stand');
    const crates = [];
    stand.traverse((g) => { if (g.children.filter((m) => m.material === goods).length > 19) crates.push(g); });
    expect(crates).toHaveLength(9);
    const { w, d, h: tall } = STAND.crate;
    crates.forEach((g, i) => {
      const x0 = ((i % 3) - 1) * STAND.crate.pitch;
      const veg = g.children.filter((m) => m.material === goods).slice(12, -1); // but its eleven boards, its bed and its ticket
      const box = new THREE.Box3();
      for (const m of veg) box.union(m.geometry.computeBoundingBox() ?? m.geometry.boundingBox);
      expect(box.min.x, `${i}`).toBeGreaterThan(x0 - w / 2 - 0.01);
      expect(box.max.x, `${i}`).toBeLessThan(x0 + w / 2 + 0.01);
      expect(Math.max(-box.min.z, box.max.z), `${i}`).toBeLessThan(d / 2 + 0.01);
      expect(box.max.y, `${i}`).toBeGreaterThan(tall - 0.025); // up to its brim: the leeks lie flat in it, and all the rest is over it
    });
  });

  it('have no two faces in one plane', () => {
    for (const g of o.root.children[0].children) {
      const seen = coplanarOverlaps(g, { textured: true, gap: 0.0019 });
      expect(seen.map((q) => `${g.name} ${q.axis}${q.dir} ${q.area.toFixed(5)} ${q.at.map((v, i) => (v - g.position.getComponent(i)).toFixed(3))}`)).toEqual([]);
    }
  });

  it('keep to their price: two materials of their own, and under 11,100 triangles', () => {
    let n = 0;
    const mats = new Set();
    o.root.traverse((m) => { if (m.isMesh) { n += (m.geometry.index ?? m.geometry.getAttribute('position')).count / 3; mats.add(m.material); } });
    const { iron, brass, timber, weathered } = o.M;
    const own = [...mats].filter((m) => ![iron, brass, timber, weathered].includes(m));
    expect(n).toBeLessThan(11100);
    expect(own).toHaveLength(2); // the signs and the goods: all else is the street's timber, iron and brass
  });

  it('are solid where they are listed and nowhere else, from the ground up', () => {
    const listed = buildingPartThings(S).filter((t) => /shop's/.test(t.name) && !/bay window/.test(t.name)).map((t) => `${t.x.toFixed(3)},${t.z.toFixed(3)}`).sort();
    expect(listed).toHaveLength(things.length);
    expect(o.boxes.map(([x, , z]) => `${x.toFixed(3)},${z.toFixed(3)}`).sort()).toEqual(listed);
    for (const [x, y, z, , hh] of o.boxes) expect(y - hh, `${x}, ${z}`).toBeLessThan(paving(x, z) + 0.01);
  });
});

describe('the shop built in the village', () => {
  let built;
  const boxes = [];
  beforeAll(() => { built = buildVillage({ ...headlessContext(), scene: new THREE.Scene(), layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)), fixedBox: (...a) => void boxes.push(a) }); });

  it('is still walked into by its door, and sells sweets and a pasty at the counter where it did', () => {
    // A person's width from the pavement through the door and on to before the counter: no collider across it, but the ground's.
    const across = (lx, lz) => { const p = frameWorld(b, lx, lz); const y = h(b.x, b.z) + 1; return boxes.filter(([x, cy, z, hx, hy, hz]) => Math.abs(p.x - x) < hx + 0.28 && Math.abs(p.z - z) < hz + 0.28 && Math.abs(y - cy) < hy); };
    for (let z = b.halfZ + 3.2; z > -0.1; z -= 0.1) expect(across(door - 0.02, z), `${z.toFixed(1)} out`).toEqual([]);
    expect(built.shopProxies.map((p) => p.id)).toEqual(['sweets', 'pasty']);
    expect(built.shopProxies.map((p) => p.mesh.position.toArray().map((v) => +v.toFixed(3)))).toEqual([[0.9, 1.25, -1], [2.6, 1.25, -1]]); // main's
  });

  it('draws the post office\'s signs in one material, lit after dark, inside and out', () => {
    const of = new Map();
    built.group.traverse((m) => { if (m.isMesh) of.set(m.material, [...(of.get(m.material) ?? []), m.parent.name]); });
    const shared = [...of].filter(([, names]) => names.includes('shop-front') && names.includes('village-shop')).map(([m]) => m);
    const own = shared.filter((m) => m.emissiveMap);
    expect(own).toHaveLength(1);
    built.setNight(1);
    expect(own[0].emissiveIntensity).toBeGreaterThan(0.1);
    built.setNight(0);
    expect(own[0].emissiveIntensity).toBe(0);
  });

  it('is plastered inside: no brick shows through its window', () => {
    // From the street through the glass at every slant, the first of the shop's inside faces met is never the wall's brick.
    const shop = built.group.children.find((g) => g.name === 'village-shop');
    const M = [...new Set(shop.children.filter((m) => m.isMesh).map((m) => m.material))];
    const solid = shop.children.filter((m) => m.isMesh && !m.material.transparent);
    const brick = M.filter((m) => m.roughness === 0.92 && m.map);
    expect(brick).toHaveLength(1);
    shop.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const seen = [];
    for (const ex of [-14, -8, -2.4, 4, 10]) for (const wx of [-3.6, -3, -2.4, -1.8, -1.2]) for (const wy of [1, 1.35, 1.9, 2.3]) {
      const [e, t] = [frameWorld(b, ex, b.halfZ + 7), frameWorld(b, wx, b.halfZ - 0.16)];
      const from = new THREE.Vector3(e.x, h(b.x, b.z) + 1.5, e.z);
      const to = new THREE.Vector3(t.x, h(b.x, b.z) + wy, t.z);
      const way = to.clone().sub(from);
      ray.set(to, way.normalize());
      const hit = ray.intersectObjects(solid)[0];
      if (hit && hit.object.material === brick[0]) seen.push(`${ex} ${wx} ${wy}: ${hit.point.clone().sub(shop.position).toArray().map((v) => v.toFixed(2))}`);
    }
    expect(seen).toEqual([]);
    // Nor on the wall's own face in the bay, between its opening and the panes at each end.
    const { bay } = shopParts(b);
    for (const s of [-1, 1]) for (const wy of [0.8, 1.35, 1.9, 2.4]) {
      const [e, t] = [frameWorld(b, bay.x + s * 2.15, b.halfZ + 0.03), frameWorld(b, bay.x + s * 2.15, b.halfZ - 1)];
      ray.set(new THREE.Vector3(e.x, h(b.x, b.z) + wy, e.z), new THREE.Vector3(t.x - e.x, 0, t.z - e.z).normalize());
      expect(ray.intersectObjects(solid)[0]?.object.material, `${s} at ${wy}`).not.toBe(brick[0]);
    }
  });
});

describe('an old farm', () => {
  it('finds what was left where one of the shop\'s things now stands put beside it, and what was left anywhere else there as it was', () => {
    for (const t of things) {
      const at = frameWorld(b, t.x, t.z);
      const save = { bales: [[0, at.x, at.z, 0]], lostThings: { lying: { cap: { x: at.x, z: at.z, yaw: 1 } } } };
      clearMoved(save, S, h);
      const [, x, z] = save.bales[0];
      for (const q of [{ x, z }, save.lostThings.lying.cap]) {
        const p = local(q.x, q.z);
        for (const u of things) expect(Math.abs(p.x - u.x) < u.hx && Math.abs(p.z - u.z) < u.hz, `${t.name} at ${at.x + ox}, ${at.z + oz}`).toBe(false);
        expect(Math.hypot(q.x - at.x, q.z - at.z)).toBeLessThan(8);
      }
      expect(clearMoved(structuredClone(save), S, h)).toEqual(save);
    }
    const free = frameWorld(b, 2, b.halfZ + 2.4);
    const save = { lostThings: { lying: { cap: { ...free, yaw: 1 } } } };
    expect(clearMoved(structuredClone(save), S, h)).toEqual(save);
  });
});
