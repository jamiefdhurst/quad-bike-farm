#!/usr/bin/env node
// Renders every sound of a job by hand offline (#2191), before and after, as WAVs to listen to, and prints what each measures: its length,
// its peak and RMS, where its energy sits (the spectral centroid) and, for a hold, how that changes from short of its window to in it.
//
//   node tools/renderHandSounds.mjs <out dir> [<engine wav>]
//
// "After" is the workshop's own sound (src/audio/workshopAudio.ts renderHold and renderBurst) with the cues the game still plays beside it
// (the latch when a hold comes snug and when a step is done). "Before" is what the game played for that kind of step until #2191: the
// jerry can's glug (setPouring in src/audio/engineAudio.ts, emulated here filter for filter) under every hold, a tool's tap every 0.35 s,
// and the latch, putDown or slip cue (useSamples in src/audio/useAudio.ts). Both are at the game's levels before the master volume.
// Given the Farm 300's render from tools/render_engine_sound.mjs (written at half scale), it says each peak against its idle's.
// Then the holds on E elsewhere (#2230), as `<kind>-onE-before.wav` and `-after.wav`: before, the glug alone; after, the sound the hold names,
// held for 3 s while its vessel fills from empty to full (a pour's note rising), then let go.
// Never plays anything.

import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { HAND_SOUNDS, HOLD_SOUNDS, DEFAULT_WORKSHOP_SOUND_PARAMS as P, isPour, renderBurst, renderHold, resonate } from '../src/audio/workshopAudio.ts';
import { useSamples } from '../src/audio/useAudio.ts';
import { DEFAULT_SOUND_PARAMS as S } from '../src/audio/audioParams.ts';
import { stream } from '../src/core/random.ts';

const RATE = 48000;
const [outDir, engineWav] = process.argv.slice(2);
if (!outDir) {
  console.error('usage: node tools/renderHandSounds.mjs <out dir> [<engine wav>]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

/** A hold as the renders play it: a fixing's or work's window, a pour's to its line. */
const HOLD = { need: 0.6, limit: 1.3, seconds: 1.25 };
const POUR = { need: 0.9, limit: 1.7, seconds: 1.3 };
const TURNS = new Set(['screw', 'spanner', 'ratchet']); // the tools whose turning played a tap every 0.35 s
const POUR_VOLUME = 0.12; // the glug's level (pourVolume in audio/audioParams.ts until #2230 took the glug out)
/** The holds on E elsewhere (#2230): the jerry can's pour into a tank, and the sounds new to it. */
const ON_E = ['pourPetrol', 'pourWater', 'feed', 'muck'];
const ON_E_HOLD = { need: 3, limit: 0, seconds: 3 };

function wav(path, samples) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  writeFileSync(path, b);
}

/** A cue of useAudio.ts mixed in at `at` seconds, at the game's useVolume. */
function cue(out, name, at) {
  const s = useSamples(name, RATE);
  const start = Math.round(at * RATE);
  for (let i = 0; i < s.length && start + i < out.length; i++) out[start + i] += s[i] * S.useVolume;
}

/** The jerry can's glug from `from` to `to` seconds, as setPouring plays it: noise through a band-pass at Q 3 whose middle and level jump. */
function glug(out, from, to, random) {
  const n = Math.round((to - from) * RATE);
  const noise = new Float32Array(n).map(() => random() * 2 - 1);
  let f = 700;
  let fTo = 700;
  let g = 0;
  let gTo = 0;
  let timer = 0;
  const y = new Float32Array(n);
  const block = 64;
  for (let i = 0; i < n; i += block) {
    timer -= block / RATE;
    if (timer <= 0) {
      timer = 0.09 + random() * 0.12;
      fTo = 450 + random() * 700;
      gTo = POUR_VOLUME * (0.6 + random() * 0.6);
    }
    f += (fTo - f) * (1 - Math.exp(-(block / RATE) / 0.02));
    g += (gTo - g) * (1 - Math.exp(-(block / RATE) / 0.03));
    const r = resonate(noise.subarray(i, i + block), f, 3, RATE);
    for (let k = 0; k < r.length; k++) y[i + k] = r[k] * g;
  }
  const start = Math.round(from * RATE);
  for (let i = 0; i < n; i++) out[start + i] += y[i];
}

function before(kind, random) {
  const hold = HOLD_SOUNDS.includes(kind);
  const h = isPour(kind) ? POUR : HOLD;
  const out = new Float32Array(Math.round(RATE * (h.seconds + 0.8)));
  if (kind === 'pourPetrol') glug(out, 0, h.seconds, random); // the jerry can's pour, the only petrol there is
  else if (hold) {
    glug(out, 0, h.seconds, random);
    if (TURNS.has(kind)) for (let t = 0.35; t < h.seconds; t += 0.35) cue(out, 'tap', t);
    cue(out, 'latch', h.need); // snug
    cue(out, 'latch', h.seconds); // the step done
  } else if (kind === 'adjuster') cue(out, 'tap', 0.02);
  else if (kind === 'laidMetal' || kind === 'laidSoft') cue(out, 'putDown', 0.02);
  else if (kind === 'stripped' || kind === 'rounded') cue(out, 'slip', 0.02);
  else cue(out, 'latch', 0.02); // every press: the step done
  return out;
}

function after(kind, random) {
  if (!HOLD_SOUNDS.includes(kind)) {
    const out = renderBurst(kind, RATE);
    if (!['adjuster', 'laidMetal', 'laidSoft', 'stripped', 'rounded'].includes(kind)) cue(out, 'latch', 0.02); // the step done, kept
    else if (kind === 'stripped' || kind === 'rounded') cue(out, 'slip', 0.02); // kept beside it
    else if (kind === 'adjuster') cue(out, 'tap', 0.02); // the tool's tap a click, kept beside it
    return out;
  }
  const h = isPour(kind) ? POUR : HOLD;
  const out = renderHold(kind, RATE, random, h);
  if (kind !== 'pourPetrol') {
    cue(out, 'latch', h.need);
    cue(out, 'latch', h.seconds);
  }
  return out;
}

const HANN = Float64Array.from({ length: 1024 }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 1024));
const COS = Float64Array.from({ length: 1024 }, (_, i) => Math.cos((2 * Math.PI * i) / 1024));
const SIN = Float64Array.from({ length: 1024 }, (_, i) => Math.sin((2 * Math.PI * i) / 1024));

/** Peak, RMS and spectral centroid (Hz) of `x` between `from` and `to` seconds. */
function measure(x, from = 0, to = x.length / RATE) {
  const a = Math.round(from * RATE);
  const b = Math.min(x.length, Math.round(to * RATE));
  let peak = 0;
  let sum = 0;
  for (let i = a; i < b; i++) {
    peak = Math.max(peak, Math.abs(x[i]));
    sum += x[i] * x[i];
  }
  const N = 1024;
  let num = 0;
  let den = 0;
  for (let s = a; s + N <= b; s += N) {
    for (let k = 1; k < N / 2; k += 2) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < N; i++) {
        const v = x[s + i] * HANN[i];
        const j = (k * i) % N;
        re += v * COS[j];
        im -= v * SIN[j];
      }
      const m = re * re + im * im;
      num += (m * k * RATE) / N;
      den += m;
    }
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, b - a)), centroid: den > 0 ? num / den : 0 };
}

/** How long it sounds: to the last sample over a thousandth of its peak. */
function length(x) {
  const m = measure(x).peak;
  let last = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > m * 0.001) last = i;
  return last / RATE;
}

let idlePeak = null;
if (engineWav) {
  const b = readFileSync(engineWav);
  const n = (b.length - 44) / 2;
  let peak = 0;
  for (let i = Math.round(0.5 * RATE); i < Math.min(n, 4 * RATE); i++) peak = Math.max(peak, Math.abs(b.readInt16LE(44 + i * 2) / 32767) * 2); // written at half scale
  idlePeak = peak;
  console.log(`Farm 300 idling (0.5 to 4 s of ${engineWav}, at full scale): peak ${peak.toFixed(3)}`);
}

const f = (v, d = 3) => v.toFixed(d);
for (const kind of HAND_SOUNDS.filter((k) => k === 'pourPetrol' || !ON_E.includes(k))) {
  const rows = [];
  for (const [which, make] of [['before', before], ['after', after]]) {
    const x = make(kind, stream(2191, 'render', kind, which));
    const path = join(outDir, `${kind}-${which}.wav`);
    wav(path, x);
    const m = measure(x);
    let line = `${which}: ${f(length(x), 2)} s, peak ${f(m.peak)}${idlePeak ? ` (${f(m.peak / idlePeak, 2)} of the idle's)` : ''}, RMS ${f(m.rms)}, centroid ${Math.round(m.centroid)} Hz`;
    if (HOLD_SOUNDS.includes(kind)) {
      const h = isPour(kind) ? POUR : HOLD;
      const s1 = measure(x, 0, h.need);
      const s2 = measure(x, h.need, h.seconds);
      line += `; short of the window RMS ${f(s1.rms)} at ${Math.round(s1.centroid)} Hz, in it RMS ${f(s2.rms)} at ${Math.round(s2.centroid)} Hz`;
    }
    rows.push(`  ${line}\n    ${path}`);
  }
  console.log(`${kind}\n${rows.join('\n')}`);
}
for (const kind of ON_E) {
  const rows = [];
  for (const which of ['before', 'after']) {
    const random = stream(2230, 'render', kind, which);
    let x;
    if (which === 'before') glug((x = new Float32Array(Math.round(RATE * (ON_E_HOLD.seconds + 0.8)))), 0, ON_E_HOLD.seconds, random);
    else x = renderHold(kind, RATE, random, ON_E_HOLD);
    const path = join(outDir, `${kind}-onE-${which}.wav`);
    wav(path, x);
    const m = measure(x);
    const [s1, s2] = [measure(x, 0, 1), measure(x, 2, 3)];
    rows.push(`  ${which}: ${f(length(x), 2)} s, peak ${f(m.peak)}${idlePeak ? ` (${f(m.peak / idlePeak, 2)} of the idle's)` : ''}, RMS ${f(m.rms)}, centroid ${Math.round(m.centroid)} Hz; `
      + `its first second ${Math.round(s1.centroid)} Hz, its last ${Math.round(s2.centroid)} Hz\n    ${path}`);
  }
  console.log(`${kind} held on E (#2230)\n${rows.join('\n')}`);
}
console.log(`levels before the master volume; the workshop's own at ${JSON.stringify(Object.fromEntries(HAND_SOUNDS.map((k) => [k, P[k]])))}`);
