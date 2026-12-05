import { describe, it, expect } from 'vitest';
import { groundFeel, windOn, gaitTargets, puddleDodge, GroundGait, slipPhase, slipSeconds, describeGait, DEFAULT_GAIT_PARAMS as P } from '../src/npc/groundGait.js';

const GRASS = { grass: 1 };
const STONY = { stone: 0.8, dirt: 0.2 };
const TARMAC = { tarmac: 1 };
const still = { strong: 0, into: 0, from: 0 };

/** A walk of `steps` footfalls at `stride` apart, a frame per step; returns the slips. */
function walk(g, steps, ctx) {
  const slips = [];
  for (let i = 0; i < steps; i++) {
    const ev = g.update(0.4, { moved: P.stride, ...ctx }, P);
    if (ev?.slip) slips.push(ev.slip);
    // Let a slip play out before the next step.
    while (g.slip) g.update(0.1, { moved: 0, ...ctx }, P);
  }
  return slips;
}

/** A random that walks round a list. */
const seq = (...v) => {
  let i = 0;
  return () => v[i++ % v.length];
};

describe('what is underfoot', () => {
  it('feels stony ground, mud and a steep slope as rough, and dry grass as neither rough nor slippery', () => {
    expect(groundFeel(GRASS)).toEqual({ rough: 0, slippery: 0 });
    expect(groundFeel(STONY).rough).toBeGreaterThan(0.8);
    expect(groundFeel({ mud: 0.6, grass: 0.4 }).rough).toBeGreaterThan(0.4);
    expect(groundFeel(GRASS, { grade: 0.3 }).rough).toBeGreaterThan(0.6);
  });

  it('is slippery with frost, most on tarmac, and on soaked grass, but not under a roof', () => {
    const iceRoad = groundFeel(TARMAC, { frost: 1 }).slippery;
    const iceGrass = groundFeel(GRASS, { frost: 1 }).slippery;
    expect(iceRoad).toBe(1);
    expect(iceGrass).toBeGreaterThan(0.3);
    expect(iceGrass).toBeLessThan(iceRoad);
    expect(groundFeel(GRASS, { wet: 1 }).slippery).toBeCloseTo(P.slipWetGrass);
    expect(groundFeel(TARMAC, { wet: 1 }).slippery).toBe(0); // wet tarmac grips a boot
    expect(groundFeel({ concrete: 1 }, { frost: 1, covered: true }).slippery).toBe(0);
  });
});

describe('her walk on the ground', () => {
  it('on rough ground: arms out, slower, shorter steps and her head down; on dry grass an ordinary walk', () => {
    const flat = gaitTargets(groundFeel(GRASS), still);
    expect(flat).toEqual({ arms: 0, hunch: 0, lean: 0, head: 0, pace: 1, steps: 1 });
    const rough = gaitTargets(groundFeel(STONY), still);
    expect(rough.arms).toBeGreaterThan(0.3);
    expect(rough.pace).toBeLessThan(0.7);
    expect(rough.steps).toBeGreaterThan(1.2);
    expect(rough.head).toBeGreaterThan(0.1);
    expect(rough.hunch).toBe(0);
  });

  it('on ice the same care, arms out and slow', () => {
    const ice = gaitTargets(groundFeel(TARMAC, { frost: 1 }), still);
    expect(ice.arms).toBeCloseTo(P.armsOut);
    expect(ice.pace).toBeCloseTo(P.slowest);
  });

  it('eases into the change over a moment rather than snapping', () => {
    const g = new GroundGait(() => 0.99);
    g.update(0.05, { feel: groundFeel(STONY), wind: still, moved: 0 }, P);
    expect(g.now.arms).toBeGreaterThan(0);
    expect(g.now.arms).toBeLessThan(0.3 * P.armsOut);
    for (let i = 0; i < 60; i++) g.update(0.05, { feel: groundFeel(STONY), wind: still, moved: 0 }, P);
    expect(g.now.arms).toBeGreaterThan(0.9 * gaitTargets(groundFeel(STONY), still).arms);
    for (let i = 0; i < 60; i++) g.relax(0.05, P);
    expect(g.now.arms).toBeLessThan(0.01);
  });
});

describe('a strong wind', () => {
  // She walks north (+z, heading 0); her left is +x.
  const storm = (x, z) => ({ x, z, strength: 3 });

  it('an ordinary day\'s wind does nothing to her walk', () => {
    const w = windOn(0, { x: 0, z: -0.76, strength: 1 });
    expect(w.strong).toBe(0);
    expect(gaitTargets(groundFeel(GRASS), w)).toEqual({ arms: 0, hunch: 0, lean: 0, head: 0, pace: 1, steps: 1 });
  });

  it('walking into it she hunches right over and is slowed', () => {
    const w = windOn(0, storm(0, -2)); // blowing south, in her face
    expect(w.strong).toBe(1);
    expect(w.into).toBeCloseTo(1);
    const t = gaitTargets(groundFeel(GRASS), w);
    expect(t.hunch).toBeCloseTo(P.hunch);
    expect(t.pace).toBeCloseTo(P.windSlow);
  });

  it('with it at her back she hunches less and isn\'t slowed', () => {
    const t = gaitTargets(groundFeel(GRASS), windOn(0, storm(0, 2)));
    expect(t.hunch).toBeGreaterThan(0);
    expect(t.hunch).toBeLessThan(0.5 * P.hunch);
    expect(t.pace).toBe(1);
  });

  it('across her she leans into it: left into a wind from her left, right into one from her right', () => {
    const fromLeft = windOn(0, storm(-2, 0)); // blowing towards -x, her right: from her left
    expect(fromLeft.from).toBeCloseTo(1);
    expect(gaitTargets(groundFeel(GRASS), fromLeft).lean).toBeGreaterThan(0.1);
    expect(gaitTargets(groundFeel(GRASS), windOn(0, storm(2, 0))).lean).toBeLessThan(-0.1);
  });
});

describe('picking round puddles', () => {
  const water = 1.36;
  const target = { x: 0, z: 20 };

  it('turns her aside for a puddle in her way, and not for one off her line, behind her or that she is going to', () => {
    const ahead = puddleDodge({ x: 0, z: 0 }, 0, target, [{ x: 0.3, z: 3 }], water);
    expect(ahead.turn).toBeLessThan(-0.2); // it's a little to her left, so she goes right
    expect(ahead.picking).toBeGreaterThan(0);
    expect(puddleDodge({ x: 0, z: 0 }, 0, target, [{ x: -0.3, z: 3 }], water).turn).toBeGreaterThan(0.2);
    expect(puddleDodge({ x: 0, z: 0 }, 0, target, [{ x: 4, z: 3 }], water).turn).toBe(0);
    expect(puddleDodge({ x: 0, z: 0 }, 0, target, [{ x: 0, z: -3 }], water).turn).toBe(0);
    expect(puddleDodge({ x: 0, z: 0 }, 0, target, [{ x: 0, z: 9 }], water).turn).toBe(0); // too far off to bother yet
    expect(puddleDodge({ x: 0, z: 0 }, 0, { x: 0, z: 3 }, [{ x: 0, z: 3 }], water).turn).toBe(0);
  });

  it('walked through, her path goes round the water and never into it', () => {
    const puddles = [{ x: 0.2, z: 6 }];
    const pos = { x: 0, z: 0 };
    let heading = 0;
    let closest = Infinity;
    let picked = 0;
    for (let i = 0; i < 400 && pos.z < 19; i++) {
      const desired = Math.atan2(target.x - pos.x, target.z - pos.z);
      const d = puddleDodge(pos, desired, target, puddles, water);
      picked = Math.max(picked, d.picking);
      heading += (desired + d.turn - heading) * 0.3; // she turns towards it over a few frames, as walkToward does
      pos.x += Math.sin(heading) * 0.06;
      pos.z += Math.cos(heading) * 0.06;
      closest = Math.min(closest, Math.hypot(pos.x - 0.2, pos.z - 6));
    }
    expect(pos.z).toBeGreaterThan(18); // she got past it
    expect(closest).toBeGreaterThan(water);
    expect(picked).toBeGreaterThan(0.5);
    // A puddle with its own size (the yard's standing water) is gone round by its own edge.
    expect(puddleDodge({ x: 0, z: 0 }, 0, target, [{ x: 2, z: 3, r: 2.5 }], water).turn).toBeLessThan(0);
  });

  it('picking round one, she slows a little and watches her feet', () => {
    const t = gaitTargets(groundFeel(GRASS), still, 1);
    expect(t.pace).toBeLessThan(1);
    expect(t.head).toBeGreaterThan(0.1);
  });
});

describe('a slip on ice or wet grass', () => {
  it('never comes on dry ground, however far she walks', () => {
    const g = new GroundGait(() => 0);
    expect(walk(g, 500, { feel: groundFeel(GRASS), wind: still })).toEqual([]);
  });

  it('comes now and then on ice, and more often than on wet grass', () => {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const onIce = walk(new GroundGait(rnd), 2000, { feel: groundFeel(TARMAC, { frost: 1 }), wind: still, catches: 0.7 });
    const onWetGrass = walk(new GroundGait(rnd), 2000, { feel: groundFeel(GRASS, { wet: 1 }), wind: still, catches: 0.7 });
    expect(onIce.length).toBeGreaterThan(20);
    expect(onIce.length).toBeLessThan(200); // now and then, not every few steps
    expect(onWetGrass.length).toBeGreaterThan(0);
    expect(onWetGrass.length).toBeLessThan(onIce.length / 3);
    // Both ways happen at 0.7.
    expect(onIce.some((x) => x.caught)).toBe(true);
    expect(onIce.some((x) => !x.caught)).toBe(true);
  });

  it('is caught or not by her chance of catching it', () => {
    const ice = { feel: groundFeel(TARMAC, { frost: 1 }), wind: still };
    // The first draw slips (under the chance), the second says whether she catches it.
    const caught = new GroundGait(seq(0, 0.5, 0.2)).update(0.4, { ...ice, moved: P.stride, catches: 0.8 }, P);
    expect(caught.slip.caught).toBe(true);
    const down = new GroundGait(seq(0, 0.9, 0.2)).update(0.4, { ...ice, moved: P.stride, catches: 0.8 }, P);
    expect(down.slip.caught).toBe(false);
  });

  it('caught, she is slowed nearly to a stop and walks on; not caught, she goes down, lies a moment and gets up', () => {
    const ice = { feel: groundFeel(TARMAC, { frost: 1 }), wind: still };
    const g = new GroundGait(seq(0, 0.5, 0.2));
    g.update(0.4, { ...ice, moved: P.stride, catches: 1 }, P);
    expect(g.down).toBe(false);
    expect(g.slipPace(P)).toBeLessThan(0.3);
    expect(slipPhase(g.slip, P).phase).toBe('catch');
    g.update(P.catchSeconds + 0.01, { ...ice, moved: 0 }, P);
    expect(g.slip).toBe(null);
    expect(g.slipPace(P)).toBe(1);

    const h = new GroundGait(seq(0, 0.9, 0.2));
    h.update(0.4, { ...ice, moved: P.stride, catches: 0 }, P);
    expect(h.down).toBe(true);
    expect(h.slipPace(P)).toBe(0);
    const phases = [];
    for (let t = 0; t < slipSeconds(false, P) + 0.2; t += 0.1) {
      const ph = slipPhase(h.slip, P);
      if (ph && phases.at(-1) !== ph.phase) phases.push(ph.phase);
      h.update(0.1, { ...ice, moved: 0 }, P);
    }
    expect(phases).toEqual(['down', 'lie', 'up']);
    expect(h.down).toBe(false);
  });

  it('after a slip she takes care for a few steps before another can come', () => {
    const g = new GroundGait(() => 0); // every chance slips
    const slips = walk(g, P.slipCalm + 2, { feel: groundFeel(TARMAC, { frost: 1 }), wind: still });
    expect(slips.length).toBe(2);
  });

  it('jogging on ice slips more than walking', () => {
    let s = 11;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const feel = groundFeel(GRASS, { frost: 1 });
    const walking = walk(new GroundGait(rnd), 3000, { feel, wind: still }).length;
    const jogging = walk(new GroundGait(rnd), 3000, { feel, wind: still, jogging: true }).length;
    expect(jogging).toBeGreaterThan(walking * 1.3);
  });

  it('the debug panel can make her next step slip either way, even on dry ground', () => {
    const g = new GroundGait(() => 0.99);
    g.forced = false;
    expect(describeGait(g)).toContain('goes down');
    const ev = g.update(0.4, { feel: groundFeel(GRASS), wind: still, moved: P.stride }, P);
    expect(ev.slip.caught).toBe(false);
    expect(g.forced).toBe(null);
    expect(describeGait(g)).toContain('going down');
  });
});
