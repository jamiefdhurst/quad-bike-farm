import { describe, it, expect } from 'vitest';
import { LOW_LOOKS, DEFAULT_LOW_LOOK_PARAMS, LOW_LOOK_PARAM_RANGES, walkRoundLow, diagnosisLow, benchLow, lowTarget } from '../src/npc/lookingLow.js';
import { WALK_FINDINGS } from '../src/npc/walkRound.js';
import { CONDITIONS } from '../src/npc/diagnosis.js';
import { GIRL_JOBS } from '../src/npc/girlBench.js';
import { JOBS } from '../src/workshop/benchJobs.js';

describe('getting down to look (#197)', () => {
  it('the walk-round kneels at a tyre it found, ducks under for the belt or the carb, and crouches at a bowl that wants draining', () => {
    expect(walkRoundLow(['walkPuncture'])).toBe('kneelWheel');
    expect(walkRoundLow(['walkSoftTyre', 'walkCarb'])).toBe('kneelWheel');
    expect(walkRoundLow(['walkBelt'])).toBe('duckUnder');
    expect(walkRoundLow(['walkCable', 'walkCarb'])).toBe('duckUnder');
    expect(walkRoundLow([], { bowl: true })).toBe('crouchLow');
    expect(walkRoundLow(['walkCable'], { bowl: true })).toBe('crouchLow');
  });

  it('a walk-round always gets her down somewhere, as she always squeezes the tyres', () => {
    expect(walkRoundLow([])).toBe('kneelWheel');
    for (const f of WALK_FINDINGS) expect(LOW_LOOKS[walkRoundLow([f])]).toBeTruthy();
  });

  it('the diagnosis has her down by the engine for a plug, a mixture or wear, and stood for a cold one or one that sounds fine', () => {
    expect(diagnosisLow('fouled')).toBe('duckUnder');
    expect(diagnosisLow('rich')).toBe('duckUnder');
    expect(diagnosisLow('worn')).toBe('duckUnder');
    expect(diagnosisLow('cold')).toBeNull();
    expect(diagnosisLow('fine')).toBeNull();
    for (const c of CONDITIONS) expect(diagnosisLow(c) === null || !!LOW_LOOKS[diagnosisLow(c)]).toBe(true);
  });

  it('the bench has her kneel at the wheel she has off, duck under the carb and crouch at the plug, and stands for the tank and the bars', () => {
    expect(benchLow('tyre', 'off')).toBe('kneelWheel');
    expect(benchLow('tyre', 'patch')).toBe('kneelWheel');
    expect(benchLow('carb', 'bowl')).toBe('duckUnder');
    expect(benchLow('plug', 'out')).toBe('crouchLow');
    expect(benchLow('carb', 'box')).toBeNull();
    for (const step of JOBS.oil.steps) expect(benchLow('oil', step.id)).toBeNull();
    for (const step of JOBS.cable.steps) expect(benchLow('cable', step.id)).toBeNull();
  });

  it('every low bench step is a real step of a job a girl takes on, with a pose', () => {
    const low = GIRL_JOBS.flatMap((kind) => JOBS[kind].steps.map((s) => benchLow(kind, s.id)).filter(Boolean));
    expect(low.length).toBeGreaterThan(8);
    for (const name of low) expect(LOW_LOOKS[name]).toBeTruthy();
    for (const kind of ['plug', 'carb', 'tyre']) expect(JOBS[kind].steps.some((s) => benchLow(kind, s.id))).toBe(true);
  });

  it('each pose gets her down: hips well below standing, a knee down or a squat, and a point low on the quad to look at', () => {
    for (const [name, p] of Object.entries(LOW_LOOKS)) {
      expect(p.drop, name).toBeGreaterThan(0.35);
      expect(p.drop, name).toBeLessThan(0.6);
      expect(p.at[1], name).toBeLessThan(0.6); // no higher than a tyre's top
      expect([null, 'Left', 'Right']).toContain(p.kneel);
    }
    expect(LOW_LOOKS.kneelWheel.kneel).toBeTruthy();
    expect(LOW_LOOKS.crouchLow.kneel).toBeNull();
  });

  it('the point to look at is on the side of the quad she is stood', () => {
    expect(lowTarget('kneelWheel', 1)[0]).toBeGreaterThan(0);
    expect(lowTarget('kneelWheel', -1)[0]).toBeLessThan(0);
    expect(lowTarget('nothing')).toBeNull();
  });

  it('every tunable has a range', () => {
    for (const key of Object.keys(DEFAULT_LOW_LOOK_PARAMS)) expect(LOW_LOOK_PARAM_RANGES[key], key).toHaveLength(3);
  });
});

describe('where she looks on a real quad', () => {
  const wheels = [
    { x: 0.45, z: 0.62, front: true },
    { x: -0.45, z: 0.62, front: true },
    { x: 0.45, z: -0.6 },
    { x: -0.45, z: -0.6 },
  ];
  it('kneels at the front wheel on her own side', () => {
    const [x, y, z] = lowTarget('kneelWheel', 1, wheels);
    expect(x).toBeGreaterThan(0.45); // on the tyre's outer face
    expect(x).toBeLessThan(0.6);
    expect([y, z]).toEqual([LOW_LOOKS.kneelWheel.at[1], 0.62]);
    expect(lowTarget('kneelWheel', -1, wheels)[0]).toBeLessThan(-0.45);
  });
  it('looks under the engine halfway between the axles, in from her side', () => {
    const [x, y, z] = lowTarget('duckUnder', -1, wheels);
    expect(x).toBeLessThan(0);
    expect(y).toBeLessThan(0.4);
    expect(z).toBeCloseTo(0.01, 5);
  });
});
