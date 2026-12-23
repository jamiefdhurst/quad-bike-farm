import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { Bench } from '../src/workshop/bench.ts';
import { HandJobHost } from '../src/workshop/handJobHost.ts';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.ts';
import { JOB_SPECS } from '../src/workshop/handJob.ts';
import { Workshop } from '../src/workshop/workshop.ts';
import { YardPick } from '../src/workshop/yardPick.ts';
import { YARD_JOBS, YARD_JOB_BY_ID, groupByPart, firstNode } from '../src/workshop/yardJobs.ts';
import { ToolKit } from '../src/items/toolKit.ts';
import { applyIdle } from '../src/vehicle/quadVariation.ts';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { TyreSet } from '../src/vehicle/tyres.ts';
import { faultKindsFor } from '../src/vehicle/faults.ts';

// The toolbox panel is gone (#1616): the box goes down open by a vehicle, and every job it offered starts on the vehicle's own part.

/** The panel's rows (each way) and buttons as it was before #1616, so nothing it offered is lost. */
const PANEL_ROWS = ['idle', 'mixture', 'jet', 'limiter', 'revs', 'clutch', 'tyres'];
const PANEL_BUTTONS = ['service', 'plugChange', 'bleed', 'filter', 'puncture', 'belt', 'cable', 'carb', 'mounts', 'battery', 'terminals', 'tap', 'chain', 'drain', 'water', 'strip', 'silencer', 'reset', 'podAnalogue', 'podDigital', 'podOff'];

describe('the yard jobs table (#1616)', () => {
  it('has every row of the panel each way and every one of its buttons', () => {
    for (const row of PANEL_ROWS) for (const way of ['up', 'down']) expect(YARD_JOB_BY_ID[`row:${row}:${way}`], `${row} ${way}`).toBeTruthy();
    for (const id of PANEL_BUTTONS) expect(YARD_JOB_BY_ID[id], id).toBeTruthy();
    expect(YARD_JOBS).toHaveLength(PANEL_ROWS.length * 2 + PANEL_BUTTONS.length);
  });

  it('groups the jobs on one part together, in order', () => {
    const [a, b, c] = YARD_JOBS;
    expect(groupByPart([{ part: 'x', job: a }, { part: 'y', job: b }, { part: 'x', job: c }])).toEqual([{ part: 'x', jobs: [a, c] }, { part: 'y', jobs: [b] }]);
    expect(firstNode(['a', 'b', 'c'], (n) => n !== 'a')).toBe('b');
    expect(firstNode(['a'], () => false)).toBeNull();
  });
});

let models;
beforeAll(async () => {
  models = await buildAllModels();
  // The parts made the first time a quad's seat comes off and the Yak's bed tips, so every part is there to find.
  const { poseSeat } = await import('../src/vehicle/underSeat.ts');
  const { buildBedBay } = await import('../src/vehicle/yakBay.ts');
  for (const { id, model } of models) {
    if (id === 'yak') buildBedBay(model.getObjectByName('bodyRoot'));
    else if (model.getObjectByName('seat') && model.getObjectByName('bodyRoot')) poseSeat(model, 1);
  }
});

/** A stand-in game round a real hand job host and the real picker, for finding parts on `model`. */
function finder({ id, model, layout }, off = []) {
  const game = { scene: new THREE.Scene(), interaction: { add: (i) => i }, shed: null, workshop: { offStock: () => off } };
  const bench = { manual: null };
  const host = new HandJobHost(game, bench);
  game.bench = { hand: host };
  const wheels = (layout?.wheels ?? []).map((w, i) => ({ i, name: w.name }));
  const unit = { id, model: id, quad: { model, layout: { wheels: layout?.wheels ?? [] }, faults: { started: {}, levels: {} }, tyres: { realWheels: wheels } } };
  return { pick: new YardPick(game), unit };
}

describe('every job the panel offered is on a part of every vehicle (#1616)', () => {
  // Every part in sight, as with a car's bonnet up, the Yak's bed tipped and a quad's seat off (the parts show only then, which yardPick follows).
  const all = (v, off) => {
    const f = finder(v, off);
    f.pick.inSight = () => true;
    return f;
  };

  it('starts every job a vehicle has a job by hand for on that job\'s own part, on every vehicle', () => {
    const wrong = [];
    for (const v of models) {
      for (const job of YARD_JOBS) {
        if (!job.kinds.some((k) => JOB_SPECS[v.id]?.jobs?.[k])) continue;
        const { pick, unit } = all(v, ['idle']);
        const parts = pick.partFor(unit, job);
        if (!parts.length) wrong.push(`${v.id} ${job.id}: no part`);
        for (const p of parts) {
          if (p.quick || p.part.startsWith('quick:')) wrong.push(`${v.id} ${job.id}: not on its own part (${p.part})`);
          if (!v.model.getObjectById(p.node.id) && p.node.parent !== v.model) wrong.push(`${v.id} ${job.id}: ${p.part} is not on the model`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('keeps a job with no job by hand on that vehicle, the old quick way, on a part its model names', () => {
    const farm300 = models.find((m) => m.id === 'farm300');
    // The rusty quad is one of the regular quads under its rust, with no job by hand for its plug, service, filter, cable, starter or silencer.
    const rusty = { ...farm300, id: 'rusty' };
    for (const id of ['service', 'plugChange', 'filter', 'cable', 'tap', 'strip', 'silencer']) {
      const { pick, unit } = all(rusty);
      const [p] = pick.partFor(unit, YARD_JOB_BY_ID[id]);
      expect(p?.quick, id).toBe(true);
    }
    // A car's and the tractor's clutch bite: no springs to get at (the Yak's are on its pulley).
    for (const id of ['tor', 'crag', 'finch', 'griffin', 'vauclair', 'hartley']) {
      const { pick, unit } = all(models.find((m) => m.id === id));
      for (const way of ['up', 'down']) expect(pick.partFor(unit, YARD_JOB_BY_ID[`row:clutch:${way}`])[0]?.quick, `${id} ${way}`).toBe(true);
    }
  });

  it('waits for the jobs under a car\'s bonnet to be in sight, rather than putting them on another part', () => {
    const tor = models.find((m) => m.id === 'tor');
    const { pick, unit } = finder(tor);
    for (const id of ['service', 'row:idle:up', 'row:limiter:up', 'cable']) expect(pick.partFor(unit, YARD_JOB_BY_ID[id]), id).toEqual([]); // bonnet shut
    pick.inSight = () => true;
    expect(pick.partFor(unit, YARD_JOB_BY_ID.service)[0]?.part).toBe('plugCap');
  });

  it('keeps the parts of the vehicle the box was put down by, though the box is past its usual reach of it', () => {
    const { game, unit, ws, pick } = yard();
    game.toolbox.held = true;
    ws.putDownBy(unit);
    game.toolbox.model.position.set(4, 0, 0); // at a long vehicle's end
    pick.update(1);
    expect(pick.unit).toBe(unit);
    game.toolbox.model.position.set(7, 0, 0);
    pick.update(1);
    expect(pick.unit).toBeNull();
  });

  it('puts the tyres\' jobs on every valve, each with its own wheel', () => {
    const v = models.find((m) => m.id === 'farm300');
    const { pick, unit } = finder(v);
    expect(pick.partFor(unit, YARD_JOB_BY_ID['row:tyres:up']).map((p) => p.wheel)).toEqual(['fl', 'fr', 'rl', 'rr']);
  });
});

/** The Farm 300 with its real model and params, by a toolbox standing open, in a stand-in game round the real toolbox and picker. */
function yard(id = 'farm300') {
  const v = models.find((m) => m.id === id);
  const spec = v.spec;
  const engine = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine };
  const vehicle = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
  applyIdle(engine, vehicle, spec.idleRange[0]);
  const tyres = new TyreSet();
  const kinds = faultKindsFor({ gearbox: spec.tractor || spec.manual ? {} : null, manual: !!spec.manual, tractor: !!spec.tractor, car: !!spec.car, utv: !!spec.utv, chainDrive: !!spec.chainDrive, engine, fuel: spec.fuel ?? {} });
  const model = v.model; // shared: a clone can't copy what jobs leave in userData
  const quad = {
    model, params: vehicle, speed: 0, position: new THREE.Vector3(0, 0, 0), layout: { wheels: v.layout.wheels }, tyres, liftSeat: null, tipBed: null,
    fuel: { params: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel }, airLock: 0, hasWater: false, diesel: 0, bowlDiesel: 0 }, physics: { applyParams: vi.fn() },
    faults: { started: {}, levels: {}, caps: {}, canHave: (k) => kinds.has(k), fix: vi.fn(() => false) },
    filter: { isClean: true, state: 'clean' },
  };
  const unit = { id, model: id, label: spec.name, spec, quad, engine: { params: engine, dayTemp: 12, dayDamp: 0.5, bore: 0, isRunning: false, state: 'off', wear: 0, scuff: 0, silencerOff: false, silencerBlown: 0, dieselSoak: 0 }, smoke: { params: { warmDensity: 0.2 } } };
  const kit = new ToolKit();
  kit.put('socketSet', 'box');
  const wheels = [];
  const toolbox = { held: false, carried: false, model: { position: new THREE.Vector3(1.2, 0, 0) } };
  const game = {
    scene: new THREE.Scene(), camera: new THREE.Object3D(), units: [unit], toolbox, handsFull: false,
    interaction: { items: [], add(i) { this.items.push(i); return i; } },
    player: { isRiding: false, lookEnabled: true, moveEnabled: true },
    hud: { toast: vi.fn() }, audioHub: { useCue: vi.fn() }, companions: [], shed: null, spares: { count: () => 9, has: () => true, take: vi.fn(), give: vi.fn() },
    toolBoard: { kit, standingOpen: true, panelWhyNot: () => null, models: {}, sync: vi.fn() },
    tools: { putToolboxDown: vi.fn(() => (toolbox.held = false)) },
    openWheel: (title, options) => wheels.push({ title, options }),
    world: { heightAt: () => 0 }, podRack: null, utvTainted: () => false, input: { isDown: () => false, wasPressed: () => false },
  };
  const bench = Object.assign(Object.create(Bench.prototype), { game, params: { ...DEFAULT_BENCH_PARAMS }, unit: null, job: null, held: null, hidden: [], services: new Map(), render: () => {}, say: vi.fn(), close: vi.fn() });
  bench.hand = new HandJobHost(game, bench);
  game.bench = bench;
  game.workshop = new Workshop(game);
  game.yardPick = new YardPick(game);
  return { game, unit, wheels, pick: game.yardPick, ws: game.workshop };
}

const groupWith = (pick, id) => pick.groups.find((g) => g.jobs.some((j) => j.id === id));

describe('the toolbox in the yard, with no panel (#1616)', () => {
  it('opens no panel: E with the box in your hands puts it down open by the vehicle', () => {
    const { game, unit, ws } = yard();
    game.toolbox.held = true;
    game.toolBoard.standingOpen = false;
    expect(ws.prompt(unit)).toEqual({ action: `Open the toolbox by the ${unit.label}`, keys: [['G', 'Put it down shut']] });
    ws.putDownBy(unit);
    expect(game.tools.putToolboxDown).toHaveBeenCalled();
    expect(game.toolBoard.standingOpen).toBe(true);
    expect('isOpen' in ws).toBe(false);
    expect(typeof ws.open).toBe('undefined');
    expect(ws.unit).toBeNull();
  });

  it('starts a part\'s one job by hand with E on it, the prompt naming it', () => {
    const { game, pick } = yard();
    pick.update(1);
    const mounts = groupWith(pick, 'mounts');
    expect(mounts.jobs.map((j) => j.id)).toEqual(['mounts']);
    expect(pick.prompt(mounts)).toEqual({ action: 'Nip up the engine mounts', keys: [] });
    pick.use(mounts);
    expect(game.bench.hand.active).toBe(true);
    expect(game.bench.hand.hand.job.kind).toBe('nipMounts');
    pick.update(1);
    expect(pick.groups).toEqual([]); // a job by hand is on: the parts are its own
  });

  it('a look 3 degrees off a part the box offers takes the part, not the vehicle, by the cone in "Toolbox in the yard" (#2118)', async () => {
    const { offReport } = await import('../src/workshop/partReach.ts');
    const { game, unit, pick } = yard();
    pick.update(1);
    expect(game.interaction.items.filter((i) => i.cone).map((i) => i.cone())).toEqual(pick.proxies.map(() => pick.params.coneDegrees));
    expect(pick.params.coneDegrees).toBe(6);
    // The vehicle's own target, a box round it as quad.ts makes it, among what you can look at.
    const model = unit.quad.model;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.45, 2.2), new THREE.MeshBasicMaterial({ visible: false }));
    box.position.y = new THREE.Box3().setFromObject(model).min.y + 1.45 / 2;
    model.add(box);
    model.updateMatrixWorld(true);
    game.interaction.items.push({ unit, target: box, prompt: () => 'Ride it', feedback: 'own' });
    const set = game.bench.hand.targetSet();
    const lines = offReport(set.parts, game.bench.hand.reachWorld(set.model), 3);
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) expect(l.misses['the vehicle'] ?? 0, l.name).toBe(0);
    box.removeFromParent();
  });

  it('opens a wheel of a part\'s jobs, its reading in the title and each way\'s trade-off as its hint, and starts the one picked', () => {
    const { game, pick, wheels } = yard();
    pick.update(1);
    const idle = groupWith(pick, 'row:idle:up');
    expect(idle.jobs.map((j) => j.id)).toEqual(['row:idle:up', 'row:idle:down']);
    expect(pick.prompt(idle)).toEqual({ action: 'Work on the idle screw', keys: [] });
    pick.use(idle);
    expect(wheels[0].title).toMatch(/^The idle screw: [\d,]+ rpm, stock [\d,]+ rpm: warm idle$/);
    expect(wheels[0].options.map((o) => o.label)).toEqual(['Wind the idle up', 'Wind the idle down']);
    expect(wheels[0].options[0].hint).toMatch(/tickover/);
    wheels[0].options[0].run();
    expect(game.bench.hand.hand.job.kind).toBe('idleUp');
  });

  it('offers nothing with the box shut, in your hands, or away from the vehicle, or with it running', () => {
    const { game, pick, unit } = yard();
    game.toolBoard.standingOpen = false;
    pick.update(1);
    expect(pick.unit).toBeNull();
    game.toolBoard.standingOpen = true;
    game.toolbox.model.position.set(6, 0, 0);
    pick.update(1);
    expect(pick.unit).toBeNull();
    game.toolbox.model.position.set(1.2, 0, 0);
    unit.engine.isRunning = true;
    pick.update(1);
    expect(pick.unit).toBeNull();
    unit.engine.isRunning = false;
    pick.update(1);
    expect(pick.unit).toBe(unit);
  });

  it('a quick turn where the vehicle has no job by hand says where the setting is now', () => {
    const { game, unit, ws } = yard();
    game.bench.hand.tuneSpec = () => null; // as a car's clutch, with no springs to get at
    ws.yardRun(unit, YARD_JOB_BY_ID['row:idle:up']);
    expect(game.bench.hand.active).toBe(false);
    expect(game.hud.toast).toHaveBeenLastCalledWith(expect.stringMatching(/^Idle screw: [\d,]+ rpm$/));
  });
});


describe('every job the toolbox offers on a part starts by hand on the vehicle, as its button or row did (#1616)', () => {
  // What each would be, by hand, with something for it to do: the faults started, the filter dirty, water and diesel in the fuel, a
  // two-stroke nipped up, a pod in the box, every tool to hand. A quick check with nothing wrong says so instead (it gives nothing away).
  const ready = (id) => {
    const t = yard(id);
    const { game, unit, ws } = t;
    Object.assign(unit.quad.faults, { started: { belt: true, cable: true, carb: true, chain: true, puncture: true }, caps: { belt: 1, cable: 1, carb: 1, chain: 1, puncture: 1 } });
    Object.assign(unit.engine, { wear: 0.3, scuff: 0.2, freeSeized: vi.fn(() => true) });
    Object.assign(unit.quad.fuel, { hasWater: true, diesel: 0.1, airLock: 0.5 });
    unit.quad.canAirLock = !!unit.engine.params.runsOnDiesel;
    unit.quad.filter = { isClean: false, state: 'dirty', clean: vi.fn() };
    game.utvTainted = () => true;
    for (const k of ['crossScrewdriver', 'socketSet', 'tyreLevers', 'pump', 'hammer', 'pointsFile']) game.toolBoard.kit.put(k, 'box');
    game.podRack = { podOn: () => null, inToolbox: () => true };
    ws.pressureWhyNot = () => null; // the compressor's line in reach
    return t;
  };
  const BY_HAND = {
    'row:idle:up': 'idleUp', 'row:idle:down': 'idleDown', 'row:mixture:down': 'leaner', 'row:mixture:up': 'richer', 'row:jet:up': 'jetBigger', 'row:jet:down': 'jetSmaller',
    'row:limiter:up': 'stopOut', 'row:limiter:down': 'stopIn', 'row:revs:up': 'revsUp', 'row:revs:down': 'revsDown', 'row:tyres:up': 'tyresUp', 'row:tyres:down': 'tyresDown',
    service: 'yardService', plugChange: 'plug', bleed: 'bleed', filter: 'filter', puncture: 'plugTyre', belt: 'newBelt', cable: 'cable', carb: 'carb', mounts: 'nipMounts',
    battery: 'chargeOn', terminals: 'cleanTerminals', chain: 'chain', tap: 'tapStarter', drain: 'pumpOut', water: 'water', strip: 'stripDown', silencer: 'silencerOff',
    podAnalogue: 'podAnalogue', podDigital: 'podDigital',
  };

  it('on the Farm 300, the Hornet, the Bruin and the tractor, between them every one of the panel\'s jobs', () => {
    const seen = new Set();
    const wrong = [];
    for (const id of ['farm300', 'hornet', 'bruin', 'hartley']) {
      const { pick } = ready(id);
      pick.update(1);
      const offered = pick.groups.flatMap((g) => g.jobs.map((job) => ({ g, job })));
      for (const { g, job } of offered) {
        if (job.id === 'reset' || job.id === 'podOff') continue; // below: they want something off stock, a pod on
        const t = ready(id);
        t.pick.update(1);
        const group = t.pick.groups.find((o) => o.part === g.part);
        if (group.jobs.length === 1) t.pick.use(group);
        else (t.pick.use(group), t.wheels[0].options.find((o) => o.label === t.ws.yardLabel(t.unit, job)).run());
        const kind = t.game.bench.hand.hand?.job.kind;
        if (!job.kinds.some((k) => JOB_SPECS[id]?.jobs?.[k])) {
          if (kind) wrong.push(`${id} ${job.id}: has no job by hand, yet started ${kind}`); // the old quick way (a four-stroke freed in the yard)
          continue;
        }
        const want = job.row === 'clutch' ? (job.dir > 0 ? ['clutchStiffer', 'pulleyStiffer'] : ['clutchSofter', 'pulleySofter']) : [BY_HAND[job.id]];
        if (!want.includes(kind)) wrong.push(`${id} ${job.id} on the ${g.name}: ${kind ?? `not by hand (${t.game.hud.toast.mock.calls.at(-1)?.[0]})`}`);
        seen.add(job.id);
      }
    }
    expect(wrong).toEqual([]);
    expect(YARD_JOBS.map((j) => j.id).filter((id) => !seen.has(id) && id !== 'reset' && id !== 'podOff')).toEqual([]);
  });

  it('puts it back to stock by hand once something is off stock, and takes a pod off by hand once one is on', () => {
    const t = ready('farm300');
    t.ws.quads.get(t.unit) ?? t.ws.entryFor(t.unit);
    t.ws.quads.get(t.unit).settings.idle += 100;
    t.ws.yardRun(t.unit, YARD_JOB_BY_ID.reset);
    expect(t.game.bench.hand.hand?.job.kind).toBe('stock');
    const p = ready('farm300');
    p.game.podRack = { podOn: () => 'analogue', inToolbox: () => false };
    p.ws.yardRun(p.unit, YARD_JOB_BY_ID.podOff);
    expect(p.game.bench.hand.hand?.job.kind).toBe('podOff');
  });
});

describe('the targets on a vehicle\'s parts', () => {
  it('share one geometry and material made before play, so a vehicle with many parts in sight builds nothing new (#1787)', () => {
    const game = { scene: new THREE.Scene(), interaction: { add: (i) => i }, shed: null, workshop: { offStock: () => [] } };
    game.bench = { hand: null };
    const pick = new YardPick(game);
    pick.unit = { quad: { model: new THREE.Group() } };
    const groups = Array.from({ length: 21 }, () => ({ node: new THREE.Group(), jobs: [] }));
    pick.place(groups);
    expect(pick.proxies).toHaveLength(21);
    expect(new Set(pick.proxies.map((p) => p.geometry))).toEqual(new Set([pick.proxyGeometry]));
    expect(new Set(pick.proxies.map((p) => p.material))).toEqual(new Set([pick.proxyMaterial]));
  });
});
