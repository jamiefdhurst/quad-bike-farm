import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, VILLAGE_PLAN, fromPlan } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { FORECOURT_LIFT, PAVEMENT_LIFT, STREET_LIFT, pavementBlocks, pavementSkip, roadMarks, streetLimitSigns, villageShape } from '../src/world/village.ts';
import { limitSignSpots, garageSolids, forecourtParts, cornerWallThings, lampSpots } from '../src/world/villagePlaces.ts';
import { forecourtSlab } from '../src/world/garageCornerProps.ts';
import { VillageHost } from '../src/world/villageHost.ts';
import { Interaction } from '../src/interaction/interaction.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { clearGarage, outOfSolid } from '../src/farm/garageMoved.ts';

// The garage on the corner of the lane and Nether Thornby's street (#1520): one flat level, two ramps, the footway round it and room to drive through.
const [ox, oz] = fromPlan([0, 0]).map((v) => -v);
const S = villageShape(LAYOUT);
const { corner, forecourt: fc, garage } = S; // (ox, oz: what a place in game metres is short of its place on the plan)
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const h = heights.heightAt;
const natural = (x, z) => heights.naturalAt(x, z);
const level = h(919.25 - ox, 696 - oz);
const { wayIn, wayOut } = S.v.garage;
const rectAt = (b) => ({ minX: b.x - b.hx, maxX: b.x + b.hx, minZ: b.z - b.hz, maxZ: b.z + b.hz });
const overlap = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;
const steps = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + i * by);

describe('the garage and its forecourt stand on one flat level', () => {
  it('is the land\'s own height by the middle pump, within 2 cm over the whole slab but the way in\'s ramp, the bay and the garage\'s floor', () => {
    expect(level).toBeCloseTo(natural(919.25 - ox, 696 - oz), 6);
    for (const x of steps(fc.minX, fc.maxX, 0.4)) {
      for (const z of steps(fc.minZ, fc.maxZ, 0.5)) {
        if (x < wayIn.maxX && z > wayIn.kerb.minZ && z < wayIn.kerb.maxZ) continue;
        expect(Math.abs(h(x, z) - level), `${x + ox}, ${z + oz}`).toBeLessThan(0.02);
      }
    }
    expect(Math.abs(h(garage.x, garage.z) - level)).toBeLessThan(0.01);
  });

  it('is never under the ground, which is drawn straight between the metres, over the slab and both its ramps', () => {
    const drawn = (x, z) => { // the ground's grid, as both its diagonals
      const [i, k] = [Math.floor(x), Math.floor(z)];
      const [u, v] = [x - i, z - k];
      const [a, b, c, d] = [h(i, k), h(i + 1, k), h(i, k + 1), h(i + 1, k + 1)];
      const one = u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
      const two = u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
      return Math.max(one, two);
    };
    const mesh = forecourtSlab(corner, fc, h, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    let n = 0;
    for (const x of steps(wayIn.minX + 0.03, fc.maxX - 0.03, 0.35)) {
      for (const z of steps(fc.minZ + 0.03, wayOut.maxZ - 0.03, 0.35)) {
        ray.set(new THREE.Vector3(x, level + 5, z), new THREE.Vector3(0, -1, 0));
        const [hit] = ray.intersectObject(mesh);
        if (!hit) continue;
        n++;
        expect(hit.point.y - drawn(x, z), `${(x + ox).toFixed(2)}, ${(z + oz).toFixed(2)}`).toBeGreaterThan(0.01);
      }
    }
    expect(n).toBeGreaterThan(4500);
  });

  it('is banked down on the east before the car park and on the north before the brook, and leaves the lane as it lay', () => {
    const c = S.carPark;
    expect(corner.box.maxX).toBeLessThanOrEqual(c.minX);
    expect(corner.box.minZ).toBeGreaterThanOrEqual(664.5 - oz);
    for (const z of steps(660 - oz, 718 - oz, 2)) for (const x of [902.4, 905, 907.59]) expect(h(x - ox, z)).toBeCloseTo(natural(x - ox, z), 9);
    // No steeper than a bank of grass stands, under 1 in 1 whichever way it falls, but where the walls and the footway hold the step, on the ramps, and on the metre of concrete between the west wall's end and the way in (1.24 in 1).
    const { box } = corner;
    for (const x of steps(box.minX, box.maxX, 0.5)) {
      for (const z of steps(box.minZ, box.maxZ, 0.5)) {
        if (x < fc.minX || (x < fc.maxX && z > fc.maxZ) || S.roadAt(x, z).d < S.curb) continue;
        const slope = Math.hypot(h(x + 0.25, z) - h(x - 0.25, z), h(x, z + 0.25) - h(x, z - 0.25)) / 0.5;
        expect(slope, `${x + ox}, ${z + oz}`).toBeLessThan(1);
      }
    }
  });

  it('has a ramp in off the lane and one out to the street with no step over 2 cm, and neither steeper than 1 in 6', () => {
    const run = (at) => {
      let last = null;
      for (const t of steps(0, 1, 0.02)) {
        const [x, z] = at(t);
        const y = h(x, z) + FORECOURT_LIFT;
        if (last) expect(Math.abs(y - last.y) / Math.hypot(x - last.x, z - last.z), `${x + ox}, ${z + oz}`).toBeLessThan(1 / 6);
        last = { x, y, z };
      }
    };
    for (const z of steps(wayIn.minZ, wayIn.maxZ, 1)) run((t) => [wayIn.minX + (wayIn.maxX + 1 - wayIn.minX) * t, z]);
    for (const x of steps(wayOut.minX, wayOut.maxX, 1)) run((t) => [x, wayOut.minZ - 1 + (wayOut.maxZ - wayOut.minZ + 1) * t]);
    // Where they meet the roads the concrete is within 2 cm of the tarmac.
    expect(Math.abs(FORECOURT_LIFT - STREET_LIFT)).toBeLessThan(0.02);
  });
});

describe('the footway from the bridge round the corner', () => {
  const [north, round, east] = corner.footway;

  it('starts dropped at the bridge\'s parapet, drops for both ways and joins the street\'s pavement edge to edge', () => {
    expect(north[0].kerb[1]).toBeCloseTo(659 - oz, 6);
    for (const s of [north[0], north.at(-1), round[0], round.at(-1), east[0]]) expect(s.lift).toBeLessThan(STREET_LIFT + 0.02);
    expect(north.at(-1).kerb[1]).toBeCloseTo(wayIn.minZ, 6);
    expect(round[0].kerb[1]).toBeCloseTo(wayIn.maxZ, 6);
    expect(round.at(-1).kerb[0]).toBeCloseTo(wayOut.minX, 6);
    expect(east[0].kerb[0]).toBeCloseTo(wayOut.maxX, 6);
    const end = east.at(-1);
    expect(end.lift).toBe(PAVEMENT_LIFT);
    // The street's first block on that side starts exactly where it stops.
    const first = pavementBlocks(LAYOUT, h).find(({ corners }) => corners.some(([x, , z]) => Math.hypot(x - end.kerb[0], z - end.kerb[1]) < 0.001) && corners.some(([x]) => x > end.kerb[0] + 0.5));
    expect(first).toBeDefined();
    expect(first.corners.some(([x, y, z]) => Math.hypot(x - end.back[0], z - end.back[1]) < 0.001 && Math.abs(y - h(x, z) - PAVEMENT_LIFT) < 1e-6)).toBe(true);
    // And no other block of the street's lies over it.
    const quads = corner.footway.flat();
    const skip = pavementSkip(S, -1);
    S.road.forEach((p, i) => { if (i < corner.joins && p.x > quads[0].kerb[0]) expect(skip(p, i) || i < 16 || p.x < wayOut.kerb.minX, `${p.x + ox}`).toBe(true); });
  });

  it('has no gap or step along it, is never under the ground and has no lamp post on it', () => {
    for (const run of corner.footway) {
      run.forEach((s, i) => {
        if (i) expect(Math.hypot(s.kerb[0] - run[i - 1].kerb[0], s.kerb[1] - run[i - 1].kerb[1])).toBeLessThan(1.6);
        for (const t of [0.25, 0.5, 0.75]) {
          const [x, z] = [s.kerb[0] + (s.back[0] - s.kerb[0]) * t, s.kerb[1] + (s.back[1] - s.kerb[1]) * t];
          const top = h(...s.kerb) + s.lift + (h(...s.back) - h(...s.kerb)) * t;
          expect(top - h(x, z), `${(x + ox).toFixed(1)}, ${(z + oz).toFixed(1)}`).toBeGreaterThan(0.02);
        }
      });
    }
    for (const p of lampSpots(S)) expect(corner.footwayAway(p.x, p.z) > 0.2 || corner.footwayAway(p.x, p.z) === Infinity).toBe(true);
  });
});

describe('what stands at the garage', () => {
  it('overlaps neither the car park, the pavements nor the footway, and its walls leave both ways open', () => {
    const walls = cornerWallThings(S).map(rectAt);
    expect(walls.length).toBeGreaterThan(8);
    for (const r of [...walls, garage.outer, fc]) expect(overlap(r, S.carPark), JSON.stringify(r)).toBe(false);
    for (const r of walls) {
      for (const [x, z] of [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ]]) expect(corner.footwayAway(x, z), `${x + ox}, ${z + oz}`).toBeGreaterThan(0.02);
      expect(overlap(r, wayIn.kerb) || overlap(r, { ...wayIn, maxX: wayIn.maxX })).toBe(false);
      expect(overlap(r, wayOut)).toBe(false);
      expect(overlap(r, fc)).toBe(false);
    }
  });

  it('puts the pumps, the island and the canopy\'s posts down the middle, with a bay each side of every pump', () => {
    const { pumps, posts, row, board } = forecourtParts(garage, S);
    expect(pumps.map((p) => [p.x + ox, p.z + oz])).toEqual(VILLAGE_PLAN.garage.pumps);
    expect(posts.map((p) => [+(p.x + ox).toFixed(3), +(p.z + oz).toFixed(3)])).toEqual([[918, 687.3], [918, 704.7]]);
    expect([row.x + ox, row.z + oz, row.half]).toEqual([918, 696, 9.6]);
    expect([+(board.x + ox).toFixed(3), +(board.z + oz).toFixed(3)]).toEqual([911, 710.8]);
  });
});

describe('buying fuel from either side of the row', () => {
  it('fills the can at every pump, standing in the bay on its lane side and in the one on its car park side', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    const village = buildVillage({ scene: new THREE.Scene(), layout: LAYOUT, heights, fixedBox: () => {}, random: () => 0.5, laneTexture: () => fakeCanvas() });
    vi.unstubAllGlobals();
    village.group.updateMatrixWorld(true);
    const interaction = new Interaction();
    const filled = [];
    const can = { held: true, litres: 0, space: 20, params: { capacity: 20, fillRate: 1 }, fill: (l, _mix, diesel) => { filled.push(diesel ? 'diesel' : 'petrol'); return l; } };
    new VillageHost({
      interaction, market: { purse: 100, spend: () => true }, spares: {}, sparesShelf: { paintCrates: () => {} }, hud: { toast: () => {} }, handsFull: false, player: { isRiding: false },
      can, companions: [], favour: { add: () => {} }, camera: { position: {} }, audioHub: {}, world: { props: { village: { ...village, motProxy: undefined } } }, // (the MOT's card needs a page)
    });
    expect(village.pumpProxies).toHaveLength(3);
    for (const pump of village.pumpProxies) {
      for (const side of [-1, 1]) {
        const eye = new THREE.Vector3(pump.x + side * 1.5, level + 1.65, pump.z + 0.3); // on the bay's edge, a step from the island
        const look = new THREE.Vector3(pump.x, level + 1.2, pump.z).sub(eye).normalize();
        const seen = interaction.update({ getViewRay: (ray) => ray.set(eye, look) }, 2.5);
        expect(seen?.target, `${pump.id} from ${side < 0 ? 'the lane' : 'the car park'} side`).toBe(pump.mesh);
        filled.length = 0;
        expect(interaction.hold(seen, 0.1)).toBe(true);
        expect(filled).toEqual([pump.fuel]);
      }
    }
  });
});

describe('driving through it', () => {
  // The bodies and their turning as the plan's session measured them (docs/decisions/world.md, #1520): wheelbase, ahead of and behind the back axle, width, lock,
  // and a trailer's pin, drawbar, body ahead of and behind its axle and width. Each way through is the line its front wheels are steered along, plan metres.
  const D = Math.PI / 180;
  const V = {
    car: { wb: 2.5, ahead: 3.4, behind: 0.9, w: 1.85, lock: 35 },
    'the Hartley and the bale trailer': { wb: 1.83, ahead: 2.6, behind: 0.65, w: 1.6, lock: 38, pin: 0.585, draw: 2.6, tAhead: 1.5, tBack: 1.7, tw: 2.3 },
    'the transporter': { wb: 3.22, ahead: 4.2, behind: 1.2, w: 2.0, lock: 35, pin: 1.36, draw: 3.4, tAhead: 1.7, tBack: 2.27, tw: 2.3 },
  };
  const WAYS = {
    'from the north past the west side and out east': {
      car: [[906.24, 676.01], [906.2, 680], [907.84, 684.42], [911.69, 687.88], [914.31, 691.89], [914.17, 696.24], [913.59, 704.14], [915.2, 707.8], [918.5, 709.6], [920, 710.2], [922.7, 715.92], [923.49, 719.45], [926.5, 721], [932, 720.6], [937, 719.9], [945, 719.8]],
      'the Hartley and the bale trailer': [[906.24, 676.01], [905.47, 679.37], [908.09, 685.03], [911.69, 687.88], [914.31, 691.89], [913.75, 695.8], [915.13, 703.55], [915.37, 708.2], [918.5, 709.6], [919.98, 709.59], [923.22, 715.44], [923.49, 719.45], [926.96, 721.4], [931.62, 721.46], [937, 719.9], [944.55, 719.98]],
      'the transporter': [[905.36, 677.09], [905.87, 681.25], [907.6, 685.66], [909.56, 687.25], [913.69, 691.73], [913.48, 697.48], [913.78, 704.05], [916.23, 708.55], [917.29, 710.52], [921.26, 710.27], [923.8, 717.26], [923.98, 719.92], [925.01, 722.9], [933.62, 721.31], [936.3, 718.25], [945.41, 719.5]],
    },
    'from the north past the east side and out east': {
      car: [[906, 676], [905.41, 679.33], [908.2, 682.6], [912.5, 683.4], [917, 683.25], [920.5, 684.05], [923, 687.61], [922.27, 692], [922.27, 700], [922, 712], [922.1, 716.5], [923.6, 719.8], [926.5, 721], [932, 720.6], [937, 719.9], [944.45, 719.93]],
      'the Hartley and the bale trailer': [[906.11, 676.37], [904.88, 679.31], [907.82, 683.21], [911.81, 683.3], [917.25, 683.51], [920.01, 684.16], [922.98, 686.94], [921.98, 692.44], [922.99, 700.19], [922.36, 711.22], [922.1, 716.5], [923.6, 720.95], [926.51, 722.09], [931.8, 721.29], [936.39, 720.51], [944.1, 719.33]],
      'the transporter': [[904.09, 674.75], [905.04, 678.83], [907.56, 684.25], [913.05, 681.54], [917.92, 682.81], [919.7, 682.53], [923.75, 686.62], [922.87, 690.13], [921.35, 701.1], [921.2, 712.14], [922.22, 715.76], [923.31, 721.72], [926.79, 722.75], [931.13, 720.15], [937.87, 719.58], [942.78, 719.63]],
    },
    'from the south past the east side and back out to the lane': {
      north: true,
      car: [[903.8, 692], [904.4, 688], [906.5, 685.2], [911, 683.8], [916, 683.25], [920.5, 684.05], [922.57, 687.5], [922.27, 692], [922.27, 700], [922.4, 711], [922.7, 716], [922.3, 719.5], [919, 721.9], [915, 721.8], [912, 721.6], [909.5, 721.2]],
      'the Hartley and the bale trailer': [[903.8, 692], [904.4, 688], [906.5, 685.2], [911, 683.8], [915.38, 682.77], [920.5, 684.05], [922.57, 687.5], [922.27, 692], [922.27, 700], [922.4, 711], [922.7, 716], [922.3, 719.5], [919, 721.9], [914.53, 722.37], [912, 721.6], [909.5, 721.2]],
      'the transporter': [[904.09, 692.73], [905.06, 687.85], [906.77, 685.49], [911.15, 683.73], [917.78, 681.35], [921.04, 683.96], [923.87, 686.16], [922.27, 692], [922.11, 700.27], [921.9, 710.87], [921.72, 714.97], [922.23, 719.54], [920.17, 722.54], [915.74, 721.78], [912.52, 720.85], [909.22, 718.74]],
    },
  };
  const isle = { minX: 917.45 - ox, maxX: 918.55 - ox, minZ: 686.4 - oz, maxZ: 705.6 - oz };
  const solids = [...garageSolids(S), isle, ...limitSignSpots(S).map((s) => ({ minX: s.x - 0.05, maxX: s.x + 0.05, minZ: s.z - 0.05, maxZ: s.z + 0.05 }))];
  // Where the footway stands at its full height: its dropped kerbs and the slopes down to them are there to be driven over.
  const kerbs = corner.footway.flatMap((run) => run.slice(1).map((b, i) => [run[i], b]).filter((q) => q.every((s) => s.lift === PAVEMENT_LIFT)).map(([a, b]) => [a.kerb, a.back, b.back, b.kerb]));
  const inQuad = (q, x, z) => {
    const sides = q.map(([ax, az], i) => { const [bx, bz] = q[(i + 1) % 4]; return (bx - ax) * (z - az) - (bz - az) * (x - ax); });
    return sides.every((s) => s >= 0) || sides.every((s) => s <= 0);
  };
  const within = (q, x, z) => [[-0.15, 0], [0.15, 0], [0, -0.15], [0, 0.15]].every(([dx, dz]) => inQuad(q, x + dx, z + dz)); // a bumper may hang a hand over a kerb

  const hitBy = (x, z) => {
    const r = solids.find((q) => x > q.minX && x < q.maxX && z > q.minZ && z < q.maxZ);
    if (r) return `a solid at ${r.minX + ox}, ${r.minZ + oz}`;
    return kerbs.some((q) => within(q, x, z)) ? 'the kerb' : null;
  };
  const outline = (x, z, a, ahead, behind, w) => steps(0, 1, 0.1).flatMap((t) => [-1, 1].map((k) => {
    const u = -behind + (ahead + behind) * t;
    return [x + Math.cos(a) * u - Math.sin(a) * k * w / 2, z + Math.sin(a) * u + Math.cos(a) * k * w / 2];
  }));

  for (const [name, way] of Object.entries(WAYS)) {
    for (const [what, v] of Object.entries(V)) {
      it(`${what} gets through ${name} without touching anything`, () => {
        let [x, z, a] = way.north ? [903.8, 712, -90 * D] : [906.2, 655, 90 * D];
        let t = a;
        let i = 0;
        const points = way[what];
        const look = Math.max(2.2, v.wb * 0.95);
        for (let n = 0; n < 1500; n++) {
          const [fx, fz] = [x + Math.cos(a) * v.wb, z + Math.sin(a) * v.wb];
          while (i < points.length - 1 && Math.hypot(points[i][0] - fx, points[i][1] - fz) < look) i++;
          const [wx, wz] = points[i];
          if (i === points.length - 1 && Math.hypot(wx - fx, wz - fz) < 0.6) break;
          const off = Math.atan2(wz - fz, wx - fx) - a;
          const steer = Math.max(-v.lock * D, Math.min(v.lock * D, Math.atan2(Math.sin(off), Math.cos(off))));
          const pin = v.pin ?? 0;
          const was = [x - Math.cos(a) * pin, z - Math.sin(a) * pin];
          x += Math.cos(a) * 0.2;
          z += Math.sin(a) * 0.2;
          a += (Math.tan(steer) / v.wb) * 0.2;
          const all = outline(x, z, a, v.ahead, v.behind, v.w);
          if (v.draw) {
            const now = [x - Math.cos(a) * pin, z - Math.sin(a) * pin];
            t += (-Math.sin(t) * (now[0] - was[0]) + Math.cos(t) * (now[1] - was[1])) / v.draw;
            all.push(...outline(now[0] - Math.cos(t) * v.draw, now[1] - Math.sin(t) * v.draw, t, v.tAhead, v.tBack, v.tw));
          }
          for (const [px, pz] of all) expect(hitBy(px - ox, pz - oz), `at ${px.toFixed(1)}, ${pz.toFixed(1)}`).toBeNull();
        }
        expect(i).toBe(points.length - 1);
      });
    }
  }
});

describe('what a driver sees past it', () => {
  const between = (eye, to, y0, y1) => { // what stands between an eye 1.3 m over its road and a mark at the height `y1`, of what the garage has over the ground
    const { row, board } = forecourtParts(garage, S);
    const canopy = { minX: row.x - 2.82, maxX: row.x + 2.82, minZ: row.z - 11.42, maxZ: row.z + 11.42, from: level + 3.95, to: level + 4.9 };
    const panel = { minX: board.x - 0.45, maxX: board.x + 0.45, minZ: board.z - 0.45, maxZ: board.z + 0.45, from: level + 1.95, to: level + 4.1 };
    const walls = garageSolids(S).map((r) => ({ ...r, from: level - 1, to: r.maxX - r.minX > 10 ? level + 6 : level + 1.6 }));
    return steps(0.01, 0.99, 0.005).some((t) => {
      const [x, z, y] = [eye.x + (to.x - eye.x) * t, eye.z + (to.z - eye.z) * t, y0 + (y1 - y0) * t];
      return [canopy, panel, ...walls].some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ && y > r.from && y < r.to);
    });
  };

  it('sees the street\'s 20s and its give-way line with neither the board, the canopy, a pump nor a wall in the way', () => {
    const [atLane] = [streetLimitSigns(S).filter((s) => s.x < fc.maxX + 6)];
    expect(atLane).toHaveLength(2);
    for (const s of atLane) {
      expect(s.x + ox).toBeCloseTo(928, 6);
      for (const [x, z] of [[909, 720.5], [914, 721.5], [919, 721.8]]) expect(between({ x: x - ox, z: z - oz }, s, h(x - ox, z - oz) + 1.3, h(s.x, s.z) + 2)).toBe(false);
    }
    const give = roadMarks(S).giveWay;
    expect(give.length).toBeGreaterThan(0);
    const line = { x: 908.5 - ox, z: 719 - oz };
    for (const x of [950, 940, 930, 920]) {
      const eye = { x: x - ox, z: S.roadAt(x - ox, 719 - oz).at.z - 1.1 };
      expect(between(eye, line, h(eye.x, eye.z) + 1.3, h(line.x, line.z) + 0.1), `from ${x}`).toBe(false);
    }
  });
});

describe('a farm saved before the garage moved here (#1520)', () => {
  const solid = garageSolids(S);
  const inside = (p) => solid.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ);
  const at = (x, z) => ({ x: x - ox, z: z - oz });

  it('has what was left where its walls and pumps are now lying beside them, on the ground, and everything else where it was', () => {
    const [indoors, pump, clear, old] = [at(921, 672), at(918, 696), at(922, 700), at(930, 604)];
    const save = {
      bales: [['b1', indoors.x, indoors.z, 0.4, -20], ['b2', old.x, old.z, 0.4, -19]],
      lostThings: { lying: { cap: { ...pump, yaw: 1 } } },
      keys: { keys: { bruin: { at: 'grass', ...indoors }, pip: { at: 'board' } } },
      tools: { tools: { spanner: { place: 'ground', ...clear, y: level + 1.4, yaw: 0 }, hammer: { place: 'ground', ...old, y: h(old.x, old.z) + 0.02, yaw: 0 }, jack: { place: 'box' } } },
    };
    const kept = structuredClone(save);
    clearGarage(save, S, h);
    const [, bx, bz] = save.bales[0];
    for (const p of [{ x: bx, z: bz }, save.lostThings.lying.cap, save.keys.keys.bruin]) expect(inside(p), JSON.stringify(p)).toBe(false);
    expect(outOfSolid(solid, bx, bz, { near: 0.7, clear: 1.3 })).toEqual({ x: bx, z: bz }); // a bale clears it by its own half and more
    expect(save.bales[0].slice(3)).toEqual(kept.bales[0].slice(3));
    expect(save.bales[1]).toEqual(kept.bales[1]);
    expect(save.tools.tools.spanner).toMatchObject({ ...clear, y: level + FORECOURT_LIFT });
    expect(save.tools.tools.hammer).toEqual(kept.tools.tools.hammer);
    expect(save.keys.keys.pip).toEqual({ at: 'board' });
    // And a second morning moves nothing more.
    const once = structuredClone(save);
    expect(clearGarage(save, S, h)).toEqual(once);
    expect(clearGarage(null, S, h)).toBeNull();
    expect(clearGarage({}, S, h)).toEqual({});
  });
});

describe('where the garage was (#1520)', () => {
  it('is the land as it lies again, with no hard standing, building or cleared ground', () => {
    const shape = { minX: 905 - ox, maxX: 956 - ox, minZ: 584 - oz, maxZ: 616 - oz };
    for (const x of steps(shape.minX + 3, shape.maxX, 3)) {
      for (const z of steps(shape.minZ, shape.maxZ, 3)) {
        expect(h(x, z)).toBeCloseTo(natural(x, z), 9);
        expect(S.tarmacAt(x, z)).toBe(0);
        expect(S.builtAt(x, z, 0.5)).toBeFalsy();
      }
    }
  });
});
