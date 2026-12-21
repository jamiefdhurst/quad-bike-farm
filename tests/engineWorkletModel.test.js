import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DEFAULT_AUDIO_PARAMS } from '../src/audio/audioParams.ts';
import { readScript } from '../tools/sourceFiles.mjs';
import { stream } from '../src/core/random.ts';

// The pulse model (#855): firings played from a bank's bare pulses (its idle with the resonances divided out), each burst shortened
// to fit the gap once firings meet, under the resonances put back. The worklet runs with the audio thread's globals, so load it in a
// sandbox that provides them, as the other worklet tests do.
const SR = 48000;
function loadWorklet() {
  const sandbox = { sampleRate: SR, currentFrame: 0, registerProcessor: () => {}, AudioWorkletProcessor: class {} };
  vm.createContext(sandbox);
  const src = readScript('src/audio/engineWorklet.ts');
  vm.runInContext(`${src}\n;Object.assign(this, { RecordedEngine, Biquad, filterChain, runChain });`, sandbox);
  return sandbox;
}

// The rule as the issue gives it, all of the shortening and nothing varied; the game's defaults take part of it (tested below).
const P = { ...DEFAULT_AUDIO_PARAMS, recIdleSource: 'quad', pulseSplit: 1, pulseSteady: 0, pulseModel: true, pulseBurstFollow: 1, pulseRateJitter: 0, pulseModelEq: 0 };

// An idle of 40 back-to-back firings, 60 ms each, over noise (seeded, so the test is the same every run).
function noise(n, seed = 7) {
  const out = new Float32Array(n);
  let s = seed;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) >>> 0;
    out[i] = (s / 2 ** 32) * 2 - 1;
  }
  return out;
}
function bank(model, data = noise(SR * 3)) {
  const grains = [];
  for (let i = 0; i < 40; i++) grains.push({ kind: 'idle', start: 0.01 + i * 0.06, dur: 0.06, tail: 0.002, rpm: 2000, src: 'a', rms: 0.3 });
  return { data, sourceGain: { a: 1 }, crankRpm: 300, grains, oneshots: {}, model };
}
function ready(rec, kind = 'idle') {
  rec.modelFor(kind);
  while (rec.building.length) rec.work(1 << 20);
  return rec.modelFor(kind);
}

describe('the pulse model', () => {
  it("undoes a bank's resonances on its idle and redoing them gives the recording back", () => {
    const { RecordedEngine, Biquad, filterChain, runChain } = loadWorklet();
    const peaks = JSON.parse(readFileSync('public/audio/engine-bank.json', 'utf8')).model['idle/1'].peaks;
    expect(peaks.length).toBeGreaterThan(0);
    const b = bank({ 'idle/1': { peaks, burst: 0.04 } });
    const rec = new RecordedEngine(b, stream(1, 'test'));
    const m = ready(rec);
    expect(m.data.length).toBeGreaterThan(SR * 2);
    // Redone as the processor does it: the same peaks at their own gain, over the bare copy.
    const redo = filterChain(peaks.map((pk) => {
      const f = new Biquad();
      f.set('peaking', pk.f, pk.q, SR, pk.g);
      return f;
    }));
    let err = 0, sig = 0, moved = 0;
    for (let i = 0; i < m.data.length; i++) {
      const x = b.data[m.from + i];
      err += (runChain(redo, m.data[i]) - x) ** 2;
      sig += x * x;
      moved += (m.data[i] - x) ** 2;
    }
    expect(10 * Math.log10(err / sig)).toBeLessThan(-100);
    // And the bare copy is not the recording: the resonances did come out.
    expect(10 * Math.log10(moved / sig)).toBeGreaterThan(-20);
  });

  it('plays a firing at its own speed below the burst point and at the burst over the gap above it', () => {
    const { RecordedEngine } = loadWorklet();
    const rec = new RecordedEngine(bank({ 'idle/1': { peaks: [], burst: 0.02 } }), stream(1, 'test'));
    ready(rec);
    const rateAt = (period) => {
      rec.trigger({ type: 'fire', strength: 1, period }, P, 120 / period, 0);
      return rec.voices[rec.voices.length - 1].rate;
    };
    // Firings 40 ms apart: the 20 ms burst fits, so as recorded.
    expect(rateAt(0.04)).toBeCloseTo(1, 6);
    expect(rateAt(0.025)).toBeCloseTo(1, 6);
    // 10 ms and 5 ms apart: the burst is shortened to fit the gap.
    expect(rateAt(0.01)).toBeCloseTo(2, 6);
    expect(rateAt(0.005)).toBeCloseTo(4, 6);
    // As the game plays it (Jamie's pick by ear): half the shortening in pitch, each firing within 3% of that, none of it below.
    const game = { ...P, pulseBurstFollow: DEFAULT_AUDIO_PARAMS.pulseBurstFollow, pulseRateJitter: DEFAULT_AUDIO_PARAMS.pulseRateJitter };
    expect(game.pulseBurstFollow).toBe(0.5);
    const rates = [];
    for (let k = 0; k < 50; k++) {
      rec.trigger({ type: 'fire', strength: 1, period: 0.005 }, game, 24000, 0);
      rates.push(rec.voices[rec.voices.length - 1].rate);
    }
    expect(Math.min(...rates)).toBeGreaterThanOrEqual(2 * 0.97 - 1e-9);
    expect(Math.max(...rates)).toBeLessThanOrEqual(2 * 1.03 + 1e-9);
    expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(0.02);
    rec.trigger({ type: 'fire', strength: 1, period: 0.04 }, game, 3000, 0);
    expect(rec.voices[rec.voices.length - 1].rate).toBe(1);
    // Firings from the model are summed apart, for the resonances to go back on, and not through the rev EQ.
    const v = rec.voices[rec.voices.length - 1];
    expect(v.bare).toBe(true);
    // The model off plays as before: at its own speed, from the recording.
    rec.trigger({ type: 'fire', strength: 1, period: 0.005 }, { ...P, pulseModel: false }, 24000, 0);
    const off = rec.voices[rec.voices.length - 1];
    expect(off.rate).toBeCloseTo(1, 6);
    expect(off.bare).toBe(false);
    expect(off.lp).toBe(null);
  });

  it('a voice read 4 times faster has nothing above its own Nyquist', () => {
    const { RecordedEngine } = loadWorklet();
    // A tone it keeps (0.03 of the sample rate, played at 0.12) and one above its Nyquist once 4 times faster (0.27, which would fold
    // back down to 0.08).
    const n = SR * 2;
    const data = new Float32Array(n);
    for (let i = 0; i < n; i++) data[i] = 0.5 * Math.sin(2 * Math.PI * 0.03 * i) + 0.5 * Math.sin(2 * Math.PI * 0.27 * i);
    const level = (pulseModel) => {
      const rec = new RecordedEngine({ ...bank({}, data), grains: [] }, stream(1, 'test'));
      const g = { start: 0, len: n - 100, tail: 0, rpm: 2000, kind: 'idle', gain: 1, rms: 0 };
      const period = 0.25;
      rec.playPulse(g, 120 / period, 1, period, 1, { ...P, pulseModel }, 'low', 0, { key: 'idle/1', burst: 4 * period, data, from: 0 });
      expect(rec.voices[0].rate).toBeCloseTo(4, 6);
      const out = [];
      for (let i = 0; i < 8192; i++) {
        rec.sample({});
        out.push(rec.bareOut);
      }
      // Each tone's level in the output (Hann-windowed, from 2,048 samples in, past the fade-in).
      const at = (f) => {
        let re = 0, im = 0;
        for (let i = 0; i < 4096; i++) {
          const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 4096);
          re += out[2048 + i] * w * Math.cos(2 * Math.PI * f * i);
          im += out[2048 + i] * w * Math.sin(2 * Math.PI * f * i);
        }
        return Math.hypot(re, im);
      };
      return 20 * Math.log10(at(0.08) / at(0.12));
    };
    expect(level(true)).toBeLessThan(-45);
    // Without the voice's low-pass (the model off) it folds back nearly as loud as the tone it keeps.
    expect(level(false)).toBeGreaterThan(-15);
  });

  it('puts the resonances back on firings from the bare pulses, and never the rev EQ', () => {
    // The processor's own output path, with the recorded firings stood in for by a click in the bare sum.
    const sandbox = { sampleRate: SR, currentFrame: 0, registerProcessor: () => {}, AudioWorkletProcessor: class { constructor() { this.port = { postMessage: () => {} }; } } };
    vm.createContext(sandbox);
    vm.runInContext(`${readScript('src/audio/engineWorklet.ts')}\n;this.EngineProcessor = EngineProcessor;`, sandbox);
    const peaks = JSON.parse(readFileSync('public/audio/engine-bank.json', 'utf8')).model['idle/1'].peaks;
    const run = (params, withPeaks = peaks) => {
      const proc = new sandbox.EngineProcessor();
      proc.onMessage({ params: { ...P, recBank: 'engine-bank', ...params }, bank: bank({ 'idle/1': { peaks: withPeaks, burst: 0.02 } }) });
      const rec = proc.recorded;
      rec.modelNow = { key: 'idle/1', peaks: withPeaks };
      let t = 0;
      rec.sample = () => {
        rec.bareOut = t++ === 0 ? 0.2 : 0;
        return 0;
      };
      const out = new Float32Array(2048);
      // High revs, so the rev EQ is in full.
      proc.processRecorded(out, out.length, { rpm: 9000, throttle: 0, running: true });
      return out;
    };
    const plain = run({ pulseLowCut: 0, pulseMidBoost: 0 });
    const hard = run({ pulseLowCut: 30, pulseMidBoost: 20 });
    let moved = 0, energy = 0;
    for (let i = 0; i < plain.length; i++) {
      moved += (hard[i] - plain[i]) ** 2;
      energy += plain[i] ** 2;
    }
    expect(energy).toBeGreaterThan(0);
    expect(moved / energy).toBeLessThan(1e-12);
    // With pulseModelEq (the game's half) that share of the rev EQ does reach them.
    const halfEq = run({ pulseLowCut: 30, pulseMidBoost: 20, pulseModelEq: 0.5 });
    let eqMoved = 0;
    for (let i = 0; i < plain.length; i++) eqMoved += (halfEq[i] - plain[i]) ** 2;
    expect(eqMoved / energy).toBeGreaterThan(0.01);
    // And it does go through the peaks: without them the same click comes out otherwise.
    const none = run({ pulseLowCut: 0, pulseMidBoost: 0 }, []);
    let diff = 0;
    for (let i = 0; i < plain.length; i++) diff += (none[i] - plain[i]) ** 2;
    expect(diff / energy).toBeGreaterThan(0.01);
  });
});
