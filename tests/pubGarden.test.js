import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { anyMeet, floatingParts } from './helpers/floatingParts.js';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { farmDate } from '../src/world/seasons.ts';
import { dealWeather, setUpDate, setUpTimeOfDay } from '../src/world/dayHost.ts';
import { PAVEMENT_LIFT, villageShape } from '../src/world/village.ts';
import { pavementEdgeAt } from '../src/world/villageFronts.ts';
import { carParkEdgeOf, forecourtSignThings, lampSpots, pubGardenSolids, pubGardenThings, pubParts, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { buildPubGarden, picnicTable, pubABoard, pubGround, PubBoard } from '../src/world/pubGardenProps.ts';
import { boardLines, postSign, roundTables, BOARD_WEEK, PARASOL, POST_SIGN, PUB_BOARD, QUIZ_NIGHT } from '../src/world/pubGarden.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// What stands outside the Plough & Harrow (#1543): its sign on a post by the pavement, the picnic tables, the round tables and chairs, the parasols, and the board by the door,
// which is chalked for the farm's day of the week.

const [ox, oz] = fromPlan([0, 0]).map((v) => -v); // (what a place in game metres is short of its place on the plan)
const S = villageShape(LAYOUT);
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const h = heights.heightAt;
const ground = pubGround(S, h);
const sign = postSign(S);
const things = pubGardenThings(S);
const overlap = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;

/** A canvas that keeps what is written on it, and how many have been made. */
const written = [];
const canvas = () => {
  const c = fakeCanvas();
  const ctx = c.getContext('2d');
  const lines = [];
  ctx.fillText = (t) => void lines.push(t);
  written.push(lines);
  c.lines = lines;
  return c;
};

beforeAll(() => vi.stubGlobal('document', { createElement: canvas }));
afterAll(() => vi.unstubAllGlobals());

const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const cloth = new THREE.MeshStandardMaterial();
const face = new THREE.MeshStandardMaterial();
/** The pub's outside built where it stands, each thing a group of its own, not merged. */
function outside() {
  const M = makeVillageMaterials(seeded());
  const boxes = [];
  const ctx = { M, heights, root: new THREE.Group(), groups: [], fixedBox: (...a) => void boxes.push(a), S };
  S.v.pub.benches.forEach((t, i) => picnicTable(ctx, t.x, t.z, { surface: ground, parasol: i > 0 ? cloth : null }));
  buildPubGarden(ctx, { sign: face, cloth });
  const board = new THREE.Group();
  board.name = 'pub-a-board';
  const at = pubParts(S.pub).aBoard;
  pubABoard(board, M, new THREE.MeshStandardMaterial(), S.pub.x + at.x, S.pub.z + at.z, ground);
  ctx.root.add(board);
  ctx.root.updateMatrixWorld(true);
  return { root: ctx.root, boxes, M };
}

describe('what is chalked on the board by the pub\'s door', () => {
  it('has the roast on Sundays only and the quiz on its own night only, and says something else each day', () => {
    const week = [0, 1, 2, 3, 4, 5, 6].map((d) => boardLines(d).join(' / '));
    expect(week.map((l, d) => (/roast/i.test(l) ? d : null)).filter((d) => d !== null)).toEqual([6]);
    expect(week.map((l, d) => (/quiz/i.test(l) ? d : null)).filter((d) => d !== null)).toEqual([QUIZ_NIGHT]);
    expect(new Set(BOARD_WEEK.map((l) => l[1])).size).toBe(7);
    expect(BOARD_WEEK.map((l) => l[0])).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    for (const l of BOARD_WEEK) expect(l).toHaveLength(4);
    for (const d of [-1, 7, 2.5]) expect(() => boardLines(d)).toThrow(RangeError);
  });

  it('keeps the farm\'s own week: a day on the calendar\'s Sunday column has the roast, and the day after it does not', () => {
    const days = Array.from({ length: 14 }, (_, i) => farmDate({ start: 100, day: i + 1 }));
    for (const date of days) expect(/roast/i.test(boardLines(date.weekday).join()), `${date.weekday}`).toBe(date.weekday === 6);
    expect(days.filter((d) => d.weekday === 6)).toHaveLength(2);
  });

  it('is drawn again when the day is another and only then, and lets the old picture go', () => {
    let drawn = 0;
    const board = new PubBoard(() => { drawn++; return 0.5; }, new THREE.MeshStandardMaterial());
    expect(drawn).toBe(80); // as many as main's drew from the pub's stream, so all that is drawn after it is as it was
    const first = board.material.map;
    const gone = [];
    first.addEventListener('dispose', () => gone.push('first'));
    board.setDay(board.weekday);
    expect(board.material.map).toBe(first);
    board.setDay(6);
    const sunday = board.material.map;
    expect(sunday).not.toBe(first);
    expect(gone).toEqual(['first']);
    expect(written.at(-1)).toEqual([...boardLines(6)]);
    sunday.addEventListener('dispose', () => gone.push('sunday'));
    const made = written.length;
    board.setDay(6);
    expect([written.length, gone.length]).toEqual([made, 1]);
    expect(() => board.setDay(7)).toThrow(RangeError);
    expect(board.material.map).toBe(sunday);
    expect(gone).toEqual(['first']);
    board.setDay(0);
    expect(gone).toEqual(['first', 'sunday']);
    expect(drawn).toBe(80);
  });

  it('is right as the game loads: the farm\'s date is handed to the village with the day\'s weather', () => {
    const seen = [];
    const game = { seed: 3, scene: new THREE.Scene(), world: { dustParams: { seasonDust: 1 }, props: { village: { setDate: (d) => seen.push(d.weekday) } } } };
    for (const day of [4, 5]) {
      setUpDate(game, { farmSeed: 3, day }, '');
      setUpTimeOfDay(game, '');
      dealWeather(game, '');
      expect(seen.at(-1)).toBe(game.date.weekday);
    }
    expect(seen[1]).toBe((seen[0] + 1) % 7); // a day called ends in the page loading again as the next one
  });
});

describe('the village built', () => {
  let built;
  let scene;
  beforeAll(() => {
    scene = new THREE.Scene();
    built = buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
  });

  it('chalks the board for the date it is given, one picture on both of its faces', () => {
    const boards = [];
    built.group.traverse((o) => { if (o.isMesh && o.material.map?.image && o.material.roughness === 0.7 && o.geometry.getAttribute('position').count === 12) boards.push(o); });
    expect(boards).toHaveLength(1); // two leaves of two triangles, in one mesh
    const before = written.length;
    built.setDate({ weekday: 6 });
    const sunday = boards[0].material.map;
    expect(built.pubDay).toBe(6);
    expect(written.length).toBe(before + 1);
    expect(written.at(-1)).toContain('Sunday Roast');
    built.setDate({ weekday: 1 });
    expect(written.at(-1).join()).not.toMatch(/roast/i);
    expect(boards[0].material.map).not.toBe(sunday); // what is drawn in the village, not only what was written
    expect(boards[0].material.map.image.lines).toBe(written.at(-1));
  });

  it('draws the sign on the post in the wall sign\'s own material, and the parasols in one', () => {
    const counts = new Map();
    built.group.traverse((o) => { if (o.isMesh) counts.set(o.material, [...(counts.get(o.material) ?? []), o.parent.name]); });
    const signs = [...counts].filter(([, names]) => names.includes('pub-post-sign') && names.includes('village-pub') && names.length === 2);
    expect(signs).toHaveLength(1);
    expect(signs[0][0].emissiveMap).toBe(signs[0][0].map); // so it is lit after dark with it
    const cloths = [...counts].filter(([, names]) => names.every((n) => ['pub-picnic-table', 'pub-round-table'].includes(n)));
    expect(cloths).toHaveLength(1);
    expect(cloths[0][1]).toHaveLength(4);
  });
});

describe('the tables, the chairs, the parasols and the sign as they stand', () => {
  let o;
  beforeAll(() => { o = outside(); });
  const named = (name) => o.root.children.filter((g) => g.name === name);

  it('are two picnic tables, three round ones with nine chairs, three parasols up and one furled', () => {
    expect(['pub-picnic-table', 'pub-round-table', 'pub-chair', 'pub-post-sign', 'pub-a-board'].map((n) => named(n).length)).toEqual([2, 3, 9, 1, 1]);
    const canopies = o.root.children.filter((g) => g.children.some((m) => m.material === cloth));
    expect(canopies).toHaveLength(4);
    const wide = canopies.map((g) => { const b = new THREE.Box3(); for (const m of g.children) if (m.material === cloth) b.expandByObject(m); return b.max.x - b.min.x; });
    expect(wide.filter((w) => w > 2 * PARASOL.r * 0.9)).toHaveLength(3);
    expect(wide.filter((w) => w < 0.5)).toHaveLength(1);
  });

  it('put every leg, base and post in what they stand on, and none of them deep in it', () => {
    /** The lowest point over the ground of what `g` has near each of `spots` (its own frame). */
    const feet = (g, spots, reach) => spots.map(([sx, sz]) => {
      let low = Infinity;
      g.traverse((m) => {
        if (!m.isMesh) return;
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const p = g.worldToLocal(v.clone());
          if (Math.hypot(p.x - sx, p.z - sz) < reach) low = Math.min(low, v.y - ground(v.x, v.z));
        }
      });
      return low;
    });
    const four = (x, z) => [[x, z], [-x, z], [x, -z], [-x, -z]];
    const all = [
      ...named('pub-picnic-table').map((g) => ['picnic table', feet(g, four(0.72, 0.82), 0.16), 0.08]),
      ...named('pub-round-table').map((g) => ['round table', [...feet(g, four(0.24, 0.24), 0.06), ...feet(g, [[0, 0]], 0.255)], 0.05]),
      ...named('pub-chair').map((g) => ['chair', [...feet(g, [[0.196, 0.22], [-0.196, 0.22], [0.196, -0.27], [-0.196, -0.27]], 0.05)], 0.03]),
      ...named('pub-post-sign').map((g) => ['post', feet(g, [[0, 0]], 0.25), 0.2]),
      ...named('pub-a-board').map((g) => { const at = pubParts(S.pub).aBoard; return ['A-board', feet(g, four(0.275, 0.21).map(([x, z]) => [S.pub.x + at.x + x, S.pub.z + at.z + z]), 0.06), 0.04]; }),
    ];
    for (const [name, lows, deep] of all) {
      for (const low of lows) {
        expect(low, `${name} ${lows}`).toBeLessThan(-0.002);
        expect(low, `${name} ${lows}`).toBeGreaterThan(-deep);
      }
    }
  });

  it('leave no part of them floating: each touches another, down to the ground', () => {
    for (const g of o.root.children) expect(floatingParts(g, ground), g.name).toEqual([]);
  });

  it('keep each chair clear of its table, and of every other chair', () => {
    const seats = [...named('pub-chair'), ...named('pub-round-table')];
    seats.forEach((a, i) => seats.slice(i + 1).forEach((b, j) => {
      if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) > 2) return;
      expect(anyMeet(a.children, b.children), `${a.name} ${i} and ${b.name} ${i + 1 + j}`).toBe(false);
    }));
  });

  it('finds the brace and the canopy that floated on main\'s picnic table', () => {
    const g = new THREE.Group();
    const add = (geo, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, face); m.position.set(x, y, z); m.rotation.x = rx; g.add(m); };
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, Math.hypot(0.62, 0.77) + 0.04, 0.06), 0.72, 0.395, s * 0.53, -s * Math.atan2(0.62, 0.77));
    add(new THREE.BoxGeometry(0.06, 0.06, 1.16), 0.72, 0.73, 0);
    add(new THREE.BoxGeometry(0.05, 0.05, 0.8), 0.72, 0.2, 0); // its brace, 24 cm short of each leg
    add(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 6), 0, 1.1, 0);
    add(new THREE.ConeGeometry(1.25, 0.4, 8, 1, true), 0, 2.2, 0); // its canopy, round the top of a pole it never met
    expect(floatingParts(g, () => 0)).toEqual([3, 5]);
  });

  it('have no two faces in one plane', () => {
    for (const g of o.root.children) {
      const at = g.position.clone();
      const seen = coplanarOverlaps(g, { textured: true, gap: 0.0019 });
      expect(seen.map((q) => `${g.name} ${q.axis}${q.dir} ${q.area.toFixed(5)} ${q.at.map((v, i) => (v - at.getComponent(i)).toFixed(3))}`)).toEqual([]);
    }
  });

  it('keep to their price: under 14,000 triangles for all of them', () => {
    let n = 0;
    o.root.traverse((m) => { if (m.isMesh) n += (m.geometry.index ?? m.geometry.getAttribute('position')).count / 3; });
    expect(n).toBeLessThan(14000);
  });

  it('are solid where they are listed and nowhere else', () => {
    const listed = [...S.v.pub.benches, ...things].map((t) => `${t.x.toFixed(3)},${t.z.toFixed(3)}`).sort();
    expect(o.boxes.map(([x, , z]) => `${x.toFixed(3)},${z.toFixed(3)}`).sort()).toEqual(listed);
    for (const [x, y, z, , hh] of o.boxes) expect(y - hh, `${x}, ${z}`).toBeLessThan(ground(x, z) + 0.01); // from the ground up
  });
});

describe('the sign by the pavement', () => {
  const at = (x, z) => { const [c, s] = [Math.cos(sign.yaw), Math.sin(sign.yaw)]; return { x: sign.x + x * c + z * s, z: sign.z - x * s + z * c }; };
  const half = POST_SIGN.post / 2 + 0.045;
  const edge = (x) => pavementEdgeAt(S, x, false);
  const board = { out: POST_SIGN.board.out, half: PUB_BOARD.w / 2 + PUB_BOARD.frame + 0.02 };

  it('stands just behind the pavement, clear of it, the path to the door, the terrace and the steps from the car park', () => {
    for (const [x, z] of [[half, half], [-half, half]]) {
      const p = at(x, z);
      const gap = edge(p.x) - p.z;
      expect(gap).toBeGreaterThan(0.05);
      expect(gap).toBeLessThan(0.4);
    }
    expect(sign.x - S.pub.x).toBeGreaterThan(0.8 + 1); // the path is 0.8 m each side of the door
    expect(sign.z - S.pub.outer.maxZ).toBeGreaterThan(7.5);
    const { way } = carParkEdgeOf(S);
    expect(sign.x - way.maxX).toBeGreaterThan(5);
    for (const l of [...lampSpots(S), ...forecourtSignThings(S)]) expect(Math.hypot(l.x - sign.x, l.z - sign.z)).toBeGreaterThan(3);
  });

  it('hangs its board over head height above the pavement, short of the kerb', () => {
    const { root } = outside();
    const g = root.children.find((q) => q.name === 'pub-post-sign');
    let low = Infinity;
    let out = -Infinity;
    g.traverse((m) => {
      if (!m.isMesh) return;
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const local = g.worldToLocal(v.clone());
        if (local.z < POST_SIGN.post / 2 + 0.06) continue;
        low = Math.min(low, v.y - (h(v.x, v.z) + PAVEMENT_LIFT));
        out = Math.max(out, v.z - edge(v.x));
      }
    });
    expect(low).toBeGreaterThan(2.4);
    expect(out).toBeLessThan(S.curb - S.roadHalfWidth - 0.2);
  });

  it('shows the same picture both ways along the street, neither mirrored', () => {
    const { root } = outside();
    const faces = [];
    root.children.find((q) => q.name === 'pub-post-sign').traverse((m) => { if (m.material === face) faces.push(m); });
    expect(faces).toHaveLength(2);
    const tangent = new THREE.Vector3(Math.cos(sign.yaw), 0, -Math.sin(sign.yaw));
    const ways = faces.map((m) => {
      const [pos, uv, nor] = ['position', 'uv', 'normal'].map((n) => m.geometry.getAttribute(n));
      const n = new THREE.Vector3().fromBufferAttribute(nor, 0).transformDirection(m.matrixWorld);
      const right = new THREE.Vector3(0, 1, 0).cross(n); // to the right as you face it
      const p = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      for (let i = 1; i < 4; i++) {
        const d = p(i).sub(p(0));
        expect(Math.sign(Math.round(d.dot(right) * 1e4))).toBe(Math.sign(uv.getX(i) - uv.getX(0)));
        expect(Math.sign(Math.round(d.y * 1e4))).toBe(Math.sign(uv.getY(i) - uv.getY(0)));
      }
      return n.dot(tangent);
    });
    expect(ways.map((d) => Math.round(d * 1e3) / 1e3).sort()).toEqual([-1, 1]);
  });

  it('stands in nobody\'s sight: who pulls out of the car park along the street, and who rides up to the car park\'s own board', () => {
    const { entry } = S.carPark;
    const from = { x: (entry.minX + entry.maxX) / 2, z: edge((entry.minX + entry.maxX) / 2) };
    const [a, b] = [at(0, -half), at(0, board.out + board.half)]; // the post and the board, from above
    const nearest = (p, q) => {
      let d = Infinity;
      for (let i = 0; i <= 200; i++) for (const s of [0, 0.5, 1]) {
        const [x, z] = [p.x + ((q.x - p.x) * i) / 200, p.z + ((q.z - p.z) * i) / 200];
        d = Math.min(d, Math.hypot(x - (a.x + (b.x - a.x) * s), z - (a.z + (b.z - a.z) * s)));
      }
      return d;
    };
    const carBoard = carParkEdgeOf(S).board;
    for (const p of S.road.filter((q) => Math.hypot(q.x - from.x, q.z - from.z) < 70)) {
      expect(nearest(from, p), `out of the car park to ${p.x + ox}`).toBeGreaterThan(0.6);
      if (p.x > carBoard.x) expect(nearest({ x: p.x - p.tz * 1.1, z: p.z + p.tx * 1.1 }, carBoard), `to the board from ${p.x + ox}`).toBeGreaterThan(0.5);
    }
  });
});

describe('the round tables\' places', () => {
  const rect = (t, m = 0) => ({ minX: t.x - m, maxX: t.x + m, minZ: t.z - m, maxZ: t.z + m });
  const tables = roundTables(S.pub);

  it('leave the way from the car park\'s steps to the door, the door and the path to the street clear', () => {
    const { way } = carParkEdgeOf(S);
    const front = S.pub.outer.maxZ;
    const ways = [
      { minX: way.minX, maxX: S.pub.x + 0.8, minZ: front, maxZ: way.maxZ + 0.6 }, // along the front to the door
      { minX: S.pub.x - 1, maxX: S.pub.x + 1, minZ: front, maxZ: sign.z },
    ];
    for (const s of pubGardenSolids(S)) for (const w of ways) expect(overlap(s, w), `${s.minX + ox}, ${s.minZ + oz}`).toBe(false);
  });

  it('are on the terrace, a way round each, and off the picnic tables, the board, the barrels and the bays', () => {
    const { barrels, aBoard } = pubParts(S.pub);
    const [hx, hz] = VILLAGE_SOLID.picnic;
    const stands = [
      ...S.v.pub.benches.map((b) => ({ minX: b.x - hx, maxX: b.x + hx, minZ: b.z - hz, maxZ: b.z + hz })),
      ...[...barrels, aBoard].map((p) => rect({ x: S.pub.x + p.x, z: S.pub.z + p.z }, 0.34)), S.pub.outer,
      ...[-4.6, 4.6].map((x) => ({ minX: S.pub.x + x - 1.3, maxX: S.pub.x + x + 1.3, minZ: S.pub.outer.maxZ, maxZ: S.pub.outer.maxZ + 0.6 })),
    ];
    for (const [i, t] of tables.entries()) {
      for (const c of [t, ...t.chairs]) {
        expect(ground(c.x, c.z) - h(c.x, c.z)).toBeGreaterThan(0.05); // on its paving
        for (const s of stands) expect(overlap(rect(c, 0.45), s), `table ${i}`).toBe(false);
      }
      for (const u of tables.slice(i + 1)) expect(Math.hypot(u.x - t.x, u.z - t.z)).toBeGreaterThan(2.5);
    }
  });
});

describe('an old farm', () => {
  it('finds what was left where the sign, a table or a chair stands now put beside it, and what was left anywhere else there as it was', () => {
    const solids = pubGardenSolids(S);
    const inside = (r, p) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ;
    for (const t of things) {
      const save = { bales: [[0, t.x, t.z, 0]], lostThings: { lying: { cap: { x: t.x, z: t.z, yaw: 1 } } } };
      clearMoved(save, S, h);
      const [, x, z] = save.bales[0];
      for (const q of [{ x, z }, save.lostThings.lying.cap]) {
        expect(solids.some((s) => inside(s, q)), `${t.name} at ${t.x + ox}, ${t.z + oz}`).toBe(false);
        expect(Math.hypot(q.x - t.x, q.z - t.z)).toBeLessThan(5);
      }
      const once = structuredClone(save);
      expect(clearMoved(save, S, h)).toEqual(once);
    }
    for (const p of [{ x: S.pub.x, z: S.pub.outer.maxZ + 3 }, { x: sign.x + 3, z: sign.z - 2 }]) {
      const save = { lostThings: { lying: { cap: { ...p, yaw: 1 } } } };
      expect(clearMoved(structuredClone(save), S, h)).toEqual(save);
    }
  });
});
