import { describe, it, expect, vi } from 'vitest';
import { HandJob, HAND, JOB_SPECS, PARTS, jobSpec, yardFilter, specProblems, DEFAULT_HAND_JOB_PARAMS } from '../src/workshop/handJob.js';
import { BenchJob, DEFAULT_BENCH_PARAMS, finishJob, jobAvailable } from '../src/workshop/benchJobs.js';
import { FUEL_AIR_KINDS, bleedTurner } from '../src/workshop/fuelAirSteps.js';
import { stepBleed, DEFAULT_BLEED_PARAMS } from '../src/vehicle/bleeding.js';
import { Workshop, ACTIONS, ROWS } from '../src/workshop/workshop.js';
import { Bench } from '../src/workshop/bench.js';
import { ToolKit } from '../src/items/toolKit.js';

// The toolbox's fuel and air jobs by hand (#1613): a diesel bled at its lift pump, the air filter knocked out in the yard, the wrong fuel
// pumped out at the tank cap and the bowl drained, and the water let out of the sediment bowl under the fuel tap.

const DIESELS = ['hartley', 'yak', 'crag', 'vauclair'];
const plenty = () => ({ count: () => 9, take: () => {}, has: () => true });
const job = (id, kind, spec = jobSpec(id, kind)) => new HandJob(new BenchJob(kind, DEFAULT_BENCH_PARAMS, plenty()), spec);
const types = (events) => events.map((e) => e.type);
const having = (kind) => Object.keys(JOB_SPECS).filter((id) => JOB_SPECS[id].jobs[kind]);

/** Holds E for `seconds` in frames of 1/60 s, then lets go (unless `keep`); every event that came out. */
function hold(h, seconds, keep = false) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / 60) out.push(...h.update(1 / 60));
  if (!keep) out.push(...h.release());
  return out;
}

/** One step done right, a hold let go inside its window; its events and `with@on`. */
function stepRight(h) {
  const a = h.act;
  const out = h.use(a.with === HAND ? null : a.with, a.on);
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
/** Job `kind` on `id` done right up to (not including) step `step`. */
function upTo(id, kind, step, spec) {
  const h = job(id, kind, spec);
  for (let guard = 0; h.step && h.step.id !== step && guard < 20; guard++) stepRight(h);
  return h;
}

/** A diesel's fuel, with the lift pump's lever as quad.js works it (bleeding.js). */
function dieselQuad(airLock = 1, litres = 10) {
  const fuel = { airLock, litres, drain: () => 0 };
  return { fuel, bleed: (dt) => (fuel.litres <= 0 ? false : ((fuel.airLock = stepBleed(fuel.airLock, dt, { pumping: true }, DEFAULT_BLEED_PARAMS)), true)) };
}

describe('every vehicle with these jobs has them in its job spec (#1613)', () => {
  it('bleeding on the diesels, pumping out on every vehicle, the water at the tap on every petrol one with a tap, the filter on all', async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    for (const spec of ALL_SPECS) {
      const engine = { params: { ...spec.engine } };
      const diesel = !!spec.engine.compressionIgnition;
      expect(!!jobSpec(spec.id, 'bleed'), `${spec.id} bleed`).toBe(diesel);
      expect(!!jobSpec(spec.id, 'bleed'), `${spec.id} bleed, as the bench offers it`).toBe(jobAvailable('bleed', engine));
      expect(!!jobSpec(spec.id, 'pumpOut'), `${spec.id} pumpOut`).toBe(true);
      expect(!!jobSpec(spec.id, 'water'), `${spec.id} water`).toBe(!spec.fuel?.noTap && !spec.engine.runsOnDiesel);
      expect(!!jobSpec(spec.id, 'filter'), `${spec.id} filter`).toBe(true);
    }
    expect(having('bleed').sort()).toEqual([...DIESELS].sort());
    expect(having('pumpOut').length).toBe(Object.keys(JOB_SPECS).length); // the rusty quad's too, once it is going
    expect(having('water').sort()).toEqual(['adder', 'asp', 'bruin', 'clipper', 'farm300', 'hornet', 'plover', 'rb300', 'rusty', 'shepherd', 't185', 'tz65']);
    expect(specProblems()).toEqual([]);
  });

  it("every part the jobs name is on the vehicle's model, by a part it has, or at a spot on its body", async () => {
    const THREE = await import('three');
    const { buildAllModels } = await import('./helpers/vehicleModels.js');
    const { QUAD_SPECS } = await import('../src/vehicle/quadSpecs.js');
    const { poseSeat } = await import('../src/vehicle/underSeat.js');
    const models = Object.fromEntries((await buildAllModels()).map((m) => [m.id, m.model]));
    const check = (id, model) => {
      poseSeat(model, 1); // the quads' air box is under the seat, built the first time it comes off
      model.updateWorldMatrix(true, true);
      const meshes = [];
      model.traverse((o) => o.isMesh && o.visible && meshes.push(o));
      for (const kind of FUEL_AIR_KINDS) {
        const spec = jobSpec(id, kind);
        if (!spec) continue;
        for (const a of Object.values(spec.steps)) {
          if (!a) continue;
          const p = spec.parts[a.on];
          if (p.near) {
            // A marker by a part the model has (handJobHost.js nearMark); the yak's engine mounts are built with its engine, under the bed.
            if (id !== 'yak') expect(p.near.some((n) => model.getObjectByName(n)), `${id} ${kind} ${a.on} by ${p.near}`).toBe(true);
          } else if (p.spot) {
            // A tank cap at a spot on the body: within a few centimetres of a surface the model draws, looking every way from it.
            const at = new THREE.Vector3(...p.spot);
            const rc = new THREE.Raycaster();
            const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
            const gap = Math.min(...dirs.map((d) => (rc.set(at, new THREE.Vector3(...d)), rc.intersectObjects(meshes, false)[0]?.distance ?? Infinity)));
            expect(gap, `${id} ${kind} ${a.on} at ${p.spot}`).toBeLessThan(0.04);
          } else expect(model.getObjectByName(p.node), `${id} ${kind} ${a.on}`).toBeTruthy();
        }
      }
    };
    for (const [id, model] of Object.entries(models)) check(id, model);
    for (const donor of QUAD_SPECS) check('rusty', models[donor.id]);
  });

  it("the bench's manual has a page for each job on every vehicle the bench offers it on", async () => {
    const { ALL_SPECS } = await import('./helpers/vehicleModels.js');
    const { factsOf, hasPage, VEHICLE_BOOKS } = await import('../src/workshop/manual.js');
    for (const spec of ALL_SPECS) {
      if (!VEHICLE_BOOKS[spec.id]) continue;
      const f = factsOf(spec);
      for (const kind of FUEL_AIR_KINDS) expect(hasPage(kind, f), `${spec.id} ${kind}`).toBe(!!jobSpec(spec.id, kind));
    }
  });
});

describe('each job done by hand, on every vehicle that has it (#1613)', () => {
  it('is done to the end and clean', () => {
    for (const kind of FUEL_AIR_KINDS) {
      for (const id of having(kind)) {
        const h = job(id, kind);
        const { out } = doRight(h);
        expect(types(out), `${id} ${kind}`).toContain('done');
        expect(h.job.botched, `${id} ${kind}`).toBe(false);
      }
    }
    for (const id of having('filter')) {
      const h = job(id, 'filter', yardFilter(jobSpec(id, 'filter')));
      expect(types(doRight(h).out), `${id} yard filter`).toContain('done');
    }
  });

  it('each uses its own tools on its own parts', () => {
    expect(doRight(job('crag', 'bleed')).used).toEqual(['spanner10@bleedScrew', 'hand@liftPump', 'spanner10@bleedScrew']);
    expect(doRight(job('farm300', 'pumpOut')).used).toEqual(['hand@tankCap', 'hand@tankCap', 'crossScrewdriver@floatBowl', 'crossScrewdriver@floatBowl', 'hand@tankCap']);
    expect(doRight(job('vauclair', 'pumpOut')).used).toEqual(['hand@fuelFlap', 'hand@fuelFlap', 'flatScrewdriver@fuelFilter', 'flatScrewdriver@fuelFilter', 'hand@fuelFlap']);
    expect(doRight(job('griffin', 'pumpOut')).used).toEqual(['hand@tankFiller', 'hand@tankFiller', 'hand@tankFiller']); // injected: no bowl to drain
    expect(doRight(job('hartley', 'pumpOut')).used[0]).toBe('hand@tankCap'); // the tractor's cap on its cowl
    expect(doRight(job('bruin', 'water')).used).toEqual(['hand@sedimentBowl', 'flatScrewdriver@sedimentBowl', 'flatScrewdriver@sedimentBowl']);
    expect(doRight(job('plover', 'water')).used).toEqual(['hand@fuelLine', 'flatScrewdriver@fuelLine', 'flatScrewdriver@fuelLine']);
    expect(doRight(job('farm300', 'filter', yardFilter(jobSpec('farm300', 'filter')))).used).toEqual(['hand@airBoxClips', 'hand@airFilter', 'hand@airBoxClips', 'hand@airFilter', 'hand@airBoxClips']);
    expect(doRight(job('shepherd', 'filter', yardFilter(jobSpec('shepherd', 'filter')))).used).toEqual(['hand@airFilter', 'hand@carb', 'hand@airFilter']);
    expect(jobSpec('farm300', 'pumpOut').steps.pump.kit).toBe('hand pump');
    expect(jobSpec('crag', 'bleed').parts.bleedScrew.fixing).toEqual({ size: 10, tool: 'spanner10' });
    expect(PARTS.tankFiller.name).toBe('tank cap'); // the glossary's name, wherever it is
  });

  it('a wrong tool slips: the 13 mm spanner rounds the bleed screw, a screwdriver that does not fit cams out of a drain screw', () => {
    for (const id of having('bleed')) {
      const h = upTo(id, 'bleed', 'open');
      expect(types(h.use('spanner13', 'bleedScrew')), id).toEqual(['slip']);
      expect(types(hold(h, DEFAULT_HAND_JOB_PARAMS.roundAfter + 0.05)), id).toContain('rounded');
      expect(h.step.id, id).toBe('open'); // nothing came undone
      expect(types(upTo(id, 'pumpOut', 'bowl').use('crossScrewdriver', 'fuelFilter')), `${id} filter drain`).toEqual(['slip']);
    }
    for (const id of having('pumpOut').filter((v) => jobSpec(v, 'pumpOut').steps.bowl && !DIESELS.includes(v))) {
      expect(types(upTo(id, 'pumpOut', 'bowl').use('flatScrewdriver', 'floatBowl')), `${id} bowl`).toEqual(['slip']);
      expect(types(upTo(id, 'pumpOut', 'bowl').use('spanner10', 'floatBowl')), `${id} bowl spanner`).toContain('slip');
    }
    for (const id of having('water')) {
      const on = jobSpec(id, 'water').steps.open.on;
      expect(types(upTo(id, 'water', 'open').use('crossScrewdriver', on)), id).toEqual(['slip']);
    }
  });

  it('a tool in your hands on a step done by hand is put down first: the lever, the hand pump, the filter', () => {
    expect(types(upTo('crag', 'bleed', 'pump').use('spanner10', 'liftPump'))).toEqual(['handsFull']);
    expect(types(upTo('farm300', 'pumpOut', 'pump').use('crossScrewdriver', 'tankCap'))).toEqual(['handsFull']);
    expect(types(upTo('farm300', 'filter', 'out', yardFilter(jobSpec('farm300', 'filter'))).use('flatScrewdriver', 'airBoxClips'))).toEqual(['handsFull']);
  });

  it('too much force strips the bleed screw and the drain screws, in their own words, and the job is botched', () => {
    for (const id of having('bleed')) {
      const h = upTo(id, 'bleed', 'close');
      h.use('spanner10', 'bleedScrew');
      expect(types(hold(h, 2)), id).toContain('stripped');
      expect(h.job.botched, id).toBe(true);
      expect(h.strippedText, id).toMatch(/bleed screw.*stripped/);
    }
    for (const id of having('pumpOut').filter((v) => jobSpec(v, 'pumpOut').steps.shut)) {
      const a = jobSpec(id, 'pumpOut').steps.shut;
      const h = upTo(id, 'pumpOut', 'shut');
      h.use(a.with, a.on);
      expect(types(hold(h, 2)), id).toContain('stripped');
      expect(h.strippedText, id).toMatch(/drain screw has stripped/);
    }
    for (const id of having('water')) {
      const a = jobSpec(id, 'water').steps.shut;
      const h = upTo(id, 'water', 'shut');
      h.use(a.with, a.on);
      expect(types(hold(h, 2)), id).toContain('stripped');
      expect(h.strippedText, id).toMatch(/stripped/);
    }
  });

  it("a step out of order doesn't go", () => {
    const early = (h, tool, part) => h.use(tool, part).find((e) => e.type === 'early')?.text;
    for (const id of having('bleed')) {
      expect(early(job(id, 'bleed'), null, 'liftPump'), id).toBe('Slacken the bleed screw first');
      const h = job(id, 'bleed');
      h.use(null, 'liftPump');
      expect(h.step.id, id).toBe('open'); // nothing went
    }
    expect(early(job('farm300', 'pumpOut'), 'crossScrewdriver', 'floatBowl')).toBe('Pump the tank out first');
    expect(early(upTo('farm300', 'pumpOut', 'bowl'), null, 'tankCap')).toBe('Do the drain screw up first');
    expect(early(job('hartley', 'pumpOut'), 'flatScrewdriver', 'fuelFilter')).toBe('Pump the tank out first');
    for (const id of having('water')) expect(early(job(id, 'water'), 'flatScrewdriver', jobSpec(id, 'water').steps.open.on), id).toBe('Put a tray under it first');
    const yard = yardFilter(jobSpec('farm300', 'filter'));
    expect(early(upTo('farm300', 'filter', 'look', yard), null, 'airBoxClips')).toBe('Lift the filter out first');
  });
});

describe('what each job leaves (#1613)', () => {
  it("the lift pump's lever bleeds a stroke a click until the fuel runs through, and says so once when the tank is dry", () => {
    const q = dieselQuad(1);
    const h = upTo('crag', 'bleed', 'pump');
    h.job.turner = bleedTurner(q, 0.4);
    h.use(null, 'liftPump');
    hold(h, 2, true);
    expect(q.fuel.airLock).toBeGreaterThan(0); // two seconds of a six-second bleed
    expect(q.fuel.airLock).toBeLessThan(1);
    expect(h.job.turner.reading()).toMatch(/^The fuel line: /);
    hold(h, 6, true); // held on: it runs clear and the step is done
    expect(q.fuel.airLock).toBe(0);
    expect(h.step.id).toBe('close');
    const dry = dieselQuad(1, 0);
    const empty = vi.fn();
    const t = bleedTurner(dry, 0.4, empty);
    expect(t.click()).toBe('end');
    expect(t.click()).toBe('end');
    expect(empty).toHaveBeenCalledTimes(1);
    expect(dry.fuel.airLock).toBe(1);
  });

  it('bled from the menu clears the line; let go early by hand leaves some air; a stripped bleed screw lets air back in', () => {
    const fuel = { airLock: 1, litres: 5 };
    const menu = new BenchJob('bleed', DEFAULT_BENCH_PARAMS, plenty());
    expect(finishJob(menu, { fuel })).toBe('Bled: fuel right through to the injectors');
    expect(fuel.airLock).toBe(0);
    const q = dieselQuad(1);
    const h = upTo('crag', 'bleed', 'pump');
    h.job.turner = bleedTurner(q, 0.4);
    h.use(null, 'liftPump');
    hold(h, 1); // let go after a second
    doRight(h);
    expect(finishJob(h.job, { fuel: q.fuel })).toMatch(/^Not all the air is out/);
    const s = upTo('crag', 'bleed', 'close');
    s.use('spanner10', 'bleedScrew');
    hold(s, 2);
    const f2 = { airLock: 0, litres: 5 };
    s.job.turner = { click: () => 'end' };
    expect(finishJob(s.job, { fuel: f2 })).toMatch(/air back in/);
    expect(f2.airLock).toBe(DEFAULT_BENCH_PARAMS.bleedStripAir);
  });

  it('pumped out, the tank is empty and the engine no longer soaked; drained at the tap, the water is gone', () => {
    const engine = { dieselSoak: 0.4, params: { runsOnDiesel: false, strokes: 4 } };
    const fuel = { drain: vi.fn(() => 3.2) };
    const h = job('farm300', 'pumpOut');
    doRight(h);
    expect(finishJob(h.job, { engine, fuel })).toBe('Tank pumped out and the bowl drained: 3.2 L gone');
    expect(engine.dieselSoak).toBe(0);
    expect(fuel.drain).toHaveBeenCalled();
    const d = job('crag', 'pumpOut');
    doRight(d);
    expect(finishJob(d.job, { engine: { dieselSoak: 0, params: { runsOnDiesel: true } }, fuel: { drain: () => 20 } })).toMatch(/needs red diesel/);
    const w = job('bruin', 'water');
    doRight(w);
    const tap = { drainSediment: vi.fn(() => 0.1) };
    expect(finishJob(w.job, { fuel: tap })).toBe('Drained at the tap: the water has run out with 0.1 L of fuel');
    expect(tap.drainSediment).toHaveBeenCalled();
  });

  it('the filter knocked out in the yard is better, not clean, until the bench washes and oils it', () => {
    const filter = { clog: 0.8 };
    const y = job('farm300', 'filter', yardFilter(jobSpec('farm300', 'filter')));
    y.job.rough = true;
    doRight(y);
    expect(finishJob(y.job, { filter })).toMatch(/wants washing and oiling at the bench/);
    expect(filter.clog).toBe(DEFAULT_BENCH_PARAMS.filterYard);
    expect(yardFilter(jobSpec('farm300', 'filter')).parts.washer).toBeUndefined(); // no parts washer out there
    const b = job('farm300', 'filter');
    doRight(b);
    expect(finishJob(b.job, { filter })).toMatch(/washed and oiled/);
    expect(filter.clog).toBe(0);
  });
});

describe("the toolbox's buttons start each job by hand in the yard (#1613)", () => {
  const host = (unitOver = {}) => {
    const toast = vi.fn();
    const kit = new ToolKit();
    const ws = Object.create(Workshop.prototype);
    const fuel = { airLock: 1, litres: 5, params: { noTap: false }, hasWater: true, diesel: 0.3, bowlDiesel: 0 };
    ws.unit = { model: 'farm300', quad: { canAirLock: false, fuel, filter: { isClean: false }, liftSeat: null, tipBed: null }, engine: { params: {}, dieselSoak: 0 }, ...unitOver };
    ws.game = { spares: plenty(), hud: { toast }, companions: [], toolBoard: { kit, panelWhyNot: () => null }, utvTainted: () => true };
    ws.render = vi.fn();
    ws.close = vi.fn();
    const started = [];
    ws.game.bench = { params: DEFAULT_BENCH_PARAMS, say: vi.fn(), hand: { specFor: (u, kind) => jobSpec(u.model, kind), start: (u, j, spec, o) => started.push({ job: j, spec, o }) } };
    return { ws, kit, toast, started };
  };

  it('the pump out, the water and the air filter start by hand, the filter left rough; nothing changes until the job is done', () => {
    const { ws, kit, started } = host();
    kit.put('crossScrewdriver', 'box');
    ws.drainFuel();
    ws.drainWater();
    expect(ws.fuelByHand('filter')).toBe(true);
    expect(started.map((s) => s.job.kind)).toEqual(['pumpOut', 'water', 'filter']);
    expect(started.every((s) => s.o.yard)).toBe(true);
    expect(started[2].job.rough).toBe(true);
    expect(started[2].spec.steps.blow).toBeNull(); // no filter oil in the yard
    expect(ws.unit.quad.fuel.diesel).toBe(0.3); // the tank is pumped out by the job, not the button
  });

  it("a diesel's lift pump is bled by hand, with the 10 mm spanner from the box", () => {
    const { ws, kit, toast, started } = host({ model: 'crag', quad: { canAirLock: true, fuel: { airLock: 1, litres: 5, params: { noTap: true } }, filter: { isClean: true } }, engine: { params: { runsOnDiesel: true } } });
    kit.put('spanner10', 'board');
    expect(ws.fuelByHand('bleed')).toBe(true);
    expect(started).toEqual([]);
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/10 mm spanner.*put it in the box/), 3);
    kit.put('spanner10', 'box');
    ws.fuelByHand('bleed');
    expect(started[0].job.kind).toBe('bleed');
  });

  it('says why when there is nothing to do, and starts nothing', () => {
    const { ws, toast, started } = host();
    ws.unit.quad.fuel.hasWater = false;
    ws.unit.quad.filter.isClean = true;
    ws.drainWater();
    ws.fuelByHand('filter');
    expect(ws.fuelByHand('bleed')).toBe(false); // a petrol one has no job for it: its button is hidden
    expect(started).toEqual([]);
    expect(toast.mock.calls.map((c) => c[0])).toEqual(['There is no water in the sediment bowl', 'The air filter is clean']);
  });
});

describe('the bench and the panel offer each job only while there is something to do (#1613)', () => {
  const diesel = (airLock, tainted = false) => ({
    id: 'crag1', model: 'crag', engine: { params: { compressionIgnition: true, runsOnDiesel: true }, dieselSoak: 0 },
    quad: { canAirLock: true, fuel: { airLock, litres: 5, params: { noTap: true } }, faults: { canHave: () => false }, filter: { isClean: true } },
    tainted,
  });
  const bench = () => {
    const b = Object.create(Bench.prototype);
    const ws = Object.create(Workshop.prototype);
    ws.game = { utvTainted: (u) => u.tainted };
    b.game = { workshop: ws, spares: plenty() };
    b.params = DEFAULT_BENCH_PARAMS;
    b.fromPit = false;
    return b;
  };

  it("the bench menu's bleed and pump out go only with air in the line or the wrong fuel in", () => {
    const b = bench();
    expect(b.canBegin('bleed', diesel(0))).toBe(false);
    expect(b.canBegin('bleed', diesel(1))).toBe(true);
    expect(b.canBegin('pumpOut', diesel(0))).toBe(false);
    expect(b.canBegin('pumpOut', diesel(0, true))).toBe(true);
    expect(b.canBegin('water', diesel(1))).toBe(false); // a diesel has no sediment bowl
  });

  it('E on the bleed button starts the job by hand once and shuts the panel, with the old held lever left off', () => {
    const ws = Object.create(Workshop.prototype);
    const started = [];
    const kit = new ToolKit();
    kit.put('spanner10', 'box');
    ws.unit = diesel(1);
    ws.game = { spares: plenty(), hud: { toast: vi.fn() }, companions: [], toolBoard: { kit, panelWhyNot: () => null }, bench: { params: DEFAULT_BENCH_PARAMS, say: vi.fn(), hand: { specFor: (u, kind) => jobSpec(u.model, kind), start: (u, j) => started.push(j.kind) } } };
    ws.close = vi.fn();
    const i = ACTIONS.findIndex((a) => a.sel === '.ws-bleed');
    ws.selected = ROWS.length + i;
    ws.actionEls = ACTIONS.map(() => ({ disabled: false }));
    ws.hold = { held: 0, spent: false };
    ws.pressPicked({ isDown: (k) => k === 'KeyE', wasPressed: (k) => k === 'KeyE' });
    expect(started).toEqual(['bleed']);
    expect(ws.close).toHaveBeenCalledTimes(1);
    expect(ws.bleedKey).toBeFalsy();
  });
});
