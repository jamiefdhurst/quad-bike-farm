import { describe, it, expect } from 'vitest';
import { GirlShed, DEFAULT_GIRL_SHED_PARAMS, GIRL_SHED_JOBS, SHED_OFFER, pickShedJob } from '../src/npc/girlShed.js';
import { OFFER_KINDS } from '../src/npc/chooser.js';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.js';
import { SHED_JOB_FAULT } from '../src/workshop/shedJobs.js';
import { Faults, DEFAULT_FAULT_PARAMS } from '../src/vehicle/faults.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { createRandom } from '../src/core/random.js';

const faultsWith = (kind, level = 0.6) => {
  const f = new Faults({ ...DEFAULT_FAULT_PARAMS }, () => 0.3);
  f.hasChain = true;
  if (kind) f.leave(kind, level);
  return f;
};
const FAULT_OF = { pressures: 'tyreCold', ...SHED_JOB_FAULT };
const girl = (id, over = {}) => ({ id, free: true, distance: { compressor: 10, washer: 10 }, weight: 1, slip: 0, haste: 1, ...over });
const shed = (random = () => 0.5) => {
  const s = new GirlShed({ ...DEFAULT_GIRL_SHED_PARAMS }, DEFAULT_BENCH_PARAMS, random);
  s.clock = s.p.startAfter;
  return s;
};
const params = (id) => CHARACTERS.find((c) => c.id === id).params;

/** Runs her from arriving to the end; returns the events. */
function work(s, max = 600) {
  const out = [...s.update(0.1, { girl: { there: true }, unitOk: true })];
  for (let i = 0; i < max && s.active; i++) out.push(...s.update(0.5, { girl: { there: true }, unitOk: true }));
  return out;
}

describe('a girl at the compressor or the parts washer (#328)', () => {
  it('has an offer kind for each piece', () => {
    for (const key of Object.values(SHED_OFFER)) expect(OFFER_KINDS[key]?.satisfies.purpose).toBeGreaterThan(0);
  });

  it('picks the job a vehicle wants at each piece, and none for a sound one', () => {
    for (const [piece, kinds] of Object.entries(GIRL_SHED_JOBS)) {
      for (const kind of kinds) expect(pickShedJob(piece, faultsWith(FAULT_OF[kind])), kind).toBe(kind);
      expect(pickShedJob(piece, faultsWith(null))).toBe(null);
    }
    expect(pickShedJob('compressor', faultsWith('tyreUneven'))).toBe('pressures');
    expect(pickShedJob('washer', faultsWith('carbGum', 0.05)), 'a trace is not worth it').toBe(null);
    expect(pickShedJob('washer', faultsWith('chainGrit'), (k) => k !== 'chainWash'), 'the bench says it can not').toBe(null);
  });

  it('a free girl near it offers each job when a vehicle needs it', () => {
    for (const [piece, kinds] of Object.entries(GIRL_SHED_JOBS)) {
      for (const kind of kinds) {
        const jobs = { compressor: null, washer: null, [piece]: { unit: 'farm300', kind } };
        const offers = shed().offers({ jobs, girls: [girl('amy'), girl('jess', { free: false })] });
        expect(offers, kind).toEqual([expect.objectContaining({ key: SHED_OFFER[piece], girl: 'amy', piece, unit: 'farm300', kind })]);
      }
    }
  });

  it('offers nothing when no vehicle needs it, she is far off, too early, or one is on', () => {
    const jobs = { compressor: { unit: 'u', kind: 'pressures' }, washer: null };
    expect(shed().offers({ jobs: { compressor: null, washer: null }, girls: [girl('amy')] })).toEqual([]);
    expect(shed().offers({ jobs, girls: [girl('amy', { distance: { compressor: 200, washer: 200 } })] })).toEqual([]);
    const early = shed();
    early.clock = 0;
    expect(early.offers({ jobs, girls: [girl('amy')] })).toEqual([]);
    const busy = shed();
    busy.begin('jess', 'washer', 'u', 'degum', 'asked');
    expect(busy.offers({ jobs, girls: [girl('amy')] })).toEqual([]);
  });

  it('never starts one by itself: only take() does', () => {
    const s = shed();
    for (let i = 0; i < 100; i++) s.update(1, { girl: { there: true }, unitOk: true });
    expect(s.active).toBe(false);
  });

  it("Amy's goes right", () => {
    const p = params('amy');
    for (const [piece, kinds] of Object.entries(GIRL_SHED_JOBS)) {
      for (const kind of kinds) {
        const s = shed(() => 0.5); // any roll above her slip
        const go = s.take({ girl: 'amy', piece, unit: 'u', kind, slip: p.shedSlip, haste: p.shedHaste });
        expect(go).toEqual(expect.objectContaining({ type: 'go', girl: 'amy', piece, kind }));
        const out = work(s);
        expect(out[0]).toEqual({ type: 'start', girl: 'amy', piece });
        expect(out.find((e) => e.type === 'finish'), kind).toEqual(expect.objectContaining({ kind, botched: false }));
        expect(out.at(-1)).toEqual({ type: 'end', girl: 'amy', why: 'done' });
      }
    }
    const random = createRandom(7);
    let right = 0;
    for (let i = 0; i < 40; i++) {
      const s = shed(random);
      s.take({ girl: 'amy', piece: 'washer', unit: 'u', kind: 'degum', slip: p.shedSlip, haste: p.shedHaste });
      right += work(s).find((e) => e.type === 'finish').botched ? 0 : 1;
    }
    expect(right, 'nearly always right').toBeGreaterThanOrEqual(34);
  });

  it("Jess's sometimes botches, and goes quicker", () => {
    const p = params('jess');
    const random = createRandom(11);
    let botched = 0;
    let right = 0;
    for (let i = 0; i < 40; i++) {
      const s = shed(random);
      s.take({ girl: 'jess', piece: 'washer', unit: 'u', kind: 'degum', slip: p.shedSlip, haste: p.shedHaste });
      const fin = work(s).find((e) => e.type === 'finish');
      if (fin.botched) botched++;
      else right++;
    }
    expect(botched).toBeGreaterThan(5);
    expect(right).toBeGreaterThan(5);
    const count = (haste) => {
      const s = shed(() => 0.99);
      s.take({ girl: 'x', piece: 'washer', unit: 'u', kind: 'degum', slip: 0, haste });
      let n = 0;
      s.update(0.1, { girl: { there: true }, unitOk: true });
      for (; s.active && n < 9999; n++) s.update(0.1, { girl: { there: true }, unitOk: true });
      return n; // tenths of a second she took
    };
    expect(count(p.shedHaste), 'about twice as quick').toBeLessThan(count(1) * 0.6);
  });

  it('gives up if the vehicle is moved or she never gets there', () => {
    const s = shed();
    s.begin('amy', 'compressor', 'u', 'pressures', 'asked');
    expect(s.update(1, { girl: { there: false }, unitOk: false })).toEqual([{ type: 'end', girl: 'amy', why: 'lost' }]);
    s.begin('amy', 'compressor', 'u', 'pressures', 'asked');
    const out = [];
    for (let i = 0; i < 100 && s.active; i++) out.push(...s.update(1, { girl: { there: false }, unitOk: true }));
    expect(out.at(-1)).toEqual({ type: 'end', girl: 'amy', why: 'lost' });
    expect(s.offers({ jobs: { compressor: { unit: 'u', kind: 'pressures' }, washer: null }, girls: [girl('amy')] }), 'cooling down').toEqual([]);
  });

  it('will not start a job at the wrong piece', () => {
    expect(shed().begin('amy', 'compressor', 'u', 'degum', 'asked')).toBe(null);
  });
});
