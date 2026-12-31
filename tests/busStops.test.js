import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { floatingParts } from './helpers/floatingParts.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { PAVEMENT_LIFT, pavementBlocks, roadMarks, villageShape } from '../src/world/village.ts';
import { pavementEdgeAt } from '../src/world/villageFronts.ts';
import { buildingPartThings, lampSpots, streetFurnitureThings, streetSolids, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { boxCorners, placementBreaks } from '../src/world/farmPlacement.ts';
import { BUS_BOX, BUS_WORDS, FLAG, FLAG_LINES, GLYPHS, SHELTER, boxLetters, boxLines, busBoxSlabs, busStops, inBusBox, inShelter, slabTop, underShelter } from '../src/world/busStops.ts';
import { BACK, BUS_PATCHES, BUS_SHEET, CALLS, busStopSheet } from '../src/world/busStopTextures.ts';
import { buildBusStops } from '../src/world/busStopProps.ts';
import { busStopFlag } from '../src/world/kits/streetFurniture.ts';
import { makeVillageMaterials } from '../src/world/villageMaterials.ts';
import { CAPSULE_RADIUS } from '../src/player/player.ts';
import { DEFAULT_PLAYER_PARAMS } from '../src/player/playerParams.ts';

// The bus stops in Nether Thornby (#1548): one for each way along the street, on the side the bus stops at, its flag to who is coming, its box by its own kerb, and a shelter you can walk into.

const S = villageShape(LAYOUT);
const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
const stops = busStops(S);
const [south, north] = stops;
const written = [];
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => {
    const c = fakeCanvas();
    c.getContext('2d').fillText = (text, x, y, wide) => void written.push({ text, x, y, wide });
    return c;
  } });
  busStopSheet(); // drawn once, so its words are caught here
});
afterAll(() => vi.unstubAllGlobals());

/** The way traffic goes past a stop, as a unit vector: up its box from its tail. */
const way = (stop) => {
  const [a, b] = [stop.inBox(0, 1), stop.inBox(BUS_BOX.long, 1)];
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
};
/** How far off the street's middle a place is, square to the way it runs there. */
const offOf = (p) => { const { at } = S.roadAt(p.x, p.z); return Math.abs((p.x - at.x) * -at.tz + (p.z - at.z) * at.tx); };
/** A place `m` out along a flag's plate from its post. */
const onPlate = ({ flag }, m) => ({ x: flag.x - Math.cos(flag.yaw) * m, z: flag.z + Math.sin(flag.yaw) * m });

describe('where the stops are', () => {
  it('is one on each side, the south one on the plan\'s own place, each on the left of the way its bus goes', () => {
    expect(stops.map((s) => s.side)).toEqual(['south', 'north']);
    expect([south.x, south.z]).toEqual([S.v.busStop.x, S.v.busStop.z]);
    expect(way(south).x).toBeLessThan(-0.9); // west
    expect(way(north).x).toBeGreaterThan(0.9);
    for (const s of stops) {
      const { at } = S.roadAt(s.x, s.z);
      const w = way(s);
      expect(w.z * (s.x - at.x) - w.x * (s.z - at.z), s.side).toBeGreaterThan(4); // left of it, looking down on the ground with z towards you
    }
    expect(S.roadAt(north.x, north.z).d).toBeCloseTo(S.roadAt(south.x, south.z).d, 1);
  });

  it('is a little apart, so two buses stand tail to tail and neither box is over against the other', () => {
    const apart = Math.abs(south.inBox(0, 0).x - north.inBox(0, 0).x);
    expect(apart).toBeGreaterThan(2);
    expect(apart).toBeLessThan(6);
    expect(north.box.from).toBeGreaterThan(south.box.to + 2);
  });

  it('has each flag by its kerb near the front of its box, looking back at the traffic that stops there, clear of a bus\'s side and with room to walk by', () => {
    for (const s of stops) {
      const w = way(s);
      expect(Math.sin(s.flag.yaw) * w.x + Math.cos(s.flag.yaw) * w.z, s.side).toBeLessThan(-0.99);
      const d = offOf(s.flag);
      expect(d - S.roadHalfWidth, s.side).toBeGreaterThanOrEqual(0.45); // the Traffic Signs Manual's 450 mm from the kerb
      expect(S.curb - d - FLAG.post, s.side).toBeGreaterThan(1); // a pushchair's width behind it
      const tip = onPlate(s, FLAG.w);
      expect(offOf(tip), s.side).toBeGreaterThan(d + 0.4); // held out over the pavement, not the road
      const front = s.inBox(BUS_BOX.long, 0);
      expect(Math.hypot(front.x - s.flag.x, front.z - s.flag.z), s.side).toBeLessThan(2);
    }
    expect(FLAG.foot).toBeGreaterThanOrEqual(2.3); // over the head of who walks under it
  });

  it('can be read by a driver from 40 m down to 20 m off, with no building, shelter or box in the way', () => {
    const others = [...streetFurnitureThings(S), ...buildingPartThings(S)].filter((t) => !/bus stop flag|lamp post|sign/.test(t.name));
    for (const s of stops) {
      const w = way(s);
      const from = s.inBox(12, 1.1);
      const plate = onPlate(s, FLAG.out + FLAG.w / 2);
      for (let back = 20; back <= 40; back += 5) {
        const { at } = S.roadAt(from.x - w.x * back, from.z - w.z * back);
        const eye = { x: at.x + w.z * 1.1, z: at.z - w.x * 1.1 }; // in the middle of their own half
        for (let f = 0.02; f < 1; f += 0.01) {
          const [x, z] = [eye.x + (plate.x - eye.x) * f, eye.z + (plate.z - eye.z) * f];
          expect(others.filter((t) => Math.abs(x - t.x) < t.hx && Math.abs(z - t.z) < t.hz).map((t) => t.name), `${s.side} from ${back} m`).toEqual([]);
        }
      }
    }
  });

  it('leaves the pavement clear before each shelter, and stands clear of all else along the street, by the placement rules', () => {
    const things = streetFurnitureThings(S);
    const mine = things.filter((t) => /bus s(helter|top flag)/.test(t.name) && t.solid);
    expect(mine.map((t) => t.name)).toEqual(["the village's bus shelter", "the village's bus stop flag", "the village's bus shelter across the street", "the village's bus stop flag across the street"]);
    for (const t of mine) expect(placementBreaks({ kind: t.kind, name: t.name, x: t.x, z: t.z, corners: boxCorners(t.x, t.z, t.hx, t.hz, t.turn), solid: true }, LAYOUT), t.name).toEqual([]);
    const others = [...things, ...buildingPartThings(S)].filter((t) => !/bus s(helter|top flag)/.test(t.name));
    for (const s of stops) {
      for (const [x, z] of boxCorners(s.x, s.z, SHELTER.w / 2 + SHELTER.over, SHELTER.d / 2 + SHELTER.over, s.turn)) {
        expect((z - pavementEdgeAt(S, x, s.side === 'south')) * (s.side === 'south' ? 1 : -1), s.side).toBeGreaterThan(0.1);
      }
      for (const t of others) expect(Math.max(Math.abs(t.x - s.x) - t.hx - 1.8, Math.abs(t.z - s.z) - t.hz - 1), `${s.side}: ${t.name}`).toBeGreaterThan(0.5);
      for (const p of lampSpots(S)) expect(Math.hypot(p.x - s.flag.x, p.z - s.flag.z), s.side).toBeGreaterThan(2);
    }
  });

  it('leaves what was left in a shelter where it is, and takes what is in its walls out', () => {
    const { walls, whole } = streetSolids(S);
    const inside = (rects, p) => rects.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ);
    for (const s of stops) {
      expect(inside(walls, inShelter(s, 1, 0.3)), s.side).toBe(false);
      expect(inside(whole, inShelter(s, 1, 0.3)), s.side).toBe(true); // a bale has no room in there
      expect(inside(walls, inShelter(s, 0.5, -SHELTER.d / 2)), s.side).toBe(true);
      expect(inside(walls, s.flag), s.side).toBe(true);
    }
  });
});

describe('the box on the road (diagram 1025.1)', () => {
  it('is 13 m by 2.1 m against its own kerb, all of it on its own half and clear of the line down the middle', () => {
    const half = Math.max(...roadMarks(S).filter((m) => m.b - m.a < 0.2).map((m) => m.b));
    for (const s of stops) {
      for (const slab of busBoxSlabs(s)) {
        for (const p of [...slab.left, ...slab.right]) {
          const { at } = S.roadAt(p.x, p.z);
          const d = offOf(p);
          expect(d).toBeLessThan(S.roadHalfWidth - 0.04);
          expect(d).toBeGreaterThan(half + 0.05);
          expect(Math.sign(p.z - at.z)).toBe(s.side === 'south' ? 1 : -1);
        }
      }
    }
    expect(BUS_BOX.across).toBeLessThan(2.7); // the least a real one is: this street's half is 2.3 m, so its letters are narrowed and their height kept
    expect(BUS_WORDS.high).toBe(1.6);
  });

  it('has a thick line by the kerb, a broken one of 1 m dashes along the road, and its ends closed, none over another', () => {
    const lines = boxLines();
    expect(lines[0]).toEqual({ u0: 0, u1: 13, w0: 0, w1: 0.2 });
    const dashes = lines.filter((l) => l.w1 === BUS_BOX.across && l.u1 - l.u0 > 0.5);
    expect(dashes.map((l) => l.u0)).toEqual([0, 2, 4, 6, 8, 10, 12]);
    const over = (a, b) => Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) > 1e-9 && Math.min(a.w1, b.w1) - Math.max(a.w0, b.w0) > 1e-9;
    lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => expect(over(a, b)).toBe(false)));
  });

  it('says BUS STOP as its driver comes to it, STOP first, inside its lines and with no letter touching the next', () => {
    const letters = boxLetters();
    const word = (u) => letters.filter((l) => l.u === u).sort((a, b) => a.w - b.w).map((l) => l.letter).join('');
    const rows = [...new Set(letters.map((l) => l.u))].sort((a, b) => a - b);
    expect(rows.map(word)).toEqual(['STOP', 'BUS']);
    expect(rows[1] - rows[0] - BUS_WORDS.high).toBeCloseTo(1, 6);
    for (const l of letters) {
      expect(l.w).toBeGreaterThan(BUS_BOX.kerb + 0.09);
      expect(l.w + l.wide).toBeLessThan(BUS_BOX.across - BUS_BOX.line - 0.09);
      for (const m of letters) if (m !== l && m.u === l.u) expect(Math.max(m.w - l.w - l.wide, l.w - m.w - m.wide)).toBeGreaterThan(0.04);
      for (const { left, right } of GLYPHS[l.letter]) {
        expect(left.length).toBe(right.length);
        for (const [x, y] of [...left, ...right]) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(BUS_WORDS.widths[l.letter] + 1e-9);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(BUS_WORDS.high + 1e-9);
        }
      }
    }
    for (const s of stops) { // read from the kerb side out, as the kerb is on the driver's left
      const [a, b] = [s.inBox(5, 0.5), s.inBox(5, 1.5)];
      const w = way(s);
      expect(w.x * (b.z - a.z) - w.z * (b.x - a.x), s.side).toBeGreaterThan(0.9); // to the right
    }
  });

  it('takes the place of the street\'s own edge line, which stops at the box', () => {
    for (const s of stops) {
      const gone = S.road.map((_, i) => i).filter((i) => inBusBox(S.road, i, s.box));
      expect(gone.length, s.side).toBeGreaterThan(11);
      expect(gone.length, s.side).toBeLessThan(15);
    }
    expect(inBusBox(S.road, 80, undefined)).toBe(false);
  });
});

describe('the flag (diagram 970) and the timetable', () => {
  it('has Bus Stop and the stop\'s name inside their panels, and nothing on the sheet over anything else', () => {
    for (const [line, p] of [[FLAG_LINES.stop, BUS_PATCHES.stop], [FLAG_LINES.names.village, BUS_PATCHES.village], [FLAG_LINES.names.road, BUS_PATCHES.road]]) {
      const drawn = written.find((w) => w.text === line.text);
      expect(drawn.wide, line.text).toBeLessThan(p.w - 12);
      expect(drawn.x, line.text).toBeCloseTo(p.x + p.w / 2, 5);
      expect((line.y + line.size / 2) * p.h, line.text).toBeLessThan(p.h - 6);
    }
    const all = Object.values(BUS_PATCHES);
    for (const p of all) {
      expect(p.x + p.w).toBeLessThanOrEqual(BUS_SHEET.w);
      expect(p.y + p.h).toBeLessThanOrEqual(BUS_SHEET.h);
      for (const q of all) if (q !== p) expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h).toBe(false);
    }
    expect(BUS_PATCHES.stop.w / BUS_PATCHES.stop.h).toBeCloseTo(FLAG.w / FLAG.h, 2); // as drawing P 970 has it, 60 by 50
    expect(BUS_PATCHES.village.w / BUS_PATCHES.village.h).toBeCloseTo(FLAG.w / FLAG.name, 2);
  });

  it('has every bus on the timetable call later at each stop than the one before, both ways, all of it on the sheet', () => {
    for (const table of [CALLS, BACK]) {
      expect(table.map((r) => r.length)).toEqual([6, 6, 6, 6, 6]);
      for (let k = 1; k < 6; k++) for (let i = 1; i < table.length; i++) expect(Number(table[i][k]), `${table[i][0]} ${table[i][k]}`).toBeGreaterThan(Number(table[i - 1][k]));
    }
    expect(BACK.map((r) => r[0])).toEqual(CALLS.map((r) => r[0]).reverse());
    const p = BUS_PATCHES.times;
    const times = written.filter((w) => /^\d{4}$/.test(w.text));
    expect(times).toHaveLength(50);
    for (const { text, x, y, wide } of times) {
      expect(x + wide, text).toBeLessThan(p.x + p.w - 2);
      expect(y, text).toBeLessThan(p.y + p.h - 70);
    }
  });

  it('is the right way round on both its faces, with nothing in one plane', () => {
    for (const flag of [busStopFlag(), busStopFlag('road', { times: true })]) {
      expect(coplanarOverlaps(flag, { textured: true, gap: 0.0019 })).toEqual([]);
      const box = new THREE.Box3().setFromObject(flag);
      expect(box.min.y).toBeLessThan(-0.1);
      expect(box.max.y).toBeLessThan(3.1);
      const { geometry } = flag.children.find((o) => o.name === 'busStopPlate');
      const [pos, uv] = ['position', 'uv'].map((n) => geometry.getAttribute(n));
      const p = BUS_PATCHES.stop;
      for (const facing of [1, -1]) {
        const mine = [];
        for (let i = 0; i < pos.count; i++) {
          const [u, v] = [uv.getX(i) * BUS_SHEET.w, (1 - uv.getY(i)) * BUS_SHEET.h];
          if (u >= p.x - 0.01 && u <= p.x + p.w + 0.01 && v >= p.y - 0.01 && v <= p.y + p.h + 0.01 && Math.sign(pos.getZ(i)) === facing) mine.push([pos.getX(i), u]);
        }
        expect(mine.length).toBe(6);
        mine.sort((a, b) => a[0] - b[0]);
        expect(Math.sign(mine[5][1] - mine[0][1])).toBe(facing); // it runs to the right as you look at it
      }
    }
  });
});

describe('the shelter', () => {
  const made = () => {
    const root = new THREE.Group();
    const boxes = [];
    buildBusStops({ root, furniture: root, S, M: makeVillageMaterials(() => 0.5), heights: { heightAt: h }, fixedBox: (...b) => void boxes.push(b), groups: [] });
    root.updateMatrixWorld(true);
    return { root, boxes };
  };
  /** Everything in `g` in loose pieces, one mesh to each run of triangles that share corners. */
  const pieces = (g) => {
    const loose = new THREE.Group();
    g.traverse((o) => {
      if (!o.isMesh) return;
      const pos = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry).getAttribute('position');
      const up = Array.from({ length: pos.count / 3 }, (_, i) => i);
      const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      const seen = new Map();
      const at = Array.from({ length: pos.count }, (_, i) => [pos.getX(i), pos.getY(i), pos.getZ(i)]);
      at.forEach((v, i) => {
        const k = v.map((n) => n.toFixed(4)).join();
        const t = Math.floor(i / 3);
        if (seen.has(k)) up[find(t)] = find(seen.get(k));
        else seen.set(k, t);
      });
      const by = new Map();
      at.forEach((v, i) => { const r = find(Math.floor(i / 3)); by.set(r, [...(by.get(r) ?? []), ...v]); });
      for (const p of by.values()) {
        const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)));
        m.applyMatrix4(o.matrixWorld);
        loose.add(m);
      }
    });
    loose.updateMatrixWorld(true);
    return loose;
  };

  it('stands on a level slab that meets the pavement with a step you can walk up, clear over all the ground under it', () => {
    for (const s of stops) {
      const top = slabTop(s, h);
      for (const x of [-SHELTER.slab.half, -0.9, 0, 0.9, SHELTER.slab.half]) {
        const front = inShelter(s, x, SHELTER.slab.front);
        const step = top - h(front.x, front.z) - PAVEMENT_LIFT;
        expect(step, s.side).toBeLessThan(0.3);
        expect(step, s.side).toBeGreaterThan(-0.12);
        expect(offOf(front), s.side).toBeLessThan(S.curb + 0.001); // up against the paving
        for (const z of [SHELTER.slab.back, 0, SHELTER.slab.front]) {
          const p = inShelter(s, x, z);
          expect(top - h(p.x, p.z), s.side).toBeGreaterThan(0.03);
        }
      }
    }
  });

  it('is all of a piece, with no two faces in one plane, on both sides', () => {
    const { root } = made();
    const shelters = root.children.filter((g) => /^bus-stop-(south|north)$/.test(g.name)); // (the bench is held in tests/streetCastings.test.js, the flag above)
    expect(shelters).toHaveLength(2);
    for (const g of shelters) {
      const straight = new THREE.Group().add(g.clone()); // square to the axes, as the helper looks only along them
      straight.children[0].rotation.y = 0;
      straight.updateMatrixWorld(true);
      expect(coplanarOverlaps(straight, { textured: true, gap: 0.0019 }).map((q) => `${q.axis}${q.dir} ${q.area.toFixed(5)} ${q.at.map((v) => v.toFixed(3))}`), g.name).toEqual([]);
    }
    for (const g of shelters) expect(floatingParts(pieces(g), h), g.name).toEqual([]);
  });

  it('is solid only where it is drawn solid: the slab, its back and ends, the bench and the flag\'s post', () => {
    const { boxes } = made();
    expect(boxes).toHaveLength(12);
    stops.forEach((s, i) => {
      const [slab, back, left, right, bench, post] = boxes.slice(i * 6, i * 6 + 6);
      const top = slabTop(s, h);
      expect(slab[1] + slab[4]).toBeCloseTo(top, 6);
      for (const w of [back, left, right]) { // from the ground up to the roof
        expect(w[1] + w[4], s.side).toBeCloseTo(top + 2.3, 6);
        expect(w[1] - w[4], s.side).toBeCloseTo(slab[1] - slab[4], 6);
      }
      expect([bench[3], bench[5]]).toEqual(VILLAGE_SOLID.bench);
      expect([post[0], post[2], post[3]]).toEqual([s.flag.x, s.flag.z, VILLAGE_SOLID.busFlag]);
    });
  });

  it('lets you walk in off the pavement and out again, on both sides', async () => {
    await RAPIER.init();
    const { boxes } = made();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    for (const [x, y, z, hx, hy, hz, rotY = 0] of boxes) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY)));
    }
    for (const { corners } of pavementBlocks(LAYOUT, h)) {
      if (Math.min(...stops.map((s) => Math.hypot(corners[0][0] - s.x, corners[0][2] - s.z))) > 12) continue;
      world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(corners.flatMap(([x, y, z]) => [x, y, z, x, y - 1, z]))));
    }
    const HALF = 0.55;
    const ctl = world.createCharacterController(0.03);
    ctl.enableAutostep(0.35, 0.2, false);
    ctl.enableSnapToGround(0.4);
    for (const s of stops) {
      for (const along of [0.65, 1.1]) {
        const start = inShelter(s, along, 2);
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, h(start.x, start.z) + PAVEMENT_LIFT + 0.05 + HALF + CAPSULE_RADIUS, start.z));
        const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, CAPSULE_RADIUS), body);
        const go = (to) => {
          let [vy, grounded] = [0, false];
          for (let i = 0; i < 150; i++) {
            const t = body.translation();
            const [dx, dz] = [to.x - t.x, to.z - t.z];
            const d = Math.max(0.2, Math.hypot(dx, dz));
            const walk = DEFAULT_PLAYER_PARAMS.walkSpeed / 60;
            vy = grounded ? -1 : vy - DEFAULT_PLAYER_PARAMS.gravity / 60;
            ctl.computeColliderMovement(collider, { x: (dx / d) * walk, y: vy / 60, z: (dz / d) * walk });
            const m = ctl.computedMovement();
            body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
            world.step();
            grounded = ctl.computedGrounded();
          }
          const t = body.translation();
          return { off: Math.hypot(t.x - to.x, t.z - to.z), foot: t.y - HALF - CAPSULE_RADIUS };
        };
        const inside = go(inShelter(s, along, -0.05));
        expect(inside.off, `${s.side} in at ${along}`).toBeLessThan(0.3);
        expect(Math.abs(inside.foot - slabTop(s, h)), `${s.side} on its floor`).toBeLessThan(0.08);
        expect(go(start).off, `${s.side} out at ${along}`).toBeLessThan(0.3);
        world.removeRigidBody(body);
      }
    }
    world.free();
  });
});

describe('out of the rain in a bus shelter', () => {
  it('is dry all over the floor between the walls, at both stops', () => {
    for (const stop of stops) for (const x of [-1.5, 0, 1.5]) for (const z of [-0.6, 0, 0.6]) {
      const p = inShelter(stop, x, z);
      expect(underShelter(stops, p.x, p.z), `${stop.side} at ${x}, ${z}`).toBe(true);
    }
  });

  it('is wet past the roof on every side, and out in the street', () => {
    for (const stop of stops) for (const [x, z] of [[2, 0], [-2, 0], [0, 1.1], [0, -1.1]]) {
      const p = inShelter(stop, x, z);
      expect(underShelter(stops, p.x, p.z), `${stop.side} at ${x}, ${z}`).toBe(false);
    }
    expect(underShelter(stops, (south.x + north.x) / 2, (south.z + north.z) / 2)).toBe(false);
  });
});
