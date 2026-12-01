import { describe, it, expect } from 'vitest';
import { BenchJob, BENCH_FIX, JOB_KINDS, finishJob, jobAvailable, jobPart, beltLook, cableLook, DEFAULT_BENCH_PARAMS as P } from '../src/workshop/benchJobs.js';
import { Faults, DEFAULT_FAULT_PARAMS, FAULT_KINDS, BENCH_ONLY_KINDS, CRASH_KINDS, YARD_CLEAN_KINDS } from '../src/vehicle/faults.js';
import { Spares, DEFAULT_SPARES_PARAMS } from '../src/workshop/spares.js';
import { benchSituation } from '../src/npc/benchLines.js';
import { VOICE_LINES as AMY_LINES } from '../src/npc/voiceLines.js';
import { JESS_LINES } from '../src/npc/jessLines.js';
import { GIRL_JOBS, pickJob, GirlBench } from '../src/npc/girlBench.js';
import { Logbook } from '../src/workshop/logbook.js';

/** Does every step right (the middle of any window), or `flawAt` a step: let go too soon. */
function doJob(job, { flawAt } = {}) {
  let guard = 0;
  while (!job.done && guard++ < 50) {
    const s = job.step;
    if (s.kind === 'press') job.press();
    else {
      job.startHold();
      job.update(s.id === flawAt ? job.needSeconds * 0.3 : s.limit ? (job.needSeconds + job.limitSeconds) / 2 : job.needSeconds + 0.01);
      job.releaseHold();
    }
  }
  return job;
}

const faultsWith = (kind) => {
  const f = new Faults({ ...DEFAULT_FAULT_PARAMS }, () => 0.3);
  f.hasChain = true;
  f.leave(kind, 0.7);
  return f;
};
const target = (faults) => ({ engine: { wear: 0.3, fouling: 0, params: { strokes: 4 } }, faults, fuel: { oil: 0.02 } });

// Every fault the toolbox can only bodge: its rough fix leaves a little behind "until the bench" (DECISIONS, "The workshop bench").
const BODGED = FAULT_KINDS.filter((k) => !BENCH_ONLY_KINDS.includes(k) && !CRASH_KINDS.includes(k) && !YARD_CLEAN_KINDS.includes(k));

describe('every fault the toolbox bodges has a bench job (#251)', () => {
  it.each(BODGED)('%s: the toolbox leaves some of it, and a bench job on the menu clears it', (kind) => {
    const faults = faultsWith(kind);
    faults.fix(kind, { rough: true });
    expect(faults.started[kind]).toBe(true); // the yard only bodges it
    const job = BENCH_FIX[kind];
    expect(job, `no bench job puts ${kind} right`).toBeTruthy();
    expect(JOB_KINDS).toContain(job);
    finishJob(doJob(new BenchJob(job, P, new Spares({ ...DEFAULT_SPARES_PARAMS }))), target(faults), P);
    expect(faults.started[kind]).toBe(false);
  });
});

describe('the throttle cable job', () => {
  it('done clean clears the fault completely', () => {
    const faults = faultsWith('cable');
    finishJob(doJob(new BenchJob('cable')), target(faults), P);
    expect(faults.started.cable).toBe(false);
  });

  it.each(['oil', 'play'])('too little at the %s step leaves it at botchedLevel', (step) => {
    const faults = faultsWith('cable');
    const job = doJob(new BenchJob('cable'), { flawAt: step });
    expect(job.botched).toBe(true);
    finishJob(job, target(faults), P);
    expect(faults.levels.cable).toBe(P.botchedLevel);
  });

  it('letting the throttle go says whether the oil got through', () => {
    const short = doJob(new BenchJob('cable'), { flawAt: 'oil' });
    expect(cableLook(short)).toMatch(/creeps back/);
    expect(cableLook(doJob(new BenchJob('cable')))).toBe('it snaps back shut');
  });

  it('a girl can take it on, and Amy picks it only when her logbook has the cable sticking', () => {
    expect(GIRL_JOBS).toContain('cable');
    const s = { fouling: 0, wear: 0 };
    expect(pickJob({ ...s, cableFound: true })).toBe('cable');
    expect(pickJob({ ...s, cableFound: false })).toBe('plug');
    const book = new Logbook();
    book.write({ quad: 'Farm 300', what: { kind: 'walk', finding: 'walkCable' } });
    expect(book.hasFault('Farm 300', 'cable', 'cable')).toBe(true);
    expect(book.hasFault('Hornet', 'cable', 'cable')).toBe(false);
    book.write({ quad: 'Farm 300', what: { kind: 'job', job: 'cable' }, by: 'you' });
    expect(book.hasFault('Farm 300', 'cable', 'cable')).toBe(false);
  });

  it('only the girl the plan names is offered a job she found', () => {
    const gb = new GirlBench(undefined, P, () => 0.5);
    gb.clock = gb.p.startAfter + 1;
    const girls = ['amy', 'jess'].map((id) => ({ id, free: true, distance: 5, weight: 1 }));
    const offered = (bay) => gb.offers({ girls, bay }).map((o) => o.girl);
    expect(offered({ unit: 'u', kind: 'cable', only: 'amy' })).toEqual(['amy']);
    expect(offered({ unit: 'u', kind: 'plug' })).toEqual(['amy', 'jess']);
  });
});

describe('the drive belt job', () => {
  it('uses a belt from the shelf, and says there is none when the shelf is empty', () => {
    expect(jobPart('newBelt')).toBe('belt');
    const spares = new Spares({ ...DEFAULT_SPARES_PARAMS });
    const before = spares.count('belt');
    expect(before).toBeGreaterThan(0);
    const faults = faultsWith('belt');
    finishJob(doJob(new BenchJob('newBelt', P, spares)), target(faults), P);
    expect(spares.count('belt')).toBe(before - 1);
    expect(faults.started.belt).toBe(false);
    while (spares.count('belt')) spares.take('belt');
    const job = new BenchJob('newBelt', P, spares);
    doJob(job, {});
    expect(job.done).toBe(false);
    expect(job.step.id).toBe('fit');
    expect(job.press()).toEqual([{ type: 'noPart', part: 'belt' }]);
  });

  it('cover bolts done badly leave it at botchedLevel', () => {
    const faults = faultsWith('belt');
    finishJob(doJob(new BenchJob('newBelt', P, new Spares({ ...DEFAULT_SPARES_PARAMS })), { flawAt: 'on' }), target(faults), P);
    expect(faults.levels.belt).toBe(P.botchedLevel);
  });

  it('is offered only on a belt-driven quad', () => {
    const engine = { params: { strokes: 4 } };
    expect(jobAvailable('newBelt', engine, P, false, true, false, null, null, null, null, true)).toBe(true);
    expect(jobAvailable('newBelt', engine, P, false, true, false, null, null, null, null, false)).toBe(false);
  });

  it('the old belt shows how glazed and worn it was', () => {
    expect(beltLook(faultsWith('belt'))).toMatch(/glazed hard/);
    expect(beltLook(new Faults({ ...DEFAULT_FAULT_PARAMS }, () => 0.3))).toMatch(/plenty of life/);
  });
});

describe('the two jobs have lines of their own', () => {
  it.each([['cable', 'cable'], ['newBelt', 'belt']])('%s: start, step, slip and done, recorded for both girls', (job, prefix) => {
    for (const [moment, name] of [['jobStart', 'Start'], ['step', 'Step'], ['flaw', 'Flaw'], ['done', 'Done']]) {
      const [key] = benchSituation(moment, job);
      expect(key).toBe(`${prefix}${name}`);
      expect(AMY_LINES[key]).toBeTruthy();
      expect(JESS_LINES[key]).toBeTruthy();
    }
    expect(benchSituation('botched', job)[0]).toBe('benchBotched');
  });

  it('any other job says nothing as it begins, and the general lines as before', () => {
    expect(benchSituation('jobStart', 'plug')).toBeNull();
    expect(benchSituation('step', 'plug')[0]).toBe('benchStep');
  });
});
