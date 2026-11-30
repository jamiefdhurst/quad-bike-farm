import { describe, it, expect } from 'vitest';
import { ManualDrivetrain, DEFAULT_GEARBOX_PARAMS as G, GEARBOX_PARAM_RANGES, gearLabel, pickWornGearbox, setRange } from '../src/vehicle/manualDrivetrain.js';
import { DriveSwitch, stepTransfer } from '../src/vehicle/driveMode.js';
import * as SPECS from '../src/vehicle/quadSpecs.js';

const { HARTLEY_SPEC, TOR_SPEC, CRAG_SPEC } = SPECS;
// Every spec in the file, the lists' and the single ones' (by id, once each).
const ALL_SPECS = [...new Map(Object.values(SPECS).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((s) => s && typeof s === 'object' && typeof s.id === 'string').map((s) => [s.id, s])).values()];
import { Quad } from '../src/vehicle/quad.js';
import { createRandom } from '../src/core/random.js';
import { DEFAULT_VEHICLE_PARAMS as V } from '../src/vehicle/vehicleParams.js';

const base = { dt: 1 / 60, clutchHeld: false, power: 1, running: true, throttle: 0, brake: 0, forwardSpeed: 0 };

/** Holds the controls for a number of seconds and returns the drivetrain. */
function run(d, seconds, s) {
  for (let t = 0; t < seconds; t += 1 / 60) d.update({ ...base, ...s });
  return d;
}

describe('the gear lever and clutch pedal', () => {
  it('starts in neutral with the clutch up', () => {
    const d = new ManualDrivetrain(V);
    expect(d.gear).toBe(0);
    expect(d.neutral).toBe(true);
    expect(d.pedal).toBe(0);
  });

  it('only changes into a gear with the clutch down, but finds neutral any time', () => {
    const d = new ManualDrivetrain(V);
    expect(d.select(1)).toBe('clutch');
    expect(d.gear).toBe(0);
    run(d, 0.5, { clutchHeld: true });
    expect(d.select(1)).toBe('ok');
    expect(d.gear).toBe(1);
    expect(d.select(1)).toBe('same');
    run(d, 2, { clutchHeld: false });
    expect(d.select(2)).toBe('clutch');
    expect(d.select(0)).toBe('ok');
  });

  it('presses the pedal fast and lets it up slowly', () => {
    const d = new ManualDrivetrain(V);
    run(d, 0.2, { clutchHeld: true });
    expect(d.pedal).toBe(1);
    run(d, 0.2, { clutchHeld: false });
    expect(d.pedal).toBeGreaterThan(0.6);
    run(d, 1, { clutchHeld: false });
    expect(d.pedal).toBe(0);
    expect(d.clutch).toBe(1);
  });

  it('may only crank in neutral or with the clutch down', () => {
    const d = new ManualDrivetrain(V);
    expect(d.mayCrank).toBe(true);
    run(d, 0.5, { clutchHeld: true });
    d.select(2);
    expect(d.mayCrank).toBe(true);
    run(d, 2, {});
    expect(d.mayCrank).toBe(false);
  });

  it('labels the gates', () => {
    expect([-1, 0, 1, 2, 3].map(gearLabel)).toEqual(['R', 'N', '1', '2', '3']);
  });
});

describe('drive', () => {
  const inGear = (gear) => {
    const d = new ManualDrivetrain(V);
    run(d, 0.5, { clutchHeld: true });
    d.select(gear);
    return d;
  };

  it('gives no drive in neutral or with the clutch down', () => {
    expect(run(new ManualDrivetrain(V), 1, { throttle: 1 }).driveForce).toBe(0);
    const d = inGear(1);
    run(d, 0.2, { clutchHeld: true, throttle: 1 });
    expect(d.driveForce).toBe(0);
  });

  it('holds the vehicle back going downhill off the throttle, most in first and nothing within the gear\'s speed', () => {
    const hold = (gear, speed) => -run(inGear(gear), 2, { forwardSpeed: speed }).driveForce;
    const eb = (speed) => V.engineBrakeForce * Math.min(1, speed / 2);
    expect(hold(1, 2.4)).toBeCloseTo(eb(2.4), 0); // at first's top speed: only the plain engine braking
    expect(hold(1, 4.8)).toBeGreaterThan(eb(4.8) + V.mass * 2);
    expect(hold(1, 4.8)).toBeGreaterThan(hold(2, 4.8 * 2) * 1.2); // the same overrun ratio holds back more in first than in second
    expect(hold(1, 4.8)).toBeGreaterThan(hold(3, 8.5 * 2));
    expect(run(inGear(1), 2, { forwardSpeed: 4.8, throttle: 1 }).driveForce).toBeCloseTo(0, 5); // on the throttle it doesn't hold back
  });

  it('is strongest in first and weakest in third at a standstill', () => {
    const force = (gear) => run(inGear(gear), 2, { throttle: 1 }).driveForce;
    expect(force(1)).toBeGreaterThan(force(2));
    expect(force(2)).toBeGreaterThan(force(3));
    expect(force(1)).toBeCloseTo(V.maxDriveForce * G.torque1, -2);
  });

  it('stops pushing at the top speed of the gear', () => {
    const d = inGear(1);
    expect(run(d, 1, { throttle: 1, forwardSpeed: G.topSpeed1 + 0.1 }).driveForce).toBeLessThanOrEqual(0);
    expect(run(d, 1, { throttle: 1, forwardSpeed: G.topSpeed1 * 0.5 }).driveForce).toBeGreaterThan(0);
  });

  it('pushes backwards in reverse', () => {
    expect(run(inGear(-1), 2, { throttle: 1 }).driveForce).toBeLessThan(0);
  });

  it('creeps in first at idle with the clutch out, as a tractor does', () => {
    expect(run(inGear(1), 2, { throttle: 0 }).driveForce).toBeGreaterThan(0);
  });

  it('brakes the engine on a closed throttle while rolling in gear', () => {
    const d = run(inGear(2), 2, { throttle: 0, forwardSpeed: 3 });
    expect(d.driveForce).toBeLessThan(0);
    expect(d.coupled).toBe(true);
  });
});

describe('pulling away', () => {
  const dump = (gear, throttle) => {
    const d = new ManualDrivetrain(V);
    run(d, 0.5, { clutchHeld: true });
    d.select(gear);
    run(d, 3, { clutchHeld: false, throttle });
    return d.engineLoad;
  };

  it('drags the engine harder the higher the gear', () => {
    expect(dump(1, 0)).toBeLessThan(dump(2, 0));
    expect(dump(2, 0)).toBeLessThan(dump(3, 0));
    expect(dump(3, 0)).toBeGreaterThan(0.9);
  });

  it('is eased by opening the throttle', () => {
    expect(dump(3, 1)).toBeLessThan(dump(3, 0) * 0.2);
  });

  it('eases off as it gets up to speed, and is nothing in neutral', () => {
    const d = new ManualDrivetrain(V);
    run(d, 0.5, { clutchHeld: true });
    d.select(3);
    expect(run(d, 2, { forwardSpeed: G.topSpeed3 }).engineLoad).toBeLessThan(0.05);
    d.select(0);
    expect(run(d, 1, {}).engineLoad).toBe(0);
  });

  it('loads the engine when braking in gear while rolling, and not at a standstill', () => {
    const d = new ManualDrivetrain(V);
    run(d, 0.5, { clutchHeld: true });
    d.select(2);
    expect(run(d, 2, { forwardSpeed: 3, brake: 1, throttle: 0.5 }).engineLoad).toBeGreaterThan(0.9);
  });

  it('does nothing with the engine stopped', () => {
    const d = new ManualDrivetrain(V);
    run(d, 0.5, { clutchHeld: true });
    d.select(1);
    const s = run(d, 2, { running: false, throttle: 1 });
    expect(s.driveForce).toBe(0);
    expect(s.engineLoad).toBe(0);
  });
});

describe('false neutral', () => {
  const rolls = (...values) => {
    let i = 0;
    return () => values[Math.min(i++, values.length - 1)];
  };

  it('can miss the gear if the change is rushed, leaving it in neutral', () => {
    const d = new ManualDrivetrain(V, G, rolls(0.1));
    run(d, 0.12, { clutchHeld: true }); // the pedal is down, but only just
    expect(d.canChange).toBe(true);
    expect(d.select(2)).toBe('missed');
    expect(d.gear).toBe(0);
    run(d, 0.3, { clutchHeld: true });
    expect(d.select(2)).toBe('ok'); // held a moment longer, it goes in
  });

  it('goes in cleanly once the pedal has been down a moment', () => {
    const d = new ManualDrivetrain(V, G, rolls(0));
    run(d, 0.5, { clutchHeld: true });
    expect(d.select(2)).toBe('ok');
    expect(d.gear).toBe(2);
  });

  it('goes in when a rushed roll comes up lucky, and for a careful driver whatever the roll', () => {
    const lucky = new ManualDrivetrain(V, G, rolls(0.99));
    run(lucky, 0.12, { clutchHeld: true });
    expect(lucky.select(1)).toBe('ok');
    const careful = new ManualDrivetrain(V, G, rolls(0));
    run(careful, 0.12, { clutchHeld: true });
    expect(careful.select(1, true)).toBe('ok');
  });

  it('never misses neutral, and the timer restarts when the pedal comes up', () => {
    const d = new ManualDrivetrain(V, G, rolls(0));
    run(d, 0.5, { clutchHeld: true });
    expect(d.pedalDown).toBeGreaterThan(0.3);
    run(d, 1, { clutchHeld: false });
    expect(d.pedalDown).toBe(0);
    run(d, 0.12, { clutchHeld: true });
    expect(d.select(0)).toBe('same');
  });
});

describe('a worn gearbox', () => {
  const climbing = { forwardSpeed: 3, throttle: 1, slope: 0.25 };

  function worn(random) {
    const d = new ManualDrivetrain(V, G, random);
    run(d, 0.5, { clutchHeld: true });
    d.select(2);
    d.wear(2, 1);
    run(d, 1, { clutchHeld: false });
    return d;
  }

  it('jumps out of its worn gear under throttle on a climb, once', () => {
    const d = worn(() => 0);
    run(d, 0.1, climbing);
    expect(d.gear).toBe(0);
    expect(d.takeEvent()).toBe('jumped');
    expect(d.takeEvent()).toBe(null);
  });

  it('holds on the level, off the throttle, with the clutch down, or in another gear', () => {
    for (const s of [{ ...climbing, slope: 0 }, { ...climbing, throttle: 0.2 }, { ...climbing, clutchHeld: true }]) {
      const d = worn(() => 0);
      if (s.clutchHeld) run(d, 0.3, { clutchHeld: true }); // the pedal is already down, not just going down
      run(d, 0.3, s);
      expect(d.gear).toBe(2);
    }
    const other = new ManualDrivetrain(V, G, () => 0);
    run(other, 0.5, { clutchHeld: true });
    other.select(3);
    other.wear(2, 1);
    run(other, 1, { clutchHeld: false });
    run(other, 0.3, climbing);
    expect(other.gear).toBe(3);
  });

  it('is rarer when less worn, and a gearbox that is not worn never does it', () => {
    const count = (wear) => {
      let n = 0;
      let seed = 1;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 400; i++) {
        const d = new ManualDrivetrain(V, G, rand);
        run(d, 0.5, { clutchHeld: true });
        d.select(2, true);
        if (wear) d.wear(2, wear);
        run(d, 1, { clutchHeld: false });
        run(d, 1, climbing);
        if (d.gear === 0) n++;
      }
      return n;
    };
    expect(count(0)).toBe(0);
    expect(count(0.5)).toBeGreaterThan(40);
    expect(count(0.5)).toBeLessThan(count(1));
  });
});

describe('which gearbox is worn', () => {
  it('picks one candidate and one of its forward gears above first', () => {
    const cs = [{ id: 'farm300', gears: 4 }, { id: 'hartley', gears: 3 }];
    const seen = new Set();
    for (let i = 0; i < 50; i++) {
      const r = createRandom(i);
      const w = pickWornGearbox(cs, r);
      const c = cs.find((x) => x.id === w.id);
      expect(w.gear).toBeGreaterThanOrEqual(2);
      expect(w.gear).toBeLessThanOrEqual(c.gears);
      expect(w.wear).toBeGreaterThanOrEqual(0.5);
      expect(w.wear).toBeLessThanOrEqual(1);
      seen.add(w.id);
    }
    expect(seen.size).toBe(2);
    expect(pickWornGearbox([], createRandom(1))).toBe(null);
  });
});

describe('gears with no synchromesh (the Tor or Crag)', () => {
  const tor = { ...G, gears: 4, crashGears: 2, crashSpeed: 1 };

  it('crunches and stays put going into first or second on the move, but takes third and fourth', () => {
    const d = new ManualDrivetrain(V, tor);
    run(d, 0.5, { clutchHeld: true });
    expect(d.select(3, true, 6)).toBe('ok');
    expect(d.select(2, true, 4)).toBe('crunch');
    expect(d.gear).toBe(3);
    expect(d.select(1, true, 4)).toBe('crunch');
    expect(d.select(4, true, 6)).toBe('ok');
  });

  it('goes into first or second nearly stopped', () => {
    const d = new ManualDrivetrain(V, tor);
    run(d, 0.5, { clutchHeld: true });
    expect(d.select(1, true, 0.5)).toBe('ok');
    expect(d.select(2, true, 0.8)).toBe('ok');
  });

  it('takes a crash gear on the move after a double-declutch with the revs matched', () => {
    const d = new ManualDrivetrain(V, tor);
    run(d, 0.5, { clutchHeld: true });
    d.select(3, true, 4);
    expect(d.select(0, true, 4)).toBe('ok');
    run(d, 0.8, { clutchHeld: false, forwardSpeed: 4 }); // clutch up in neutral
    run(d, 0.5, { clutchHeld: true, forwardSpeed: 4 });
    expect(d.select(2, true, 4, 0.2)).toBe('mismatch'); // 4 m/s in second (top 4.8) wants about 0.83
    expect(d.gear).toBe(0);
    expect(d.select(2, true, 4, 0.8)).toBe('ok');
    expect(d.gear).toBe(2);
  });

  it('still crunches when it was not through neutral with the clutch up', () => {
    const d = new ManualDrivetrain(V, tor);
    run(d, 0.5, { clutchHeld: true });
    d.select(3, true, 4);
    expect(d.select(2, true, 4, 0.83)).toBe('crunch');
    d.select(0, true, 4);
    expect(d.select(2, true, 4, 0.83)).toBe('crunch'); // neutral, but the clutch never let up
  });

  it('leaves a box with synchromesh alone however fast it is going', () => {
    const d = new ManualDrivetrain(V, { ...G, gears: 4 });
    run(d, 0.5, { clutchHeld: true });
    expect(d.select(1, true, 8)).toBe('ok');
  });
});

describe('low range (#918)', () => {
  const box = { ...G, gears: 4, lowRatio: 0.5 };
  const stoppedWithClutch = () => run(new ManualDrivetrain({ ...V, mass: 1500 }, box), 0.5, { clutchHeld: true });

  it('starts in high, and a box without lowRatio has no low range', () => {
    expect(new ManualDrivetrain(V, box).range).toBe('high');
    const plain = run(new ManualDrivetrain(V, G), 0.5, { clutchHeld: true });
    expect(plain.hasLow).toBe(false);
    expect(plain.selectRange('low')).toBe('none');
    expect(plain.range).toBe('high');
  });

  it('takes every gear to lowRatio of its top speed and divides its torque by it', () => {
    const d = stoppedWithClutch();
    const high = [-1, 1, 2, 3, 4].map((g) => [d.topSpeed(g), d.torque(g)]);
    expect(d.selectRange('low', 0)).toBe('ok');
    [-1, 1, 2, 3, 4].forEach((g, i) => {
      expect(d.topSpeed(g)).toBeCloseTo(high[i][0] * 0.5);
      expect(d.torque(g)).toBeCloseTo(high[i][1] / 0.5);
    });
  });

  it('pulls harder in low first than in high first', () => {
    const pull = (range) => {
      const d = stoppedWithClutch();
      d.selectRange(range, 0);
      d.select(1, true);
      return run(d, 2, { throttle: 1, forwardSpeed: 0 }).driveForce; // from rest, where the gear's speed doesn't come into it
    };
    expect(pull('low')).toBeCloseTo(pull('high') * 2);
  });

  it('holds back harder on the overrun in low', () => {
    const hold = (range) => {
      const d = stoppedWithClutch();
      d.selectRange(range, 0);
      d.select(1, true);
      run(d, 2, {});
      return d.overrunForce(1, d.topSpeed(1) * 1.5, d.topSpeed(1));
    };
    expect(hold('low')).toBeGreaterThan(hold('high') * 1.9);
  });

  it('refuses the change on the move, crunching and staying in high', () => {
    const d = stoppedWithClutch();
    expect(d.selectRange('low', 3)).toBe('crunch');
    expect(d.range).toBe('high');
    expect(d.selectRange('low', -1)).toBe('crunch'); // backing up counts too
    expect(d.range).toBe('high');
  });

  it('refuses the change stopped with the clutch up, and takes it once the clutch is down', () => {
    const d = new ManualDrivetrain(V, box);
    expect(d.selectRange('low', 0)).toBe('crunch');
    expect(d.range).toBe('high');
    run(d, 0.5, { clutchHeld: true });
    expect(d.selectRange('low', 0.1)).toBe('ok');
    expect(d.range).toBe('low');
    expect(d.selectRange('low', 0)).toBe('same');
    expect(d.selectRange('high', 0)).toBe('ok');
  });

  it('shows an L beside the gear on the dash in low', () => {
    expect(gearLabel(1, 'low')).toBe('1L');
    expect(gearLabel(0, 'low')).toBe('NL');
    expect(gearLabel(-1, 'low')).toBe('RL');
    expect(gearLabel(2, 'high')).toBe('2');
    expect(gearLabel(3)).toBe('3');
  });

  it('is on the tractor, the Tor and the Crag, with a ratio each, and nowhere else', () => {
    const withLow = ALL_SPECS.filter((s) => ({ ...G, ...s.gearbox }.lowRatio > 0)).map((s) => s.id).sort();
    expect(withLow).toEqual(['crag', 'hartley', 'tor']);
    for (const s of [HARTLEY_SPEC, TOR_SPEC, CRAG_SPEC]) {
      expect(s.gearbox.lowRatio).toBeGreaterThan(0.2);
      expect(s.gearbox.lowRatio).toBeLessThan(0.6);
    }
    for (const k of ['lowRatio', 'rangeSpeed']) expect(GEARBOX_PARAM_RANGES[k]).toHaveLength(3);
  });
});

describe('G on the transfer lever (#918)', () => {
  it('steps the Tor 2WD, 4WD, 4WD low and back to 2WD', () => {
    let s = { mode: '2wd', range: 'high' };
    const seen = [];
    for (let i = 0; i < 4; i++) {
      s = stepTransfer({ ...s, hasLow: true });
      seen.push(`${s.mode} ${s.range}`);
    }
    expect(seen).toEqual(['4wd high', '4wd low', '2wd high', '4wd high']);
  });

  it('keeps a diff lock in when it goes into low, and is the plain switch without low range', () => {
    expect(stepTransfer({ mode: 'lock', range: 'high', hasLow: true })).toEqual({ mode: 'lock', range: 'low' });
    expect(stepTransfer({ mode: '4wd', range: 'high', hasLow: false })).toEqual({ mode: '2wd', range: 'high' });
  });

  /** A stand-in Tor (or tractor) with the real drivetrain, drive switch and Quad's own key handling. */
  function standIn({ drive = true, speed = 0, clutch = true } = {}) {
    const said = [];
    const gearbox = { ...G, ...TOR_SPEC.gearbox };
    const q = {
      manual: true,
      gearbox,
      forwardSpeed: speed,
      drivetrain: new ManualDrivetrain(V, gearbox),
      drive: drive ? new DriveSwitch({ lock: true }) : null,
      grinds: 0,
      say: (t) => said.push(t),
      said,
    };
    if (clutch) run(q.drivetrain, 0.5, { clutchHeld: true });
    q.changeRange = Quad.prototype.changeRange;
    q.press = () => Quad.prototype.driveKeys.call(q, { wasPressed: (k) => k === 'KeyG' });
    return q;
  }

  it('puts the Tor in 4WD low stopped with the clutch down', () => {
    const q = standIn();
    q.press();
    expect(q.drive.mode).toBe('4wd');
    q.press();
    expect([q.drive.mode, q.drivetrain.range]).toEqual(['4wd', 'low']);
    expect(q.drive.frontDriven).toBe(true);
    q.press();
    expect([q.drive.mode, q.drivetrain.range]).toEqual(['2wd', 'high']);
    expect(q.grinds).toBe(0);
  });

  it('crunches and stays in 4WD high when you try low on the move, and says to stop', () => {
    const q = standIn({ speed: 4 });
    q.press();
    q.press();
    expect([q.drive.mode, q.drivetrain.range]).toEqual(['4wd', 'high']);
    expect(q.grinds).toBe(1);
    expect(q.said.at(-1)).toMatch(/^Crunch! The range only changes stopped/);
  });

  it('crunches stopped with the clutch up, and says to put the clutch down', () => {
    const q = standIn({ clutch: false });
    q.press();
    q.press();
    expect(q.drivetrain.range).toBe('high');
    expect(q.grinds).toBe(1);
    expect(q.said.at(-1)).toMatch(/Clutch down \(hold Shift\) to change the range/);
  });

  it('can only leave low for 2WD the same way: stopped with the clutch down', () => {
    const q = standIn();
    q.press();
    q.press();
    q.forwardSpeed = 3;
    q.press();
    expect([q.drive.mode, q.drivetrain.range]).toEqual(['4wd', 'low']);
    expect(q.grinds).toBe(1);
  });

  it('moves the tractor\'s range lever between high and low', () => {
    const q = standIn({ drive: false });
    q.press();
    expect(q.drivetrain.range).toBe('low');
    q.press();
    expect(q.drivetrain.range).toBe('high');
  });

  it('brings 4WD with low when the panel or console sets the range', () => {
    const q = standIn({ clutch: false });
    setRange(q, 'low');
    expect([q.drive.mode, q.drivetrain.range]).toEqual(['4wd', 'low']);
  });
});
