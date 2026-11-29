import { describe, it, expect, beforeAll } from 'vitest';
import { Bodges, BODGE_KINDS, DEFAULT_BODGE_PARAMS as P, canBodge, dealBodges, ODD_TYRE_WHEELS } from '../src/vehicle/bodges.js';
import { setBodge, setOddTyre, oddTyreName } from '../src/debug/vehicleDebug.js';
import { buildGameTree } from '../src/console/gameTree.js';
import { createRandom } from '../src/core/random.js';
import { AMY_SILENCER_LINES, JESS_SILENCER_LINES } from '../src/npc/silencerLines.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { EngineModel } from '../src/engine/engineModel.js';

// A previous owner's bodges (#165): one quad a farm, dealt from the farm's seed, with a loud exhaust, a light bar wired past the key and
// a smaller tyre on one back corner.

// A stand-in quad with the real giveBodges rule: it can have them, and setting them pushes the odd tyre's radius to the physics.
const standInQuad = () => {
  const q = { canBodge: true, bodges: new Bodges(), applied: 0, physics: { applyParams: () => (q.applied += 1) } };
  q.giveBodges = (kinds, tyre) => (q.bodges.set(kinds, tyre), q.physics.applyParams(), true);
  return q;
};

describe('which quads can be bodged', () => {
  let all;
  beforeAll(async () => {
    all = await buildAllModels();
  }, 60000);

  it('is the four-wheeled quads with a front rack, not the racers, the kids\' quad, the tractor, the UTV, the Tor, the Crag or the cars', () => {
    const ids = all.filter(({ spec, model, layout }) => canBodge(spec, { rack: !!model.getObjectByName('rackAnchor'), wheels: layout.wheels.length })).map((a) => a.spec.id);
    expect(ids.sort()).toEqual(['bruin', 'farm300', 'rb300', 'ursa']);
  });
});

describe('dealing the bodges', () => {
  const ids = ['farm300', 'bruin', 'rb300', 'ursa'];

  it('puts them on one vehicle, the same one and the same tyre for the same farm seed', () => {
    for (const seed of [1, 7, 42, 9001]) {
      const a = dealBodges(ids, createRandom(seed ^ 0xb0d6));
      const b = dealBodges(ids, createRandom(seed ^ 0xb0d6));
      expect(a).toEqual(b);
      expect(ids).toContain(a.id);
      expect(ODD_TYRE_WHEELS.map((w) => w.index)).toContain(a.tyre);
    }
  });

  it('lands on different quads on different farms', () => {
    const picked = new Set();
    for (let seed = 0; seed < 60; seed++) picked.add(dealBodges(ids, createRandom(seed ^ 0xb0d6)).id);
    expect(picked.size).toBe(ids.length);
  });

  it('deals nothing on a farm with no quad that could have them', () => {
    expect(dealBodges([], createRandom(3))).toBe(null);
  });

  it('gives that quad all three', () => {
    const q = standInQuad();
    q.giveBodges(BODGE_KINDS, 3);
    expect(BODGE_KINDS.every((k) => q.bodges.has(k))).toBe(true);
    expect(q.bodges.tyre).toBe(3);
  });
});

describe('the loud exhaust', () => {
  it('is louder and gives a little more drive, and a quad without it is as it was', () => {
    const b = new Bodges();
    expect([b.exhaustLoud, b.driveFactor]).toEqual([0, 1]);
    b.set(['exhaust']);
    expect(b.exhaustLoud).toBe(P.exhaustLoud);
    expect(b.exhaustLoud).toBeGreaterThan(0);
    expect(b.driveFactor).toBeCloseTo(1 + P.exhaustDrive);
  });

  it('makes the engine louder, short of a silencer taken off', () => {
    const e = new EngineModel({}, { random: () => 0.5 });
    const quiet = e.exhaustLoud;
    const b = new Bodges();
    b.set(['exhaust']);
    e.bodgeLoud = b.exhaustLoud; // as quad.js sets it each frame
    expect(e.exhaustLoud).toBeGreaterThan(quiet);
    expect(e.exhaustLoud).toBeLessThan(1);
    e.silencerOff = true;
    expect(e.exhaustLoud).toBe(1);
  });

  it('has lines from both girls, Amy against it and Jess for it', () => {
    expect(AMY_SILENCER_LINES.bodgeExhaust.lines.length).toBeGreaterThan(2);
    expect(JESS_SILENCER_LINES.bodgeExhaust.length).toBeGreaterThan(2);
  });
});

describe('the light bar', () => {
  const run = (b, keyOn, seconds = 1, battery = 0.8) => {
    let took = 0;
    for (let t = 0; t < seconds; t += 1 / 60) took += b.updateBar(1 / 60, { keyOn, battery });
    return took;
  };

  it('lights with its toggle on and the key off, and goes dark when the key goes on', () => {
    const b = new Bodges();
    b.set(['lightBar']);
    expect(b.toggleBar()).toBe(true);
    run(b, false);
    expect(b.barLevel).toBe(1);
    run(b, true);
    expect(b.barLevel).toBe(0);
  });

  it('stays dark with its toggle off, or with a flat battery', () => {
    const b = new Bodges();
    b.set(['lightBar']);
    run(b, false);
    expect(b.barLevel).toBe(0);
    b.toggleBar();
    run(b, false, 1, 0);
    expect(b.barLevel).toBe(0);
  });

  it('runs the battery down while it is lit', () => {
    const b = new Bodges();
    b.set(['lightBar']);
    b.toggleBar();
    expect(run(b, false, 10)).toBeGreaterThan(P.barDrain * 8);
    expect(run(b, true, 10)).toBeLessThan(P.barDrain * 0.5);
  });

  it('has no toggle on a quad without one', () => {
    expect(new Bodges().toggleBar()).toBe(null);
  });
});

describe('the odd tyre', () => {
  it('is smaller than the others and pulls the bars to its own side once moving', () => {
    const b = new Bodges();
    b.set(['oddTyre'], 2); // rear left
    expect(b.tyreScale(2)).toBe(P.tyreScale);
    expect(b.tyreScale(3)).toBe(1);
    expect(b.tyrePull(0)).toBe(0);
    expect(b.tyrePull(10)).toBeCloseTo(P.tyrePull); // positive is left
    b.set(['oddTyre'], 3);
    expect(b.tyrePull(10)).toBeCloseTo(-P.tyrePull);
  });
});

describe('in the Vehicles tab and the console', () => {
  it('can be given and taken away with setBodge and setOddTyre', () => {
    const q = standInQuad();
    setBodge(q, 'exhaust', true);
    setOddTyre(q, 'rear right');
    expect([q.bodges.has('exhaust'), oddTyreName(q), q.bodges.tyre]).toEqual([true, 'rear right', 3]);
    setBodge(q, 'exhaust', false);
    setOddTyre(q, 'none');
    expect([q.bodges.kinds, oddTyreName(q)]).toEqual([[], 'none']);
    expect(q.applied).toBeGreaterThan(0);
  });

  it('is at vehicle.<id>.quirks: exhaustBodge, lightBar, lightBarOn and oddTyre', () => {
    const q = standInQuad();
    const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep()), apply: () => deep() });
    const standIn = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : deep()) });
    const unit = standIn({ id: 'bruin', name: 'Bruin', spec: { id: 'bruin', dashStyle: 'bruin' }, bodyAge: null, barnFind: null, quad: standIn(q) });
    const quirks = buildGameTree(standIn({ units: [unit], companions: [], weather: {}, podRack: { podOn: () => null } }), {}).children().vehicle.children().bruin.children().quirks.children();
    quirks.exhaustBodge.set(true);
    quirks.lightBar.set(true);
    quirks.lightBarOn.set(true);
    quirks.oddTyre.set('rear left');
    expect([q.bodges.has('exhaust'), q.bodges.has('lightBar'), q.bodges.barOn, q.bodges.tyre]).toEqual([true, true, true, 2]);
    expect([quirks.exhaustBodge.get(), quirks.lightBar.get(), quirks.lightBarOn.get(), quirks.oddTyre.get()]).toEqual([true, true, true, 'rear left']);
    quirks.lightBar.set(false);
    quirks.oddTyre.set('none');
    expect([q.bodges.has('lightBar'), q.bodges.barOn, q.bodges.tyre]).toEqual([false, false, -1]);
  });
});
