import { describe, it, expect, vi } from 'vitest';
import { VehicleDeal } from '../src/farm/vehicleDeal.ts';
import { FarmKeeper } from '../src/farm/farmKeeper.ts';
import { FarmMarket } from '../src/farm/farmMarket.ts';
import { Market, DEFAULT_MARKET_PARAMS } from '../src/farm/classifieds.js';
import { Shed, DEFAULT_SHED_PARAMS } from '../src/farm/shed.js';
import { createRandom } from '../src/core/random.ts';
import { pickBurner, startLevel, DEFAULT_SUMP_PARAMS } from '../src/vehicle/sump.js';
import { pickWornGearbox } from '../src/vehicle/manualDrivetrain.js';
import { dealWax, DEFAULT_DIESEL_WAX_PARAMS } from '../src/vehicle/dieselWax.js';
import { pickHistory } from '../src/vehicle/history.js';
import { PodRack } from '../src/vehicle/pods.js';

// The load's deal (#1890, farm/vehicleDeal.ts, from game.js's load) on a stand-in game: each step draws the streams the load drew, in its order,
// so a seed deals what it did. The expected values are worked out here the way game.js's load worked them out before the move; the whole deal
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
      model: { userData: {} }, fitPod: vi.fn(), removePod: vi.fn(),
    },
  };
}

function game(units, extra = {}) {
  return { seed: 7, farmSeed: 1234, farm: { day: 2, save: null }, units, world: { covered: () => false }, ...extra };
}

describe('the load\'s deal (#1890)', () => {
  it('fills the sumps and picks the burner from the farm seed, as the load did', () => {
    const units = [unit('a', { sump: true }), unit('b'), unit('c', { sump: true }), unit('d', { sump: true })];
    const g = game(units, { sumpParams: { ...DEFAULT_SUMP_PARAMS } });
    new VehicleDeal(g).sumps();
    // game.js's load before the move: one stream, the burner first, then each sump's level in turn
    const r = createRandom(1234 ^ 0x0115);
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
    const pick = pickWornGearbox([{ id: 'm1', gears: 5 }, { id: 'm2', gears: 4 }], createRandom(1234 ^ 0x6ea4));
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
      dieselWaxRandom: createRandom(7 ^ 0x3a9e),
      frozenCableRandom: createRandom(7 ^ 0xf205),
    });
    new VehicleDeal(g).frost();
    expect(units.map((u) => u.quad.seatFrost)).toEqual([0.4, 0.4]);
    expect(units[0].quad.fuel.wax).toBeUndefined();
    expect(units[1].quad.fuel.wax).toBe(dealWax(createRandom(7 ^ 0x3a9e), -6, false, g.dieselWaxParams));
    const cables = createRandom(7 ^ 0xf205);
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

  it('puts each thing left lying back where it was', () => {
    const putDown = vi.fn();
    const { g } = keeperGame({ lost: { restore: vi.fn(), lying: { spanner: { x: 3, z: -4, yaw: 1 } } }, lostItems: () => ({ spanner: { item: { putDown } } }) });
    new FarmKeeper(g, () => 0).restoreLostThings({ some: 'data' });
    expect(g.lost.restore).toHaveBeenCalledWith({ some: 'data' });
    expect(putDown.mock.calls[0][0].toArray()).toEqual([3, 0, -4]);
    expect(putDown.mock.calls[0][1]).toBe(1);
  });
});
