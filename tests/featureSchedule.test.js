import { describe, it, expect } from 'vitest';
import { FeatureSchedule, TIERS } from '../src/core/featureSchedule.ts';

// How often each feature runs (#1892): core/featureSchedule.ts. A frame at 60 a second, and features costing what each is given.

const FRAME = 1 / 60;

/** Runs `frames` frames: plans each, runs what was chosen at `cost(i)` ms, and records when each ran. */
function play(schedule, frames, { slice = 1.5, cost = () => 0.05, dt = FRAME } = {}) {
  const ranAt = schedule.tiers.map(() => []);
  let worst = 0;
  for (let f = 0; f < frames; f++) {
    schedule.plan(dt, slice);
    let spent = 0;
    for (let i = 0; i < schedule.tiers.length; i++) {
      if (schedule.everyFrame(i)) { ranAt[i].push(f * dt); continue; }
      if (!schedule.chosen[i]) continue;
      if (spent >= slice && spent > 0) { schedule.held(i); continue; }
      spent += cost(i);
      schedule.ran(i, cost(i));
      ranAt[i].push(f * dt);
    }
    worst = Math.max(worst, spent);
  }
  return { ranAt, worst };
}

/** The longest gap between one feature's runs, seconds. */
const longestGap = (times) => times.slice(1).reduce((m, t, k) => Math.max(m, t - times[k]), 0);

const tiers = (every, tenth, half) => [...Array(every).fill('every'), ...Array(tenth).fill('tenth'), ...Array(half).fill('half')];

describe('the feature schedule', () => {
  it('runs every feature within twice its tier\'s interval, 166 of them as the game has', () => {
    const s = new FeatureSchedule(tiers(40, 76, 50));
    const { ranAt } = play(s, 600);
    s.tiers.forEach((tier, i) => {
      if (tier === 'every') expect(ranAt[i]).toHaveLength(600);
      else expect(longestGap(ranAt[i]), `${tier} ${i}`).toBeLessThanOrEqual(2 * TIERS[tier]);
    });
  });

  it('spreads the slower tiers across frames, so no frame runs them all', () => {
    const s = new FeatureSchedule(tiers(0, 60, 60));
    const perFrame = [];
    for (let f = 0; f < 120; f++) {
      s.plan(FRAME, 100);
      perFrame.push(s.chosen.reduce((n, c) => n + c, 0));
      s.chosen.forEach((c, i) => c && s.ran(i, 0.01));
    }
    expect(Math.max(...perFrame.slice(30))).toBeLessThanOrEqual(15); // 60 every 6 frames and 60 every 30: about 12 a frame
    expect(Math.min(...perFrame.slice(30))).toBeGreaterThan(0);
  });

  it('a full slice holds back only the slower tiers, never the every-frame one, and the frame stays in its slice', () => {
    // 100 slow features at 0.2 ms a run want 12 ms a second of the tenth tier alone: far more than a 1.5 ms slice at 60 a second holds.
    const s = new FeatureSchedule(tiers(20, 100, 0));
    const { ranAt, worst } = play(s, 300, { cost: () => 0.2 });
    for (let i = 0; i < 20; i++) expect(ranAt[i]).toHaveLength(300);
    expect(worst).toBeLessThanOrEqual(1.5 + 0.2); // the last one in may tip it over by one run at most
    expect(s.stats[1].held).toBeGreaterThan(0);
    // Each still runs, less often than its tier asks but none starved: 7.5 runs a frame shared between 100.
    for (let i = 20; i < 120; i++) expect(ranAt[i].length).toBeGreaterThan(15);
  });

  it('gives the slice to the longest-waiting first', () => {
    const s = new FeatureSchedule(['half', 'half', 'half']);
    s.waited.set([0.5, 0.9, 0.7]);
    s.cost.set([1, 1, 1]);
    s.plan(0, 1.5);
    expect([...s.chosen]).toEqual([0, 1, 0]);
    s.ran(1, 1);
    s.plan(0, 1.5);
    expect([...s.chosen]).toEqual([0, 0, 1]);
  });

  it('always runs the first due, so a feature dearer than the slice still runs', () => {
    const s = new FeatureSchedule(['tenth']);
    s.waited[0] = 0.1;
    s.cost[0] = 5;
    s.plan(0, 1.5);
    expect(s.chosen[0]).toBe(1);
  });

  it('starts a feature\'s wait again when it runs, or when it was due with nothing to do', () => {
    const s = new FeatureSchedule(['tenth', 'tenth']);
    s.waited.set([0.12, 0.15]);
    s.plan(0.01, 10);
    s.ran(0, 0.1);
    s.passed(1);
    expect([...s.waited]).toEqual([0, 0]);
    expect(s.cost[0]).toBeCloseTo(0.1);
  });

  it('says each tier\'s count and how often each really ran over the last whole second', () => {
    const s = new FeatureSchedule(tiers(3, 10, 4));
    play(s, 130);
    const [every, tenth, half] = s.stats;
    expect([every.count, tenth.count, half.count]).toEqual([3, 10, 4]);
    expect(every.perSecond).toBeCloseTo(60, 0);
    expect(tenth.perSecond).toBeGreaterThan(8);
    expect(tenth.perSecond).toBeLessThanOrEqual(10.5);
    expect(half.perSecond).toBeGreaterThan(1.5);
    expect(half.perSecond).toBeLessThanOrEqual(2.5);
  });
});
