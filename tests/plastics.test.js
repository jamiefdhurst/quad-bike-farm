import { describe, it, expect } from 'vitest';
import { damageFor, plasticFor, rollImpact, DEFAULT_CRASH_PARAMS as C } from '../src/vehicle/crashDamage.ts';
import { Faults, PLASTIC_PIECES, CRASH_KINDS } from '../src/vehicle/faults.ts';
import { BenchJob, JOBS, JOB_KINDS, finishJob, plasticLook, DEFAULT_BENCH_PARAMS as B } from '../src/workshop/benchJobs.ts';
import { setCrackedPlastic, setTiedPlastic, tiedWords } from '../src/debug/vehicleDebug.ts';
import { BodgeWatch, DEFAULT_BODGE_PARAMS } from '../src/npc/bodgeWatch.ts';
import { AMY_BODGE_LINES } from '../src/npc/bodgeLines.ts';
import { pickHistory } from '../src/vehicle/history.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { createRandom, stream } from '../src/core/random.ts';
import { CHARACTERS } from '../src/npc/characters.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

// Plastics that crack (#144): a hard knock cracks a mudguard or the front plastics, the bench ties it with cable ties, and Amy minds.

const wheels = [
  { x: 0.48, z: 0.62, front: true, index: 0 },
  { x: -0.48, z: 0.62, front: true, index: 1 },
  { x: 0.48, z: -0.62, front: false, index: 2 },
  { x: -0.48, z: -0.62, front: false, index: 3 },
];
const ALL = [0, 1, 2, 3, 4];
const always = () => 0;
const hit = (strength) => ({ type: 'hit', strength, dir: { x: 0, z: 0 } });
const plastic = (out) => out.find((b) => b.kind === 'plastic');

function doJob(job, flawAt, over = false) {
  while (!job.done) {
    const s = job.step;
    if (s.kind === 'press') job.press();
    else {
      job.startHold();
      job.update(s.id === flawAt ? (over ? job.limitSeconds + 0.5 : job.needSeconds * 0.3) : s.limit ? (job.needSeconds + job.limitSeconds) / 2 : job.needSeconds + 0.01);
      job.releaseHold();
    }
  }
  return job;
}

describe('a knock cracking a plastic', () => {
  it('cracks one on a hard hit and never on a soft one, however the dice fall', () => {
    expect(plastic(damageFor(hit(1), wheels, { x: 0.3, z: -1 }, C, always, ALL))).toBeTruthy();
    expect(plastic(damageFor(hit(C.plasticMin + 0.05), wheels, { x: 0.3, z: -1 }, C, always, ALL))).toBeTruthy();
    expect(plastic(damageFor(hit(C.plasticMin - 0.05), wheels, { x: 0.3, z: -1 }, C, always, ALL))).toBeUndefined();
    expect(plastic(damageFor(hit(0), wheels, { x: 0, z: -1 }, C, always, ALL))).toBeUndefined();
    expect(plastic(damageFor(hit(1), wheels, { x: 0, z: -1 }, C, () => 0.99, ALL))).toBeUndefined(); // (and a hard one only on its chance)
  });

  it('cracks the front plastics going in nose first, and the mudguard nearest what it hit from the side', () => {
    expect(plastic(damageFor(hit(1), wheels, { x: 0, z: -1 }, C, always, ALL)).wheel).toBe(4); // shoved straight back: it hit something ahead
    expect(plastic(damageFor(hit(1), wheels, { x: -1, z: -0.2 }, C, always, ALL)).wheel).toBe(0); // shoved right off something on its left, forward of the middle
    expect(plastic(damageFor(hit(1), wheels, { x: 1, z: 0.2 }, C, always, ALL)).wheel).toBe(3); // and rear right
    expect(plastic(damageFor(hit(1), wheels, { x: 0, z: -1 }, C, always, [0, 1, 2, 3])).wheel).toBe(0); // no front plastics: the front mudguard takes it
  });

  it('cracks the front plastics or a front mudguard on a bad landing, and a mudguard on the side it went over in a roll', () => {
    for (const r of [0, 0.4, 0.7, 0.95]) {
      const seq = [0, r];
      let k = 0;
      const random = () => seq[Math.min(k++, seq.length - 1)];
      const p = plasticFor({ type: 'landing', strength: 1 }, wheels, null, false, ALL, C, random);
      expect([0, 1, 4]).toContain(p);
    }
    expect(plastic(damageFor(rollImpact(3, 1), wheels, { x: 0, z: 0 }, C, always, ALL)).wheel).toBe(0); // over on its left: a left mudguard
    expect(plastic(damageFor(rollImpact(3, -1), wheels, { x: 0, z: 0 }, C, always, ALL)).wheel).toBe(1); // over on its right: a right one
    const seq = [0, 0.9];
    expect(plastic(damageFor(rollImpact(3, -1), wheels, { x: 0, z: 0 }, C, () => seq.shift() ?? 0, ALL)).wheel).toBe(3);
    expect(damageFor(rollImpact(3, -1), wheels, { x: 0, z: 0 }, C, always, ALL).every((b) => b.kind === 'plastic')).toBe(true); // a roll bends nothing
  });

  it('makes a roll worse the faster it was going, and bad enough to crack one even from a standstill', () => {
    expect(rollImpact(0, 1).strength).toBeCloseTo(C.rollBase);
    expect(rollImpact(0, 1).strength).toBeGreaterThanOrEqual(C.plasticMin);
    expect(rollImpact(20, -1)).toMatchObject({ type: 'roll', strength: 1, side: -1 });
  });

  it('cracks nothing on a vehicle with no plastics (the tractor, the cabs, the bikes)', () => {
    expect(plastic(damageFor(hit(1), wheels, { x: 0, z: -1 }, C, always, []))).toBeUndefined();
    expect(plastic(damageFor(rollImpact(8, 1), wheels, { x: 0, z: 0 }, C, always))).toBeUndefined();
  });
});

describe('the cracked plastic as a fault', () => {
  it('is crash damage: it never starts on its own and the toolbox cannot mend it', () => {
    expect(CRASH_KINDS).toContain('plastic');
    const f = new Faults(undefined, () => 0);
    for (let i = 0; i < 100; i++) f.update(1, { running: true, speed: 5, throttle: 1 });
    expect(f.has('plastic')).toBe(false);
    f.damage('plastic', 0.6, 2);
    expect([f.has('plastic'), f.plasticPiece]).toEqual([true, 2]);
    expect(f.fix('plastic', { rough: true })).toBe(false);
    expect(f.has('plastic')).toBe(true);
  });

  it('is never dealt as a starting fault: every quad on a new farm starts whole', () => {
    const random = createRandom(7);
    for (let i = 0; i < 400; i++) {
      const h = pickHistory(QUAD_SPECS[i % QUAD_SPECS.length], random, { faultChance: 1 });
      expect(h.faults.map((f) => f.kind)).not.toContain('plastic');
    }
  });

  it('ties up as a bodge that stays: the crack is held, and the piece is kept as tied', () => {
    const f = new Faults();
    f.damage('plastic', 0.6, 4);
    expect(f.tiePlastic()).toBe(4);
    expect([f.has('plastic'), f.plasticPiece, f.isTied(4), f.isTied(0)]).toEqual([false, -1, true, false]);
    f.damage('plastic', 0.6, 1);
    f.tiePlastic();
    expect(f.kept.tied).toBe((1 << 4) | (1 << 1));
    expect(f.tiePlastic()).toBe(-1); // nothing cracked now
  });
});

describe('the cable-tie job at the bench', () => {
  it('ties the cracked piece, says which it was, and leaves the ties on', () => {
    expect(JOB_KINDS).toContain('plasticTie');
    expect(JOBS.plasticTie.name).toBe('Cable-tie the cracked plastic');
    const faults = new Faults();
    faults.damage('plastic', 0.8, 0);
    expect(plasticLook(faults)).toMatch(/front left mudguard has cracked/);
    expect(finishJob(doJob(new BenchJob('plasticTie', B)), { engine: {}, faults }, B)).toMatch(/front left mudguard is held with cable ties/);
    expect([faults.has('plastic'), faults.isTied(0)]).toEqual([false, true]);
  });

  it('still holds it when the job goes wrong, and says how', () => {
    const drill = new Faults();
    drill.damage('plastic', 0.8, 4);
    expect(finishJob(doJob(new BenchJob('plasticTie', B), 'drill', true), { engine: {}, faults: drill }, B)).toMatch(/front plastics .*crack ran on/);
    const snap = new Faults();
    snap.damage('plastic', 0.8, 3);
    expect(finishJob(doJob(new BenchJob('plasticTie', B), 'ties', true), { engine: {}, faults: snap }, B)).toMatch(/one snapped/);
    const slack = new Faults();
    slack.damage('plastic', 0.8, 2);
    expect(finishJob(doJob(new BenchJob('plasticTie', B), 'ties'), { engine: {}, faults: slack }, B)).toMatch(/could be tighter/);
    for (const f of [drill, snap, slack]) expect(f.kept.tied).not.toBe(0);
  });
});

describe('a cracked plastic in the panel and the console helpers', () => {
  it('sets and clears the crack and the ties by piece name, and refuses a piece the vehicle has not got', () => {
    const f = new Faults();
    f.plasticPieces = [0, 1, 2, 3];
    expect(setCrackedPlastic(f, 'front')).toBe(false);
    expect(setCrackedPlastic(f, 'rearRight')).toBe(true);
    expect([f.has('plastic'), PLASTIC_PIECES[f.plasticPiece]]).toEqual([true, 'rearRight']);
    setCrackedPlastic(f, 'none');
    expect(f.has('plastic')).toBe(false);
    setTiedPlastic(f, 'frontLeft', true);
    setTiedPlastic(f, 'rearLeft', true);
    expect(tiedWords(f)).toBe('front left mudguard, rear left mudguard');
    setTiedPlastic(f, 'frontLeft', false);
    expect(tiedWords(f)).toBe('rear left mudguard');
  });
});

describe('Amy seeing a bodged plastic', () => {
  const amy = (x, free = true) => ({ id: 'amy', x, z: 0, free, keen: 1 });
  const red = [{ id: 'farm300', x: 0, z: 0 }];

  it('speaks up each time she comes up to it after being away, not every moment she is beside it', () => {
    const w = new BodgeWatch();
    expect(w.update(1, [amy(50)], red, luck)).toEqual([]);
    expect(w.update(1, [amy(5)], red, luck)).toEqual([{ girl: 'amy', quad: 'farm300' }]);
    expect(w.update(1, [amy(4)], red, luck)).toEqual([]); // still there
    w.update(DEFAULT_BODGE_PARAMS.cooldown, [amy(60)], red, luck); // goes off for a good while
    expect(w.update(1, [amy(5)], red, luck)).toEqual([{ girl: 'amy', quad: 'farm300' }]);
  });

  it('keeps quiet about it coming straight back, busy, or as Jess', () => {
    const w = new BodgeWatch();
    w.update(1, [amy(5)], red, luck);
    w.update(1, [amy(60)], red, luck);
    expect(w.update(1, [amy(5)], red, luck)).toEqual([]); // back within the cooldown
    expect(new BodgeWatch().update(1, [amy(5, false)], red, luck)).toEqual([]);
    expect(new BodgeWatch().update(1, [{ id: 'jess', x: 5, z: 0, free: true, keen: CHARACTERS.find((c) => c.id === 'jess').params.bodgeKeen }], red, luck)).toEqual([]);
    expect(CHARACTERS.find((c) => c.id === 'amy').params.bodgeKeen).toBe(1);
  });

  it('has lines that disapprove and never call you by anything but you', () => {
    expect(AMY_BODGE_LINES.bodgeSeen.lines.length).toBeGreaterThanOrEqual(4);
    for (const l of AMY_BODGE_LINES.bodgeSeen.lines) expect(l).not.toMatch(/\b(he|she|they|him|her)\b/i);
  });
});
