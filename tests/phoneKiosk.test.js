import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { floatingParts } from './helpers/floatingParts.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { PAVEMENT_LIFT, villageShape } from '../src/world/village.ts';
import { pavementEdgeAt, streetTurnAt } from '../src/world/villageFronts.ts';
import { buildingPartThings, lampSpots, streetFurnitureThings, streetSolids, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { buildKioskTelephone, kioskModel, phoneBox } from '../src/world/phoneKioskProps.ts';
import { GLAZING, KIOSK, KIOSK_NUMBER, SIGN_GLASS, SIGN_WORD, panes, roofAt, telephoneLetters } from '../src/world/phoneKiosk.ts';
import { KIOSK_SHEET, KIOSK_SIZE, phoneKioskTexture } from '../src/world/phoneKioskTextures.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// The telephone kiosk on Nether Thornby's pavement (#1545): its roof one with its walls, its lettered glass, what is inside it, and where it stands.

const S = villageShape(LAYOUT);
const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
const written = [];
beforeAll(() => vi.stubGlobal('document', { createElement: () => {
  const c = fakeCanvas();
  c.getContext('2d').fillText = (t) => void written.push(t);
  return c;
} }));
afterAll(() => vi.unstubAllGlobals());
const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** How far out from its middle a model is, all the way round and from `from` m up to `to` by `step`: null where a line in from outside meets nothing before the middle. */
function outline(model, from, to, step = 0.004) {
  model.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const rows = [];
  for (let a = 0; a < 48; a++) {
    const way = new THREE.Vector3(Math.sin((a * Math.PI) / 24 + 0.01), 0, Math.cos((a * Math.PI) / 24 + 0.01));
    const row = [];
    for (let y = from; y <= to; y += step) {
      ray.set(way.clone().multiplyScalar(2).setY(y), way.clone().negate());
      ray.far = 2;
      const hit = ray.intersectObject(model, true)[0];
      row.push(hit ? 2 - hit.distance : null);
    }
    rows.push(row);
  }
  return rows;
}
/** The most that one line of an outline is out from the next below it, or Infinity at a gap. */
const worst = (rows) => Math.max(...rows.flatMap((r) => r.slice(1).map((d, i) => (d === null || r[i] === null ? Infinity : d - r[i]))));

let kiosk;
let M;
beforeAll(() => {
  M = makeVillageMaterials(seeded());
  kiosk = kioskModel(M);
  kiosk.updateMatrixWorld(true);
});

describe('the kiosk\'s roof', () => {
  it('meets the walls all round: down from its rim nothing steps out more than a moulding does, and nothing lets light through', () => {
    const rows = outline(kiosk, 1.9, roofAt(0.3, 0.3) - 0.002);
    expect(worst(rows)).toBeLessThan(0.025);
    for (const r of rows) for (const d of r) expect(d).toBeGreaterThan(0.18);
  });

  it('is found out where it doesn\'t: main\'s was half a ball flattened over a narrower slab, its rim 8 cm out over nothing', () => {
    const g = new THREE.Group();
    const add = (geo, y, sy = 1) => { const m = new THREE.Mesh(geo, M.red); m.position.y = y; m.scale.y = sy; g.add(m); };
    add(new THREE.BoxGeometry(0.95, 0.38, 0.95), 2.17);
    add(new THREE.BoxGeometry(1.15, 0.14, 1.15), 2.45);
    add(new THREE.SphereGeometry(0.66, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), 2.5, 0.28);
    expect(worst(outline(g, 1.99, 2.6))).toBeGreaterThan(0.06);
  });

  it('is a shallow dome with a flat arch over each side, from its middle to its corners', () => {
    const [middle, side, corner] = [roofAt(0, 0), roofAt(0, KIOSK.rim), roofAt(KIOSK.rim, KIOSK.rim)];
    expect(middle).toBeCloseTo(2.54, 6); // 8 ft 4 in, as drawn
    expect(middle - side).toBeCloseTo(0.1, 6);
    expect(side - corner).toBeCloseTo(0.1, 6);
    expect(new THREE.Box3().setFromObject(kiosk).max.y).toBeCloseTo(2.54, 2);
  });

  it('has a crown on each of its four faces, in relief, over the glass and under the arch', () => {
    const crowns = kiosk.children.filter((m) => m.name === 'crown').map((m) => new THREE.Box3().setFromObject(m));
    expect(crowns).toHaveLength(4);
    for (const b of crowns) {
      expect(b.min.y).toBeGreaterThan(SIGN_GLASS.head + 0.02);
      expect(b.max.y).toBeLessThan(roofAt(0, KIOSK.rim) - 0.026);
      const out = Math.max(Math.abs(b.min.x), b.max.x, Math.abs(b.min.z), b.max.z);
      expect(out - KIOSK.face).toBeGreaterThan(0.008);
      expect(out).toBeLessThan(KIOSK.rim);
    }
  });
});

describe('its lettering', () => {
  it('is TELEPHONE, each letter after the last and clear of it, inside the glass with room round it', () => {
    const letters = telephoneLetters();
    expect(letters.map((l) => l.letter).join('')).toBe('TELEPHONE');
    expect(SIGN_WORD).toBe('TELEPHONE');
    const spans = letters.map(({ outlines }) => { const xs = outlines[0].map((p) => p[0]); return [Math.min(...xs), Math.max(...xs)]; });
    spans.slice(1).forEach(([from], i) => expect(from - spans[i][1], `after letter ${i}`).toBeGreaterThan(0.004));
    const all = letters.flatMap((l) => l.outlines.flat());
    expect(Math.max(...all.map(([x]) => Math.abs(x)))).toBeLessThan(SIGN_GLASS.half - 0.02);
    expect(Math.max(...all.map(([, y]) => Math.abs(y)))).toBeLessThan((SIGN_GLASS.head - SIGN_GLASS.foot) / 2 - 0.01);
    for (const { letter, outlines } of letters) expect(outlines, letter).toHaveLength('PO'.includes(letter) ? 2 : 1);
  });

  it('is on all four sides, the right way up and the right way round as you face each', () => {
    const shell = kiosk.children.find((m) => m.name === 'shell');
    const [pos, uv] = ['position', 'uv'].map((n) => shell.geometry.getAttribute(n));
    const p = KIOSK_SHEET.sign;
    const over = (i) => [uv.getX(i) * KIOSK_SIZE.w - p.x, (1 - uv.getY(i)) * KIOSK_SIZE.h - p.y];
    const found = new Map();
    for (let i = 0; i < pos.count; i += 3) {
      const at = [i, i + 1, i + 2].map(over);
      if (!at.every(([x, y]) => x > 0 && x < p.w && y > 0 && y < p.h)) continue;
      const v = [i, i + 1, i + 2].map((j) => new THREE.Vector3().fromBufferAttribute(pos, j));
      const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).normalize();
      expect(n.dot(v[0].clone().setY(0).normalize())).toBeGreaterThan(0.5); // faces out
      const right = new THREE.Vector3(0, 1, 0).cross(n);
      for (const j of [1, 2]) {
        const d = v[j].clone().sub(v[0]);
        expect(Math.sign(Math.round(d.dot(right) * 1e4))).toBe(Math.sign(Math.round(at[j][0] - at[0][0])));
        expect(Math.sign(Math.round(d.y * 1e4))).toBe(Math.sign(Math.round(at[0][1] - at[j][1])));
      }
      const side = `${Math.round(n.x)},${Math.round(n.z)}`;
      found.set(side, (found.get(side) ?? 0) + 1);
    }
    expect([...found].sort()).toEqual([['-1,0', 2], ['0,-1', 2], ['0,1', 2], ['1,0', 2]]);
  });
});

describe('the kiosk as it is made', () => {
  it('has eight rows of a wide pane between two narrow ones on three sides, seen through, and a plain back', () => {
    const all = panes();
    expect(all).toHaveLength(24);
    for (const p of all) expect(p.x0 >= -GLAZING.half && p.x1 <= GLAZING.half && p.y0 > GLAZING.foot && p.y1 < GLAZING.head).toBe(true);
    const solid = kiosk.children.filter((m) => m.isMesh && ['shell', 'lining'].includes(m.name));
    const ray = new THREE.Raycaster();
    const seen = (way, x, y) => {
      const right = new THREE.Vector3(0, 1, 0).cross(way);
      ray.set(way.clone().multiplyScalar(1).addScaledVector(right, x).setY(y), way.clone().negate());
      ray.far = 0.62;
      return ray.intersectObjects(solid).length === 0;
    };
    const mid = all.map((p) => [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2]);
    for (const way of [[0, 0, 1], [1, 0, 0], [-1, 0, 0]]) expect(mid.every(([x, y]) => seen(new THREE.Vector3(...way), x, y)), `${way}`).toBe(true);
    expect(mid.some(([x, y]) => seen(new THREE.Vector3(0, 0, -1), x, y))).toBe(false);
  });

  it('leaves no part floating, inside or out, and none of the telephone', () => {
    const names = [];
    kiosk.traverse((o) => { if (o.isMesh) names.push(`${o.parent.name}/${o.name}`); });
    expect(floatingParts(kiosk, () => -KIOSK.slab.deep).map((i) => names[i])).toEqual([]);
    expect(floatingParts(buildKioskTelephone(M.kiosk), () => 0)).toEqual([]);
  });

  it('has no two faces in one plane', () => {
    const seen = coplanarOverlaps(kiosk, { textured: true, gap: 0.0019 });
    expect(seen.map((q) => `${q.axis}${q.dir} ${q.area.toFixed(6)} ${q.at.map((v) => v.toFixed(3))}`)).toEqual([]);
  });

  it('is one material of its own, with the street\'s concrete and clear glass, and keeps to its price', () => {
    const used = new Set();
    let n = 0;
    kiosk.traverse((o) => {
      if (!o.isMesh) return;
      used.add(o.material);
      n += (o.geometry.index ?? o.geometry.getAttribute('position')).count / 3;
    });
    expect(used).toEqual(new Set([M.kiosk, M.clear, M.concrete]));
    expect(n).toBeLessThan(9000);
  });

  it('is lit from inside after dark and not by day, by its material alone', () => {
    M.setNight(0);
    expect(M.kiosk.emissiveIntensity).toBe(0);
    M.setNight(1);
    expect(M.kiosk.emissiveIntensity).toBeGreaterThan(0.5);
    expect(M.kiosk.emissiveMap).not.toBe(M.kiosk.map);
    M.setNight(0);
  });

  it('has a made-up number on its card, and says how to ring on the others', () => {
    expect(KIOSK_NUMBER).toMatch(/^01632 960 \d{3}$/); // Ofcom's range for drama
    written.length = 0;
    phoneKioskTexture();
    for (const t of [KIOSK_NUMBER, 'NETHER THORNBY', '999', 'MAKE A CALL', 'A', 'B']) expect(written, t).toContain(t);
  });

  it('gives each thing on its sheet its own place', () => {
    const all = Object.entries(KIOSK_SHEET);
    for (const [i, [name, p]] of all.entries()) {
      expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= KIOSK_SIZE.w && p.y + p.h <= KIOSK_SIZE.h, name).toBe(true);
      for (const [other, q] of all.slice(i + 1)) expect(p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y, `${name} and ${other}`).toBe(false);
    }
  });
});

describe('where it stands', () => {
  const at = S.v.phone;
  const turn = streetTurnAt(S, at.x);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  /** A place on the slab in its own frame, z towards the shop's side. */
  const spot = (a, b) => ({ x: at.x + (a * c + b * s) * KIOSK.slab.half, z: at.z + (b * c - a * s) * KIOSK.slab.half });
  const edge = (p) => pavementEdgeAt(S, p.x, true);

  it('has its back along the pavement\'s back edge, on the pavement, turned to the kerb', () => {
    for (const a of [-1, 0, 1]) {
      const p = spot(a, 1);
      expect(Math.abs(p.z - edge(p)), `${a}`).toBeLessThan(0.02);
    }
    const wide = S.curb - S.roadHalfWidth;
    for (const a of [-1, 1]) {
      const p = spot(a, -1);
      const left = wide - (edge(p) - p.z) * c; // of the pavement, past the kiosk to the kerb
      expect(left).toBeGreaterThan(0.7); // room to walk by
    }
  });

  it('is clear of the lamp posts, the shop, its bike rack and the way into anything', () => {
    for (const l of lampSpots(S)) expect(Math.hypot(l.x - at.x, l.z - at.z)).toBeGreaterThan(3);
    const others = [...streetFurnitureThings(S).filter((t) => !/phone box/.test(t.name)), ...buildingPartThings(S)];
    for (const t of others) expect(Math.hypot(t.x - at.x, t.z - at.z) - Math.hypot(t.hx, t.hz), t.name).toBeGreaterThan(3);
    for (const b of S.buildings) expect(at.x > b.outer.minX - 2 && at.x < b.outer.maxX + 2 && at.z > b.outer.minZ - 3 && at.z < b.outer.maxZ + 3, b.id).toBe(false);
  });

  it('stands its slab out of the pavement at every corner and down into it, its door to the street, solid where it is', () => {
    const boxes = [];
    const ctx = { M, heights: { heightAt: h }, root: new THREE.Group(), groups: [], fixedBox: (...b) => void boxes.push(b) };
    phoneBox(ctx, at, turn);
    const g = ctx.root.children[0];
    g.updateMatrixWorld(true);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const p = spot(a, b);
      const over = g.position.y - (h(p.x, p.z) + PAVEMENT_LIFT);
      expect(over).toBeGreaterThan(0.045);
      expect(over).toBeLessThan(0.1);
      expect(over).toBeLessThan(KIOSK.slab.deep - 0.1);
    }
    const out = new THREE.Vector3(0, 0, 1).transformDirection(g.matrixWorld);
    const near = S.roadAt(at.x, at.z).at;
    expect(out.x * (near.x - at.x) + out.z * (near.z - at.z)).toBeGreaterThan(0.99 * Math.hypot(near.x - at.x, near.z - at.z));
    expect(boxes).toHaveLength(1);
    const [x, y, z, hx, hy, hz, yaw] = boxes[0];
    expect([x, z, hx, hz, yaw]).toEqual([at.x, at.z, VILLAGE_SOLID.phone, VILLAGE_SOLID.phone, turn]);
    expect(y + hy).toBeCloseTo(g.position.y + KIOSK.top, 6);
    expect(y - hy).toBeLessThan(h(at.x, at.z));
  });

  it('is drawn once in the village, all of its own sheet in one mesh', () => {
    const { group } = buildVillage({ ...headlessContext(), layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)), fixedBox: () => {} });
    const mine = [];
    group.traverse((o) => { if (o.isMesh && o.parent.name === 'phone-kiosk') mine.push(o); });
    expect(mine).toHaveLength(3); // its sheet, the concrete and the glass, the last two merged on with the street's
    expect(new Set(mine.map((o) => o.material)).size).toBe(3);
  });
});

describe('an old farm', () => {
  it('finds what was left on the pavement where the kiosk stands now put beside it, and what was left where it stood as it was', () => {
    const { x, z } = S.v.phone;
    const solids = streetSolids(S).walls;
    const inside = (p) => solids.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ);
    const save = { bales: [[0, x, z, 0]], lostThings: { lying: { cap: { x, z, yaw: 1 } } } };
    expect(inside({ x, z })).toBe(true);
    clearMoved(save, S, h);
    for (const p of [{ x: save.bales[0][1], z: save.bales[0][2] }, save.lostThings.lying.cap]) {
      expect(inside(p)).toBe(false);
      expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(3);
    }
    const once = structuredClone(save);
    expect(clearMoved(save, S, h)).toEqual(once);
    const where = { lostThings: { lying: { cap: { x, z: z + 2.42, yaw: 1 } } } };
    expect(clearMoved(structuredClone(where), S, h)).toEqual(where);
  });
});
