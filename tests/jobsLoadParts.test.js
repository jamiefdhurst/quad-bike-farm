import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { createRandom } from '../src/core/random.ts';
import { LAYOUT } from '../src/world/layout.ts';
import { DEFAULT_FARM_PARAMS } from '../src/farm/farmSave.ts';
import { DEFAULT_SHOW_PARAMS } from '../src/farm/showDay.ts';
import { DEFAULT_MARKET_PARAMS, Market } from '../src/farm/classifieds.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { setUpFuel } from '../src/items/fuelHost.ts';
import { setUpTowKit } from '../src/items/towKitHost.ts';
import { setUpToolbox, setUpBench, setUpBenchKit, addBenchPrompts } from '../src/workshop/benchHost.ts';
import { FireHost } from '../src/npc/fireHost.ts';
import { DayEndHost } from '../src/farm/endOfDayHost.ts';
import { setUpFarmJobs, setUpPayAndNotices } from '../src/farm/jobsHost.ts';

// The jobs' blocks of Game.load and the methods that served them (#1890, last line: jobs), each on a stand-in game: refuelling, the tow kit,
// the bench and its kit, the bonfire, the end of the day, the farm's jobs and the boards. What each builds from its models is stubbed (the
// models have tests of their own); what is dealt from a seed is held to what main's load dealt before the move.

const { built, Stub, withStubs } = vi.hoisted(() => {
  const built = [];
  class Stub {
    constructor(...args) {
      this.args = args;
      this.proxy = { of: this.constructor.name };
      this.model = { position: { y: 0 } };
      this.held = false;
      this.used = false;
      this.params = {};
      this.state = 'stowed';
      if (args[0]?.unit) {
        this.unit = args[0].unit; // the winch, on its quad
        this.fairlead = { getWorldPosition: (v) => v.set(0, 1, 1) };
      }
      built.push(this);
    }
    pickUp() { this.held = true; }
    putDown() { this.held = false; }
    burn() { this.used = true; this.held = false; }
    reset() { this.used = false; }
    prompt() { return `${this.constructor.name} prompt`; }
    open() { this.opened = true; }
    setUpBatteries() { this.batteries = true; }
    setUpGenerator() { this.generator = true; }
    setUpBaleSpike() {}
    setUpLogSplitter() {}
    setUpServiceJob() {}
    setUpSnowJob() {}
    setUpHay() {}
    setUpSpraying() {}
    setUpHarrowing() {}
    refresh() {}
    chink(v) { this.chinked = v; }
    ropeQuadFor(u) { return u.rope; }
    benchItem() { return null; }
    heldBattery() { return null; }
  }
  /** A module as it is, but with each of `names` a stub that records what it was made with. */
  const withStubs = (names) => async (original) => ({ ...(await original()), ...Object.fromEntries(names.map((n) => [n, { [n]: class extends Stub {} }[n]])) });
  return { built, Stub, withStubs };
});

vi.mock('../src/items/fuelTank.ts', withStubs(['FuelTank']));
vi.mock('../src/items/jerryCan.ts', withStubs(['JerryCan']));
vi.mock('../src/items/bottlesHost.ts', withStubs(['BottlesHost']));
vi.mock('../src/items/hose.ts', withStubs(['Hose']));
vi.mock('../src/items/towHost.ts', withStubs(['TowHost']));
vi.mock('../src/items/winch.ts', withStubs(['Winch']));
vi.mock('../src/items/chain.ts', withStubs(['Chain']));
vi.mock('../src/items/towRope.ts', withStubs(['TowRope']));
vi.mock('../src/audio/winchAudio.ts', withStubs(['WinchAudio']));
vi.mock('../src/items/toolbox.ts', withStubs(['Toolbox']));
vi.mock('../src/items/jumpLeads.ts', withStubs(['JumpLeads']));
vi.mock('../src/items/toolsHost.ts', withStubs(['ToolsHost']));
vi.mock('../src/items/powerHost.ts', withStubs(['PowerHost']));
vi.mock('../src/hud/mapView.ts', withStubs(['MapView']));
vi.mock('../src/hud/farmMap.ts', async (original) => ({ ...(await original()), farmMapFeatures: () => ({}) })); // the map's own tests draw it
vi.mock('../src/workshop/workshop.ts', withStubs(['Workshop']));
vi.mock('../src/workshop/bench.ts', withStubs(['Bench']));
vi.mock('../src/workshop/notebook.ts', withStubs(['Notebook']));
vi.mock('../src/workshop/sparesShelf.ts', withStubs(['SparesShelf']));
vi.mock('../src/world/bonfireView.ts', withStubs(['BonfireView']));
vi.mock('../src/items/brushwood.ts', withStubs(['BrushwoodHeap']));
vi.mock('../src/farm/storiesView.ts', withStubs(['StoriesView']));
vi.mock('../src/world/muckView.ts', withStubs(['MuckView']));
vi.mock('../src/items/tractorWorkHost.ts', withStubs(['TractorWorkHost']));
vi.mock('../src/world/fieldWorkHost.ts', withStubs(['FieldWorkHost']));
vi.mock('../src/world/farmJobsHost.ts', withStubs(['FarmJobsHost']));
vi.mock('../src/world/jobBoard.ts', withStubs(['JobBoardView']));
vi.mock('../src/world/mowView.ts', withStubs(['MowView']));
vi.mock('../src/world/mowHost.ts', withStubs(['MowHost']));
vi.mock('../src/visitors/classifiedsView.ts', withStubs(['ClassifiedsView']));
vi.mock('../src/world/moneyTinView.ts', withStubs(['MoneyTinView']));
vi.mock('../src/audio/coinAudio.ts', withStubs(['CoinAudio']));
vi.mock('../src/workshop/shedView.ts', withStubs(['ShedView']));
vi.mock('../src/world/trophyShelf.ts', withStubs(['TrophyShelf']));
vi.mock('../src/world/wallCalendar.ts', withStubs(['WallCalendar']));
vi.mock('../src/photos/photoHost.ts', withStubs(['PhotoHost']));

const names = () => built.map((b) => b.constructor.name);
/** The interaction as the set-ups see it: each item added, in order. */
const interaction = () => {
  const items = [];
  return { items, add: (o) => items.push(o) };
};
const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
const hud = () => ({ toasts: [], toast(text) { this.toasts.push(text); } });
function girl(id, { x = 0, z = 0, name = id[0].toUpperCase() + id.slice(1), free = true, ...more } = {}) {
  return {
    character: { id, name },
    name,
    root: { position: at(x, z) },
    voice: { say: vi.fn() },
    availability: () => ({ free, canRemark: true }),
    hold: vi.fn(),
    release: vi.fn(),
    goRest: vi.fn(() => true),
    leaveRest: vi.fn(),
    ...more,
  };
}

beforeEach(() => {
  built.length = 0;
});

/** The page, as the map, the end of the day's card and its fade use it. */
const stubPage = () => {
  const el = () => ({ classList: { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() }, style: {}, addEventListener: vi.fn(), querySelector: () => ({ textContent: '' }) });
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: el, getElementById: el, body: { appendChild: vi.fn() } });
    vi.stubGlobal('sessionStorage', { setItem: vi.fn() });
    vi.stubGlobal('location', { reload: vi.fn() });
  });
  afterEach(() => vi.unstubAllGlobals());
};

describe('refuelling (setUpFuel)', () => {
  const fuelGame = () => {
    const can = { held: false, space: 5, litres: 15, oil: 0, diesel: 0, water: 0, additive: 0, params: { capacity: 20, fillRate: 2 }, fill: vi.fn(() => 1) };
    return { scene: new THREE.Scene(), physics: {}, RAPIER: {}, world: { layout: LAYOUT }, interaction: interaction(), can };
  };

  it('starts the three cans where main dealt them for a seed, drawing as many numbers from the stream as it did', () => {
    const g = fuelGame();
    const random = createRandom(1234);
    setUpFuel(g, random);
    const spot = (o) => [o.x, o.z, o.yaw].map((n) => Math.round(n * 1e6) / 1e6);
    expect(spot(g.canHomes.petrolCan)).toEqual([7.225459, -27.45543, -0.606137]);
    expect(spot(g.canHomes.premixCan)).toEqual([-1.611579, -22.141144, -0.007488]);
    expect(spot(g.canHomes.dieselCan)).toEqual([-12.596014, -48.42911, -2.388113]);
    expect(random()).toBe(0.994242969667539); // the next draw: the load's later deals are untouched
  });

  it('makes the tanks, then the cans, then the bottles, and fills the can held at each tank, red diesel at the bowser', () => {
    const g = fuelGame();
    setUpFuel(g, createRandom(1));
    expect(names()).toEqual(['FuelTank', 'JerryCan', 'JerryCan', 'FuelTank', 'JerryCan', 'BottlesHost']);
    expect(built[3].args[0]).toMatchObject({ text: 'RED DIESEL', scale: 0.8 });
    expect(built[2].args[0]).toMatchObject({ name: 'premixCan', params: { startLitres: 12, startOil: 0.02 } });
    const [tank, bowser] = g.interaction.items;
    expect(tank.target).toBe(g.fuelTank.proxy);
    expect(tank.prompt()).toEqual({ text: 'Petrol tank: bring the jerry can to fill it' });
    g.can.held = true;
    expect(tank.prompt().text).toMatch(/^Hold \[E\] to fill the jerry can \(15\.0 \/ 20 L, /);
    expect(bowser.hold(0.5)).toBe(true);
    expect(g.can.fill).toHaveBeenLastCalledWith(1, 0, 1);
    g.can.space = 0;
    expect(bowser.prompt()).toEqual({ text: 'The jerry can is full' });
  });
});

describe('the tow kit (setUpTowKit)', () => {
  const quad = () => ({ model: new THREE.Group(), localToWorld: vi.fn() });
  const kitGame = ({ winch = true } = {}) => {
    const tractor = { chain: undefined, unit: { quad: quad() } };
    const units = [
      { spec: { winch }, label: 'green', quad: quad(), rope: false },
      { spec: {}, label: 'red', quad: quad(), rope: true },
    ];
    return {
      scene: new THREE.Scene(), world: { layout: LAYOUT, props: { anchors: ['tree'] } }, units, audioHub: {}, interaction: interaction(), camera: {}, handsFull: false,
      player: { isRiding: false }, trailer: { hitched: false }, tipTrailer: { hitched: false },
      bigs: { all: () => [tractor], chains: () => (tractor.chain ? [Object.assign(tractor.chain, { state: 'stowed', tractor: tractor.unit.quad, take: vi.fn() })] : []) },
      tractor, seed: 1,
    };
  };

  it('makes the hose, the winch on the quad that has one, a chain for each tractor and the rope, and a place to take each from', () => {
    const g = kitGame();
    setUpTowKit(g);
    expect(names()).toEqual(['Hose', 'TowHost', 'Winch', 'WinchAudio', 'Chain', 'TowRope']);
    expect(g.winch.args[0].unit).toBe(g.units[0]);
    expect(g.winch.anchors).toEqual(['tree']);
    expect(g.winchReel).toBe(false);
    expect(g.tractor.chain.args[0].params).toBe(g.chainParams);
    expect(g.interaction.items.map((i) => i.prompt())).toEqual(['Take the winch hook', 'Take the tow chain', 'Take the tow rope']);
    expect(g.interaction.items[0].target.parent).toBe(g.units[0].quad.model);
  });

  it('puts the chain and the rope where they are kept, refusing them while a trailer is on', () => {
    const g = kitGame({ winch: false });
    g.bigs.chains = () => [{ state: 'stowed', tractor: g.tractor.unit.quad, take: vi.fn() }];
    setUpTowKit(g);
    expect(g.winch).toBeNull();
    const [chain, rope] = g.interaction.items;
    expect(chain.prompt()).toBe('Take the tow chain');
    g.trailer = { hitched: true, tractor: g.tractor.unit.quad };
    expect(chain.prompt()).toEqual({ info: 'The trailer is on the drawbar: unhitch it before taking the chain' });
    expect(rope.prompt()).toBe('Take the tow rope');
    g.tipTrailer = { hitched: true, puller: g.units[1].quad };
    expect(rope.prompt()).toEqual({ info: "The trailer is on the red's hitch: unhitch it before taking the rope" });
    expect(g.interaction.items.every((i) => i.priority === 1)).toBe(true);
  });
});

describe('the bench and its kit (benchHost.ts)', () => {
  stubPage();

  const benchGame = () => {
    const unit = () => ({ quad: { tyres: {}, physics: { applyParams: vi.fn() } } });
    return {
      scene: new THREE.Scene(), world: { layout: LAYOUT, fields: {}, track: {} }, seed: 7, units: [unit(), unit()], interaction: interaction(), camera: {},
      handsFull: false, companions: [girl('amy')], achievements: { note: vi.fn() }, nearBench: () => true, hose: new Stub(), rackLoads: { onRack: () => false },
    };
  };

  it('hands the workshop\'s psi tuning to every quad\'s tyres, and the bench\'s spares to the girl working there', () => {
    const g = benchGame();
    setUpToolbox(g);
    for (const u of g.units) {
      expect(u.quad.tyres.tune).toBe(g.workshop.params);
      expect(u.quad.physics.tyres).toBe(u.quad.tyres);
      expect(u.quad.physics.applyParams).toHaveBeenCalled();
    }
    g.sparesShelf = undefined;
    setUpBench(g);
    expect(g.girlBench.spares).toBe(g.spares);
    expect(g.phoneCalls.p).toBeTruthy();
  });

  it('adds E at the hose, the leads and the toolbox, sets the power up, and E at the bench names her when she asks for a hand', () => {
    const g = benchGame();
    setUpToolbox(g);
    setUpBench(g);
    setUpBenchKit(g);
    expect(g.power.batteries && g.power.generator).toBe(true);
    expect(g.interaction.items.map((i) => i.prompt())).toEqual(['Pick up the hose', 'Pick up the jump leads', 'Pick up the toolbox']);
    g.interaction.items.length = 0;
    addBenchPrompts(g);
    const [bench, ask, book] = g.interaction.items;
    expect(bench.prompt()).toBe('Bench prompt');
    bench.interact();
    expect(g.achievements.note).toHaveBeenCalledWith('bench');
    expect(ask.isAvailable()).toBe(false);
    g.girlBench.session = { phase: 'asking', girl: 'amy', ask: { type: 'torch' } };
    expect(ask.isAvailable()).toBe(true);
    expect(ask.prompt()).toBe('Hold the torch for Amy');
    expect(book.target).toBe(g.notebook.proxy);
  });
});

describe('the bonfire (FireHost)', () => {
  const fireGame = (companions = []) => ({
    world: { layout: LAYOUT, heightAt: () => 0, groundHeightAt: () => 0, terrain: { lawnPatch: {} } }, scene: new THREE.Scene(), seed: 3, interaction: interaction(),
    player: { position: at(LAYOUT.bonfire.x, LAYOUT.bonfire.z), yaw: 0, isRiding: false }, camera: {}, hud: hud(), handsFull: false, weather: { rain: 0 },
    daylight: { darkness: 0 }, companions, achievements: { note: vi.fn() }, favour: { add: vi.fn(), mood: () => 'fine' },
  });

  it('builds the pile from the brushwood carried to it, lights it, then sits a girl near by it', () => {
    const s = LAYOUT.bonfire;
    const amy = girl('amy', { x: s.x + 2, z: s.z });
    const g = fireGame([amy]);
    const fire = new FireHost(g);
    expect(g.brushwood.length).toBe(LAYOUT.brushwood.length);
    expect(g.fireSpots.every((p) => p.kind === 'log')).toBe(true);
    const ring = g.interaction.items.at(-1);
    for (let i = 0; i < g.bonfireParams.heapsNeeded; i++) {
      g.brushwood[i].pickUp();
      expect(ring.prompt()).toBe(`Put the brushwood on the pile (${i + 1} of ${g.bonfireParams.heapsNeeded})`);
      ring.interact();
    }
    expect(g.hud.toasts.at(-1)).toBe('The pile is made: [E] to light it');
    g.weather.rain = 1;
    expect(ring.prompt()).toEqual({ text: 'Too wet to light the fire' });
    g.weather.rain = 0;
    ring.interact();
    expect(g.bonfire.burning).toBe(true);
    expect(g.achievements.note).toHaveBeenCalledWith('bonfireLit');
    expect(amy.voice.say).toHaveBeenCalledWith('fireLit');
    g.bonfire.intensity = 1;
    expect(ring.prompt()).toBe('Sit down by the fire with Amy');
    ring.interact();
    expect(amy.goRest).toHaveBeenCalledWith(g.fireSpots[0], { stay: Infinity });
    fire.handle({ type: 'end', girl: 'amy', why: 'done' });
    expect(amy.release).toHaveBeenCalledWith('fire');
    expect(g.achievements.note).toHaveBeenCalledWith('fireSat');
    expect(fire.context()).toMatchObject({ blazing: true, rain: 0, girls: [{ id: 'amy', free: true }] });
  });

  it('puts the brushwood down in front of you, and the panel builds, lights and clears the fire', () => {
    const g = fireGame();
    const fire = new FireHost(g);
    g.brushwood[0].pickUp();
    expect(fire.held()).toBe(g.brushwood[0]);
    fire.putDown();
    expect(fire.held()).toBeNull();
    fire.debugLight();
    expect(g.bonfire.burning).toBe(true);
    fire.debugReset();
    expect(g.bonfire.state).toBe('none');
  });
});

describe('the end of the day (DayEndHost)', () => {
  stubPage();

  const dayGame = (more = {}) => {
    const b = LAYOUT.barn;
    return {
      world: { layout: LAYOUT }, companions: [girl('amy', { x: b.x, z: b.z }), girl('jess', { x: b.x + 100, z: b.z })], units: [], drivingTest: { away: false },
      farmParams: { ...DEFAULT_FARM_PARAMS }, daylight: { hour: 18, p: { sunset: 20 } }, farm: { seeded: false, day: 4, save: null }, farmStorage: {},
      date: new Date(2026, 6, 1), showParams: { ...DEFAULT_SHOW_PARAMS }, showKeeper: { results: [], wins: () => 0, add: vi.fn(), shelf: vi.fn(), recordLine: vi.fn() },
      trophyShelf: { show: vi.fn() }, records: { extra: [] }, jobBoardView: { refresh: vi.fn() }, jobBoard: { lines: () => [{ done: true }], cleared: 0 },
      favour: { add: vi.fn() }, achievements: { note: vi.fn(), n: () => 0, score: () => ({ count: 0, totalCount: 9 }), entries: () => [], unlocked: new Map() },
      notebook: { book: { entries: [], day: 4 } }, market: { today: {}, purse: 0 }, farmSeed: 99, hud: hud(), goingHome: { active: false }, later: { clear: vi.fn() },
      input: { wasPressed: () => false }, interaction: interaction(), wallCalendar: { group: {} }, showPreview: () => 'no entry', showEntry: () => null,
      showCondition: () => ({}), sendGirlsHome: vi.fn(() => false), saveFarm: vi.fn(), ...more,
    };
  };

  it('asks for every girl back at the barn, Amy away at her test counting as back', () => {
    const g = dayGame();
    const day = new DayEndHost(g);
    expect(day.now()).toEqual({ ok: false, text: "Jess isn't back at the barn yet: ring the bell" });
    g.companions[1].root.position.copy(g.companions[0].root.position);
    g.drivingTest.away = true;
    g.companions[0].root.position.x += 100;
    expect(day.now().ok).toBe(true);
    g.showForced = true;
    expect(day.now().text).toBe('Press [E] to take your quad to the show (no entry)');
    expect(day.describeShow()).toBe('made show day; 0 rosettes, 0 firsts');
  });

  it('sends the girls home first, then judges, writes the story, saves and puts the card up; the fade then saves and loads the next day', () => {
    const b = LAYOUT.barn;
    const g = dayGame({ companions: [girl('amy', { x: b.x, z: b.z }), girl('jess', { x: b.x, z: b.z })] });
    const day = new DayEndHost(g);
    g.sendGirlsHome.mockReturnValueOnce(true);
    day.callItADay();
    expect(g.saveFarm).not.toHaveBeenCalled();
    day.callItADay();
    expect(g.saveFarm).toHaveBeenCalledTimes(1);
    expect(g.later.clear).toHaveBeenCalled();
    expect(g.dayRecap.active).toBe(true);
    expect(g.stories.length).toBe(1);
    day.update(DEFAULT_FARM_PARAMS.recapJessDelay + 0.1);
    expect(g.companions[0].voice.say).toHaveBeenCalledWith('dayDone', { force: true });
    expect(g.companions[1].voice.say).toHaveBeenCalledWith('dayDone', { force: true });
    day.dismissRecap();
    day.update(DEFAULT_FARM_PARAMS.endDayFade + DEFAULT_FARM_PARAMS.endDayHold + 0.1);
    expect(g.saveFarm).toHaveBeenCalledTimes(2);
    expect(sessionStorage.setItem).toHaveBeenCalledWith('quadBikeFarmNextDay', '1');
    expect(location.reload).toHaveBeenCalled();
  });
});

describe('the farm jobs and the boards (jobsHost.ts)', () => {
  stubPage();

  const jobsGame = () => ({
    scene: new THREE.Scene(), world: { layout: LAYOUT, heightAt: () => 0, terrain: { lawnPatch: {} } }, seed: 1234, farmSeed: 99, farm: { day: 1, save: null }, tipTrailer: { tub: {} },
    // no baleRig or spikeParams: the tractor's tools make them inside, as in the load
    bigs: { unitOf: () => null }, logStack: null, records: {}, challenges: {},
    market: Object.assign(new Market({ ...DEFAULT_MARKET_PARAMS }), { purse: 100, earn: vi.fn() }), marketParams: { ...DEFAULT_MARKET_PARAMS }, specsById: Object.fromEntries(QUAD_SPECS.map((s) => [s.id, s])),
    shed: {}, date: new Date(2026, 6, 1), audioHub: {}, hud: hud(), feedBucket: { params: {} }, interaction: interaction(), handsFull: false,
    player: { isRiding: false }, refreshMarketViews: vi.fn(), saySomethingAboutMoney: vi.fn(),
    // what the fire and the end of the day read
    camera: {}, weather: { rain: 0 }, companions: [], achievements: { note: vi.fn() }, favour: { add: vi.fn(), mood: () => 'fine' }, units: [],
    drivingTest: { away: false }, farmParams: { ...DEFAULT_FARM_PARAMS }, daylight: { hour: 9, p: { sunset: 20 } }, farmStorage: {}, showParams: { ...DEFAULT_SHOW_PARAMS },
    showKeeper: {}, notebook: { book: {} }, later: {}, input: {}, showPreview: vi.fn(), showEntry: vi.fn(), showCondition: vi.fn(), sendGirlsHome: vi.fn(), saveFarm: vi.fn(),
    goingHome: { active: false },
  });

  it('deals the board main dealt for a seed, the feed on top, and the ads for the day', () => {
    const g = jobsGame();
    g.farmSeed = 7; // a farm where the animals want feeding that day
    setUpFarmJobs(g);
    expect(g.jobBoard.lines().map((l) => l.id)).toEqual(['muck', 'spray', 'feed']);
    expect(g.fireHost).toBeInstanceOf(FireHost);
    expect(names().slice(0, 3)).toEqual(['MuckView', 'TractorWorkHost', 'BonfireView']); // the muck, the tractor's tools, then the fire, as the load had them
    setUpPayAndNotices(g);
    expect(g.market.ads.map((a) => [a.specId, a.price])).toEqual([['farm300', 380]]);
  });

  it('pays for a job ticked off, and puts E on each board', () => {
    const g = jobsGame();
    setUpFarmJobs(g);
    setUpPayAndNotices(g);
    g.jobBoard.onComplete('harrow');
    expect(g.market.earn).toHaveBeenCalledWith(DEFAULT_MARKET_PARAMS.jobPay);
    expect(g.hud.toasts.at(-1)).toMatch(new RegExp(`^\\+£${DEFAULT_MARKET_PARAMS.jobPay} for the job: `));
    expect(g.coinAudio.chinked).toBe(0.35);
    expect(g.saySomethingAboutMoney).toHaveBeenCalledWith('moneyIn', { chance: g.marketTalkParams.jobPaidChance });
    const boards = g.interaction.items.filter((i) => i.feedback === 'paper');
    // The records on the chalkboard are the contests' (npc/contestsHost.ts addRecordsReading), added by the load straight after these.
    expect(boards.map((i) => i.target)).toEqual([g.jobBoardView.proxy, g.moneyTin.proxy, g.shedView.proxy, g.classifiedsView.proxy]);
    expect(boards[2].priority).toBe(1);
    expect(boards[0].priority).toBeUndefined();
    expect(g.dayEnd).toBeInstanceOf(DayEndHost);
  });
});
