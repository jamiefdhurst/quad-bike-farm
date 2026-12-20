import { describe, it, expect } from 'vitest';
import { signalFor, ArmSignal, describeArmSignal, pumpBrake, wetRemark, bowlNeedsDraining, lightsWanted, GirlHands, GIRL_CONTROLS_PARAMS as P, GIRL_CONTROLS_PARAM_RANGES } from '../src/npc/girlControls.ts';
import { Wipers } from '../src/vehicle/wipers.ts';
import { stoppingOnPurpose } from '../src/npc/girlControlsHost.ts';
import { HerDrive } from '../src/npc/herDriving.ts';
import { Indicators } from '../src/vehicle/indicators.ts';
import { BrakeState } from '../src/vehicle/brakeState.ts';
import { FuelSystem, DEFAULT_FUEL_PARAMS } from '../src/vehicle/fuelSystem.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { AMY_CONTROLS_LINES, JESS_CONTROLS_LINES, JESS_ONLY_CONTROLS_SITUATIONS } from '../src/npc/controlsLines.ts';
import { VOICE_LINES } from '../src/npc/voiceLines.ts';
import { JESS_LINES } from '../src/npc/jessLines.ts';
import { stream } from '../src/core/random.ts';

const luck = stream(1, 'test'); // a stream of the test's own, the same every run

describe('indicators before a turn', () => {
  const from = { x: 0, z: 0 };
  const wp = { x: 0, z: 10 };

  it('signals left for a left turn (heading increases, as the bars) and right for a right', () => {
    expect(signalFor(from, wp, { x: 10, z: 10 }, 10)).toBe('left');
    expect(signalFor(from, wp, { x: -10, z: 10 }, 10)).toBe('right');
  });
  it('is quiet for a gentle bend, a far-off corner and the end of the route', () => {
    expect(signalFor(from, wp, { x: 1, z: 20 }, 10)).toBeNull();
    expect(signalFor(from, wp, { x: 10, z: 10 }, P.signalWithin + 1)).toBeNull();
    expect(signalFor(from, wp, null, 5)).toBeNull();
  });
  it('tunables have ranges', () => {
    for (const k of Object.keys(P)) expect(GIRL_CONTROLS_PARAM_RANGES, k).toHaveProperty(k);
  });
});

function driver(over = {}) {
  const d = Object.create(HerDrive.prototype);
  d.p = { ...DEFAULT_COMPANION_PARAMS, signalsChance: 1 };
  d.events = [];
  d.controlsT = 0;
  d.signalLeft = 0;
  d.wetSaid = false;
  d.index = 0;
  d.waypoints = [{ x: 0, z: 10 }, { x: 10, z: 10 }];
  d.random = () => 0;
  d.lane = null;
  d.armSignal = new ArmSignal();
  d.quad = { position: { x: 0, z: 0 }, signals: new Indicators(), brakes: new BrakeState(undefined, stream(1, 'test')) };
  Object.assign(d, over);
  return d;
}

describe('her driving working the controls', () => {
  it('puts the indicator on for the turn coming, and off again if the turn never came', () => {
    const d = driver();
    d.workControls(0.1, d.waypoints[0], 10);
    expect(d.quad.signals.mode).toBe('left');
    d.workControls(P.signalGive + 1, d.waypoints[0], 10);
    expect(d.quad.signals.mode).toBe('off');
  });
  it('does not signal when she is not in the habit, and says so once only for the corner', () => {
    const d = driver({ random: () => 0.99 });
    d.p.signalsChance = 0.5;
    d.workControls(0.1, d.waypoints[0], 10);
    expect(d.quad.signals.mode).toBe('off');
    d.workControls(0.1, d.waypoints[0], 10);
    expect(d.quad.signals.mode).toBe('off'); // she does not re-roll every frame
  });
  it('copes with a vehicle that has no indicators', () => {
    const d = driver();
    d.quad.signals = null;
    expect(() => d.workControls(0.1, d.waypoints[0], 10)).not.toThrow();
  });
  it('puts her arm out before she turns off the lane on a quad, and back on the bar before the turn (#195)', () => {
    const d = driver({ lane: () => true });
    d.quad.signals = null;
    d.workControls(0.1, d.waypoints[0], 10);
    expect(d.armSignal.out).toBe(true);
    expect(d.armSignal.way).toBe('left');
    d.workControls(1, d.waypoints[0], 9);
    expect(d.armSignal.k).toBe(1);
    expect(describeArmSignal(d.armSignal)).toBe('left arm out (100%)');
    d.workControls(0.1, d.waypoints[0], P.armIn - 1);
    expect(d.armSignal.out).toBe(false); // both hands on for the turn itself
    d.workControls(1, d.waypoints[0], 2);
    expect(d.armSignal.way).toBeNull();
  });
  it('gives no arm signal on a vehicle with indicators, which she uses instead', () => {
    const d = driver({ lane: () => true });
    d.workControls(0.1, d.waypoints[0], 10);
    expect(d.quad.signals.mode).toBe('left');
    expect(d.armSignal.out).toBe(false);
    expect(d.armSignal.way).toBeNull();
  });
  it('gives no arm signal off the lane, or when not in the habit for that corner', () => {
    const field = driver({ lane: () => false });
    field.quad.signals = null;
    field.workControls(0.1, field.waypoints[0], 10);
    expect(field.armSignal.out).toBe(false);
    const jess = driver({ lane: () => true, random: () => 0.99 });
    jess.quad.signals = null;
    jess.p.signalsChance = 0.3;
    jess.workControls(0.1, jess.waypoints[0], 10);
    jess.random = () => 0;
    jess.workControls(0.1, jess.waypoints[0], 9);
    expect(jess.armSignal.out).toBe(false); // she does not re-roll every frame
  });
  it('signals the first corner of a replanned route, whose count starts again at 0', () => {
    const d = driver({ lane: () => true });
    d.quad.signals = null;
    d.workControls(0.1, d.waypoints[0], 10);
    d.workControls(0.1, d.waypoints[0], 2); // past it
    expect(d.armSignal.out).toBe(false);
    d.waypoints = [{ x: 0, z: 10 }, { x: -10, z: 10 }]; // the way back, from index 0 again
    d.workControls(0.1, d.waypoints[0], 10);
    expect(d.armSignal.out).toBe(true);
    expect(d.armSignal.way).toBe('right');
  });
  it('takes the arm back in when her driving stops heading for the turn, and a forced one lasts its seconds', () => {
    const a = new ArmSignal();
    a.update(0.1, { way: 'right', corner: { x: 0, z: 0 }, dist: 12, onLane: true, chance: 1 }, () => 0);
    expect(a.out).toBe(true);
    a.update(0.1, null);
    expect(a.out).toBe(false);
    a.force('left', 3);
    a.update(2, null);
    expect(a.out).toBe(true);
    a.update(1.5, null);
    expect(a.out).toBe(false);
  });
  it('remarks on wet brakes once, and again only after they have dried', () => {
    const d = driver();
    d.quad.brakes.wet = 0.8;
    d.workControls(0.1, d.waypoints[0], 40);
    d.workControls(0.1, d.waypoints[0], 40);
    expect(d.events).toEqual(['wetBrakes']);
    d.quad.brakes.wet = 0;
    d.workControls(0.1, d.waypoints[0], 40);
    d.quad.brakes.wet = 0.8;
    d.workControls(0.1, d.waypoints[0], 40);
    expect(d.events).toEqual(['wetBrakes', 'wetBrakes']);
  });
});

describe('pumping wet brakes', () => {
  it('dabs the brake in pulses when wet and rolling, and not when dry or crawling', () => {
    const on = [];
    for (let t = 0; t < P.pumpEvery; t += 0.05) on.push(pumpBrake(t, 0.8, 5) > 0);
    expect(on.some(Boolean)).toBe(true);
    expect(on.some((x) => !x)).toBe(true);
    expect(pumpBrake(0, 0.1, 5)).toBe(0);
    expect(pumpBrake(0, 0.8, 0.5)).toBe(0);
  });
  it('actually dries them: brake pressure at speed wipes the pads (brakeState.js)', () => {
    const b = new BrakeState(undefined, stream(1, 'test'));
    b.wet = 0.8;
    const dt = 0.05;
    for (let t = 0; t < 20; t += dt) b.update(dt, { speed: 5, pressure: pumpBrake(t, b.wet, 5) });
    expect(b.wet).toBeLessThan(0.35);
  });
  it('wetRemark stays quiet for slightly damp brakes', () => {
    expect(wetRemark(false, 0.2).say).toBe(false);
  });
});

describe('2WD, the lights and the bowl', () => {
  it('lights go on when she drives in the dark and off when she has parked, but not for the work light', () => {
    expect(lightsWanted(true, 0.8, 'off', false)).toBe('low');
    expect(lightsWanted(true, 0.2, 'off', false)).toBeNull();
    expect(lightsWanted(true, 0.8, 'high', false)).toBeNull();
    expect(lightsWanted(false, 0.8, 'low', false)).toBe('off');
    expect(lightsWanted(false, 0.8, 'low', true)).toBeNull();
    expect(lightsWanted(false, 0.8, 'off', false)).toBeNull();
  });
  it('Amy drains a bowl with water in it, and leaves a clear one and a tapless fuel system alone', () => {
    const f = new FuelSystem({ ...DEFAULT_FUEL_PARAMS });
    expect(bowlNeedsDraining(f)).toBe(false);
    f.sediment = 0.6;
    expect(bowlNeedsDraining(f)).toBe(!f.params.noTap);
    expect(bowlNeedsDraining({ params: { noTap: true }, sediment: 1 })).toBe(false);
    expect(bowlNeedsDraining(null)).toBe(false);
  });
  it('Amy puts a quad back in 2WD far more often than Jess does', () => {
    const [amy, jess] = ['amy', 'jess'].map((id) => CHARACTERS.find((c) => c.id === id).params);
    expect(amy.puts2wdBack).toBeGreaterThan(jess.puts2wdBack);
    expect(amy.signalsChance).toBeGreaterThan(jess.signalsChance);
  });
});

describe('the lines', () => {
  it('are in both girls\' sets where both say them, and Jess says nothing Amy does not but the wipers she forgot', () => {
    for (const k of Object.keys(AMY_CONTROLS_LINES)) expect(VOICE_LINES).toHaveProperty(k);
    for (const k of Object.keys(JESS_CONTROLS_LINES)) {
      expect(JESS_LINES).toHaveProperty(k);
      if (!JESS_ONLY_CONTROLS_SITUATIONS.includes(k)) expect(VOICE_LINES).toHaveProperty(k);
    }
    expect(VOICE_LINES).not.toHaveProperty('screenUseless'); // Amy never forgets the wipers
  });
});

// One vehicle and what goes on round it, for GirlHands: `tick` runs a frame and presses what it says, as updateGirlControls does.
function scene(over = {}) {
  const wipers = new Wipers(['int', 'slow', 'fast']);
  const fuel = new FuelSystem({ ...DEFAULT_FUEL_PARAMS });
  fuel.setLitres(10);
  fuel.tap = 'on'; // as it is once someone has ridden it (a farm starts the day with them off)
  const signals = new Indicators();
  const hands = new GirlHands();
  const said = [];
  const s = {
    ridden: false, driver: 'amy', forgets: 0, tidy: 1, rain: 0, misted: 0, running: true, aboard: true, keepTap: false, stranded: null,
    onRoad: false, stopping: false, speed: 5, youDist: 100, ...over,
  };
  const tick = (dt = 0.1, change = {}, random = () => 0.5) => {
    Object.assign(s, change);
    tick.keyedOff = false;
    const out = hands.update(dt, { ...s, wipers: { setting: wipers.setting, speeds: wipers.speeds }, fuel, signals: signals.mode }, random);
    if (out.wipers) wipers.set(out.wipers);
    if (out.ignitionOff) (tick.keyedOff = true), (s.running = false);
    if (out.tap) fuel.tap = out.tap;
    if (out.signals) signals.set(out.signals);
    said.push(...out.say.map((x) => `${x.girl}:${x.line}`));
    return out;
  };
  return { wipers, fuel, signals, hands, said, s, tick };
}
const parked = { driver: null, running: false, aboard: false, speed: 0 };

describe('the wipers', () => {
  it('she puts them on in rain, to its strength, and off again when she parks', () => {
    const v = scene();
    v.tick(0.1, { rain: 0.5 });
    expect(v.wipers.setting).toBe('slow');
    v.tick(0.1, { rain: 0.9 });
    expect(v.wipers.setting).toBe('fast');
    v.tick(0.1, parked);
    expect(v.wipers.setting).toBe('off');
  });
  it('she puts them on for a misted screen on a dry day, at the slowest', () => {
    const v = scene();
    v.tick(0.1, { misted: P.mistFrom - 0.1 });
    expect(v.wipers.setting).toBe('off');
    v.tick(0.1, { misted: P.mistFrom + 0.1 });
    expect(v.wipers.setting).toBe('int');
  });
  it('she never puts off wipers you put on, nor changes their speed', () => {
    const v = scene();
    v.wipers.set('fast');
    v.tick(0.1, { rain: 0.1 });
    expect(v.wipers.setting).toBe('fast');
    v.tick(0.1, parked);
    expect(v.wipers.setting).toBe('fast');
  });
  it('wipers she put on that you then drive with stay on when you get off', () => {
    const v = scene();
    v.tick(0.1, { rain: 0.5 });
    v.tick(0.1, { ridden: true, driver: null });
    v.tick(0.1, { ridden: false, ...parked });
    expect(v.wipers.setting).toBe('slow');
  });
  it('Jess, forgetting, drives blind until she says the screen is useless, then puts them on', () => {
    const v = scene({ driver: 'jess', forgets: 1 });
    v.tick(0.1, { rain: 0.5 }, () => 0);
    for (let t = 0; t < P.forgetSay - 1; t += 0.5) v.tick(0.5);
    expect(v.wipers.setting).toBe('off');
    expect(v.said).toEqual([]);
    v.tick(1.5);
    expect(v.said).toEqual(['jess:screenUseless']);
    expect(v.wipers.setting).toBe('slow');
  });
  it('Amy never forgets them: her chance is nil', () => {
    const amy = CHARACTERS.find((c) => c.id === 'amy').params;
    const jess = CHARACTERS.find((c) => c.id === 'jess').params;
    expect(amy.wipersForget).toBe(0);
    expect(jess.wipersForget).toBeGreaterThan(0);
    const v = scene({ forgets: amy.wipersForget });
    v.tick(0.1, { rain: 0.5 }, () => 0);
    expect(v.wipers.setting).toBe('slow');
  });
});

describe('the fuel tap', () => {
  it('Amy, once she has parked and nobody is on it, switches off and turns it off, and back on when she next drives', () => {
    const v = scene();
    v.tick();
    v.tick(0.1, { driver: null, running: true, aboard: true, speed: 0 });
    expect(v.fuel.tap).toBe('on'); // you are still on the back
    v.tick(0.1, { aboard: false });
    expect(v.tick.keyedOff).toBe(true);
    expect(v.s.running).toBe(false);
    expect(v.fuel.tap).toBe('off');
    v.tick(0.1, { driver: 'amy', running: false, aboard: true });
    expect(v.fuel.tap).toBe('on');
  });
  it('Jess leaves it', () => {
    const v = scene({ driver: 'jess', tidy: CHARACTERS.find((c) => c.id === 'jess').params.tapTidy });
    v.tick(0.1);
    v.tick(0.1, parked);
    expect(v.fuel.tap).toBe('on');
  });
  it('she never turns on a tap you turned off', () => {
    const v = scene({ ...parked });
    v.fuel.tap = 'off';
    v.tick(0.1, { driver: 'amy', running: false });
    expect(v.fuel.tap).toBe('off');
  });
  it('a tap you moved after she turned it off is yours: she leaves it', () => {
    const v = scene();
    v.tick();
    v.tick(0.1, parked);
    expect(v.fuel.tap).toBe('off');
    v.fuel.tap = 'reserve';
    v.tick(0.1, { driver: 'amy' });
    v.fuel.tap = 'off';
    v.tick(0.1);
    expect(v.fuel.tap).toBe('off');
  });
  it('not on the vehicle lighting the work, nor with someone still on it, nor long after she walked off', () => {
    for (const change of [{ keepTap: true }, { aboard: true }]) {
      const v = scene();
      v.tick();
      v.tick(0.1, { ...parked, ...change });
      expect(v.fuel.tap).toBe('on');
    }
    const v = scene();
    v.tick();
    v.tick(0.1, { driver: null, aboard: true, running: true });
    v.tick(P.tapWithin + 1);
    v.tick(0.1, { aboard: false });
    expect(v.fuel.tap).toBe('on');
    expect(v.s.running).toBe(true);
  });
  it('Amy turns it to reserve as it runs low, saying so, and back on once it has been filled', () => {
    const v = scene();
    v.fuel.setLitres(v.fuel.params.reserveLitres + P.reserveAt + 0.5);
    v.tick();
    expect(v.fuel.tap).toBe('on');
    v.fuel.setLitres(v.fuel.params.reserveLitres + P.reserveAt - 0.1);
    v.tick();
    expect(v.fuel.tap).toBe('reserve');
    expect(v.said).toEqual(['amy:tapReserve']);
    v.fuel.setLitres(10);
    v.tick();
    expect(v.fuel.tap).toBe('on');
  });
  it('a tap on reserve that she turned off goes back to reserve, not on, until it has been filled', () => {
    const v = scene();
    v.fuel.setLitres(v.fuel.params.reserveLitres + 0.1);
    v.fuel.tap = 'reserve';
    v.tick();
    v.tick(0.1, parked);
    expect(v.fuel.tap).toBe('off');
    v.tick(0.1, { driver: 'jess', tidy: 0 });
    expect(v.fuel.tap).toBe('reserve');
    expect(v.said).toEqual([]);
    v.fuel.setLitres(10);
    v.tick();
    expect(v.fuel.tap).toBe('on');
  });
  it('Jess does not turn it to reserve, and leaves a tap you put on reserve', () => {
    const v = scene({ driver: 'jess', tidy: 0 });
    v.fuel.setLitres(v.fuel.params.reserveLitres);
    v.tick();
    expect(v.fuel.tap).toBe('on');
    const w = scene();
    w.fuel.tap = 'reserve';
    w.tick();
    expect(w.fuel.tap).toBe('reserve');
  });
  it('leaves a vehicle with no tap alone', () => {
    const v = scene();
    v.fuel.params = { ...v.fuel.params, noTap: true };
    v.tick();
    v.tick(0.1, parked);
    expect(v.fuel.tap).toBe('on');
  });
});

describe('the hazards', () => {
  it('on when she is stuck in the bog, off when you arrive, and not on again while you are there', () => {
    const v = scene({ speed: 0 });
    v.tick(0.1, { stranded: 'bog' });
    expect(v.signals.mode).toBe('hazard');
    v.tick(0.1, { youDist: P.youWithin - 1 });
    expect(v.signals.mode).toBe('off');
    v.tick(0.1);
    expect(v.signals.mode).toBe('off');
    expect(v.said).toEqual([]); // her call for help says it
  });
  it('on when she has tipped it and climbed out, off when she drives off again', () => {
    const v = scene({ ...parked, stranded: 'tipped' });
    v.tick();
    expect(v.signals.mode).toBe('hazard');
    v.tick(0.1, { stranded: null, driver: 'amy', speed: P.moveSpeed + 1 });
    expect(v.signals.mode).toBe('off');
  });
  it('on when she has stopped in the road a while, saying so, and off when she moves', () => {
    const v = scene({ onRoad: true, speed: 0 });
    v.tick(P.laneStopAfter - 1);
    expect(v.signals.mode).toBe('off');
    v.tick(1.5);
    expect(v.signals.mode).toBe('hazard');
    expect(v.said).toEqual(['amy:hazardsOn']);
    v.tick(0.1, { speed: 0.8 });
    expect(v.signals.mode).toBe('hazard'); // creeping is not moving off
    v.tick(0.1, { speed: P.moveSpeed + 1 });
    expect(v.signals.mode).toBe('off');
  });
  it('not for pulling up at the end of a drive, nor off the road', () => {
    for (const change of [{ stopping: true }, { onRoad: false }]) {
      const v = scene({ onRoad: true, speed: 0, ...change });
      v.tick(P.laneStopAfter + 1);
      expect(v.signals.mode).toBe('off');
    }
  });
  it('she never puts off hazards you put on, nor a stalk you set', () => {
    const v = scene({ speed: 0 });
    v.signals.set('hazard');
    v.tick(0.1, { stranded: 'bog' });
    v.tick(0.1, { stranded: null, speed: P.moveSpeed + 1 });
    v.tick(0.1, { youDist: 1 });
    expect(v.signals.mode).toBe('hazard');
    const w = scene({ speed: 0 });
    w.signals.set('left');
    w.tick(0.1, { stranded: 'bog' });
    expect(w.signals.mode).toBe('left');
  });
  it('her drive stopped on purpose is not stopped in the road: pulling up, parking, a pause, and her first start, but a restart after a stall is', () => {
    expect(stoppingOnPurpose(null)).toBe(true);
    expect(stoppingOnPurpose({ phase: 'drive', park: {} })).toBe(true);
    for (const phase of ['stop', 'done', 'pause']) expect(stoppingOnPurpose({ phase, stalls: 0 }), phase).toBe(true);
    expect(stoppingOnPurpose({ phase: 'start', stalls: 0 })).toBe(true);
    expect(stoppingOnPurpose({ phase: 'start', stalls: 1 })).toBe(false);
    for (const phase of ['drive', 'stalled', 'parked']) expect(stoppingOnPurpose({ phase, stalls: 0 }), phase).toBe(false);
  });
  it('leaves a vehicle with no indicators alone', () => {
    const v = scene({ speed: 0, stranded: 'bog' });
    expect(() => v.hands.update(0.1, { ...v.s, signals: null, wipers: null, fuel: null }, luck)).not.toThrow();
  });
});
