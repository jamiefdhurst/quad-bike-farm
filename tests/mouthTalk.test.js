import { describe, it, expect } from 'vitest';
import { MouthTalk, talkOpening, syllableLevel, withTalk, DEFAULT_MOUTH_TALK_PARAMS as P, MOUTH_TALK_PARAM_RANGES } from '../src/npc/mouthTalk.ts';
import { FACE_POSES, Face } from '../src/npc/faceExpression.ts';
import { mouthAt, FACE } from '../src/npc/faceShape.ts';
import { CompanionSounds } from '../src/audio/companionAudio.ts';
import { CompanionVoice } from '../src/npc/companionVoice.ts';

// Loudness (RMS over 20 ms) measured from the recorded lines: a median syllable about 0.045, a loud one about 0.13 (#178).
const QUIET = 0.045;
const LOUD = 0.13;
const SHOUT = LOUD * 1.6; // shoutGain

/** Runs the mouth at 60 fps on `level` for `seconds`, returning the opening. */
const run = (m, level, seconds, opts) => {
  let o = m.open;
  for (let t = 0; t < seconds; t += 1 / 60) o = m.update(1 / 60, level, opts);
  return o;
};

describe("her mouth's opening from her voice's loudness", () => {
  it('stays shut under the floor, a mutter barely opens it, a loud syllable more and a shout most', () => {
    expect(talkOpening(0)).toBe(0);
    expect(talkOpening(P.talkFloor * 0.9)).toBe(0);
    const quiet = talkOpening(QUIET);
    const loud = talkOpening(LOUD);
    const shout = talkOpening(SHOUT);
    expect(quiet).toBeGreaterThan(0);
    expect(quiet).toBeLessThan(0.2);
    expect(loud).toBeGreaterThan(quiet * 2.5);
    expect(shout).toBeGreaterThan(loud);
    expect(shout).toBeCloseTo(P.talkMost, 5);
  });

  it('is never wider than a laugh, whatever the level', () => {
    expect(talkOpening(10)).toBe(P.talkMost);
    expect(P.talkMost).toBeLessThanOrEqual(FACE_POSES.laugh.open);
    expect(MOUTH_TALK_PARAM_RANGES.talkMost[1]).toBeLessThanOrEqual(FACE_POSES.laugh.open);
    // Laid over a laugh, talking can't open it further.
    const laid = withTalk({ ...FACE_POSES.laugh }, P.talkMost);
    expect(laid.open).toBe(FACE_POSES.laugh.open);
    expect(withTalk({ open: 0.9 }, 1).open).toBeLessThanOrEqual(1);
  });

  it('opens quickly on a loud syllable and closes a little slower', () => {
    const m = new MouthTalk();
    const target = talkOpening(LOUD);
    const opened = run(m, LOUD, 0.05);
    expect(opened).toBeGreaterThan(target * 0.85);
    const closing = new MouthTalk();
    closing.open = target;
    const left = run(closing, 0, 0.05);
    // After the same time, closing has gone less of the way than opening did.
    expect(target - left).toBeLessThan(opened);
    expect(P.talkOpenSeconds).toBeLessThan(P.talkCloseSeconds);
  });

  it('shuts between words: silence closes it within its close time and a bit', () => {
    const m = new MouthTalk();
    run(m, SHOUT, 0.2);
    expect(m.open).toBeGreaterThan(0.6);
    expect(run(m, 0, P.talkCloseSeconds * 2)).toBeLessThan(0.02);
    expect(run(m, 0, 0.5)).toBe(0);
  });

  it('is shut under a helmet however loud she is', () => {
    const m = new MouthTalk();
    run(m, LOUD, 0.2);
    expect(m.open).toBeGreaterThan(0.3);
    expect(m.update(1 / 60, SHOUT, { helmet: true })).toBe(0);
    expect(run(m, SHOUT, 0.5, { helmet: true })).toBe(0);
  });

  it('shares one live tuning between both girls, as the panel sets it', async () => {
    const { TALK_PARAMS } = await import('../src/npc/mouthTalk.ts');
    expect(new MouthTalk().p).toBe(TALK_PARAMS);
    expect(new MouthTalk().p).toBe(new MouthTalk().p);
    expect(TALK_PARAMS).toEqual(P);
  });

  it('can be held open from the panel to look at, no wider than talking goes, and let go', () => {
    const m = new MouthTalk();
    m.held = 0.4;
    expect(run(m, 0, 0.3)).toBeCloseTo(0.4, 2);
    m.held = 5;
    expect(run(m, 0, 0.3)).toBeCloseTo(P.talkMost, 2);
    expect(m.update(1 / 60, 0, { helmet: true })).toBe(0);
    m.held = null;
    expect(run(m, 0, 0.5)).toBe(0);
  });

  it('shows a little of her upper teeth with it, and leaves the rest of her face as it was', () => {
    const face = new Face().update(1 / 60, { mood: 0.8 });
    const laid = withTalk(face, 0.4);
    expect(laid.teeth).toBeCloseTo(0.4 * P.talkTeeth, 5);
    expect(laid.curve).toBe(face.curve);
    expect(face.open).toBe(0); // her eased face itself is untouched
  });
});

describe("a line said by the browser's voice", () => {
  it('keeps a syllable rhythm, shut between syllables and as loud as a recorded line at most', () => {
    const levels = Array.from({ length: 200 }, (_, i) => syllableLevel(i / 100));
    expect(Math.min(...levels)).toBe(0);
    expect(Math.max(...levels)).toBeGreaterThan(LOUD * 0.6);
    expect(Math.max(...levels)).toBeLessThanOrEqual(LOUD);
    const shut = levels.filter((l) => talkOpening(l) === 0).length;
    expect(shut).toBeGreaterThan(40); // gaps between syllables
  });
});

describe("her mouth's shape as she talks", () => {
  const dome = (x, y) => 0.33 - 2 * x * x - 0.5 * (y - 0.16) ** 2;
  const n = FACE.mouthColumns;
  const mid = (n - 1) / 2;
  const at = (m, row, c = mid) => m.positions[row * n + c];
  const shut = mouthAt({}, dome);
  const talking = mouthAt(withTalk({}, P.talkMost), dome);

  it('opens mostly downward, the upper lip barely moving', () => {
    const up = at(talking, 1)[1] - at(shut, 1)[1]; // the upper lip's line
    const down = at(shut, 5)[1] - at(talking, 5)[1]; // the lower lip's
    expect(down).toBeGreaterThan(up * 2);
    expect(up).toBeLessThan(FACE.mouthOpen * 0.25);
  });

  it('keeps the corners where they were while the middle opens', () => {
    for (const row of [1, 5]) {
      for (const c of [0, n - 1]) {
        expect(at(talking, row, c)[0]).toBeCloseTo(at(shut, row, c)[0], 6);
        expect(at(talking, row, c)[1]).toBeCloseTo(at(shut, row, c)[1], 6);
      }
    }
  });

  it('shows a dark inside laid on her face, not a hole through her head', () => {
    const inside = talking.positions.filter((_, i) => talking.part[i] === 'inside');
    expect(inside.length).toBeGreaterThan(0);
    for (const [x, y, z] of inside) expect(z).toBeGreaterThan(dome(x, y));
    // The dark has height when she talks: under the teeth to the lower lip.
    expect(at(talking, 4)[1] - at(talking, 5)[1]).toBeCloseTo(0, 3);
    expect(at(talking, 3)[1] - at(talking, 4)[1]).toBeGreaterThan(0.01);
  });
});

describe('her voice read for her mouth', () => {
  it('reads nothing when nothing is playing, and the RMS of the analyser while a line is', () => {
    const s = new CompanionSounds({ ctx: null });
    expect(s.level()).toBe(0);
    s.active = { analyser: { fftSize: 4, getFloatTimeDomainData: (b) => b.set([0.2, -0.2, 0.2, -0.2]) } };
    expect(s.level()).toBeCloseTo(0.2, 6);
  });

  it("gives her voice's loudness: the recording's, or a syllable rhythm for a line the browser says", () => {
    const loudness = (v) => CompanionVoice.prototype.loudness.call(v);
    expect(loudness({ synthLine: null, sounds: { level: () => 0.1 } })).toBe(0.1);
    expect(loudness({ synthLine: { t: 0.06, seconds: 2 }, sounds: { level: () => 0 } })).toBeCloseTo(syllableLevel(0.06), 9);
    expect(loudness({ synthLine: null, sounds: {} })).toBe(0);
  });

  it("moves her mouth through a line the browser says, and stops at its end, when cut off or when a recording takes over", () => {
    const make = (speechSays = true, recorded = 0) => {
      const v = Object.create(CompanionVoice.prototype);
      Object.assign(v, {
        params: { voiceRaiseMax: 2.5, voiceRaisePerMetre: 0.1, shoutGain: 1.6, voiceVolume: 1, voiceRange: 40, speechRate: 1, speechPitch: 1 },
        soundParams: { muted: true, masterVolume: 0 },
        head: { distanceTo: () => 2 },
        listener: {},
        companion: { chance: () => () => 0.5 },
        name: 'Amy',
        chatter: { holdFor() {}, lines: {} },
        floor: { left: 0 },
        caption() {},
        speech: { stop() {}, say: () => speechSays },
        sounds: { say: () => recorded, play: () => 1, stop() {}, level: () => 0 },
      });
      return v;
    };
    const v = make();
    const seconds = v.speak('Not recorded, this one.');
    // Somewhere in its first quarter second a syllable is loud enough to open her mouth.
    let loudest = 0;
    for (let i = 0; i < 15; i++) { v.tickSynthLine(1 / 60); loudest = Math.max(loudest, v.loudness()); }
    expect(talkOpening(loudest)).toBeGreaterThan(0.2);
    v.tickSynthLine(seconds);
    expect(v.synthLine).toBeNull();
    expect(v.loudness()).toBe(0);
    // Cut off mid-line.
    v.speak('Not recorded, this one.');
    v.cut();
    expect(v.synthLine).toBeNull();
    // No woman's voice: only the caption, and her mouth stays shut.
    const silent = make(false);
    silent.speak('Not recorded, this one.');
    expect(silent.synthLine).toBeNull();
    // A recorded line or a sound after it takes over from the clock.
    const then = make();
    then.speak('Not recorded, this one.');
    then.sounds.say = () => 1.2;
    then.speak('Recorded.');
    expect(then.synthLine).toBeNull();
    then.sounds.say = () => 0;
    then.speak('Not recorded, this one.');
    then.speak({ sound: 'sigh' });
    expect(then.synthLine).toBeNull();
  });
});
