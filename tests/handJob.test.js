import { describe, it, expect } from 'vitest';
import { use } from './helpers/fetched.js';
import { HandJob, HAND, JOB_SPECS, PARTS, PLUG_HEXES, WHEEL_NUT_SIZES, jobSpec, jobWheel, wheelWords, handedTool, specProblems, DEFAULT_HAND_JOB_PARAMS } from '../src/workshop/handJob.ts';
import { BenchJob, DEFAULT_BENCH_PARAMS, finishJob } from '../src/workshop/benchJobs.ts';
import { TOOL_BY_ID, TOOL_IDS, KIT_SLOTS } from '../src/items/toolKit.ts';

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
    ['lead', () => use(h, null, 'plugCap')],
    ['out', () => (use(h, 'plugSpanner', 'plug'), hold(h, 1.2))],
    ['fit', () => use(h, null, 'plug')],
    ['tight', () => (use(h, 'plugSpanner', 'plug'), hold(h, 0.9))],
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
    expect(use(h, null, 'plugCap').map((e) => e.type)).toEqual(['step']);
    expect(h.step.id).toBe('out');
    use(h, 'plugSpanner', 'plug');
    expect(h.holding).toBe(true);
    expect(h.turning).toBe('plugSpanner'); // its working end goes on the plug
    expect(types(hold(h, 1.2))).toContain('look'); // undone, the old plug comes out in your fingers and is held up
    expect(h.step.id).toBe('fit');
    use(h, null, 'plug');
    expect(h.step.id).toBe('tight');
    use(h, 'plugSpanner', 'plug');
    const end = hold(h, 0.9);
    expect(types(end)).toContain('done');
    expect(h.job.botched).toBe(false);
    const engine = { wear: 0.5, fouling: 0.6, params: {} };
    finishJob(h.job, { engine, faults: {} });
    expect(engine.fouling).toBe(0);
  });

  it('a wrong spanner slips on the plug, and held on it rounds the hex', () => {
    const h = plugJob();
    use(h, null, 'plugCap');
    expect(use(h, 'spanner13', 'plug')).toEqual([{ type: 'slip', tool: 'spanner13', part: 'plug' }]);
    expect(h.holding).toBe(true);
    expect(hold(h, 0.2)).toEqual([]); // let go in time: only slipped
    expect(h.step.id).toBe('out');
    expect(h.rounded.plug).toBeUndefined();
    use(h, 'spanner10', 'plug');
    expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.1))).toEqual(['rounded']);
    expect(h.rounded.plug).toBe(true);
    expect(h.step.id).toBe('out'); // still in
    // The right spanner on a rounded plug takes longer to shift.
    use(h, 'plugSpanner', 'plug');
    hold(h, 1.2, true);
    expect(h.step.id).toBe('out');
    hold(h, 1.2);
    expect(h.step.id).toBe('fit');
  });

  it('rounding the new plug doing it up botches the job', () => {
    const h = plugJob();
    doneRight(h, 'fit');
    use(h, 'spanner13', 'plug');
    hold(h, 1);
    expect(h.job.botched).toBe(true);
    expect(h.job.flaws).toEqual([{ step: 'tight', how: 'rounded' }]);
  });

  it('overtightening strips the thread', () => {
    const h = plugJob();
    doneRight(h, 'fit');
    use(h, 'plugSpanner', 'plug');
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
    expect(use(h, 'plugSpanner', 'plug')).toEqual([{ type: 'early', step: 'out', text: 'The cap is still on it' }]);
    use(h, null, 'plugCap');
    expect(use(h, null, 'plug')).toEqual([{ type: 'early', step: 'fit', text: "A new plug won't go in with the old one still in" }]);
    expect(h.step.id).toBe('out');
    expect(shelf.n.plug).toBe(3); // no new plug used
    use(h, 'plugSpanner', 'plug');
    hold(h, 1.2);
    expect(types(use(h, null, 'plug'))).toEqual(['step']); // out now: in it goes
    expect(shelf.n.plug).toBe(2);
  });

  it('wants the spanner when your hands are empty, and the right thing on the right part', () => {
    const h = plugJob();
    use(h, null, 'plugCap');
    expect(use(h, null, 'plugCap')).toEqual([{ type: 'notHere', part: 'plugCap' }]);
    expect(types(use(h, 'pliers', 'plug'))).toEqual(['wrongTool']);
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
    expect(jobSpec('crag', 'plug')).toBeNull(); // a diesel: no plug
    expect(jobSpec('hornet', 'brake')).toBeNull(); // not done by hand yet (#1467)
    expect(jobSpec('crag', 'carb')).toBeNull(); // a diesel: no carb (#1460)
    expect(jobSpec('farm300', 'points')).toBeNull(); // only the old bike has points
  });

  it('every step of every spec names a part and a tool that exist', () => {
    expect(specProblems()).toEqual([]);
  });
});

describe('the guide', () => {
  it('names the next step and picks out its part', () => {
    const h = plugJob();
    expect(h.guide()).toMatchObject({ text: 'Pull the plug cap off', part: 'plugCap', node: 'plugCap', with: HAND, tool: null });
    use(h, null, 'plugCap');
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
          expect(use(h, tool, part)).toEqual([]);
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
    for (const part of others) use(h, 'plugSpanner', part);
    expect(types(use(h, null, 'plugCap'))).toContain('step');
    for (const part of others) use(h, null, part);
    use(h, 'plugSpanner', 'plug');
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


// Ignition by hand (#1458): the plug on every vehicle that has one, and the old bike's points.

const PLUGGED = Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs.plug);
const shelfOf = (n) => {
  const c = { plug: n };
  return { count: (p) => c[p] ?? 0, take: (p) => c[p]--, n: c };
};
const plugOn = (id, shelf = shelfOf(8)) => new HandJob(new BenchJob('plug', DEFAULT_BENCH_PARAMS, shelf), jobSpec(id, 'plug'));

/** One plug changed right: the cap off by hand, the plug spanner on the plug to undo it, the new one in by hand, nipped up. */
function onePlugRight(h) {
  const out = [];
  out.push(...use(h, null, 'plugCap'));
  out.push(...use(h, 'plugSpanner', 'plug'), ...hold(h, 1.2));
  out.push(...use(h, null, 'plug'));
  out.push(...use(h, 'plugSpanner', 'plug'), ...hold(h, 0.9));
  return out;
}

describe('the plug, changed by hand on every vehicle that has one (#1458)', () => {
  it('every vehicle with a plug is done with the plug spanner on its plug and the cap off by hand, each plug in turn on a car', () => {
    for (const id of PLUGGED) {
      const shelf = shelfOf(8);
      const h = plugOn(id, shelf);
      const rounds = JOB_SPECS[id].rounds?.length ?? 1;
      const seen = [];
      let events = [];
      for (let r = 0; r < rounds; r++) {
        seen.push(h.parts.plug.node);
        expect(h.guide()).toMatchObject({ part: 'plugCap', with: HAND }); // each plug starts with its cap
        expect(h.parts.plug.fixing.tool, id).toBe('plugSpanner');
        events = onePlugRight(h);
        if (r < rounds - 1) expect(types(events), `${id} plug ${r + 1}`).toContain('round');
      }
      expect(types(events), id).toContain('done');
      expect(h.job.botched, id).toBe(false);
      expect(new Set(seen).size, id).toBe(rounds); // a car's four plugs are four different ones
      expect(shelf.n.plug, id).toBe(8 - rounds); // a new plug for each
    }
  });

  it('on a car, only the first old plug is held up to look at', () => {
    const h = plugOn('tor');
    const looks = [];
    for (let r = 0; r < 4; r++) looks.push(types(onePlugRight(h)).filter((t) => t === 'look').length);
    expect(looks).toEqual([1, 0, 0, 0]);
  });

  it('a wrong spanner slips on every vehicle\'s plug and, held on, rounds it', () => {
    for (const id of PLUGGED) {
      const h = plugOn(id);
      use(h, null, 'plugCap');
      expect(types(use(h, 'spanner13', 'plug')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.1)), id).toEqual(['rounded']);
      expect(h.step.id, id).toBe('out');
    }
  });

  it("doing a plug up too far strips the thread on every vehicle, and a car's later plug is no different", () => {
    for (const id of PLUGGED) {
      const h = plugOn(id);
      const rounds = JOB_SPECS[id].rounds?.length ?? 1;
      for (let r = 0; r < rounds - 1; r++) onePlugRight(h);
      use(h, null, 'plugCap');
      use(h, 'plugSpanner', 'plug');
      hold(h, 1.2);
      use(h, null, 'plug');
      use(h, 'plugSpanner', 'plug');
      expect(types(hold(h, 2, true)), id).toContain('stripped');
      expect(h.stripped, id).toBe(true);
      expect(h.done, id).toBe(true);
    }
  });

  it("won't undo a plug with its cap still on, or take a new one before the old is out, on any vehicle", () => {
    for (const id of PLUGGED) {
      const h = plugOn(id);
      expect(types(use(h, 'plugSpanner', 'plug')), id).toEqual(['early']);
      use(h, null, 'plugCap');
      expect(types(use(h, null, 'plug')), id).toEqual(['early']);
      expect(h.step.id, id).toBe('out');
    }
  });
});

const pointsJob = () => new HandJob(new BenchJob('points', DEFAULT_BENCH_PARAMS), jobSpec('plover', 'points'));

describe("the old bike's points, cleaned and gapped by hand (#1458)", () => {
  it('the cover off with the flat screwdriver, the file and the feeler gauge on the points, the cover back', () => {
    const h = pointsJob();
    expect(h.guide()).toMatchObject({ part: 'pointsCover', with: 'flatScrewdriver', name: 'magneto cover' });
    expect(types(use(h, 'flatScrewdriver', 'pointsCover'))).toEqual(['step']);
    expect(h.guide()).toMatchObject({ part: 'points', with: 'pointsFile' });
    use(h, 'pointsFile', 'points');
    expect(types(hold(h, 1.1))).toEqual(['step']);
    use(h, 'feelerGauge', 'points');
    expect(types(hold(h, 0.9))).toEqual(['step']); // let go in the window
    expect(h.guide()).toMatchObject({ part: 'pointsCover', with: 'flatScrewdriver' });
    expect(types(use(h, 'flatScrewdriver', 'pointsCover'))).toEqual(['done']);
    expect(h.job.botched).toBe(false);
  });

  it('a wrong tool slips: the cross-head screwdriver cams out of the slotted screws; a spanner on the points does nothing', () => {
    const h = pointsJob();
    expect(use(h, 'crossScrewdriver', 'pointsCover')).toEqual([{ type: 'slip', tool: 'crossScrewdriver', part: 'pointsCover' }]);
    expect(h.holding).toBe(false); // nothing to hold on: it just cams out
    expect(h.step.id).toBe('cover');
    use(h, 'flatScrewdriver', 'pointsCover');
    expect(types(use(h, 'spanner10', 'points'))).toEqual(['wrongTool']);
    expect(types(use(h, null, 'points'))).toEqual(['needsTool']);
    expect(h.step.id).toBe('file');
  });

  it('forcing the feeler gauge snaps a blade and opens the gap too wide, and the job is botched', () => {
    const h = pointsJob();
    use(h, 'flatScrewdriver', 'pointsCover');
    use(h, 'pointsFile', 'points');
    hold(h, 1.1);
    use(h, 'feelerGauge', 'points');
    const ev = hold(h, 2, true);
    expect(ev.find((e) => e.type === 'forced')).toMatchObject({ step: 'gap', text: "You forced the gauge and snapped a blade off it: the gap's opened too wide" });
    expect(types(ev)).not.toContain('stripped');
    expect(h.job.botched).toBe(true);
    use(h, 'flatScrewdriver', 'pointsCover');
    expect(h.done).toBe(true);
  });

  it('a step out of order does not go: the file with the cover on, the gauge before the file, the cover back before the gap', () => {
    const h = pointsJob();
    expect(use(h, 'pointsFile', 'points')).toEqual([{ type: 'early', step: 'file', text: 'The magneto cover is still on' }]);
    use(h, 'flatScrewdriver', 'pointsCover');
    expect(use(h, 'feelerGauge', 'points')).toEqual([{ type: 'early', step: 'gap', text: 'Clean the contacts before you set the gap' }]);
    use(h, 'pointsFile', 'points');
    hold(h, 1.1);
    expect(use(h, 'flatScrewdriver', 'pointsCover')).toEqual([{ type: 'early', step: 'refit', text: 'Set the gap before the cover goes back' }]);
    expect(h.step.id).toBe('gap');
  });
});

describe('every vehicle with these jobs has them in its job spec (#1458)', () => {
  it('a spec for the plug on every vehicle the bench offers it on, and for the points on the old bike', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    const { PLOVER_ID, CLASSIC_JOBS } = await import('../src/vehicle/barnFind.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine }, batteryOut: false };
      const offered = jobAvailable('plug', engine);
      expect(!!jobSpec(spec.id, 'plug'), `${spec.id}'s plug`).toBe(offered);
    }
    expect(CLASSIC_JOBS).toContain('points');
    expect(jobSpec(PLOVER_ID, 'points')).not.toBeNull();
    expect(Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs.points)).toEqual([PLOVER_ID]);
  });

  it("each step is done with a tool that fills the slot the bench's step names", async () => {
    const { stepTool } = await import('../src/workshop/benchMenu.ts');
    const { JOBS } = await import('../src/workshop/benchJobs.ts');
    for (const [id, v] of Object.entries(JOB_SPECS)) {
      for (const [kind, steps] of Object.entries(v.jobs)) {
        for (const s of JOBS[kind].steps) {
          const a = steps[s.id];
          const slot = stepTool(s);
          if (!a || a.auto) continue;
          // By hand: no tool from the kit, or a fixture (the jack, the compressor, the valve core tool) that the step's `kit` names (#1459).
          if (a.with === HAND) expect(slot === null || (!KIT_SLOTS.includes(slot) && a.kit === slot), `${id} ${kind} ${s.id}`).toBe(true);
          else expect(TOOL_BY_ID[a.with].slots, `${id} ${kind} ${s.id}`).toContain(slot);
        }
      }
    }
  });

  it("each plug's hex is one the plug spanner has an end for", () => {
    for (const id of PLUGGED) for (const r of JOB_SPECS[id].rounds ?? [JOB_SPECS[id].parts]) expect(PLUG_HEXES, id).toContain(r.plug.fixing.size);
  });
});

// Tyres by hand (#1459): on every vehicle, each wheel job with its right tools on its right parts.
describe('tyres by hand on every vehicle (#1459)', () => {
  const KINDS = ['tyre', 'newTyres', 'bead', 'valveCore', 'plugTyre'];
  const plenty = () => ({ count: () => 9, take: () => {} });
  const wheelJob = (id, kind, wheel) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, plenty(), kind === 'newTyres' ? { part: 'tyreQuad', count: 2, axle: 'rear' } : null), jobSpec(id, kind, { wheel }));
  /** Each step done right: the right thing on the right part, a hold let go inside its window. Returns every event and the parts used. */
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const a = h.act;
      used.push(`${a.with}@${a.on}`);
      out.push(...use(h, a.with === HAND ? null : a.with, a.on));
      if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    }
    return { out, used };
  }

  it('every vehicle with the jobs has them in its spec, and each is done to the end and clean', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine }, batteryOut: false };
      for (const kind of KINDS) {
        if (kind !== 'plugTyre' && !jobAvailable(kind, engine)) continue;
        expect(jobSpec(spec.id, kind), `${spec.id} ${kind}`).not.toBeNull();
        const h = wheelJob(spec.id, kind, 'wheel_rl');
        const { out } = doRight(h);
        expect(types(out), `${spec.id} ${kind}`).toContain('done');
        expect(h.job.botched, `${spec.id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts: the socket set on the nuts, the levers on the tyre, the pump on the valve', () => {
    const want = {
      tyre: ['hand@wheel', 'socketSet@wheelNuts', 'tyreLevers@tyre', 'socketSet@wheelNuts', 'footPump@valve'],
      newTyres: ['hand@wheel', 'socketSet@wheelNuts', 'tyreLevers@tyre', 'socketSet@wheelNuts', 'footPump@valve'],
      bead: ['socketSet@wheelNuts', 'hand@tyre', 'tyreLevers@tyre', 'hand@tyre', 'hand@valve', 'socketSet@wheelNuts'],
      valveCore: ['hand@valve', 'hand@valve', 'hand@valve', 'hand@valve'],
      plugTyre: ['hand@tyre', 'hand@tyre', 'hand@tyre', 'footPump@valve'],
    };
    for (const kind of KINDS) expect(doRight(wheelJob('farm300', kind)).used, kind).toEqual(want[kind]);
    expect(doRight(wheelJob('plover', 'tyre')).used[1]).toBe('socketSet@axleNut'); // a bike's wheel comes off its spindle
  });

  it('the fixtures are named in the guide: the jack, the reamer, the bead sealer, the valve core tool and the compressor', () => {
    const kits = (kind) => Object.values(jobSpec('bruin', kind).steps).map((a) => a.kit).filter(Boolean);
    expect(kits('tyre')).toEqual(['jack']);
    expect(kits('plugTyre')).toEqual(['reamer', 'plug kit']);
    expect(kits('bead')).toEqual(['bead sealer', 'compressor']);
    expect(kits('valveCore')).toEqual(['valve core tool', 'compressor']);
    const h = wheelJob('bruin', 'plugTyre');
    use(h, null, 'tyre');
    expect(h.guide()).toMatchObject({ kit: 'reamer', tool: null, name: 'tyre' });
  });

  it('a wrong spanner slips on the wheel nuts of every vehicle and, held on, rounds them; the socket set then takes longer', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    for (const spec of ALL_SPECS) {
      const h = wheelJob(spec.id, 'tyre');
      const nut = h.parts.wheelNuts ? 'wheelNuts' : 'axleNut';
      use(h, null, 'wheel');
      expect(types(use(h, 'spanner13', nut)), spec.id).toEqual(['slip']);
      expect(types(hold(h, 1)), spec.id).toContain('rounded');
      expect(h.step.id).toBe('off');
      use(h, 'socketSet', nut);
      hold(h, h.job.needSeconds + 0.05, true);
      expect(h.step.id, `${spec.id}: a rounded nut is slower to shift`).toBe('off');
      hold(h, h.job.needSeconds * DEFAULT_HAND_JOB_PARAMS.roundedSlow);
      expect(h.step.id, spec.id).toBe('patch');
    }
  });

  it('too much air is too much force: each job held past its window says so in its own words, and is botched', () => {
    for (const kind of KINDS) {
      const h = wheelJob('ursa', kind);
      const windowed = h.job.def.steps.find((s) => s.limit);
      for (let guard = 0; h.step.id !== windowed.id && guard < 20; guard++) {
        const a = h.act;
        use(h, a.with === HAND ? null : a.with, a.on);
        if (h.holding) hold(h, h.job.needSeconds + 0.05);
      }
      const a = h.act;
      use(h, a.with === HAND ? null : a.with, a.on);
      const out = hold(h, h.job.limitSeconds + 0.2);
      const forced = out.find((e) => e.type === 'forced');
      expect(forced?.text, kind).toMatch(/too hard|too much air/i);
      expect(h.job.botched, kind).toBe(true);
    }
  });

  it("a step out of order doesn't go: the levers on a tyre still on its wheel, the pump with the wheel off, the nuts back before the tube", () => {
    const h = wheelJob('hornet', 'tyre');
    expect(use(h, 'socketSet', 'wheelNuts')).toEqual([{ type: 'early', step: 'off', text: 'Jack it up before the wheel comes off' }]);
    use(h, null, 'wheel');
    expect(use(h, 'tyreLevers', 'tyre')[0]).toMatchObject({ type: 'early', text: 'Take the wheel off first' });
    use(h, 'socketSet', 'wheelNuts');
    hold(h, 1.1);
    expect(use(h, 'footPump', 'valve')[0]).toMatchObject({ type: 'early', text: 'Put the wheel back on first' });
    expect(use(h, 'socketSet', 'wheelNuts')[0]).toMatchObject({ type: 'early', text: 'Put the new tube in first' });
    expect(h.step.id).toBe('patch');
    const p = wheelJob('hornet', 'plugTyre');
    expect(use(p, 'footPump', 'valve')[0]).toMatchObject({ type: 'early', text: 'Plug the hole first' });
    const b = wheelJob('hornet', 'bead');
    expect(use(b, 'tyreLevers', 'tyre')[0]).toMatchObject({ type: 'early', text: 'Take the wheel off first' });
  });

  it('the job is on the wheel it is for, said in words', () => {
    expect(jobWheel('tyre', { tyre: 2, tyreWheels: [0, 1, 2, 3] })).toBe(2);
    expect(jobWheel('plugTyre', { tyre: -1, tyreWheels: [1, 2] })).toBe(1);
    expect(jobWheel('bead', { wheelOf: { tyreLeak: 3 } })).toBe(3);
    expect(jobWheel('valveCore', { wheelOf: { valveCore: 1 } })).toBe(1);
    // The tyres give each wheel of an axle as { i, name, front, side } (vehicle/tyres.ts axleWheels): the job is on the first one's index.
    const rear = [{ i: 2, name: 'wheel_rl', front: false, side: 1 }, { i: 3, name: 'wheel_rr', front: false, side: -1 }];
    expect(jobWheel('newTyres', {}, { worstAxle: 'rear', axleWheels: () => rear })).toBe(2);
    expect(jobWheel('newTyres', { tyreWheels: [1] }, { worstAxle: 'rear', axleWheels: () => [] })).toBe(1); // none on it: the first tyre's wheel
    const quad = [{ name: 'wheel_fl', x: 0.5, front: true }, { name: 'wheel_fr', x: -0.5, front: true }, { name: 'wheel_rl', x: 0.5, front: false }, { name: 'wheel_rr', x: -0.5, front: false }];
    expect(wheelWords(quad, 3)).toBe('rear right');
    expect(wheelWords([{ name: 'wheel_fl', x: 0, front: true }, { name: 'wheel_rl', x: 0, front: false }], 1)).toBe('rear');
    const s = jobSpec('farm300', 'tyre', { wheel: 'wheel_rr', where: 'rear right' });
    expect(s.parts.tyre).toMatchObject({ node: 'wheel_rr', name: 'tyre', where: 'on the rear right wheel' });
    expect(s.parts.wheelNuts.fixing).toEqual({ size: WHEEL_NUT_SIZES.quad, tool: 'socketSet' });
    expect(s.parts.plug).toBeUndefined(); // only the wheel's parts: nothing of the engine's to point at
    expect(s.shows).toEqual([]); // no x-ray: the wheels are in the open
  });

  it('the plug kit in the field leaves the puncture milder than a tube, and a spare tube in the yard is left rough until the bench', () => {
    const fake = () => {
      const f = { tyre: 1, fixed: null, fix(kind, o) { this.fixed = [kind, o ?? {}]; this.tyre = -1; return true; }, leave() {} };
      const t = { topped: -1, topUp(i) { this.topped = i; }, level() {}, tune: { stockPsi: 4 } };
      return { faults: f, tyres: t };
    };
    const plugged = fake();
    finishJob(Object.assign(new BenchJob('plugTyre'), { flaws: [] }), plugged);
    expect(plugged.faults.fixed).toEqual(['puncture', { rough: true, plug: true }]);
    expect(plugged.tyres.topped).toBe(1);
    const yard = fake();
    finishJob(Object.assign(new BenchJob('tyre'), { rough: true }), yard);
    expect(yard.faults.fixed).toEqual(['puncture', { rough: true }]);
    const bench = fake();
    finishJob(new BenchJob('tyre'), bench);
    expect(bench.faults.fixed).toEqual(['puncture', {}]);
  });
});

// The carb and the fuel by hand (#1460): cleaning the carb, stripping and dipping it, draining a barn find's varnished fuel and flushing
// the fuel tap, on every vehicle that has them.
describe('the carb and the fuel by hand (#1460)', () => {
  const FUEL_KINDS = ['carb', 'degum', 'tap', 'fuel'];
  const plenty = () => ({ count: () => 9, take: () => {} });
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, plenty()), jobSpec(id, kind));
  /** Each step done right, a hold let go inside its window; the events and `with@on` for each step. */
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const a = h.act;
      used.push(`${a.with}@${a.on}`);
      out.push(...use(h, a.with === HAND ? null : a.with, a.on));
      if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    }
    return { out, used };
  }
  /** Job `kind` on `id` done right up to (not including) step `id`. */
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) {
      const a = h.act;
      use(h, a.with === HAND ? null : a.with, a.on);
      if (h.holding) hold(h, h.job.needSeconds + 0.05);
    }
    return h;
  }
  const withCarb = () => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs.carb);
  const withTap = () => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs.tap);

  it('every vehicle with a carb has both carb jobs, every one with a fuel tap the tap job, and the two barn finds the fuel job', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { hasCarb } = await import('../src/vehicle/faults.ts');
    const { RUSTY_ID, PLOVER_ID, RUSTY_JOBS, CLASSIC_JOBS } = await import('../src/vehicle/barnFind.ts');
    for (const spec of ALL_SPECS) {
      expect(!!jobSpec(spec.id, 'carb'), `${spec.id} carb`).toBe(hasCarb(spec.engine));
      expect(!!jobSpec(spec.id, 'degum'), `${spec.id} degum`).toBe(hasCarb(spec.engine));
      expect(!!jobSpec(spec.id, 'tap'), `${spec.id} tap`).toBe(!spec.fuel?.noTap);
    }
    expect(RUSTY_JOBS).toContain('fuel');
    expect(CLASSIC_JOBS).toContain('fuel');
    expect(Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs.fuel).sort()).toEqual([PLOVER_ID, RUSTY_ID].sort());
    for (const kind of ['carb', 'degum', 'tap']) expect(jobSpec(RUSTY_ID, kind), kind).not.toBeNull();
    expect(withCarb()).toEqual(expect.arrayContaining(['farm300', 'clipper', 'plover', 'tor', 'finch']));
  });

  it('every part the jobs name is on the vehicle\'s model, the rusty quad\'s on whichever quad it was', async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.ts');
    const models = Object.fromEntries((await buildAllModels()).map((m) => [m.id, m.model]));
    const check = (id, model) => {
      for (const kind of FUEL_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) {
          if (!a) continue;
          const p = spec.parts[a.on];
          if (p.fixture) continue; // the washer stands in the barn
          if (p.node === 'airBoxClips') continue; // built under the seat the first time it comes off (underSeat.js), held by #222's tests
          expect(model.getObjectByName(p.node), `${id} ${kind} ${a.on}`).toBeTruthy();
        }
      }
    };
    for (const [id, model] of Object.entries(models)) check(id, model);
    for (const donor of QUAD_SPECS) check('rusty', models[donor.id]);
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const id of Object.keys(JOB_SPECS)) {
      for (const kind of FUEL_KINDS) {
        if (!jobSpec(id, kind)) continue;
        const h = job(id, kind);
        const { out } = doRight(h);
        expect(types(out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    expect(doRight(job('farm300', 'carb')).used).toEqual(['hand@airBoxClips', 'crossScrewdriver@floatBowl', 'hand@carb', 'hand@floatBowl', 'crossScrewdriver@floatBowl']);
    expect(doRight(job('tor', 'carb')).used[0]).toBe('hand@airCleaner');
    expect(doRight(job('tz65', 'carb')).used[0]).toBe('hand@airBox');
    expect(doRight(job('plover', 'carb')).used[0]).toBe('crossScrewdriver@floatBowl'); // its filter is on the carb: no air box
    expect(doRight(job('finch', 'degum')).used).toEqual(['flatScrewdriver@carb', 'hand@washer', 'hand@washer', 'flatScrewdriver@carb']);
    expect(doRight(job('bruin', 'tap')).used).toEqual(['hand@fuelTap', 'spanner13@fuelTap', 'hand@washer', 'spanner13@fuelTap']);
    expect(doRight(job('rusty', 'fuel')).used).toEqual(['hand@sedimentBowl', 'flatScrewdriver@sedimentBowl', 'hand@fuelTap', 'flatScrewdriver@sedimentBowl']);
    expect(doRight(job('plover', 'fuel')).used).toEqual(['hand@fuelLine', 'flatScrewdriver@fuelLine', 'hand@fuelTap', 'flatScrewdriver@fuelLine']);
    expect(jobSpec('farm300', 'degum').parts.washer.fixture).toBe(true);
    expect(jobSpec('farm300', 'degum').steps.dip.kit).toBe('parts washer');
    expect(jobSpec('rusty', 'fuel').steps.flush.kit).toBe('jerry can');
  });

  it('a wrong tool slips: a screwdriver that does not fit cams out, the 10 mm spanner rounds the tap nut', () => {
    for (const id of withCarb()) {
      expect(types(upTo(id, 'carb', 'bowl').use('flatScrewdriver', 'floatBowl')), `${id} bowl`).toEqual(['slip']);
      expect(types(upTo(id, 'degum', 'off').use('crossScrewdriver', 'carb')), `${id} clamps`).toEqual(['slip']);
    }
    for (const id of withTap()) {
      const h = upTo(id, 'tap', 'out');
      expect(types(use(h, 'spanner10', 'fuelTap')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(h.step.id, id).toBe('out'); // nothing came undone
    }
    for (const id of ['rusty', 'plover']) expect(types(upTo(id, 'fuel', 'drain').use('crossScrewdriver', id === 'rusty' ? 'sedimentBowl' : 'fuelLine')), id).toEqual(['slip']);
  });

  it('a tool in your hands on a step done by hand is put down first: it never slips or rounds the fixing', () => {
    const h = upTo('rusty', 'fuel', 'flush'); // fresh fuel at the tap by hand, though the tap's nut is a 13 mm fixing
    expect(types(use(h, 'spanner13', 'fuelTap'))).toEqual(['handsFull']);
    expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.1))).not.toContain('rounded');
    const c = upTo('farm300', 'carb', 'jets');
    expect(types(use(c, 'flatScrewdriver', 'carb'))).toEqual(['handsFull']); // the carb's clamps are slotted, but the jets are blown by mouth
    expect(c.job.flaws).toEqual([]);
  });

  it('too much force: the bowl screws and the clamps strip in their own words, too long in the washer or too much fuel is forced', () => {
    for (const id of withCarb()) {
      const c = upTo(id, 'carb', 'tight');
      use(c, 'crossScrewdriver', 'floatBowl');
      expect(types(hold(c, 2)), id).toContain('stripped');
      expect(c.job.botched, id).toBe(true);
      expect(c.strippedText, id).toMatch(/bowl.*stripped/);
      const d = upTo(id, 'degum', 'on');
      use(d, 'flatScrewdriver', 'carb');
      hold(d, 2);
      expect(d.strippedText, id).toMatch(/clamp/);
      const w = upTo(id, 'degum', 'dip');
      use(w, null, 'washer');
      const forced = hold(w, 3).find((e) => e.type === 'forced');
      expect(forced?.text, id).toMatch(/solvent/);
    }
    for (const id of withTap()) {
      const h = upTo(id, 'tap', 'wash');
      use(h, null, 'washer');
      expect(hold(h, 3).find((e) => e.type === 'forced')?.text, id).toMatch(/gauze has torn/);
    }
    for (const id of ['rusty', 'plover']) {
      const h = upTo(id, 'fuel', 'flush');
      use(h, null, 'fuelTap');
      const out = hold(h, 3);
      expect(out.find((e) => e.type === 'forced')?.text, id).toMatch(/fresh fuel/);
      expect(types(out), id).not.toContain('stripped'); // fuel through the tap is not the tap's nut
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    expect(early(job('farm300', 'carb'), 'crossScrewdriver', 'floatBowl')).toBe('Take the air box lid off first');
    expect(early(upTo('farm300', 'carb', 'bowl'), null, 'carb')).toBe('The float bowl is still on');
    expect(early(upTo('tor', 'carb', 'jets'), null, 'floatBowl')).toBe('Blow the jets through first');
    expect(early(job('hornet', 'degum'), null, 'washer')).toBe('Take the carb off first');
    expect(early(upTo('hornet', 'degum', 'dip'), 'flatScrewdriver', 'carb')).toBe('Blow it through and let it dry first');
    expect(early(job('adder', 'tap'), 'spanner13', 'fuelTap')).toBe('Turn it off and put a tray under it first');
    expect(early(upTo('adder', 'tap', 'out'), null, 'washer')).toBe('Take the tap off first');
    expect(early(job('rusty', 'fuel'), 'flatScrewdriver', 'sedimentBowl')).toBe('Put a can under it first');
    expect(early(upTo('plover', 'fuel', 'drain'), null, 'fuelTap')).toBe('Open the drain first');
    const h = job('rusty', 'fuel');
    use(h, 'flatScrewdriver', 'sedimentBowl');
    expect(h.step.id).toBe('tray'); // nothing went
  });
});

// Topping up by hand (#1461): the two-stroke's oil, the engine oil and the coolant, each with its right tools on its right parts.
describe('topping up by hand: two-stroke oil, engine oil and coolant (#1461)', () => {
  const TOP_KINDS = ['oil', 'sump', 'coolant'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  /** One step done right (a wait waited out, a hold let go inside its window); its `with@on`. */
  function stepRight(h) {
    const a = h.act;
    if (a.wait) h.tick(h.p.settleSeconds + 0.1);
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine } };
      for (const kind of TOP_KINDS) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(jobAvailable(kind, engine));
    }
    expect(having('oil').sort()).toEqual(['adder', 'asp', 'hornet', 'plover', 't185', 'tz65']);
    expect(having('sump').sort()).toEqual(['bruin', 'clipper', 'farm300', 'finch', 'griffin', 'rb300', 'shepherd', 'tor', 'ursa']);
    expect(having('coolant').sort()).toEqual(['adder', 'bruin', 'crag', 'finch', 'griffin', 'hartley', 'tor', 'vauclair', 'yak']);
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    for (const { id, model } of await buildAllModels()) {
      for (const kind of TOP_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) {
          const node = spec.parts[a.on].node;
          if (id === 'yak' && node === 'thermostatHousing') continue; // on the engine under the bed, built the first time the bed tips (yakBay.js buildBedBay)
          expect(model.getObjectByName(node), `${id} ${kind} ${a.on}`).toBeTruthy();
        }
      }
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of TOP_KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    expect(doRight(job('hornet', 'oil')).used).toEqual(['hand@tankCap', 'hand@tankCap', 'hand@handlebars', 'hand@tankCap']);
    expect(doRight(job('farm300', 'sump')).used).toEqual(['hand@dipstick', 'hand@dipstick', 'hand@dipstick', 'hand@dipstick']); // its dipstick is on the filler cap
    expect(doRight(job('tor', 'sump')).used).toEqual(['hand@dipstick', 'hand@oilFiller', 'hand@dipstick', 'hand@oilFiller']);
    expect(doRight(job('bruin', 'coolant')).used).toEqual(['hand@radiatorCap', 'flatScrewdriver@hoseClip', 'spanner10@thermostat', 'hand@radiatorCap', 'hand@radiatorCap']);
    expect(doRight(job('griffin', 'coolant')).used[0]).toBe('hand@expansionCap'); // its coolant goes in at the expansion tank
    expect(jobSpec('adder', 'oil').steps.pour.kit).toBe('oil bottle');
    expect(jobSpec('finch', 'sump').steps.pour.kit).toBe('oil bottle');
    expect(jobSpec('hartley', 'coolant').steps.pour.kit).toBe('coolant bottle');
    expect(jobSpec('plover', 'oil').shows).toEqual([]); // the tank cap and the bars are in the open: nothing drawn through
  });

  it('a wrong tool slips: the cross-head screwdriver cams out of the hose clip, the 13 mm spanner rounds the thermostat housing', () => {
    for (const id of having('coolant')) {
      expect(types(upTo(id, 'coolant', 'clip').use('crossScrewdriver', 'hoseClip')), `${id} clip`).toEqual(['slip']);
      const h = upTo(id, 'coolant', 'stat');
      expect(types(use(h, 'spanner13', 'thermostat')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(h.step.id, id).toBe('stat'); // nothing came undone
    }
    expect(types(upTo('tor', 'sump', 'pour').use('spanner13', 'oilFiller'))).toEqual(['handsFull']); // poured by hand: a tool is put down first
  });

  it('too much force: the clip strips, and too much oil or coolant poured is forced in its own words', () => {
    for (const id of having('coolant')) {
      const c = upTo(id, 'coolant', 'clip');
      use(c, 'flatScrewdriver', 'hoseClip');
      expect(types(hold(c, 2)), id).toContain('stripped');
      expect(c.strippedText, id).toMatch(/hose clip.*stripped/);
      const p = upTo(id, 'coolant', 'pour');
      use(p, null, p.act.on);
      expect(hold(p, 3).find((e) => e.type === 'forced')?.text, id).toMatch(/overflow/);
      expect(p.job.botched, id).toBe(true);
    }
    for (const id of having('oil')) {
      const h = upTo(id, 'oil', 'pour');
      use(h, null, 'tankCap');
      expect(hold(h, 3).find((e) => e.type === 'forced')?.text, id).toMatch(/Too much oil/);
    }
    for (const id of having('sump')) {
      const h = upTo(id, 'sump', 'pour');
      use(h, null, h.act.on);
      expect(hold(h, 3).find((e) => e.type === 'forced')?.text, id).toMatch(/top mark/);
    }
  });

  it("a step out of order doesn't go: a hot cap, the dipstick before the oil has settled, and each part before its turn", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    const hot = job('crag', 'coolant');
    hot.hot = true;
    expect(early(hot, null, 'radiatorCap')).toMatch(/too hot/);
    expect(hot.step.id).toBe('cool');
    hot.hot = false;
    use(hot, null, 'radiatorCap');
    expect(hot.step.id).toBe('clip');
    expect(early(job('bruin', 'coolant'), 'flatScrewdriver', 'hoseClip')).toBe('Let it cool and take the cap off first');
    expect(early(upTo('bruin', 'coolant', 'clip'), 'spanner10', 'thermostat')).toBe('See to the weeping hose clip first');
    expect(early(upTo('yak', 'coolant', 'stat'), null, 'radiatorCap')).toBe('Put the new thermostat in first');
    expect(early(job('hornet', 'oil'), null, 'handlebars')).toBe('Pour the oil in first');
    expect(early(upTo('tz65', 'oil', 'shake'), null, 'tankCap')).toBe('Rock it to mix the oil in first');
    expect(early(job('tor', 'sump'), null, 'oilFiller')).toBe('Pull the dipstick first');
    expect(early(upTo('tor', 'sump', 'close'), null, 'oilFiller')).toBeUndefined(); // in its turn, it goes
    const late = job('farm300', 'sump');
    late.tick(10); // a long stand before the pour: the wait counts from the pour, not from the start
    stepRight(late);
    late.tick(10);
    stepRight(late);
    expect(early(late, null, 'dipstick')).toBe('Give it a minute to settle before you dip it');
    expect(job('griffin', 'coolant').guide().text).toBe('Let it cool, then undo the expansion tank cap');
    expect(job('tz65', 'oil').guide()).toBeTruthy();
    expect(upTo('tz65', 'oil', 'shake').guide().text).toBe('Rock it by the handlebars to mix it');
    const dip = upTo('farm300', 'sump', 'recheck');
    expect(early(dip, null, 'dipstick')).toBe('Give it a minute to settle before you dip it');
    dip.tick(DEFAULT_HAND_JOB_PARAMS.settleSeconds + 0.1);
    use(dip, null, 'dipstick');
    expect(dip.step.id).toBe('close');
  });

  it('the bench job still finishes the same: the clip mends the leak, the thermostat is new, the coolant is up to the line', () => {
    const h = job('tor', 'coolant');
    doRight(h);
    const engine = { coolantLeak: 0.5, coolant: 0.4, thermostat: 0.8, coolantPuddle: 1 };
    expect(finishJob(h.job, { engine, faults: {}, fuel: {} })).toMatch(/mended/);
    expect(engine).toMatchObject({ coolantLeak: 0, coolant: 1, thermostat: 0 });
  });
});

// Air in by hand (#1462): the air filter washed and oiled, the intake boot renewed and a snorkel fitted, each with its right tools on its
// right parts.
describe('air in by hand: the filter, the intake boot and the snorkel (#1462)', () => {
  const AIR_KINDS = ['filter', 'boot', 'snorkel'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  /** One step done right (a hold let go inside its window); its `with@on`. */
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine } };
      const snorkel = { canFit: !!spec.landRover, fitted: false }; // quad.js: only the Tor and the Crag can have one
      for (const kind of AIR_KINDS) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(jobAvailable(kind, engine, DEFAULT_BENCH_PARAMS, false, true, false, null, snorkel));
    }
    expect(having('filter').length).toBe(19); // every vehicle but the barn find, which is never serviced while it is one
    expect(having('boot').sort()).toEqual(['adder', 'asp', 'bruin', 'clipper', 'farm300', 'finch', 'griffin', 'hornet', 'plover', 'rb300', 'shepherd', 't185', 'tor', 'tz65', 'ursa']);
    expect(having('snorkel').sort()).toEqual(['crag', 'tor']);
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { poseSeat } = await import('../src/vehicle/underSeat.ts');
    const { addSnorkel } = await import('../src/vehicle/snorkelModel.ts');
    for (const { id, model } of await buildAllModels()) {
      poseSeat(model, 1); // the quads' air box and boot are under the seat, built the first time it comes off
      addSnorkel(model); // the Tor's and Crag's, as quad.js adds it
      for (const kind of AIR_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) {
          if (!a || spec.parts[a.on].fixture) continue; // the parts washer stands in the barn
          const node = spec.parts[a.on].node;
          if (id === 'yak') continue; // its air cleaner is on the engine under the bed, built the first time the bed tips (yakBay.js buildBedBay)
          expect(model.getObjectByName(node), `${id} ${kind} ${a.on}`).toBeTruthy();
        }
      }
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of AIR_KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    expect(doRight(job('farm300', 'filter')).used).toEqual(['hand@airBoxClips', 'hand@airFilter', 'hand@washer', 'hand@washer', 'hand@airFilter', 'hand@airBoxClips']);
    expect(doRight(job('plover', 'filter')).used).toEqual(['hand@airFilter', 'hand@washer', 'hand@washer', 'hand@airFilter']); // on the carb: no box
    expect(doRight(job('finch', 'filter')).used[0]).toBe('hand@airCleaner');
    expect(jobSpec('hartley', 'filter').steps.out.kit).toBe('parts washer');
    expect(jobSpec('hartley', 'filter').steps.blow.kit).toBe('filter oil');
    expect(doRight(job('hornet', 'boot')).used).toEqual(['hand@airBoxClips', 'hand@intakeBoot', 'flatScrewdriver@intakeBoot', 'flatScrewdriver@intakeBoot', 'hand@airBoxClips']);
    expect(doRight(job('tz65', 'boot')).used[0]).toBe('hand@airBox');
    expect(doRight(job('shepherd', 'boot')).used).toEqual(['hand@airFilter', 'hand@intakeBoot', 'flatScrewdriver@intakeBoot', 'flatScrewdriver@intakeBoot', 'hand@airFilter']);
    expect(doRight(job('tor', 'snorkel')).used).toEqual(['spanner13@snorkelBase', 'hand@snorkelPipe', 'flatScrewdriver@snorkelJoint', 'flatScrewdriver@snorkelClamp']);
    expect(jobSpec('crag', 'snorkel').steps.seal.kit).toBe('sealant');
    expect(jobSpec('vauclair', 'filter').shows).toEqual([]); // in the open: nothing drawn through
    expect(job('griffin', 'filter').guide().text).toBe('Take the air cleaner lid off');
    expect(job('plover', 'boot').guide().text).toBe('Pull the air filter off the carb to get at the rubber boot');
  });

  it('a wrong tool slips: the cross-head cams out of the boot clips and the snorkel clips, the 10 mm spanner rounds the base bolts', () => {
    for (const id of having('boot')) {
      for (const step of ['clips', 'fit']) expect(types(upTo(id, 'boot', step).use('crossScrewdriver', 'intakeBoot')), `${id} ${step}`).toEqual(['slip']);
    }
    for (const id of having('snorkel')) {
      const h = job(id, 'snorkel');
      expect(types(use(h, 'spanner10', 'snorkelBase')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(h.step.id, id).toBe('hole'); // nothing was bolted on
      expect(types(upTo(id, 'snorkel', 'seal').use('crossScrewdriver', 'snorkelJoint')), id).toEqual(['slip']);
      expect(types(upTo(id, 'snorkel', 'hose').use('crossScrewdriver', 'snorkelClamp')), id).toEqual(['slip']);
    }
    // The filter has no fixing: a tool in your hands is put down first, never slipped on.
    for (const id of having('filter')) expect(types(upTo(id, 'filter', 'look').use('flatScrewdriver', 'airFilter')), id).toEqual(['handsFull']);
  });

  it('too much force: the boot clips and the snorkel clips strip, and too much filter oil is forced in its own words', () => {
    for (const id of having('boot')) {
      const h = upTo(id, 'boot', 'fit');
      use(h, 'flatScrewdriver', 'intakeBoot');
      expect(types(hold(h, 2)), id).toContain('stripped');
      expect(h.strippedText, id).toMatch(/boot clip.*stripped/);
    }
    for (const id of having('snorkel')) {
      for (const [step, part] of [['seal', 'snorkelJoint'], ['hose', 'snorkelClamp']]) {
        const h = upTo(id, 'snorkel', step);
        use(h, 'flatScrewdriver', part);
        expect(types(hold(h, 2)), `${id} ${step}`).toContain('stripped');
        expect(h.strippedText, `${id} ${step}`).toMatch(/water in/);
      }
    }
    for (const id of having('filter')) {
      const h = upTo(id, 'filter', 'blow');
      use(h, null, 'washer');
      expect(hold(h, 3).find((e) => e.type === 'forced')?.text, id).toMatch(/Too much oil/);
      expect(h.job.botched, id).toBe(true);
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    expect(early(job('farm300', 'filter'), null, 'washer')).toBe('Lift the filter out first');
    expect(early(upTo('farm300', 'filter', 'out'), null, 'airBoxClips')).toBe('Seat the filter back in first');
    expect(early(upTo('crag', 'filter', 'blow'), null, 'airFilter')).toBe('Oil it first');
    expect(early(job('finch', 'boot'), 'flatScrewdriver', 'intakeBoot')).toBe('Spray round it to find the split first');
    expect(early(upTo('finch', 'boot', 'clips'), null, 'airCleaner')).toBe('Fit the new boot first');
    expect(early(job('tor', 'snorkel'), null, 'snorkelPipe')).toBe('Bolt the base on first');
    expect(early(job('crag', 'snorkel'), 'flatScrewdriver', 'snorkelClamp')).toBe('Seal the joint first');
    const filter = upTo('t185', 'filter', 'in');
    expect(early(filter, null, 'airFilter')).toBeUndefined(); // in its turn, it goes
    expect(filter.step.id).toBe('close');
  });

  it('the bench jobs still finish the same: the filter clean, the leak gone, the snorkel sealed', () => {
    const f = job('farm300', 'filter');
    doRight(f);
    const filter = { clog: 0.8 };
    expect(finishJob(f.job, { engine: {}, faults: { fix() {}, leave() {} }, fuel: {}, filter })).toMatch(/washed and oiled/);
    expect(filter.clog).toBe(0);
    const s = job('tor', 'snorkel');
    doRight(s);
    const snorkel = { fit: (seal) => (snorkel.seal = seal) };
    expect(finishJob(s.job, { engine: {}, faults: {}, fuel: {}, snorkel })).toMatch(/sealed/);
    expect(snorkel.seal).toBe(1);
  });
});

// The exhaust by hand (#1463): the silencer repacked, the holed silencer patched from the pit and the exhaust joint sealed, each with its
// right tools on its right parts.
describe('the exhaust by hand: packing, the patch and the joint (#1463)', () => {
  const EXHAUST_KINDS = ['packing', 'exhaust', 'exhaustJoint'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    const { shedJobWhyNot } = await import('../src/workshop/shedJobs.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine } };
      expect(!!jobSpec(spec.id, 'packing'), `${spec.id} packing`).toBe(jobAvailable('packing', engine));
      expect(!!jobSpec(spec.id, 'exhaustJoint'), `${spec.id} exhaustJoint`).toBe(jobAvailable('exhaustJoint', engine));
      // The pit's patch: offered on anything over the pit with you down in it, so on every vehicle.
      expect(!!jobSpec(spec.id, 'exhaust'), `${spec.id} exhaust`).toBe(shedJobWhyNot('exhaust', { have: () => true, atPit: true, inPit: true }) === null);
    }
    expect(having('packing').sort()).toEqual(['adder', 'asp', 'hornet', 'plover', 't185', 'tz65']);
    expect(having('exhaust').length).toBe(19); // every vehicle but the barn find, which is never worked on while it is one
    expect(having('exhaustJoint')).toEqual(having('exhaust'));
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    for (const { id, model } of await buildAllModels()) {
      for (const kind of EXHAUST_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) expect(model.getObjectByName(spec.parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
      }
      // Where there is a can, it is the silencer itself that is named, so it glows; only the Finch and the Vauclair have just a pipe.
      expect(!!model.getObjectByName('silencer').isMesh, id).toBe(!['finch', 'vauclair'].includes(id));
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of EXHAUST_KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    for (const id of having('packing')) expect(doRight(job(id, 'packing')).used, id).toEqual(['spanner10@silencer', 'hand@silencer', 'hand@silencer', 'spanner10@silencer']);
    for (const id of having('exhaust')) expect(doRight(job(id, 'exhaust')).used, id).toEqual(['hand@silencer', 'spanner13@exhaustJoint', 'hand@silencer', 'spanner13@exhaustJoint']);
    for (const id of having('exhaustJoint')) {
      expect(doRight(job(id, 'exhaustJoint')).used, id).toEqual(['hand@exhaustJoint', 'spanner13@exhaustJoint', 'hand@exhaustJoint', 'hand@exhaustJoint', 'spanner13@exhaustJoint']);
    }
    expect(jobSpec('hornet', 'packing').steps.wrap.kit).toBe('silencer packing');
    expect(jobSpec('tor', 'exhaust').steps.patch.kit).toBe('exhaust bandage');
    expect(jobSpec('hartley', 'exhaustJoint').steps.paste.kit).toBe('exhaust paste');
    expect(jobSpec('farm300', 'exhaustJoint').shows).toEqual([]); // outside the bodywork: nothing drawn through
    expect(job('griffin', 'exhaustJoint').guide()).toMatchObject({ text: 'Start it cold and hold a rag over the exhaust joint: feel where it blows', name: 'exhaust joint', where: 'where the pipe goes into the front of the can' });
    expect(job('tz65', 'packing').guide()).toMatchObject({ name: 'silencer', tool: '10 mm spanner' });
  });

  it('a wrong tool slips: the 13 mm spanner on the silencer bolts, the 10 mm on the clamp, and a held one rounds them', () => {
    for (const id of having('packing')) {
      const h = job(id, 'packing');
      expect(types(use(h, 'spanner13', 'silencer')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(h.step.id, id).toBe('off'); // nothing was undone
    }
    for (const id of having('exhaust')) {
      for (const step of ['clamps', 'refit']) expect(types(upTo(id, 'exhaust', step).use('spanner10', 'exhaustJoint')), `${id} ${step}`).toEqual(['slip']);
    }
    for (const id of having('exhaustJoint')) {
      for (const step of ['clamp', 'tight']) expect(types(upTo(id, 'exhaustJoint', step).use('spanner10', 'exhaustJoint')), `${id} ${step}`).toEqual(['slip']);
      // The paste and pushing it home are by hand: a tool in your hands is put down first.
      expect(types(upTo(id, 'exhaustJoint', 'home').use('flatScrewdriver', 'exhaustJoint')), id).toEqual(['handsFull']);
    }
  });

  it('too much force: the packing rammed and the bandage split are forced, and the clamp done up too hard strips', () => {
    const forced = (h, part) => {
      use(h, null, part);
      return hold(h, 3).find((e) => e.type === 'forced')?.text;
    };
    for (const id of having('packing')) {
      const h = upTo(id, 'packing', 'wrap');
      expect(forced(h, 'silencer'), id).toMatch(/Rammed in too tight/);
      expect(h.job.botched, id).toBe(true);
    }
    for (const id of having('exhaust')) {
      expect(forced(upTo(id, 'exhaust', 'patch'), 'silencer'), id).toMatch(/bandage has split/);
      const h = upTo(id, 'exhaust', 'refit');
      use(h, 'spanner13', 'exhaustJoint');
      expect(types(hold(h, 2)), id).toContain('stripped');
      expect(h.strippedText, id).toMatch(/rattle loose/);
    }
    for (const id of having('exhaustJoint')) {
      const h = upTo(id, 'exhaustJoint', 'tight');
      use(h, 'spanner13', 'exhaustJoint');
      expect(types(hold(h, 2)), id).toContain('stripped');
      expect(h.strippedText, id).toMatch(/blow again/);
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    expect(early(job('hornet', 'packing'), null, 'silencer')).toBe('Undo the silencer first');
    expect(early(upTo('tz65', 'packing', 'old'), 'spanner10', 'silencer')).toBe('Pack it first');
    expect(early(job('farm300', 'exhaust'), 'spanner13', 'exhaustJoint')).toBe('Look along the exhaust first');
    expect(early(upTo('farm300', 'exhaust', 'clamps'), null, 'silencer')).toBe('Slacken the clamp first');
    expect(early(upTo('tor', 'exhaust', 'patch'), 'spanner13', 'exhaustJoint')).toBe('Wrap the hole first');
    expect(early(job('griffin', 'exhaustJoint'), 'spanner13', 'exhaustJoint')).toBe('Feel where it blows first');
    expect(early(upTo('hartley', 'exhaustJoint', 'clamp'), null, 'exhaustJoint')).toBe('Slacken the clamp first');
    expect(early(upTo('plover', 'exhaustJoint', 'paste'), 'spanner13', 'exhaustJoint')).toBe('Push the joint home first');
    const h = upTo('yak', 'exhaustJoint', 'home');
    expect(early(h, null, 'exhaustJoint')).toBeUndefined(); // in its turn, it goes
    expect(h.step.id).toBe('tight');
  });

  it('the bench jobs still finish the same: the silencer quiet, the hole patched, the joint sealed', () => {
    const fault = () => {
      const f = { levels: {}, started: {}, fix: (k) => delete f.levels[k], leave: (k, l) => (f.levels[k] = l) };
      return f;
    };
    const p = job('asp', 'packing');
    doRight(p);
    const engine = { silencerBlown: 0.9 };
    expect(finishJob(p.job, { engine, faults: fault(), fuel: {} })).toMatch(/quiet again/);
    expect(engine.silencerBlown).toBe(0);
    const x = job('crag', 'exhaust');
    doRight(x);
    const fx = fault();
    fx.levels.exhaustHole = 0.8;
    finishJob(x.job, { engine: {}, faults: fx, fuel: {} }, DEFAULT_BENCH_PARAMS);
    expect(fx.levels.exhaustHole).toBeUndefined();
    const j = job('finch', 'exhaustJoint');
    doRight(j);
    const fj = fault();
    fj.levels.exhaustBlow = 0.8;
    expect(finishJob(j.job, { engine: {}, faults: fj, fuel: {} })).toMatch(/pasted and clamped/);
    expect(fj.levels.exhaustBlow).toBeUndefined();
  });
});

// Inside the engine by hand (#1464): a two-stroke's top end rebuilt, the Hornet's big-bore kit fitted and a four-stroke's valve clearances
// set, each with its right tools on its right parts.
describe('inside the engine by hand: the top end, the big-bore kit and the valves (#1464)', () => {
  const INSIDE_KINDS = ['topEnd', 'bore', 'valves'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);
  const TWO_STROKES = ['adder', 'asp', 'hornet', 'plover', 't185', 'tz65'];
  const FOUR_STROKES = ['bruin', 'clipper', 'crag', 'farm300', 'finch', 'griffin', 'hartley', 'rb300', 'shepherd', 'tor', 'ursa', 'vauclair', 'yak'];

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine }, scuff: 1 }; // scuffed, so a two-stroke's top end is worth pulling down
      for (const kind of INSIDE_KINDS) expect(!!jobSpec(spec.id, kind), `${spec.id} ${kind}`).toBe(jobAvailable(kind, engine));
    }
    expect(having('topEnd').sort()).toEqual(TWO_STROKES);
    expect(having('bore')).toEqual(['hornet']); // the only engine a kit is made for
    expect(having('valves').sort()).toEqual(FOUR_STROKES);
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { buildBedBay } = await import('../src/vehicle/yakBay.ts');
    for (const { id, model } of await buildAllModels()) {
      if (id === 'yak') buildBedBay(model.getObjectByName('bodyRoot')); // its engine under the bed, built the first time the bed tips
      for (const kind of INSIDE_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) expect(model.getObjectByName(spec.parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
      }
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of INSIDE_KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    for (const id of having('topEnd')) {
      expect(doRight(job(id, 'topEnd')).used, id).toEqual(['socketSet@headNuts', 'hand@barrel', 'hand@piston', 'hand@barrel', 'socketSet@headNuts']); // the look follows the barrel off
    }
    expect(doRight(job('hornet', 'bore')).used).toEqual(['socketSet@headNuts', 'hand@barrel', 'hand@piston', 'hand@barrel', 'socketSet@headNuts']);
    expect(jobSpec('hornet', 'bore').steps.fit.kit).toBe('big-bore kit');
    for (const id of having('valves')) {
      const cover = JOB_SPECS[id].parts.tappetCovers ? 'spanner10@tappetCovers' : 'spanner10@rockerCover';
      const used = ['socketSet@crankNut', 'feelerGauge@valveAdjusters', 'spanner10@valveAdjusters', 'flatScrewdriver@valveAdjusters', 'spanner10@valveAdjusters'];
      expect(doRight(job(id, 'valves')).used, id).toEqual([cover, ...used, cover]);
    }
    expect(['farm300', 'bruin', 'rb300', 'ursa', 'shepherd'].every((id) => JOB_SPECS[id].parts.tappetCovers)).toBe(true); // a quad's and a bike's round caps
    expect(JOB_SPECS.hartley.parts.crankNut.fixing.size).toBe(27);
    expect(job('tz65', 'topEnd').guide()).toMatchObject({ name: 'head nuts', tool: 'socket set', where: 'on top of the cylinder head' });
    expect(job('tor', 'valves').guide()).toMatchObject({ text: 'Take the rocker cover off', name: 'rocker cover', tool: '10 mm spanner' });
    expect(upTo('farm300', 'valves', 'gap').guide()).toMatchObject({ name: 'valve adjusters', tool: 'flat screwdriver' });
    expect(job('ursa', 'valves').guide()).toMatchObject({ text: 'Take the tappet covers off', name: 'tappet covers', tool: '10 mm spanner' });
  });

  it('the old piston comes out to look at once the barrel is off', () => {
    const h = upTo('asp', 'topEnd', 'barrel');
    const out = use(h, null, 'barrel');
    out.push(...hold(h, h.job.needSeconds + 0.05));
    expect(out.find((e) => e.type === 'look')).toMatchObject({ part: 'piston' });
    expect(h.step.id).toBe('piston');
  });

  it('a wrong tool slips: a spanner on the head nuts, the crank nut or the adjusters, and held on it rounds them', () => {
    for (const id of having('topEnd')) {
      for (const tool of ['spanner10', 'spanner13']) {
        const h = job(id, 'topEnd');
        expect(types(use(h, tool, 'headNuts')), `${id} ${tool}`).toEqual(['slip']);
        expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
        expect(h.step.id, id).toBe('head'); // nothing was undone
      }
      expect(types(upTo(id, 'topEnd', 'tight').use('spanner13', 'headNuts')), id).toEqual(['slip']);
    }
    expect(types(upTo('hornet', 'bore', 'tight').use('spanner10', 'headNuts'))).toEqual(['slip']);
    for (const id of having('valves')) {
      expect(types(upTo(id, 'valves', 'top').use('spanner13', 'crankNut')), id).toEqual(['slip']);
      for (const step of ['nut', 'gap', 'lock']) expect(types(upTo(id, 'valves', step).use('spanner13', 'valveAdjusters')), `${id} ${step}`).toEqual(['slip']);
      // The cross-head goes nowhere the flat one turns the adjusters; and the barrel and piston are done by hand: a tool is put down first.
      expect(types(upTo(id, 'valves', 'gap').use('crossScrewdriver', 'valveAdjusters')), id).toEqual(['wrongTool']);
    }
    expect(types(upTo('t185', 'topEnd', 'barrel').use('spanner10', 'barrel'))).toEqual(['handsFull']);
  });

  it('too much force: a ring snaps forcing the barrel, the adjusters pinch the gauge, and a head nut or a locknut strips', () => {
    const forced = (h, tool, part) => {
      use(h, tool, part);
      return hold(h, 3).find((e) => e.type === 'forced')?.text;
    };
    for (const id of having('topEnd')) {
      const h = upTo(id, 'topEnd', 'refit');
      expect(forced(h, null, 'barrel'), id).toMatch(/a ring has snapped/);
      expect(h.job.botched, id).toBe(true);
      const t = upTo(id, 'topEnd', 'tight');
      use(t, 'socketSet', 'headNuts');
      expect(types(hold(t, 2)), id).toContain('stripped');
      expect(t.strippedText, id).toMatch(/head stud's thread has stripped/);
    }
    expect(forced(upTo('hornet', 'bore', 'fit'), null, 'barrel')).toMatch(/a ring has snapped/);
    for (const id of having('valves')) {
      const g = upTo(id, 'valves', 'gap');
      expect(forced(g, 'flatScrewdriver', 'valveAdjusters'), id).toMatch(/pinched tight/);
      expect(g.job.outcome('gap'), id).toBe('over');
      const l = upTo(id, 'valves', 'lock');
      use(l, 'spanner10', 'valveAdjusters');
      expect(types(hold(l, 2)), id).toContain('stripped');
      expect(l.strippedText, id).toMatch(/creep back wide/);
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    expect(early(job('hornet', 'topEnd'), null, 'barrel')).toBe('Take the head off first');
    expect(early(job('tz65', 'topEnd'), null, 'piston')).toBe('Ease the barrel off first');
    expect(early(upTo('plover', 'topEnd', 'piston'), null, 'barrel')).toBe('Fit the new piston and rings first');
    expect(early(upTo('adder', 'topEnd', 'refit'), 'socketSet', 'headNuts')).toBe('Ease the barrel back down first');
    expect(early(upTo('hornet', 'bore', 'barrel'), null, 'piston')).toBe('Slide the old barrel off first');
    expect(early(upTo('hornet', 'bore', 'rings'), null, 'barrel')).toBe("Put the rings on the kit's piston first");
    expect(early(job('farm300', 'valves'), 'socketSet', 'crankNut')).toBe('Take the tappet covers off first');
    expect(early(job('griffin', 'valves'), 'socketSet', 'crankNut')).toBe('Take the rocker cover off first');
    expect(early(upTo('hartley', 'valves', 'top'), 'feelerGauge', 'valveAdjusters')).toBe('Turn it over to the top first');
    expect(early(upTo('yak', 'valves', 'look'), 'flatScrewdriver', 'valveAdjusters')).toBe('Slacken the locknuts first');
    expect(early(upTo('shepherd', 'valves', 'gap'), 'spanner10', 'tappetCovers')).toBe('Do the locknuts up first');
    const h = upTo('clipper', 'valves', 'look');
    expect(early(h, 'feelerGauge', 'valveAdjusters')).toBeUndefined(); // in its turn, it goes
    expect(h.step.id).toBe('nut');
  });

  it('the bench jobs still finish the same: a new piston in, the kit fitted, the valves set; a snapped ring or a stripped locknut said', () => {
    const faults = () => {
      const f = { levels: {}, started: {}, kept: {}, fix: (k) => delete f.levels[k], leave: (k, l) => (f.levels[k] = l) };
      return f;
    };
    const engine = () => ({ params: { strokes: 2, wearMax: 1, boreKit: 1 }, scuff: 0.6, wear: 0.5, seized: false });
    const t = job('t185', 'topEnd');
    doRight(t);
    const e = engine();
    expect(finishJob(t.job, { engine: e, faults: faults(), fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/New piston and rings in/);
    expect(e.scuff).toBe(0);
    const snapped = upTo('t185', 'topEnd', 'refit');
    use(snapped, null, 'barrel');
    hold(snapped, 3);
    doRight(snapped);
    expect(finishJob(snapped.job, { engine: engine(), faults: faults(), fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/a ring snapped/);
    const b = job('hornet', 'bore');
    doRight(b);
    const be = engine();
    expect(finishJob(b.job, { engine: be, faults: faults(), fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/Big-bore kit fitted/);
    expect(be.bore).toBe(1);
    const v = job('finch', 'valves');
    doRight(v);
    const fv = faults();
    fv.levels.valves = 0.7;
    expect(finishJob(v.job, { engine: {}, faults: fv, fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/tick has gone/);
    expect(fv.levels.valves).toBeUndefined();
    const l = upTo('finch', 'valves', 'lock');
    use(l, 'spanner10', 'valveAdjusters');
    hold(l, 2);
    doRight(l);
    const fl = faults();
    expect(finishJob(l.job, { engine: {}, faults: fl, fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/still a bit wide/);
    expect(fl.levels.valves).toBe(DEFAULT_BENCH_PARAMS.valvesBotchedLevel);
  });
});

// The engine out and in by hand (#1465): the engine mounts renewed, the sump gasket renewed from the pit, the barn find's engine taken out
// and a spare fitted, each with its right tools on its right parts.
describe('the engine out and in by hand: the mounts, the sump gasket and the spare engine (#1465)', () => {
  const KINDS = ['mounts', 'gasket', 'pull', 'swap'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]).sort();
  const forced = (h, tool, part) => {
    use(h, tool, part);
    return hold(h, 3).find((e) => e.type === 'forced' || e.type === 'stripped');
  };

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    const { hasSump } = await import('../src/vehicle/sump.ts');
    const { engineFamily } = await import('../src/vehicle/engineSwap.ts');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine } };
      expect(!!jobSpec(spec.id, 'mounts'), `${spec.id} mounts`).toBe(jobAvailable('mounts', engine));
      expect(!!jobSpec(spec.id, 'gasket'), `${spec.id} gasket`).toBe(hasSump(spec.engine)); // shedJobWhyNot: only a sump has a gasket to weep
      expect(!!jobSpec(spec.id, 'swap'), `${spec.id} swap`).toBe(!!engineFamily(spec, spec.engine)); // engineWhyNot: no spare fits one with no family
    }
    expect(having('mounts')).toEqual([...ALL_SPECS.map((s) => s.id), 'rusty'].sort());
    expect(having('pull')).toEqual(['rusty']); // only the barn find's engine comes out (bench.js engineWhyNot)
    expect(having('swap')).toContain('rusty');
    expect(having('gasket').length).toBe(14); // the thirteen with a sump and the barn find, which has one when it was a four-stroke
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model, and on every regular quad for the barn find", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { buildBedBay } = await import('../src/vehicle/yakBay.ts');
    const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.ts');
    const rustyParts = new Set(KINDS.flatMap((k) => Object.values(jobSpec('rusty', k)?.steps ?? {}).map((a) => JOB_SPECS.rusty.parts[a.on].node)));
    for (const { id, model } of await buildAllModels()) {
      if (id === 'yak') buildBedBay(model.getObjectByName('bodyRoot'));
      for (const kind of KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) expect(model.getObjectByName(spec.parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
      }
      if (QUAD_SPECS.some((s) => s.id === id)) for (const node of rustyParts) expect(model.getObjectByName(node), `rusty as a ${id}: ${node}`).toBeTruthy();
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    for (const id of having('mounts')) {
      expect(doRight(job(id, 'mounts')).used, id).toEqual(['hand@sump', 'socketSet@engineMounts', 'hand@engineMounts', 'hand@sump', 'socketSet@engineMounts']);
    }
    for (const id of having('gasket')) {
      expect(doRight(job(id, 'gasket')).used, id).toEqual(['hand@sump', 'hand@sump', 'spanner10@sump', 'flatScrewdriver@sump', 'hand@sump', 'spanner10@sump', 'hand@sump']);
    }
    expect(doRight(job('rusty', 'pull')).used).toEqual(['hand@sump', 'spanner13@exhaustJoint', 'socketSet@engineMounts', 'hand@engineTop', 'hand@engineTop']);
    for (const id of having('swap')) {
      expect(doRight(job(id, 'swap')).used, id).toEqual(['hand@engineMounts', 'hand@engineTop', 'socketSet@engineMounts', 'spanner13@exhaustJoint', 'hand@engineTop']);
    }
    expect(JOB_SPECS.hartley.parts.engineMounts.fixing.size).toBe(19);
    expect(JOB_SPECS.farm300.parts.engineMounts.fixing.size).toBe(14);
    expect(job('farm300', 'mounts').guide()).toMatchObject({ name: 'sump', kit: 'jack', where: 'under the crankcase' });
    expect(upTo('tor', 'mounts', 'bolts').guide()).toMatchObject({ name: 'engine mounts', tool: 'socket set' });
    expect(upTo('finch', 'gasket', 'scrape').guide()).toMatchObject({ name: 'sump', tool: 'flat screwdriver', text: 'Scrape the old gasket off both faces' });
    expect(upTo('rusty', 'pull', 'hoist').guide()).toMatchObject({ name: 'engine', kit: 'hoist' });
    expect(upTo('hornet', 'swap', 'hook').guide()).toMatchObject({ name: 'exhaust joint', tool: '13 mm spanner' });
  });

  it('a wrong tool slips: a spanner on the mount bolts, the 13 mm on the sump bolts, the 10 mm on the clamp, and held on it rounds them', () => {
    for (const id of having('mounts')) {
      for (const tool of ['spanner10', 'spanner13']) {
        const h = upTo(id, 'mounts', 'bolts');
        expect(types(use(h, tool, 'engineMounts')), `${id} ${tool}`).toEqual(['slip']);
        expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
        expect(h.step.id, id).toBe('bolts'); // nothing was undone
      }
    }
    for (const id of having('gasket')) {
      expect(types(upTo(id, 'gasket', 'bolts').use('spanner13', 'sump')), id).toEqual(['slip']);
      expect(types(upTo(id, 'gasket', 'tight').use('spanner13', 'sump')), id).toEqual(['slip']);
    }
    expect(types(upTo('rusty', 'pull', 'exhaust').use('spanner10', 'exhaustJoint'))).toEqual(['slip']);
    expect(types(upTo('rusty', 'pull', 'bolts').use('spanner13', 'engineMounts'))).toEqual(['slip']);
    for (const id of having('swap')) expect(types(upTo(id, 'swap', 'mounts').use('spanner13', 'engineMounts')), id).toEqual(['slip']);
    // The jack and the hoist are worked with empty hands: a tool is put down first.
    expect(types(job('tor', 'mounts').use('socketSet', 'sump'))).toEqual(['handsFull']);
    expect(types(upTo('farm300', 'swap', 'lower').use('spanner13', 'engineTop'))).toEqual(['handsFull']);
  });

  it('too much force: a mount bolt or a sump bolt strips, the engine swings on the hoist or knocks the frame, the clamp strips', () => {
    for (const id of having('mounts')) {
      const h = upTo(id, 'mounts', 'tight');
      expect(forced(h, 'socketSet', 'engineMounts'), id).toMatchObject({ type: 'stripped' });
      expect(h.strippedText, id).toMatch(/mount bolt's thread has stripped/);
    }
    for (const id of having('gasket')) {
      const h = upTo(id, 'gasket', 'tight');
      expect(forced(h, 'spanner10', 'sump'), id).toMatchObject({ type: 'stripped' });
      expect(h.strippedText, id).toMatch(/sump bolt's thread has stripped/);
    }
    const p = upTo('rusty', 'pull', 'hoist');
    expect(forced(p, null, 'engineTop')?.text).toMatch(/swung on the hoist/);
    expect(p.job.botched).toBe(true);
    for (const id of having('swap')) {
      expect(forced(upTo(id, 'swap', 'lower'), null, 'engineTop')?.text, id).toMatch(/chipped the paint/);
      expect(forced(upTo(id, 'swap', 'mounts'), 'socketSet', 'engineMounts'), id).toMatchObject({ type: 'stripped' });
      const c = upTo(id, 'swap', 'hook');
      expect(forced(c, 'spanner13', 'exhaustJoint'), id).toMatchObject({ type: 'stripped' });
      expect(c.strippedText, id).toMatch(/exhaust will blow/);
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
    expect(early(job('farm300', 'mounts'), 'socketSet', 'engineMounts')).toBe('Put the jack under the sump first');
    expect(early(upTo('hartley', 'mounts', 'bolts'), null, 'engineMounts')).toBe('Undo the mount bolts first');
    expect(early(upTo('tz65', 'mounts', 'swap'), null, 'sump')).toBe('Drop the new rubbers in first');
    expect(early(upTo('griffin', 'mounts', 'lower'), 'socketSet', 'engineMounts')).toBe('Let the engine down on to them first');
    expect(early(job('tor', 'gasket'), 'spanner10', 'sump')).toBe('Drain the oil first');
    expect(early(upTo('yak', 'gasket', 'bolts'), 'flatScrewdriver', 'sump')).toBe('Undo the sump bolts and drop the pan first');
    expect(early(upTo('crag', 'gasket', 'scrape'), null, 'sump')).toBe('Scrape the old gasket off first'); // the new gasket by hand, before it is scraped
    expect(early(job('rusty', 'pull'), 'spanner13', 'exhaustJoint')).toBe('Drain the oil first');
    expect(early(upTo('rusty', 'pull', 'exhaust'), 'socketSet', 'engineMounts')).toBe('Undo the exhaust first');
    expect(early(upTo('rusty', 'pull', 'bolts'), null, 'engineTop')).toBe('Undo the engine mounts first');
    expect(early(job('bruin', 'swap'), 'socketSet', 'engineMounts')).toBe('Let the engine down into the frame first');
    expect(early(upTo('clipper', 'swap', 'mounts'), 'spanner13', 'exhaustJoint')).toBe('Bolt it to the mounts first');
    const h = upTo('vauclair', 'gasket', 'gasket');
    expect(early(h, null, 'sump')).toBeUndefined(); // in its turn, it goes
    expect(h.step.id).toBe('tight');
  });

  it('the bench jobs still finish the same: mounts in, the gasket dry, the engine out and a spare in; a stripped bolt said', () => {
    const faults = () => {
      const f = { levels: {}, started: {}, kept: {}, fix: (k) => delete f.levels[k], leave: (k, l) => (f.levels[k] = l) };
      return f;
    };
    const m = job('t185', 'mounts');
    doRight(m);
    const fm = faults();
    fm.levels.mounts = 0.6;
    expect(finishJob(m.job, { engine: {}, faults: fm, fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/runs smoothly again/);
    expect(fm.levels.mounts).toBeUndefined();
    const ms = upTo('t185', 'mounts', 'tight');
    forced(ms, 'socketSet', 'engineMounts');
    const fms = faults();
    expect(finishJob(ms.job, { engine: {}, faults: fms, fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/thread stripped/);
    expect(fms.levels.mounts).toBe(DEFAULT_BENCH_PARAMS.botchedLevel);
    const g = job('hartley', 'gasket');
    doRight(g);
    const fg = faults();
    fg.levels.gasket = 0.5;
    expect(finishJob(g.job, { engine: {}, faults: fg, fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/sump stays dry/);
    const gs = upTo('hartley', 'gasket', 'tight');
    forced(gs, 'spanner10', 'sump');
    doRight(gs);
    expect(finishJob(gs.job, { engine: {}, faults: faults(), fuel: {} }, DEFAULT_BENCH_PARAMS)).toMatch(/sump bolt's thread stripped/);
    const calls = [];
    const target = { engine: {}, pullEngine: () => (calls.push('pull'), 'out'), fitEngine: (fit) => (calls.push(fit), 'in') };
    const p = job('rusty', 'pull');
    doRight(p);
    expect(finishJob(p.job, target, DEFAULT_BENCH_PARAMS)).toBe('out');
    const s = job('asp', 'swap');
    doRight(s);
    finishJob(s.job, target, DEFAULT_BENCH_PARAMS);
    const sx = upTo('asp', 'swap', 'hook');
    forced(sx, 'spanner13', 'exhaustJoint');
    doRight(sx);
    const fx = faults();
    expect(finishJob(sx.job, { ...target, faults: fx }, DEFAULT_BENCH_PARAMS)).toMatch(/blows at the joint/); // a stripped clamp: bolted down true, but it blows
    expect(fx.levels.exhaustBlow).toBe(DEFAULT_BENCH_PARAMS.botchedLevel);
    const sl = upTo('asp', 'swap', 'lower');
    forced(sl, null, 'engineTop');
    doRight(sl);
    finishJob(sl.job, { ...target, faults: faults() }, DEFAULT_BENCH_PARAMS);
    expect(calls).toEqual(['pull', 1, 1, 0.5]);
  });
});

describe('the drive by hand: the chain, the belt, the throttle cable and the clutch (#1466)', () => {
  const KINDS = ['chain', 'chainWash', 'belt', 'newBelt', 'cable', 'clutch'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]).sort();
  const forced = (h, tool, part) => {
    use(h, tool, part);
    return hold(h, 3).find((e) => e.type === 'forced' || e.type === 'stripped');
  };
  const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    const { faultKindsFor } = await import('../src/vehicle/faults.ts');
    const { shedJobWhyNot } = await import('../src/workshop/shedJobs.ts');
    const { servicePlan } = await import('../src/workshop/service.ts');
    for (const spec of ALL_SPECS) {
      const kinds = faultKindsFor({ ...spec, fuel: spec.fuel ?? {} });
      const engine = { params: { ...spec.engine } };
      const chain = kinds.has('chain');
      const belt = kinds.has('belt');
      const clutch = kinds.has('clutch');
      // As bench.js asks jobAvailable: the chain's from hasChain, the clutch's from hasClutch, a new belt's from a belt it can have.
      expect(!!jobSpec(spec.id, 'chain'), `${spec.id} chain`).toBe(jobAvailable('chain', engine, DEFAULT_BENCH_PARAMS, chain));
      expect(!!jobSpec(spec.id, 'clutch'), `${spec.id} clutch`).toBe(jobAvailable('clutch', engine, DEFAULT_BENCH_PARAMS, chain, true, clutch));
      expect(!!jobSpec(spec.id, 'newBelt'), `${spec.id} newBelt`).toBe(jobAvailable('newBelt', engine, DEFAULT_BENCH_PARAMS, chain, true, clutch, null, null, null, null, belt));
      expect(!!jobSpec(spec.id, 'cable'), `${spec.id} cable`).toBe(jobAvailable('cable', engine) && kinds.has('cable'));
      expect(!!jobSpec(spec.id, 'chainWash'), `${spec.id} chainWash`).toBe(shedJobWhyNot('chainWash', { have: () => true, hasChain: chain }) === null);
      expect(!!jobSpec(spec.id, 'belt'), `${spec.id} belt`).toBe(servicePlan({ hasChain: chain, hasBelt: belt && !chain }).includes('belt')); // service.js factsOf
    }
    expect(having('chain')).toEqual(['hornet', 'plover', 'shepherd', 't185', 'tz65']);
    expect(having('chainWash')).toEqual(having('chain'));
    expect(having('newBelt')).toEqual(['adder', 'asp', 'bruin', 'clipper', 'tz65', 'ursa', 'yak']);
    expect(having('belt')).toEqual(['adder', 'asp', 'bruin', 'clipper', 'ursa', 'yak']); // the mini moto's chain is serviced, not its belt
    expect(having('clutch')).toEqual(['farm300', 'hornet', 'plover', 'rb300', 'shepherd', 't185']);
    expect(having('cable')).toEqual(ALL_SPECS.map((s) => s.id).sort()); // the barn find's jobs are its own until it is done up
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { buildBedBay } = await import('../src/vehicle/yakBay.ts');
    for (const { id, model } of await buildAllModels()) {
      if (id === 'yak') buildBedBay(model.getObjectByName('bodyRoot'));
      for (const kind of KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) if (!spec.parts[a.on].fixture) expect(model.getObjectByName(spec.parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
      }
    }
  });

  it('the throttle cable is on the right of the bars on everything with bars, and each drive part is named once on a model', async () => {
    const THREE = await import('three');
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { buildBedBay } = await import('../src/vehicle/yakBay.ts');
    for (const { id, model } of await buildAllModels()) {
      if (id === 'yak') buildBedBay(model.getObjectByName('bodyRoot'));
      model.updateMatrixWorld(true);
      const names = [];
      model.traverse((o) => ['throttleCable', 'chainGuard', 'rearAxle', 'chainAdjuster', 'beltCover', 'driveBelt', 'clutchCover', 'clutchPlates'].includes(o.name) && names.push(o.name));
      expect(new Set(names).size, `${id}: ${names}`).toBe(names.length);
      const cable = model.getObjectByName('throttleCable');
      // Where the job points: a drawn cable's middle (handJobHost.js proxyFor), or a marker's place.
      const local = cable.isMesh ? (cable.geometry.computeBoundingSphere(), cable.geometry.boundingSphere.center.clone().applyMatrix4(cable.matrix)) : cable.position.clone();
      if (cable.parent.name === 'handlebars') expect(local.x, `${id}'s cable`).toBeLessThan(-0.05); // -x is the right, the throttle's side
      expect(cable.parent.localToWorld(local.clone()).y, `${id}'s cable`).toBeGreaterThan(0.3);
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    const want = {
      chain: ['spanner10@chainGuard', 'hand@chain', 'socketSet@rearAxle', 'spanner13@chainAdjuster', 'hand@chain', 'socketSet@rearAxle', 'spanner10@chainGuard'],
      chainWash: ['spanner10@chainGuard', 'hand@chain', 'hand@washer', 'hand@washer', 'spanner10@chainGuard'],
      belt: ['socketSet@beltCover', 'hand@belt', 'hand@belt', 'hand@belt', 'socketSet@beltCover'],
      newBelt: ['socketSet@beltCover', 'hand@belt', 'hand@belt', 'socketSet@beltCover'],
      cable: ['pliers@throttleCable', 'hand@throttleCable', 'hand@throttleCable', 'spanner10@throttleCable'],
      clutch: ['spanner10@clutchCover', 'hand@clutch', 'spanner10@clutch', 'spanner10@clutch', 'spanner10@clutchCover'],
    };
    for (const kind of KINDS) for (const id of having(kind)) expect(doRight(job(id, kind)).used, `${id} ${kind}`).toEqual(want[kind]);
    expect(JOB_SPECS.hornet.parts.rearAxle.fixing).toEqual({ size: 30, tool: 'socketSet' });
    expect(JOB_SPECS.plover.parts.rearAxle.fixing).toEqual({ size: 22, tool: 'socketSet' });
    expect(job('hornet', 'chain').guide()).toMatchObject({ name: 'chainguard', tool: '10 mm spanner' });
    expect(upTo('t185', 'chain', 'adjust').guide()).toMatchObject({ name: 'chain adjuster', tool: '13 mm spanner' });
    expect(upTo('tz65', 'chain', 'oil').guide()).toMatchObject({ name: 'chain', kit: 'chain oil' });
    expect(upTo('shepherd', 'chainWash', 'wash').guide()).toMatchObject({ name: 'parts washer', kit: 'parts washer' });
    expect(job('bruin', 'newBelt').guide()).toMatchObject({ name: 'belt cover', tool: 'socket set', where: 'on the left of the engine' });
    expect(upTo('yak', 'belt', 'tension').guide()).toMatchObject({ name: 'drive belt', where: 'under the belt cover, round the pulleys' });
    expect(job('farm300', 'cable').guide()).toMatchObject({ text: 'Undo the cable at the throttle lever', name: 'throttle cable', tool: 'pliers' });
    expect(job('plover', 'cable').guide()).toMatchObject({ text: 'Undo the cable at the twist grip' });
    expect(job('hartley', 'cable').guide()).toMatchObject({ text: 'Undo the cable at the hand throttle', where: 'at the hand throttle, under the steering wheel' });
    expect(upTo('tor', 'cable', 'play').guide()).toMatchObject({ text: 'Set the free play at the carb: a little, not none', tool: '10 mm spanner' });
    expect(job('crag', 'cable').guide()).toMatchObject({ text: 'Undo the cable at the injection pump' });
    expect(upTo('rb300', 'clutch', 'out').guide()).toMatchObject({ name: 'clutch plates', tool: '10 mm spanner' });
  });

  it('a wrong tool slips: on the guard, the axle nuts, the adjusters, the belt cover, the cable locknut and the clutch, and held on it rounds them', () => {
    const slips = (h, tool, part) => types(use(h, tool, part));
    for (const id of having('chain')) {
      expect(slips(job(id, 'chain'), 'spanner13', 'chainGuard'), id).toEqual(['slip']); // undone in one go: it slips off
      expect(slips(job(id, 'chainWash'), 'spanner13', 'chainGuard'), id).toEqual(['slip']);
      for (const tool of ['spanner10', 'spanner13']) {
        const h = upTo(id, 'chain', 'axle');
        expect(slips(h, tool, 'rearAxle'), `${id} ${tool}`).toEqual(['slip']);
        expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
        expect(h.step.id, id).toBe('axle'); // nothing was undone
      }
      expect(slips(upTo(id, 'chain', 'adjust'), 'spanner10', 'chainAdjuster'), id).toEqual(['slip']);
    }
    for (const id of having('newBelt')) {
      const h = job(id, 'newBelt');
      expect(slips(h, 'spanner10', 'beltCover'), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
    }
    for (const id of having('belt')) expect(slips(job(id, 'belt'), 'spanner13', 'beltCover'), id).toEqual(['slip']);
    for (const id of having('cable')) {
      expect(slips(upTo(id, 'cable', 'play'), 'spanner13', 'throttleCable'), id).toEqual(['slip']);
      expect(slips(job(id, 'cable'), 'spanner10', 'throttleCable'), id).toEqual(['early']); // the nipple wants the pliers: the spanner's turn is the free play
    }
    for (const id of having('clutch')) {
      expect(slips(job(id, 'clutch'), 'spanner13', 'clutchCover'), id).toEqual(['slip']);
      const h = upTo(id, 'clutch', 'out');
      expect(slips(h, 'spanner13', 'clutch'), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
    }
    // The same holds on the earlier jobs' fixings undone in one go: a wrong spanner on the wheel nuts putting a wheel back slips (#1466).
    const tyre = job('farm300', 'tyre');
    for (let guard = 0; tyre.step.id !== 'on' && guard < 10; guard++) {
      const a = tyre.act;
      use(tyre, a.with === HAND ? null : a.with, a.on);
      if (tyre.holding) hold(tyre, tyre.job.needSeconds + 0.05);
    }
    expect(slips(tyre, 'spanner13', 'wheelNuts')).toEqual(['slip']);
    // The chain, the belt and the oil are by hand: a tool in your hands is put down first.
    expect(types(upTo('hornet', 'chain', 'look').use('socketSet', 'chain'))).toEqual(['handsFull']);
    expect(types(upTo('bruin', 'newBelt', 'fit').use('socketSet', 'belt'))).toEqual(['handsFull']);
  });

  it('too much force: the chain drawn bar tight or flooded with oil, an axle nut, a cover bolt or a spring bolt strips, the cable flooded or left with no play', () => {
    for (const id of having('chain')) {
      const a = upTo(id, 'chain', 'adjust');
      expect(forced(a, 'spanner13', 'chainAdjuster'), id).toMatchObject({ type: 'forced', text: expect.stringMatching(/bar tight/) });
      expect(a.job.botched, id).toBe(true);
      expect(forced(upTo(id, 'chain', 'oil'), null, 'chain')?.text, id).toMatch(/flung all over the wheel/);
      const t = upTo(id, 'chain', 'tight');
      expect(forced(t, 'socketSet', 'rearAxle'), id).toMatchObject({ type: 'stripped' });
      expect(t.strippedText, id).toMatch(/axle nut's thread has stripped/);
      expect(forced(upTo(id, 'chainWash', 'wash'), null, 'washer')?.text, id).toMatch(/solvent/);
      expect(forced(upTo(id, 'chainWash', 'oil'), null, 'washer')?.text, id).toMatch(/fling off/);
    }
    for (const id of having('belt')) expect(forced(upTo(id, 'belt', 'tension'), null, 'belt')?.text, id).toMatch(/squeal/);
    for (const id of having('newBelt')) {
      const h = upTo(id, 'newBelt', 'on');
      expect(forced(h, 'socketSet', 'beltCover'), id).toMatchObject({ type: 'stripped' });
      expect(h.strippedText, id).toMatch(/cover bolt's thread has stripped/);
    }
    for (const id of having('cable')) {
      expect(forced(upTo(id, 'cable', 'oil'), null, 'throttleCable')?.text, id).toMatch(/Flooded/);
      expect(forced(upTo(id, 'cable', 'play'), 'spanner10', 'throttleCable'), id).toMatchObject({ type: 'forced', text: 'No free play left: it will hold the revs up' });
    }
    for (const id of having('clutch')) {
      const h = upTo(id, 'clutch', 'fit');
      expect(forced(h, 'spanner10', 'clutch'), id).toMatchObject({ type: 'stripped' });
      expect(h.strippedText, id).toMatch(/spring bolt's thread has stripped/);
    }
  });

  it("a step out of order doesn't go", () => {
    expect(early(job('hornet', 'chain'), null, 'chain')).toBe('Take the chainguard off first');
    expect(early(upTo('tz65', 'chain', 'axle'), 'spanner13', 'chainAdjuster')).toBe('Slacken the axle nuts first');
    expect(early(upTo('plover', 'chain', 'adjust'), 'socketSet', 'rearAxle')).toBe('Oil the chain first');
    expect(early(upTo('t185', 'chain', 'oil'), 'spanner10', 'chainGuard')).toBe('Do the axle nuts up first');
    expect(early(job('shepherd', 'chainWash'), null, 'washer')).toBe('Take the chain off and feel the links first');
    expect(early(job('ursa', 'belt'), null, 'belt')).toBe('Take the belt cover off first');
    expect(early(upTo('clipper', 'newBelt', 'look'), 'socketSet', 'beltCover')).toBe('Fit the new belt first');
    expect(early(job('griffin', 'cable'), null, 'throttleCable')).toBe('Undo the cable first');
    expect(early(upTo('vauclair', 'cable', 'snap'), 'spanner10', 'throttleCable')).toBe('See if it snaps back first');
    expect(early(job('farm300', 'clutch'), null, 'clutch')).toBe('Take the clutch cover off first');
    expect(early(upTo('shepherd', 'clutch', 'look'), 'spanner10', 'clutch')).toBe('Pull the pressure plate off and measure the plates first');
    expect(early(upTo('t185', 'clutch', 'out'), 'spanner10', 'clutchCover')).toBe('Fit the new plates first');
    const h = upTo('hornet', 'clutch', 'fit');
    expect(early(h, 'spanner10', 'clutch')).toBeUndefined(); // in its turn, it goes
    expect(h.holding).toBe(true);
  });

  it('the bench jobs still finish the same, and the yard leaves them rough until the bench', () => {
    const faults = () => {
      const f = { levels: {}, started: {}, kept: {}, fixed: [], fix: (k, o) => (f.fixed.push([k, !!o?.rough]), delete f.levels[k]), leave: (k, l) => (f.levels[k] = l) };
      return f;
    };
    const finish = (h, f = faults()) => [finishJob(h.job, { engine: {}, faults: f, fuel: {} }, DEFAULT_BENCH_PARAMS), f];
    const c = job('hornet', 'chain');
    doRight(c);
    const [line, fc] = finish(c);
    expect(line).toBe('Chain adjusted and oiled: it runs quietly');
    expect(fc.kept.chainLube).toBe(1);
    expect(fc.fixed).toEqual([['chain', false]]);
    const cs = upTo('hornet', 'chain', 'tight');
    forced(cs, 'socketSet', 'rearAxle');
    doRight(cs);
    expect(finish(cs)[0]).toMatch(/axle nut's thread stripped/); // a stripped nut leaves the slack to come back
    const n = job('bruin', 'newBelt');
    doRight(n);
    expect(finish(n)[0]).toBe('New drive belt on: it pulls cleanly with no slip');
    const k = job('tor', 'cable');
    doRight(k);
    expect(finish(k)[0]).toBe('Throttle cable freed and oiled: it snaps shut every time');
    const p = job('t185', 'clutch');
    doRight(p);
    expect(finish(p)[0]).toBe('New clutch plate in: it bites cleanly and holds under power');
    const b = job('asp', 'belt');
    doRight(b);
    expect(finish(b)[0]).toBe('Belt checked, dusted and set: it grips properly');
    const w = job('plover', 'chainWash');
    doRight(w);
    expect(finish(w)[0]).toBe('Chain clean and oiled: it runs quietly');
    // Started from the toolbox in the yard: the same steps, and the fault left rough.
    for (const [kind, fault, said] of [['chain', 'chain', /where it stands/], ['newBelt', 'belt', /spare belt where it stands/], ['cable', 'cable', /where it stands/]]) {
      const id = kind === 'chain' ? 'shepherd' : kind === 'newBelt' ? 'adder' : 'farm300';
      const h = job(id, kind);
      h.job.rough = true;
      doRight(h);
      const [l, f] = finish(h);
      expect(l, kind).toMatch(said);
      expect(f.fixed, kind).toEqual([[fault, true]]);
    }
  });
});

describe('brakes and wheels by hand: the seized brake, the caked brakes, the caliper and the bearing (#1467)', () => {
  const KINDS = ['brake', 'brakeWash', 'caliper', 'bearing'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]).sort();
  const forced = (h, tool, part) => {
    use(h, tool, part);
    return hold(h, 3).find((e) => e.type === 'forced' || e.type === 'stripped');
  };
  const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;
  const BIKES = ['plover', 'shepherd', 'tz65'];

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { RUSTY_JOBS, CLASSIC_JOBS, PLOVER_ID } = await import('../src/vehicle/barnFind.ts');
    const { SHED_JOB_KINDS, shedJobWhyNot } = await import('../src/workshop/shedJobs.ts');
    // The seized brake is a barn find's: the rusty quad's and the old bike's, as their jobs list it.
    expect(RUSTY_JOBS).toContain('brake');
    expect(CLASSIC_JOBS).toContain('brake');
    expect(having('brake')).toEqual([PLOVER_ID, 'rusty'].sort());
    // The shed's three are offered on every vehicle (nothing in shedJobWhyNot keeps them off one), so every vehicle has them.
    for (const kind of ['brakeWash', 'caliper', 'bearing']) {
      expect(SHED_JOB_KINDS).toContain(kind);
      expect(shedJobWhyNot(kind, { have: () => true, atPit: true, inPit: true }), kind).toBeNull();
      expect(having(kind), kind).toEqual(Object.keys(JOB_SPECS).sort());
    }
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model: its wheel, its handlebars, the parts washer", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.ts');
    const models = await buildAllModels();
    for (const { id, model } of models) {
      const wheels = [];
      model.traverse((o) => /^wheel_(fl|fr|rl|rr)$/.test(o.name) && wheels.push(o.name));
      for (const kind of KINDS) {
        for (const wheel of wheels) {
          const spec = jobSpec(id, kind, { wheel });
          if (!spec) continue;
          for (const a of Object.values(spec.steps)) {
            const p = spec.parts[a.on];
            if (!p.fixture) expect(model.getObjectByName(p.node), `${id} ${kind} ${a.on}`).toBeTruthy();
          }
        }
      }
      // The rusty quad is any regular quad: its handlebars and wheels are on every one.
      if (QUAD_SPECS.some((s) => s.id === id)) expect(model.getObjectByName('handlebars'), `rusty as a ${id}`).toBeTruthy();
    }
  });

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    const nut = (id) => (BIKES.includes(id) ? 'axleNut' : 'wheelNuts');
    const hub = (id) => (BIKES.includes(id) ? 'axleNut' : 'hubNut');
    const want = {
      brake: (id) => {
        const b = id === 'plover' ? 'brakeDrum' : 'caliper';
        return ['hand@wheel', `socketSet@${nut(id)}`, `hand@${b}`, `hammer@${b}`, `spanner13@${b}`, `hand@${b}`, `socketSet@${nut(id)}`, 'hand@handlebars'];
      },
      brakeWash: (id) => {
        const b = id === 'plover' ? 'brakeDrum' : 'caliper'; // the old bike's shoes are in a drum
        return ['hand@wheel', `socketSet@${nut(id)}`, `hand@${b}`, 'hand@washer', `hand@${b}`, `socketSet@${nut(id)}`];
      },
      caliper: () => ['hand@wheel', 'spanner13@caliper', 'hand@caliper', 'spanner13@caliper'],
      bearing: (id) => ['hand@wheel', `socketSet@${hub(id)}`, 'hammer@bearing', 'hand@bearing', 'hand@bearing', `socketSet@${hub(id)}`],
    };
    for (const kind of KINDS) for (const id of having(kind)) expect(doRight(job(id, kind)).used, `${id} ${kind}`).toEqual(want[kind](id));
    expect(JOB_SPECS.farm300.parts.caliper.fixing).toEqual({ size: 13, tool: 'spanner13' });
    expect(JOB_SPECS.farm300.parts.hubNut.fixing).toEqual({ size: 24, tool: 'socketSet' });
    expect(JOB_SPECS.hartley.parts.hubNut.fixing).toEqual({ size: 36, tool: 'socketSet' });
    expect(JOB_SPECS.plover.parts.hubNut).toBeUndefined(); // a bike's wheel comes out on its axle nut
    // The guide names each part behind its wheel, and the fixture the step is done at.
    const rear = jobSpec('rusty', 'brake', { wheel: 'wheel_rr', where: 'rear right' });
    expect(new HandJob(new BenchJob('brake', DEFAULT_BENCH_PARAMS), rear).guide()).toMatchObject({ name: 'wheel', kit: 'jack', where: 'the rear right, from under the frame' });
    expect(upTo('rusty', 'brake', 'soak').guide()).toMatchObject({ name: 'caliper', kit: 'penetrating oil' });
    expect(upTo('plover', 'brake', 'soak').guide()).toMatchObject({ text: 'Soak the brake cam in penetrating oil', name: 'brake drum' });
    expect(upTo('plover', 'brake', 'wait').guide()).toMatchObject({ tool: 'hammer' });
    expect(upTo('plover', 'brake', 'lever').guide()).toMatchObject({ name: 'handlebars', where: 'on the right of the handlebars' });
    expect(upTo('tor', 'brakeWash', 'pads').guide()).toMatchObject({ name: 'parts washer', kit: 'parts washer' });
    expect(upTo('plover', 'brakeWash', 'refit').guide()).toMatchObject({ text: 'Refit the shoes in the drum', name: 'brake drum' });
    expect(upTo('crag', 'caliper', 'piston').guide()).toMatchObject({ name: 'caliper', kit: 'clamp' });
    expect(upTo('yak', 'bearing', 'new').guide()).toMatchObject({ name: 'wheel bearing', tool: 'hammer' });
    expect(upTo('yak', 'bearing', 'press').guide()).toMatchObject({ name: 'wheel bearing', kit: 'vice' });
    expect(job('shepherd', 'bearing').act).toMatchObject({ with: HAND, on: 'wheel' });
    expect(upTo('shepherd', 'bearing', 'hub').guide()).toMatchObject({ text: 'Take the wheel out on its axle', name: 'axle nut' });
    const front = jobSpec('bruin', 'caliper', { wheel: 'wheel_fl', where: 'front left' });
    expect(front.parts.caliper).toMatchObject({ node: 'wheel_fl', where: 'behind the front left wheel', inboard: true });
    expect(jobSpec('bruin', 'bearing', { wheel: 'wheel_rl', where: 'rear left' }).parts.bearing.where).toBe("in the rear left wheel's hub");
    // Only the parts the steps are on: the hub nut and the wheel nuts sit together on the hub, so a bearing job has no wheel nuts.
    expect(Object.keys(front.parts).sort()).toEqual(['caliper', 'wheel']);
    expect(Object.keys(jobSpec('bruin', 'bearing').parts).sort()).toEqual(['bearing', 'hubNut', 'wheel']);
    expect(Object.keys(jobSpec('bruin', 'tyre').parts).sort()).toEqual(['tyre', 'valve', 'wheel', 'wheelNuts']); // the tyre jobs keep only their own
  });

  it('the caliper, the bearing and a seized brake are on their own wheel', () => {
    expect(jobWheel('caliper', { wheelOf: { caliper: 2, bearing: 1 }, tyreWheels: [0, 1, 2, 3] })).toBe(2);
    expect(jobWheel('bearing', { wheelOf: { caliper: 2, bearing: 1 }, tyreWheels: [0, 1, 2, 3] })).toBe(1);
    expect(jobWheel('brake', { tyreWheels: [0, 1] })).toBe(1); // the old bike's rear drum
    expect(jobWheel('brakeWash', { tyreWheels: [0, 1, 2, 3] })).toBe(0);
  });

  it('a wrong tool slips: the 10 mm spanner on the caliper or the brake cam, a spanner on the wheel, hub or axle nut, and held on it rounds them', () => {
    const slips = (h, tool, part) => types(use(h, tool, part));
    for (const id of having('caliper')) {
      const h = upTo(id, 'caliper', 'off');
      expect(slips(h, 'spanner10', 'caliper'), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(h.step.id, id).toBe('off'); // nothing was undone
    }
    for (const id of having('brake')) {
      const part = id === 'plover' ? 'brakeDrum' : 'caliper';
      const w = upTo(id, 'brake', 'work');
      expect(slips(w, 'spanner10', part), id).toEqual(['slip']);
      expect(types(hold(w, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      const off = upTo(id, 'brake', 'off');
      expect(slips(off, 'spanner13', id === 'plover' ? 'axleNut' : 'wheelNuts'), id).toEqual(['slip']);
      expect(types(upTo(id, 'brake', 'wait').use('spanner13', part)), id).toEqual(['early']); // its turn is after the hammer
    }
    for (const id of having('bearing')) {
      const h = upTo(id, 'bearing', 'hub');
      expect(slips(h, 'spanner13', BIKES.includes(id) ? 'axleNut' : 'hubNut'), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(types(upTo(id, 'bearing', 'new').use('spanner10', 'bearing')), id).toEqual(['wrongTool']); // the drift wants the hammer
    }
    for (const id of having('brakeWash')) expect(slips(upTo(id, 'brakeWash', 'wheel'), 'spanner10', BIKES.includes(id) ? 'axleNut' : 'wheelNuts'), id).toEqual(['slip']);
    // The rest are by hand: a tool in your hands is put down first.
    expect(types(upTo('farm300', 'caliper', 'piston').use('spanner13', 'caliper'))).toEqual(['early']); // the spanner's turn is the refit
    expect(types(upTo('farm300', 'bearing', 'press').use('hammer', 'bearing'))).toEqual(['handsFull']);
    expect(types(upTo('tor', 'brakeWash', 'refit').use('socketSet', 'caliper'))).toEqual(['handsFull']);
  });

  it('too much force: the brake bent, the pads soaked, a wheel nut or a caliper bolt stripped, the piston seal torn, the race cracked, the hub nut too tight', () => {
    for (const id of having('brake')) {
      const h = upTo(id, 'brake', 'work');
      expect(forced(h, 'spanner13', id === 'plover' ? 'brakeDrum' : 'caliper'), id).toMatchObject({ type: 'forced', text: expect.stringMatching(/bent/) });
      expect(h.job.botched, id).toBe(true);
    }
    for (const id of having('brakeWash')) {
      expect(forced(upTo(id, 'brakeWash', 'pads'), null, 'washer')?.text, id).toMatch(/soaked into the (pads|shoes)/);
      const b = upTo(id, 'brakeWash', 'bed');
      expect(forced(b, 'socketSet', BIKES.includes(id) ? 'axleNut' : 'wheelNuts'), id).toMatchObject({ type: 'stripped' });
      expect(b.strippedText, id).toMatch(/thread has stripped: the wheel will work loose/);
    }
    for (const id of having('caliper')) {
      expect(forced(upTo(id, 'caliper', 'piston'), null, 'caliper')?.text, id).toMatch(/seal has torn/);
      const s = upTo(id, 'caliper', 'slide');
      expect(forced(s, 'spanner13', 'caliper'), id).toMatchObject({ type: 'stripped' });
      expect(s.strippedText, id).toMatch(/caliper bolt's thread has stripped/);
    }
    for (const id of having('bearing')) {
      expect(forced(upTo(id, 'bearing', 'press'), null, 'bearing')?.text, id).toMatch(/race has cracked/);
      expect(forced(upTo(id, 'bearing', 'nut'), 'socketSet', BIKES.includes(id) ? 'axleNut' : 'hubNut')?.text, id).toMatch(/run hot/);
    }
  });

  it("a step out of order doesn't go", () => {
    expect(early(job('rusty', 'brake'), 'socketSet', 'wheelNuts')).toBe('Jack it up before the wheel comes off');
    expect(early(upTo('rusty', 'brake', 'off'), null, 'caliper')).toBe('Take the wheel off first');
    expect(early(upTo('plover', 'brake', 'soak'), 'hammer', 'brakeDrum')).toBe('Soak it in penetrating oil first');
    expect(early(upTo('plover', 'brake', 'work'), 'socketSet', 'axleNut')).toBe('Grease it first');
    expect(early(upTo('rusty', 'brake', 'grease'), null, 'handlebars')).toBe('Put the wheel back on first');
    expect(early(upTo('finch', 'brakeWash', 'look'), null, 'washer')).toBe('Look at the pads first');
    expect(early(upTo('finch', 'brakeWash', 'pads'), 'socketSet', 'wheelNuts')).toBe('Refit the pads first');
    expect(early(job('hornet', 'caliper'), 'spanner13', 'caliper')).toBe('Feel which wheel is hot first');
    expect(early(upTo('hornet', 'caliper', 'off'), null, 'caliper')).toBe('Undo the caliper bolts first');
    expect(early(job('asp', 'bearing'), 'socketSet', 'hubNut')).toBe('Find the grumbling wheel first');
    expect(early(upTo('asp', 'bearing', 'hub'), 'hammer', 'bearing')).toBe('Take the wheel and the hub off first');
    expect(early(upTo('asp', 'bearing', 'new'), null, 'bearing')).toBe('Drift the old bearing out first');
    const h = upTo('asp', 'bearing', 'press');
    expect(early(h, null, 'bearing')).toBeUndefined(); // in its turn, it goes
    expect(h.holding).toBe(true);
  });

  it('the bench jobs still finish the same: the brake free, the brakes clean, the caliper free, a new bearing in', () => {
    const faults = () => {
      const f = { levels: {}, started: {}, kept: {}, fixed: [], fix: (k, o) => (f.fixed.push([k, !!o?.rough]), delete f.levels[k]), leave: (k, l) => (f.levels[k] = l) };
      return f;
    };
    const finish = (h) => finishJob(h.job, { engine: {}, faults: faults(), fuel: {}, barnFind: { finish: () => {} } }, DEFAULT_BENCH_PARAMS);
    const lines = {};
    for (const [id, kind] of [['rusty', 'brake'], ['tor', 'brakeWash'], ['farm300', 'caliper'], ['yak', 'bearing']]) {
      const h = job(id, kind);
      doRight(h);
      lines[kind] = finish(h);
    }
    expect(lines.brake).toBe('The brake is free and moves properly');
    expect(lines.brakeWash).toBe('Brakes scrubbed clean: they bite properly again');
    expect(lines.caliper).toBe('Caliper free: the wheel spins and the disc stays cool');
    expect(lines.bearing).toBe('New bearing in: the wheel is silent and runs true');
    const p = upTo('yak', 'bearing', 'press');
    forced(p, null, 'bearing');
    doRight(p);
    expect(finish(p)).toBe('New bearing in, but it is a little tight and will wear quickly');
  });
});

// The electrics by hand (#1468): new bulbs, blades and horn on the Tor and the Crag, the battery out and in on everything with one, and a
// pair of spotlamps on everything with headlamps to mount them by.
describe('the electrics by hand: bulbs, blades and horn, the battery and spotlamps (#1468)', () => {
  const KINDS = ['electrics', 'chargeOn', 'chargeOff', 'spotlamps'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  /** One step done right: a seat or bonnet step by E on it and then the game saying it is off (or back on), anything else as the drive's. */
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (a.opens !== undefined) {
      expect(out).toEqual([{ type: 'cover', open: a.opens, part: a.on }]);
      out.push(...h.cover(null)); // on its way: not yet
      expect(h.act).toBe(a);
      out.push(...h.cover(a.opens));
    }
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]).sort();
  const tooFar = (h, tool, part) => {
    use(h, tool, part);
    return hold(h, 3).find((e) => e.type === 'forced' || e.type === 'stripped');
  };
  const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;

  it('every vehicle the bench offers each job on has it in its spec, and no other', async () => {
    const { ALL_SPECS, buildAllModels } = await import('./helpers/vehicleModels.js');
    const { jobAvailable } = await import('../src/workshop/benchJobs.ts');
    const { addSpotlamps } = await import('../src/vehicle/spotlampModel.ts');
    for (const { id, spec, model } of await buildAllModels()) {
      const engine = (out) => ({ params: { ...spec.engine }, batteryOut: out });
      // As bench.js asks jobAvailable: the MOT wear on a Tor or a Crag only, spotlamps where quad.js can fit them (headlamps to mount them by).
      const motWear = spec.landRover ? {} : null;
      const spots = { canFit: !spec.tractor && !spec.utv && !spec.car && !spec.noHeadlight && !!addSpotlamps(model), fitted: false };
      expect(!!jobSpec(id, 'electrics'), `${id} electrics`).toBe(jobAvailable('electrics', engine(false), DEFAULT_BENCH_PARAMS, false, true, false, null, null, motWear));
      expect(!!jobSpec(id, 'spotlamps'), `${id} spotlamps`).toBe(jobAvailable('spotlamps', engine(false), DEFAULT_BENCH_PARAMS, false, true, false, spots));
      expect(!!jobSpec(id, 'chargeOn'), `${id} chargeOn`).toBe(jobAvailable('chargeOn', engine(false)));
      expect(!!jobSpec(id, 'chargeOff'), `${id} chargeOff`).toBe(jobAvailable('chargeOff', engine(true)) && !spec.engine?.noStarter);
    }
    expect(having('electrics')).toEqual(['crag', 'tor']);
    expect(having('spotlamps')).toEqual(['adder', 'bruin', 'clipper', 'crag', 'farm300', 'hornet', 'plover', 'rb300', 'shepherd', 't185', 'tor', 'ursa']);
    const batteries = ALL_SPECS.filter((s) => !s.engine?.noStarter).map((s) => s.id);
    expect(having('chargeOn')).toEqual([...batteries, 'rusty'].sort()); // the barn find's, whichever quad it was, under its seat
    expect(having('chargeOff')).toEqual(having('chargeOn'));
    expect(specProblems()).toEqual([]);
  }, 60000);

  it("every part the jobs name is on the vehicle's model", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { poseSeat } = await import('../src/vehicle/underSeat.ts');
    const { addSpotlamps } = await import('../src/vehicle/spotlampModel.ts');
    for (const { id, model } of await buildAllModels()) {
      poseSeat(model, 1); // a quad's battery is under its seat, built the first time it comes off
      addSpotlamps(model); // as quad.js adds the pair, hidden until fitted
      for (const kind of KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) if (a) expect(model.getObjectByName(spec.parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
      }
      // Each battery part named once, so the job points at this battery's terminal and not another's.
      const names = [];
      model.traverse((o) => ['battery', 'batteryRed', 'batteryBlack', 'batteryHoldDown', 'headlampRim', 'horn', 'spotStalks', 'spotLamp'].includes(o.name) && names.push(o.name));
      expect(new Set(names).size, `${id}: ${names}`).toBe(names.length);
    }
  }, 60000);

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    const want = {
      tor: {
        electrics: ['crossScrewdriver@headlamp', 'hand@headlamp', 'hand@wipers', 'wireBrush@horn', 'spanner10@horn'],
        chargeOn: ['hand@bonnet', 'spanner10@blackTerminal', 'spanner10@redTerminal', 'spanner10@holdDown', 'hand@battery'],
        chargeOff: ['hand@bonnet', 'hand@battery', 'spanner10@holdDown', 'spanner10@redTerminal', 'spanner10@blackTerminal', 'hand@bonnet'],
        spotlamps: ['spanner13@spotStalks', 'hand@spotlamps', 'spanner10@redTerminal', 'hand@spotlamps'],
      },
      farm300: {
        chargeOn: ['hand@seat', 'spanner10@blackTerminal', 'spanner10@redTerminal', 'hand@battery'], // the strap comes off with it
        chargeOff: ['hand@seat', 'hand@battery', 'spanner10@redTerminal', 'spanner10@blackTerminal', 'hand@seat'],
      },
      hartley: { chargeOn: ['spanner10@blackTerminal', 'spanner10@redTerminal', 'spanner10@holdDown', 'hand@battery'] }, // no seat or bonnet over it
      t185: { spotlamps: ['spanner13@spotStalks', 'hand@spotlamps', 'spanner10@spotlamps', 'hand@spotlamps'] }, // to the headlamp's feed: no battery
    };
    for (const [id, jobs] of Object.entries(want)) for (const [kind, used] of Object.entries(jobs)) expect(doRight(job(id, kind)).used, `${id} ${kind}`).toEqual(used);
    // Every vehicle's: the terminals with the 10 mm, the black first off and last on.
    for (const id of having('chargeOn')) {
      const off = doRight(job(id, 'chargeOn')).used.filter((u) => /Terminal/.test(u));
      const on = doRight(job(id, 'chargeOff')).used.filter((u) => /Terminal/.test(u));
      expect([off, on], id).toEqual([['spanner10@blackTerminal', 'spanner10@redTerminal'], ['spanner10@redTerminal', 'spanner10@blackTerminal']]);
    }
  });

  it('a wrong spanner slips, and the flat screwdriver cams out of the rim screw', () => {
    for (const id of having('chargeOn')) {
      const h = upTo(id, 'chargeOn', 'black');
      expect(use(h, 'spanner13', 'blackTerminal'), id).toEqual([{ type: 'slip', tool: 'spanner13', part: 'blackTerminal' }]);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.1)), id).toEqual(['rounded']);
      expect(h.step.id, id).toBe('black');
    }
    for (const id of having('spotlamps')) {
      const h = job(id, 'spotlamps');
      expect(use(h, 'spanner10', 'spotStalks'), id).toEqual([{ type: 'slip', tool: 'spanner10', part: 'spotStalks' }]);
      h.release();
    }
    for (const id of having('electrics')) {
      const h = job(id, 'electrics');
      expect(use(h, 'flatScrewdriver', 'headlamp'), id).toEqual([{ type: 'slip', tool: 'flatScrewdriver', part: 'headlamp' }]);
      expect(h.step.id, id).toBe('rims');
    }
  });

  it('too much force strips a terminal, the hold-down and the horn, cracks a feed connector and aims the spotlamps at the ground', () => {
    for (const id of having('chargeOff')) {
      const h = upTo(id, 'chargeOff', 'red');
      expect(tooFar(h, 'spanner10', 'redTerminal')?.type, id).toBe('stripped');
      expect(h.strippedText, id).toBe("The terminal's thread has stripped: it will never grip the lead tight");
    }
    const hold = upTo('tor', 'chargeOff', 'holdDown');
    expect(tooFar(hold, 'spanner10', 'holdDown')?.type).toBe('stripped');
    for (const id of having('electrics')) {
      const h = upTo(id, 'electrics', 'horn');
      expect(tooFar(h, 'spanner10', 'horn')?.type, id).toBe('stripped');
      expect(h.strippedText, id).toBe("The horn terminal's thread has stripped: it will be weak still");
    }
    for (const id of having('spotlamps')) {
      const feed = ['t185', 'plover'].includes(id);
      const w = upTo(id, 'spotlamps', 'wire');
      expect(tooFar(w, 'spanner10', feed ? 'spotlamps' : 'redTerminal'), id).toEqual(feed ? { type: 'forced', step: 'wire', text: 'Done up too tight: the connector has cracked, and they will flicker' } : { type: 'stripped', step: 'wire' });
      const a = upTo(id, 'spotlamps', 'aim');
      expect(tooFar(a, null, 'spotlamps'), id).toEqual({ type: 'forced', step: 'aim', text: 'Turned past true: they point down at the ground' });
    }
  });

  it("a step out of order doesn't go: the red before the black, the black on before the red, the bulbs before the rim, the lamps before the stalks", () => {
    for (const id of having('chargeOn')) {
      const h = upTo(id, 'chargeOn', 'black');
      expect(early(h, 'spanner10', 'redTerminal'), id).toBe('Undo the black terminal first: always the black first');
      expect(early(h, null, 'battery'), id).toMatch(/^Undo the terminals/);
      const f = upTo(id, 'chargeOff', 'red');
      expect(early(f, 'spanner10', 'blackTerminal'), id).toBe('The red terminal goes on first: the black is always last');
      expect(f.step.id, id).toBe('red');
    }
    for (const id of having('electrics')) expect(early(job(id, 'electrics'), null, 'headlamp'), id).toBe('Take the headlamp rim off first');
    for (const id of having('spotlamps')) expect(early(job(id, 'spotlamps'), null, 'spotlamps'), id).toBe('Bolt the stalks on first');
  });

  it("the seat or bonnet step waits for it to be off or up, and one already off is past at once; the menu's job is the same steps", () => {
    const h = job('farm300', 'chargeOn');
    expect(h.step.id).toBe('seat');
    expect(use(h, 'spanner10', 'seat')).toEqual([{ type: 'handsFull', tool: 'spanner10' }]); // put the spanner down first
    expect(h.cover(false)).toEqual([]);
    expect(h.step.id).toBe('seat');
    expect(types(h.cover(true))).toEqual(['step']);
    expect(h.step.id).toBe('black');
    // Fitting it, with the seat still off from taking it out: straight to lowering it in.
    const f = job('farm300', 'chargeOff');
    f.cover(true);
    expect(f.step.id).toBe('drop');
    // Nothing over the tractor's: no seat step at all.
    expect(job('hartley', 'chargeOn').step.id).toBe('black');
  });

  it('a stripped terminal leaves the battery back in, with a poor contact the terminals fault stands for', () => {
    const h = upTo('tor', 'chargeOff', 'red');
    hold(h, 0, true);
    use(h, 'spanner10', 'redTerminal');
    hold(h, 3);
    doRight(h);
    expect(h.done).toBe(true);
    const left = [];
    const said = finishJob(h.job, { engine: { battery: 1, params: {} }, faults: { leave: (k, l) => left.push([k, l]) }, batteryIn: () => {} });
    expect(left).toEqual([['terminals', DEFAULT_BENCH_PARAMS.botchedLevel]]);
    expect(said).toMatch(/poor contact/);
    const clean = job('tor', 'chargeOff');
    doRight(clean);
    const none = [];
    expect(finishJob(clean.job, { engine: { battery: 1, params: {} }, faults: { leave: (k) => none.push(k) }, batteryIn: () => {} })).toBe('The battery is back in, fully charged');
    expect(none).toEqual([]);
  });
});

describe('the body and kit by hand: crash damage, cracked plastic, the tarp, the snow blade and the kickstart (#1469)', () => {
  const KINDS = ['crash', 'plasticTie', 'tarp', 'snowBlade', 'snowBladeOff', 'kick'];
  const job = (id, kind) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, { count: () => 9, take: () => {} }), jobSpec(id, kind));
  function stepRight(h) {
    const a = h.act;
    const out = use(h, a.with === HAND ? null : a.with, a.on);
    if (h.holding) out.push(...hold(h, h.job.needSeconds + 0.05));
    return { out, used: `${a.with}@${a.on}` };
  }
  function doRight(h) {
    const out = [];
    const used = [];
    for (let guard = 0; h.step && guard < 20; guard++) {
      const r = stepRight(h);
      out.push(...r.out);
      used.push(r.used);
    }
    return { out, used };
  }
  function upTo(id, kind, step) {
    const h = job(id, kind);
    for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
    return h;
  }
  const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]).sort();
  const tooFar = (h, tool, part) => {
    use(h, tool, part);
    return hold(h, 3).find((e) => e.type === 'forced' || e.type === 'stripped');
  };
  const early = (h, tool, part) => use(h, tool, part).find((e) => e.type === 'early')?.text;

  it('every vehicle with these jobs has them in its job spec: the crash on all, the plastic on the quads with plastics, the tarp on the barn finds, the blade on the RB300, the kickstart on the old bike', async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    // As the bench offers them: plastics on what quad.js gives pieces to crack (the quad model's, not one built from its own), the blade where
    // snowBlade.js can fit it, the kickstart and the tarp on the barn finds (barnFind.js CLASSIC_JOBS and the tarp first on both).
    const { CLASSIC_JOBS } = await import('../src/vehicle/barnFind.ts');
    // The quads built on the quad model (quadUnit.js gives the rest a model of their own, which quad.js gives no plastics to crack).
    const OWN_MODEL = ['miniMoto', 'classicBike', 'farmBike', 'mower', 'threeWheeler', 'tractor', 'utv', 'landRover', 'car'];
    const plastics = (await buildAllModels()).filter((b) => !OWN_MODEL.some((k) => b.spec[k])).map((b) => b.id);
    expect(plastics.length).toBeGreaterThan(5);
    expect(having('crash')).toEqual(Object.keys(JOB_SPECS).sort());
    expect(having('plasticTie')).toEqual([...plastics, 'rusty'].sort());
    expect(having('tarp')).toEqual(['plover', 'rusty']);
    expect(having('snowBlade')).toEqual(['rb300']);
    expect(having('snowBladeOff')).toEqual(['rb300']);
    expect(having('kick')).toEqual(CLASSIC_JOBS.includes('kick') ? ['plover'] : []);
    expect(specProblems()).toEqual([]);
  }, 60000);

  it("every part the jobs name is on the vehicle's model, as the game dresses it (the blade added, the tarp over a barn find)", async () => {
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { addSnowBlade } = await import('../src/vehicle/snowBladeModel.ts');
    const { buildTarp } = await import('../src/vehicle/rustyLook.ts');
    for (const { id, model } of await buildAllModels()) {
      if (id === 'rb300') addSnowBlade(model);
      if (JOB_SPECS[id].jobs.tarp) (model.getObjectByName('bodyRoot') ?? model).add(buildTarp(model));
      for (const kind of KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        // The track rod is a marker the game puts behind the wheel, and the crack one at the cracked piece (handJobHost.js).
        for (const a of Object.values(spec.steps)) if (a && !spec.parts[a.on].inboard && !spec.parts[a.on].crack) expect(model.getObjectByName(spec.parts[a.on].node), `${id} ${kind} ${a.on}`).toBeTruthy();
      }
    }
  }, 60000);

  it('each job is done to the end and clean, on every vehicle that has it', () => {
    for (const kind of KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        expect(types(doRight(h).out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
  });

  it('each job uses its own tools on its own parts', () => {
    const want = {
      farm300: {
        crash: ['hand@wheel', 'hand@wheel', 'socketSet@wheelNuts', 'hand@trackRod', 'hand@wheelNuts', 'socketSet@wheelNuts'],
        plasticTie: ['hand@plastic', 'hand@plastic', 'hand@plastic', 'pliers@plastic'],
      },
      plover: {
        crash: ['hand@wheel', 'hand@wheel', 'socketSet@axleNut', 'hand@trackRod', 'hand@axleNut', 'socketSet@axleNut'],
        tarp: ['hand@tarp', 'hand@tarp', 'hand@tarp'],
        kick: ['spanner10@clutchCover', 'hand@kickStart', 'hammer@kickStart', 'hand@kickStart', 'hand@kickStart', 'spanner10@clutchCover', 'hand@kickStart'],
      },
      rb300: {
        snowBlade: ['socketSet@bladeMount', 'hand@bladeMount', 'spanner13@anglePin', 'hand@liftStrap'],
        snowBladeOff: ['hand@liftStrap', 'hammer@bladeFrame', 'socketSet@bladeMount'],
      },
      tor: { crash: ['hand@wheel', 'hand@wheel', 'socketSet@wheelNuts', 'hand@trackRod', 'hand@wheelNuts', 'socketSet@wheelNuts'] },
      hartley: { crash: ['hand@wheel', 'hand@wheel', 'socketSet@wheelNuts', 'hand@trackRod', 'hand@wheelNuts', 'socketSet@wheelNuts'] },
    };
    for (const [id, jobs] of Object.entries(want)) for (const [kind, used] of Object.entries(jobs)) expect(doRight(job(id, kind)).used, `${id} ${kind}`).toEqual(used);
    // The vice, the drill and the cable ties are bench kit, worked with empty hands, and the guide names them.
    expect(job('farm300', 'plasticTie').spec.steps.drill.kit).toBe('drill');
    expect(job('farm300', 'plasticTie').spec.steps.ties.kit).toBe('cable ties');
    expect(job('farm300', 'crash').spec.steps.true.kit).toBe('vice');
  });

  it("a wrong spanner slips on the crash's wheel nuts, the blade's bolts and pin and the kickstart's clutch cover; a wrong tool won't do the plastic or the tarp", () => {
    for (const id of having('crash')) {
      const h = upTo(id, 'crash', 'off');
      const nut = h.act.on;
      expect(use(h, 'spanner10', nut), id).toEqual([{ type: 'slip', tool: 'spanner10', part: nut }]);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.1)), id).toEqual(['rounded']);
      expect(h.step.id, id).toBe('off');
    }
    const plate = job('rb300', 'snowBlade');
    expect(use(plate, 'spanner10', 'bladeMount')).toEqual([{ type: 'slip', tool: 'spanner10', part: 'bladeMount' }]);
    plate.release();
    const pin = upTo('rb300', 'snowBlade', 'pin');
    expect(use(pin, 'spanner10', 'anglePin')).toEqual([{ type: 'slip', tool: 'spanner10', part: 'anglePin' }]);
    pin.release();
    const off = upTo('rb300', 'snowBladeOff', 'plate');
    expect(use(off, 'spanner13', 'bladeMount')).toEqual([{ type: 'slip', tool: 'spanner13', part: 'bladeMount' }]);
    const kick = job('plover', 'kick');
    expect(use(kick, 'spanner13', 'clutchCover')).toEqual([{ type: 'slip', tool: 'spanner13', part: 'clutchCover' }]);
    expect(kick.step.id).toBe('cover');
    for (const id of having('plasticTie')) {
      const h = upTo(id, 'plasticTie', 'trim');
      expect(use(h, 'flatScrewdriver', 'plastic'), id).toEqual([{ type: 'wrongTool', tool: 'flatScrewdriver', wants: 'pliers' }]);
      expect(use(h, null, 'plastic'), id).toEqual([{ type: 'needsTool', tool: 'pliers' }]);
    }
    for (const id of having('tarp')) expect(job(id, 'tarp').use('hammer', 'tarp'), id).toEqual([{ type: 'handsFull', tool: 'hammer' }]);
  });

  it('too much force strips a wheel nut, a blade bolt, the angle pin and a cover bolt, kinks the rod, runs the crack on, snaps a tie and bends the pedal', () => {
    for (const id of having('crash')) {
      const h = upTo(id, 'crash', 'tight');
      expect(tooFar(h, 'socketSet', h.act.on)?.type, id).toBe('stripped');
      expect(h.strippedText, id).toMatch(/stripped/);
      const t = upTo(id, 'crash', 'true');
      expect(tooFar(t, null, 'trackRod'), id).toEqual({ type: 'forced', step: 'true', text: 'Forced it: the rod has kinked the other way' });
    }
    for (const id of having('plasticTie')) {
      expect(tooFar(upTo(id, 'plasticTie', 'drill'), null, 'plastic'), id).toEqual({ type: 'forced', step: 'drill', text: 'Pushed too hard: the crack has run on under the drill' });
      expect(tooFar(upTo(id, 'plasticTie', 'ties'), null, 'plastic'), id).toEqual({ type: 'forced', step: 'ties', text: 'Pulled too hard: a cable tie has snapped' });
    }
    const plate = job('rb300', 'snowBlade');
    expect(tooFar(plate, 'socketSet', 'bladeMount')).toEqual({ type: 'stripped', step: 'plate' });
    expect(plate.strippedText).toBe("A mount plate bolt's thread has stripped: the blade will rattle about");
    const pin = upTo('rb300', 'snowBlade', 'pin');
    expect(tooFar(pin, 'spanner13', 'anglePin')).toEqual({ type: 'stripped', step: 'pin' });
    expect(pin.strippedText).toBe("The angle pin's nut has stripped: the pin will rattle about");
    const refit = upTo('plover', 'kick', 'refit');
    expect(tooFar(refit, 'spanner10', 'clutchCover')).toEqual({ type: 'stripped', step: 'refit' });
    expect(tooFar(upTo('plover', 'kick', 'work'), null, 'kickStart')).toEqual({ type: 'forced', step: 'work', text: 'Forced it: the pedal has bent on its shaft' });
  });

  it("a step out of order doesn't go: the rod before the wheel is off, the ties before the holes, the frame before the plate, the pedal before the cover is off", () => {
    for (const id of having('crash')) {
      const h = upTo(id, 'crash', 'off');
      expect(early(h, null, 'trackRod'), id).toBe('Take the wheel off first');
      expect(h.step.id, id).toBe('off');
    }
    for (const id of having('plasticTie')) expect(early(upTo(id, 'plasticTie', 'drill'), 'pliers', 'plastic'), id).toBe('Pull the cable ties through first');
    expect(early(job('rb300', 'snowBlade'), 'spanner13', 'anglePin')).toBe('Slide the push frame on first');
    expect(early(job('rb300', 'snowBladeOff'), 'socketSet', 'bladeMount')).toBe('Knock the hinge pin out first');
    expect(early(job('plover', 'kick'), 'hammer', 'kickStart')).toBe('Soak it in penetrating oil first');
    const kick = upTo('plover', 'kick', 'grease');
    expect(early(kick, 'spanner10', 'clutchCover')).toBe('Grease the shaft first');
    expect(kick.step.id).toBe('grease');
  });

  it('the crash is on the bent wheel: the bent rod\'s, else the bent rim\'s', () => {
    expect(jobWheel('crash', { rodWheel: 1, rimWheel: 3, tyreWheels: [0, 1, 2, 3] })).toBe(1);
    expect(jobWheel('crash', { rodWheel: -1, rimWheel: 3, tyreWheels: [0, 1, 2, 3] })).toBe(3);
    expect(jobWheel('crash', { rodWheel: -1, rimWheel: -1, steerWheels: [0, 1], tyreWheels: [0, 1, 2, 3] })).toBe(0);
    const spec = jobSpec('farm300', 'crash', { wheel: 'wheel_fr', where: 'front right' });
    expect(spec.parts.trackRod).toMatchObject({ node: 'wheel_fr', where: 'behind the front right wheel, to the steering' });
    expect(Object.keys(spec.parts).sort()).toEqual(['trackRod', 'wheel', 'wheelNuts']);
  });

  it('a stripped wheel nut leaves the crash damage not quite true, and a stripped blade bolt leaves the blade sloppy', () => {
    const h = upTo('farm300', 'crash', 'tight');
    tooFar(h, 'socketSet', 'wheelNuts');
    expect(h.done).toBe(true);
    const left = [];
    const faults = { has: (k) => k === 'rod', fix: () => {}, leave: (k, l) => left.push([k, l]) };
    expect(finishJob(h.job, { engine: { params: {} }, faults })).toMatch(/not quite true/);
    expect(left).toEqual([['rod', DEFAULT_BENCH_PARAMS.crashBotched]]);
    const b = job('rb300', 'snowBlade');
    tooFar(b, 'socketSet', 'bladeMount');
    doRight(b);
    let sloppy = null;
    expect(finishJob(b.job, { engine: { params: {} }, faults: {}, snowBlade: { fit: (s) => (sloppy = s) } })).toMatch(/sloppy/);
    expect(sloppy).toBe(true);
  });
});
