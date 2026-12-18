import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import * as wheel from '../src/interaction/girlWheel.ts';
import * as asking from '../src/npc/askingHer.ts';
import * as calling from '../src/npc/callingBack.ts';
import { createRandom } from '../src/core/random.ts';
import { DEFAULT_GOING_HOME_PARAMS, homeVia } from '../src/npc/goingHome.ts';
import { DEFAULT_WAVE_PARAMS } from '../src/npc/playerWave.ts';
import { getTuningGroups } from '../src/core/tuning.ts';

// Talking to the girls, out of game.ts (#1890, the last line: menus): the wheels, asking, recalling and sending them, each on a stand-in game
// of only what it reads. The wheel's options and their order are held here as game.ts built them, so the move changes nothing you see.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as the menus see her: `state` is what her fsm says she is doing. */
function girl(id, { state = 'idle', x = 0, z = 0, free = true, why = 'free', ...more } = {}) {
  return {
    character: { id },
    name: id === 'amy' ? 'Amy' : 'Jess',
    fsm: { name: state, is: (...s) => s.includes(state), data: null },
    root: { position: at(x, z), parent: null, visible: true, getWorldPosition: (v) => v.set(x, 1, z) },
    tmpV: new THREE.Vector3(),
    voice: { say: vi.fn(() => 'a line'), onRequest: vi.fn(), whichOf: vi.fn(), chatter: { speakingUntil: 0, time: 1 } },
    params: { ownMind: true, height: 1.6, needTalkEase: 0.1, needSlightBump: 0.2, askChance: 1, askGoesAnyway: 0.5 },
    needs: { company: 0.5, noticed: vi.fn(), slighted: vi.fn(), met: vi.fn() },
    nap: { asleep: false, wake: vi.fn() },
    quad: null,
    drive: null,
    isSeated: false,
    isResting: false,
    isDozing: false,
    selfEvents: [],
    availability: () => ({ free, why, canRemark: true }),
    others: () => [],
    getActions: () => [],
    interrupt: vi.fn(),
    answerAsked: vi.fn(),
    hold: vi.fn(),
    release: vi.fn(),
    attend: vi.fn(),
    notice: vi.fn(),
    react: vi.fn(() => true),
    leaveTrailer: vi.fn(),
    canDrive: () => true,
    mayRide: () => true,
    takenByOther: () => false,
    ownsQuad: () => false,
    requestStart: vi.fn(),
    requestMount: vi.fn(),
    requestDrive: vi.fn(),
    requestComeHere: vi.fn(),
    requestStop: vi.fn(),
    requestStandBeside: vi.fn(),
    stopDriving: vi.fn(),
    leaveRest: vi.fn(),
    settle: vi.fn(),
    chose: vi.fn(),
    ...more,
  };
}
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const labels = (list) => list.map((o) => (o.children ? `${o.label} [${labels(o.children).join(', ')}]` : o.label));
function quadUnit(id, name, x = 0) {
  const quad = { position: at(x), speed: 0, forwardSpeed: 0, engine: { isRunning: false }, bog: { stuck: false }, seatSlams: [], hasPillion: true };
  const unit = { id, name, quad, spec: { bodyColor: 0xff0000 }, mud: { state: { body: 0.2, wheels: 0.4 } } };
  quad.unit = unit;
  return unit;
}

describe('the girl\'s wheel (interaction/girlWheel.ts)', () => {
  function wheelGame(c, more = {}) {
    const red = quadUnit('red', 'Red quad', 2);
    const blue = quadUnit('blue', 'Blue quad', 5);
    const opt = (label) => ({ label, run: vi.fn() });
    const game = {
      seed: 7,
      companions: [c],
      girlUnits: [red, blue],
      riddenUnit: null,
      player: { position: at(1), yaw: 0, pitch: 0, isRiding: false, seat: null, lookEnabled: true, moveEnabled: true, params: { mountSpeed: 1, interactRange: 3 } },
      hud: { toast: vi.fn(), toggleHelp: vi.fn() },
      menu: { isOpen: false, open: vi.fn(), close: vi.fn() },
      later: { add: vi.fn() },
      farm: { day: 3 },
      talkingTo: null,
      trailer: { tractor: null },
      tipTrailer: { freeSlot: () => null },
      bigs: { of: () => null, unitOf: () => null, cabs: () => [], nearest: () => null, get: () => null },
      pranks: { unconfessed: () => null, confess: vi.fn() },
      favour: { p: { talk: 1, ignored: 1, gloatChance: 0 }, add: vi.fn(), refuseChance: () => 0, standing: () => 0, sulk: vi.fn() },
      requests: { refuseChance: () => 0 },
      lost: { keeping: () => ['leads'] },
      keyBoard: { wheelOptions: () => [opt('Give me the key back')] },
      toolBoard: { wheelOptions: () => [opt('Give me the spanner back')] },
      seatMoveHost: { wheelOptions: () => [opt('You drive')] },
      readyWaiting: { has: () => false },
      watching: { p: { watchRange: 20 } },
      askAlong: { pendingFor: () => ({ key: 'rest', until: 10 }), clock: 0, later: [] },
      remindOfFavour: vi.fn(),
      leaveRides: vi.fn(),
      askForLost: vi.fn(),
      watchableNow: () => ['bumpStart'],
      startWatching: vi.fn(),
      pushStartOption: () => opt('Push start'),
      towSteerOption: () => opt('Steer the towed quad'),
      workLightWheelOptions: () => [opt('Light this')],
      fallingOutWheelOptions: () => [opt('Make up')],
      romanceWheelOptions: () => [opt('Round the back')],
      ...more,
    };
    return { game, red, blue };
  }

  it('offers what it always did, in the same order: her ride, asking along, the rest, the vehicles folded into two slices, then the last three', () => {
    const c = girl('amy', { x: 6 }); // far enough off for "Come here"
    const tractor = quadUnit('tractor', 'Tractor', 9);
    const big = { kind: 'tractor', unit: tractor, mount: { freeSlot: () => ({}) } };
    const { game, red } = wheelGame(c, {
      bigs: { of: () => null, unitOf: (k) => (k === 'tractor' ? tractor : null), cabs: () => [], nearest: () => big, get: () => big },
      tipTrailer: { freeSlot: () => ({}) },
      tractorFree: () => true,
      goFree: () => true,
      askOntoTractor: vi.fn(),
      askIntoTipTrailer: vi.fn(),
    });
    c.getActions = () => [
      { kind: 'follow', label: 'Follow me', run: vi.fn() },
      { kind: 'drive', label: 'Drive the red quad', short: 'Drive it', quad: red.quad, run: vi.fn() },
    ];
    wheel.openCompanionMenu(game, c);
    const [title, options] = game.menu.open.mock.calls[0];
    expect(title).toBe('Ask Amy to');
    expect(labels(options)).toEqual([
      'You drive', 'Sit on the bales with her', 'Not now',
      'Follow me', 'Push start', 'Watch me bump-start it', 'Steer the towed quad',
      'Give me the jump leads back', 'Give me the key back', 'Give me the spanner back', 'Come here', 'I\'ll be a minute',
      'Other vehicles [Tractor [Climb up on the mudguard, Drive it, Start it], Trailer [Get in the trailer]]',
      'Quads [Red quad [Drive it], Blue quad [Not just now]]',
      'Light this', 'Make up', 'Round the back',
    ]);
    expect(options.find((o) => o.label === 'Quads').children[1].children[0]).toMatchObject({ disabled: true, hint: 'not just now' });
    expect(game.player).toMatchObject({ lookEnabled: false, moveEnabled: false });
    expect(game.talkingTo).toBe(c);
    expect(c.needs.noticed).toHaveBeenCalledWith(0.1);
    expect(game.favour.add).toHaveBeenCalledWith('amy', 1);
  });

  it('makes whatever you pick stop what she was on her way to, and she answers it', () => {
    const c = girl('amy', { x: 3 });
    const run = vi.fn();
    c.getActions = () => [{ kind: 'follow', label: 'Follow me', run }];
    const { game } = wheelGame(c);
    wheel.openCompanionMenu(game, c);
    game.menu.open.mock.calls[0][1].find((o) => o.label === 'Follow me').run();
    expect(c.interrupt).toHaveBeenCalled();
    expect(c.answerAsked).toHaveBeenCalled();
    expect(run).toHaveBeenCalled();
    expect(c.voice.onRequest).toHaveBeenCalledWith('follow');
  });

  it('says why when there is nothing to ask her, and wakes her first when she is resting', () => {
    const busy = girl('jess', { free: false, why: 'fetching the can' });
    const { game } = wheelGame(busy, { lost: { keeping: () => [] }, keyBoard: { wheelOptions: () => [] }, toolBoard: { wheelOptions: () => [] } });
    wheel.openCompanionMenu(game, busy);
    expect(game.hud.toast).toHaveBeenCalledWith('Jess is fetching the can');
    const resting = girl('amy', { isResting: true, isDozing: true, leaveRest: vi.fn(() => true), wakeUp: vi.fn() });
    wheel.openCompanionMenu(wheelGame(resting).game, resting);
    expect(resting.wakeUp).toHaveBeenCalledWith('gentle');
    expect(resting.selfEvents).toEqual([]); // dozing: her own line, not the "hang on"
  });

  it('gives a refused ask to her friend, who may gloat', () => {
    const c = girl('amy');
    const friend = girl('jess');
    const take = { kind: 'drive', run: vi.fn() };
    friend.getActions = () => [take];
    c.others = () => [friend];
    const { game } = wheelGame(c, { favour: { p: { gloatChance: 1 }, refuseChance: () => 1, add: vi.fn() } });
    game.companions = [c, friend];
    const action = { kind: 'drive', run: vi.fn() };
    wheel.askHer(game, c, action);
    expect(said(c)).toEqual(['refuseRequest']);
    expect(action.run).not.toHaveBeenCalled();
    game.later.add.mock.calls[0][1]();
    expect(take.run).toHaveBeenCalled();
    expect(said(friend)).toEqual(['gloatTakeOver']);
  });

  it('opens your own wheel when you look at nobody, and the ride\'s wheel on her back', () => {
    const { game } = wheelGame(girl('amy'), { mindsHost: { callThem: vi.fn() } });
    wheel.openYourWheel(game);
    expect(labels(game.menu.open.mock.calls[0][1])).toEqual(['Call them', 'A race']);
    game.menu.open.mock.calls[0][1][0].run();
    expect(game.mindsHost.callThem).toHaveBeenCalled();
    const drive = { phase: 'cruise', done: false, cruiseScale: 1, pullUp: vi.fn(), setCruiseScale: vi.fn(), resume: vi.fn(), coachable: () => ['chokeOff'] };
    const c = girl('jess', { state: 'driving', drive });
    const back = wheelGame(c, { boardUnit: { quad: { hasBench: false } }, herAtTheFront: () => c, herOn: () => null, coachHer: vi.fn() }).game;
    wheel.openPassengerMenu(back);
    expect(labels(back.menu.open.mock.calls[0][1])).toEqual(['Let me off', 'Stop here', 'Slow down a bit', 'Go a bit faster', 'Let me drive', 'Coach her [Choke off now]']);
    back.menu.open.mock.calls[0][1][0].run();
    expect(back.passengerPlan).toBe('off');
    expect(drive.pullUp).toHaveBeenCalled();
    // On a tow or bogged she isn't driving herself (towSteer.ts, strandedWait.ts): the wheel opens and E gets you off (#1891).
    const towed = girl('amy', { state: 'driving', drive: { phase: 'tow', done: false, isMoment: () => false, coachable: () => [] } });
    const onTow = wheelGame(towed, { boardUnit: { quad: { hasBench: false } }, herAtTheFront: () => towed, herOn: () => null, coachHer: vi.fn() }).game;
    wheel.openPassengerMenu(onTow);
    expect(labels(onTow.menu.open.mock.calls[0][1])[0]).toBe('I\'ll get off here');
  });

  it('closes the wheel and lets you look about; Enter is held back by the day\'s end; you turn to look at her', () => {
    const c = girl('amy', { x: 0, z: -5 });
    const { game } = wheelGame(c, { dayRecap: { active: false }, dayFade: { active: true } });
    game.menu.isOpen = true;
    game.player.lookEnabled = false;
    wheel.closeMenu(game);
    expect(game.menu.close).toHaveBeenCalled();
    expect(game.player.lookEnabled).toBe(true);
    expect(wheel.talkPressed(game, { wasPressed: () => true })).toBe(false);
    game.player.position.set(0, 0, 0);
    wheel.lookAtHer(game, c);
    expect(game.player.yaw).toBeCloseTo(0);
  });
});

describe('asking her (npc/askingHer.ts)', () => {
  it('says why she can\'t be asked, and whether she can', () => {
    expect(asking.busyWhy(girl('amy', { why: 'on the phone' }))).toBe('she\'s on the phone');
    expect(asking.busyWhy(girl('amy'))).toBe('she\'s busy');
    expect(asking.askable(girl('amy', { state: 'walking' }), ['idle', 'walking'])).toBe(true);
    expect(asking.askable(girl('amy', { state: 'seated' }), ['idle'])).toBe(false);
  });

  it('registers the waving tuning, and a girl close by waves back', () => {
    const game = {};
    asking.setUpWaving(game);
    expect(game.waveParams).toEqual(DEFAULT_WAVE_PARAMS);
    expect(getTuningGroups().some((g) => g.name === 'Waving' && g.params === game.waveParams)).toBe(true);
    const c = girl('amy', { x: 3 });
    Object.assign(game, { companions: [c], player: { position: at(0), isRiding: false }, riddenUnit: null, scene: null });
    expect(asking.waveAtGirls(game, { force: true })).toEqual([{ id: 'amy', kind: 'waveBack' }]);
    expect(c.react).toHaveBeenCalledWith('wave', expect.objectContaining({ force: true }));
  });

  it('"I\'ll be a minute": she starts a quad and sits on its back, or says she can\'t', () => {
    const q = { engine: { isRunning: true } };
    const c = girl('jess');
    const game = { hud: { toast: vi.fn() }, readyWaiting: { begin: vi.fn(), drop: vi.fn() }, readyQuads: new Map(), readyQuadFor: () => q, closeMenu: vi.fn() };
    expect(asking.askToWait(game, c)).toBe(true);
    expect(game.readyQuads.get('jess')).toBe(q);
    expect(c.requestMount).toHaveBeenCalledWith(q);
    expect(c.seatedByChoice).toBe(false);
    const seated = girl('amy', { state: 'seated' });
    expect(asking.askToWait(game, seated)).toBe(false);
    expect(game.hud.toast).toHaveBeenCalledWith('Amy can\'t just now');
  });

  it('a go on the tractor: Amy says no until her day, Jess goes', () => {
    const tractor = quadUnit('tractor', 'Tractor');
    const game = {
      units: [tractor],
      bigs: { get: () => ({ kind: 'tractor', spec: {} }), unitOf: () => tractor },
      tractorGo: { ask: (id) => (id === 'amy' ? 'refuse' : 'go') },
      goFree: () => true,
      startGo: vi.fn(),
    };
    const amy = girl('amy');
    asking.askDriveVehicle(game, amy, 'tractor');
    expect(said(amy)).toEqual(['tractorRefuse']);
    const jess = girl('jess');
    asking.askDriveVehicle(game, jess, 'tractor');
    expect(game.startGo).toHaveBeenCalledWith(jess, 'tractor');
    expect(said(jess)).toEqual(['tractorGoAsk']);
    expect(jess.voice.whichOf).toHaveBeenCalledWith('tractor', ['tractor']);
    expect(asking.canAskStart(game, jess, 'tractor')).toBe(true);
  });

  it('she asks you along, waits, and goes with you on a yes', () => {
    const c = girl('amy');
    const take = vi.fn();
    const game = {
      companions: [c], player: { position: at(2) }, hud: { toast: vi.fn() }, menu: { isOpen: false }, tryst: null, recalling: null,
      fallingOut: { active: false }, favour: { standing: () => 0, add: vi.fn(), sulk: vi.fn() }, askGo: {},
      askAlong: {
        p: { lapseAfter: 30 }, clock: 4, later: [], shouldAsk: () => true, ask: (girl, key) => ({ girl, key }),
        answer: () => ({ type: 'yes' }), pendingFor: () => ({ key: 'rest', until: 10 }),
      },
      startAsked: vi.fn(),
    };
    expect(asking.askBeforeGoing(game, c, { key: 'rest', take }, false)).toBe(true);
    expect(said(c)).toEqual(['askRest']);
    expect(c.hold).toHaveBeenCalledWith('askAlong', 'asking you along');
    expect(game.hud.toast).toHaveBeenCalledWith('Amy is asking you along: talk to her', 3);
    expect(asking.askAlongState(game, 'amy')).toBe('asking you: sit on the bales with her (6 s left)');
    const go = game.askGo.amy;
    expect(go).toMatchObject({ key: 'rest', together: take, alone: take });
    asking.answerAsk(game, c, true);
    expect(said(c)).toEqual(['askRest', 'askYes']);
    expect(game.startAsked).toHaveBeenCalledWith(c, go, take);
    expect(game.askGo).toEqual({});
  });

  it('your asking: why not now, and what is asked of the race when it can be', () => {
    const red = quadUnit('red', 'Red quad');
    const blue = quadUnit('blue', 'Blue quad');
    const contest = () => ({ active: false, forced: false, p: { nearStart: 10 } });
    const amy = girl('amy');
    const jess = girl('jess');
    const game = {
      companions: [amy, jess], girlUnits: [red, blue], riddenUnit: null, hud: { toast: vi.fn() }, recalling: null, fallingOut: { active: false },
      race: contest(), drag: contest(), hillClimb: contest(), coneCourse: contest(), pitClimb: null, climbGates: [{ x: 0, z: 0 }], coneGates: [{ x: 50, z: 0 }],
      ownership: { claims: {} }, asking: null, lastAsk: 'before', herOn: () => null, dragYou: () => ({ near: false }), raceYou: () => ({ riding: true }),
    };
    expect(asking.askedGirls(game, true)).toEqual([{ id: 'amy', name: 'Amy', free: true, why: 'free' }, { id: 'jess', name: 'Jess', free: true, why: 'free' }]);
    expect(asking.askedOptions(game, red, true)).toEqual({ amy: ['blue'], jess: ['blue'] });
    expect(asking.askNear(game, red)).toEqual({ climb: true, pit: false, cones: false, drag: false });
    game.recalling = {};
    asking.askGirls(game, 'race');
    expect(game.hud.toast).toHaveBeenCalledWith('Not now: the bell has been rung and they are coming back', 2.5);
    expect(asking.askNow(game, 'race')[0]).toBe('the bell has been rung and they are coming back');
    game.recalling = null;
    asking.askGirls(game, 'race');
    expect(game.race.forced).toBe(true);
    expect(game.asking).toEqual({ kind: 'race', age: 0, tried: 0 });
    expect(game.lastAsk).toBeNull();
  });

  it('sends a girl to drive, to the ramp, or to a cab', () => {
    const q = {};
    const resting = girl('amy', { state: 'resting', leaveRest: vi.fn((then) => then()) });
    asking.sendToDrive(resting, q, { race: 1 });
    expect(resting.requestDrive).toHaveBeenCalledWith(q, { race: 1 });
    const red = quadUnit('red', 'Red quad', 4);
    const jess = girl('jess', { jumpPlan: () => ({ ramp: 1 }) });
    const later = { add: vi.fn() };
    expect(asking.sendToRamp({ girlUnits: [red], later, freeToTake: () => true }, jess, 'rampGo')).toBe(true);
    later.add.mock.calls[0][1]();
    expect(jess.requestDrive).toHaveBeenCalledWith(red.quad, { jump: { ramp: 1 } });
    const cab = { cabShelter: { force: () => ({ type: 'go' }) }, cabShelterContext: () => ({}), handleCabEvent: vi.fn() };
    expect(asking.sendToCab(cab, 'amy')).toBe(true);
    expect(cab.handleCabEvent).toHaveBeenCalledWith({ type: 'go' });
  });

  it('tells the favours where everyone is', () => {
    const red = quadUnit('red', 'Red quad', 4);
    const c = girl('amy', { voice: { favourite: 'red' } });
    const game = {
      companions: [c], girlUnits: [red], player: { position: at(1), isRiding: false },
      petrolCan: { held: false, model: { getWorldPosition: (v) => v.set(1, 2, 3) } }, bales: [], world: { props: {}, cattleGrid: null },
      bigs: { unitOf: () => null, of: () => null },
    };
    const ctx = asking.requestContext(game, red);
    expect(ctx.you).toEqual({ x: 1, z: 0, onFoot: true });
    expect(ctx.quads[0]).toMatchObject({ id: 'red', muddy: 0.4, ridden: true, pillion: null });
    expect(ctx.can).toEqual({ x: 1, y: 2, z: 3, held: false });
    expect(ctx.tractor).toEqual({ exists: false, running: false, mudguard: null });
  });
});

describe('calling them back and sending them home (npc/callingBack.ts)', () => {
  function recallGame(girls) {
    const stand = () => ({ stand: vi.fn() });
    return {
      seed: 11,
      companions: girls,
      world: { layout: { barn: { x: 0, z: 0, halfX: 5, halfZ: 8, yaw: 0 } }, heightAt: () => 0 },
      fallingOut: { active: false },
      recalling: null,
      race: stand(), drag: stand(), hillClimb: stand(), pitClimb: null, coneCourse: stand(), convoy: stand(),
      hud: { toast: vi.fn() },
      bell: { ring: vi.fn() },
      achievements: { note: vi.fn() },
    };
  }

  it('the bell calls them to the barn doors and ends what they were in; rung again, it gives them longer', () => {
    const amy = girl('amy', { x: 40 });
    const jess = girl('jess', { x: 40 });
    const game = recallGame([amy, jess]);
    calling.ringBell(game);
    expect(game.bell.ring).toHaveBeenCalled();
    expect(game.achievements.note).toHaveBeenCalledWith('bell');
    expect(game.race.stand).toHaveBeenCalled();
    expect(game.recalling.spots).toHaveLength(2);
    expect(game.hud.toast).toHaveBeenCalledWith('Girls: stop what you are doing and come to the barn');
    game.recalling.left = 5;
    game.recalling.said = true;
    calling.ringBell(game);
    expect(game.recalling.left).toBe(120);
    expect(said(amy).concat(said(jess))).toEqual(['bellAgain']);
    expect(calling.recallArrived(amy, { point: at(40) })).toBe(true);
    calling.settleGirl(game, amy);
    expect(amy.settle).toHaveBeenCalled();
  });

  it('puts up the bell with its prompt, and turns the girls\' own minds off and on', () => {
    const RAPIER = { ColliderDesc: { cuboid: () => ({ setTranslation: () => ({}) }) } };
    const physics = { createCollider: vi.fn() };
    const game = { scene: new THREE.Scene(), physics, RAPIER, world: { heightAt: () => 0 }, audioHub: null, recalling: null, interaction: { add: vi.fn() }, ringBell: vi.fn() };
    const bell = calling.setUpBell(game, { x: 1, z: 2, yaw: 0 });
    const thing = game.interaction.add.mock.calls[0][0];
    expect(thing.target).toBe(bell.proxy);
    expect(thing.prompt()).toBe('Ring the bell to call the girls back');
    thing.interact();
    expect(game.ringBell).toHaveBeenCalled();
    const c = girl('amy');
    const g = { girlsAuto: true, companions: [c] };
    calling.setGirlsAuto(g, false);
    expect(g.girlsAuto).toBe(false);
    expect(c.params.ownMind).toBe(false);
  });

  it('tells them what they notice, and builds what they can see', () => {
    const c = girl('amy', { x: 2 });
    const red = quadUnit('red', 'Red quad', 6);
    red.quad.forwardSpeed = 3;
    red.engine = { events: [], rpm: 900, isRunning: true, throttle: 0, params: { idleRpmWarm: 900, maxRpm: 6000 } };
    calling.notice({ companions: [c] }, 'bang', { x: 1, y: 2, z: 3 }, { key: 'k' });
    expect(c.notice).toHaveBeenCalledWith({ kind: 'bang', key: 'k', x: 1, y: 2, z: 3, strength: 1 });
    const game = { companions: [c], units: [red], camera: { position: at(0) }, weather: { rain: 0.3 } };
    calling.watchNotices(game, 0.1);
    expect(game.attentionWorld.people.map((p) => p.key)).toEqual(['you', 'amy']);
    expect(game.attentionWorld.vehicles).toEqual([{ key: 'red', x: 6, y: 0.8, z: 0, speed: 3 }]);
    expect(game.attentionWorld.engines).toEqual([{ x: 6, z: 0 }]);
    expect(game.attentionWorld.rain).toBe(0.3);
  });

  it('sends each girl home in her own car, by the way main dealt for this seed, and hides her once gone', () => {
    const amy = girl('amy');
    const jess = girl('jess');
    const finch = quadUnit('finch', 'Finch');
    finch.quad.placeAt = vi.fn();
    finch.quad.engine.setIgnition = vi.fn();
    finch.quad.model = { visible: true };
    const griffin = quadUnit('griffin', 'Griffin');
    griffin.quad.placeAt = vi.fn();
    const layout = { cars: { finch: { x: 1, z: 2 }, griffin: { x: 4, z: 2 } } };
    const entries = { finch: { unit: finch, spec: { owner: 'amy' } }, griffin: { unit: griffin, spec: { owner: 'jess' } } };
    const girls = {};
    const game = {
      seed: 1234, companions: [amy, jess], units: [finch, griffin], riddenUnit: null, world: { layout }, drivingTest: { away: false }, arrivalDeal: { lift: [] },
      goingHome: {
        p: DEFAULT_GOING_HOME_PARAMS, girls,
        begin: (list) => list.map((g) => ((girls[g.id] = { state: 'going', how: g.how }), { girl: g.id, how: g.how })),
        gone: vi.fn(),
      },
      bigs: { first: (k) => entries[k], unitOf: (k) => entries[k]?.unit, mountOf: () => null, rideOf: () => ({ dismiss: vi.fn() }) },
      trafficHost: { gate: () => ({ set: vi.fn() }) },
      homeKinds: {}, homeVia: {},
      goFree: () => true, boardCab: () => true, driveHome: vi.fn(),
    };
    expect(calling.sendGirlsHome(game)).toBe(true);
    // As game.ts dealt it: one stream of the seed, a roll for each driving girl in turn.
    const deal = createRandom(1234 ^ 0xb4c1a);
    expect(game.homeVia).toEqual({ amy: homeVia(layout, 'amy', deal(), DEFAULT_GOING_HOME_PARAMS), jess: homeVia(layout, 'jess', deal(), DEFAULT_GOING_HOME_PARAMS) });
    expect(game.homeKinds).toEqual({ amy: 'finch', jess: 'griffin' });
    expect(finch.quad.placeAt).toHaveBeenCalledWith(1, 3, Math.PI / 4);
    expect(game.driveHome).toHaveBeenCalledWith(amy);
    expect(said(amy)).toEqual(['carHome']);
    calling.girlGone(game, 'amy');
    expect(finch.quad.engine.setIgnition).toHaveBeenCalledWith(false);
    expect(finch.quad.model.visible).toBe(false);
    expect(amy.root.visible).toBe(false);
    expect(game.goingHome.gone).toHaveBeenCalledWith('amy');
  });
});
