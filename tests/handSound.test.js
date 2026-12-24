import { beforeAll, describe, expect, it, vi } from 'vitest';
import { JOB_SPECS, airByHand, jobSpec } from '../src/workshop/handJob.ts';
import { JOBS } from '../src/workshop/benchJobs.ts';
import { TUNE_KINDS } from '../src/workshop/tuneSteps.ts';
import { stepSound, laidSound, toolSound } from '../src/workshop/handSound.ts';
import {
  HAND_SOUNDS, HOLD_SOUNDS, BURSTS, GRAINS, LIQUIDS, DEFAULT_WORKSHOP_SOUND_PARAMS as P, WORKSHOP_SOUND_PARAM_RANGES, HoldPlan, PourPlan, WorkshopAudio,
  grainSamples, renderBurst, renderHold, readingAt, holdProgress, isHandSound,
} from '../src/audio/workshopAudio.ts';
import { USE_CUES } from '../src/audio/useAudio.ts';
import { holdMeter } from '../src/workshop/holdMeter.ts';
import { stream } from '../src/core/random.ts';
import { vehiclesFor } from './helpers/partReach.js';
import { frame, playStandIn, readGuide, readyFor, settle, takeTool } from './helpers/playByHand.js';

// The sounds of a job by hand (#2191). Jamie, 24 December 2026: "Sounds for pouring, screwing things in, etc. could be better". Never makes a
// sound: the workshop's sounds play only through a hub that is ready, which no test's is, and the stand-in's are spied on.

/** Every step by hand on every vehicle, as the game has them: each job's spec, a tyre's with no compressor too (airByHand), and each variant. */
function everyStep() {
  const out = [];
  for (const [vehicle, v] of Object.entries(JOB_SPECS)) {
    for (const kind of Object.keys(v?.jobs ?? {})) {
      const specs = [jobSpec(vehicle, kind)].filter(Boolean);
      if (TUNE_KINDS.includes(kind)) specs.push(airByHand(specs[0], kind));
      for (const spec of specs) {
        for (const st of JOBS[kind]?.steps ?? []) {
          const a = spec.steps[st.id];
          for (const act of [a, a?.down, a?.up].filter(Boolean)) out.push({ vehicle, kind, step: st, act });
        }
      }
    }
  }
  return out;
}

const RATE = 48000;
const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** Zero crossings a second, over a hundredth of the peak: roughly how high its energy sits. */
function crossings(x, from, to) {
  const floor = peak(x) * 0.01;
  let n = 0;
  let last = 0;
  for (let i = from; i < to; i++) {
    if (Math.abs(x[i]) < floor) continue;
    const sign = Math.sign(x[i]);
    if (last && sign !== last) n++;
    last = sign;
  }
  return n / ((to - from) / RATE);
}
const rms = (x, from = 0, to = x.length) => Math.sqrt(x.subarray(from, to).reduce((s, v) => s + v * v, 0) / Math.max(1, to - from));

describe('which sound each step of a job by hand makes (#2191)', () => {
  const steps = everyStep();
  const found = new Map();
  for (const s of steps) {
    const sound = stepSound(s.step, s.act);
    if (!found.has(sound)) found.set(sound, s);
  }

  it('finds every step, and each kind of step names a sound of its own that exists, or a cue a tyre turn already had', () => {
    expect(steps.length).toBeGreaterThan(3000);
    for (const [sound, s] of found) {
      const ok = isHandSound(sound) || (['pump', 'hiss'].includes(sound) && USE_CUES.includes(sound));
      expect(ok, `${s.vehicle} ${s.kind}.${s.step.id} names ${sound}`).toBe(true);
    }
    // The kinds the issue names, as the specs have them: a screw, a bolt or nut on a spanner and on the socket set, a pour of oil and of
    // coolant, a press, a turn of an adjuster, a cap and a rubber part off and on, anything else off and on, and each tool's own.
    for (const k of ['screw', 'spanner', 'ratchet', 'pourOil', 'pourCoolant', 'press', 'adjuster', 'capOff', 'capOn', 'rubberOff', 'rubberOn', 'partOff', 'partOn', 'air', 'wash', 'handWork', 'footPump', 'rasp', 'hammer', 'lever', 'snip', 'pump', 'hiss']) {
      expect(found.has(k), k).toBe(true);
    }
  });

  it('every step held makes a hold sound that follows its window, and every other a one-off', () => {
    for (const s of steps) {
      const sound = stepSound(s.step, s.act);
      if (s.step.kind === 'hold') expect(HOLD_SOUNDS, `${s.kind}.${s.step.id}`).toContain(sound);
      else if (isHandSound(sound)) expect(BURSTS[sound].length, `${s.kind}.${s.step.id}`).toBeGreaterThan(0);
    }
  });

  it('a screwdriver is a screw, any spanner a spanner, the socket set its ratchet; a pour by its words; a cap pops, rubber squeaks', () => {
    expect(['crossScrewdriver', 'flatScrewdriver', 'spanner10', 'spanner13', 'plugSpanner', 'socketSet'].map(toolSound)).toEqual(['screw', 'screw', 'spanner', 'spanner', 'spanner', 'ratchet']);
    const hold = (text) => ({ id: 'x', text, kind: 'hold' });
    expect(stepSound(hold('Pour the oil in: stop at the line'), { with: 'hand', on: 'tankCap' })).toBe('pourOil');
    expect(stepSound(hold('Pour in coolant: stop at the line'), { with: 'hand', on: 'radiatorCap' })).toBe('pourCoolant');
    const press = { id: 'x', text: 'x', kind: 'press' };
    expect(stepSound(press, { with: 'hand', on: 'tankCap', off: true })).toBe('capOff');
    expect(stepSound(press, { with: 'hand', on: 'tankCap', back: true })).toBe('capOn');
    expect(stepSound(press, { with: 'hand', on: 'plugCap', off: true })).toBe('rubberOff');
    expect(stepSound(press, { with: 'hand', on: 'airFilter', back: true })).toBe('rubberOn');
    expect(stepSound(press, { with: 'hand', on: 'chainGuard', off: true })).toBe('partOff');
    expect(laidSound('plug')).toBe('laidMetal');
    expect(laidSound('tube')).toBe('laidSoft');
    expect(laidSound('piston')).toBe('laidMetal');
    expect(laidSound('belt')).toBe('laidSoft');
  });
});

describe('the workshop\'s sounds as samples (#2191)', () => {
  it('every grain is made, finite, under full scale and not silent', () => {
    for (const g of GRAINS) {
      const s = grainSamples(g, RATE);
      expect(s.every(Number.isFinite), g).toBe(true);
      expect(peak(s), g).toBeGreaterThan(0.5);
      expect(peak(s), g).toBeLessThanOrEqual(0.81);
    }
  });

  it('every sound has a level in the Tune tab with a range, and its one-off renders', () => {
    for (const k of HAND_SOUNDS) {
      expect(P[k], k).toBeGreaterThan(0);
      const [lo, hi] = WORKSHOP_SOUND_PARAM_RANGES[k];
      expect(P[k]).toBeGreaterThanOrEqual(lo);
      expect(P[k]).toBeLessThanOrEqual(hi);
      expect(peak(renderBurst(k, RATE)), k).toBeGreaterThan(0.05);
    }
  });

  it('a pour rises as the filler comes up, glugs as it goes and drips at the end; oil slower and lower than petrol', () => {
    const plan = (k) => new PourPlan(k, stream(1, 'pour'));
    const centres = (k) => {
      const p = plan(k);
      return [0.1, 0.6, 1.2, 1.6].map((t) => p.step(readingAt(t, 0.9, 1.7), 1 / 60).stream.centre);
    };
    const oil = centres('pourOil');
    for (let i = 1; i < oil.length; i++) expect(oil[i]).toBeGreaterThan(oil[i - 1]); // the note rising as the level comes up
    const petrol = centres('pourPetrol');
    for (let i = 0; i < oil.length; i++) expect(oil[i]).toBeLessThan(petrol[i]); // lower
    expect(LIQUIDS.pourOil.glugEvery).toBeGreaterThan(LIQUIDS.pourPetrol.glugEvery); // slower
    expect(LIQUIDS.pourOil.glugRate).toBeLessThan(LIQUIDS.pourPetrol.glugRate);
    const p = plan('pourOil');
    let glugs = 0;
    for (let t = 0; t < 1.5; t += 1 / 60) glugs += p.step(readingAt(t, 0.9, 1.7), 1 / 60).grains.filter((g) => g.grain === 'glug').length;
    expect(glugs).toBeGreaterThanOrEqual(3);
    expect(p.end().map((g) => g.grain)).toEqual(['drip', 'drip']);
  });

  it('a screw ticks round and creaks once as it comes tight; a spanner turns and knocks; the socket set drives and ratchets back', () => {
    const run = (kind, need = 0.6, limit = 1.3, seconds = 1.1) => {
      const plan = new HoldPlan(kind, stream(1, 'hold'));
      const out = [];
      for (let t = 0; t < seconds; t += 1 / 60) out.push(...plan.step(readingAt(t, need, limit), 1 / 60).map((g) => ({ ...g, t })));
      return out;
    };
    const screw = run('screw');
    expect(screw.filter((g) => g.grain === 'creak')).toHaveLength(1);
    expect(screw.find((g) => g.grain === 'creak').t).toBeGreaterThanOrEqual(0.6); // at the window, not before
    const ticks = screw.filter((g) => g.grain === 'tick' && g.t < 0.6);
    expect(ticks.length).toBeGreaterThan(3);
    expect(ticks.at(-1).rate).toBeGreaterThan(ticks[0].rate); // ringing higher as it tightens
    const spanner = run('spanner');
    expect(spanner.filter((g) => g.grain === 'thread').length).toBe(spanner.filter((g) => g.grain === 'knock').length); // a knock for each quarter turn
    expect(spanner.find((g) => g.grain === 'knock').at).toBeGreaterThan(0);
    const ratchet = run('ratchet');
    expect(ratchet.filter((g) => g.grain === 'clicks').length).toBe(ratchet.filter((g) => g.grain === 'drive').length);
    // Undone, with no window: it cracks free first and never creaks tight after.
    const undo = run('screw', 1, 0);
    expect(undo[0]).toMatchObject({ grain: 'creak', t: expect.any(Number) });
    expect(undo.filter((g) => g.grain === 'creak')).toHaveLength(1);
  });

  it('a hold sounds different short of its window and in it, so good is heard (the renders measured)', () => {
    for (const k of ['screw', 'spanner', 'ratchet']) {
      const x = renderHold(k, RATE, stream(1, k), { need: 0.6, limit: 1.3, seconds: 1.0 });
      const [a, b] = [[0, 0.6 * RATE], [0.6 * RATE, 1.0 * RATE]];
      const level = Math.abs(rms(x, ...b) - rms(x, ...a)) / rms(x, ...a);
      const brightness = Math.abs(crossings(x, ...b) - crossings(x, ...a)) / crossings(x, ...a); // where its energy sits
      expect(Math.max(level, brightness), k).toBeGreaterThan(0.15);
    }
    expect(holdProgress(readingAt(0.3, 0.6, 1.3)).up).toBeCloseTo(0.5, 5);
  });

  it('reads the meter\'s own reading: the same fill, window and zone as holdMeter gives at each moment', () => {
    for (const t of [0.1, 0.5, 0.9, 1.4]) {
      const m = holdMeter(t, 0.6, 1.3);
      const r = readingAt(t, 0.6, 1.3);
      expect(r.fill).toBeCloseTo(m.fill, 9);
      expect(r.band[0]).toBeCloseTo(m.band[0], 9);
      expect(r.band[1]).toBeCloseTo(m.band[1], 9);
      expect(r.zone).toBe(m.zone);
    }
  });

  it('plays nothing and builds nothing through a hub that is not running', () => {
    const w = new WorkshopAudio({ ready: false }, stream(1, 'w'));
    expect(w.attach()).toBe(false);
    w.play('screw');
    w.hold('pourOil', readingAt(0.3, 0.9, 1.7), 1 / 60);
    w.release();
    expect(w.buffers).toBeNull();
  });
});

describe('the sounds of a job by hand in play, the audio stubbed (#2191)', () => {
  let built;
  beforeAll(async () => {
    [built] = await vehiclesFor(['farm300']);
  });

  /** The stand-in with job `kind` begun at the bench on the Farm 300 and played to step `stepId`, its tool in your hands; the sounds spied on. */
  function upTo(kind, stepId) {
    const s = playStandIn(built);
    s.meter = undefined;
    s.game.hud.setMeter = (m) => (s.meter = m);
    readyFor(s, kind);
    s.bench.unit = s.unit;
    s.bench.job = null;
    s.bench.begin(kind);
    if (s.bench.unit) s.bench.close();
    settle(s, 0.6);
    for (let n = 0; n < 12 && s.host.hand?.step?.id !== stepId; n++) s.host.debugStep();
    expect(s.host.hand?.step?.id).toBe(stepId);
    const g = readGuide(s);
    if (g.tool) expect(takeTool(s, g.tool)).toBeNull();
    frame(s);
    s.sounds = { play: vi.spyOn(s.host.sounds, 'play'), hold: vi.spyOn(s.host.sounds, 'hold'), release: vi.spyOn(s.host.sounds, 'release') };
    return s;
  }

  it('the float bowl\'s screws done up: the screw\'s sound each frame, told the very reading the meter shows, and let go after', () => {
    const s = upTo('carb', 'tight');
    const item = s.itemFor('floatBowl');
    s.keys.add('KeyE');
    item.interact();
    const seen = [];
    for (let t = 0; t < 0.9; t += 1 / 20) {
      item.hold(1 / 20);
      frame(s, 1 / 20);
      const call = s.sounds.hold.mock.calls.at(-1);
      expect(call[0]).toBe('screw');
      expect(call[1]).toEqual(s.meter); // the same reading the HUD was given this frame
      seen.push(call[1].zone);
    }
    expect(seen).toContain('short');
    expect(seen).toContain('good');
    const at = s.sounds.hold.mock.calls.at(-1)[3];
    expect(at).not.toBeNull(); // from where the bowl is
    s.keys.delete('KeyE');
    frame(s);
    frame(s);
    expect(s.sounds.release).toHaveBeenCalled();
  });

  it('a press by hand plays its own sound by name: the plug cap pulled off its plug, a rubbery squeak, from where the cap is', () => {
    const s = upTo('plug', 'lead');
    s.itemFor('plugCap').interact();
    frame(s);
    const call = s.sounds.play.mock.calls.find(([n]) => n === 'rubberOff');
    expect(call).toBeDefined();
    expect(call[1]).not.toBeNull();
  });

  it('a stripped thread, a rounded hex, a new part laid ready, an adjuster\'s click and air on the line each play their own by name', () => {
    const s = upTo('carb', 'tight');
    const names = () => s.sounds.play.mock.calls.map(([n]) => n);
    s.host.handle([{ type: 'stripped' }]);
    expect(names()).toContain('stripped');
    s.host.handle([{ type: 'rounded', part: 'floatBowl' }]);
    expect(names()).toContain('rounded');
    s.host.handle([{ type: 'laid', part: 'plug' }]);
    expect(names()).toContain('laidMetal');
    s.host.handle([{ type: 'laid', part: 'tube' }]);
    expect(names()).toContain('laidSoft');
    // A turn's click, done as the step under way says: the step and its spec put in place as a turn on the idle screw, then on a tyre valve.
    const hand = s.host.hand;
    const turn = { id: 'turn', text: 'Turn the idle screw', kind: 'turn' };
    Object.defineProperty(hand, 'step', { get: () => turn, configurable: true });
    Object.defineProperty(hand, 'act', { get: () => ({ with: 'flatScrewdriver', on: 'idleScrew' }), configurable: true });
    s.host.handle([{ type: 'click' }]);
    expect(names().at(-1)).toBe('adjuster');
    Object.defineProperty(hand, 'act', { get: () => ({ with: 'hand', on: 'valve_fl' }), configurable: true });
    s.host.handle([{ type: 'click' }]);
    expect(names().at(-1)).toBe('air');
    expect(s.game.audioHub.useCue).toHaveBeenCalledWith('tap'); // the tool's tap kept beside it
  });

  it('caps a spec flags neither way go by their words, and an old part laid back on the bench knocks for what it is', () => {
    const press = (text) => ({ id: 'x', text, kind: 'press' });
    expect(stepSound(press('Take the tank cap off'), { with: 'hand', on: 'fuelFlap' })).toBe('capOff');
    expect(stepSound(press('Tank cap back on'), { with: 'hand', on: 'tankFiller' })).toBe('capOn');
    expect(stepSound(press('Filler cap on'), { with: 'hand', on: 'oilFiller' })).toBe('capOn');
    for (const s of everyStep().filter((x) => x.step.kind === 'press' && /\bcap\b/i.test(x.step.text) && /^(tankCap|radiatorCap|expansionCap|oilFiller|fuelFlap|tankFiller)$/.test(x.act.on))) {
      expect(stepSound(s.step, s.act), `${s.kind}.${s.step.id}`).toMatch(/^cap(On|Off)$/);
    }
    expect(laidSound('filter')).toBe('laidSoft'); // as oldParts.ts has it: paper
    expect(laidSound('chain')).toBe('laidMetal');
  });

  it('oil poured in on the Farm 300: the oil\'s pour, told how far to the line it is', () => {
    const s = upTo('sump', 'pour');
    const key = s.host.hand.act.on;
    const item = s.itemFor(key);
    s.keys.add('KeyE');
    item.interact();
    for (let t = 0; t < 0.6; t += 1 / 20) {
      item.hold(1 / 20);
      frame(s, 1 / 20);
    }
    const [kind, reading] = s.sounds.hold.mock.calls.at(-1);
    expect(kind).toBe('pourOil');
    expect(reading).toEqual(s.meter);
    expect(reading.fill).toBeGreaterThan(0);
  });
});
