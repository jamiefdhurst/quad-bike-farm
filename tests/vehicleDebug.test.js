import { describe, it, expect } from 'vitest';
import { DEFAULT_ENGINE_PARAMS } from '../src/engine/engineParams.ts';
import { setQuirk, setFault, clearFaults, fixEverything, putRight, problemSummary, quirkLabel, engineReadouts } from '../src/debug/vehicleDebug.ts';
import { FAULT_KINDS } from '../src/vehicle/faults.ts';
import { TyreSet } from '../src/vehicle/tyres.ts';
import { StickyStarter } from '../src/vehicle/stickyStarter.ts';
import { MotWear } from '../src/farm/mot.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { BrakeState } from '../src/vehicle/brakeState.ts';
import { CarbIcing } from '../src/vehicle/carbIcing.ts';
import { FrozenCable } from '../src/vehicle/frozenCable.ts';
import { Spotlamps } from '../src/vehicle/spotlamps.ts';
import { Snorkel } from '../src/vehicle/snorkel.ts';
import { SnowChains } from '../src/vehicle/snowChains.ts';
import { SnowBlade } from '../src/vehicle/snowBlade.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { FuelSystem, DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { readSource } from '../tools/sourceFiles.mjs';
import { stream } from '../src/core/random.ts';

const unitWith = () => ({
  engine: { fouling: 0.5, clog: 0.6, wear: 0.4, scuff: 0.3, overheat: 0.2, seized: true, water: 0.4, dieselSoak: 0.4, silencerBlown: 0.5, boiled: true, coolant: 0.2, coolantLeak: 2, battery: 1 },
  quad: { startTrouble: 3, faults: new Faults(undefined, stream(1, 'test')), quirks: new QuirkSet(['tapStiff'], undefined, stream(1, 'test')), sump: { level: 0.2 }, fuel: Object.assign(new FuelSystem({ ...DEFAULT_FUEL_PARAMS }), { water: 0.05, sediment: 0.6 }), brakes: Object.assign(new BrakeState(undefined, stream(1, 'test')), { wet: 0.8, binding: true }), iceCable: Object.assign(new FrozenCable(undefined, stream(1, 'test')), { ice: 0.9 }), carbIce: Object.assign(new CarbIcing(), { ice: 0.7 }) },
});

describe('vehicle debug helpers', () => {
  it('adds and removes quirks, never both fuel gauge lies', () => {
    const q = new QuirkSet(['fuelHigh'], undefined, stream(1, 'test'));
    setQuirk(q, 'fuelSticks', true);
    expect(q.kinds).toEqual(['fuelSticks']);
    setQuirk(q, 'hornFlaky', true);
    setQuirk(q, 'fuelSticks', false);
    expect(q.kinds).toEqual(['hornFlaky']);
  });

  it('sets and clears faults', () => {
    const f = new Faults(undefined, stream(1, 'test'));
    setFault(f, 'belt', 0.7);
    expect(f.started.belt).toBe(true);
    expect(f.levels.belt).toBe(0.7);
    setFault(f, 'belt', 0);
    expect(f.started.belt).toBe(false);
    setFault(f, 'puncture', 0.5);
    setFault(f, 'carb', 0.5);
    clearFaults(f);
    expect(f.any).toBe(false);
    expect(f.tyre).toBe(-1);
  });

  it('fixes everything but leaves quirks', () => {
    const u = unitWith();
    setFault(u.quad.faults, 'cable', 0.8);
    u.quad.faults.hasChain = true;
    u.quad.faults.kept.chainOff = true;
    u.quad.faults.kept.chainLube = 0;
    expect(problemSummary(u)).toContain('chain off the sprocket');
    expect(problemSummary(u)).toContain('chain dry');
    expect(problemSummary(u)).toContain('seized');
    expect(problemSummary(u)).toContain('brake binding');
    expect(problemSummary(u)).toContain('throttle cable frozen');
    expect(problemSummary(u)).toContain('carb iced');
    expect(problemSummary(u)).toContain('water in the fuel');
    u.quad.fuel.wax = 0.7;
    expect(problemSummary(u)).toContain('diesel waxed 0.70');
    u.engine.thermostat = 0.7;
    u.engine.heatLocked = true;
    expect(problemSummary(u)).toContain('thermostat stuck 0.70');
    expect(problemSummary(u)).toContain('overheated');
    fixEverything(u);
    expect(u.quad.fuel.wax).toBe(0);
    expect(u.engine.thermostat).toBe(0);
    expect(u.engine.heatLocked).toBe(false);
    expect(problemSummary(u)).toBe('nothing wrong');
    expect(u.quad.quirks.kinds).toEqual(['tapStiff']);
    expect(u.quad.quirks.tapStiff).toBe(0);
    expect(u.quad.sump.level).toBe(1);
    expect(u.quad.fuel.water + u.quad.fuel.sediment + u.quad.fuel.bowlWater).toBe(0);
    expect(u.quad.faults.chainOff).toBe(false);
    expect(u.quad.faults.kept.chainLube).toBe(1);
    expect(u.quad.startTrouble).toBe(0); // a hard start is a problem the girls keep a quad alive for
  });

  // Every problem problemSummary can name, one per `bits.push` in it (the fault kinds' loop is one): a new problem fails this until it is
  // here, and so until fixEverything clears it too (#259).
  it('puts right every problem the Problems list can name', () => {
    const u = unitWith();
    const q = u.quad;
    const e = u.engine;
    const problems = {
      'a fault': () => FAULT_KINDS.forEach((k) => setFault(q.faults, k, 0.5)),
      'valves too tight': () => (q.faults.kept.valveTight = true),
      'chain off the sprocket': () => ((q.faults.hasChain = true), (q.faults.kept.chainOff = true)),
      'chain dry': () => (q.faults.kept.chainLube = 0),
      'cable-tied': () => (q.faults.kept.tied = 1),
      'spotlamps aimed badly': () => ((q.spotlamps = new Spotlamps(true)), q.spotlamps.fit(0.35)),
      'snorkel leaking': () => ((q.snorkel = new Snorkel(true)), q.snorkel.fit(0.35)),
      'snow blade pin sloppy': () => ((q.snowBlade = new SnowBlade(true)), q.snowBlade.fit(true)),
      'snow chains worn': () => ((q.snowChains = new SnowChains(true)), q.snowChains.fit(0), q.snowChains.wear.fill(0.8)),
      'bulbs, wipers or horn worn out': () => ((q.motWear = new MotWear()), (q.motWear.horn = 0.9)),
      seized: () => (e.seized = true),
      scuffed: () => (e.scuff = 0.3),
      'plug fouled': () => (e.fouling = 0.5),
      'filter clogged': () => (e.clog = 0.6),
      worn: () => (e.wear = 0.4),
      'water in it': () => (e.water = 0.4),
      'diesel-soaked': () => (e.dieselSoak = 0.4),
      'water in the fuel': () => (q.fuel.water = 0.05),
      'bald tyres': () => ((q.tyres = new TyreSet()), (q.tyres.tread = { front: 0.05, rear: 0.05 })),
      'battery flat': () => (e.battery = 0.1),
      'brakes wet': () => (q.brakes.wet = 0.8),
      'brakes hot': () => (q.brakes.heat = 0.8),
      'brake binding': () => (q.brakes.binding = true),
      'carb iced': () => (q.carbIce.ice = 0.7),
      'air in the fuel line': () => (q.fuel.airLock = 0.5),
      'starter stuck': () => ((q.sticky = new StickyStarter(undefined, stream(1, 'test'))), (q.sticky.stuck = true)),
      'diesel waxed': () => (q.fuel.wax = 0.7),
      'throttle cable frozen': () => (q.iceCable.ice = 0.9),
      'boiled over': () => (e.boiled = true),
      'thermostat stuck': () => (e.thermostat = 0.7),
      overheated: () => (e.heatLocked = true),
    };
    const source = readSource('src/debug/vehicleDebug.ts');
    const body = source.slice(source.indexOf('export function problemSummary'), source.indexOf('export function engineReadouts'));
    expect(Object.keys(problems).length).toBe(body.split('bits.push(').length - 1);
    Object.values(problems).forEach((give) => give());
    q.fuel.diesel = q.fuel.bowlDiesel = 0.4; // red diesel in a petrol tank, which soaks the engine again as it runs
    const said = problemSummary(u);
    for (const name of Object.keys(problems)) if (name !== 'a fault') expect(said).toContain(name);
    for (const kind of FAULT_KINDS) expect(said).toContain(`${kind} 0.50`);
    const litres = q.fuel.litres;
    fixEverything(u);
    expect(problemSummary(u)).toBe('nothing wrong');
    expect([q.fuel.diesel, q.fuel.bowlDiesel, q.fuel.litres, e.battery]).toEqual([0, 0, litres, 1]);
  });

  it('leaves a diesel\'s tank full of diesel when putting it right (#259)', () => {
    const u = unitWith();
    u.quad.fuel = new FuelSystem({ ...DEFAULT_FUEL_PARAMS, startDiesel: 1 });
    fixEverything(u);
    expect([u.quad.fuel.diesel, u.quad.fuel.bowlDiesel]).toEqual([1, 1]);
  });

  it('does not list an empty tank as a problem, and putting it right leaves it empty (#259)', () => {
    const u = unitWith();
    fixEverything(u);
    u.quad.fuel.litres = 0;
    expect(problemSummary(u)).toBe('nothing wrong');
    fixEverything(u);
    expect(u.quad.fuel.litres).toBe(0);
  });

  it('puts right what needs the game too: fits a battery that is out, puts the engine back and straightens the trailer (#259)', () => {
    const u = unitWith();
    const calls = [];
    const game = {
      power: { debugBatteryIn: (x) => calls.push(['batteryIn', x]) },
      debugEngineOut: (x, out) => calls.push(['engineOut', x, out]),
      trailerOf: () => ({ motion: { jammed: true } }),
      debugJackknife: (x, fold) => calls.push(['jackknife', x, fold]),
    };
    u.engine.battery = 0.1;
    putRight(u, game);
    expect(problemSummary(u)).toBe('nothing wrong');
    expect(calls).toEqual([['batteryIn', u], ['engineOut', u, false], ['jackknife', u, false]]);
    calls.length = 0;
    putRight(u, { ...game, trailerOf: () => null });
    expect(calls.map((c) => c[0])).toEqual(['batteryIn', 'engineOut']);
  });

  it('lists a cracked plastic and the cable-tied ones as problems, and putting it right gives it new plastics without the ties (#144)', () => {
    const u = unitWith();
    u.quad.faults.damage('plastic', 0.6, 1);
    u.quad.faults.tiePlastic();
    u.quad.faults.damage('plastic', 0.6, 4);
    expect(problemSummary(u)).toContain('plastic');
    expect(problemSummary(u)).toContain('cable-tied: front right mudguard');
    fixEverything(u);
    expect([u.quad.faults.has('plastic'), u.quad.faults.plasticPiece, u.quad.faults.kept.tied]).toEqual([false, -1, 0]);
  });

  it('lists a snow blade\'s sloppy pin as a problem, and putting it right tightens it but leaves the blade on (#141)', () => {
    const u = unitWith();
    u.quad.snowBlade = new SnowBlade(true);
    u.quad.snowBlade.fit(true);
    expect(problemSummary(u)).toContain('snow blade pin sloppy');
    fixEverything(u);
    expect(u.quad.snowBlade.sloppy).toBe(false);
    expect(u.quad.snowBlade.fitted).toBe(true);
    expect(problemSummary(u)).toBe('nothing wrong');
  });
  it('lists worn snow chains as a problem, and putting it right makes them new but leaves them on (#142)', () => {
    const u = unitWith();
    u.quad.snowChains = new SnowChains(true);
    u.quad.snowChains.fit(0);
    u.quad.snowChains.fit(1);
    u.quad.snowChains.wear.fill(0.8);
    expect(problemSummary(u)).toContain('snow chains worn 0.80');
    fixEverything(u);
    expect(u.quad.snowChains.wear).toEqual([0, 0, 0, 0]);
    expect(u.quad.snowChains.fitted).toEqual([true, true, false, false]);
    expect(problemSummary(u)).toBe('nothing wrong');
  });
  it('lists a leaking snorkel as a problem, and putting it right seals it but leaves it fitted', () => {
    const u = unitWith();
    u.quad.snorkel = new Snorkel(true);
    u.quad.snorkel.fit(0.35);
    expect(problemSummary(u)).toContain('snorkel leaking');
    fixEverything(u);
    expect(u.quad.snorkel.seal).toBe(1);
    expect(u.quad.snorkel.fitted).toBe(true);
    expect(problemSummary(u)).toBe('nothing wrong');
  });

  it('lists badly aimed spotlamps as a problem, and putting it right aims them true but leaves them fitted', () => {
    const u = unitWith();
    u.quad.spotlamps = new Spotlamps(true);
    u.quad.spotlamps.fit(0.35);
    expect(problemSummary(u)).toContain('spotlamps aimed badly');
    fixEverything(u);
    expect(u.quad.spotlamps.aim).toBe(1);
    expect(u.quad.spotlamps.fitted).toBe(true);
    expect(problemSummary(u)).toBe('nothing wrong');
  });

  it('labels quirks readably', () => {
    expect(quirkLabel('headlightFlicker')).toBe('headlight flicker');
  });
});

describe('engineReadouts', () => {
  const eng = (params) => ({ params, isRunning: true, temperature: 0.2, dayTemp: 3, heat: 0.4, pink: 0.3, soak: 0.6, overheat: 0, steam: 0, boiled: false, coolantPuddle: 0, glow: 0, nip: 0, tick: 0, oilBurn: 0, oilRich: 0, jetOn: 1, jetErr: 0, valveLoose: 0.2, valveTight: 0, chill: 0, sheltered: false });
  const keys = (params) => engineReadouts(eng(params)).map((m) => m.key);

  it('shows pinking and heat soak on an air-cooled petrol engine', () => {
    expect(keys({ strokes: 4 })).toEqual(expect.arrayContaining(['overheating', 'pinking', 'heatSoak', 'valves']));
    expect(engineReadouts(eng({ strokes: 4 })).find((m) => m.key === 'pinking').get(eng({ strokes: 4 }))).toBe(0.3);
  });

  it('shows condensation on every engine', () => {
    const e = eng(DEFAULT_ENGINE_PARAMS);
    expect(engineReadouts(e).find((m) => m.key === 'condensing').get(e)).toBeGreaterThan(0.3);
  });

  it('leaves out what an engine cannot do', () => {
    expect(keys({ strokes: 4, waterCooled: true })).not.toContain('pinking');
    expect(keys({ strokes: 4, waterCooled: true })).toContain('steam');
    expect(keys({ strokes: 4, compressionIgnition: true })).toContain('glow');
    expect(keys({ strokes: 4 })).not.toContain('glow');
    expect(keys({ strokes: 2 })).toEqual(expect.arrayContaining(['jetting', 'oilRich']));
    expect(keys({ strokes: 2 })).not.toContain('valves');
  });

  it('has a unique key and a label for each', () => {
    for (const params of [{ strokes: 2 }, { strokes: 4 }, { strokes: 4, waterCooled: true }, { strokes: 4, compressionIgnition: true, waterCooled: true }]) {
      const list = engineReadouts(eng(params));
      expect(new Set(list.map((m) => m.key)).size).toBe(list.length);
      for (const m of list) expect(m.label.length).toBeGreaterThan(3);
    }
  });
});
