import { describe, it, expect } from 'vitest';
import { VanDriver, gearRpm, axlesCrossed, VAN_GEARS } from '../src/world/vanEngine.js';
import { handbrakeSamples, DEFAULT_VAN_SOUND, VAN_SOUND_RANGES } from '../src/audio/vanAudio.js';

// The post's Crag on the real engine model (#122): Bev works it through the gears from the speed the traffic gives it, and the van's own sounds.

describe('Bev at the wheel', () => {
  it('idles in first with the clutch down while it stands', () => {
    const d = new VanDriver();
    expect(d.update(0.1, 0)).toEqual({ throttle: 0, gearRpm: 0, gearLock: 0, driveLoad: 0 });
    expect(d.gear).toBe(1);
  });

  it('pulls away letting the clutch up, then changes up through the gears as it gathers speed, keeping the revs in a diesel\'s range', () => {
    const d = new VanDriver();
    let speed = 0;
    const gears = new Set();
    let maxRpm = 0;
    let firstLock = null;
    for (let i = 0; i < 400; i++) {
      speed = Math.min(16, speed + 1.6 * 0.05);
      const c = d.update(0.05, speed);
      if (firstLock === null && c.gearLock > 0) firstLock = c.gearLock;
      if (c.gearLock === 1) maxRpm = Math.max(maxRpm, c.gearRpm);
      gears.add(d.gear);
    }
    expect(firstLock).toBeLessThan(0.5); // the clutch comes up gradually
    expect(gears.size).toBeGreaterThanOrEqual(4);
    expect(maxRpm).toBeLessThan(3200);
    expect(d.gear).toBeGreaterThanOrEqual(VAN_GEARS.length - 1); // fourth or top at 16 m/s
  });

  it('shuts the throttle when it slows, and changes down', () => {
    const d = new VanDriver();
    let speed = 14;
    for (let i = 0; i < 40; i++) d.update(0.05, speed);
    const high = d.gear;
    let shut = false;
    for (let i = 0; i < 200; i++) {
      speed = Math.max(2, speed - 4 * 0.05);
      const c = d.update(0.05, speed);
      if (c.throttle === 0) shut = true;
    }
    expect(shut).toBe(true);
    expect(d.gear).toBeLessThan(high);
    expect(gearRpm(10, 3)).toBeGreaterThan(gearRpm(10, 4));
  });

  it('rattles the cattle grid once for each axle that crosses it', () => {
    expect(axlesCrossed(3, 1)).toBe(1); // the front axle (1.33 m ahead of the middle) has gone over
    expect(axlesCrossed(3, -2)).toBe(2);
    expect(axlesCrossed(-2, -3)).toBe(0);
  });
});

describe('the van\'s own sounds', () => {
  it('ratchets the handbrake on in clicks that slow as it tightens, and lets it off in two', () => {
    const on = handbrakeSamples(44100, true);
    const off = handbrakeSamples(44100, false);
    expect(on.length).toBeGreaterThan(off.length);
    const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak(on)).toBeGreaterThan(0.2);
    expect(peak(on)).toBeLessThan(1);
    expect(Array.from(handbrakeSamples(44100, true))).toEqual(Array.from(on)); // the same every time
  });

  it('has a range for every setting', () => {
    for (const k of Object.keys(DEFAULT_VAN_SOUND)) expect(VAN_SOUND_RANGES[k], k).toHaveLength(3);
  });
});

describe('towing a trailer (#1507)', () => {
  it('gives more throttle pulling away and more load all the time with a trailer behind', () => {
    const pull = (towing) => {
      const d = new VanDriver();
      let max = 0;
      let load = 0;
      for (let i = 0; i < 60; i++) {
        const c = d.update(1 / 30, i * 0.05, towing);
        max = Math.max(max, c.throttle);
        load = c.driveLoad;
      }
      return { max, load };
    };
    const alone = pull(false);
    const towing = pull(true);
    expect(towing.max).toBeGreaterThan(alone.max + 0.15);
    expect(towing.load).toBeGreaterThan(alone.load);
    expect(towing.max).toBeLessThanOrEqual(1);
  });
});
