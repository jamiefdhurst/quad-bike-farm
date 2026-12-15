import { describe, it, expect } from 'vitest';
import { fourWdFeature } from '../src/vehicle/fourWdFeature.ts';
import { standInGame } from './helpers/standInGame.js';
import { DriveSwitch } from '../src/vehicle/driveMode.js';
import { ManualDrivetrain, DEFAULT_GEARBOX_PARAMS as G } from '../src/vehicle/manualDrivetrain.js';
import { TOR_SPEC } from '../src/vehicle/quadSpecs.js';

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
