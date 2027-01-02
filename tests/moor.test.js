import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { fromPlan, MOOR_PLAN, BACK_LANE_PLAN, RESERVED_PLAN, LANDMARKS_PLAN } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { MOOR_FEATURES_PLAN, wallPieces, distToLine, gridPlace } from '../src/world/moor.ts';
import { laneGaps, moorStretch, MOOR_SIDE } from '../src/world/backLaneProps.ts';
import { laneHedgeRuns } from '../src/world/laneHedges.ts';
import { turnRoundLines, TurnRound, crossed } from '../src/world/turnRound.ts';
import { moorColours } from '../src/world/moorCover.ts';
import { laneEdgeAt } from '../src/world/moorPaint.ts';

const two = LAYOUT;
const net = roadNetwork(two);
const lane = net.road('backLane');
const heights = createTerrainHeight(two, new Track(two.trackPoints));
const M = two.moor;

describe('the Moor in layout 2 (#713)', () => {
  it('is the ground from Back Lane to the ridge wall, about 30 ha, and the ground reaches the wall', () => {
    const w = M.bounds.maxX - M.bounds.minX;
    const d = M.bounds.maxZ - M.bounds.minZ;
    expect(w * d).toBeGreaterThan(28e4);
    expect(w * d).toBeLessThan(34e4);
    expect(M.bounds.minX).toBeCloseTo(fromPlan([MOOR_PLAN.minX, 0])[0], 6);
    for (const [x] of M.wall.points) expect(x).toBeGreaterThan(two.ground.minX + 5);
  });

  it('rises west to the ridge about 100 m above the valley floor, nowhere steeper than the hill\'s banks (38 degrees)', () => {
    const z = fromPlan([0, 480])[1];
    const ridge = heights.heightAt(fromPlan([-330, 0])[0], z);
    const floor = heights.heightAt(fromPlan([1000, 0])[0], z);
    expect(ridge - floor).toBeGreaterThan(90);
    let steepest = 0;
    for (let px = MOOR_PLAN.minX; px <= MOOR_PLAN.maxX; px += 3) {
      for (let pz = MOOR_PLAN.minZ; pz <= MOOR_PLAN.maxZ; pz += 7) {
        const [x, zz] = fromPlan([px, pz]);
        const [x2] = fromPlan([px + 1, pz]);
        const [, z2] = fromPlan([px, pz + 1]);
        if (net.nearest(x, zz, 30)) continue; // the lane's own cuttings and hairpins are #686's, not the common's
        const h = heights.heightAt(x, zz);
        steepest = Math.max(steepest, Math.atan(Math.abs(heights.heightAt(x2, zz) - h)) , Math.atan(Math.abs(heights.heightAt(x, z2) - h)));
      }
    }
    expect((steepest * 180) / Math.PI).toBeLessThan(38);
  });

  it('has outcrops and boulders clear of the lane, the stream, the wall, the pillar, the spring and the stile', () => {
    const moor = heights.moor;
    expect(moor.outcrops.length).toBeGreaterThan(15);
    expect(moor.boulders.length).toBeGreaterThan(40);
    const clearOfAll = (p) => {
      expect(net.nearest(p.x, p.z, 8)).toBeFalsy();
      expect(distToLine(M.wall.points, p.x, p.z)).toBeGreaterThan(3);
      for (const a of [M.trig.at, M.spring.at, M.stile.at]) expect(Math.hypot(p.x - a[0], p.z - a[1])).toBeGreaterThan(5);
    };
    [...moor.outcrops, ...moor.boulders].forEach(clearOfAll);
  });

  it('cuts peat banks and raises an outcrop', () => {
    const moor = heights.moor;
    const o = moor.outcrops[0];
    expect(moor.reliefAt(o.x, o.z)).toBeGreaterThan(0.3);
    const p = M.peat[0];
    const mid = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2];
    let lo = 0;
    for (let d = -3; d <= 3; d += 0.25) lo = Math.min(lo, moor.reliefAt(mid[0] + d * 0.3, mid[1] + d));
    expect(lo).toBeLessThan(-0.8);
  });
});

describe('the stream and its spring', () => {
  it('rises at a spring on the moor at about plan (-200, 560) and the channel runs to it', () => {
    const [sx, sz] = M.spring.at;
    const [px, pz] = [sx, sz];
    expect(Math.hypot(...[px - fromPlan([-200, 560])[0], pz - fromPlan([-200, 560])[1]])).toBeLessThan(20);
    const stream = two.hill.stream;
    expect(stream.west.minX).toBeCloseTo(sx, 3);
    // the stream's channel is cut into the ground east of the spring and gone well west of it
    const zAt = (x) => stream.z + stream.wander * Math.sin(x * 0.05 + 1.1);
    const mid = (sx + fromPlan([BACK_LANE_PLAN.ford.at[0] - 40, 0])[0]) / 2;
    const bank = heights.heightAt(mid, zAt(mid) + 6);
    expect(bank - heights.heightAt(mid, zAt(mid))).toBeGreaterThan(0.3);
    expect(Math.abs(heights.heightAt(sx - 20, zAt(sx - 20)) - heights.heightAt(sx - 20, zAt(sx - 20) + 6))).toBeLessThan(0.3);
  });
});

describe('Back Lane across the common', () => {
  it('has a cattle grid at each end of the moor stretch, near the plan\'s places', () => {
    expect(lane.moor.grids.map((g) => g.id)).toEqual(['north', 'south']);
    const near = MOOR_FEATURES_PLAN.grids.map((g) => gridPlace(lane, fromPlan(g.near)));
    expect(Math.hypot(near[0].x - fromPlan([60, 34])[0], near[0].z - fromPlan([60, 34])[1])).toBeLessThan(30);
    expect(Math.hypot(near[1].x - fromPlan([-30, 840])[0], near[1].z - fromPlan([-30, 840])[1])).toBeLessThan(40);
    expect(near[1].s).toBeGreaterThan(near[0].s);
  });

  it('is unhedged on the moor side between the grids and hedged on the farm side', () => {
    const { from, to } = moorStretch(lane);
    const runs = laneHedgeRuns(lane, laneGaps(lane));
    const mid = (from + to) / 2;
    const covers = (side, s) => runs.some((r) => r.side === side && r.from <= s && r.to >= s);
    for (const s of [from + 80, mid, to - 80]) {
      expect(covers(MOOR_SIDE, s)).toBe(false);
      expect(covers(-MOOR_SIDE, s)).toBe(true);
    }
    expect(covers(MOOR_SIDE, from - 40)).toBe(true);
  });
});

describe('the ridge wall and its stile', () => {
  it('runs the length of the common and is whole but for nothing: a collider every few metres', () => {
    const pieces = wallPieces(M.wall);
    const zs = M.wall.points.map((p) => p[1]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(870);
    for (const p of pieces) expect(p.len).toBeLessThanOrEqual(3.01);
    expect(pieces.reduce((a, p) => a + p.len, 0)).toBeGreaterThan(880);
  });

  it('has the ladder stile at the footpath\'s end, on the wall\'s line', () => {
    const end = RESERVED_PLAN.footpath.match(/-?\d+(?:\.\d+)?/g).slice(-2).map(Number);
    expect(M.stile.at).toEqual(fromPlan(end));
    expect(distToLine(M.wall.points, M.stile.at[0], M.stile.at[1])).toBeLessThan(0.01);
  });

  it('has the trig pillar and the cairn on the ridge inside the wall', () => {
    expect(M.trig.at).toEqual(fromPlan(LANDMARKS_PLAN.find((l) => l.name === 'trig pillar').at));
    expect(M.trig.at[0]).toBeGreaterThan(M.wall.points.find((p) => Math.abs(p[1] - M.trig.at[1]) < 1)[0]);
    expect(Math.hypot(M.cairn.at[0] - M.trig.at[0], M.cairn.at[1] - M.trig.at[1])).toBeLessThan(40);
  });
});

describe('climbing the stile', () => {
  const lines = turnRoundLines(net, two.turnRound, two.ground);
  const line = lines.find((l) => l.id === 'moor-stile');

  it('has a line across the way up to the stile, on the farm side of the wall', () => {
    expect(line.free).toBe(true);
    expect(line.point.x).toBeGreaterThan(M.stile.at[0]);
    expect(line.point.x - M.stile.at[0]).toBeLessThan(2);
    expect(Math.hypot(line.point.z - M.stile.at[1], 0)).toBeLessThan(0.01);
  });

  it('turns you round: fades out, puts you 25 m back the way you came, facing it, and fades in', () => {
    const t = new TurnRound({ net, lines });
    const here = { x: line.point.x + 3, z: line.point.z };
    t.update(0.016, here);
    const r = t.update(0.016, { x: line.point.x - 0.4, z: line.point.z });
    expect(r.started).toBe(true);
    expect(r.line.id).toBe('moor-stile');
    let move = null;
    for (let i = 0; i < 200 && !move; i++) move = t.update(0.016, { x: line.point.x - 0.4, z: line.point.z }).move;
    expect(move.x).toBeCloseTo(line.point.x - 0.4 + 25, 0);
    expect(Math.abs(move.yaw - Math.PI / 2)).toBeLessThan(0.01); // east, heading 0 being south
    let done = false;
    for (let i = 0; i < 200 && !done; i++) done = !!t.update(0.016, move).done;
    expect(done).toBe(true);
  });

  it('is not crossed from the wall\'s farm side by walking along the ground', () => {
    const a = { x: line.point.x + 3, z: line.point.z + 3 };
    const b = { x: line.point.x + 3, z: line.point.z - 3 };
    expect(crossed(line, a, b)).toBe(false);
  });
});

describe('the moor gate', () => {
  it('is in Hill Pasture\'s wall near the plan\'s place, a gate the game can open onto Back Lane', async () => {
    const { createFields } = await import('../src/world/fields.ts');
    const fields = createFields(two);
    expect(fields.gates.moor).toBeTruthy();
    const [px, pz] = fromPlan(RESERVED_PLAN.moorGate.at);
    expect(Math.hypot(M.gate.x - px, M.gate.z - pz)).toBeLessThan(5);
    expect(M.gate.width).toBeGreaterThan(3.5); // a quad goes through between its posts
    expect(lane.gates.some((g) => g.id === 'moor')).toBe(true); // and the lane's hedge is open across from it
  });
});

describe('what the plants look like through the year', () => {
  const on = (month, dom = 15) => moorColours({ month, dom });
  const channels = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  it('has heather brown most of the year and purple in August and September', () => {
    const [r, g, b] = channels(on(7).heather);
    expect(r).toBeGreaterThan(g + 30);
    expect(b).toBeGreaterThan(g + 30); // purple: red and blue over green
    const [r2, g2, b2] = channels(on(0).heather);
    expect(b2).toBeLessThan(r2 - 20); // brown: red over blue
    expect(g2).toBeGreaterThan(b2);
    expect(channels(on(8).heather)[2]).toBeGreaterThan(channels(on(8).heather)[1] + 30);
  });
  it('has the heather\'s flowers purple in August and September and brown after, over leaves that never are (#2210)', () => {
    for (const month of [7, 8]) { const [r, g, b] = channels(on(month).heatherTops); expect(Math.min(r, b)).toBeGreaterThan(g + 30); }
    for (const month of [0, 10, 11]) { const [r, g, b] = channels(on(month).heatherTops); expect(r).toBeGreaterThan(g + 20); expect(g).toBeGreaterThan(b); }
    for (let month = 0; month < 12; month++) { const [, g, b] = channels(on(month).heatherLeaf); expect(b).toBeLessThan(g); }
  });
  it('has bracken green in summer, rust in autumn and brown in winter', () => {
    const [r, g] = channels(on(6).bracken);
    expect(g).toBeGreaterThan(r);
    const [r2, g2] = channels(on(9).bracken);
    expect(r2).toBeGreaterThan(g2 + 40);
    const [r3, g3, b3] = channels(on(0).bracken);
    expect(r3).toBeGreaterThan(b3);
    expect(Math.abs(r3 - g3)).toBeLessThan(40);
  });
  it('has cotton grass white in June, fading by August and gone in winter', () => {
    expect(on(5).cotton).toBe(1);
    expect(on(7, 20).cotton).toBe(0);
    expect(on(0).cotton).toBe(0);
    expect(on(6, 25).cotton).toBeGreaterThan(0);
  });
});

describe('where the common is painted and where you are taken', () => {
  it('paints west of Back Lane only: the lane\'s edge is where the lane runs', () => {
    const pts = lane ? two.roads.find((r) => r.id === 'backLane').points.filter((p) => p[1] >= M.bounds.minZ - 30 && p[1] <= M.bounds.maxZ) : [];
    const first = pts[0];
    expect(laneEdgeAt(pts, pts[3][1])).toBeCloseTo(pts[3][0], 3);
    expect(laneEdgeAt(pts, first[1] - 50)).toBeCloseTo(first[0], 3);
  });
  it('has a place for the moor and one for the ridge, stile and first grid, each on the common or the lane', async () => {
    const { moorPlaces } = await import('../src/console/gameHost.ts');
    const p = moorPlaces(two, net);
    expect(Object.keys(p).sort()).toEqual(['flush', 'moor', 'moorgrid', 'moorsheep', 'ridge', 'stile']);
    expect(p.moor.x).toBeLessThan(M.gate.x - 60); // out on the common, west of the gate
    expect(Math.hypot(p.ridge.x - M.trig.at[0], p.ridge.z - M.trig.at[1])).toBeLessThan(6);
    expect(p.stile.x - M.stile.at[0]).toBeGreaterThan(6); // short of the line, on the farm side
    expect(net.nearest(p.moorgrid.x, p.moorgrid.z, 3)?.road.id).toBe('backLane');
    expect(p.flush.x).toBeGreaterThan(M.flushes[0].x + M.flushes[0].rx); // east of the flush, dry ground to ride in from
    expect(net.nearest(p.moorsheep.x, p.moorsheep.z, 3)?.road.id).toBe('backLane'); // on the lane, level with the flock
    expect(Math.abs(p.moorsheep.z - M.gate.z)).toBeLessThan(40);
  });
});

describe('big skies from the ridge', () => {
  it('falls away east from the wall to the farm below, all the way down, 85 m or more', () => {
    const z = fromPlan([0, 480])[1];
    let last = Infinity;
    for (let px = -330; px <= 900; px += 30) {
      const h = heights.heightAt(fromPlan([px, 0])[0], z);
      expect(h, `plan x ${px}`).toBeLessThan(last + 0.5); // never rises more than the rolling of the farm
      last = Math.min(last, h + 0.5);
    }
    expect(heights.heightAt(fromPlan([-330, 0])[0], z) - heights.heightAt(fromPlan([900, 0])[0], z)).toBeGreaterThan(85);
  });
});

describe('the common is west of Back Lane only (#1035)', () => {
  const edge = (z) => laneEdgeAt(two.roads.find((r) => r.id === 'backLane').points.filter((p) => p[1] <= M.bounds.maxZ && p[1] >= M.bounds.minZ - 30), z);
  it('has no outcrop or boulder east of the lane\'s edge, and says the farm\'s side is not the common', () => {
    const moor = heights.moor;
    for (const p of [...moor.outcrops, ...moor.boulders]) expect(p.x, `at z ${p.z.toFixed(0)}`).toBeLessThan(edge(p.z));
    expect(moor.onCommon(edge(300) + 3, 300)).toBe(false);
    expect(moor.onCommon(edge(300) - 30, 300)).toBe(true);
  });
});

describe('reaching the stile along the wall (#1035)', () => {
  it('crosses the line when walking along the wall\'s face to the ladder from either side', () => {
    const lines = turnRoundLines(net, two.turnRound, two.ground).filter((l) => l.id === 'moor-stile');
    const [sx, sz] = M.stile.at;
    for (const side of [-1, 1]) {
      // along the wall, 0.7 m from its middle (the capsule's centre can get no nearer), from 6 m out to the stile's foot
      expect(lines.some((l) => crossed(l, { x: sx + 0.7, z: sz + side * 6 }, { x: sx + 0.7, z: sz }))).toBe(true);
    }
    expect(lines.length).toBe(3);
  });
});

describe('Upper Thornby is beyond the ridge wall (#1037)', () => {
  it('stands, every building and wall, west of the wall\'s furthest point and the built ground\'s edge', async () => {
    const { upperThornbyShapes } = await import('../src/world/upperThornby.ts');
    const { buildings, walls } = upperThornbyShapes(two.upperThornby.at, (x, z) => heights.heightAt(x, z));
    const wallWest = Math.min(...M.wall.points.map((p) => p[0]));
    expect(buildings.length).toBeGreaterThan(10);
    for (const b of buildings) expect(b.x + b.halfX, 'a building').toBeLessThan(Math.min(wallWest, two.ground.minX));
    expect(walls.length).toBeGreaterThan(5);
    for (const w of walls) expect(w.x + w.hx, 'a field wall').toBeLessThan(Math.min(wallWest, two.ground.minX));
  });
});
