import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { tractorWatchFeature } from '../src/npc/tractorWatchFeature.ts';
import { tractorRunawayFeature } from '../src/npc/tractorRunawayFeature.ts';
import { hayRideFeature } from '../src/npc/hayRideFeature.ts';
import { mudguardFeature } from '../src/npc/mudguardFeature.ts';
import { utvFeature } from '../src/npc/utvFeature.ts';
import { cabFeature } from '../src/npc/cabFeature.ts';
import { tipTrailerFeature } from '../src/npc/tipTrailerFeature.ts';
import { tractorGoFeature } from '../src/npc/tractorGoFeature.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';
import { DEFAULT_TOW_PARAMS } from '../src/vehicle/towing.ts';
import { DEFAULT_WOOD_LOAD_PARAMS } from '../src/items/woodLoad.ts';

// The UTV's bed is posed on its model, which these stand-ins haven't got: the posing is utvModel's own.
vi.mock('../src/vehicle/utvModel.ts', () => ({ poseUtvBed: vi.fn() }));

// The big vehicles as features on the list (#1890), each on a stand-in game that holds it to its needs. The logic each drives (who boards,
// when a remark is due) has its own tests; these check what the feature does with what that logic says.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as the rides see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, ...more } = {}) {
  const c = {
    character: { id },
    fsm: { is: (...s) => s.includes(state), transition: vi.fn() },
    root: { position: at(x) },
    voice: { say: vi.fn(() => 'a line') },
    availability: () => ({ free: true }),
    others: () => [],
    quad: null,
    boardTrailer: vi.fn(() => true),
    leaveTrailer: vi.fn(),
    abortBoarding: vi.fn(),
    slideOffTrailer: vi.fn(() => true),
    ...more,
  };
  return c;
}
/** Amy and Jess, each the other's other. */
const pair = (amyMore = {}, jessMore = {}) => {
  const amy = girl('amy', amyMore);
  const jess = girl('jess', jessMore);
  amy.others = () => [jess];
  jess.others = () => [amy];
  return [amy, jess];
};
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const keys = (...down) => ({ wasPressed: (k) => down.includes(k), isDown: (k) => down.includes(k) });
const frame = (dt = 0.1, ridden = null, input = keys(), auto = true) => ({ dt, ridden, input, auto });
const fleet = (...entries) => {
  const bigs = new BigFleet();
  for (const e of entries) bigs.push(e);
  return bigs;
};

describe('the girls on the tractor (updateTractorWatch)', () => {
  it('watches the one you are on and has the girl it names say so', () => {
    const engine = { isRunning: false, ignitionOn: true, glowHot: false, temperature: 0, params: { glowWarmAbove: 40 }, events: [] };
    const tractor = { id: 'hartley', quad: { position: at(3), engine } };
    const [amy, jess] = pair();
    const game = standInGame(tractorWatchFeature, { bigs: fleet({ kind: 'tractor', unit: tractor }), companions: [amy, jess], riddenUnit: tractor, seed: 1 });
    const h = tractorWatchFeature.setup(game);
    let seen = null;
    h.watch.update = (dt, ctx) => ((seen = ctx), [{ girl: 'jess', type: 'glow' }]);
    expect(tractorWatchFeature.when(game, frame())).toBe(true);
    tractorWatchFeature.update(h, frame());
    expect(seen.tractor).toMatchObject({ x: 3, keyOn: true, glowWaiting: true });
    expect(said(jess)).toEqual(['tractorGlow']);
    expect(tractorWatchFeature.when(standInGame(tractorWatchFeature, { bigs: fleet(), companions: [], riddenUnit: null, seed: 1 }), frame())).toBe(false);
  });
});

describe('the tractor walking off (updateTractorRunaway)', () => {
  it('sends a girl running after it, and once she is up beside it she stops it', () => {
    const quad = {
      creeping: true, creepStalled: false, handSetting: 0.4, yaw: 0, position: at(10),
      drivetrain: { setGear: vi.fn() }, engine: { stopKnob: vi.fn() },
    };
    const tractor = { id: 'hartley', quad };
    const [amy] = pair({ paceBoost: 1, standPoint: () => at(10) });
    const game = standInGame(tractorRunawayFeature, {
      bigs: fleet({ kind: 'tractor', unit: tractor }), companions: [amy], hayLater: [], seed: 1, trailer: { hitched: false },
      world: { fields: { hedgeAhead: () => 50 }, layout: { hedgeThickness: 1 } },
    });
    const h = tractorRunawayFeature.setup(game);
    h.runaway.update = () => [{ type: 'chase', girl: 'amy' }];
    tractorRunawayFeature.update(h, frame());
    expect(amy.paceBoost).toBe(2.4);
    expect(h.job.girl).toBe(amy);
    expect(said(amy)).toEqual(['tractorRunaway']);
    h.runaway.update = () => [];
    amy.root.position.copy(at(9));
    tractorRunawayFeature.update(h, frame());
    expect(quad.handSetting).toBe(0);
    expect(quad.engine.stopKnob).toHaveBeenCalled();
    expect(said(amy)).toContain('tractorRunawayStopped');
    expect(h.job).toBeNull();
    expect(amy.paceBoost).toBe(1);
  });
});

describe('the hay ride (updateHayRide)', () => {
  const trailer = () => ({
    hitched: false, tractor: null, model: { position: at(0) }, motion: { speed: 0, omega: 0, jolt: 0 }, events: [],
    update: vi.fn(), freeSlot: () => ({ side: 1 }),
  });
  const game = (t, girls, hayLater = []) => standInGame(hayRideFeature, {
    bigs: fleet(), companions: girls, handleLoadEvents: vi.fn(), hayLater, loadCtx: {}, noteFolded: vi.fn(), seed: 1, tipTrailer: null,
    trailer: t, updateTrailerLoad: vi.fn(), weighBaleTrailer: vi.fn(),
  });

  it('says a line left for later once its moment comes, and not before', () => {
    const [amy] = pair();
    const g = game(trailer(), [amy], [{ left: 0.25, girl: amy, key: 'utvMiddleLose' }]);
    const h = hayRideFeature.setup(g);
    hayRideFeature.update(h, frame(0.1));
    expect(said(amy)).toEqual([]);
    hayRideFeature.update(h, frame(0.2));
    expect(said(amy)).toEqual(['utvMiddleLose']);
    expect(g.hayLater).toEqual([]);
  });

  it('has a bump throw them both about and the one it names shriek', () => {
    const [amy, jess] = pair({ hayFlail: vi.fn() }, { hayFlail: vi.fn() });
    const t = trailer();
    const g = game(t, [amy, jess]);
    const h = hayRideFeature.setup(g);
    h.ride.update = () => [{ type: 'bump', girl: 'jess' }];
    hayRideFeature.update(h, frame());
    expect(amy.hayFlail).toHaveBeenCalled();
    expect(jess.hayFlail).toHaveBeenCalled();
    expect(said(jess)).toEqual(['hayBump']);
    expect(t.update).toHaveBeenCalled();
    expect(hayRideFeature.tuning(h)[0].name).toBe('Hay ride');
  });
});

describe('up on the wheel arch (updateMudguard)', () => {
  it('lets a bored girl down and takes her off the ride, and is kept as game.mudguard for the wheel', () => {
    const mount = { model: { position: at(0) }, update: vi.fn(), freeSlot: () => ({ side: 1 }) };
    const tractor = { id: 'hartley', quad: { engine: { isRunning: true }, speed: 0 } };
    const [amy] = pair();
    const h = mudguardFeature.setup(standInGame(mudguardFeature, {
      bigs: fleet({ kind: 'tractor', unit: tractor, mount }), companions: [amy], requests: { openFor: () => null }, seed: 1, trailer: { tractor: null },
    }));
    expect(mudguardFeature.field).toBe('mudguard');
    const dismiss = vi.spyOn(h.ride, 'dismiss');
    h.ask('amy');
    h.ride.update = () => [{ type: 'leave', girl: 'amy', bored: true }];
    mudguardFeature.update(h, frame(0.1, tractor));
    expect(mount.update).toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith('amy');
    expect(amy.leaveTrailer).toHaveBeenCalled();
  });
});

const belts = () => ({ seats: { driver: {}, mid: {}, left: {} }, toggle: vi.fn(), update: vi.fn(() => false) });
const player = (x = 0) => ({ isRiding: false, position: at(x), benchSeat: null });

describe('a UTV (updateUtv)', () => {
  const utv = () => {
    const quad = {
      position: at(0), speed: 0, isTipped: false, model: new THREE.Object3D(), engine: { isRunning: false, ignitionOn: false, dieselSoak: 0 }, belts: belts(),
    };
    return {
      kind: 'utv',
      unit: { id: 'utv', quad },
      mount: { bedBusy: false, slots: {}, update: vi.fn() },
      bed: { sliding: false, tip: 0, gate: 0, toggle: vi.fn(() => 'Bed up'), update: vi.fn() },
      ride: { update: vi.fn(() => []), clear: vi.fn(), dismiss: vi.fn() },
      cargo: { items: [], tipOut: vi.fn(), update: vi.fn() },
    };
  };
  const setUp = (b, girls = []) => {
    const toast = vi.fn();
    const note = vi.fn();
    const h = utvFeature.setup(standInGame(utvFeature, {
      achievements: { note }, audioHub: { beltBing: vi.fn() }, bigs: fleet(b), companions: girls, handsFull: false, hayLater: [], hud: { toast },
      player: player(2), seatMoveHost: { youreIn: () => false }, updateLooseBed: vi.fn(),
    }));
    return { h, toast, note };
  };

  it('tips the bed with T from beside it, and says so', () => {
    const b = utv();
    const { h, toast, note } = setUp(b);
    utvFeature.update(h, frame(0.1, null, keys('KeyT')));
    expect(b.bed.toggle).toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Bed up', 2);
    expect(note).toHaveBeenCalledWith('tipped');
  });

  it('has the nearest girl say there is petrol in the diesel, once until it is put right', () => {
    const b = utv();
    Object.assign(b.unit.quad.engine, { isRunning: true, dieselSoak: 0.5 });
    const [amy, jess] = pair({ x: 5 }, { x: 15 });
    const { h } = setUp(b, [amy, jess]);
    utvFeature.update(h, frame());
    utvFeature.update(h, frame());
    expect(said(amy)).toEqual(['utvPetrol']);
    expect(said(jess)).toEqual([]);
  });
});

describe('a Tor, a Crag or a car (updateCab)', () => {
  const cab = (spec = {}) => ({
    kind: 'tor',
    unit: {
      id: 'tor', spec,
      quad: {
        position: at(0), speed: 0, isTipped: false, kicked: false, crank: null, crankHole: null, tailgate: { toggle: vi.fn(() => 'Tailgate down') },
        engine: { isRunning: false, ignitionOn: false }, belts: belts(), tipHold: { left: 0.5 }, seatTips: { left: 0 },
      },
    },
    mount: { slots: {}, rearSlots: [{ name: 'left', side: 1, rear: true }], update: vi.fn(), standPoint: () => ({ position: at(0) }), doorOf: () => 'left' },
    ride: { update: vi.fn(() => []), dismiss: vi.fn() },
    cargo: null,
  });
  const setUp = (l, girls = []) => cabFeature.setup(standInGame(cabFeature, {
    audioHub: { beltBing: vi.fn() }, bigs: fleet(l), companions: girls, firstFrameDone: false, handsFull: false, hayLater: [], hud: { toast: vi.fn() },
    player: player(30), rearAccess: { tipSpeed: 4 }, seatMoveHost: { youreIn: () => false }, updateLooseBed: vi.fn(),
  }));

  it('has the nearest girl remark on the starting handle kicking back', () => {
    const l = cab();
    l.unit.quad.kicked = true;
    const [amy, jess] = pair({ x: 3 }, { x: 8 });
    cabFeature.update(setUp(l, [amy, jess]), frame());
    expect(said(amy)).toEqual(['torKick']);
    expect(l.unit.quad.kicked).toBe(false);
  });

  it('tips a back seat forward while its door is held, and lets it back as the hold runs out', () => {
    const l = cab();
    const h = setUp(l);
    cabFeature.update(h, frame(0.1));
    expect(l.unit.quad.seatTips.left).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) cabFeature.update(h, frame(0.1));
    expect(l.unit.quad.tipHold.left).toBe(0);
    expect(l.unit.quad.seatTips.left).toBe(0);
  });
});

describe('the tipping trailer (updateTipTrailer)', () => {
  it('weighs on whatever pulls it, lets go of one it has left, and is kept as game.tipRide for the wheel', () => {
    const red = { tow: { driveFactor: 1, brakeFactor: 1 } };
    const t = {
      hitched: true, puller: red, model: { position: at(0) }, motion: { speed: 0, jolt: 0 }, bed: { sliding: false, want: 0 }, girlCount: 2, cargo: [1, 2],
      wood: { count: 0 }, update: vi.fn(), toggleTip: vi.fn(), freeSlot: () => null,
    };
    const h = tipTrailerFeature.setup(standInGame(tipTrailerFeature, {
      achievements: { note: vi.fn() }, companions: [], farmJobs: { updateMuck: vi.fn() }, handsFull: false, hud: { toast: vi.fn() },
      muck: { load: 0, empty: true }, muckParams: { towWeight: 1, spreadTipTo: 0.3 }, noteFolded: vi.fn(), player: player(20), seed: 1, tipTrailer: t,
      towParams: DEFAULT_TOW_PARAMS, woodLoadParams: DEFAULT_WOOD_LOAD_PARAMS,
    }));
    expect(tipTrailerFeature.field).toBe('tipRide');
    expect(typeof h.ask).toBe('function');
    tipTrailerFeature.update(h, frame());
    expect(red.tow.driveFactor).toBeLessThan(1);
    t.puller = null;
    tipTrailerFeature.update(h, frame());
    expect(red.tow).toEqual({ driveFactor: 1, brakeFactor: 1 });
  });
});

describe('a go on the big vehicles (updateTractorGo)', () => {
  it('has the driver say she is off, the other watch a moment later, and runs only while the girls act on their own', () => {
    const tractor = { id: 'hartley', quad: { position: at(0), shifter: { hops: 0, crunches: 0 } } };
    const [amy, jess] = pair({ crankEvents: [] }, { state: 'driving', crankEvents: [], drive: { phase: 'drive', stalls: 0 } });
    jess.quad = tractor.quad;
    const hayLater = [];
    const game = standInGame(tractorGoFeature, {
      bigs: fleet({ kind: 'tractor', unit: tractor }), companions: [amy, jess], handleGoEvent: vi.fn(), hayLater,
      tractorGo: { update: () => [], random: () => 1, p: { joinChance: 0 } }, tractorGoContext: () => ({}), tractorSeen: {},
    });
    const h = tractorGoFeature.setup(game);
    expect(tractorGoFeature.when(game, frame())).toBe(true);
    expect(tractorGoFeature.when(game, frame(0.1, null, keys(), false))).toBe(false);
    tractorGoFeature.update(h, frame());
    expect(said(jess)).toEqual(['tractorGoSetOff']);
    expect(hayLater).toEqual([{ left: 4, girl: amy, key: 'tractorGoWatch' }]);
    jess.fsm.is = (...s) => s.includes('idle');
    tractorGoFeature.update(h, frame());
    expect(said(jess)).toEqual(['tractorGoSetOff', 'tractorGoDone']);
  });
});
