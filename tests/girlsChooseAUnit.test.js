import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { Game } from '../src/game.ts';
import { HARTLEY_SPEC, TOR_SPEC } from '../src/vehicle/quadSpecs.ts';
import { unitIdFor, whichOfTwo } from '../src/vehicle/unitIds.ts';
import { BigFleet } from '../src/vehicle/bigFleet.ts';
import { mudguardFeature } from '../src/npc/mudguardFeature.ts';
import { tractorWheelOption } from '../src/interaction/girlWheel.ts';
import { TractorGo, DEFAULT_TRACTORGO_PARAMS } from '../src/npc/tractorGo.ts';
import { CarsHost } from '../src/npc/carsHost.ts';
import { QuadOpinion } from '../src/npc/quadOpinion.ts';
import { captureGirls, restoreGirls } from '../src/farm/farmState.ts';
import { CompanionVoice } from '../src/npc/companionVoice.ts';
import { Chatter } from '../src/npc/chatter.ts';
import { AMY_WHICH_LINES, JESS_WHICH_LINES } from '../src/npc/whichLines.ts';
import { VOICE_LINES } from '../src/npc/voiceLines.ts';
import { JESS_LINES } from '../src/npc/jessLines.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

// The girls choose between two of one model (#1342): a stand-in game (game.ts is never built in a test) with two tractors and two Tors as
// `bigs` entries, run through the game's own code (Game.prototype), and the girls' opinions and lines about two the same.

function unitFor(spec, n, x) {
  const quad = { rider: null, driver: null, passenger: null, speed: 0, position: new THREE.Vector3(x, 0, 0), engine: { isRunning: false } };
  const unit = { id: unitIdFor(spec.id, n), model: spec.id, spec, quad };
  quad.unit = unit;
  return unit;
}

const seats = () => ({ slots: { left: {}, mid: null }, freeSlot: () => ({}), update() {}, model: { position: new THREE.Vector3() } });
const ride = () => ({ ask: vi.fn(), dismiss: vi.fn(), p: { stopSpeed: 0.5 } });

function girl(id, x = 0) {
  return {
    character: { id },
    quad: null,
    onHayRide: false,
    trailer: null,
    root: { position: new THREE.Vector3(x, 0, 0) },
    fsm: { is: () => false },
    availability: () => ({ free: true }),
    voice: { say: vi.fn(() => 'a line'), whichOf: vi.fn() },
    requestDrive: vi.fn(),
    boardTrailer: vi.fn(() => true),
    interruptible: () => true,
  };
}

function standIn(pick = 0.99) {
  const tractors = [unitFor(HARTLEY_SPEC, 1, 0), unitFor(HARTLEY_SPEC, 2, 100)];
  const tors = [unitFor(TOR_SPEC, 1, 0), unitFor(TOR_SPEC, 2, 100)];
  const jess = girl('jess');
  const h = Object.create(Game.prototype);
  Object.assign(h, {
    units: [...tractors, ...tors],
    bigs: new BigFleet(),
    companions: [jess],
    trailer: { tractor: null },
    tractorGo: new TractorGo({ ...DEFAULT_TRACTORGO_PARAMS, jessAfter: 0 }, () => pick),
    tractorSeen: {},
    cabShelter: { isSulkCab: () => false, drop: vi.fn() },
    mudguard: { dismiss: vi.fn() },
    weather: { rain: 0, warmth: 1 },
  });
  h.carsHost = new CarsHost(h); // the goes the game's own lines hand to (npc/carsHost.ts)
  for (const unit of tractors) h.bigs.push({ kind: 'tractor', spec: HARTLEY_SPEC, unit, mount: seats() });
  for (const unit of tors) h.bigs.push({ kind: 'tor', spec: TOR_SPEC, unit, mount: seats(), ride: ride() });
  return { h, tractors, tors, jess };
}

describe('a go on one of two the same', () => {
  it('offers each tractor and each Tor by its own id, and only the free ones', () => {
    const { h, tractors } = standIn();
    expect(h.tractorGoContext(null).vehicles).toEqual(['hartley', 'hartley-2', 'tor', 'tor-2']);
    tractors[0].quad.speed = 3; // someone is driving the first
    expect(h.tractorGoContext(null).vehicles).toEqual(['hartley-2', 'tor', 'tor-2']);
    expect(h.tractorGoContext(tractors[1]).vehicles).toEqual([]); // you're on one of them
  });

  it('sends her to the one she chose, and leaves the other of that model as it was', () => {
    const { h, tors, jess } = standIn(0.99); // the last free one
    const [offer] = h.tractorGo.offers(h.tractorGoContext(null));
    expect(offer.vehicle).toBe('tor-2');
    h.handleGoEvent(h.tractorGo.take(offer));
    expect(jess.requestDrive).toHaveBeenCalledWith(tors[1].quad);
    expect(jess.requestDrive).not.toHaveBeenCalledWith(tors[0].quad);
    expect(jess.voice.say).toHaveBeenCalledWith('torGoAsk', { force: true });
    expect(h.tractorSeen.jess).toMatchObject({ kind: 'tor', vehicle: 'tor-2' });
    expect(jess.voice.whichOf).toHaveBeenCalledWith('tor-2', ['hartley', 'hartley-2', 'tor', 'tor-2']); // she says which
  });

  it('still takes a kind as the first of it, so everything that asks for "the tractor" gets the farm\'s own', () => {
    const { h, tractors } = standIn();
    expect(h.bigs.unitOf('tractor')).toBe(tractors[0]);
    expect(h.bigs.unitOf('hartley-2')).toBe(tractors[1]);
    expect(h.goFree('hartley-2')).toBe(true);
    tractors[1].quad.speed = 3;
    expect(h.goFree('hartley-2')).toBe(false);
    expect(h.goFree('tractor')).toBe(true);
  });
});

describe('a cab of two the same', () => {
  it('lists each Tor as a cab of its own, and climbs her into the one she picked', () => {
    const { h, tors, jess } = standIn();
    expect(h.cabContext().map((c) => c.id)).toEqual(['tor', 'tor-2']);
    h.handleCabEvent({ type: 'go', girl: 'jess', cab: 'tor-2', reason: 'rain' });
    const second = h.bigs.of(tors[1]);
    expect(jess.boardTrailer).toHaveBeenCalledWith(second.mount, expect.anything());
    expect(second.ride.ask).toHaveBeenCalledWith('jess');
    expect(h.bigs.of(tors[0]).ride.ask).not.toHaveBeenCalled();
  });

  it('knows which one she is sat in, and lets her out of that one', () => {
    const { h, tors, jess } = standIn();
    const second = h.bigs.of(tors[1]);
    Object.assign(jess, { onHayRide: true, trailer: second.mount });
    expect(h.cabShelterContext().girls[0].cab).toBe('tor-2');
    h.leaveRides(jess);
    expect(second.ride.dismiss).toHaveBeenCalledWith('jess');
    expect(h.bigs.of(tors[0]).ride.dismiss).not.toHaveBeenCalled();
  });

  it('puts the mudguard ride on the tractor she is up on, even while you ride the other', () => {
    const { h, tractors, jess } = standIn();
    const second = h.bigs.of(tractors[1]);
    Object.assign(jess, { onHayRide: true, trailer: second.mount });
    let seen = null;
    Object.assign(h, { requests: { openFor: () => null }, seed: 1 });
    const arch = mudguardFeature.setup(h);
    arch.ride.update = (dt, ctx) => ((seen = ctx), []);
    mudguardFeature.update(arch, { dt: 0.1, ridden: tractors[0], input: {}, auto: true });
    expect(seen.girls[0].aboard).toBe(true);
    expect(seen.riding).toBe(false); // you are on the other one
  });

  it('treats a second Tor as a go and a cab, for the work light and the debug panel', () => {
    const { h, tors } = standIn();
    expect(h.goKindOf(tors[1].quad)).toBe('tor');
  });

  it('gives the wheel\'s Tractor slice for the one she is stood by', () => {
    const { h, tractors } = standIn();
    const jess = Object.assign(girl('jess', 95), { fsm: { is: (s) => s === 'idle' }, canDrive: () => true });
    h.companions = [jess];
    tractorWheelOption(h, jess).children.find((o) => o.label === 'Drive it').run();
    expect(jess.requestDrive).toHaveBeenCalledWith(tractors[1].quad);
  });
});

describe('her opinion of each of two the same', () => {
  const girlsWith = (companions) => ({ favour: { scores: {}, ids: [] }, fallingOut: { friction: 0 }, skills: { levels: {}, ids: [] }, romance: { girls: {}, ids: [] }, companions });
  const amy = () => ({ character: { id: 'amy' }, memory: { capture: () => ({}), restore() {} }, opinion: new QuadOpinion('amy') });
  const truth = () => 0.1;

  it('riding one Bruin teaches her nothing about the other', () => {
    const op = new QuadOpinion('amy');
    op.ride(500, 'bruin-2', 'mud');
    expect(op.seconds('bruin-2', 'mud')).toBe(500);
    expect(op.seconds('bruin', 'mud')).toBe(0);
    expect(op.view('bruin', 'mud', 0.1)).toBeNull();
    expect(op.view('bruin-2', 'mud', 0.1)).not.toBeNull();
    expect(op.keenness('bruin', truth, 0.1)).toBe(0);
  });

  it('keeps each one\'s apart overnight', () => {
    const a = amy();
    a.opinion.ride(400, 'bruin', 'hill');
    a.opinion.ride(200, 'bruin-2', 'hill');
    const b = amy();
    restoreGirls(girlsWith([b]), JSON.parse(JSON.stringify(captureGirls(girlsWith([a])))));
    expect(b.opinion.seconds('bruin', 'hill')).toBe(400 * 0.5);
    expect(b.opinion.seconds('bruin-2', 'hill')).toBe(200 * 0.5);
  });

  it('gives an old save\'s opinion of a model to the first of it', () => {
    const b = amy();
    restoreGirls(girlsWith([b]), { opinions: { amy: { bruin: { mud: 300 } } } }); // made before a farm could have two
    expect(b.opinion.seconds('bruin', 'mud')).toBe(150); // the first Bruin's id is the model's own
    expect(b.opinion.seconds('bruin-2', 'mud')).toBe(0);
  });
});

describe('saying which of two she means', () => {
  it('is the old one for the first of a model, the newer one for one after, and nothing with only one', () => {
    const ids = ['bruin', 'bruin-2', 'hartley', 'farm300'];
    expect(whichOfTwo('bruin', ids)).toBe('whichOld');
    expect(whichOfTwo('bruin-2', ids)).toBe('whichNew');
    expect(whichOfTwo('hartley', ids)).toBeNull();
    expect(whichOfTwo('bruin', ['bruin'])).toBeNull();
  });

  it('has lines for each girl in her voice', () => {
    for (const key of ['whichOld', 'whichNew']) {
      expect(VOICE_LINES[key]).toBe(AMY_WHICH_LINES[key]);
      expect(JESS_LINES[key]).toBe(JESS_WHICH_LINES[key]);
      expect(AMY_WHICH_LINES[key].lines.length).toBeGreaterThan(1);
      expect(JESS_WHICH_LINES[key].length).toBeGreaterThan(1);
    }
  });

  function voice() {
    const v = Object.create(CompanionVoice.prototype);
    const said = [];
    Object.assign(v, {
      params: { voice: false, voiceMinGap: 0, chattiness: 1, voiceRaiseMax: 1, voiceRaisePerMetre: 0, voiceVolume: 1 },
      soundParams: {},
      floor: { left: 0 },
      chatter: new Chatter({ ...AMY_WHICH_LINES, rideStart: { lines: ['That is the Bruin.'] } }, { minGap: 0, chattiness: 1, random: luck }),
      head: new THREE.Vector3(),
      listener: new THREE.Vector3(),
      companion: { root: new THREE.Object3D(), params: { height: 1.6 } },
      speech: { stop() {} },
      sounds: { stop() {}, setPosition() {}, say: (line) => (said.push(line), 2) },
      hearing: () => 1,
      caption() {},
    });
    return { v, said };
  }

  it('follows a line about a quad with which one when the farm has two of its model, and not when it has one', () => {
    const { v } = voice();
    v.chatter = new Chatter({ ...AMY_WHICH_LINES, 'quadProud:bruin': { lines: ['The Bruin looks lovely.'] } }, { minGap: 0, chattiness: 1, random: luck });
    v.names = { names: { bruin: 'Smurf', 'bruin-2': 'Bluebell' }, refer: () => ({ nick: null, slip: false }), mentioned() {} };
    v.sayQuad('quadProud', 'bruin-2', { force: true });
    expect(v.whichNext?.key).toBe('whichNew');
    v.names.names = { bruin: 'Smurf', farm300: 'Postie' };
    v.sayQuad('quadProud', 'bruin', { force: true });
    expect(v.whichNext).toBeNull();
  });

  it('says it as soon as the line naming the model ends, and not if she says something else first', () => {
    const { v, said } = voice();
    v.say('rideStart', { force: true });
    expect(v.whichOf('bruin-2', ['bruin', 'bruin-2'])).toBe('whichNew');
    v.update(1.5, { listener: new THREE.Vector3() });
    expect(said).toHaveLength(1); // the first line is still going
    v.update(0.6, { listener: new THREE.Vector3() });
    expect(AMY_WHICH_LINES.whichNew.lines).toContain(said[1]);
    const { v: w, said: other } = voice();
    w.say('rideStart', { force: true });
    w.whichOf('bruin', ['bruin', 'bruin-2']);
    w.say('rideStart', { force: true }); // cut across by something else
    w.update(3, { listener: new THREE.Vector3() });
    expect(other).toHaveLength(2);
  });
});
