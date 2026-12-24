import { describe, it, expect } from 'vitest';
import { FarmAnimals, DEFAULT_ANIMAL_PARAMS, ANIMAL_PARAM_RANGES, HEN_COUNT, distanceToRect, nearestEdge, crowdSlots, turnToward, troughSpot, troughEatSpot } from '../src/world/farmAnimals.ts';
import { henKeepOut } from '../src/world/runGround.ts';
import { FARM_JOBS, JobBoard, availableJobs, feedWanted, DEFAULT_JOB_BOARD_PARAMS, JOB_BOARD_PARAM_RANGES } from '../src/world/farmJobs.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { spawnKeepOut } from '../src/world/spawns.ts';
import { createRandom } from '../src/core/random.ts';
import { AMY_FARM_JOB_LINES, JESS_FARM_JOB_LINES } from '../src/npc/farmJobLines.ts';

const pen = { minX: 0, maxX: 7, minZ: 0, maxZ: 7 };
const sty = { minX: 10, maxX: 15, minZ: 0, maxZ: 5 };
const make = (params = {}, seed = 3, henKeepOut = []) =>
  new FarmAnimals({ pen, sty, random: createRandom(seed), pigRandom: createRandom(seed + 1000), henKeepOut, params: { ...DEFAULT_ANIMAL_PARAMS, ...params } });
const run = (a, seconds, ctx = {}, dt = 0.1) => {
  const events = [];
  for (let t = 0; t < seconds; t += dt) events.push(...a.update(dt, ctx));
  return events;
};
const quad = (x, z, extra = {}) => ({ x, z, running: true, speed: 0, ...extra });

describe('the animals', () => {
  it('every tunable has a range', () => {
    expect(Object.keys(ANIMAL_PARAM_RANGES).sort()).toEqual(Object.keys(DEFAULT_ANIMAL_PARAMS).sort());
  });

  it('has four hens and a pig, all inside their own fences to begin with', () => {
    const a = make();
    expect(a.hens).toHaveLength(HEN_COUNT);
    for (const h of a.hens) expect(distanceToRect(pen, h.x, h.z)).toBe(0);
    expect(distanceToRect(sty, a.pig.x, a.pig.z)).toBe(0);
  });

  it('gets hungrier over the day and is not hungry at the start', () => {
    const a = make({ hungerSeconds: 100, startHunger: 0.2, hungryAt: 0.6 });
    expect(a.hungry('hens')).toBe(false);
    run(a, 50);
    expect(a.hunger.pig).toBeCloseTo(0.7, 1);
    expect(a.hungry('pig')).toBe(true);
    run(a, 200);
    expect(a.hunger.hens).toBe(1);
  });

  it('keeps hens in the run and the pig in the sty however they are scared', () => {
    const a = make();
    const ctx = { threats: [quad(3, 3), quad(-1, 3), quad(8, 8, { speed: 5 })], you: { x: -4, z: 3 } };
    for (let i = 0; i < 400; i++) {
      a.update(0.1, ctx);
      for (const h of a.hens) expect(distanceToRect(pen, h.x, h.z)).toBe(0);
      expect(distanceToRect(sty, a.pig.x, a.pig.z)).toBe(0);
    }
  });
});

describe('a quad left running near the hens', () => {
  it('scatters them, once, with a scatter event', () => {
    const a = make();
    const events = run(a, 2, { threats: [quad(9, 3.5)] });
    expect(a.hens.every((h) => h.mode === 'run')).toBe(true);
    expect(events.filter((e) => e.type === 'scatter')).toHaveLength(1);
  });

  it('runs them away from it', () => {
    const a = make();
    for (const h of a.hens) Object.assign(h, { x: 3.5, z: 3.5 });
    run(a, 0.5, { threats: [quad(12, 3.5)] });
    expect(a.hens.every((h) => h.x < 3.5)).toBe(true);
  });

  it('does not bother them when it is switched off and still, or far away', () => {
    const a = make();
    expect(run(a, 3, { threats: [quad(9, 3.5, { running: false })] }).some((e) => e.type === 'scatter')).toBe(false);
    expect(run(a, 3, { threats: [quad(60, 3.5)] }).some((e) => e.type === 'scatter')).toBe(false);
    expect(a.hens.some((h) => h.mode === 'run')).toBe(false);
  });

  it('is noticed from further off the faster it goes', () => {
    const slow = make();
    const fast = make();
    run(slow, 1, { threats: [quad(17, 3.5, { speed: 0.2 })] });
    run(fast, 1, { threats: [quad(17, 3.5, { speed: 8 })] });
    expect(slow.hens.some((h) => h.mode === 'run')).toBe(false);
    expect(fast.hens.every((h) => h.mode === 'run')).toBe(true);
  });

  it('settles again a few seconds after it has gone', () => {
    const a = make();
    run(a, 1, { threats: [quad(9, 3.5)] });
    run(a, DEFAULT_ANIMAL_PARAMS.panicSeconds + 1.5, { threats: [] });
    expect(a.hens.some((h) => h.mode === 'run')).toBe(false);
  });

  it('does not frighten the pig into squealing: she only grunts', () => {
    const a = make({ startHunger: 0 });
    const events = run(a, 120, { threats: [quad(12, 2)], near: true });
    expect(events.some((e) => e.type === 'squeal')).toBe(false);
    expect(events.some((e) => e.type === 'grunt')).toBe(true);
  });
});

describe('hungry animals', () => {
  it('crowd the fence nearest you', () => {
    const a = make({ startHunger: 1 });
    run(a, 25, { you: { x: -3, z: 3.5 } });
    const mean = a.hens.reduce((s, h) => s + h.x, 0) / HEN_COUNT;
    expect(mean).toBeLessThan(1.5);
    const p = nearestEdge(pen, -3, 3.5);
    expect(a.hens.every((h) => Math.hypot(h.x - p.x, h.z - p.z) < 3)).toBe(true);
  });

  it('do not crowd you from across the farm', () => {
    const a = make({ startHunger: 1 });
    run(a, 25, { you: { x: -80, z: 3.5 } });
    expect(a.hens.some((h) => h.mode === 'walk' && h.tx < 1)).toBe(false);
  });

  it('squeal for you when the pig is hungry and you are near, and not when you are far', () => {
    const a = make({ startHunger: 1 });
    expect(run(a, 60, { you: { x: 20, z: 2 }, near: true }).some((e) => e.type === 'squeal')).toBe(true);
    const b = make({ startHunger: 1 });
    expect(run(b, 60, { you: { x: 20, z: 2 }, near: false }).some((e) => e.type === 'squeal')).toBe(false);
  });

  it('are quiet of squeals and grunt instead once fed', () => {
    const a = make({ startHunger: 1, hungerSeconds: 100000 });
    a.hunger.pig = 0;
    const events = run(a, 200, { near: true });
    expect(events.some((e) => e.type === 'squeal')).toBe(false);
    expect(events.some((e) => e.type === 'grunt')).toBe(true);
  });
});

describe('feeding', () => {
  it('works from within reach of the fence, not from across the yard', () => {
    const a = make();
    expect(a.canFeed('hens', -1.5, 3)).toBe(true);
    expect(a.canFeed('hens', 3, 3)).toBe(true);
    expect(a.canFeed('hens', -8, 3)).toBe(false);
    expect(a.canFeed('pig', 7, 2)).toBe(false);
    expect(a.canFeed('pig', 8, 2)).toBe(true);
  });

  it('takes feedSeconds of holding, takes feedUse from the bucket, and feeds them', () => {
    const a = make({ startHunger: 0.8, feedSeconds: 4, feedUse: 0.45 });
    let bucket = 1;
    const events = [];
    for (let t = 0; t < 4.2; t += 0.1) {
      const r = a.feeding('hens', 0.1, bucket);
      bucket -= r.used;
      events.push(...r.events);
    }
    expect(events.filter((e) => e.type === 'fed')).toEqual([{ type: 'fed', which: 'hens' }]);
    expect(bucket).toBeCloseTo(0.55, 2);
    expect(a.hunger.hens).toBe(0);
    expect(a.fed.hens).toBe(true);
    expect(a.fed.pig).toBe(false);
    expect(a.hungry('pig')).toBe(true);
  });

  it('one full bucket does both, and the job counts both', () => {
    const a = make({ startHunger: 0.8 });
    let bucket = 1;
    for (const which of ['hens', 'pig']) for (let t = 0; t < 4.5; t += 0.1) bucket -= a.feeding(which, 0.1, bucket).used;
    expect(a.allFed).toBe(true);
    expect(bucket).toBeCloseTo(0.1, 2);
  });

  it('says so once when the bucket runs out, and goes no further', () => {
    const a = make({ startHunger: 0.8 });
    const first = a.feeding('hens', 0.1, 0);
    expect(first.events).toEqual([{ type: 'empty' }]);
    expect(first.used).toBe(0);
    expect(a.feeding('hens', 0.1, 0).events).toEqual([]);
  });

  it('does not feed ones that have just been fed', () => {
    const a = make({ startHunger: 0.8 });
    for (let t = 0; t < 4.5; t += 0.1) a.feeding('pig', 0.1, 1);
    const again = a.feeding('pig', 0.1, 1);
    expect(again.used).toBe(0);
  });

  it('loses a half-done feed if you let go of the fence', () => {
    const a = make({ startHunger: 0.8 });
    for (let t = 0; t < 2; t += 0.1) {
      a.feeding('hens', 0.1, 1);
      a.update(0.1, {});
    }
    expect(a.progress.hens).toBeGreaterThan(0.3);
    run(a, 5);
    expect(a.progress.hens).toBe(0);
    expect(a.fed.hens).toBe(false);
  });

  it('a fresh day makes them unfed and as hungry as the day starts', () => {
    const a = make({ startHunger: 0.4 });
    for (let t = 0; t < 4.5; t += 0.1) a.feeding('hens', 0.1, 1);
    a.reset();
    expect(a.fed).toEqual({ hens: false, pig: false });
    expect(a.hunger.hens).toBe(0.4);
  });
});

describe('the feeding job', () => {
  it('is one of the farm jobs, needs the animals, and is on offer on this farm', () => {
    expect(FARM_JOBS.feed.needs).toBe('farmAnimals');
    expect(availableJobs(LAYOUT)).toContain('feed');
  });

  it('is dealt on a minority of days (under half), by the chance', () => {
    const p = DEFAULT_JOB_BOARD_PARAMS.feedChance;
    expect(p).toBeLessThan(0.5);
    expect(JOB_BOARD_PARAM_RANGES.feedChance).toBeDefined();
    const r = createRandom(11);
    let days = 0;
    for (let i = 0; i < 2000; i++) if (feedWanted(r, p)) days++;
    expect(days / 2000).toBeGreaterThan(p - 0.05);
    expect(days / 2000).toBeLessThan(p + 0.05);
    expect(feedWanted(() => 0.99, 0)).toBe(false);
    expect(feedWanted(() => 0.0, 1)).toBe(true);
  });

  it('goes on top of the two a day and ticks off when done', () => {
    const board = new JobBoard({ ids: ['muck', 'silage', 'logs'], random: createRandom(5) });
    expect(board.today).toHaveLength(2);
    board.add('feed', FARM_JOBS.feed);
    expect(board.today).toHaveLength(3);
    expect(board.lines().some((l) => l.text === 'Feed the hens and the pig')).toBe(true);
    expect(board.complete('feed')).toBe(true);
    expect(board.complete('feed')).toBe(false);
  });
});

describe('where they live', () => {
  const { pen: P, sty: S, bin, bucket } = LAYOUT.farmAnimals;
  const b = LAYOUT.barn;
  const overlap = (a, c, m = 0) => a.minX - m < c.maxX && a.maxX + m > c.minX && a.minZ - m < c.maxZ && a.maxZ + m > c.minZ;



  it('keeps vehicles from starting in them', () => {
    const what = spawnKeepOut(LAYOUT).map((k) => k.what);
    expect(what).toContain("the hens' run");
    expect(what).toContain("the pig's sty");
  });

  it('is a short walk from the bin to the run and the sty', () => {
    for (const r of [P, S]) expect(distanceToRect(r, bin.x, bin.z)).toBeLessThan(25);
  });
});

describe('the hens in the run for a minute (#1397)', () => {
  // A hen is about 25 cm across the body: two closer than that are on each other. "A moment" is half a second, long enough for a nudge to part
  // two that walk into each other, too short to read as one standing in the other.
  const BODY = 0.25;
  const MOMENT = 0.5;
  const turned = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
  // The minute: wandering on their own, then you at the fence with them hungry, then a quad left running by the run and gone again, at 60 frames a second.
  const minute = (seed, where = { pen, sty, keepOut: [] }) => {
    const P = where.pen;
    const a = new FarmAnimals({
      pen: P, sty: where.sty, random: createRandom(seed), pigRandom: createRandom(seed + 1000), henKeepOut: where.keepOut, params: { ...DEFAULT_ANIMAL_PARAMS, startHunger: 0 },
    });
    const p = a.p;
    const steps = [];
    const dt = 1 / 60;
    let worstTogether = 0;
    let worstTurn = 0;
    let inside = 0;
    const together = new Map();
    for (let t = 0; t < 60; t += dt) {
      if (t > 20 && t < 40) a.hunger.hens = 1;
      else if (t >= 40) a.hunger.hens = 0;
      const ctx = {
        you: t > 20 && t < 40 ? { x: P.minX - 1.5, z: P.minZ + 2 } : { x: P.minX - 40, z: P.minZ },
        threats: t > 44 && t < 47 ? [quad(P.minX + 9, P.minZ + 5)] : [],
      };
      const before = a.hens.map((h) => ({ heading: h.heading, mode: h.mode }));
      a.update(dt, ctx);
      inside += a.hens.filter((h) => where.keepOut.some((r) => h.x > r.minX + 0.01 && h.x < r.maxX - 0.01 && h.z > r.minZ + 0.01 && h.z < r.maxZ - 0.01)).length;
      a.hens.forEach((h, i) => {
        const run = h.mode === 'run' || before[i].mode === 'run';
        const limit = run ? p.henTurnRun : p.henTurn;
        const rate = turned(before[i].heading, h.heading) / dt;
        worstTurn = Math.max(worstTurn, rate / limit);
        if (!(rate <= limit + 1e-6)) steps.push(`t ${t.toFixed(2)} hen ${i} ${h.mode} turned ${rate.toFixed(1)} rad/s, limit ${limit}`);
      });
      for (let i = 0; i < a.hens.length; i++) {
        for (let j = i + 1; j < a.hens.length; j++) {
          const key = `${i}-${j}`;
          const close = Math.hypot(a.hens[i].x - a.hens[j].x, a.hens[i].z - a.hens[j].z) < BODY;
          const held = close ? (together.get(key) ?? 0) + dt : 0;
          together.set(key, held);
          worstTogether = Math.max(worstTogether, held);
        }
      }
    }
    return { worstTogether, worstTurn, steps, inside };
  };

  for (const seed of [3, 41, 977]) {
    it(`seed ${seed}: no two on each other for more than a moment, and none turning faster than the limit`, () => {
      const { worstTogether, worstTurn, steps } = minute(seed);
      expect(worstTogether, `two hens closer than ${BODY} m for ${worstTogether.toFixed(2)} s`).toBeLessThanOrEqual(MOMENT);
      expect(steps.slice(0, 5), `turned up to ${worstTurn.toFixed(1)} times the limit, ${steps.length} frames over it`).toEqual([]);
    });
  }

  it('in the farm\'s own run, round its house, ramp, feeder and drinker, the same holds and none walks through them', () => {
    const { pen: P, sty: S } = LAYOUT.farmAnimals;
    for (const seed of [5, 88]) {
      const { worstTogether, steps, inside } = minute(seed, { pen: P, sty: S, keepOut: henKeepOut(P, S) });
      expect(worstTogether).toBeLessThanOrEqual(MOMENT);
      expect(steps.slice(0, 5)).toEqual([]);
      expect(inside, 'hen-frames inside the house, the ramp or a pan').toBe(0);
    }
  });

  it('keeps a hen\'s heading while she pecks: she settles, she doesn\'t twitch round', () => {
    const a = make({}, 7);
    run(a, 5);
    const h = a.hens[0];
    Object.assign(h, { mode: 'peck', timer: 3, heading: 1.234 });
    for (let k = 0; k < 20; k++) a.update(0.1, {});
    expect(h.mode).toBe('peck');
    expect(h.heading).toBe(1.234);
  });

  it('turns a hen on the spot before she sets off, as a hen does, rather than wheeling round a circle', () => {
    const a = make({}, 9);
    const h = a.hens[0];
    Object.assign(h, { x: 3.5, z: 3.5, heading: 0, mode: 'walk', tx: 3.5, tz: 1, timer: 6 }); // her target straight behind her
    a.update(0.1, {});
    expect(Math.hypot(h.x - 3.5, h.z - 3.5)).toBeLessThan(0.01); // she has turned a little and not yet moved
    expect(Math.abs(h.heading)).toBeCloseTo(DEFAULT_ANIMAL_PARAMS.henTurn * 0.1, 5);
  });

  it('crowds hungry hens along the fence nearest you a body\'s width and more apart, out of anything in the run, facing you', () => {
    const { slots, along } = crowdSlots(pen, { x: -3, z: 3.5 }, 4, 0.32, [{ minX: 0, maxX: 1, minZ: 3, maxZ: 3.8 }]);
    expect(slots).toHaveLength(4);
    expect(along).toEqual({ x: 0, z: 1 });
    for (const s of slots) expect(s.x).toBeCloseTo(0.4, 6);
    for (const s of slots) expect(s.z >= 3 && s.z <= 3.8).toBe(false);
    for (let i = 1; i < slots.length; i++) expect(slots[i].z - slots[i - 1].z).toBeGreaterThanOrEqual(0.32);
    const a = make({ startHunger: 1 });
    run(a, 25, { you: { x: -3, z: 3.5 } }, 1 / 30);
    for (const h of a.hens) expect(h.mode).toBe('peck');
    for (const h of a.hens) expect(Math.abs(Math.atan2(Math.sin(h.heading + Math.PI / 2), Math.cos(h.heading + Math.PI / 2)))).toBeLessThan(0.8); // facing -x, toward you
    for (let i = 0; i < HEN_COUNT; i++) for (let j = i + 1; j < HEN_COUNT; j++) expect(Math.hypot(a.hens[i].x - a.hens[j].x, a.hens[i].z - a.hens[j].z)).toBeGreaterThan(0.3);
  });

  it('turns from any heading by the short way round, never more than it is allowed', () => {
    expect(turnToward(3, -3, 0.1)).toBeCloseTo(3.1, 6); // across the back, not the long way through 0
    expect(turnToward(0, 0.05, 0.1)).toBeCloseTo(0.05, 6);
    expect(turnToward(1, -2, 0.5)).toBeCloseTo(0.5, 6);
  });
});

describe('what the girls say', () => {
  it('has lines for starting, finishing and the hens scattering, and has no dashes', () => {
    for (const key of ['feedStart', 'feedDone', 'hensScatter']) {
      const amy = AMY_FARM_JOB_LINES[key].lines;
      const jess = JESS_FARM_JOB_LINES[key];
      expect(amy.length).toBeGreaterThan(1);
      expect(jess.length).toBeGreaterThan(1);
      for (const l of [...amy, ...jess]) {
        expect(l).not.toMatch(/—|–/);
      }
    }
  });
});

describe('a content pig at her fence (#1398)', () => {
  const SOUNDS = new Set(['grunt', 'snort', 'snuffle', 'squeal']);
  const fence = { x: sty.minX - 1, z: 2.5 }; // a metre outside her west fence
  const far = { x: -60, z: 2.5 };
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    it(`seed ${seed}: is heard within 10 s of your coming to her fence, whenever you come`, () => {
      const a = make({ startHunger: 0, hungerSeconds: 1e6 }, seed);
      for (const wait of [0, 17, 41, 6]) {
        run(a, wait, { you: far, near: false });
        const heard = run(a, 10, { you: fence, near: true }).filter((e) => SOUNDS.has(e.type));
        expect(heard.length, `after ${wait} s away`).toBeGreaterThan(0);
        run(a, 5, { you: far, near: false });
      }
    });
  }
});

describe('the pig\'s voices and her look at you (#1398)', () => {
  const fence = { x: sty.minX - 1, z: 2.5 };
  const far = { x: -60, z: 2.5 };
  const content = { startHunger: 0, hungerSeconds: 1e6 };

  it('grunts once as you come to her fence, and looks round at you a while', () => {
    const a = make(content, 5);
    run(a, 3, { you: far });
    a.pig.sound = 99; // nothing on her timer: the grunt is the greeting
    const first = a.update(0.1, { you: fence, near: true });
    expect(first.filter((e) => e.type === 'grunt')).toHaveLength(1);
    expect(a.pig.look).toBeGreaterThan(0);
    const toYou = Math.atan2(fence.x - a.pig.x, fence.z - a.pig.z);
    const off = Math.atan2(Math.sin(toYou - a.pig.heading), Math.cos(toYou - a.pig.heading));
    expect(Math.sign(a.pig.lookYaw)).toBe(Math.sign(off));
    expect(Math.abs(a.pig.lookYaw)).toBeLessThanOrEqual(0.8);
    // staying put does not greet again
    expect(run(a, 2, { you: fence, near: true }).filter((e) => e.type === 'grunt')).toHaveLength(0);
    run(a, a.p.pigLookSeconds, { you: fence, near: true });
    expect(a.pig.look).toBe(0);
    expect(a.pig.lookYaw).toBe(0);
  });

  it('squeals rather than grunts at you when she is hungry', () => {
    const a = make({ startHunger: 1, hungerSeconds: 1e6 }, 5);
    a.pig.sound = 99;
    const first = a.update(0.1, { you: fence, near: true });
    expect(first.filter((e) => e.type === 'grunt')).toHaveLength(0);
  });

  it('snorts and snuffles while she roots and walks, each from where she stands, and not while she lies asleep', () => {
    const a = make(content, 9);
    a.wakePig();
    const rooting = [];
    for (let i = 0; i < 100; i++) {
      a.pig.mode = 'root';
      a.pig.timer = 5;
      for (const e of a.update(0.1, { you: far })) if (e.type === 'snort' || e.type === 'snuffle') rooting.push({ e, x: a.pig.x, z: a.pig.z });
    }
    expect(rooting.length).toBeGreaterThanOrEqual(3);
    expect(new Set(rooting.map((r) => r.e.type))).toEqual(new Set(['snort', 'snuffle']));
    for (const r of rooting) expect([r.e.x, r.e.z]).toEqual([r.x, r.z]);
    let asleep = 0;
    for (let i = 0; i < 300; i++) {
      a.pig.mode = 'rest';
      a.pig.timer = 5;
      asleep += a.update(0.1, { you: far }).filter((e) => e.type === 'snort' || e.type === 'snuffle').length;
    }
    expect(asleep).toBe(0);
  });

  it('draws her snorts from her own stream, so they move none of the hens\' or her own wandering', () => {
    const one = new FarmAnimals({ pen, sty, random: createRandom(4), pigRandom: createRandom(1), params: { ...DEFAULT_ANIMAL_PARAMS, ...content } });
    const two = new FarmAnimals({ pen, sty, random: createRandom(4), pigRandom: createRandom(2), params: { ...DEFAULT_ANIMAL_PARAMS, ...content } });
    run(one, 60, { you: far });
    run(two, 60, { you: far });
    expect(two.hens.map((h) => [h.x, h.z])).toEqual(one.hens.map((h) => [h.x, h.z]));
    expect([two.pig.x, two.pig.z]).toEqual([one.pig.x, one.pig.z]);
  });

  it('wakes from the panel and the console to root about', () => {
    const a = make(content, 2);
    a.pig.mode = 'rest';
    a.wakePig();
    expect(a.pig.mode).toBe('root');
  });
});

describe('the pig\'s trough (#1399)', () => {
  const trough = troughSpot(sty);
  const byTrough = { x: trough.x, z: sty.minZ - 0.5 }; // outside her fence, by the trough
  const alongFence = { x: sty.minX + 0.4, z: sty.minZ - 0.5 }; // at her fence, its far end from the trough

  it('stands inside the sty along its fence, where you can reach it from outside', () => {
    expect(distanceToRect(sty, trough.x, trough.z)).toBe(0);
    expect(trough.z - 0.22 - sty.minZ).toBeLessThan(0.4); // its near rim within 40 cm of the fence line
  });

  it('fails feeding the pig away from the trough and feeds her at it, filling it', () => {
    const a = make({ startHunger: 0.8 });
    expect(a.atTrough(byTrough.x, byTrough.z)).toBe(true);
    expect(a.atTrough(alongFence.x, alongFence.z)).toBe(false);
    expect(a.canFeed('pig', alongFence.x, alongFence.z)).toBe(true); // at her fence, but not by the trough
    for (let t = 0; t < 6; t += 0.1) expect(a.feeding('pig', 0.1, 1, alongFence).used).toBe(0);
    expect(a.fed.pig).toBe(false);
    expect(a.troughFeed).toBe(0);
    const events = [];
    for (let t = 0; t < 4.5; t += 0.1) events.push(...a.feeding('pig', 0.1, 1, byTrough).events);
    expect(events).toContainEqual({ type: 'fed', which: 'pig' });
    expect(a.fed.pig).toBe(true);
    expect(a.troughFeed).toBeCloseTo(1, 2);
  });

  it('feeds the hens over any part of their fence, as before', () => {
    const a = make({ startHunger: 0.8 });
    expect(a.feeding('hens', 0.1, 1, { x: -1.5, z: 3 }).used).toBeGreaterThan(0);
  });

  it('the pig walks to the trough once fed and eats it down, even with you at her fence', () => {
    const a = make({ startHunger: 0.8 });
    for (let t = 0; t < 4.5; t += 0.1) a.feeding('pig', 0.1, 1, byTrough);
    run(a, 15, { you: byTrough, near: true });
    const spot = troughEatSpot(sty);
    expect(a.pig.mode).toBe('eat');
    expect(Math.hypot(a.pig.x - spot.x, a.pig.z - spot.z)).toBeLessThan(0.2);
    expect(a.troughFeed).toBeLessThan(1);
    expect(a.troughFeed).toBeGreaterThan(0.2);
    run(a, 120, { you: byTrough, near: true });
    expect(a.troughFeed).toBe(0);
    expect(a.pig.mode).not.toBe('eat');
  });

  it('a fresh day starts with the trough empty', () => {
    const a = make({ startHunger: 0.8 });
    for (let t = 0; t < 4.5; t += 0.1) a.feeding('pig', 0.1, 1, byTrough);
    a.reset();
    expect(a.troughFeed).toBe(0);
  });
});
