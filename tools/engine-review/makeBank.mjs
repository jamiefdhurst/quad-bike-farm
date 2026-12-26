// Makes a new engine bank out of another engine's recorded idle (#2304), so a vehicle with no recording of its own can sound like a
// different engine without a new source file. Each recorded firing is taken with its recording's resonances divided out (the bare
// pulse, model.mjs) and split into its burst and the mechanical noise under it. Both are changed, each firing is laid into a cycle of
// the new engine's length, and another engine's resonances are put on the whole. Pure: a bank, its samples and a recipe in, a bank and
// samples out, the same every time for the same recipe.

import { runPeaks } from './model.mjs';

const SR = 48000;

/**
 * What a recipe can change, each at the value that leaves the recording's own (`rpm`, `peaks` and `noiseHz` apart).
 *   rpm           engine revs the new idle is laid out at: a cycle is 120 / rpm seconds
 *   pitch         speed each firing is read at: 0.8 is 20% lower and a quarter longer
 *   length        the burst's length after that, against its own: under 1 it dies away sooner, over 1 it hangs on
 *   attack        its opening: under 1 the first 6 ms is softened (a side valve opening slowly), over 1 sharpened
 *   peaks         the resonances put back: the new engine's silencer and body
 *   lowpass       Hz above which the exhaust is taken down (a baffled silencer), to 18 dB under, as some always leaks past; 0 for none
 *   balance       every second firing against the one before it, dB
 *   spread        each firing's strength at random, up to this many dB either way, from a fixed stream
 *   steady        0 leaves each firing's length of cycle as the recording had it, 1 makes them all alike (a governor and a heavy flywheel)
 *   noise         the mechanical noise under the firings (everything above noiseHz that isn't the burst), against the recording's
 *   tick          a valve's tick added at the shut of each valve, against the burst's peak; made from the recording's own noise
 */
export const AS_RECORDED = {
  rpm: 1350, pitch: 1, length: 1, attack: 1, peaks: [], lowpass: 0, balance: 0, spread: 0, steady: 0, noise: 1, noiseHz: 1800, tick: 0, seed: 11,
};

// The same Park-Miller stream the renders use.
function stream(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A second-order low-pass or high-pass run forward and back, so nothing in the firing is moved in time. */
function zeroPhase(x, hz, high = false) {
  const w = (2 * Math.PI * hz) / SR;
  const cos = Math.cos(w);
  const a = Math.sin(w) / (2 * 0.7071);
  const a0 = 1 + a;
  const b0 = (high ? 1 + cos : 1 - cos) / 2 / a0;
  const b1 = ((high ? -1 : 1) * (high ? 1 + cos : 1 - cos)) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - a) / a0;
  const once = (v) => {
    const y = new Float32Array(v.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < v.length; i++) {
      const o = b0 * v[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v[i]; y2 = y1; y1 = o;
      y[i] = o;
    }
    return y;
  };
  return once(once(x).reverse()).reverse();
}

const read = (x, at) => {
  const i = Math.floor(at);
  if (i < 0 || i + 1 >= x.length) return 0;
  return x[i] * (1 - at + i) + x[i + 1] * (at - i);
};

const rmsOf = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

/** Where a firing's burst peaks: the loudest 2 ms of it, in samples from its start. */
function peakAt(x) {
  const w = Math.round(0.002 * SR);
  let e = 0, best = 0, at = 0;
  for (let i = 0; i < x.length; i++) {
    e += x[i] * x[i] - (i >= w ? x[i - w] * x[i - w] : 0);
    if (e > best) [best, at] = [e, i - w / 2];
  }
  return Math.max(0, at);
}

/**
 * The bank. `bank` and `data` are the source's (`data` at 48 kHz, as ladder.mjs reads it), `kind` the idle taken from it and `peaks`
 * its fitted resonances (its `model[...]`.peaks). Returns { bank, data }: the new idle in reading order, its one-shots carried over,
 * and no `model`, which tools/engine-bank-model.mjs's `measure` fits to the result as it does for every bank.
 */
export function makeBank(bank, data, recipe, { kind = 'idle' } = {}) {
  const r = { ...AS_RECORDED, ...recipe };
  const random = stream(r.seed);
  const from = bank.model[`${kind}/1`].peaks;
  const src = bank.grains.filter((g) => g.kind === kind && g.ok !== false).sort((a, b) => a.start - b.start);
  if (!src.length) throw new Error(`no ${kind} firings to make a bank from`);
  const bare = runPeaks(data, from, -1);
  const mech = zeroPhase(bare, r.noiseHz, true);
  const cycles = src.map((g) => g.dur).sort((a, b) => a - b);
  const typical = cycles[cycles.length >> 1];
  const decay = 0.012 * SR; // how fast a burst dies at length 1, for turning `length` into a gain over time

  const pieces = src.map((g, n) => {
    const a = Math.round(g.start * SR);
    const len = Math.round((g.dur + g.tail) * SR);
    const noise = mech.subarray(a, a + len);
    const burst = bare.subarray(a, a + len).map((v, i) => v - noise[i]);
    const own = g.dur / typical;
    const out = new Float32Array(Math.round((120 / r.rpm) * (own * (1 - r.steady) + r.steady) * SR));
    const top = peakAt(burst) / r.pitch;
    // The noise's level over time, so what belongs to the bang (its crack) goes with the burst and only what is left is turned up or down.
    const step = 48;
    const level = Array.from({ length: Math.ceil(len / step) }, (_, k) => rmsOf(noise.subarray(k * step, (k + 1) * step)));
    const floor = [...level].sort((p, q) => p - q)[level.length >> 1];
    const strength = 10 ** (((n % 2 ? r.balance : 0) + (random() * 2 - 1) * r.spread) / 20);
    for (let i = 0; i < out.length; i++) {
      const at = i * r.pitch;
      const past = Math.max(0, i - top);
      const shape = Math.exp(-(past / decay) * (1 / r.length - 1) * 0.5);
      const early = i < 0.006 * SR + top ? r.attack ** (1 - i / (0.006 * SR + top)) : 1;
      const lv = level[Math.min(level.length - 1, Math.floor(at / step))] ?? floor;
      const bed = Math.min(1, floor / (lv + 1e-9)); // the share of the noise here that is the bed, not the bang
      const hiss = read(noise, at);
      out[i] = (read(burst, at) + hiss * (1 - bed)) * Math.min(6, shape) * early * strength + hiss * bed * r.noise;
    }
    // The end of a firing longer than the recording's own is filled from its last stretch of bed, run back and forth, never silence.
    const has = Math.floor(len / r.pitch) - 1;
    if (has < out.length) {
      const span = Math.round(0.01 * SR);
      for (let i = Math.max(span, has - 96); i < out.length; i++) {
        const k = (i - has + 96) % (2 * span);
        const w = Math.min(1, (i - has + 96) / 96);
        out[i] = out[i] * (1 - w) + out[Math.max(0, has - 96 - (k < span ? k : 2 * span - k))] * w;
      }
    }
    return { out, g, top, noise };
  });

  // The valves' ticks: the inlet and exhaust shutting, 40% and 62% round the cycle, each a scrap of the recording's own noise.
  if (r.tick > 0) {
    for (const p of pieces) {
      const peak = p.out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const loud = p.noise.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
      const start = p.noise.findIndex((v) => Math.abs(v) >= loud);
      for (const [where, share] of [[0.4, 1], [0.62, 0.7]]) {
        const at = Math.round((where + (random() - 0.5) * 0.01) * p.out.length);
        for (let i = 0; i < 0.004 * SR && at + i < p.out.length; i++) {
          p.out[at + i] += (p.noise[Math.max(0, start - 24) + i] / loud) * peak * r.tick * share * Math.exp(-i / (0.0009 * SR));
        }
      }
    }
  }

  // Laid end to end in recording order, then through the new silencer as one signal, so its resonances ring from one firing to the next.
  const crossfade = Math.round(0.002 * SR);
  const total = pieces.reduce((s, p) => s + p.out.length, 0);
  let laid = new Float32Array(total + SR);
  let at = 0;
  const grains = [];
  for (const p of pieces) {
    for (let i = 0; i < p.out.length; i++) laid[at + i] += p.out[i] * Math.min(1, i / crossfade, (p.out.length - i) / crossfade);
    grains.push({ kind: 'idle', start: at / SR, dur: p.out.length / SR, tail: 0.003, rpm: +((120 * SR) / p.out.length).toFixed(1), src: 'made' });
    at += p.out.length;
  }
  laid = runPeaks(laid, r.peaks, 1);
  if (r.lowpass > 0) {
    const dull = zeroPhase(laid, r.lowpass);
    laid = laid.map((v, i) => dull[i] + 0.125 * (v - dull[i]));
  }
  // As loud as the idle it was made from, held under full scale.
  const was = rmsOf(Float32Array.from(src.flatMap((g) => [...data.subarray(Math.round(g.start * SR), Math.round((g.start + g.dur) * SR))])));
  const idle = laid.subarray(0, at);
  const gain = Math.min(was / rmsOf(idle), 0.97 / idle.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
  for (let i = 0; i < laid.length; i++) laid[i] *= gain;
  const ends = Math.round(0.05 * SR); // a breath between the idle and the one-shots
  for (const g of grains) g.rms = +rmsOf(laid.subarray(Math.round(g.start * SR), Math.round((g.start + g.dur) * SR))).toFixed(5);

  const shots = Object.entries(bank.oneshots);
  const length = shots.reduce((s, [, o]) => s + Math.round(o.dur * SR) + ends, at + ends);
  const out = new Float32Array(length);
  out.set(laid.subarray(0, Math.min(laid.length, at + ends)));
  const oneshots = {};
  let o = at + ends;
  for (const [name, shot] of shots) {
    const a = Math.round(shot.start * SR);
    const n = Math.round(shot.dur * SR);
    out.set(data.subarray(a, a + n), o);
    oneshots[name] = { ...shot, start: o / SR };
    o += n + ends;
  }
  return {
    bank: { sampleRate: SR, strokes: bank.strokes, crankRpm: bank.crankRpm, readThrough: true, sourceGain: { made: bank.sourceGain[src[0].src] ?? 1 }, grains, oneshots },
    data: out,
  };
}

/** Resonances from pairs of [Hz, Q, dB]. */
export const peaksOf = (list) => list.map(([f, q, g]) => ({ f, q, g }));
