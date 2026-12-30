import { describe, it, expect } from 'vitest';
import { SAVE_KEY, SAVE_VERSION, DEFAULT_FARM_PARAMS as P, readSave, writeSave, wipeSave, openFarm, continueInfo, fleetFromSave, validSave, describeFarm } from '../src/farm/farmSave.ts';
import { MotWear } from '../src/farm/mot.ts';
import { BodyAge, DEFAULT_BODY_AGE_PARAMS } from '../src/vehicle/bodyAge.ts';
import { Bonnet, Seat } from '../src/vehicle/bonnet.ts';
import { FIGURE_NAMES, figureFromSave, setFigure } from '../src/npc/figures.ts';
import { captureVehicle, restoreVehicle, overnight, savedFaults, captureGirls, restoreGirls, GAINED_A_RADIATOR } from '../src/farm/farmState.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { Spotlamps } from '../src/vehicle/spotlamps.ts';
import { Snorkel } from '../src/vehicle/snorkel.ts';
import { SnowBlade } from '../src/vehicle/snowBlade.ts';
import { SnowChains } from '../src/vehicle/snowChains.ts';
import { Faults } from '../src/vehicle/faults.ts';
import { FuelSystem } from '../src/vehicle/fuelSystem.ts';
import { Sump } from '../src/vehicle/sump.ts';
import { TyreSet, newTyres } from '../src/vehicle/tyres.ts';
import { TOR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { AirFilter } from '../src/vehicle/airFilter.ts';
import { QuirkSet } from '../src/vehicle/quirks.ts';
import { BarnFind } from '../src/vehicle/barnFind.ts';
import { Favour } from '../src/npc/favour.ts';
import { QuadCare } from '../src/npc/quadCare.ts';
import { FallingOut } from '../src/npc/fallingOut.ts';
import { Skills } from '../src/npc/skills.ts';
import { Romance } from '../src/npc/romance.ts';
import { Lessons } from '../src/npc/lessons.ts';
import { Coats } from '../src/npc/coats.ts';
import { Records } from '../src/world/records.ts';
import { Logbook, formatWhen } from '../src/workshop/logbook.ts';
import { Achievements, ACHIEVEMENTS } from '../src/achievements/achievements.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

/** A stand-in for localStorage. */
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

/** A vehicle made of the real pure parts, as the game's QuadUnit holds them. */
function unit(engineParams = { strokes: 2 }, spec = undefined) {
  const engine = new EngineModel(engineParams, { random: stream(1, 'test') });
  const fuel = new FuelSystem({ tankCapacity: 10, bowlCapacity: 0.1, startLitres: 6, reserveLitres: 1, startOil: 0.02 });
  return {
    spec,
    id: spec?.id,
    model: spec?.id,
    dealtIdle: 1450,
    engine,
    quad: {
      usage: { hours: 120, odoMiles: 800 },
      faults: new Faults(undefined, stream(1, 'test')),
      fuel,
      sump: new Sump({ level: 0.8 }),
      tyres: new TyreSet(newTyres(4)),
      filter: new AirFilter(),
      quirks: new QuirkSet([], undefined, stream(1, 'test')),
      motWear: new MotWear(),
    },
    mud: { state: { body: 0, wheels: 0, wet: 0, washed: 0 } },
  };
}

function girls() {
  const ids = ['amy', 'jess'];
  return { favour: new Favour(ids), fallingOut: new FallingOut(ids, undefined, luck), skills: new Skills(ids), romance: new Romance(ids), lessons: new Lessons(), quadCare: new QuadCare(ids) };
}

const save = (over = {}) => ({ version: SAVE_VERSION, day: 3, farmSeed: 1234, ...over });

describe('the save', () => {
  it('writes, reads back and wipes', () => {
    const s = memoryStorage();
    expect(readSave(s)).toBe(null);
    expect(writeSave(s, save())).toBe(true);
    expect(readSave(s)).toMatchObject({ day: 3, farmSeed: 1234, version: SAVE_VERSION });
    wipeSave(s);
    expect(readSave(s)).toBe(null);
  });

  it('ignores junk and saves from a newer build', () => {
    const s = memoryStorage();
    s.setItem(SAVE_KEY, '{not json');
    expect(readSave(s)).toBe(null);
    s.setItem(SAVE_KEY, JSON.stringify(save({ version: SAVE_VERSION + 1 })));
    expect(readSave(s)).toBe(null);
    expect(validSave(save({ day: 0 }))).toBe(false);
    expect(validSave({ version: 1, day: 2 })).toBe(false);
  });

  it('copes with no storage and a browser that refuses', () => {
    expect(readSave(null)).toBe(null);
    expect(writeSave(null, save())).toBe(false);
    const full = { ...memoryStorage(), setItem: () => { throw new Error('full'); } };
    expect(writeSave(full, save())).toBe(false);
  });

  it('a load with a save is the next day on the same farm', () => {
    const s = memoryStorage();
    writeSave(s, save());
    expect(openFarm({ search: '', storage: s })).toMatchObject({ continuing: true, seeded: false, day: 4, farmSeed: 1234 });
    expect(continueInfo({ search: '', storage: s })).toEqual({ day: 4 });
  });

  it('a load without one is a new farm, day 1, on its own seed', () => {
    expect(openFarm({ search: '', storage: memoryStorage() })).toMatchObject({ continuing: false, seeded: false, day: 1, farmSeed: null });
    expect(continueInfo({ search: '', storage: memoryStorage() })).toBe(null);
  });

  it('?seed= ignores the save altogether', () => {
    const s = memoryStorage();
    writeSave(s, save());
    expect(openFarm({ search: '?seed=42', storage: s })).toMatchObject({ seeded: true, continuing: false, save: null, day: 1 });
    expect(continueInfo({ search: '?seed=42', storage: s })).toBe(null);
  });

  it('keeps the saved fleet in its order, and deals again if a vehicle has gone from the game', () => {
    const specs = [{ id: 'farm300' }, { id: 'bruin' }, { id: 'hartley' }];
    expect(fleetFromSave(['hartley', 'farm300'], specs).map((s) => s.id)).toEqual(['hartley', 'farm300']);
    expect(fleetFromSave(['farm300', 'hovercraft'], specs)).toBe(null);
    expect(fleetFromSave(undefined, specs)).toBe(null);
  });

  it('says what it is doing', () => {
    expect(describeFarm({ day: 1, seeded: true })).toMatch(/seeded/);
    expect(describeFarm({ day: 4, started: false })).toMatch(/day 4.*start playing/);
    expect(describeFarm({ day: 4, started: true, savedAgo: 12.4 })).toBe('day 4, saved 12 s ago');
    expect(describeFarm({ day: 4, started: true, wiped: true })).toMatch(/new farm/);
  });
});

describe('a vehicle from one day to the next', () => {
  describe('the radiator, once the Bruin has one (#861)', () => {
    const wet = { strokes: 4, waterCooled: true };
    /** A save from before the save said how each engine was cooled. */
    const oldSave = (u) => {
      const data = JSON.parse(JSON.stringify(captureVehicle(u)));
      delete data.cooled;
      return data;
    };
    const dealt = (u) => Object.assign(u.engine, { coolant: 0.45, coolantLeak: 0.8, thermostat: 1 });

    it('keeps the leak and thermostat an old save of a radiator it always had was dealt', () => {
      const a = unit(wet, { id: 'adder' });
      Object.assign(a.engine, { coolant: 0.3, coolantLeak: 1.2, thermostat: 0.6, boiled: true });
      const b = unit(wet, { id: 'adder' });
      dealt(b);
      restoreVehicle(b, oldSave(a));
      expect([b.engine.coolant, b.engine.coolantLeak, b.engine.thermostat, b.engine.boiled]).toEqual([0.3, 1.2, 0.6, true]);
    });

    it('deals the Bruin its own on the first load of an old save, which held an air-cooled engine\'s blanks', () => {
      expect(GAINED_A_RADIATOR).toContain('bruin');
      const old = unit({ strokes: 4 }, { id: 'bruin' }); // as it was saved: air-cooled, so a full radiator, no leak, a free thermostat
      old.engine.wear = 0.3;
      const b = unit(wet, { id: 'bruin' });
      dealt(b);
      restoreVehicle(b, oldSave(old));
      expect([b.engine.coolant, b.engine.coolantLeak, b.engine.thermostat]).toEqual([0.45, 0.8, 1]);
      expect(b.engine.wear).toBe(0.3); // the rest of what it kept still comes back
    });

    it('keeps the Bruin\'s leak and thermostat from then on', () => {
      const a = unit(wet, { id: 'bruin' });
      Object.assign(a.engine, { coolant: 0.6, coolantLeak: 1.4, thermostat: 0.5 });
      const data = JSON.parse(JSON.stringify(captureVehicle(a)));
      expect(data.cooled).toBe('water');
      const b = unit(wet, { id: 'bruin' });
      dealt(b);
      restoreVehicle(b, data);
      expect([b.engine.coolant, b.engine.coolantLeak, b.engine.thermostat]).toEqual([0.6, 1.4, 0.5]);
    });
  });

  it('keeps a Tor\'s or Crag\'s bonnet left up, and an older save leaves it shut (#920)', () => {
    const a = unit({ strokes: 4 }, { id: 'tor' });
    a.quad.bonnet = new Bonnet();
    a.quad.bonnet.set(true);
    const data = JSON.parse(JSON.stringify(captureVehicle(a)));
    expect(data.bonnet).toBe(true);
    const b = unit({ strokes: 4 }, { id: 'tor' });
    b.quad.bonnet = new Bonnet();
    restoreVehicle(b, data);
    expect(b.quad.bonnet.up).toBe(true); // up on its stay at once, not lifting as you arrive
    const c = unit({ strokes: 4 }, { id: 'tor' });
    c.quad.bonnet = new Bonnet();
    delete data.bonnet;
    restoreVehicle(c, data);
    expect(c.quad.bonnet.open).toBe(false);
    expect(captureVehicle(unit()).bonnet).toBeNull(); // a quad has none
  });

  it('keeps a brand-new one as smooth as it is dealt each load, even from a save made before it was (#2124); a used one keeps its own', () => {
    const fresh = () => unit({ strokes: 4, baseRoughness: 0.165 }, { id: 'rb300', brandNew: true }); // as vehicle/pristine.ts deals it
    const kept = fresh();
    const data = JSON.parse(JSON.stringify(captureVehicle(kept)));
    const again = fresh();
    restoreVehicle(again, data);
    expect(again.engine.params.baseRoughness).toBe(0.165);
    const old = fresh();
    restoreVehicle(old, { ...data, roughness: 0.61 }); // saved when a brand-new one was dealt a used one's roughness
    expect(old.engine.params.baseRoughness).toBe(0.165);
    const used = unit({ strokes: 4, baseRoughness: 0.58 }, { id: 'rb300' });
    restoreVehicle(used, { ...data, roughness: 0.55 }); // serviced since: the save's figure stands
    expect(used.engine.params.baseRoughness).toBe(0.55);
    const swapped = Object.assign(fresh(), { audio: { params: {} } });
    swapped.quad.params = { clutchEngageRpm: 2200, clutchFullRpm: 3200, couplingRpm: 2600 };
    restoreVehicle(swapped, { ...data, roughness: 0.61, swap: { from: 'rusty', label: 'x', params: { ...swapped.engine.params, baseRoughness: 0.61 }, audio: {} } });
    expect(swapped.engine.params.baseRoughness).toBe(0.61); // another engine in it is that engine, as rough as it is
  });

  it('keeps a quad\'s seat left off, and an older save leaves it on (#922)', () => {
    const a = unit();
    a.quad.liftSeat = new Seat();
    a.quad.liftSeat.set(true);
    const data = JSON.parse(JSON.stringify(captureVehicle(a)));
    expect(data.seatOff).toBe(true);
    const b = unit();
    b.quad.liftSeat = new Seat();
    restoreVehicle(b, data);
    expect(b.quad.liftSeat.isOff).toBe(true); // on the ground at once, not coming off as you arrive
    const c = unit();
    c.quad.liftSeat = new Seat();
    delete data.seatOff;
    restoreVehicle(c, data);
    expect(c.quad.liftSeat.seated).toBe(true);
    expect(captureVehicle(unit({ strokes: 4 }, { id: 'tor' })).seatOff).toBeNull(); // the Tor has none
  });

  it('keeps its condition', () => {
    const a = unit();
    a.engine.params.baseRoughness = 0.07;
    a.engine.wear = 0.4;
    a.engine.pistonWear = 0.55;
    a.engine.scuff = 0.2;
    a.engine.battery = 0.6;
    a.engine.coolantLeak = 1.5;
    a.quad.usage.hours = 130.5;
    a.quad.fuel.setLitres(2.5);
    a.quad.fuel.water = 0.03;
    a.quad.fuel.additive = 0.7;
    a.quad.fuel.wax = 0.6;
    a.quad.fuel.airLock = 1;
    a.quad.fuel.antiGel = 0.4;
    a.quad.fuel.tap = 'off';
    a.quad.faults.leave('belt', 0.4);
    a.quad.faults.leave('chain', 0.7);
    a.quad.faults.kept.chainLube = 0.2;
    a.quad.faults.kept.chainOff = true;
    a.quad.faults.leave('puncture', 0.2, 0.28);
    a.quad.faults.damage('rod', 0.7, 1);
    a.quad.faults.damage('rim', 0.5, 3);
    a.quad.tyres.psi = [3, 3.5, 4, 5];
    a.quad.sump.level = 0.55;
    a.quad.filter.clog = 0.3;
    a.quad.quirks.tapStiff = 0.2;
    a.quad.motWear.horn = 0.77; // a Tor's or Crag's horn contacts (the MOT)
    const data = JSON.parse(JSON.stringify(captureVehicle(a, { settings: { idle: 1500 } })));

    const b = unit();
    restoreVehicle(b, data);
    expect(b.quad.motWear.horn).toBe(0.77);
    expect(b.engine.params.baseRoughness).toBe(0.07);
    expect(b.engine.wear).toBe(0.4);
    expect(b.engine.pistonWear).toBe(0.55);
    expect(b.engine.scuff).toBe(0.2);
    expect(b.engine.battery).toBe(0.6);
    expect(b.engine.coolantLeak).toBe(1.5);
    expect(b.quad.usage.hours).toBe(130.5);
    expect(b.quad.fuel.litres).toBe(2.5);
    expect(b.quad.fuel.water).toBe(0.03);
    expect(b.quad.fuel.additive).toBe(0.7);
    expect(b.quad.fuel.wax).toBe(0.6);
    expect(b.quad.fuel.airLock).toBe(1);
    expect(b.quad.fuel.antiGel).toBe(0.4);
    expect(b.quad.fuel.bowlWater).toBe(0.03);
    expect(b.quad.fuel.tap).toBe('off');
    expect(b.quad.faults.has('belt')).toBe(true);
    expect(b.quad.faults.levels.belt).toBe(0.4);
    expect(b.quad.faults.levels.chain).toBe(0.7);
    expect(b.quad.faults.kept).toEqual({ chainLube: 0.2, chainOff: true, valveTight: false, tied: 0 });
    expect(b.quad.faults.caps.puncture).toBe(0.28);
    expect(b.quad.faults.tyre).toBe(a.quad.faults.tyre);
    expect([b.quad.faults.rodWheel, b.quad.faults.rimWheel, b.quad.faults.levels.rod, b.quad.faults.levels.rim]).toEqual([1, 3, 0.7, 0.5]);
    expect(b.quad.faults.has('carb')).toBe(false);
    expect(b.quad.tyres.psi).toEqual([3, 3.5, 4, 5]);
    expect(b.quad.sump.level).toBe(0.55);
    expect(b.engine.clog).toBe(0.3);
    expect(b.quad.filter.clog).toBe(0.3);
    expect(b.quad.quirks.tapStiff).toBe(0.2);
    expect(data.settings).toEqual({ idle: 1500 });
    expect(data.idle).toBe(1450);
  });

  it('keeps a cracked plastic and the cable ties on the ones bodged at the bench (#144)', () => {
    const a = unit();
    a.quad.faults.damage('plastic', 0.6, 4);
    a.quad.faults.tiePlastic(); // the front plastics tied
    a.quad.faults.damage('plastic', 0.8, 2); // and the rear left mudguard cracked since
    const b = unit();
    restoreVehicle(b, JSON.parse(JSON.stringify(captureVehicle(a))));
    expect([b.quad.faults.has('plastic'), b.quad.faults.plasticPiece, b.quad.faults.levels.plastic]).toEqual([true, 2, 0.8]);
    expect([b.quad.faults.isTied(4), b.quad.faults.isTied(2), b.quad.faults.kept.tied]).toEqual([true, false, 1 << 4]);
  });

  it('a fault put right stays put right', () => {
    const a = unit();
    const b = unit();
    b.quad.faults.leave('carb', 0.5); // dealt this morning
    restoreVehicle(b, captureVehicle(a));
    expect(b.quad.faults.has('carb')).toBe(false);
    expect(b.quad.faults.levels.carb).toBe(0);
  });

  it('keeps what stands in a Tor or Crag\'s back by spot, and nothing when it is empty', () => {
    const a = unit();
    expect(captureVehicle(a).cargo).toBeUndefined();
    expect(captureVehicle(a, { cargo: [] }).cargo).toBeUndefined();
    const kept = JSON.parse(JSON.stringify(captureVehicle(a, { cargo: [{ spot: 1, item: 'toolbox' }] })));
    expect(kept.cargo).toEqual([{ spot: 1, item: 'toolbox' }]);
    expect(overnight(kept).cargo).toEqual(kept.cargo);
  });

  it('keeps which load is strapped on the rear rack, and nothing when there is none', () => {
    const a = unit();
    expect(captureVehicle(a).rack).toBeUndefined();
    expect(JSON.parse(JSON.stringify(captureVehicle(a, { rack: 'toolbox' }))).rack).toBe('toolbox');
  });

  it('keeps a snorkel fitted at the bench, and ignores it on a vehicle that cannot have one', () => {
    const a = unit();
    a.quad.snorkel = new Snorkel(true);
    a.quad.snorkel.fit(0.6);
    const data = JSON.parse(JSON.stringify(captureVehicle(a)));
    const b = unit();
    b.quad.snorkel = new Snorkel(true);
    restoreVehicle(b, data);
    expect(b.quad.snorkel).toMatchObject({ fitted: true, seal: 0.6 });
    const quad = unit();
    quad.quad.snorkel = new Snorkel(false);
    restoreVehicle(quad, data);
    expect(quad.quad.snorkel.fitted).toBe(false);
    expect(captureVehicle(unit()).snorkel).toBe(null);
  });

  it('keeps a snow blade fitted at the bench, its angle and a sloppy pin, and an old save loads with none', () => {
    const a = unit();
    a.quad.snowBlade = new SnowBlade(true);
    a.quad.snowBlade.fit(true);
    a.quad.snowBlade.nextAngle(); // to the left
    a.quad.snowBlade.toggleLift(); // let down: not kept, it starts the next day wound up
    const data = JSON.parse(JSON.stringify(captureVehicle(a)));
    const b = unit();
    b.quad.snowBlade = new SnowBlade(true);
    restoreVehicle(b, data);
    expect(b.quad.snowBlade).toMatchObject({ fitted: true, angle: 1, sloppy: true, lowered: false, lift: 1 });
    const other = unit();
    other.quad.snowBlade = new SnowBlade(false);
    restoreVehicle(other, data);
    expect(other.quad.snowBlade.fitted).toBe(false);
    const none = unit();
    none.quad.snowBlade = new SnowBlade(true);
    expect(captureVehicle(none).snowBlade).toBe(null);
    const old = JSON.parse(JSON.stringify(captureVehicle(unit())));
    delete old.snowBlade; // a save from before the blade
    restoreVehicle(none, old);
    expect(none.quad.snowBlade.fitted).toBe(false);
  });

  it('keeps which wheels have a snow chain on and how worn each is, and an old save loads with none on (#142)', () => {
    const a = unit();
    a.quad.snowChains = new SnowChains(true);
    a.quad.snowChains.fit(0);
    a.quad.snowChains.fit(2);
    a.quad.snowChains.wear[2] = 0.3;
    a.quad.snowChains.progress[1] = 0.5; // a job half done: not kept
    const data = JSON.parse(JSON.stringify(captureVehicle(a)));
    const b = unit();
    b.quad.snowChains = new SnowChains(true);
    restoreVehicle(b, data);
    expect(b.quad.snowChains.fitted).toEqual([true, false, true, false]);
    expect(b.quad.snowChains.wear[2]).toBeCloseTo(0.3);
    expect(b.quad.snowChains.progress).toEqual([0, 0, 0, 0]);
    const quad = unit();
    quad.quad.snowChains = new SnowChains(false);
    restoreVehicle(quad, data);
    expect(quad.quad.snowChains.count).toBe(0);
    expect(captureVehicle(quad).snowChains).toBe(null);
    const old = JSON.parse(JSON.stringify(data));
    delete old.snowChains; // a save from before the chains
    const c = unit();
    c.quad.snowChains = new SnowChains(true);
    restoreVehicle(c, old);
    expect(c.quad.snowChains.count).toBe(0);
  });

  it('keeps spotlamps fitted at the bench, and ignores them on a vehicle that cannot have any', () => {
    const a = unit();
    a.quad.spotlamps = new Spotlamps(true);
    a.quad.spotlamps.fit(0.6);
    const data = JSON.parse(JSON.stringify(captureVehicle(a)));
    const b = unit();
    b.quad.spotlamps = new Spotlamps(true);
    restoreVehicle(b, data);
    expect(b.quad.spotlamps).toMatchObject({ fitted: true, aim: 0.6 });
    const tractor = unit();
    tractor.quad.spotlamps = new Spotlamps(false);
    restoreVehicle(tractor, data);
    expect(tractor.quad.spotlamps.fitted).toBe(false);
    expect(captureVehicle(unit()).spotlamps).toBe(null); // not fitted: nothing kept (an old save has none, and loads the same)
  });

  it('lists its faults for what the girls know', () => {
    const a = unit();
    a.quad.faults.leave('cable', 0.35);
    expect(savedFaults(captureVehicle(a))).toEqual([{ kind: 'cable', level: 0.35 }]);
  });

  it('leaves what an older save lacks as it was dealt', () => {
    const b = unit();
    b.engine.wear = 0.25;
    restoreVehicle(b, { hours: 99, engine: { battery: 'flat' } });
    expect(b.quad.usage.hours).toBe(99);
    expect(b.engine.wear).toBe(0.25);
    expect(b.engine.battery).toBe(1);
  });

  it('overnight: a little battery gone, all of it with the key left on, and half the mud dried off', () => {
    const a = unit();
    a.engine.battery = 0.8;
    a.mud.state.body = 0.6;
    a.mud.state.wheels = 1;
    const off = overnight(captureVehicle(a), P);
    expect(off.engine.battery).toBeCloseTo(0.8 - P.overnightDrain);
    expect(off.mud).toEqual({ body: 0.6 * P.mudKept, wheels: P.mudKept });
    a.engine.setIgnition(true);
    const on = captureVehicle(a);
    expect(on.keyOn).toBe(true);
    expect(overnight(on, P).engine.battery).toBe(P.flatOvernight);
    expect(on.engine.battery).toBe(0.8); // the saved copy is left alone
    // Running is fine: only a key left on with the engine stopped flattens it.
    expect(overnight({ ...on, running: true }, P).engine.battery).toBeCloseTo(0.8 - P.overnightDrain);
  });
});

describe('a body worn with use, from one day to the next (#123)', () => {
  const withBody = (base) => Object.assign(unit(), { bodyAge: new BodyAge(base) });

  it('keeps the wear it has come to, and a night outside adds to it', () => {
    const a = withBody(0.3);
    a.bodyAge.set(0.55);
    a.bodyAge.outside = false;
    const kept = JSON.parse(JSON.stringify(captureVehicle(a)));
    const b = withBody(0.3);
    restoreVehicle(b, overnight(kept, P));
    expect(b.bodyAge.wear).toBe(0.55); // under cover overnight: just as it was
    a.bodyAge.outside = true;
    const c = withBody(0.3);
    restoreVehicle(c, overnight(captureVehicle(a), P));
    expect(c.bodyAge.wear).toBeCloseTo(0.55 + DEFAULT_BODY_AGE_PARAMS.nightOut);
  });

  it('an old save without it loads with what the spec dealt', () => {
    const a = withBody(0.3);
    const old = captureVehicle(a);
    delete old.body;
    const b = withBody(0.3);
    restoreVehicle(b, overnight(old, P));
    expect(b.bodyAge.wear).toBe(0.3);
  });
});

describe('the girls from one day to the next', () => {
  it('keep the figure the console gave them, and are natural in a save from before it (#2302)', () => {
    for (const name of FIGURE_NAMES) {
      const game = { ...girls(), girlsFigure: 'natural', companions: [] };
      setFigure(game, name);
      const s = memoryStorage();
      expect(writeSave(s, save({ girls: captureGirls(game) }))).toBe(true);
      expect(figureFromSave(readSave(s)), name).toBe(name);
    }
    const old = memoryStorage();
    writeSave(old, save({ girls: captureGirls(girls()) }));
    expect('figure' in readSave(old).girls).toBe(false);
    expect(figureFromSave(readSave(old))).toBe('natural');
  });

  it('keep half their favour and all you taught them', () => {
    const a = girls();
    a.favour.scores.amy = 10;
    a.favour.scores.jess = -4;
    a.skills.levels.jess.choke = 0.9;
    const b = girls();
    restoreGirls(b, JSON.parse(JSON.stringify(captureGirls(a))), P);
    expect(b.favour.scores.amy).toBe(10 * P.favourKept);
    expect(b.favour.scores.jess).toBe(-4 * P.favourKept);
    expect(b.skills.levels.jess.choke).toBe(0.9);
  });

  it('how much each girl cares about her quad carries, and an old save without it loads', () => {
    const a = girls();
    a.quadCare.care.jess = 0.85;
    const b = girls();
    restoreGirls(b, JSON.parse(JSON.stringify(captureGirls(a))), P);
    expect(b.quadCare.care.jess).toBe(0.85);
    const c = girls();
    restoreGirls(c, { favour: {} }, P);
    expect(c.quadCare.care.jess).toBe(c.quadCare.p.startCare);
  });

  it('the drills each girl has passed you on carry, and an old save without them loads', () => {
    const a = girls();
    a.lessons.passed.amy.add('pullAway');
    a.lessons.passed.jess.add('faster');
    const b = girls();
    restoreGirls(b, JSON.parse(JSON.stringify(captureGirls(a))), P);
    expect([...b.lessons.passed.amy]).toEqual(['pullAway']);
    expect(b.lessons.graduated.jess).toBe(true);
    const old = captureGirls(a);
    delete old.lessons;
    const c = girls();
    restoreGirls(c, old, P);
    expect(c.lessons.passed.amy.size).toBe(0);
  });

  it('a coat left over a quad rack or a gate is still there in the morning (#186)', () => {
    const a = { ...girls(), coats: new Coats() };
    a.coats.slung('jess', 'coatRight', { kind: 'quad', id: 'farm300' });
    const b = { ...girls(), coats: new Coats() };
    restoreGirls(b, JSON.parse(JSON.stringify(captureGirls(a))), P);
    expect(b.coats.leftAt('coatRight')).toEqual({ girl: 'jess', spot: { kind: 'quad', id: 'farm300' } });
    const c = { ...girls(), coats: new Coats() };
    restoreGirls(c, { favour: {} }, P); // a save from before it
    expect(c.coats.captureLeft()).toEqual([]);
  });

  it('a falling-out not made up leaves them cool in the morning; ordinary friction carries at half', () => {
    const a = girls();
    a.fallingOut.begin('race', 'jess');
    const b = girls();
    restoreGirls(b, captureGirls(a), P);
    expect(b.fallingOut.active).toBe(false);
    expect(b.fallingOut.friction).toBe(P.frictionFallenOut);
    const c = girls();
    c.fallingOut.friction = 4;
    const d = girls();
    restoreGirls(d, captureGirls(c), P);
    expect(d.fallingOut.friction).toBe(4 * P.frictionKept);
  });

  it('romance carries once she is locked in, trips round the back do not, and a betrayal lasts into the morning', () => {
    const a = girls();
    a.romance.girls.amy.locked = true;
    a.romance.girls.jess.visits = 1;
    const b = girls();
    restoreGirls(b, captureGirls(a), P);
    expect(b.romance.lockedGirl).toBe('amy');
    expect(b.favour.scores.amy).toBe(b.romance.p.lockScore);
    expect('amy' in b.favour.locked).toBe(true);
    expect(b.romance.girls.jess.visits).toBe(0);

    const c = girls();
    c.romance.girls.amy.locked = true;
    c.romance.betray('amy');
    const d = girls();
    restoreGirls(d, captureGirls(c), P);
    expect(d.romance.lockedGirl).toBe(null);
    expect(d.romance.girls.amy.nextInvite).toBe(d.romance.p.betrayedCooldown);
    const e = girls();
    restoreGirls(e, captureGirls(d), P); // the day after that it's forgotten
    expect(e.romance.girls.amy.nextInvite).toBe(0);
  });
});

describe('what else the farm keeps', () => {
  it('the records keep their bests and mark those set today', () => {
    const a = new Records(2);
    a.submit('climb', 'jess', 50, 'farm300');
    const b = new Records(3);
    b.restore(JSON.parse(JSON.stringify(a.toJSON())));
    expect(b.best('climb')).toMatchObject({ who: 'jess', value: 50, day: 2 });
    expect(b.bestOn('climb', 'farm300').value).toBe(50);
    expect(b.lines().find((l) => l.kind === 'climb').today).toBe(false);
    b.submit('climb', 'you', 44, 'farm300');
    const line = b.lines().find((l) => l.kind === 'climb');
    expect(line.today).toBe(true);
    expect(line.text).toMatch(/\(today\)/);
    expect(new Records(1).lines().every((l) => !l.today)).toBe(true);
  });

  it('the records ignore junk', () => {
    const r = new Records(2);
    r.restore({ bests: { climb: { who: 'you', value: -3 }, warp: { who: 'you', value: 3 } } });
    expect(r.best('climb')).toBe(null);
    expect(r.bests.warp).toBeUndefined();
  });

  it('the logbook keeps its page, by day', () => {
    const a = new Logbook();
    a.day = 2;
    a.write({ quad: 'Red', what: { kind: 'oil' } });
    const b = new Logbook();
    b.day = 3;
    b.restore(JSON.parse(JSON.stringify(a.toJSON())));
    b.write({ quad: 'Blue', what: { kind: 'oil' } });
    expect(b.lines()[0]).toMatch(/^Yesterday {2}Red/);
    expect(b.lines()[1]).toMatch(/^0:00 {2}Blue/);
    b.day = 5;
    expect(b.lines()[0]).toMatch(/^Day 2 {2}Red/);
    expect(formatWhen({ day: 0, time: -1 }, 2)).toBe('Before');
    expect(formatWhen({ day: 0, time: -1 }, 1)).toBe('Yesterday');
  });

  it('the logbook keeps no more than its page holds', () => {
    const b = new Logbook({ ...new Logbook().params, maxEntries: 3 });
    b.restore([1, 2, 3, 4, 5].map((i) => ({ time: i, quad: 'Red', text: `t${i}`, day: 1 })));
    expect(b.entries.map((e) => e.text)).toEqual(['t3', 't4', 't5']);
  });

  it('the bucket list keeps its ticks, quietly', () => {
    const a = new Achievements({ fleet: ['farm300'] });
    const id = ACHIEVEMENTS[0].id;
    a.unlocked.set(id, 12);
    const b = new Achievements({ fleet: ['farm300'] });
    let heard = 0;
    b.onUnlock(() => heard++);
    b.restore([...a.toJSON(), 'not-a-thing']);
    expect(b.unlocked.has(id)).toBe(true);
    expect(b.unlocked.has('not-a-thing')).toBe(false);
    expect(heard).toBe(0);
  });

  it('the barn find keeps its progress', () => {
    const a = new BarnFind({ jobs: ['plug', 'battery'] });
    a.finish('tarp');
    a.finish('plug');
    const b = new BarnFind({ jobs: ['plug', 'battery'] });
    b.restore(JSON.parse(JSON.stringify(a.toJSON())));
    expect(b.tarpOff).toBe(true);
    expect(b.isDone('plug')).toBe(true);
    expect(b.startBlocked).toBe(a.startBlocked);
    const c = new BarnFind({ jobs: ['brake'] });
    c.restore({ finished: ['plug', 'brake'] });
    expect([...c.finished]).toEqual(['brake']);
  });
});

// Each kind of vehicle runs its own pressures (#2183), and the save keeps them on the scale it always has: 4 is a tyre's stock, on every kind.
describe('each kind\'s tyre pressures in the save (#2183)', () => {
  const car = () => {
    const u = unit({ strokes: 4 }, TOR_SPEC);
    u.quad.tyres.useStock(TOR_SPEC.tyrePsi);
    return u;
  };

  it('loads a car saved before at 3.5 all round an eighth under its own stock, a quad as saved, and one saved after the same; the version stays', () => {
    expect(SAVE_VERSION).toBe(2); // what main's code saved as before #2183
    // main's code wrote each tyre's pressure as it held it, and a car held the quads' 4 psi: here let down to 3.5.
    const before = JSON.parse(JSON.stringify({ ...captureVehicle(car()), tyres: { psi: [3.5, 3.5, 3.5, 3.5], brand: { front: 'trackmaster', rear: 'trackmaster' }, tread: { front: 1, rear: 1 } } }));
    const loaded = car();
    restoreVehicle(loaded, before);
    expect(loaded.quad.tyres.psi).toEqual([24.5, 24.5, 26.25, 26.25]);
    loaded.quad.tyres.psi.forEach((psi, i) => expect(psi / loaded.quad.tyres.stockOf(i)).toBeCloseTo(7 / 8, 10));
    const quad = unit({ strokes: 4 });
    quad.quad.tyres.psi = [3.5, 4.2, 1.8, 5];
    const back = unit({ strokes: 4 });
    restoreVehicle(back, JSON.parse(JSON.stringify(captureVehicle(quad))));
    expect(back.quad.tyres.psi).toEqual([3.5, 4.2, 1.8, 5]);
    const after = JSON.parse(JSON.stringify(captureVehicle(loaded)));
    after.tyres.psi.forEach((v) => expect(v).toBeCloseTo(3.5, 10)); // on the scale it always was
    const again = car();
    restoreVehicle(again, after);
    again.quad.tyres.psi.forEach((psi, i) => expect(psi).toBeCloseTo(loaded.quad.tyres.psi[i], 10));
  });
});
