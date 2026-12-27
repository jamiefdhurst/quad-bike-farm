import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { floatingParts } from './helpers/floatingParts.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { PAVEMENT_LIFT, TERRACE_LIFT, villageShape } from '../src/world/village.ts';
import { frontPaving, pavementEdgeAt, streetTurnAt } from '../src/world/villageFronts.ts';
import { frameWorld } from '../src/world/buildingFrame.ts';
import { buildingPartThings, lampSpots, shopParts, streetFurnitureThings, streetSolids, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { laneGarden } from '../src/world/laneGardens.ts';
import { gardenAprons, gardenPaths } from '../src/world/streetGardens.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { lampPost, limitPost, streetBench as standBench } from '../src/world/villageFurniture.ts';
import { castingMaterials, pillarBox, streetBench, streetLamp } from '../src/world/kits/streetFurniture.ts';
import { BENCH, BENCH_END, BENCH_FEET, BENCH_PAD, CAST_CROWN, CAST_WORDS, DOOR, LAMP, LANTERN, PILLAR, PLATE, PLATE_FACE, PLATE_LINES, SLATS, SLOT, alongDoor, castRoom, glassAt, lampRadius } from '../src/world/streetCastings.ts';
import { CASTINGS, CASTINGS_SIZE, NUMBERS, castingsTexture, numberPatch } from '../src/world/streetCastingsTextures.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// The pillar box, the lamp posts and the street bench at Nether Thornby (#1546): each made of one sheet, all of a piece, its lettering inside what it is on, and stood where it belongs.

const S = villageShape(LAYOUT);
const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
const written = [];
beforeAll(() => vi.stubGlobal('document', { createElement: () => {
  const c = fakeCanvas();
  c.getContext('2d').fillText = (text, _x, _y, wide) => void written.push({ text, wide });
  return c;
} }));
afterAll(() => vi.unstubAllGlobals());

/** A model's triangles in the world with their places on the sheet, px. */
function triangles(model, wanted = () => true) {
  model.updateMatrixWorld(true);
  const out = [];
  model.traverse((o) => {
    if (!o.isMesh || !wanted(o)) return;
    const [pos, uv] = ['position', 'uv'].map((n) => o.geometry.getAttribute(n));
    for (let i = 0; i < pos.count; i += 3) {
      const at = [i, i + 1, i + 2].map((j) => new THREE.Vector3().fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld));
      const px = [i, i + 1, i + 2].map((j) => [uv.getX(j) * CASTINGS_SIZE.w, (1 - uv.getY(j)) * CASTINGS_SIZE.h]);
      out.push({ at, px, mesh: o, n: at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize() });
    }
  });
  return out;
}
const onPatch = (tris, p) => tris.filter(({ px }) => px.every(([x, y]) => x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h));
const count = (model) => triangles(model).length;
/** A model in loose pieces, one mesh to each run of triangles that share corners, for the helper that finds what hangs on nothing. */
function pieces(model) {
  const tris = triangles(model);
  const key = (v) => `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
  const root = tris.map((_, i) => i);
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const seen = new Map();
  tris.forEach(({ at }, i) => at.forEach((v) => { const k = key(v); if (seen.has(k)) root[find(i)] = find(seen.get(k)); else seen.set(k, i); }));
  const by = new Map();
  tris.forEach(({ at }, i) => { const r = find(i); by.set(r, [...(by.get(r) ?? []), ...at.flatMap((v) => v.toArray())]); });
  const g = new THREE.Group();
  for (const p of by.values()) g.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))));
  g.updateMatrixWorld(true);
  return g;
}
const flat = (model) => coplanarOverlaps(model, { textured: true, gap: 0.0019 }).map((q) => `${q.axis}${q.dir} ${q.area.toFixed(6)} ${q.at.map((v) => v.toFixed(3))}`);
const holds = (r, x, z, by = 0) => x > r.minX - by && x < r.maxX + by && z > r.minZ - by && z < r.maxZ + by;

describe('the pillar box', () => {
  it('is a post office one: about 1.6 m tall and 0.4 m across, on a black plinth in the ground, its cap out past its body', () => {
    const b = new THREE.Box3().setFromObject(pillarBox());
    expect(b.max.y).toBeGreaterThan(1.55);
    expect(b.max.y).toBeLessThan(1.65);
    expect(b.min.y).toBeLessThan(-0.1);
    expect(PILLAR.body * 2).toBeCloseTo(0.4, 2);
    expect(PILLAR.lip).toBeGreaterThan(PILLAR.body + 0.04);
    expect(b.max.x).toBeLessThan(VILLAGE_SOLID.pillarBox);
  });

  it('has all its lettering inside what it is on: the plate\'s lines on the plate, the crown and POST OFFICE on the door under it', () => {
    written.length = 0;
    castingsTexture();
    for (const l of PLATE_LINES) {
      expect(l.wide, l.text).toBeLessThan(PLATE_FACE.w - 0.02);
      expect(Math.abs(l.y) + l.size / 2, l.text).toBeLessThan(PLATE_FACE.h / 2 - 0.01);
      const drawn = written.find((w) => w.text === l.text); // drawn, and held to its width
      expect(drawn.wide, l.text).toBeLessThan(CASTINGS.plate.w);
      expect(drawn.wide, l.text).toBeCloseTo((l.wide / PLATE_FACE.w) * CASTINGS.plate.w, 3);
    }
    const lines = [...PLATE_LINES].sort((a, b) => b.y - a.y);
    lines.slice(1).forEach((l, i) => expect(lines[i].y - lines[i].size / 2, l.text).toBeGreaterThan(l.y + l.size / 2));
    const rooms = CAST_WORDS.map(castRoom);
    expect(CAST_WORDS.map((w) => w.text)).toEqual(['POST', 'OFFICE']);
    for (const r of rooms) {
      expect(Math.max(-r.from, r.to)).toBeLessThan(alongDoor(DOOR.half) - 0.08);
      expect(r.foot).toBeGreaterThan(DOOR.foot + 0.05);
      expect(r.head).toBeLessThan(CAST_CROWN.y - CAST_CROWN.wide * 0.33);
    }
    expect(CAST_CROWN.y + CAST_CROWN.wide * 0.54).toBeLessThan(PLATE[0].foot);
    expect(PLATE[0].head).toBeLessThan(SLOT[0].foot);
  });

  it('has its door and its plate bent to its curve, the right way up and round, not flat across it', () => {
    const tris = triangles(pillarBox());
    for (const [name, out] of [['plate', PLATE[3].out], ['front', null]]) {
      const mine = onPatch(tris, CASTINGS[name]);
      expect(mine.length, name).toBeGreaterThan(8);
      for (const { at, px, n } of mine) {
        if (out) for (const v of at) expect(Math.hypot(v.x, v.z)).toBeCloseTo(out, 4);
        if (n.dot(at[0].clone().setY(0).normalize()) < 0.9) continue; // an edge
        for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
          const [round, up] = [Math.atan2(at[j].x, at[j].z) - Math.atan2(at[i].x, at[i].z), at[j].y - at[i].y];
          if (Math.abs(round) > 1e-4) expect(Math.sign(px[j][0] - px[i][0])).toBe(Math.sign(round));
          if (Math.abs(up) > 1e-3) expect(Math.sign(px[i][1] - px[j][1])).toBe(Math.sign(up));
        }
      }
    }
  });

  it('is all of a piece, has no two faces in one plane, and keeps to its price', () => {
    expect(floatingParts(pieces(pillarBox()), () => -0.14)).toEqual([]);
    expect(flat(pillarBox())).toEqual([]);
    expect(count(pillarBox())).toBeLessThan(1350);
  });

  it('stands on the shop\'s paving, just behind the pavement and clear of what else is there, its slot to the street', () => {
    const { pillarBox: at } = shopParts(S.shop);
    const p = frameWorld(S.shop, at.x, at.z);
    const r = VILLAGE_SOLID.pillarBox;
    const paving = frontPaving(S).find((q) => q.id === S.shop.id);
    for (const x of [p.x - PILLAR.plinth, p.x + PILLAR.plinth]) {
      expect(x).toBeGreaterThan(paving.minX);
      expect(x).toBeLessThan(paving.maxX);
      expect(p.z - PILLAR.plinth - pavementEdgeAt(S, x, true)).toBeGreaterThan(0.05); // off the pavement, all of the walk left clear
      expect(p.z - PILLAR.plinth - pavementEdgeAt(S, x, true)).toBeLessThan(0.4);
    }
    const others = [...streetFurnitureThings(S), ...buildingPartThings(S)].filter((t) => !/pillar box/.test(t.name));
    for (const t of others) expect(Math.max(Math.abs(t.x - p.x) - t.hx, Math.abs(t.z - p.z) - t.hz), t.name).toBeGreaterThan(r + 0.1);
    expect(Math.cos(S.shop.yaw)).toBeLessThan(-0.99); // the shop's front, and the slot with it, face the street to the north
  });
});

describe('a lamp post', () => {
  const lamp = () => streetLamp(7);

  it('hangs its lantern under its arm, over the road, with the lamp inside the glass', () => {
    const tris = triangles(lamp());
    const glass = tris.filter((t) => t.mesh.name === 'lampGlass').flatMap((t) => t.at);
    expect(Math.max(...glass.map((v) => v.y))).toBeLessThan(LAMP.arm - 0.1);
    expect(Math.min(...glass.map((v) => v.y))).toBeGreaterThan(3);
    const opal = onPatch(tris, CASTINGS.opal).flatMap((t) => t.at);
    expect(opal.length).toBeGreaterThan(30);
    for (const v of opal) {
      expect(v.y).toBeGreaterThan(LANTERN.foot.y);
      expect(v.y).toBeLessThan(LANTERN.head.y);
      expect(Math.max(Math.abs(v.x), Math.abs(v.z - LAMP.reach))).toBeLessThan(glassAt(v.y) - 0.02);
    }
    expect(glassAt(LANTERN.head.y)).toBeGreaterThan(glassAt(LANTERN.foot.y) + 0.05); // its panes taper
  });

  it('is all of a piece from the ground to its finial, with no two faces in one plane', () => {
    const g = new THREE.Group();
    g.add(...lamp().children.filter((m) => m.name !== 'lampGlass'));
    const parts = pieces(g);
    expect(floatingParts(parts, () => LAMP.foot + 0.01)).toEqual([]);
    expect(flat(lamp())).toEqual([]);
  });

  it('is one geometry for every post but for its number, each number its own on the sheet, in order down the street', () => {
    const [a, b] = [streetLamp(1), streetLamp(2)];
    const of = (g, name) => g.children.find((m) => m.name === name);
    for (const name of ['streetLampBody', 'streetLampFine']) expect(of(a, name).geometry, name).toBe(of(b, name).geometry);
    expect(of(a, 'lampGlass').geometry).toBe(of(b, 'lampGlass').geometry);
    expect(count(a)).toBeLessThan(900);
    const spots = lampSpots(S);
    expect(spots.length).toBeLessThanOrEqual(NUMBERS);
    for (const n of [1, spots.length]) expect(onPatch(triangles(of(streetLamp(n), 'lampNumber')), numberPatch(n)), `${n}`).toHaveLength(2);
    written.length = 0;
    castingsTexture();
    for (let n = 1; n <= NUMBERS; n++) expect(written.map((w) => w.text)).toContain(String(n));
    spots.slice(1).forEach((p, i) => expect(Math.abs(p.x - spots[0].x)).toBeGreaterThan(Math.abs(spots[i].x - spots[0].x)));
  });

  it('is lit after dark and not by day: the lamp and the panes, never the ironwork', () => {
    const M = makeVillageMaterials(() => 0.5);
    const { iron, glass } = castingMaterials();
    M.setNight(0);
    expect([iron.emissiveIntensity, glass.emissiveIntensity]).toEqual([0, 0]);
    M.setNight(1);
    expect(iron.emissiveIntensity).toBeGreaterThan(1);
    expect(glass.emissiveIntensity).toBeGreaterThan(0.3);
    expect(iron.emissiveMap).not.toBe(iron.map);
    M.setNight(0);
  });

  it('has its foot in the pavement at every spot, and the repeaters\' straps round its shaft', () => {
    for (const p of lampSpots(S)) for (const [dx, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const pavement = h(p.x + dx, p.z + dz) + PAVEMENT_LIFT;
      expect(h(p.x, p.z) + LAMP.foot).toBeLessThan(pavement - 0.1);
      expect(h(p.x, p.z) + 0.225).toBeGreaterThan(pavement);
    }
    const at = { root: new THREE.Group(), furniture: new THREE.Group(), groups: [], heights: { heightAt: () => 0 }, M: makeVillageMaterials(() => 0.5), night: [], random: () => 0.5, fixedBox: () => {} };
    limitPost(at, { x: 3, z: 0, yaw: Math.PI / 2, front: 20, back: 20, repeater: true, lamp: { x: 0, z: 0 } });
    const straps = [];
    at.furniture.updateMatrixWorld(true);
    at.furniture.traverse((o) => { if (o.name === 'signStrap') straps.push(o); });
    lampPost({ ...at, furniture: at.root }, 0, 0, { x: 0, z: 4 });
    at.root.updateMatrixWorld(true);
    expect(straps).toHaveLength(2);
    for (const strap of straps) {
      const y = strap.getWorldPosition(new THREE.Vector3()).y;
      const reach = (o) => { const hit = new THREE.Raycaster(new THREE.Vector3(1, y, 0), new THREE.Vector3(-1, 0, 0)).intersectObject(o, true)[0]; return 1 - hit.distance; };
      expect(reach(at.root)).toBeCloseTo(lampRadius(y), 2);
      expect(reach(strap) - reach(at.root)).toBeGreaterThan(0.002);
      expect(reach(strap) - reach(at.root)).toBeLessThan(0.012);
    }
  });
});

describe('the street bench', () => {
  it('stands on four feet, its nine slats bolted through at both ends, with no two faces in one plane', () => {
    const tris = triangles(streetBench());
    const low = tris.flatMap((t) => t.at).filter((v) => v.y < 0);
    const seat = Math.max(...SLATS.slice(0, 5).map((q) => q.z + q.wide / 2));
    expect(seat).toBeLessThan(0.262 - 0.019); // its front slat stops short of the front legs, which it once ran through
    const arm = BENCH_END[1]; // back to its upright between the slats, not through one
    const [[z0, y0], [z1, y1]] = arm.line.slice(-2);
    for (const q of SLATS.slice(5)) {
      const high = (q.wide / 2) * Math.abs(Math.sin(q.lean)) + (BENCH.slat / 2) * Math.abs(Math.cos(q.lean));
      const at = y0 + ((y1 - y0) * (q.z - z0)) / (z1 - z0);
      expect(Math.abs(q.y - at) - high - arm.thick / 2, `the slat at ${q.y.toFixed(2)}`).toBeGreaterThan(0);
    }
    for (const [x, z] of BENCH_FEET) expect(low.some((v) => Math.hypot(v.x - x, v.z - z) < 0.07), `${x},${z}`).toBe(true);
    expect(BENCH_FEET).toHaveLength(4);
    expect(SLATS).toHaveLength(9);
    const bolts = onPatch(tris, CASTINGS.bolt);
    for (const s of [-1, 1]) for (const [i, { z, y }] of SLATS.entries()) {
      expect(bolts.some(({ at }) => at.every((v) => Math.hypot(v.x - s * BENCH.ends, v.y - y, v.z - z) < 0.03)), `slat ${i}`).toBe(true);
    }
    expect(floatingParts(pieces(streetBench()), () => -0.03)).toEqual([]);
    expect(flat(streetBench())).toEqual([]);
    expect(count(streetBench())).toBeLessThan(1400);
  });

  it('is a seat you could sit on: 0.4 to 0.46 m up and 1.8 m long, its back over 0.8 m', () => {
    const b = new THREE.Box3().setFromObject(streetBench());
    expect(b.max.x - b.min.x).toBeCloseTo(1.8, 2);
    expect(b.max.y).toBeGreaterThan(0.8);
    for (const { y } of SLATS.slice(0, 5)) { expect(y).toBeGreaterThan(0.39); expect(y).toBeLessThan(0.46); }
  });

  it('is the thatched cottage\'s too, against its back wall, its feet on the flags there', () => {
    const house = S.laneBuildings.find((b) => b.design === 'thatched');
    const t = laneGarden(house, S.gardenDepth(house)).things.find((q) => q.kind === 'bench');
    const spot = frameWorld(house, t.x, t.z);
    const ctx = { ...headlessContext(), layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)), fixedBox: () => {} };
    buildVillage(ctx);
    const mine = triangles(ctx.scene, (o) => o.material === castingMaterials().iron).flatMap((q) => q.at).filter((v) => Math.hypot(v.x - spot.x, v.z - spot.z) < 1.3);
    expect(mine.length).toBeGreaterThan(1000);
    const foot = Math.min(...mine.map((v) => v.y)) - h(spot.x, spot.z);
    expect(foot).toBeGreaterThan(-0.03); // 4 cm into the flags, which lie proud of the ground
    expect(foot).toBeLessThan(0.05);
    const behind = frameWorld(house, 0, -1);
    for (const v of mine) expect((v.x - house.x) * (behind.x - house.x) + (v.z - house.z) * (behind.z - house.z)).toBeGreaterThan(house.halfZ); // out from the wall
  });

  const at = S.v.farBench;
  const yaw = streetTurnAt(S, at.x) + Math.PI;
  const front = { x: Math.sin(yaw), z: Math.cos(yaw) };

  it('at the street\'s far end has its back to the street and looks out over the field falling to the brook, nothing solid before it or to its right', () => {
    const near = S.roadAt(at.x, at.z).at;
    expect(front.x * (near.x - at.x) + front.z * (near.z - at.z)).toBeLessThan(-0.99 * Math.hypot(near.x - at.x, near.z - at.z));
    expect(front.z).toBeLessThan(-0.95); // north
    const eye = h(at.x, at.z) + TERRACE_LIFT + 1.15; // sat down
    const boxes = [];
    buildVillage({ ...headlessContext(), layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)), fixedBox: (...b) => void boxes.push(b) });
    for (let d = 1.2; d <= 40; d += 0.5) for (const side of [-0.5, -0.25, 0]) {
      const p = { x: at.x + front.x * d + front.z * d * side, z: at.z + front.z * d - front.x * d * side };
      expect(h(p.x, p.z), `${d} m`).toBeLessThan(eye - 0.6);
      for (const [x, , z, hx, , hz] of boxes) expect(Math.abs(p.x - x) < hx && Math.abs(p.z - z) < hz, `${x},${z} at ${d} m`).toBe(false);
    }
    expect(h(at.x, at.z) - h(at.x + front.x * 40, at.z + front.z * 40)).toBeGreaterThan(1.2);
  });

  it('stands on its pad behind the pavement, off the walk, and clear of every drive, path, gate and garden', () => {
    const { half, deep } = BENCH_PAD;
    const edge = pavementEdgeAt(S, at.x, false);
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    for (const [a, b] of BENCH_FEET) {
      const p = { x: at.x + a * c + b * s, z: at.z - a * s + b * c };
      const behind = pavementEdgeAt(S, p.x, false) - p.z;
      expect(behind).toBeGreaterThan(0.2);
      expect(behind).toBeLessThan(deep - 0.1);
      expect(Math.abs(p.x - at.x)).toBeLessThan(half - 0.2);
    }
    const pad = { minX: at.x - half, maxX: at.x + half, minZ: edge - deep, maxZ: edge };
    const meets = (r) => r.minX < pad.maxX && r.maxX > pad.minX && r.minZ < pad.maxZ && r.maxZ > pad.minZ;
    const mine = (r) => holds(r, at.x, at.z);
    expect(streetSolids(S).walls.filter((r) => !mine(r)).filter(meets)).toEqual([]);
    for (const p of [...gardenPaths(S), ...gardenAprons(S)]) expect(Math.max(p.minX - pad.maxX, pad.minX - p.maxX)).toBeGreaterThan(1);
    for (const l of lampSpots(S)) expect(holds(pad, l.x, l.z, 0.3)).toBe(false);
  });

  it('has every foot down on ground that slopes, and is solid where it stands', () => {
    const boxes = [];
    const ctx = { heights: { heightAt: h }, root: new THREE.Group(), groups: [], fixedBox: (...b) => void boxes.push(b) };
    standBench(ctx, at, yaw, TERRACE_LIFT);
    const g = ctx.root.children[0];
    g.updateMatrixWorld(true);
    for (const [a, b] of BENCH_FEET) {
      const p = g.children[0].localToWorld(new THREE.Vector3(a, 0, b));
      expect(Math.abs(p.y - h(p.x, p.z) - TERRACE_LIFT)).toBeLessThan(0.012); // its feet go 4 cm under it
    }
    expect(boxes).toEqual([[at.x, expect.any(Number), at.z, VILLAGE_SOLID.bench[0], 0.45, VILLAGE_SOLID.bench[1], yaw]]);
  });
});

describe('what they are painted from', () => {
  it('gives each thing on the sheet its own place', () => {
    const all = Object.entries(CASTINGS);
    for (const [i, [name, p]] of all.entries()) {
      expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= CASTINGS_SIZE.w && p.y + p.h <= CASTINGS_SIZE.h, name).toBe(true);
      for (const [other, q] of all.slice(i + 1)) expect(p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y, `${name} and ${other}`).toBe(false);
    }
    const n = CASTINGS.numbers;
    for (let i = 1; i <= NUMBERS; i++) { const p = numberPatch(i); expect(p.x >= n.x && p.y >= n.y && p.x + p.w <= n.x + n.w && p.y + p.h <= n.y + n.h, `${i}`).toBe(true); }
  });

  it('is one material for all three in the street, and one more for the lanterns\' glass', () => {
    const { group } = buildVillage({ ...headlessContext(), layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)), fixedBox: () => {} });
    const { iron, glass } = castingMaterials();
    const mine = [];
    group.traverse((o) => { if (o.isMesh && (o.material === iron || o.material === glass)) mine.push(o.material); });
    expect(mine.filter((m) => m === glass)).toHaveLength(1);
    expect(mine.filter((m) => m === iron)).toHaveLength(8); // the lamps, the far bench, the green's (#1547) and the shop's pillar box, each in two: what throws a shadow, and the fine parts that don't
  });
});

describe('an old farm', () => {
  it('finds what was left where the pillar box and the bench stand now put beside them, and what was left where they stood as it was', () => {
    const { pillarBox: post } = shopParts(S.shop);
    const solids = streetSolids(S).walls;
    const inside = (p) => solids.some((r) => holds(r, p.x, p.z));
    for (const { x, z } of [frameWorld(S.shop, post.x, post.z), S.v.farBench]) {
      const save = { bales: [[0, x, z, 0]], lostThings: { lying: { cap: { x, z, yaw: 1 } } } };
      expect(inside({ x, z })).toBe(true);
      clearMoved(save, S, h);
      for (const p of [{ x: save.bales[0][1], z: save.bales[0][2] }, save.lostThings.lying.cap]) {
        expect(inside(p)).toBe(false);
        expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(3);
      }
      expect(clearMoved(save, S, h)).toEqual(structuredClone(save));
    }
    for (const [x, z] of [[460.3, 363.2], [688, 347.6]]) { // main's places for them
      const was = { lostThings: { lying: { cap: { x, z, yaw: 1 } } } };
      expect(clearMoved(structuredClone(was), S, h)).toEqual(was);
    }
  });
});
