import { describe, it, expect } from 'vitest';
import { ElectricFence, createElectricFence, crossesWire, driveNext, driveRoute, DEFAULT_FENCE_PARAMS as P, FENCE_PARAM_RANGES } from '../src/world/electricFence.ts';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { farmPlacements, overlapDepth } from '../src/world/farmPlacement.ts';
import { climbGates, climbMarker } from '../src/world/climbCourse.ts';
import { TimedRunsHost } from '../src/npc/timedRunsHost.ts';
import { DEFAULT_CLIMB_PARAMS } from '../src/npc/hillClimb.ts';
import { NOTICE_KINDS } from '../src/npc/attention.ts';
import { NOTICE_REACTIONS } from '../src/npc/reactions.ts';
import { AMY_FENCE_LINES, JESS_FENCE_LINES } from '../src/npc/fenceLines.ts';
import { VibrationModel } from '../src/vibration/vibrationModel.ts';
import { stream } from '../src/core/random.ts';
import { readSource } from '../tools/sourceFiles.mjs';

const layout = { hill: { fence: { z: 100, fromX: -50, toX: 30, gap: { at: 10, half: 3 } } } };
const make = (params) => new ElectricFence(createElectricFence(layout), { ...P, ...params });
const vehicle = (x, z, id = 'quad') => ({ id, kind: 'vehicle', points: [{ x, z }] });

describe('the electric fence', () => {
  it('has no fence if the layout has none', () => {
    expect(createElectricFence({})).toBeNull();
    expect(createElectricFence({ hill: {} })).toBeNull();
  });

  it('is in the real layout, with the gap on the climb line and the ends inside the pasture', () => {
    const f = createElectricFence(LAYOUT);
    const pasture = LAYOUT.hill.pasture;
    expect(f).toBeTruthy();
    for (const [x, z] of [f.from, f.to]) {
      expect(x).toBeGreaterThanOrEqual(pasture.minX);
      expect(x).toBeLessThanOrEqual(pasture.maxX);
      expect(z).toBeGreaterThan(pasture.minZ);
      expect(z).toBeLessThan(pasture.maxZ);
    }
    // The climb's line crosses the fence's z inside the gap.
    const pts = LAYOUT.hill.climb.points;
    const gapAt = f.pointAt(f.gap.at);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      if (z0 < f.from[1] && z1 >= f.from[1]) {
        const x = x0 + ((x1 - x0) * (f.from[1] - z0)) / (z1 - z0);
        expect(Math.abs(x - gapAt.x)).toBeLessThan(f.gap.half);
      }
    }
  });

  it('is near a strand only along the wire and not in the gap', () => {
    const f = createElectricFence(layout);
    expect(f.near(0, 100.3, 0.5)).toBe(true);
    expect(f.near(0, 101, 0.5)).toBe(false);
    expect(f.near(10, 100, 0.5)).toBe(false); // in the gap
    expect(f.near(-60, 100, 0.5)).toBe(false); // past the end
    expect(f.spans()).toEqual([[0, 57], [63, 80]]); // metres along the line from its first end
  });

  it('turns its warning signs across the wire, one out on each face of both posts at the gap (#994, found testing #1207)', () => {
    for (const f of [createElectricFence(layout), createElectricFence({ hill: { fence: { from: [0, 0], to: [0, 100], gap: { at: 10, half: 3 } } } })]) {
      const signs = f.signs(0.07);
      const { at, half } = f.gap;
      expect(signs.map((s) => s.s)).toEqual([at - half, at - half, at + half, at + half]);
      for (const s of signs) {
        const p = f.pointAt(s.s);
        const out = { x: s.x - p.x, z: s.z - p.z };
        expect(Math.hypot(out.x, out.z)).toBeCloseTo(0.07, 9); // on the post's face, not through it
        expect(out.x * f.dir.x + out.z * f.dir.z).toBeCloseTo(0, 9); // straight out across the wire
        // A plane facing +z turned by `yaw` faces (sin yaw, cos yaw): away from the wire, so it reads from the side it is on.
        expect(Math.sin(s.yaw) * out.x + Math.cos(s.yaw) * out.z).toBeCloseTo(0.07, 9);
      }
      expect(Math.sign(f.along(signs[0].x, signs[0].z).off)).toBe(-Math.sign(f.along(signs[1].x, signs[1].z).off)); // one each side
    }
  });

  it('can run north to south, as the new farm\'s does: the gap and the ends are measured along it', () => {
    const f = createElectricFence({ hill: { fence: { from: [-288, 210], to: [-288, 480], gap: { at: 18, half: 3.5 } } } });
    expect(f.length).toBe(270);
    expect(f.near(-288.3, 300, 0.5)).toBe(true);
    expect(f.near(-285, 300, 0.5)).toBe(false);
    expect(f.near(-288, 228, 0.5)).toBe(false); // in the gap, 18 m from the first end
    expect(f.near(-288, 490, 0.5)).toBe(false); // past the end
    expect(f.pointAt(18)).toEqual({ x: -288, z: 228 });
    expect(f.spans()).toEqual([[0, 14.5], [21.5, 270]]);
  });

  it('zaps a quad that touches it, once, then not again until the cooldown is over', () => {
    const fence = make({ zapCooldown: 2 });
    expect(fence.update(0.1, [vehicle(0, 100.2)]).filter((e) => e.type === 'zap')).toHaveLength(1);
    expect(fence.update(0.5, [vehicle(0, 100.2)]).filter((e) => e.type === 'zap')).toHaveLength(0);
    fence.update(2, []);
    expect(fence.update(0.1, [vehicle(0, 100.2)]).filter((e) => e.type === 'zap')).toHaveLength(1);
  });

  it('lets a quad through the gap and past either end', () => {
    const fence = make();
    expect(fence.update(0.1, [vehicle(10, 100)])).not.toContainEqual(expect.objectContaining({ type: 'zap' }));
    expect(fence.update(0.1, [vehicle(40, 100, 'b')])).not.toContainEqual(expect.objectContaining({ type: 'zap' }));
  });

  it('reaches further for a quad than for you on foot', () => {
    const fence = make();
    expect(fence.touching('vehicle', [{ x: 0, z: 100.6 }])).toBeTruthy();
    expect(fence.touching('foot', [{ x: 0, z: 100.6 }])).toBeNull();
    expect(fence.touching('foot', [{ x: 0, z: 100.2 }])).toBeTruthy();
  });

  it('uses whichever of the quad\'s points touches', () => {
    const fence = make();
    const hit = fence.touching('vehicle', [{ x: 0, z: 98 }, { x: 0, z: 99 }, { x: 0, z: 100.1 }]);
    expect(hit.z).toBe(100.1);
  });

  it('does nothing when switched off, and ticks when on', () => {
    const off = make({ live: 0 });
    expect(off.update(5, [vehicle(0, 100)])).toEqual([]);
    const on = make({ tickEvery: 1 });
    let ticks = 0;
    for (let i = 0; i < 100; i++) ticks += on.update(0.1, []).filter((e) => e.type === 'tick').length;
    expect(ticks).toBeGreaterThanOrEqual(9);
    expect(ticks).toBeLessThanOrEqual(11);
  });

  it('can be zapped on demand, ignoring the cooldown', () => {
    const fence = make();
    fence.update(0.1, [vehicle(0, 100)]);
    expect(fence.zapNow('quad', 'vehicle', 0, 100)).toMatchObject({ type: 'zap', id: 'quad' });
    expect(fence.lastZap.id).toBe('quad');
  });

  it('has a range for every tunable', () => {
    expect(Object.keys(FENCE_PARAM_RANGES).sort()).toEqual(Object.keys(P).sort());
  });
});

describe('the gap in the hill pasture\'s fence (#1647)', () => {
  const f = createElectricFence(LAYOUT);
  const track = roadNetwork(LAYOUT).road('boundaryTrack');
  const fields = createFields(LAYOUT);
  const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));

  /** Where the boundary track's line crosses the fence's, metres along the fence. */
  const crossings = () => {
    const on = [];
    for (const [i, q] of track.samples.entries()) {
      const p = track.samples[i - 1];
      if (!p) continue;
      const [a, b] = [f.along(p.x, p.z), f.along(q.x, q.z)];
      if (a.off * b.off > 0 || Math.abs(a.off - b.off) > 5) continue;
      const s = a.s + ((b.s - a.s) * a.off) / (a.off - b.off);
      if (s > 0 && s < f.length) on.push(s);
    }
    return on;
  };

  it('is 8 m wide and centred on the boundary track, with the track\'s whole 3 m strip inside it', () => {
    const [s, ...others] = crossings();
    expect(others).toEqual([]);
    expect(f.gap.half * 2).toBe(8);
    expect(Math.abs(s - f.gap.at)).toBeLessThan(1);
    expect(track.halfWidth * 2).toBe(3);
    expect(Math.abs(s - f.gap.at) + track.halfWidth).toBeLessThan(f.gap.half);
  });

  it('has nothing standing in its opening, nor in the track\'s way through it', () => {
    const things = farmPlacements(LAYOUT, { fields });
    // The opening: from post to post, by 6 m of the track either side of the wire.
    const corner = (s, off) => { const p = f.pointAt(s); return [p.x - f.dir.z * off, p.z + f.dir.x * off]; };
    const [a, b] = [f.gap.at - f.gap.half, f.gap.at + f.gap.half];
    const opening = [corner(a, -6), corner(b, -6), corner(b, 6), corner(a, 6)];
    const near = things.filter((t) => overlapDepth(t.corners, opening) > 1e-6).map((t) => t.name);
    expect(near.filter((n) => !/^the electric fence on the hill$|^a stake at the electric fence's gap$/.test(n))).toEqual([]);
    expect(near.filter((n) => n.startsWith('a stake'))).toHaveLength(2);
    for (const g of climbGates(LAYOUT.hill.climb)) for (const side of [-1, 1]) {
      const c = climbMarker(g, side);
      expect(Math.hypot(c.x - f.pointAt(f.gap.at).x, c.z - f.pointAt(f.gap.at).z)).toBeGreaterThan(20);
    }
  });

  it('leaves a run of wire from the stream to its first post that stands on dry ground and follows it', () => {
    const [[a, b]] = f.spans();
    expect([a, b]).toEqual([0, 10]);
    const up = (s) => { const p = f.pointAt(s); return heights.heightAt(p.x, p.z); };
    for (let s = a; s <= b; s += 0.25) {
      const p = f.pointAt(s);
      expect(fields.hill.waterAt(p.x, p.z), `${s}`).toBe(0);
      expect(Math.abs(up(s + 0.5) - up(s)) / 0.5, `${s}`).toBeLessThan(0.5); // no step or bank under it
    }
  });

  it('is where a girl riding to the climb goes through, wherever she sets out from, clear of its posts', () => {
    const gates = climbGates(LAYOUT.hill.climb);
    for (const at of [[330, 300], [100, 480], [199.6, 470], [500, 600], [150, 600], [150, 780], [300, 640]]) {
      const [x, z] = fromPlan(at);
      const quad = { position: { x, z } };
      const sent = [];
      // What the host asks for before it starts, all but what this run reads left empty.
      const idle = Object.fromEntries(['records', 'challenges', 'challengeParams', 'coldRun', 'ranToday', 'lineUpBays', 'jobBoardView', 'pitClimb', 'coneCourse', 'coneField', 'coneGates', 'coneKnocking', 'drag', 'fallingOut', 'daylight', 'ownership', 'asking', 'hud', 'achievements', 'askGirls', 'askedGirls', 'askedOptions'].map((k) => [k, {}]));
      const host = new TimedRunsHost({
        ...idle,
        companions: [{ character: { id: 'jess' }, params: { driveConfidence: 0.5 }, voice: { say: () => {} } }], girlUnits: [{ id: 'q', quad }], climbGates: gates,
        hillClimb: { p: DEFAULT_CLIMB_PARAMS }, race: { p: { keepRidingChance: 0 } }, world: { layout: LAYOUT, fields }, sendToDrive: (c, q, plan) => sent.push(plan),
      }, 1);
      host.startHillClimb({ girl: 'jess', pick: 'q' });
      const route = [quad.position, ...sent[0].race.route];
      for (const [i, q] of route.slice(1).entries()) {
        const p = route[i];
        const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.2);
        for (let k = 0; k <= n; k++) expect(f.near(p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n, 1.3), `from ${at}, leg ${i}`).toBe(false); // half a quad and the jolt's reach
      }
    }
  });

  it('leaves alone a way that misses the wire or goes well inside the gap', () => {
    const at = (s, off) => { const p = f.pointAt(s); return { x: p.x - f.dir.z * off, z: p.z + f.dir.x * off }; };
    for (const way of [[at(50, 5), at(200, 20)], [at(f.gap.at - 2, -30), at(f.gap.at + 2, 30)], [at(f.length + 5, -4), at(f.length + 5, 4)]]) expect(f.wayThrough(way)).toEqual(way);
    const round = f.wayThrough([at(100, -5), at(100, 5)]);
    expect(round).toHaveLength(4);
    expect(round.slice(1, 3).map((p) => f.along(p.x, p.z).s)).toEqual([f.gap.at, f.gap.at].map((s) => expect.closeTo(s, 6)));
    expect(round.map((p) => Math.sign(f.along(p.x, p.z).off))).toEqual([-1, -1, 1, 1]);
  });
});

describe('any way a girl drives', () => {
  const f = createElectricFence(LAYOUT);
  const fields = createFields(LAYOUT);
  const world = { fields, layout: LAYOUT };
  // Places each side of the fence, over the whole of its length and past both its ends, and one from each of the farm's other ends.
  const at = (s, off) => { const p = f.pointAt(s); return { x: p.x - f.dir.z * off, z: p.z + f.dir.x * off }; };
  const places = [-2, 4, 12, 18, 30, 60, 120, 200, f.length - 3].flatMap((s) => [-60, -12, -2, 2, 12, 60].map((off) => at(s, off))).filter((p) => fields.hill.inPasture(p.x, p.z));
  const away = [[330, 300], [199.6, 470]].map(([x, z]) => { const [px, pz] = fromPlan([x, z]); return { x: px, z: pz }; });

  it('keeps 1.3 m from every strand that is up, from anywhere on the hill to anywhere else, and is what it was where it never meets the wire', () => {
    expect(places.length).toBeGreaterThan(30);
    let round = 0;
    let same = 0;
    for (const from of [...places, ...away]) {
      for (const to of places) {
        if (from === to) continue;
        const plain = [from, ...fields.route(from, to).map((p) => ({ x: p.x, z: p.z }))];
        const way = [from, ...driveRoute(world, from, to)];
        expect(way.at(-1)).toEqual(to);
        const crosses = plain.slice(1).some((p, i) => f.along(p.x, p.z).off * f.along(plain[i].x, plain[i].z).off < 0);
        if (!crosses) {
          expect(way).toEqual(plain);
          same++;
        } else if (way.length > plain.length) round++;
        let near = null;
        for (const [i, q] of way.slice(1).entries()) {
          const p = way[i];
          const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.25);
          for (let k = 0; k <= n && !near; k++) if (f.near(p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n, 1.3)) near = { from: f.along(from.x, from.z), to: f.along(to.x, to.z), leg: i };
        }
        expect(near).toBeNull();
      }
    }
    expect(round).toBeGreaterThan(200);
    expect(same).toBeGreaterThan(200);
  });

  it('is round by the gap when she follows somebody over, a step at a time, and out the other side without turning back', () => {
    for (const from of places) {
      for (const to of places.filter((_, i) => i % 5 === 0)) {
        const pos = { ...from };
        let steps = 0;
        while (Math.hypot(pos.x - to.x, pos.z - to.z) > 0.6) {
          const next = driveNext(LAYOUT, pos, to);
          const d = Math.hypot(next.x - pos.x, next.z - pos.z);
          pos.x += ((next.x - pos.x) / d) * Math.min(0.5, d);
          pos.z += ((next.z - pos.z) / d) * Math.min(0.5, d);
          if (f.near(pos.x, pos.z, 1.3)) throw new Error(`by the wire at ${JSON.stringify(f.along(pos.x, pos.z))}`);
          if (++steps > 2500) throw new Error(`never there: ${JSON.stringify([f.along(from.x, from.z), f.along(to.x, to.z)])}`);
        }
      }
    }
  });

  it('never has a leg of a loop of her own through the wire', () => {
    expect(crossesWire(LAYOUT, at(60, -12), at(60, 12))).toBe(true);
    expect(crossesWire(LAYOUT, at(60, 2), at(120, 12))).toBe(false);
    expect(crossesWire(LAYOUT, at(f.gap.at, -4), at(f.gap.at, 4))).toBe(false);
    expect(crossesWire({}, at(60, -12), at(60, 12))).toBe(false);
    expect(readSource('src/npc/companionDriving.ts')).toMatch(/driveClear\(a, b\) \{[^}]*crossesWire\(this\.world\.layout, a, b\)/);
  });

  it('is asked for by her outings, her parking and her runs wherever they go by the gateways', () => {
    for (const file of ['src/npc/companionDriving.ts', 'src/npc/timedRunsHost.ts']) {
      const asked = readSource(file).match(/fields\.route\(/g) ?? [];
      expect(asked.length, file).toBe(file.endsWith('timedRunsHost.ts') ? 1 : 0); // the hill climb's, which goes in by the ford first and then by the gap itself
    }
  });
});

describe('the girls and the fence', () => {
  it('a zap is a noticed kind that makes a girl flinch', () => {
    expect(NOTICE_KINDS.zap).toBeTruthy();
    expect(NOTICE_REACTIONS.zap.reaction).toBe('flinch');
  });

  it('each girl has the same fence lines, in British English without dashes', () => {
    expect(Object.keys(JESS_FENCE_LINES).sort()).toEqual(Object.keys(AMY_FENCE_LINES).sort());
    for (const l of [...Object.values(JESS_FENCE_LINES), ...Object.values(AMY_FENCE_LINES).map((x) => x.lines)].flat()) expect(l).not.toMatch(/—|–/);
  });
});

describe('the jolt through a quad', () => {
  it('shakes the body and the camera', () => {
    const v = new VibrationModel(undefined, { random: stream(1, 'test') });
    v.zap(5);
    expect(Math.abs(v.osc.heave.v)).toBeGreaterThan(0);
    expect(Math.abs(v.osc.camRoll.v)).toBeGreaterThan(0);
  });
});
