import { describe, it, expect, vi } from 'vitest';
import { fourWdFeature } from '../src/vehicle/fourWdFeature.ts';
import { standInGame } from './helpers/standInGame.js';
import { DriveSwitch } from '../src/vehicle/driveMode.ts';
import { ManualDrivetrain, DEFAULT_GEARBOX_PARAMS as G } from '../src/vehicle/manualDrivetrain.ts';
import { TOR_SPEC } from '../src/vehicle/quadSpecs.ts';

// A girl getting out of a Tor puts it back in 2WD (`puts2wdBack`), but never while it is in low range, which needs 4WD (#918).
describe('a girl leaving the Tor in low range', () => {
  const host = (range) => {
    const drivetrain = new ManualDrivetrain({}, { ...G, ...TOR_SPEC.gearbox });
    drivetrain.range = range;
    const quad = { drive: new DriveSwitch({ lock: true, mode: '4wd' }), drivetrain, driver: null, position: { x: 0, z: 0 } };
    const girl = { fsm: { is: () => false }, quad, params: { puts2wdBack: 1, remembers4wd: 0 } };
    const h = fourWdFeature.setup(standInGame(fourWdFeature, { companions: [girl], world: { mudAt: () => 0 }, seed: 1 }));
    h.state.set(girl, { quad, watch: { reset() {} } });
    h.random = () => 0; // she always puts it back, if she may
    return [h, quad];
  };

  it('leaves it in 4WD low', () => {
    const [h, quad] = host('low');
    fourWdFeature.update(h, { dt: 0.1 });
    expect([quad.drive.mode, quad.drivetrain.range]).toEqual(['4wd', 'low']);
  });

  it('still puts it back in 2WD from 4WD high', () => {
    const [h, quad] = host('high');
    fourWdFeature.update(h, { dt: 0.1 });
    expect(quad.drive.mode).toBe('2wd');
  });
});

// Driving the Tor in 2WD and bogged down (#1890): she works out why, flips it to 4WD, and her friend near by tells her.
describe('a girl stuck in 2WD', () => {
  it('flips it to 4WD and has her friend say so', () => {
    const quad = { drive: new DriveSwitch({ lock: true, mode: '2wd' }), position: { x: 0, z: 0, distanceTo: () => 3 }, velocity: { x: 0, z: 0.1 }, throttle: 1 };
    const say = (id) => ({ character: { id }, voice: { say: vi.fn() }, root: { position: { distanceTo: () => 3 } } });
    const jess = { ...say('jess'), fsm: { is: (s) => s === 'driving' }, quad, params: { puts2wdBack: 0, remembers4wd: 0 } };
    const amy = { ...say('amy'), fsm: { is: () => false }, quad: { drive: null }, params: { puts2wdBack: 0, remembers4wd: 0 } };
    const h = fourWdFeature.setup(standInGame(fourWdFeature, { companions: [jess, amy], world: { mudAt: () => 1 }, seed: 1 }));
    h.random = () => 0.99; // she forgot it
    for (let i = 0; i < 200 && quad.drive.mode === '2wd'; i++) fourWdFeature.update(h, { dt: 0.1 });
    expect(quad.drive.mode).toBe('4wd');
    expect(amy.voice.say.mock.calls[0][0]).toBe('fourWdToldJess');
    expect(jess.voice.say.mock.calls[0][0]).toBe('fourWdOwn');
  });
});
