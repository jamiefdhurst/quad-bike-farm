import { describe, it, expect } from 'vitest';
import { ControlHands, controlPose, toeWay, handFor, CONTROLS, CONTROL_NAMES, DEFAULT_CONTROL_HANDS_PARAMS } from '../src/npc/controlHands.ts';
import { StartingAttempt, DEFAULT_STARTING_PARAMS } from '../src/npc/startingAttempt.ts';
import { EngineModel } from '../src/engine/engineModel.ts';
import { FuelSystem, DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';

const DT = 1 / 60;
const sure = { ...DEFAULT_STARTING_PARAMS, tapCheckChance: 1, coldChokeChance: 1, knackChance: 0 };

/** Runs her starting a cold quad, and her hands with it, frame by frame: what each frame's events were and where her limbs were. */
function startCold({ params = sure, seconds = 30 } = {}) {
  const engine = new EngineModel({ initialTemperature: 0 }, { random: () => 0.5 });
  const fuel = new FuelSystem({ ...DEFAULT_FUEL_PARAMS, startTap: 'on' });
  const quad = { engine, fuel, choke: 0 };
  const a = new StartingAttempt(quad, { random: () => 0.5, params });
  const hands = new ControlHands(DEFAULT_CONTROL_HANDS_PARAMS, () => 0.5);
  const frames = [];
  for (let i = 0; i < seconds / DT && !a.done; i++) {
    const phase = a.phase;
    const events = a.update(DT);
    hands.update(DT, { attempt: a, events, choke: quad.choke });
    frames.push({ phase, events: [...events], hand: hands.hand && { ...hands.hand }, eyes: hands.eyes && { ...hands.eyes }, starter: a.starter });
    fuel.update(DT, { rpm: engine.rpm, throttle: 0, choke: quad.choke, running: engine.isRunning });
    engine.update(DT, { starter: a.starter, choke: quad.choke, fuel: fuel.bowlLevel });
  }
  return { a, frames };
}

/** A quad with a flat battery and a pull-start: she goes to the cord. `catchOn` is the yank it starts on (never, by default). */
function pullFlat({ catchOn = Infinity } = {}) {
  const engine = {
    ignitionOn: false,
    setIgnition(v) {
      this.ignitionOn = v;
    },
    isRunning: false,
    temperature: 0.8,
    params: { pullStart: true },
    starterDead: true,
    battery: 0,
    kicked: 0,
  };
  const quad = { engine, fuel: { tap: 'on' }, choke: 0 };
  const a = new StartingAttempt(quad, { random: () => 0.5, params: { ...sure, pullWhenFlat: 1, maxPulls: 3 } });
  const hands = new ControlHands(DEFAULT_CONTROL_HANDS_PARAMS, () => 0.5);
  const frames = [];
  let was = false;
  let yanks = 0;
  for (let i = 0; i < 20 / DT; i++) {
    const events = a.update(DT);
    if (was && !a.pulling && ++yanks >= catchOn) engine.isRunning = true; // it fires as the cord goes
    was = !!a.pulling;
    hands.update(DT, { attempt: a, events });
    frames.push({ pulling: !!a.pulling, phase: a.done ? 'done' : a.phase, hand: hands.hand && { ...hands.hand } });
  }
  return frames;
}

describe('her hands and feet on the controls (#193)', () => {
  it('has her hand on the key while she reaches to turn it on, turning it as she gets there', () => {
    const { frames } = startCold();
    const reach = frames.filter((f) => f.phase === 'reach' && !f.events.length);
    expect(reach.length).toBeGreaterThan(10);
    for (const f of reach) expect(f.hand.control).toBe('key');
    const last = reach.at(-1).hand;
    const pose = controlPose('key', last.t);
    expect(pose.limb).toBe('hand');
    expect(pose.reach).toBeGreaterThan(0.5);
    expect(pose.twist).toBeLessThan(-0.5); // turned towards ON
    expect(controlPose('key', 0).twist).toBeCloseTo(0); // not before her fingers are on it
  });

  it('has her hand on the choke the moment she puts it on, and pushing it along', () => {
    const { frames } = startCold();
    const i = frames.findIndex((f) => f.events.includes('chokeOn'));
    expect(i).toBeGreaterThan(0);
    expect(frames[i].hand.control).toBe('choke');
    const mid = frames[i + Math.round(0.35 / DT)].hand;
    expect(mid.control).toBe('choke');
    const pose = controlPose('choke', mid.t);
    expect(pose.limb).toBe('hand');
    expect(pose.reach).toBe(1);
    expect(pose.offset[2]).toBeGreaterThan(controlPose('choke', 0.1).offset[2]); // pushed on along it
    // Then the starter, once the choke is done.
    const after = frames[i + Math.round((DEFAULT_CONTROL_HANDS_PARAMS.chokeSeconds + 0.1) / DT)];
    expect(after.starter).toBe(true);
    expect(after.hand.control).toBe('starter');
  });

  it('a choke she forgot and remembers between goes gets her hand as well', () => {
    const { frames } = startCold({ params: { ...sure, coldChokeChance: 0, rememberChance: 1 } });
    const i = frames.findIndex((f) => f.events.includes('chokeOn'));
    expect(frames[i].phase).toBe('crank'); // between goes, not at the start
    expect(frames[i].hand.control).toBe('choke');
  });

  it('glances at the dash as the key goes on', () => {
    const { frames } = startCold();
    const i = frames.findIndex((f) => f.phase === 'reach' && f.events.length);
    expect(frames[i].eyes.control).toBe('dash');
    expect(controlPose('dash', 0.5).limb).toBe('eyes');
    expect(controlPose('dash', 0.5).reach).toBeCloseTo(1);
  });

  it('holds the cord and then yanks it, out and up away from the quad', () => {
    const frames = pullFlat();
    const hold = frames.find((f) => f.pulling);
    expect(hold.hand).toMatchObject({ control: 'cord', dir: 'hold' });
    // Each let-go is a yank, out and back over yankSeconds, then her hand back on the handle for the next.
    const lets = frames.map((f, i) => i > 0 && frames[i - 1].pulling && !f.pulling).reduce((n, x) => n + x, 0);
    expect(lets).toBe(3);
    const first = frames.findIndex((f, i) => i > 0 && frames[i - 1].pulling && !f.pulling);
    const yankFrames = Math.round(DEFAULT_CONTROL_HANDS_PARAMS.yankSeconds / DT);
    for (let i = first; i < first + yankFrames - 1; i++) expect(frames[i].hand).toMatchObject({ control: 'cord', dir: 'yank' });
    expect(frames[first + yankFrames + 5].hand).toMatchObject({ control: 'cord', dir: 'hold' });
    // A yank that starts it still plays out, though she has done with the cord.
    const caught = pullFlat({ catchOn: 1 });
    const c = caught.findIndex((f, i) => i > 0 && caught[i - 1].pulling && !f.pulling);
    expect(caught[c + 2].phase).toBe('tending');
    expect(caught[c + 10].hand).toMatchObject({ control: 'cord', dir: 'yank' });
    // At the top of the yank her hand is well out from the handle, on the handle's side, and back on it after.
    const top = controlPose('cord', 0.3, 'yank', -1);
    expect(top.offset[0]).toBeLessThan(-0.3);
    expect(top.offset[1]).toBeGreaterThan(0.15);
    expect(Math.abs(controlPose('cord', 1, 'yank', -1).offset[0])).toBeLessThan(0.1);
    expect(controlPose('cord', 0, 'hold', -1).limb).toBe('hand');
  });

  it('taps the gear lever with her toe when a manual changes gear: under it and up for a higher gear, on it and down for a lower', () => {
    const hands = new ControlHands(DEFAULT_CONTROL_HANDS_PARAMS, () => 0.5);
    hands.update(DT, { gear: 0 });
    expect(hands.foot).toBe(null);
    hands.update(DT, { gear: 1 });
    expect(hands.foot).toMatchObject({ control: 'gearLever', dir: 'down' }); // first is down from neutral
    for (let i = 0; i < 60; i++) hands.update(DT, { gear: 1 });
    expect(hands.foot).toBe(null); // done with it
    hands.update(DT, { gear: 2 });
    expect(hands.foot).toMatchObject({ control: 'gearLever', dir: 'up' });
    const up = controlPose('gearLever', 0.5, 'up');
    const down = controlPose('gearLever', 0.5, 'down');
    expect(up.limb).toBe('foot');
    expect(up.toe).toBeGreaterThan(0); // toe lifted under the peg
    expect(down.toe).toBeLessThan(0); // pressed down on it
    expect(up.offset[1]).toBeLessThan(down.offset[1]); // her foot under the lever, not on it
    expect(toeWay(3, 2)).toBe('down');
    expect(toeWay(0, -1)).toBe('down');
  });

  it('glances at the dash now and then as she drives along, not stopped', () => {
    const hands = new ControlHands({ ...DEFAULT_CONTROL_HANDS_PARAMS, dashEveryMin: 5, dashEveryMax: 5 }, () => 0.5);
    let glances = 0;
    let was = false;
    for (let i = 0; i < 60 / DT; i++) {
      hands.update(DT, { driving: true, speed: 6 });
      if (hands.eyes && !was) glances++;
      was = !!hands.eyes;
    }
    expect(glances).toBeGreaterThanOrEqual(10);
    expect(glances).toBeLessThanOrEqual(12);
    const still = new ControlHands({ ...DEFAULT_CONTROL_HANDS_PARAMS, dashEveryMin: 5, dashEveryMax: 5 }, () => 0.5);
    for (let i = 0; i < 60 / DT; i++) expect(still.update(DT, { driving: true, speed: 0 }).eyes).toBe(null);
  });

  it('knows every control, the limb it takes and somewhere to reach it on a quad without the part', () => {
    expect(CONTROL_NAMES.sort()).toEqual(['choke', 'cord', 'dash', 'gearLever', 'key', 'kick', 'starter']);
    for (const name of CONTROL_NAMES) {
      expect(CONTROLS[name].parts.length).toBeGreaterThan(0);
      expect(CONTROLS[name].at).toHaveLength(3);
      expect(controlPose(name, 0.5, 'up', 1)).toBeTruthy();
    }
    expect(handFor(CONTROLS.choke.at[0])).toBe('Left');
    expect(handFor(CONTROLS.key.at[0])).toBe('Right');
    expect(handFor(CONTROLS.cord.at[0])).toBe('Right');
  });

  it('says what she is on in words', () => {
    const hands = new ControlHands(DEFAULT_CONTROL_HANDS_PARAMS, () => 0.5);
    expect(hands.describe()).toBe('nothing');
    hands.update(DT, { gear: 1 });
    hands.update(DT, { gear: 2 });
    expect(hands.describe()).toBe('her toe on the gear lever (up a gear)');
  });
});
