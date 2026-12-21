import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllModels } from './helpers/vehicleModels.js';
import { Drivetrain } from '../src/vehicle/drivetrain.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { DriveSwitch } from '../src/vehicle/driveMode.ts';
import { Quad } from '../src/vehicle/quad.ts';
import { QUAD_SPECS, EXTRA_SPECS, YAK_SPEC } from '../src/vehicle/quadSpecs.ts';
import { EngineLoad } from '../src/vehicle/engineLoad.ts';

// Low range on the automatics, the Bruin, the Ursa and the Yak (#919): slower, stronger and holding back harder, and the lever only moves
// stopped with the brake held.

const spec = (id) => [...QUAD_SPECS, ...EXTRA_SPECS, YAK_SPEC].find((s) => s.id === id);
const params = (id) => ({ ...DEFAULT_VEHICLE_PARAMS, ...spec(id).vehicle });
const at = (d, s) => d.update({ rpm: 5000, power: 1, running: true, throttle: s.throttle ?? 1, brake: 0, forwardSpeed: s.speed, reverse: false, maxRpm: 6800 }).driveForce;
const inRange = (id, range) => {
  const d = new Drivetrain(params(id));
  d.range = range;
  return d;
};

describe('an automatic in low range', () => {
  it('is on the Bruin, the Ursa and the Yak, and starts in high', () => {
    for (const id of ['bruin', 'ursa', 'yak']) {
      const d = new Drivetrain(params(id));
      expect(d.hasLow, id).toBe(true);
      expect(d.range).toBe('high');
    }
    expect(new Drivetrain(params('farm300')).hasLow).toBe(false);
  });

  it('tops out at lowRatio of its speed in high', () => {
    for (const id of ['bruin', 'ursa', 'yak']) {
      const p = params(id);
      const top = p.maxSpeed * p.lowRatio;
      expect(at(inRange(id, 'low'), { speed: top })).toBeCloseTo(0, 6); // no drive left at low's top speed
      expect(at(inRange(id, 'low'), { speed: top * 0.98 })).toBeGreaterThan(0);
      expect(at(inRange(id, 'high'), { speed: top })).toBeGreaterThan(0); // high still pulls there
    }
  });

  it('pulls harder at low speed, by one over lowRatio', () => {
    for (const id of ['bruin', 'ursa', 'yak']) {
      const low = at(inRange(id, 'low'), { speed: 0.5 });
      const high = at(inRange(id, 'high'), { speed: 0.5 });
      expect(low / high).toBeGreaterThan((1 / params(id).lowRatio) * 0.95);
    }
  });

  it('holds back harder off the throttle', () => {
    const coast = (range) => {
      const d = inRange('bruin', range);
      for (let i = 0; i < 3; i++) at(d, { speed: 4 }); // couples to the rolling quad
      return d.update({ rpm: 1000, power: 1, running: true, throttle: 0, brake: 0, forwardSpeed: 4, reverse: false, maxRpm: 6800 }).driveForce;
    };
    const p = params('bruin');
    const hold = p.engineBrakeForce * p.overrunBrake; // the revs at idle, the coupled drive's overrun hold at 4 m/s
    expect(coast('high')).toBeCloseTo(-hold, 3);
    expect(coast('low')).toBeCloseTo(-hold / p.lowRatio, 3);
  });

  it('revs the engine as if going faster on the overrun', () => {
    const run = (ratio) => {
      const l = new EngineLoad({ ...DEFAULT_VEHICLE_PARAMS });
      const s = { throttle: 0, brake: 0, forwardSpeed: 3, reverse: false, driveForce: 0, available: 1000, clutch: 1, coupled: true, mass: 300, wheels: [{ contact: true, mud: 0, force: 0 }], grip: 1, ratio };
      l.update(0.02, s);
      return l.update(0.02, s).overrunRpm;
    };
    expect(run(0.5)).toBeGreaterThan(run(1));
  });
});

describe('moving the range lever on an automatic', () => {
  it('goes stopped with the brake held, and not on the move or without the brake', () => {
    const d = new Drivetrain(params('bruin'));
    expect(d.selectRange('low', 3, true)).toBe('moving');
    expect(d.selectRange('low', 0, false)).toBe('brake');
    expect(d.range).toBe('high');
    expect(d.selectRange('low', 0, true)).toBe('ok');
    expect(d.range).toBe('low');
    expect(d.selectRange('high', 2, true)).toBe('moving');
    expect(d.range).toBe('low');
  });

  /** A stand-in Bruin, Yak or Ursa with the real drivetrain, drive switch and Quad's own key handling. */
  function standIn(id, { speed = 0, brake = 1 } = {}) {
    const said = [];
    const s = spec(id);
    const q = {
      manual: false,
      params: params(id),
      forwardSpeed: speed,
      brake,
      parkBrake: false,
      reverse: false,
      drivetrain: new Drivetrain(params(id)),
      drive: s.driveSwitch ? new DriveSwitch({ lock: !!s.diffLock }) : null,
      grinds: 0,
      say: (t) => said.push(t),
      said,
    };
    q.changeRange = Quad.prototype.changeRange;
    q.press = () => Quad.prototype.driveKeys.call(q, { wasPressed: (k) => k === 'KeyG' });
    return q;
  }

  it('steps the Bruin and the Yak through 2WD, 4WD and 4WD low on G', () => {
    for (const id of ['bruin', 'yak']) {
      const q = standIn(id);
      q.press();
      expect(q.drive.mode).toBe('4wd');
      q.press();
      expect([q.drive.mode, q.drivetrain.range], id).toEqual(['4wd', 'low']);
      q.press();
      expect([q.drive.mode, q.drivetrain.range]).toEqual(['2wd', 'high']);
    }
  });

  it('moves the Ursa\'s lever between high and low on G', () => {
    const q = standIn('ursa');
    q.press();
    expect(q.drivetrain.range).toBe('low');
    q.press();
    expect(q.drivetrain.range).toBe('high');
  });

  it('won\'t go on the move, stays in 4WD high, and says to stop, without a crunch', () => {
    const q = standIn('bruin', { speed: 4 });
    q.press();
    q.press();
    expect([q.drive.mode, q.drivetrain.range]).toEqual(['4wd', 'high']);
    expect(q.said.at(-1)).toMatch(/only moves stopped: stop, hold the brake \(\[S\]\), then \[G\]/);
    expect(q.grinds).toBe(0);
  });

  it('won\'t go stopped without the brake, and says to hold it', () => {
    const q = standIn('ursa', { brake: 0 });
    q.press();
    expect(q.drivetrain.range).toBe('high');
    expect(q.said.at(-1)).toMatch(/Hold the brake \(\[S\]\) to move the range lever/);
  });

  it('takes the parking brake as the brake', () => {
    const q = standIn('ursa', { brake: 0 });
    q.parkBrake = true;
    q.press();
    expect(q.drivetrain.range).toBe('low');
  });

  it('says to put the parking brake on when stopped in reverse, where S backs it up', () => {
    const q = standIn('ursa', { brake: 0 });
    q.reverse = true;
    q.press();
    expect(q.drivetrain.range).toBe('high');
    expect(q.said.at(-1)).toMatch(/Put the parking brake on \(\[Space\]\) to move the range lever/);
  });
});

describe('the range lever on the models', () => {
  let models;
  beforeAll(async () => {
    models = await buildAllModels();
  });
  const lever = (id) => models.find((m) => m.id === id).model.getObjectByName('rangeLever');

  it('leans the Bruin\'s and the Ursa\'s forward in H and back in L', async () => {
    const { poseRangeLever } = await import('../src/vehicle/bruinControls.ts');
    for (const id of ['bruin', 'ursa']) {
      const model = models.find((m) => m.id === id).model;
      poseRangeLever(model, false);
      expect(lever(id).rotation.x, id).toBeGreaterThan(0);
      poseRangeLever(model, true);
      expect(lever(id).rotation.x).toBeLessThan(0);
    }
  });

  it('puts the Yak\'s up in H and down in L', async () => {
    const { poseUtvControls } = await import('../src/vehicle/utvModel.ts');
    const model = models.find((m) => m.id === 'yak').model;
    const pose = (low) => poseUtvControls(model, { reverse: false, neutral: false, low, lights: 'off', horn: false, fourWd: false, locked: false, park: false });
    pose(false);
    expect(lever('yak').rotation.x).toBeGreaterThan(0);
    pose(true);
    expect(lever('yak').rotation.x).toBeLessThan(0);
  });
});
