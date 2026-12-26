import { describe, it, expect, vi } from 'vitest';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { VehicleDeal } from '../src/farm/vehicleDeal.ts';
import { FarmKeeper } from '../src/farm/farmKeeper.ts';
import { FarmMarket } from '../src/farm/farmMarket.ts';
import { Market, DEFAULT_MARKET_PARAMS } from '../src/farm/classifieds.ts';
import { Shed, DEFAULT_SHED_PARAMS } from '../src/farm/shed.ts';
import { createRandom, stream, chances } from '../src/core/random.ts';
import { pickBurner, startLevel, DEFAULT_SUMP_PARAMS } from '../src/vehicle/sump.ts';
import { pickWornGearbox } from '../src/vehicle/manualDrivetrain.ts';
import { dealWax, DEFAULT_DIESEL_WAX_PARAMS } from '../src/vehicle/dieselWax.ts';
import { pickHistory } from '../src/vehicle/history.ts';
import { PodRack } from '../src/vehicle/pods.ts';
import { pickIdle, applyIdle, applyVariation, applyTopRpm } from '../src/vehicle/quadVariation.ts';
import { pickReading, pickRelatedReading } from '../src/vehicle/dashState.ts';
import { HARTLEY_SPEC, YAK_SPEC, QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { pickLeak, pickThermostat } from '../src/engine/coolant.ts';
import { dealBlownBulb } from '../src/vehicle/quirks.ts';
import { dealBodges } from '../src/vehicle/bodges.ts';
import { dealSticky, DEFAULT_STICKY_PARAMS } from '../src/vehicle/stickyStarter.ts';
import { dealAds } from '../src/farm/classifieds.ts';
import { dealBoughtCondition } from '../src/farm/boughtCondition.ts';

// The deal builds its big vehicles as QuadUnits, which need a scene and physics: a stand-in with only what the deal reads stands in for one.
function bigEngine() {
  return {
    engine: { params: { idleRpmWarm: 800, stallRpm: 500, loadDragRpm: 100, maxRpm: 2500, redlineRpm: 2300 }, wear: 0 },
    vehicle: { clutchEngageRpm: 1000, clutchFullRpm: 1500, couplingRpm: 1200 },
    fuel: { litres: 0, params: {}, setLitres(l) { this.litres = l; } },
  };
}
// What a bought one is made into (farm/boughtCondition.ts) has tests of its own: here only that the wear step asks for it.
vi.mock('../src/farm/boughtCondition.ts', async (importOriginal) => ({ ...(await importOriginal()), dealBoughtCondition: vi.fn() }));
vi.mock('../src/vehicle/quadUnit.ts', () => ({
  QuadUnit: class {
    constructor({ spec, id }) {
      const { engine, vehicle, fuel } = bigEngine();
      Object.assign(this, { spec, id: id ?? spec.id, model: spec.id, engine, quad: { params: vehicle, fuel, usage: { hours: 0, odoMiles: 0 } } });
    }
  },
}));

// The load's deal (#1890, farm/vehicleDeal.ts, from game.ts's load) on a stand-in game: each step draws the streams the load drew, in its order,
// so a seed deals what it did. The expected values are worked out here the way game.ts's load worked them out before the move; the whole deal
// was also compared, seed by seed, with main's in the running game (docs/decisions/process.md, "#1890, last line: deal").

/** A stand-in vehicle: only what the deal's steps read and set. */
function unit(id, { sump = false, gears = 0, diesel = false, brandNew = false, hours = [0, 0], wear = [0, 0] } = {}) {
  const engine = { params: { idleRpmWarm: 900, compressionIgnition: diesel, strokes: 4 }, wear: 0 };
  const drivetrain = gears ? { worn: null, wear(gear, w) { this.worn = { gear, wear: w }; } } : {};
  const left = [];
  return {
    id, model: id, name: id, spec: { id, brandNew, hoursRange: hours, wearRange: wear },
    engine,
    quad: {
      engine, sump: sump ? { level: 1 } : null, manual: gears > 0, gearbox: { gears }, drivetrain,
      fuel: { params: {} }, usage: { hours: hours[0], odoMiles: 0 }, position: { x: 0, z: 0 },
      faults: { left, leave: (kind, level) => left.push({ kind, level }), begin() {}, levels: {}, canHave: () => true },
      iceCable: { dealt: null, deal(r, frost, covered) { this.dealt = { first: r(), frost, covered }; } },
      model: { userData: {} }, fitPod: vi.fn(), removePod: vi.fn(), luck: chances(1, 'test', id),
    },
  };
}

function game(units, extra = {}) {
  return { seed: 7, farmSeed: 1234, farm: { day: 2, save: null }, units, world: { covered: () => false }, ...extra };
}

describe('the load\'s deal (#1890)', () => {
  it('puts a bale left where the garage stands now beside it in the save, before the vehicles are kept off it (#1520)', () => {
    const [x, z] = fromPlan([926, 672]);
    const save = { bales: [['bale1', x, z, 0.4, -20]] };
    const g = game([], { farm: { day: 2, save }, world: { layout: LAYOUT, heightAt: () => -20 } });
    const [left] = new VehicleDeal(g).leftOut();
    const [, bx, bz] = save.bales[0];
    expect(Math.hypot(bx - x, bz - z)).toBeGreaterThan(4);
    expect(left).toMatchObject({ x: bx, z: bz });
  });

  it('fills the sumps and picks the burner from the farm seed, as the load did', () => {
    const units = [unit('a', { sump: true }), unit('b'), unit('c', { sump: true }), unit('d', { sump: true })];
    const g = game(units, { sumpParams: { ...DEFAULT_SUMP_PARAMS } });
    new VehicleDeal(g).sumps();
    // game.ts's load before the move: one stream, the burner first, then each sump's level in turn
    const r = stream(1234, 'sumps');
    const burner = pickBurner(['a', 'c', 'd'], r);
    for (const id of ['a', 'c', 'd']) {
      const s = units.find((u) => u.id === id).quad.sump;
      expect(s.burner, id).toBe(id === burner);
      expect(s.level, id).toBeCloseTo(startLevel(id === burner, r, g.sumpParams), 12);
    }
    expect(units[1].quad.sump).toBeNull();
  });

  it('wears one manual gearbox from its own stream, never a brand-new one\'s', () => {
    const units = [unit('m1', { gears: 5 }), unit('cvt'), unit('m2', { gears: 4 }), unit('new', { gears: 5, brandNew: true })];
    new VehicleDeal(game(units)).wearGearbox();
    const pick = pickWornGearbox([{ id: 'm1', gears: 5 }, { id: 'm2', gears: 4 }], stream(1234, 'wornGearbox'));
    const worn = units.find((u) => u.id === pick.id).quad.drivetrain.worn;
    expect(worn).toEqual({ gear: pick.gear, wear: pick.wear });
    expect(units.filter((u) => u.quad.drivetrain.worn).length).toBe(1);
  });

  it('gives a quad its past, and only draws it for one the farm remembers', () => {
    const fresh = unit('fresh', { hours: [100, 900], wear: [0.2, 0.6] });
    const kept = unit('kept', { hours: [100, 900], wear: [0.2, 0.6] });
    const g = game([fresh, kept], { history: { quads: {}, settingsFor: () => null } });
    const deal = new VehicleDeal(g);
    const r = createRandom(99);
    deal.applyHistory(fresh, r, 0);
    deal.applyHistory(kept, r, 0, { idle: 900 });
    const same = createRandom(99);
    const want = pickHistory(fresh.spec, same, { faultChance: 0, hoursT: 0 });
    expect(fresh.engine.wear).toBe(want.wear);
    expect(g.history.quads.fresh).toEqual(want);
    expect(kept.engine.wear).toBe(0); // put back by restoreVehicles instead
    expect(g.history.quads.kept).toMatchObject({ faults: [], tinker: null, wear: pickHistory(kept.spec, same, { faultChance: 0, hoursT: 0 }).wear });
  });

  it('deals the frost once the weather is known: the seats, the diesels\' wax and the cables, on the streams the parts made', () => {
    const units = [unit('petrol'), unit('diesel', { diesel: true })];
    const g = game(units, {
      weather: { frost: 0.7, seatFrost: 0.4, temperature: -6 },
      dieselWaxParams: { ...DEFAULT_DIESEL_WAX_PARAMS, startChance: 1 },
      dieselWaxRandom: stream(7, 'dieselWax'),
      frozenCableRandom: stream(7, 'frozenCable'),
    });
    new VehicleDeal(g).frost();
    expect(units.map((u) => u.quad.seatFrost)).toEqual([0.4, 0.4]);
    expect(units[0].quad.fuel.wax).toBeUndefined();
    expect(units[1].quad.fuel.wax).toBe(dealWax(stream(7, 'dieselWax'), -6, false, g.dieselWaxParams));
    const cables = stream(7, 'frozenCable');
    expect(units.map((u) => u.quad.iceCable.dealt)).toEqual([{ first: cables(), frost: 0.7, covered: false }, { first: cables(), frost: 0.7, covered: false }]);
  });

  it('puts the pods back where the farm left them, and nothing else on a farm with no save', () => {
    const units = [unit('a'), unit('b')];
    units[1].quad.model.userData.podMount = true;
    const podRack = new PodRack(['a', 'b']);
    podRack.fit('analogue', 'a');
    const g = game(units, { podRack, pods: { analogue: 'the analogue pod', digital: 'the digital pod' } });
    const deal = new VehicleDeal(g);
    deal.restoreVehicles();
    expect(podRack.podOn('a')).toBe('analogue');
    g.farm.save = { pods: { analogue: 'b' } };
    deal.restoreVehicles();
    expect(podRack.podOn('b')).toBe('analogue');
    expect(units[0].quad.removePod).toHaveBeenCalled();
    expect(units[1].quad.fitPod).toHaveBeenCalledWith('the analogue pod');
  });
});

describe('the load\'s big vehicles and one-offs (#1890)', () => {
  /** What the old addTractor and addUtv drew, in their order: idle, roughness, top revs on its own stream, hours, then the odometer. */
  function expectedBig(spec, id) {
    const { engine, vehicle, fuel } = bigEngine();
    const r = stream(1234, 'vehicle', id);
    const idleRpm = applyIdle(engine.params, vehicle, pickIdle(spec.idleRange, r));
    const variation = applyVariation(spec, engine.params, fuel, r);
    const topRpm = applyTopRpm(spec, engine.params, stream(1234, 'vehicleTopRpm', id));
    const hours = pickReading(spec.hoursRange, r);
    const [lo, hi] = spec.hoursRange;
    const odoMiles = pickRelatedReading(spec.odoRange, (hours - lo) / (hi - lo), r);
    return { idleRpm, variation, topRpm, hours, odoMiles, r, id };
  }

  it('deals the tractor and the UTV their idles, roughness, revs, hours and miles as the load did, and a second on its own stream', () => {
    const g = game([]);
    const deal = new VehicleDeal(g);
    const tractor = deal.addTractor({ where: 'by the barn' }, HARTLEY_SPEC);
    const want = expectedBig(HARTLEY_SPEC, 'hartley');
    expect(tractor).toMatchObject({ idleRpm: want.idleRpm, variation: want.variation, topRpm: want.topRpm, where: 'by the barn' });
    expect(tractor.quad.usage).toEqual({ hours: want.hours, odoMiles: want.odoMiles });
    expect(tractor.quad.handSetting).toBe(pickReading(HARTLEY_SPEC.handStartRange, want.r)); // the hand throttle last
    const utv = deal.addUtv({ where: 'in the yard' }, YAK_SPEC);
    const wantUtv = expectedBig(YAK_SPEC, 'yak');
    expect(utv).toMatchObject({ idleRpm: wantUtv.idleRpm, variation: wantUtv.variation, topRpm: wantUtv.topRpm });
    expect(utv.quad.usage).toEqual({ hours: wantUtv.hours, odoMiles: wantUtv.odoMiles });
    expect(utv.quad.parkBrake).toBe(true);
    const second = deal.addTractor({}, HARTLEY_SPEC, 'hartley-2');
    expect(second.idleRpm).toBe(expectedBig(HARTLEY_SPEC, 'hartley-2').idleRpm);
    expect(g.units.map((u) => u.id)).toEqual(['hartley', 'yak', 'hartley-2']);
  });

  it('builds the farm\'s own big vehicles into the list, and a second after them', () => {
    const g = game([], { bigSpecs: { hartley: HARTLEY_SPEC, yak: YAK_SPEC }, addCab: vi.fn() });
    const deal = new VehicleDeal(g);
    deal.bigVehicles(() => ({ where: 'here' }));
    expect(g.girlUnits).toEqual([]); // the girls' quads are the ones dealt before the big vehicles
    expect(g.bigs.first('tractor').unit.id).toBe('hartley');
    expect(g.addCab).not.toHaveBeenCalled(); // no Tor or Crag this game
    deal.secondBigs([{ ...HARTLEY_SPEC, unitId: 'hartley-2' }], () => ({ where: 'there' }));
    expect(g.bigs.all('tractor').map((b) => b.unit.id)).toEqual(['hartley', 'hartley-2']);
  });

  it('leaks the coolant on two streams, so a vehicle that gained a radiator leaves the rest as they were, and skips a brand-new one\'s carb', () => {
    const cooled = { waterCooled: true, coolantLeakChance: 0.5, coolantLeakMin: 0.5, coolantLeakMax: 1, coolantStartMin: 0.4, coolantStartMax: 0.8, thermostatChance: 0.5, thermostatMin: 0.3 };
    const units = [unit('farm300'), unit('bruin'), unit('tz65'), unit('new', { brandNew: true })];
    for (const u of units) Object.assign(u.engine.params, cooled);
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const g = game(units, {
      podRack: new PodRack(units.map((u) => u.id)), bigs: { all: () => [{ unit: { id: 'hartley' } }] }, rustyUnit: { id: 'rusty' }, ploverUnit: { id: 'plover' },
      history: { quads: {} }, farmParams: { laneKept: 0.5 }, world: { wear: { fromJSON: vi.fn() } },
    });
    new VehicleDeal(g).wear();
    vi.restoreAllMocks();
    const main = stream(1234, 'coolant');
    for (const id of ['farm300', 'tz65', 'new']) {
      const u = units.find((x) => x.id === id);
      const leak = pickLeak(main, cooled);
      expect([u.engine.coolantLeak, u.engine.coolant, u.engine.thermostat], id).toEqual([leak.leak, leak.level, pickThermostat(main, cooled)]);
    }
    const gained = stream(1234, 'coolantGained');
    expect(units[1].engine.coolantLeak).toBe(pickLeak(gained, cooled).leak);
    expect([...g.carbDrip.state.keys()]).toEqual(['farm300', 'bruin', 'tz65']);
    expect(dealBoughtCondition.mock.calls.map(([u, game]) => [u.id, game])).toEqual(units.map((u) => [u.id, g]));
    for (const id of ['hartley', 'rusty', 'plover']) expect(g.podRack.quadIds).toContain(id);
    expect(g.world.wear.fromJSON).toHaveBeenCalledWith(undefined, 0.5);
  });

  it('deals the blown bulb, the bodge and the sticky starter from the farm\'s seed, passing a pod\'s quad and a brand-new one by', () => {
    const units = QUAD_SPECS.slice(0, 4).map((spec, i) => {
      const u = unit(spec.id, { brandNew: i === 3 });
      Object.assign(u, { spec: { ...spec, brandNew: i === 3 } });
      Object.assign(u.quad, { canBodge: true, giveBodges: vi.fn(), giveSticky: vi.fn() });
      return u;
    });
    const podRack = new PodRack(units.map((u) => u.id));
    podRack.fit('digital', units[0].id);
    const g = game(units, { podRack });
    new VehicleDeal(g).quirks();
    const blown = dealBlownBulb(units.slice(1, 3).map((u) => ({ id: u.id, dashStyle: u.spec.dashStyle })), stream(1234, 'blownBulb'));
    for (const u of units) expect(u.quad.quirks.blownLamp, u.id).toBe(blown && u.id === blown.id ? blown.lamp : null);
    const bodged = dealBodges(units.slice(0, 3).map((u) => u.id), stream(1234, 'bodges'));
    for (const u of units) expect(u.quad.giveBodges.mock.calls.length, u.id).toBe(bodged && u.id === bodged.id ? 1 : 0);
    const sticky = dealSticky(units.slice(0, 3).map((u) => u.id), stream(1234, 'stickyStarter'), { ...DEFAULT_STICKY_PARAMS });
    for (const u of units) expect(u.quad.giveSticky.mock.calls[0], u.id).toEqual([u.id === sticky]); // whether it sticks today is the vehicle's own luck
  });
});

describe('buying and selling (#1890)', () => {
  function marketGame(extra = {}) {
    const market = new Market({ ...DEFAULT_MARKET_PARAMS });
    return {
      farm: { day: 3, seeded: false },
      hud: { toast: vi.fn() },
      market,
      marketParams: { ...DEFAULT_MARKET_PARAMS },
      marketTalkParams: { buyChance: 0.5, sellChance: 0.5 },
      shed: new Shed({ ...DEFAULT_SHED_PARAMS }),
      specsById: {},
      stockedIds: [],
      fleetIds: [],
      units: [],
      trafficHost: { mover: { dealDue: () => null, promise: () => 'Tomorrow.' }, collector: { dealDue: () => null, promise: () => 'Tomorrow.' } },
      villageHost: {},
      notebook: { note: vi.fn() },
      coinAudio: { chink: vi.fn() },
      classifiedsView: { refresh: vi.fn() },
      moneyTin: { refresh: vi.fn() },
      shedView: { refresh: vi.fn(), setStanding: vi.fn() },
      saveFarm: vi.fn(() => true),
      saySomethingAboutMoney: vi.fn(),
      saySomethingAboutShed: vi.fn(),
      ...extra,
    };
  }

  it('buys shed kit: the money goes, the farm saves, the views redraw, the coins chink and a girl may say so', () => {
    const g = marketGame();
    g.market.purse = 100000;
    new FarmMarket(g, () => 0).buyShedPiece('compressor');
    expect(g.market.purse).toBe(100000 - g.shed.price('compressor'));
    expect(g.saveFarm).toHaveBeenCalled();
    expect(g.classifiedsView.refresh).toHaveBeenCalled();
    expect(g.hud.toast).toHaveBeenCalledWith('Bought: the compressor. It will be in the barn in the morning', 3.5);
    expect(g.coinAudio.chink).toHaveBeenCalledWith(0.9);
    expect(g.saySomethingAboutShed).toHaveBeenCalledWith('shedBought', { piece: 'compressor' });
  });

  it('keeps nothing in a seeded game, and says why it will not buy', () => {
    const g = marketGame({ farm: { day: 3, seeded: true } });
    const m = new FarmMarket(g, () => 0);
    m.buyShedPiece('compressor');
    m.sellUnit({ unit: { id: 'bruin' } });
    expect(g.hud.toast.mock.calls.map((c) => c[0])).toEqual(['A seeded game is not kept, so nothing would turn up tomorrow', 'A seeded game is not kept, so nobody would collect it']);
    expect(g.saveFarm).not.toHaveBeenCalled();
    g.farm.seeded = false;
    g.market.purse = 0;
    m.buyShedPiece('compressor');
    expect(g.hud.toast.mock.calls.at(-1)[0]).toMatch(/short/);
  });

  it('buys an ad and sells a vehicle: noted, saved, redrawn, said and chinked', () => {
    const market = {
      whyNot: () => null, buy: vi.fn(() => 'the record'), sell: vi.fn(() => ({ price: 300, due: 'later' })), ads: [], bought: [], sold: [], purse: 0,
    };
    const g = marketGame({ market, specsById: { bruin: { name: 'Bruin', label: 'Bruin' } }, units: [{ id: 'farm300' }] });
    g.trafficHost.mover.promise = (r) => `She brings ${r}.`;
    g.trafficHost.collector.promise = (due) => `Collected ${due}.`;
    const m = new FarmMarket(g, () => 0);
    m.buyAd({ specId: 'bruin', colour: 0x2e2e30, price: 900 });
    expect(market.buy.mock.calls[0][2]).toContain('farm300'); // the units here keep their ids
    expect(g.notebook.note).toHaveBeenCalledWith({ name: 'Bruin' }, { kind: 'deal', deal: 'bought', price: 900 }, { by: 'you', saw: true });
    expect(g.hud.toast.mock.calls[0][0]).toMatch(/^Bought: the .* She brings the record\.$/);
    expect(g.saySomethingAboutMoney).toHaveBeenCalledWith('moneyBought', { chance: 0.5 });
    const item = { unit: { id: 'farm300', label: 'red Farm 300' }, offer: { price: 300, notes: [] }, why: null };
    m.sellUnit(item);
    expect(g.hud.toast.mock.calls[1][0]).toBe('Sold: the red Farm 300 for £300. Collected later.');
    expect(g.saySomethingAboutMoney).toHaveBeenCalledWith('moneySold', { chance: 0.5 });
    expect(g.saveFarm).toHaveBeenCalledTimes(2);
    expect(g.coinAudio.chink).toHaveBeenCalledTimes(2);
  });

  it('puts the debug panel\'s ads up from the chance it is handed', () => {
    const specsById = Object.fromEntries(QUAD_SPECS.map((s) => [s.id, s]));
    const g = marketGame({ specsById });
    const n = new FarmMarket(g, () => 0.25).debugDealAds();
    const P = { ...g.marketParams, adDayChance: 1, secondAdChance: 1, thirdAdChance: 1 };
    expect(g.market.ads).toEqual(dealAds(createRandom((0.25 * 2 ** 31) >>> 0), { specs: specsById, owned: [], P }));
    expect(n).toBe(g.market.ads.length);
  });

  it('stands kit in the barn and takes it away for the panel, and sets the purse and the ads', () => {
    const g = marketGame();
    const m = new FarmMarket(g, () => 0.25);
    m.giveShedPiece('pit', true);
    expect(g.shed.has('pit', 3)).toBe(true);
    expect(g.shedView.setStanding).toHaveBeenCalledWith('pit', true);
    expect(m.describeShed()).toMatch(/pit: in the barn/);
    m.giveShedPiece('pit', false);
    expect(g.shed.has('pit', 3)).toBe(false);
    m.debugSetPurse(12.6);
    expect(g.market.purse).toBe(13);
    m.debugSetPurse(-5);
    expect(g.market.purse).toBe(0);
    g.market.ads = [{ text: 'an ad' }];
    expect(m.describeMarket()).toBe('£0 in the tin, an ad');
    m.debugClearAds();
    expect(m.describeMarket()).toBe('£0 in the tin, no ads today');
  });
});

describe('the farm\'s keeper (#1890)', () => {
  /** A stand-in game with a storage that remembers what was written. */
  function keeperGame(extra = {}) {
    const store = {};
    const storage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
    const g = { farm: { day: 3, seeded: false, save: null }, farmStorage: storage, farmParams: { saveEvery: 10 }, paused: false, hud: { toast: vi.fn() }, ...extra };
    return { g, store };
  }

  it('starts the day at the first moment of play, saves then and every so often, and not when paused', () => {
    const overlay = { classList: { add: vi.fn() } };
    vi.stubGlobal('document', { getElementById: (id) => (id === 'overlay' ? overlay : null) });
    const { g } = keeperGame();
    const keeper = new FarmKeeper(g, () => 0);
    const save = vi.spyOn(keeper, 'save').mockReturnValue(true);
    keeper.update(1);
    vi.unstubAllGlobals();
    expect(g.farmStarted).toBe(true);
    expect(overlay.classList.add).toHaveBeenCalledWith('started'); // Continue and New farm go
    expect(save).toHaveBeenCalledTimes(1);
    keeper.update(8);
    expect(save).toHaveBeenCalledTimes(1);
    g.paused = true;
    keeper.update(5);
    expect(save).toHaveBeenCalledTimes(1);
    g.paused = false;
    keeper.update(1.5);
    expect(save).toHaveBeenCalledTimes(2);
    expect(g.farmClock).toBe(0);
  });

  it('never saves a seeded game, one not started, or one wiped, and saves what captureFarm gives otherwise', () => {
    const { g } = keeperGame();
    const keeper = new FarmKeeper(g, () => 0);
    vi.spyOn(keeper, 'captureFarm').mockReturnValue({ version: 2, day: 3, farmSeed: 9 });
    expect(keeper.save()).toBe(false); // not started
    g.farmStarted = true;
    g.farm.seeded = true;
    expect(keeper.save()).toBe(false);
    g.farm.seeded = false;
    expect(keeper.save()).toBe(true);
    expect(g.farmSavedAt).toBeTypeOf('number');
    keeper.wipe();
    expect(g.farmWiped).toBe(true);
    expect(keeper.save()).toBe(false);
  });

  it('stores a save given as JSON for the next load and stops this game saving over it, and refuses what is not one', () => {
    const { g } = keeperGame();
    const keeper = new FarmKeeper(g, () => 0);
    expect(() => keeper.loadJson('{')).toThrow(/isn't JSON/);
    expect(() => keeper.loadJson('{"day": 1}')).toThrow(/not a farm save/);
    expect(keeper.loadJson(JSON.stringify({ version: 2, day: 4, farmSeed: 9 }))).toBe('stored day 4: reload the page (without ?seed=) to play day 5');
    expect(g.farmWiped).toBe(true);
  });

  /** A thing the farm keeps: it writes its name, and notes when it is put back. */
  const kept = (name, log) => ({ toJSON: () => name, restore: (d) => log.push([name, d]) });

  it('dates the save by the clock it is handed, and writes each part\'s own', () => {
    const log = [];
    const { g } = keeperGame({
      farmSeed: 9, fleetIds: ['farm300'], units: [], carsAway: [], bigs: { first: () => null }, podRack: { at: { analogue: 'toolbox' } },
      history: { settingsFor: () => null }, rackLoads: { rackSave: () => null }, cabCargoSave: () => null,
      world: { layout: { dealtFieldNames: ['Long Field'] }, wear: { toJSON: () => 'ruts' } },
      favour: { scores: {} }, fallingOut: { friction: 0 }, skills: { levels: {} }, romance: { girls: {} }, companions: [],
      market: kept('market', log), shed: kept('shed', log), achievements: kept('bucket', log), discoveries: kept('learnt', log), records: kept('records', log),
      challenges: kept('challenges', log), photos: { wall: kept('photos', log) }, showKeeper: kept('shows', log),
      trafficHost: { road: kept('road', log), postSave: () => 'post' }, villageHost: { mot: null }, notebook: { book: kept('logbook', log) }, stories: [],
      spares: kept('spares', log), generator: kept('generator', log), lost: kept('lost', log), keyBoard: kept('keys', log), toolBoard: kept('tools', log),
      headgear: { capture: () => 'headgear' }, baleRig: { yard: kept('bales', log) }, logStack: null,
      boosterPack: { engine: { battery: 0.5 }, where: 'charger' }, batteries: new Map([['farm300', { out: true, where: 'shelf' }], ['inside', { out: false }]]),
    });
    const save = new FarmKeeper(g, () => 1234).captureFarm();
    expect(save).toMatchObject({ day: 3, farmSeed: 9, savedAt: 1234, fleet: ['farm300'], fieldNames: ['Long Field'], market: 'market', lane: 'ruts', post: 'post', mot: undefined });
    expect(save.boosterPack).toEqual({ charge: 0.5, where: 'charger' });
    expect(save.batteries).toEqual({ farm300: { where: 'loose' } });
  });

  it('puts the rest of the day back in its old order, and nothing on a farm with no save', () => {
    const log = [];
    const call = (name) => () => log.push([name]);
    const extra = {
      favour: { ids: [] }, fallingOut: {}, skills: { ids: [] }, romance: { ids: [] }, companions: [], showRack: call('rack'),
      achievements: kept('bucket', log), discoveries: kept('learnt', log), records: kept('records', log), challenges: kept('challenges', log),
      photos: { wall: kept('photos', log), view: { refresh: call('photo wall') } }, showKeeper: { ...kept('shows', log), recordLine: () => 'rosettes', shelf: () => 'shelf' },
      trafficHost: { road: kept('road', log) }, villageHost: { mot: kept('mot', log) }, jobBoardView: { refresh: call('job board') }, trophyShelf: { show: call('trophies') },
      headgear: { restore: (d) => log.push(['headgear', d]), onHooks: () => [] }, helmetHooks: { show: call('hooks') }, spares: kept('spares', log),
      power: { restoreBatteries: (d) => log.push(['batteries', d]), restoreBoosterPack: (d) => log.push(['booster', d]) }, generator: kept('generator', log),
      lost: { ...kept('lost', log), lying: {} }, lostItems: () => ({}), keyBoard: kept('keys', log), toolBoard: kept('tools', log), sparesShelf: { showParcel: call('parcel') },
    };
    const { g } = keeperGame(extra);
    new FarmKeeper(g, () => 0).restoreDay();
    expect(log).toEqual([]);
    g.farm.save = { bucket: 1, learnt: 2, records: 3, challenges: 4, photos: 5, shows: 6, road: 7, mot: 8, headgear: 9, spares: 10, batteries: 11, boosterPack: 12, generator: 13, lostThings: 14, keys: 15, tools: 16 };
    new FarmKeeper(g, () => 0).restoreDay();
    expect(log.map((e) => e.join(' '))).toEqual([
      'rack', 'bucket 1', 'learnt 2', 'records 3', 'challenges 4', 'photos 5', 'photo wall', 'shows 6', 'road 7', 'mot 8', 'job board', 'trophies',
      'headgear 9', 'hooks', 'spares 10', 'batteries 11', 'booster 12', 'generator 13', 'lost 14', 'keys 15', 'tools 16', 'parcel',
    ]);
    expect(g.records.extra).toEqual(['rosettes']);
  });

  it('puts each thing left lying back where it was', () => {
    const putDown = vi.fn();
    const { g } = keeperGame({ lost: { restore: vi.fn(), lying: { spanner: { x: 3, z: -4, yaw: 1 } } }, lostItems: () => ({ spanner: { item: { putDown } } }) });
    new FarmKeeper(g, () => 0).restoreLostThings({ some: 'data' });
    expect(g.lost.restore).toHaveBeenCalledWith({ some: 'data' });
    expect(putDown.mock.calls[0][0].toArray()).toEqual([3, 0, -4]);
    expect(putDown.mock.calls[0][1]).toBe(1);
  });
});
