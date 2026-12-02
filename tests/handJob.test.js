import { describe, it, expect } from 'vitest';
import { HandJob, HAND, JOB_SPECS, PARTS, jobSpec, handedTool, specProblems, DEFAULT_HAND_JOB_PARAMS } from '../src/workshop/handJob.js';
import { BenchJob, DEFAULT_BENCH_PARAMS, finishJob } from '../src/workshop/benchJobs.js';
import { TOOL_BY_ID, TOOL_IDS } from '../src/items/toolKit.js';

// A job done by hand (#220): the Farm 300's plug, with the plug spanner on its plug.
const spares = () => {
  const n = { plug: 3 };
  return { count: (p) => n[p] ?? 0, take: (p) => n[p]--, n };
};
const plugJob = (shelf = spares()) => new HandJob(new BenchJob('plug', DEFAULT_BENCH_PARAMS, shelf), jobSpec('farm300', 'plug'));

/** Holds E for `seconds` in frames of 1/60 s, then lets go (unless `keep`); every event that came out. */
function hold(h, seconds, keep = false) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...h.update(1 / 60));
  if (!keep) out.push(...h.release());
  return out;
}
const types = (events) => events.map((e) => e.type);

/** The job done right, up to and including step `upTo` (or all of it). */
function doneRight(h, upTo = 'tight') {
  const steps = [
    ['lead', () => h.use(null, 'plugCap')],
    ['out', () => (h.use('plugSpanner', 'plug'), hold(h, 1.2))],
    ['fit', () => h.use(null, 'plug')],
    ['tight', () => (h.use('plugSpanner', 'plug'), hold(h, 0.9))],
  ];
  const out = [];
  for (const [id, go] of steps) {
    out.push(...go());
    if (id === upTo) break;
  }
  return out;
}

describe("the Farm 300's plug, changed by hand", () => {
  it('is done with the plug spanner on its plug: the right tool turns it, and the job finishes clean', () => {
    const h = plugJob();
    expect(h.use(null, 'plugCap').map((e) => e.type)).toEqual(['step']);
    expect(h.step.id).toBe('out');
    h.use('plugSpanner', 'plug');
    expect(h.holding).toBe(true);
    expect(h.turning).toBe('plugSpanner'); // its working end goes on the plug
    expect(types(hold(h, 1.2))).toContain('look'); // undone, the old plug comes out in your fingers and is held up
    expect(h.step.id).toBe('fit');
    h.use(null, 'plug');
    expect(h.step.id).toBe('tight');
    h.use('plugSpanner', 'plug');
    const end = hold(h, 0.9);
    expect(types(end)).toContain('done');
    expect(h.job.botched).toBe(false);
    const engine = { wear: 0.5, fouling: 0.6, params: {} };
    finishJob(h.job, { engine, faults: {} });
    expect(engine.fouling).toBe(0);
  });

  it('a wrong spanner slips on the plug, and held on it rounds the hex', () => {
    const h = plugJob();
    h.use(null, 'plugCap');
    expect(h.use('spanner13', 'plug')).toEqual([{ type: 'slip', tool: 'spanner13', part: 'plug' }]);
    expect(h.holding).toBe(true);
    expect(hold(h, 0.2)).toEqual([]); // let go in time: only slipped
    expect(h.step.id).toBe('out');
    expect(h.rounded.plug).toBeUndefined();
    h.use('spanner10', 'plug');
    expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.1))).toEqual(['rounded']);
    expect(h.rounded.plug).toBe(true);
    expect(h.step.id).toBe('out'); // still in
    // The right spanner on a rounded plug takes longer to shift.
    h.use('plugSpanner', 'plug');
    hold(h, 1.2, true);
    expect(h.step.id).toBe('out');
    hold(h, 1.2);
    expect(h.step.id).toBe('fit');
  });

  it('rounding the new plug doing it up botches the job', () => {
    const h = plugJob();
    doneRight(h, 'fit');
    h.use('spanner13', 'plug');
    hold(h, 1);
    expect(h.job.botched).toBe(true);
    expect(h.job.flaws).toEqual([{ step: 'tight', how: 'rounded' }]);
  });

  it('overtightening strips the thread', () => {
    const h = plugJob();
    doneRight(h, 'fit');
    h.use('plugSpanner', 'plug');
    const ev = hold(h, 2, true);
    expect(types(ev)).toContain('stripped');
    expect(types(ev)).not.toContain('flaw');
    expect(h.stripped).toBe(true);
    expect(h.done).toBe(true);
    expect(h.job.botched).toBe(true);
    const engine = { wear: 0.5, fouling: 0.6, params: {} };
    finishJob(h.job, { engine, faults: {} });
    expect(engine.fouling).toBe(DEFAULT_BENCH_PARAMS.plugLeftFouling);
  });

  it("won't take the new plug before the old one is out, or the spanner before the cap is off", () => {
    const shelf = spares();
    const h = plugJob(shelf);
    expect(h.use('plugSpanner', 'plug')).toEqual([{ type: 'early', step: 'out', text: 'The cap is still on it' }]);
    h.use(null, 'plugCap');
    expect(h.use(null, 'plug')).toEqual([{ type: 'early', step: 'fit', text: "A new plug won't go in with the old one still in" }]);
    expect(h.step.id).toBe('out');
    expect(shelf.n.plug).toBe(3); // no new plug used
    h.use('plugSpanner', 'plug');
    hold(h, 1.2);
    expect(types(h.use(null, 'plug'))).toEqual(['step']); // out now: in it goes
    expect(shelf.n.plug).toBe(2);
  });

  it('wants the spanner when your hands are empty, and the right thing on the right part', () => {
    const h = plugJob();
    h.use(null, 'plugCap');
    expect(h.use(null, 'plugCap')).toEqual([{ type: 'notHere', part: 'plugCap' }]);
    expect(types(h.use('pliers', 'plug'))).toEqual(['wrongTool']);
  });

  it('goes past a step the vehicle has not got', () => {
    const spec = jobSpec('farm300', 'plug');
    const h = new HandJob(new BenchJob('plug', DEFAULT_BENCH_PARAMS, spares()), { ...spec, steps: { ...spec.steps, lead: null } });
    expect(h.step.id).toBe('out');
  });
});

describe('the job spec', () => {
  it("names where the Farm 300's plug is and the spanner's size", () => {
    const spec = jobSpec('farm300', 'plug');
    expect(spec.parts.plug.where).toBe('in the cylinder head, under its cap');
    expect(spec.parts.plug.node).toBe('plugSeat');
    expect(spec.parts.plug.fixing).toEqual({ size: 16, tool: 'plugSpanner' });
    expect(TOOL_BY_ID[spec.parts.plug.fixing.tool].name).toBe('plug spanner');
    expect(spec.steps.out.with).toBe('plugSpanner');
    expect(spec.steps.lead.with).toBe(HAND);
  });

  it('a job on a vehicle with no spec has none, so it runs the old way', () => {
    expect(jobSpec('hornet', 'plug')).toBeNull();
    expect(jobSpec('farm300', 'carb')).toBeNull();
  });

  it('every step of every spec names a part and a tool that exist', () => {
    expect(specProblems()).toEqual([]);
  });
});

describe('the guide', () => {
  it('names the next step and picks out its part', () => {
    const h = plugJob();
    expect(h.guide()).toMatchObject({ text: 'Pull the plug cap off', part: 'plugCap', node: 'plugCap', with: HAND, tool: null });
    h.use(null, 'plugCap');
    expect(h.guide()).toMatchObject({ text: 'Undo the old plug with the spanner', part: 'plug', node: 'plugSeat', tool: 'plug spanner', where: 'in the cylinder head, under its cap' });
  });
});

describe('a girl handing you a tool', () => {
  const toHand = ['plugSpanner', 'spanner10', 'spanner13', 'pliers', 'hammer'];
  it('Amy hands you the one you asked for, every time', () => {
    for (const r of [0, 0.1, 0.5, 0.99]) expect(handedTool('amy', 'plugSpanner', toHand, () => r)).toBe('plugSpanner');
  });

  it('Jess sometimes hands you the wrong one, a spanner for a spanner', () => {
    let wrong = 0;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 300; i++) {
      const got = handedTool('jess', 'plugSpanner', toHand, rnd);
      if (got !== 'plugSpanner') {
        wrong++;
        expect(['spanner10', 'spanner13']).toContain(got);
      }
    }
    expect(wrong).toBeGreaterThan(60);
    expect(wrong).toBeLessThan(140);
  });

  it("can't hand you what isn't to hand", () => {
    expect(handedTool('amy', 'socketSet', toHand)).toBeNull();
  });
});

// Pointing at the right part (#222): every part a job could touch is named, and only the job's own do anything.
describe('pointing at the right part', () => {
  const others = Object.keys(JOB_SPECS.farm300.parts).filter((k) => !plugJob().uses(k));

  it("the Farm 300 names parts beyond the plug job's own, from the one table", () => {
    expect(others).toEqual(expect.arrayContaining(['drainPlug', 'tappetCovers', 'batteryTerminals', 'airBoxClips']));
    for (const [k, p] of Object.entries(JOB_SPECS.farm300.parts)) expect(p).toMatchObject(PARTS[k]);
  });

  it('a tool, or your hand, on any part the job is not on does nothing, at every step', () => {
    const h = plugJob();
    for (const upTo of [null, 'lead', 'out', 'fit']) {
      if (upTo) doneRight(h, upTo);
      if (h.step.id === 'look') continue;
      const at = h.job.index;
      for (const part of others) {
        for (const tool of [null, ...TOOL_IDS]) {
          expect(h.use(tool, part)).toEqual([]);
          expect(h.holding).toBe(false);
          expect(h.update(1)).toEqual([]);
          h.release();
        }
      }
      expect(h.job.index).toBe(at);
      expect(h.rounded).toEqual({});
    }
  });

  it('the right tool on the named part still does the job, after all that', () => {
    const h = plugJob();
    for (const part of others) h.use('plugSpanner', part);
    expect(types(h.use(null, 'plugCap'))).toContain('step');
    for (const part of others) h.use(null, part);
    h.use('plugSpanner', 'plug');
    hold(h, 1.2);
    expect(h.step.id).toBe('fit');
  });

  it('a spec part that is not in the table fails the check', () => {
    JOB_SPECS.farm300.parts.drainPlug.name = 'oil plug';
    try {
      expect(specProblems()).toContain("farm300: part drainPlug isn't one of PARTS");
    } finally {
      JOB_SPECS.farm300.parts.drainPlug.name = PARTS.drainPlug.name;
    }
  });
});

