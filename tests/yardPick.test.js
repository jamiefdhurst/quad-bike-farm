import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { yardGame } from './helpers/yardGame.js';
import { HandJobHost } from '../src/workshop/handJobHost.ts';
import { JOB_SPECS } from '../src/workshop/handJob.ts';
import { YardPick, DEFAULT_YARD_PICK_PARAMS, YARD_PICK_PARAM_RANGES } from '../src/workshop/yardPick.ts';
import { YardGlow, GLOW, glowPulse, STAND_IN_LONGEST, longestOf } from '../src/workshop/yardGlow.ts';
import { MaterialPool } from '../src/core/materialPool.ts';
import { buildGameTree } from '../src/console/gameTree.ts';
import { YARD_JOBS, YARD_JOB_BY_ID, groupByPart, firstNode } from '../src/workshop/yardJobs.ts';
import { PANEL_TOOLS } from '../src/items/toolKit.ts';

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
function yard(id = 'farm300', options = {}) {
  return yardGame(models.find((m) => m.id === id), options);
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

  it('offers one job on the idle screw, both ways in it, its reading on the prompt, and starts it on E (#2186: it was a wheel of a job each way)', () => {
    const { game, pick, wheels } = yard();
    pick.update(1);
    const idle = groupWith(pick, 'row:idle:up');
    expect(idle.jobs.map((j) => j.id)).toEqual(['row:idle:up']);
    expect(pick.prompt(idle).action).toMatch(/^Set the idle \([\d,]+ rpm, stock [\d,]+ rpm: warm idle, (in tolerance|[\d,]+ rpm (high|low))\)$/); // (#2123)
    pick.use(idle);
    expect(wheels).toEqual([]);
    expect(game.bench.hand.hand.job.kind).toBe('idleUp');
  });

  it("reads the idle screw against the specifications page's tickover (#2123): in tolerance as dealt, and by how many rpm out", () => {
    const { unit, ws } = yard();
    const job = YARD_JOB_BY_ID['row:idle:up'];
    expect(unit.spec.idleRange).toEqual([1050, 1150]); // the Farm 300's page: 1,050 to 1,150 rpm
    const s = ws.entryFor(unit).settings;
    expect(s.idle).toBe(1050); // dealt at the bottom of its range
    expect(ws.yardReading(unit, job)).toBe('1,050 rpm, stock 1,050 rpm: warm idle, in tolerance');
    s.idle = 1150;
    expect(ws.yardReading(unit, job)).toMatch(/^1,150 rpm, stock 1,050 rpm: .*, in tolerance$/);
    s.idle = 1200;
    expect(ws.yardReading(unit, job)).toMatch(/^1,200 rpm, stock 1,050 rpm: .*, 50 rpm high$/);
    s.idle = 950;
    expect(ws.yardReading(unit, job)).toMatch(/^950 rpm, stock 1,050 rpm: .*, 100 rpm low$/);
    expect(ws.tuneReading(unit, 'idle')).toBe('Idle screw: 950 rpm, 100 rpm low'); // the guide's line under the crosshair says the same
  });

  it('offers no mixture screw on an injected engine, as its specifications page has none (#2123)', () => {
    const ursa = yard('ursa');
    const farm = yard();
    for (const dir of ['up', 'down']) {
      expect(ursa.ws.yardShown(ursa.unit, YARD_JOB_BY_ID[`row:mixture:${dir}`]), dir).toBe(false);
      expect(farm.ws.yardShown(farm.unit, YARD_JOB_BY_ID[`row:mixture:${dir}`]), dir).toBe(true);
    }
    expect(ursa.ws.yardShown(ursa.unit, YARD_JOB_BY_ID['row:idle:up'])).toBe(true);
  });

  it("reads a swapped engine's tickover against its own vehicle's page, and says nothing when that vehicle isn't here (#2123)", () => {
    const { game, unit, ws } = yard();
    const rb300 = models.find((m) => m.id === 'rb300');
    expect(rb300.spec.idleRange).toEqual([800, 900]);
    ws.entryFor(unit).settings.idle = 850; // the RB300's engine keeps its own tickover in the Farm 300 (vehicle/engineSwap.ts)
    unit.engineOrigin = { from: 'rb300', label: 'RB300' };
    game.units.push({ id: 'rb300', spec: rb300.spec });
    expect(ws.tuneReading(unit, 'idle')).toBe('Idle screw: 850 rpm, in tolerance');
    game.units.pop();
    expect(ws.tuneReading(unit, 'idle')).toBe('Idle screw: 850 rpm');
    unit.engineOrigin = null; // its own engine again: the Farm 300's page
    expect(ws.tuneReading(unit, 'idle')).toBe('Idle screw: 850 rpm, 200 rpm low');
  });

  it('offers nothing with the box shut, in your hands, or away from the vehicle, or with it moving', () => {
    const { game, pick, unit } = yard();
    game.toolBoard.standingOpen = false;
    pick.update(1);
    expect(pick.unit).toBeNull();
    game.toolBoard.standingOpen = true;
    game.toolbox.model.position.set(6, 0, 0);
    pick.update(1);
    expect(pick.unit).toBeNull();
    game.toolbox.model.position.set(1.2, 0, 0);
    unit.quad.speed = 1; // since #2122 a running engine is no bar (the next test): a vehicle on the move is
    pick.update(1);
    expect(pick.unit).toBeNull();
    unit.quad.speed = 0;
    pick.update(1);
    expect(pick.unit).toBe(unit);
  });

  it('with the engine running the idle screw offers its job and the plug cap says to switch it off first (#2122)', () => {
    const { game, pick, unit, ws } = yard();
    unit.engine.isRunning = true;
    unit.engine.state = 'running';
    game.toolbox.held = true;
    game.toolBoard.standingOpen = false;
    expect(ws.prompt(unit)).toEqual({ action: `Open the toolbox by the ${unit.label}`, keys: [['G', 'Put it down shut']] });
    ws.putDownBy(unit);
    expect(game.toolBoard.standingOpen).toBe(true);
    pick.update(1);
    expect(pick.unit).toBe(unit);
    const idle = groupWith(pick, 'row:idle:up');
    expect(pick.prompt(idle).action).toMatch(/^Set the idle \(/); // its one job (#2186), not refused
    expect(pick.prompt(idle).action).not.toMatch(/off first/);
    const plug = groupWith(pick, 'plugChange');
    const off = `switch the ${unit.label} off first`;
    expect(pick.prompt(plug)).toEqual({ info: `The ${plug.name}: ${off}`, keys: [] });
    expect(pick.offered(pick.groups.indexOf(plug))).toBe(true); // it still glows (#1870): its prompt says what to do
    pick.use(plug);
    expect(game.bench.hand.active).toBe(false);
    expect(game.hud.toast).toHaveBeenLastCalledWith(`Switch the ${unit.label} off first`);
    // The mixture, the throttle stop and the tyres offer theirs; the rest say to switch it off, on a part or a wheel's slice.
    for (const id of ['row:mixture:up', 'row:mixture:down', 'row:limiter:up', 'row:limiter:down', 'row:tyres:down']) expect(ws.yardWhyNot(unit, YARD_JOB_BY_ID[id]), id).toBeNull();
    expect(ws.yardWhyNot(unit, YARD_JOB_BY_ID['row:tyres:up'])).toBeNull(); // no compressor and the pump on the board: the one tyre job starts by thumb (#2186)
    for (const id of ['row:revs:up', 'row:clutch:up', 'service', 'mounts', 'terminals', 'silencer']) expect(ws.yardWhyNot(unit, YARD_JOB_BY_ID[id]), id).toBe(`Switch the ${unit.label} off first`);
    pick.use(idle);
    expect(game.bench.hand.hand.job.kind).toBe('idleUp'); // with it running (#2122), both ways in the one job (#2186)
  });

  it('the toolbox is not put down by a running vehicle with someone on it, at the bars or on the back (#2122)', () => {
    const { game, unit, ws } = yard();
    unit.engine.isRunning = true;
    unit.engine.state = 'running';
    game.toolbox.held = true;
    game.toolBoard.standingOpen = false;
    for (const seat of ['driver', 'rider']) {
      unit.quad[seat] = {};
      expect(ws.prompt(unit), seat).toEqual({ text: `Switch the ${unit.label} off first   ·   [K] ignition   ·   [G] put the toolbox down` });
      ws.putDownBy(unit);
      expect(game.toolBoard.standingOpen, seat).toBe(false);
      expect(game.hud.toast).toHaveBeenLastCalledWith('Switch it off first');
      unit.quad[seat] = null;
    }
    expect(ws.prompt(unit)).toEqual({ action: `Open the toolbox by the ${unit.label}`, keys: [['G', 'Put it down shut']] });
  });

  it('a quick turn where the vehicle has no job by hand says where the setting is now', () => {
    const { game, unit, ws } = yard();
    game.bench.hand.tuneSpec = () => null; // as a car's clutch, with no springs to get at
    ws.yardRun(unit, YARD_JOB_BY_ID['row:idle:up']);
    expect(game.bench.hand.active).toBe(false);
    expect(game.hud.toast).toHaveBeenLastCalledWith(expect.stringMatching(/^Idle screw: [\d,]+ rpm, (in tolerance|[\d,]+ rpm (high|low))$/)); // against the specifications (#2123)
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
    const quick = new Set(); // rows shown on a vehicle with no job by hand for them: the quick way, both ways of it offered
    for (const id of ['farm300', 'hornet', 'bruin', 'hartley']) {
      const r = ready(id);
      const { pick } = r;
      for (const j of YARD_JOBS) if (j.row && r.ws.yardShown(r.unit, j) && !j.kinds.some((k) => r.game.bench.hand.tuneSpec(r.unit, k))) quick.add(j.id);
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
          else seen.add(job.id); // offered as the quick way, which is what the tractor's clutch bite is to be (#2186)
          continue;
        }
        const want = job.row === 'clutch' ? (job.dir > 0 ? ['clutchStiffer', 'pulleyStiffer'] : ['clutchSofter', 'pulleySofter']) : [BY_HAND[job.id]];
        if (!want.includes(kind)) wrong.push(`${id} ${job.id} on the ${g.name}: ${kind ?? `not by hand (${t.game.hud.toast.mock.calls.at(-1)?.[0]})`}`);
        seen.add(job.id);
      }
    }
    expect(wrong).toEqual([]);
    // A row's other way is in its one job by hand (#2186), offered on its own only as the quick way (the tractor's clutch bite): a row is
    // let off only where it is never the quick way on any of the four, so the quick way's rows are still held to being offered.
    const inJob = (j) => j.row && !quick.has(j.id);
    expect(YARD_JOBS.filter((j) => !seen.has(j.id) && j.id !== 'reset' && j.id !== 'podOff' && !inJob(j)).map((j) => j.id)).toEqual([]);
    expect(quick.size).toBeGreaterThan(0); // the tractor's clutch bite at least
  });

  it('puts a part\'s jobs on the part whose target its own would lie inside, so a look can have each: the strip down on the plug cap (#2125)', () => {
    // The head nuts' target (and the quick strip's on a four-stroke's head) sat 1 to 6 cm from the plug cap's, and a look at it went
    // through the plug cap's ball first, which took it: "Strip it down" could never be started on ten vehicles.
    for (const id of ['farm300', 'hornet', 'bruin']) {
      const { pick } = ready(id);
      pick.update(1);
      const cap = pick.groups.find((g) => g.part === 'plugCap');
      expect(cap.jobs.map((j) => j.id), id).toEqual(['service', 'plugChange', 'strip']);
      const spots = pick.proxies.slice(0, pick.groups.length).map((p) => p.getWorldPosition(new THREE.Vector3()));
      const inside = pick.groups.flatMap((g, i) => pick.groups.slice(0, i).filter((o, j) => !g.wheel && !o.wheel && spots[i].distanceTo(spots[j]) < 0.06).map((o) => `${id}: the ${g.name} inside the ${o.name}`));
      expect(inside).toEqual([]);
    }
  });

  it('offers the silencer back on at its place once it is off, on the bikes and the cars too, which have no seat to put it by (#2125)', async () => {
    const { showSilencer } = await import('../src/workshop/kitYardSteps.ts');
    for (const id of ['t185', 'shepherd', 'tor']) {
      const t = ready(id);
      t.unit.engine.silencerOff = true;
      showSilencer(t.unit.quad.model, false);
      if (t.unit.quad.bonnet) t.unit.quad.bonnet.set(true);
      t.pick.update(1);
      const group = t.pick.groups.find((g) => g.jobs.some((j) => j.id === 'silencer'));
      expect(group?.part, id).toBe('silencer');
    }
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

describe('a slow puncture, from the foot pump on the tool board to the job (#1862)', () => {
  /**
   * The Farm 300 with a slow puncture in its rear left tyre, you beside it, the toolbox open by it or not (`box`), and the foot pump
   * `pump`: 'box', 'board' or 'held'. The tyre valves' own targets (tyreValves.ts, #2121) are there too.
   */
  const punctured = (pump, { box = true } = {}) => {
    const t = yard('farm300', { valves: true });
    Object.assign(t.unit.quad.faults, { started: { puncture: true }, levels: { puncture: 0.5 }, caps: { puncture: 1 }, tyre: 2 });
    t.unit.quad.tyres.psi[2] = 1.6;
    const kit = t.kit;
    if (pump === 'held') {
      kit.takeOut('footPump');
      t.game.handsFull = true; // a tool in your hands fills them (game.ts handsFull)
    } else kit.put('footPump', pump);
    t.game.toolBoard.panelWhyNot = (job) => kit.whyNot(PANEL_TOOLS[job] ?? [], false); // as the tool board says it (toolBoard.ts)
    t.game.toolBoard.standingOpen = box;
    t.pick.update(1);
    t.valves.update(1);
    return t;
  };
  const itemOf = (t, proxy) => t.game.interaction.items.find((x) => x.target === proxy);
  /** What each tyre and valve you can look at offers now, by its name and wheel: the box's parts, then the valves' own. */
  const offered = (t) => [
    ...t.pick.groups.map((g, i) => [`${g.name} ${g.wheel ?? g.at?.node?.replace(/^wheel_/, '') ?? ''}`, itemOf(t, t.pick.proxies[i])]),
    ...t.valves.valves.map((v, i) => [`valve ${v.wheel}`, itemOf(t, t.valves.proxies[i])]),
  ].filter(([name, item]) => /tyre|valve/.test(name) && item.isAvailable()).map(([name, item]) => `${name}: ${JSON.stringify(item.prompt())}`);
  const tyreOf = (t) => {
    const i = t.pick.groups.findIndex((g) => g.jobs.some((j) => j.id === 'puncture'));
    const item = itemOf(t, t.pick.proxies[i]);
    return { group: t.pick.groups[i], item, available: item.isAvailable(), prompt: item.prompt() };
  };

  it('the punctured tyre offers the job with the pump in the box', () => {
    const t = punctured('box');
    const tyre = tyreOf(t);
    expect(tyre.group.name).toBe('tyre');
    expect(tyre.group.at.node).toBe('wheel_rl');
    expect(tyre.available).toBe(true);
    expect(tyre.prompt).toEqual({ action: 'Pump and patch the tyres', keys: [] });
    t.pick.use(tyre.group);
    expect(t.game.bench.hand.hand?.job.kind).toBe('plugTyre');
  });

  it('with the pump on the tool board, the tyre says where the pump is, and E there starts nothing', () => {
    const t = punctured('board');
    const tyre = tyreOf(t);
    expect(tyre.available).toBe(true);
    expect(tyre.prompt).toEqual({ info: 'The foot pump is on the tool board: fetch it to pump and patch the tyres', keys: [] });
    t.pick.use(tyre.group);
    expect(t.game.bench.hand.active).toBe(false);
  });

  it('with the pump in your hands, the tyre offers the job, which starts with it to hand', () => {
    const t = punctured('held');
    const tyre = tyreOf(t);
    expect(tyre.available).toBe(true);
    expect(tyre.prompt).toEqual({ action: 'Pump and patch the tyres', keys: [] });
    t.pick.use(tyre.group);
    expect(t.game.bench.hand.hand?.job.kind).toBe('plugTyre');
  });

  it('what each tyre and valve offers at each point, from the pump on its outline to the job', () => {
    const say = {};
    for (const [name, pump, box] of [['box', 'box', true], ['board', 'board', true], ['held', 'held', true], ['held, no box', 'held', false], ['no box', 'board', false]]) {
      say[name] = offered(punctured(pump, { box }));
    }
    const t = punctured('box');
    const rl = (t.unit.quad.tyres.psi[2] * (1 - t.unit.quad.tyres.P.flatDrop * 0.5)).toFixed(1);
    // Each valve's pressure and how it stands against the specifications' 3.5 to 4.5 psi (#2123): the sound ones at 4.0, the punctured one under.
    const against = (psi) => (psi === '4.0' ? 'in tolerance' : `${(3.5 - Number(psi)).toFixed(1)} psi low`);
    // The box's one tyre job on each valve (#2186: it was two, on a wheel), its reading after it.
    const set = (w, psi = '4.0') => `tyre valve ${w}: {"action":"Set the tyre pressures (${psi} psi, ${against(psi)}; tread Front 100%   Rear 100%)","keys":[]}`;
    const pumpUp = (w, words, psi = '4.0', then = '') => `valve ${w}: {"action":"Pump the ${words} tyre up (${psi} psi, ${against(psi)})${then}","hold":true,"keys":[["G","Put the foot pump down"]]}`;
    const letDown = (w, words, psi = '4.0') => `valve ${w}: {"action":"Let the ${words} tyre down (${psi} psi, ${against(psi)})","hold":true,"keys":[]}`;
    const mended = ": it won't hold until the puncture is mended. ";
    expect(say).toEqual({
      'box': [set('fl'), set('fr'), set('rl', rl), set('rr'), 'tyre rl: {"action":"Pump and patch the tyres","keys":[]}'],
      'board': [set('fl'), set('fr'), set('rl', rl), set('rr'), 'tyre rl: {"info":"The foot pump is on the tool board: fetch it to pump and patch the tyres","keys":[]}'],
      'held': ['tyre rl: {"action":"Pump and patch the tyres","keys":[]}', pumpUp('fl', 'front left'), pumpUp('fr', 'front right'), pumpUp('rl', 'rear left', rl, `${mended}Start \\"Pump and patch the tyres\\" on the tyre`), pumpUp('rr', 'rear right')],
      'held, no box': [pumpUp('fl', 'front left'), pumpUp('fr', 'front right'), pumpUp('rl', 'rear left', rl, `${mended}Put the toolbox down by it first`), pumpUp('rr', 'rear right')],
      'no box': [letDown('fl', 'front left'), letDown('fr', 'front right'), letDown('rl', 'rear left', rl), letDown('rr', 'rear right')],
    });
  });

  it('glows what is offered (#1870): with the pump in your hands only the punctured tyre, with them empty every part', () => {
    const held = punctured('held');
    held.unit.quad.model.updateMatrixWorld(true);
    held.pick.glowFrame(0.1);
    const tyre = tyreOf(held).group;
    const pool = held.game.bench.hand.materials;
    expect(new Set(held.pick.glow.glowing)).toEqual(held.pick.partMeshes(held.pick.groups.indexOf(tyre), pool));
    held.pick.unglow();
    const box = punctured('box');
    box.pick.glowFrame(0.1);
    const all = new Set(box.pick.groups.flatMap((_, i) => [...box.pick.partMeshes(i, pool)]));
    expect(all.size).toBeGreaterThan(held.pick.partMeshes(held.pick.groups.indexOf(tyre), pool).size);
    expect(new Set(box.pick.glow.glowing)).toEqual(all);
    box.pick.unglow();
  });
});

describe('the parts the open toolbox has a job on glow (#1870)', () => {
  // A quad, a side-by-side, the tractor and a bike: their parts and how they are drawn differ.
  const VEHICLES = ['farm300', 'yak', 'hartley', 'shepherd'];
  // The offered parts that glow nothing: each draws nothing of its own and sits on nothing small enough to stand in for it, or on a body
  // panel. docs/decisions/items.md, "#1870", has the count on every vehicle.
  const GLOW_NOTHING = {
    farm300: [],
    yak: ['battery', 'blackTerminal', 'tankFiller'],
    hartley: ['engineMounts', 'drainPlug', 'battery', 'blackTerminal', 'podClamp'],
    shepherd: ['chainGuard'],
  };

  /** The vehicle by the open box, its offers found and a frame of the glow run `t` seconds into its pulse; each mesh's own material kept to compare. */
  const glowing = (id, t = 0.1) => {
    const y = yard(id);
    const own = new Map();
    y.unit.quad.model.traverse((o) => o.isMesh && own.set(o, o.material));
    y.emissive = new Map([...own.values()].map((m) => [m, m.emissive?.getHex()]));
    y.unit.quad.model.updateMatrixWorld(true);
    y.pick.update(1);
    y.pool = y.game.bench.hand.materials;
    y.missed = y.pool.missed;
    y.pick.glowFrame(t);
    y.own = own;
    y.offered = y.pick.groups.map((g, i) => ({ g, meshes: y.pick.partMeshes(i, y.pool) }));
    return y;
  };
  /** Every mesh of the vehicle back on its own material, and the glow's copies all back in the pool. */
  const allBack = (y) => {
    expect(y.pick.glow.glowing).toEqual([]);
    expect(y.pick.glow.copies.size).toBe(0);
    for (const [m, mat] of y.own) expect(m.material, m.name).toBe(mat);
  };

  it('with the box open by a vehicle, each offered part\'s meshes glow in a job by hand\'s colour and pulse, where they are, on copies from the pool made at load', () => {
    const counts = {};
    for (const id of VEHICLES) {
      const y = glowing(id);
      const lit = new Set(y.pick.glow.glowing);
      const withMeshes = y.offered.filter((o) => o.meshes.size);
      counts[id] = `${withMeshes.length} of ${y.offered.length}`;
      expect(y.offered.length, id).toBeGreaterThan(10);
      expect(y.offered.filter((o) => !o.meshes.size).map((o) => o.g.part), `${id}: the parts that glow nothing`).toEqual(GLOW_NOTHING[id]);
      const want = GLOW.clone().multiplyScalar(glowPulse(0.1) * y.pick.params.glow);
      for (const { g, meshes } of withMeshes) {
        for (const m of meshes) {
          expect(lit.has(m), `${id} ${g.name}: ${m.name}`).toBe(true);
          expect(m.material, `${id} ${g.name}`).not.toBe(y.own.get(m)); // a copy: the quad's own material is shared with others of it
          expect(m.material.emissive.r, `${id} ${g.name}`).toBeCloseTo(want.r, 6);
          expect(m.material.emissive.g, `${id} ${g.name}`).toBeCloseTo(want.g, 6);
          // Where the part is, never through the bodywork: its own depth test, transparency and draw order.
          expect(m.material.depthTest, `${id} ${g.name}`).toBe(y.own.get(m).depthTest);
          expect(m.material.transparent, `${id} ${g.name}`).toBe(y.own.get(m).transparent);
          expect(m.renderOrder, `${id} ${g.name}`).toBe(0);
        }
      }
      expect(lit).toEqual(new Set(withMeshes.flatMap((o) => [...o.meshes])));
      // Nothing built: no copy made new, none short, and one copy for each material the glowing meshes share.
      expect(y.pool.missed, id).toBe(y.missed);
      expect(y.pick.glow.short, id).toBe(0);
      expect(y.pick.glow.copies.size, id).toBe(new Set([...lit].map((m) => y.own.get(m))).size);
      for (const [own] of y.pick.glow.copies) expect(own.emissive.getHex(), id).toBe(y.emissive.get(own)); // the quad's own materials untouched
      // The pulse moves the copies' glow, frame by frame.
      y.pick.glowFrame(0.3);
      expect([...lit][0].material.emissive.r).toBeCloseTo(GLOW.r * glowPulse(0.4) * y.pick.params.glow, 6);
      y.pick.unglow();
      allBack(y);
    }
    expect(Object.keys(counts)).toEqual(VEHICLES);
  });

  it('a spot on a node, or a part that draws nothing of its own, glows by the one mesh its target sits on, if no bigger than a part', () => {
    const y = glowing('farm300');
    const starter = y.offered.find((o) => o.g.name === 'starter motor');
    expect(starter.g.node.isMesh).toBeFalsy();
    expect([...starter.meshes].map((m) => m.name)).toEqual(['engineCases']); // the cast cases it is bolted to (#2331)
    // Each tyre valve lights one mesh of its own wheel, the same one on every wheel, not the whole wheel, which had all four wheels solid
    // orange in the first shots.
    const valves = y.offered.filter((o) => o.g.name === 'tyre valve');
    expect(valves.length).toBe(4);
    for (const valve of valves) {
      const wheel = new Set();
      valve.g.node.traverseVisible((o) => o.isMesh && o.material.visible && wheel.add(o));
      expect(valve.meshes.size, valve.g.part).toBe(1);
      expect(wheel.has([...valve.meshes][0]), valve.g.part).toBe(true);
      expect(wheel.size, valve.g.part).toBeGreaterThan(1);
    }
    // The same piece of each wheel, its tyre, which the valve is inside (the shots had the tyres lit on one side and the rims on the other),
    // the very mesh the front left tyre's own job lights.
    const lengths = valves.map((v) => longestOf([...v.meshes][0]).toFixed(2));
    expect(new Set(lengths).size, lengths.join(' ')).toBe(1);
    const tyre = y.offered.find((o) => o.g.part === 'tyre');
    expect([...valves.find((v) => v.g.part === 'valve_fl').meshes]).toEqual([...tyre.meshes]);
    // A mesh standing in from elsewhere on the vehicle is no longer than a part, and never a panel of the body or on a wheel: the clutch
    // cover lit the fenders' 0.93 m body mesh in the first shots, and lights the crankcase now.
    expect([...y.offered.find((o) => o.g.part === 'clutchCover').meshes].map((m) => m.name)).toEqual(['engineCases']);
    for (const { g, meshes } of y.offered) {
      for (const m of meshes) {
        if (g.node.getObjectById(m.id)) continue;
        expect(longestOf(m), g.name).toBeLessThanOrEqual(STAND_IN_LONGEST);
        let named = m;
        while (named && !named.name) named = named.parent;
        expect(['bodyRoot', 'body'], `${g.name}: ${named?.name}`).not.toContain(named?.name);
        for (let o = m; o; o = o.parent) expect(o.name, g.name).not.toMatch(/^(wheel|roadWheel)_/);
      }
    }
    y.pick.unglow();
  });

  it('lights the same meshes however far the wheels have rolled and whichever way the vehicle faces', () => {
    for (const id of VEHICLES) {
      const y = glowing(id);
      const model = y.unit.quad.model;
      const lit = (pose) => y.offered.map(({ g }, i) => `${pose} ${g.part}: ${[...y.pick.partMeshes(i, y.pool)].map((m) => m.id).join(',')}`);
      const atRest = lit('').map((s) => s.trim());
      const spins = [];
      model.traverse((o) => o.name === 'spin' && spins.push(o));
      expect(spins.length, id).toBeGreaterThan(1);
      for (const turn of [0.4, 1.1, 2]) {
        for (const s of spins) s.rotation.x += turn;
        model.rotation.y += turn * 0.7;
        model.updateMatrixWorld(true);
        expect(lit('').map((s) => s.trim()), `${id} turned ${turn}`).toEqual(atRest);
      }
      for (const s of spins) s.rotation.x -= 3.5; // back as it was, for the tests after
      model.rotation.y -= 3.5 * 0.7;
      model.updateMatrixWorld(true);
      y.pick.unglow();
    }
  });

  it('goes when the box is picked up or shut, you get on, the bench opens or a job starts, and comes back when it can', () => {
    for (const id of VEHICLES) {
      const y = glowing(id);
      const { game, pick, unit } = y;
      const lit = pick.glow.glowing.length;
      expect(lit, id).toBeGreaterThan(0);
      const ways = [
        ['the box picked up', () => (game.toolbox.held = true), () => (game.toolbox.held = false)],
        ['the box shut', () => (game.toolBoard.standingOpen = false), () => (game.toolBoard.standingOpen = true)],
        ['you get on', () => (game.player.isRiding = true), () => (game.player.isRiding = false)],
        ['the bench opens', () => (game.bench.unit = unit), () => (game.bench.unit = null)],
      ];
      for (const [way, go, back] of ways) {
        go();
        pick.glowFrame(0.016); // the very next frame, not the next look at the offers
        allBack(y);
        back();
        pick.glowFrame(0.016);
        expect(pick.glow.glowing.length, `${id}: back after ${way}`).toBe(lit);
      }
      // A job by hand starting takes the glow off before its own glow takes a part, so the job's glow keeps each mesh's own material.
      // (the first part whose one job starts by hand: a quick check with nothing wrong says so instead)
      const host = game.bench.hand;
      const started = pick.groups.find((g, i) => g.at && g.jobs.length === 1 && pick.offered(i) && (pick.use(g), host.active));
      expect(host.active, `${id}: ${started?.name}`).toBe(true);
      allBack(y);
      host.glow(0.016);
      for (const [m, mat] of host.xrayed) expect(mat, `${id}: the job's glow on ${m.name}`).toBe(y.own.get(m) ?? mat);
      pick.glowFrame(0.016);
      expect(pick.glow.glowing, id).toEqual([]);
      host.stop();
      for (const [m, mat] of y.own) expect(m.material, `${id}: ${m.name} after the job`).toBe(mat);
    }
  });

  it('is as strong as the tunable says, and off with it at 0 or the tick off', () => {
    const y = glowing('farm300');
    const m = y.pick.glow.glowing[0];
    y.pick.params.glow = 2;
    y.pick.glowFrame(0);
    expect(m.material.emissive.r).toBeCloseTo(GLOW.r * glowPulse(0.1) * 2, 6);
    y.pick.params.glow = 0;
    y.pick.glowFrame(0.016);
    allBack(y);
    y.pick.params.glow = 1;
    y.pick.glowOn = false;
    y.pick.glowFrame(0.016);
    allBack(y);
    expect(DEFAULT_YARD_PICK_PARAMS.glow).toBe(0.6);
    expect(YARD_PICK_PARAM_RANGES.glow).toEqual([0, 2, 0.05]);
  });

  it('does nothing at all with nothing offered and nothing glowing', () => {
    const y = yard('farm300');
    y.game.toolBoard.standingOpen = false;
    y.pick.update(1);
    const spy = vi.spyOn(y.pick, 'boxStandsOpen');
    y.pick.glowFrame(0.016);
    expect(spy).not.toHaveBeenCalled();
    expect(y.pick.glowKey).toBe('');
  });

  it('carries a mud or snow coat\'s shader hook to its copy, and takes it off before the copy goes back', () => {
    const pool = new MaterialPool([[THREE.MeshStandardMaterial, 2]]);
    pool.top();
    const muddy = new THREE.MeshStandardMaterial();
    muddy.onBeforeCompile = () => {};
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), muddy);
    const glow = new YardGlow();
    glow.show([mesh], pool);
    expect(mesh.material).not.toBe(muddy);
    expect(mesh.material.onBeforeCompile).toBe(muddy.onBeforeCompile);
    const copy = mesh.material;
    glow.clear();
    expect(mesh.material).toBe(muddy);
    expect(Object.hasOwn(copy, 'onBeforeCompile')).toBe(false);
    expect(pool.left(muddy)).toBe(2);
  });

  it('sets one pulse value a frame, on the one colour every copy shares, and gives each copy its own back', () => {
    const pool = new MaterialPool([[THREE.MeshStandardMaterial, 2]]);
    pool.top();
    const red = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    const black = new THREE.MeshStandardMaterial({ color: 0x000000 });
    const meshes = [red, black].map((m) => new THREE.Mesh(new THREE.BoxGeometry(), m));
    const spares = [...pool.spare.get(THREE.MeshStandardMaterial)];
    const ownColours = new Map(spares.map((s) => [s, s.emissive]));
    const glow = new YardGlow();
    glow.show(meshes, pool);
    glow.tick(0.2, 0.6);
    const [a, b] = meshes.map((m) => m.material);
    expect(a.emissive).toBe(glow.colour);
    expect(b.emissive).toBe(glow.colour);
    expect(glow.colour.r).toBeCloseTo(GLOW.r * glowPulse(0.2) * 0.6, 6);
    glow.clear();
    for (const s of spares) expect(s.emissive).toBe(ownColours.get(s));
  });

  it('can be turned off and on from the console at farm.yardGlow', () => {
    const y = yard('farm300');
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const flag = buildGameTree(standIn({ units: [], companions: [], weather: {}, yardPick: y.pick }), {}).children().farm.children().yardGlow;
    expect(flag.get()).toBe(true);
    flag.set(false);
    expect(y.pick.glowOn).toBe(false);
    flag.set(true);
    expect(y.pick.glowOn).toBe(true);
  });
});
