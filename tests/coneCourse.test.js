import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { buildConeCourse, courseSignSpots } from '../src/world/startLine.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { climbRoute, crossesGate } from '../src/npc/hillClimb.ts';
import {
  ConeCourse, ConeField, CourseRun, coneGates, coneSpots, courseMarks, courseOrder, courseRules, describeYourRun, knockRoute, missedLine, DEFAULT_CONE_PARAMS as P, CONE_PARAM_RANGES,
} from '../src/npc/coneCourse.ts';
import { AMY_CONE_LINES, JESS_CONE_LINES, CONE_LINE_KEYS } from '../src/npc/coneCourseLines.ts';
import { RECORD_KINDS } from '../src/world/records.ts';
import { OFFER_KINDS } from '../src/npc/chooser.ts';

const course = { x: 0, z: 0, yaw: 0, lead: 5, gates: 4, spacing: 4, swing: 2, gateHalf: 1.5, tail: 5 };
const gates = coneGates(course);

/** Rides the weaving line through every gate, at `speed`, returning the events from the run. */
function ride(run, points, speed = 5, dt = 0.1) {
  const out = [];
  let [x, z] = points[0];
  run.update(dt, { x, z });
  for (const [px, pz] of points.slice(1)) {
    const d = Math.hypot(px - x, pz - z);
    const n = Math.max(1, Math.ceil(d / (speed * dt)));
    for (let i = 1; i <= n; i++) {
      const e = run.update(dt, { x: x + ((px - x) * i) / n, z: z + ((pz - z) * i) / n });
      if (e) out.push(e);
    }
    [x, z] = [px, pz];
  }
  return out;
}
const weave = [[0, -3], ...gates.map((g) => [g.x, g.z]), [0, 25]];

describe('the cone course gates', () => {
  it('every tunable has a range', () => {
    expect(Object.keys(CONE_PARAM_RANGES).sort()).toEqual(Object.keys(P).sort());
  });

  it('start, the slalom gates swinging either side in turn, and the finish', () => {
    expect(gates).toHaveLength(course.gates + 2);
    expect(gates.slice(1, -1).map((g) => Math.sign(g.x))).toEqual([1, -1, 1, -1]);
    expect(gates[0].z).toBe(0);
    expect(gates.at(-1).z).toBe(course.lead + 3 * course.spacing + course.tail);
  });

  it('a cone either side of each gap, and two pairs at the start and the finish', () => {
    const spots = coneSpots(gates);
    expect(spots).toHaveLength(4 * 2 + 2 * 4);
    for (const s of spots.filter((o) => o.gate === 2)) expect(Math.hypot(s.x - gates[2].x, s.z - gates[2].z)).toBeCloseTo(gates[2].half + 0.5);
  });

  it('a step through a gap counts, one through a cone does not', () => {
    const g = gates[1];
    expect(crossesGate(g, { x: g.x, z: g.z - 1 }, { x: g.x, z: g.z + 1 })).toBe(true);
    expect(crossesGate(g, { x: g.x + 2, z: g.z - 1 }, { x: g.x + 2, z: g.z + 1 })).toBe(false);
  });
});

describe('a run with penalties', () => {
  it('times the weave from the start to the finish', () => {
    const run = new CourseRun(gates, P);
    const types = ride(run, weave).map((e) => e);
    expect(types.filter((e) => e === 'gate')).toHaveLength(gates.length - 2);
    expect(types.at(-1)).toBe('finish');
    expect(run.result()).toBeCloseTo(run.time);
  });

  it('adds two seconds for each cone knocked, only while the clock runs', () => {
    const run = new CourseRun(gates, P);
    run.hit(); // before the start: nothing
    ride(run, weave.slice(0, 3));
    run.hit();
    run.hit();
    expect(run.cones).toBe(2);
    expect(run.result()).toBeCloseTo(run.time + 2 * P.conePenalty);
  });

  it('a gate skipped costs a penalty and the run goes on', () => {
    const run = new CourseRun(gates, P);
    const skipping = weave.filter((_, i) => i !== 2); // through every gate but the first slalom gate
    const events = ride(run, skipping);
    expect(events.at(-1)).toBe('finish');
    expect(run.misses).toBe(1);
    expect(run.result()).toBeCloseTo(run.time + P.missPenalty);
  });

  it('is out when it takes too long', () => {
    const run = new CourseRun(gates, { ...P, timeout: 5 });
    ride(run, weave.slice(0, 2));
    let e = null;
    for (let i = 0; i < 80 && !e; i++) e = run.update(0.1, { x: 0, z: 1 });
    expect(e).toBe('out');
  });
});

describe('riding it in order (#831)', () => {
  it('a gate ridden out of order is a miss, and in order is not', () => {
    const inOrder = new CourseRun(gates, P);
    expect(ride(inOrder, weave).at(-1)).toBe('finish');
    expect(inOrder.misses).toBe(0);
    expect(inOrder.missed).toEqual([]);
    // Through the start, then gate 2 before gate 1, back round through gate 1 and on to the finish.
    const at = (i) => [gates[i].x, gates[i].z];
    const outOfOrder = new CourseRun(gates, P);
    const events = ride(outOfOrder, [[0, -3], at(0), at(2), [gates[1].x, gates[1].z - 2], at(1), at(3), at(4), at(5), [0, 25]]);
    expect(events.at(-1)).toBe('finish');
    expect(outOfOrder.misses).toBe(1);
    expect(outOfOrder.missed).toEqual([1]);
    expect(outOfOrder.result()).toBeCloseTo(outOfOrder.time + P.missPenalty);
    expect(missedLine(outOfOrder.missed)).toBe('Gate 1 missed');
    expect(missedLine([2, 3])).toBe('Gates 2 and 3 missed');
  });

  it('says the order and your run\'s clock for the panel and the console', () => {
    const c = new ConeCourse(gates, { ...P }, () => 0);
    expect(courseOrder(gates)).toBe('START, 1, 2, 3, 4, FINISH');
    expect(describeYourRun(c.runs.you, c.youArmed)).toBe('not asked for');
    c.arm();
    expect(courseOrder(gates, c.runs.you)).toBe('START, 1, 2, 3, 4, FINISH; next: START');
    expect(describeYourRun(c.runs.you, c.youArmed)).toBe('asked for: the clock runs when you ride through the START cones');
    const run = c.runs.you;
    run.begin();
    run.time = 12.34;
    run.hit();
    expect(courseOrder(gates, run)).toBe('START, 1, 2, 3, 4, FINISH; next: 1');
    expect(describeYourRun(run, true)).toBe('running: 12.3 s, 1 cone down, 0 gates missed, 14.3 s with them');
  });

  it('the run you ask for starts at the start cones, counts a knocked cone and ends at the finish', () => {
    const c = new ConeCourse(gates, { ...P }, () => 0);
    const events = [];
    let last = [0, -6];
    const rideTo = ([x, z]) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x - last[0], z - last[1]) / 0.5));
      for (let i = 1; i <= n; i++) {
        const p = { x: last[0] + ((x - last[0]) * i) / n, z: last[1] + ((z - last[1]) * i) / n, riding: true, running: true };
        events.push(...c.update(0.1, { at: { you: p } }));
      }
      last = [x, z];
    };
    rideTo([0, -3]);
    expect(c.runs.you).toBeUndefined(); // riding about without asking times nothing
    expect(courseMarks(c.runs.you)).toBeNull();
    c.arm();
    expect(courseMarks(c.runs.you)).toEqual({ next: 0, done: [] }); // the start cones are marked before the clock runs
    rideTo([0, -0.5]);
    expect(c.runs.you.state).toBe('waiting');
    expect(events).toEqual([]);
    rideTo([0, 0.5]);
    expect(events.map((e) => e.type)).toEqual(['start']);
    expect(courseMarks(c.runs.you)).toEqual({ next: 1, done: [] });
    // Square through each gate, the way it faces: from a metre short of it to a metre past.
    const through = (g) => [[g.x - g.tx, g.z - g.tz], [g.x + g.tx, g.z + g.tz]].forEach(rideTo);
    through(gates[1]);
    c.hit('you');
    expect(courseMarks(c.runs.you)).toEqual({ next: 2, done: [1] });
    gates.slice(2).forEach(through);
    const finish = events.at(-1);
    expect(finish).toMatchObject({ type: 'finish', id: 'you', cones: 1, misses: 0 });
    expect(finish.time).toBeCloseTo(c.runs.you.time + P.conePenalty);
    expect(courseMarks(c.runs.you)).toBeNull();
  });
});

describe('the cones falling over', () => {
  const field = () => new ConeField([{ x: 0, z: 0 }, { x: 5, z: 0 }], P);

  it('a quad going through one sends it over away from itself', () => {
    const f = field();
    const hits = f.hit([{ id: 'you', x: 0, z: -0.5, speed: 4 }]);
    expect(hits).toEqual([{ index: 0, id: 'you' }]);
    expect(f.cones[0]).toMatchObject({ down: true });
    expect(f.cones[0].dz).toBeGreaterThan(0.9);
    expect(f.downCount).toBe(1);
  });

  it('only a thing that is moving knocks one, and only one near enough', () => {
    const f = field();
    expect(f.hit([{ id: 'you', x: 0, z: -0.5, speed: 0.1 }])).toEqual([]);
    expect(f.hit([{ id: 'you', x: 0, z: -2, speed: 5 }])).toEqual([]);
    expect(f.hit([{ id: 'amy', x: 5.3, z: 0, speed: 1.4, foot: true }])).toEqual([{ index: 1, id: 'amy' }]);
  });

  it('a cone that is already down is not knocked again', () => {
    const f = field();
    f.hit([{ id: 'you', x: 0, z: -0.5, speed: 4 }]);
    expect(f.hit([{ id: 'amy', x: 0, z: -0.5, speed: 4 }])).toEqual([]);
  });

  it('falls over a third of a second, and Amy stands them up after the tidy delay', () => {
    const f = field();
    f.hit([{ id: 'you', x: 0, z: 0, speed: 4 }]);
    f.update(0.2);
    expect(f.cones[0].fall).toBeCloseTo(0.6);
    f.tidySoon(5);
    expect(f.update(4)).toBe(false);
    expect(f.downCount).toBe(1);
    expect(f.update(1.5)).toBe(true);
    expect(f.downCount).toBe(0);
    f.update(1);
    expect(f.cones[0].fall).toBe(0);
  });

  it('has nothing to tidy if none are down', () => {
    const f = field();
    f.tidySoon(1);
    expect(f.update(2)).toBe(false);
  });
});

describe('the girls on the course', () => {
  const girls = [{ id: 'amy', free: true }, { id: 'jess', free: true }];
  const ctx = { girls, options: { amy: ['farm300'], jess: ['bruin'] }, claims: {}, busy: false, dark: false };
  const ready = () => {
    const c = new ConeCourse(gates, { ...P }, () => 0);
    c.update(P.startAfter + 1, { at: {} });
    return c;
  };

  it('is an offer of its own kind, which the chooser knows', () => {
    const c = ready();
    const offers = c.offers(ctx);
    expect(offers.map((o) => o.key)).toEqual(['cones', 'cones']);
    expect(OFFER_KINDS.cones).toBeTruthy();
    expect(c.take(offers[0]).type).toBe('cones');
  });

  it('times a girl with the penalties, and counts the cones she knocks', () => {
    const c = ready();
    const f = c.take(c.offers(ctx)[1]);
    c.grid(f.girl);
    c.update(P.leaveAfter + 0.1, { at: {} });
    const at = (x, z) => ({ at: { [f.girl]: { x, z, riding: true, running: true } } });
    c.update(0.1, at(0, -2));
    c.update(0.1, at(0, 0.5));
    c.hit(f.girl);
    c.hit(f.girl);
    let finish = null;
    for (const [x, z] of weave.slice(2)) finish = c.update(0.5, at(x, z)).find((o) => o.type === 'finish') ?? finish;
    expect(finish.cones).toBe(2);
    expect(finish.time).toBeGreaterThan(2 * P.conePenalty);
  });

  it('Jess sometimes means to knock them, and Amy never does', () => {
    expect(new ConeCourse(gates, { ...P, jessKnockChance: 1 }, () => 0).knocksOnPurpose('jess')).toBe(true);
    expect(new ConeCourse(gates, { ...P, jessKnockChance: 0 }, () => 0).knocksOnPurpose('jess')).toBe(false);
    expect(new ConeCourse(gates, { ...P, jessKnockChance: 1 }, () => 0).knocksOnPurpose('amy')).toBe(false);
  });

  it('her knocking route still goes through every gate', () => {
    const route = climbRoute(gates, P, 5);
    const aimed = knockRoute(gates, route);
    expect(aimed).toHaveLength(route.length);
    for (let i = 2; i < route.length - 1; i++) {
      const g = gates[i - 2];
      const along = (aimed[i].x - g.x) * -g.tz + (aimed[i].z - g.z) * g.tx;
      expect(Math.abs(along), `gate ${i - 2}`).toBeLessThanOrEqual(g.half);
    }
    // The start and the finish stay in the middle; the slalom gates move to an edge.
    expect(aimed[2]).toEqual(route[2]);
    expect(Math.hypot(aimed[3].x - route[3].x, aimed[3].z - route[3].z)).toBeGreaterThan(1);
  });
});

describe('the real course', () => {
  const real = coneGates(LAYOUT.coneCourse);
  const track = new Track(LAYOUT.trackPoints);
  const heights = createTerrainHeight(LAYOUT, track);


  it('keeps clear of the drag strip and the jump', () => {
    const s = LAYOUT.dragStrip;
    for (const g of real) {
      const dx = g.x - s.x;
      const dz = g.z - s.z;
      const along = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
      const across = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw);
      expect(along < -8 || along > s.length + s.runOff + 4 || Math.abs(across) > s.width / 2 + 8).toBe(true);
      expect(Math.hypot(g.x - LAYOUT.jumpRamp.x, g.z - LAYOUT.jumpRamp.z)).toBeGreaterThan(25);
    }
  });
});

describe('the course marked out (#831)', () => {
  const real = coneGates(LAYOUT.coneCourse);
  const spots = coneSpots(real);
  const build = () => buildConeCourse(new THREE.Group(), () => 0, spots, { gates: real, rules: courseRules(real, P) });

  it('green START cones at the start and blue FINISH cones at the finish, orange between, the words turned to the rider', () => {
    const view = build();
    const kinds = view.cones.map((p) => p.children[0].userData.kind);
    expect(kinds.filter((k) => k === 'start')).toHaveLength(4);
    expect(kinds.filter((k) => k === 'finish')).toHaveLength(4);
    expect(kinds.filter((k) => k === 'orange')).toHaveLength(2 * (real.length - 2));
    spots.forEach((s, i) => expect(kinds[i], `cone ${i}`).toBe(s.gate === 0 ? 'start' : s.gate === real.length - 1 ? 'finish' : 'orange'));
    const s = real[0];
    expect(view.cones[0].children[0].rotation.y).toBeCloseTo(Math.atan2(s.tx, s.tz) + Math.PI / 2);
  });

  it('a numbered plate by each slalom gate\'s outer cone, facing you and clear of the line you ride, and the board before the start on your left', () => {
    const { plates, board } = courseSignSpots(real);
    expect(plates.map((p) => p.n)).toEqual([1, 2, 3, 4, 5, 6]);
    const line = (p, a, b) => { // how far p is from the straight between gate middles a and b
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / len ** 2));
      return Math.hypot(p.x - a.x - t * (b.x - a.x), p.z - a.z - t * (b.z - a.z));
    };
    const across = (p) => Math.abs(p.x - LAYOUT.coneCourse.x); // the course runs along z
    for (const p of plates) {
      const g = real[p.n];
      const out = (p.x - g.x) * g.tz + (p.z - g.z) * -g.tx; // across the gate, + to the rider's left
      expect(Math.abs(out), `plate ${p.n}`).toBeGreaterThan(g.half + 0.5); // outside its cone
      expect(Math.abs(out), `plate ${p.n}`).toBeLessThan(g.half + 1.5);
      expect(across(p), `plate ${p.n} on the outside of the weave`).toBeGreaterThan(across(g));
      expect(Math.sin(p.yaw)).toBeCloseTo(-g.tx); // its face back down the way you come
      expect(Math.cos(p.yaw)).toBeCloseTo(-g.tz);
      for (const c of spots) expect(Math.hypot(c.x - p.x, c.z - p.z), `plate ${p.n} by a cone`).toBeGreaterThan(0.4);
      for (let i = 0; i + 1 < real.length; i++) expect(line(p, real[i], real[i + 1]), `plate ${p.n} by the line from gate ${i}`).toBeGreaterThan(1.5);
    }
    const s = real[0];
    const along = (board.x - s.x) * s.tx + (board.z - s.z) * s.tz;
    expect(along).toBeLessThan(-3); // before the start
    expect((board.x - s.x) * s.tz + (board.z - s.z) * -s.tx).toBeGreaterThan(3); // on your left
    for (const pt of climbRoute(real, P, 5).slice(0, 3)) expect(Math.hypot(pt.x - board.x, pt.z - board.z), 'clear of where the girls wait').toBeGreaterThan(3);
    expect(courseRules(real, P)).toEqual(['Amy\'s course', 'START, gates 1 to 6 in order, FINISH', 'Cone down 2 s, gate missed 5 s']);
  });

  it('puts the slalom poles in the next gate\'s cones, turns the gates done pale, and takes it all back when the run ends', () => {
    const view = build();
    const body = (i) => view.cones[i].children[0].children[0];
    const poles = () => view.group.getObjectsByProperty('name', 'slalomPole');
    const bright = body(spots.findIndex((s) => s.gate === 1)).material;
    expect(poles().every((p) => !p.visible)).toBe(true);
    view.markGates({ next: 3, done: [1, 2] });
    const shown = poles().filter((p) => p.visible);
    expect(shown).toHaveLength(2);
    expect(shown.map((p) => spots[view.cones.indexOf(p.parent)].gate)).toEqual([3, 3]);
    spots.forEach((s, i) => {
      if (s.gate >= 1 && s.gate <= real.length - 2) expect(body(i).material === bright, `cone ${i} of gate ${s.gate}`).toBe(s.gate > 2);
    });
    view.markGates(null);
    expect(poles().every((p) => !p.visible)).toBe(true);
    spots.forEach((s, i) => { if (s.gate >= 1 && s.gate <= real.length - 2) expect(body(i).material).toBe(bright); });
  });

  it('while you wait, the poles stand in the START pair you ride out through, not in #738\'s faded cone', () => {
    const view = build();
    view.markGates({ next: 0, done: [] });
    const held = view.group.getObjectsByProperty('name', 'slalomPole').filter((p) => p.visible).map((p) => view.cones.indexOf(p.parent));
    expect(held).toHaveLength(2);
    expect(held).not.toContain(2); // the faded one
    const s = real[0];
    for (const i of held) expect((spots[i].x - s.x) * s.tx + (spots[i].z - s.z) * s.tz, `cone ${i}`).toBeGreaterThan(0); // the far pair
  });

  it('no two faces fight on the plates, the board or a pole in its cone', () => {
    const view = build();
    view.markGates({ next: 3, done: [1, 2] }); // the poles shown, in their cones
    const fights = coplanarOverlaps(view.group, { gap: 0.001, minArea: 2e-5, textured: true }).map((f) => `${f.a} / ${f.b} at ${f.at.map((v) => v.toFixed(3))}`);
    expect(fights).toEqual([]);
  });
});

describe('cone course lines and records', () => {
  it('every key has lines for both girls, without dashes', () => {
    for (const k of CONE_LINE_KEYS) {
      expect(AMY_CONE_LINES[k].lines.length, k).toBeGreaterThan(0);
      expect(JESS_CONE_LINES[k].length, k).toBeGreaterThan(0);
      for (const l of [...AMY_CONE_LINES[k].lines, ...JESS_CONE_LINES[k]]) expect(l, l).not.toMatch(/—|–/);
    }
  });

  it('the board keeps the score, lower being better', () => {
    expect(RECORD_KINDS.cones.better).toBe('lower');
  });
});
