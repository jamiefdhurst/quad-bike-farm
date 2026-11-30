import { describe, it, expect, vi } from 'vitest';
import { Game } from '../src/game.js';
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
    const h = { companions: [girl], fourWdState: new Map([[girl, { quad, watch: { reset() {} } }]]), world: { mudAt: () => 0 } };
    return [h, quad];
  };

  it('leaves it in 4WD low', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const [h, quad] = host('low');
    Game.prototype.updateFourWd.call(h, 0.1);
    expect([quad.drive.mode, quad.drivetrain.range]).toEqual(['4wd', 'low']);
    vi.restoreAllMocks();
  });

  it('still puts it back in 2WD from 4WD high', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const [h, quad] = host('high');
    Game.prototype.updateFourWd.call(h, 0.1);
    expect(quad.drive.mode).toBe('2wd');
    vi.restoreAllMocks();
  });
});
