import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { standInGame } from './helpers/standInGame.js';
import { chances } from '../src/core/random.ts';
import { wearLedgerFeature } from '../src/npc/wearLedgerFeature.ts';
import { bodgeWatchFeature } from '../src/npc/bodgeWatchFeature.ts';
import { carbDripFeature } from '../src/vehicle/carbDripFeature.ts';
import { quirksFeature } from '../src/vehicle/quirksFeature.ts';
import { stickyStarterFeature } from '../src/vehicle/stickyStarterFeature.ts';
import { handbrakeFeature } from '../src/vehicle/handbrakeFeature.ts';
import { TrickLearner, DEFAULT_STICKY_PARAMS } from '../src/vehicle/stickyStarter.ts';
import { CarbDrip } from '../src/vehicle/carbDrip.ts';

// The faults and wear as features on the list (#1890), each on a stand-in game that holds it to its needs. The 4WD habit, the coolant leak and
// the body wear have theirs in tests/girlLowRange.test.js, tests/coolantPatch.test.js and tests/bodyWearHost.test.js.

const at = (x, z = 0) => new THREE.Vector3(x, 0, z);
/** A girl as these features see her: `state` is what her fsm says she is doing. */
const girl = (id, { state = 'idle', quad = null, x = 0, ...more } = {}) => ({
  character: { id },
  fsm: { is: (...s) => s.includes(state) },
  quad,
  root: { position: at(x) },
  availability: () => ({ canRemark: true }),
  params: { bodgeKeen: 1 },
  voice: { say: vi.fn() },
  startEvents: [],
  ...more,
});
const said = (c) => c.voice.say.mock.calls.map((call) => call[0]);
const frame = (dt = 0.1, ridden = null) => ({ dt, ridden, input: {}, auto: true });

describe('who wore it out (updateWearLedger)', () => {
  it('puts you at the controls of the quad you ride, a girl at hers, and blames whoever left one running', () => {
    const red = { id: 'red', quad: {}, engine: { wear: 0.2, isRunning: true } };
    const blue = { id: 'blue', quad: {}, engine: { wear: 0.1, isRunning: true } };
    const amy = girl('amy', { state: 'driving', quad: blue.quad });
    const h = wearLedgerFeature.setup(standInGame(wearLedgerFeature, { girlUnits: [red, blue], companions: [amy], riddenUnit: red }));
    wearLedgerFeature.update(h, frame());
    expect([...h.drivers.values()]).toEqual(['you', 'amy']);
    expect(h.drivers.get(red)).toBe('you');
    expect(wearLedgerFeature.tuning(h).map((t) => t.name)).toEqual(['Who wore it out', 'Left running']);
  });
});

describe('a plastic held with cable ties (updateBodges)', () => {
  it('draws every quad\'s plastics and has a keen girl who comes up to a tied one say so', () => {
    const sync = vi.fn();
    const tied = { id: 'red', quad: { syncPlastics: sync, faults: { kept: { tied: true } }, position: at(1) } };
    const amy = girl('amy');
    const h = bodgeWatchFeature.setup(standInGame(bodgeWatchFeature, { units: [tied], companions: [amy], girlRide: () => null }));
    vi.spyOn(Math, 'random').mockReturnValue(0);
    bodgeWatchFeature.update(h, frame());
    vi.restoreAllMocks();
    expect(sync).toHaveBeenCalled();
    expect(said(amy)).toEqual(['bodgeSeen']);
  });
});

describe('a dripping carb (updateCarbDrip)', () => {
  it('leaves a patch under a parked quad with the tap on, and loses its petrol', () => {
    const drip = new CarbDrip(['red'], () => 0);
    drip.state.get('red').stuck = true;
    const unit = { id: 'red', engine: { isRunning: false, fouling: 0 }, quad: { position: at(3), fuel: { tap: 'on', litres: 5 } } };
    const scene = { add: vi.fn() };
    const learn = vi.fn();
    const h = carbDripFeature.setup(standInGame(carbDripFeature, {
      units: [unit], companions: [], carbDrip: drip, player: { position: at(4) }, discoveries: { learn }, scene, world: { heightAt: () => 1 },
    }));
    for (let i = 0; i < 50; i++) carbDripFeature.update(h, frame(1));
    expect(unit.quad.fuel.litres).toBeLessThan(5);
    expect(scene.add).toHaveBeenCalledTimes(1);
    expect(h.patches.get('red').visible).toBe(true);
    expect(carbDripFeature.tuning(h)[0].params).toBe(drip.p);
  });
});

describe('the seat in the weather (updateQuirks)', () => {
  it('says so once when you get on a frosted seat, not every frame', () => {
    const quad = { position: at(0), seatFrost: 0.8, quirks: { seatStep: vi.fn(), sitOn: () => false }, iceCable: { update: vi.fn() } };
    const unit = { quad, engine: { isRunning: false, temperature: 0 } };
    const amy = girl('amy', { quad: { position: at(2) } });
    const toast = vi.fn();
    const h = quirksFeature.setup(standInGame(quirksFeature, {
      units: [unit], weather: { rain: 0, frost: 1, temperature: -2, warmth: 0 }, world: {}, companions: [amy], hud: { toast }, seed: 7,
    }));
    quirksFeature.update(h, frame(0.1, unit));
    quirksFeature.update(h, frame(0.1, unit));
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0]).toBe('The seat is frosted over');
    expect(said(amy)).toEqual(['seatFrosty']);
    expect(quad.iceCable.update).toHaveBeenCalledTimes(2);
  });
});

describe('a sticky starter (updateStickyStarter)', () => {
  const setUp = (knows) => {
    const quad = { sticky: { stuck: true, tap: vi.fn(() => true) }, position: at(0), luck: chances(1, 'test') }; // a dealer of the test's own, the same every run
    const jess = girl('jess', { state: 'starting', quad, attempt: { done: false, quad } });
    const trick = new TrickLearner(['jess'], DEFAULT_STICKY_PARAMS);
    trick.knows = () => knows; // whether she has seen it done enough times is TrickLearner's own test
    const useCue = vi.fn();
    const h = stickyStarterFeature.setup(standInGame(stickyStarterFeature, {
      units: [{ quad }], companions: [jess], stickyParams: { ...DEFAULT_STICKY_PARAMS, tapChance: 1 }, trick, audioHub: { useCue },
    }));
    return { h, quad, jess, useCue };
  };

  it('has a girl who doesn\'t know the trick say it is stuck, once', () => {
    const { h, jess } = setUp(false);
    for (let i = 0; i < 40; i++) stickyStarterFeature.update(h, frame());
    expect(jess.startEvents).toEqual(['stuckStarter']);
  });

  it('has Jess, who knows it, tap it free with the spanner', () => {
    const { h, quad, jess, useCue } = setUp(true);
    for (let i = 0; i < 40 && !jess.startEvents.length; i++) stickyStarterFeature.update(h, frame());
    expect(jess.startEvents).toEqual(['tapStarter']);
    expect(quad.sticky.tap).toHaveBeenCalled();
    expect(useCue).toHaveBeenCalledWith('tap');
  });
});

describe('a quad rolling off with its brake off (updateHandbrake)', () => {
  it('has a girl near it say so, and one driving keep her mind on the road', () => {
    const quad = { parkBrake: false, lastLeft: { who: 'you', braked: false }, velocity: at(2), position: at(0) };
    const amy = girl('amy', { x: 5 });
    const jess = girl('jess', { x: 5, state: 'driving' });
    const h = handbrakeFeature.setup(standInGame(handbrakeFeature, { units: [{ id: 'red', spec: {}, quad }], companions: [amy, jess] }));
    for (let i = 0; i < 60; i++) handbrakeFeature.update(h, frame());
    expect(said(amy).length).toBeGreaterThan(0);
    expect(said(jess)).toEqual([]);
    expect(handbrakeFeature.tuning(h)[0].name).toBe('Handbrake');
  });
});
