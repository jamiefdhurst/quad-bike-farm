// The yard's loose tin (#1408): one knock of a roof sheet the wind has lifted, dropping back on its purlin, as a buffer. The sheet flexes up with a low
// bong, strikes the timber (a click, a dull thud and the sheet's own ringing), bounces once or twice, and sometimes chatters for a moment on its loose fixing.
// When it knocks and where it is played from are `AudioHub.knockTin`'s (engineAudio.ts) and `yardBed`'s (world/yardBed.ts).

import type { Random } from '../core/saveData.ts';

/** How many knocks of each kind (with a rattle and without) are made and drawn from, so no two in a row need sound the same. */
export const TIN_SHAPES = 4;

/** The knock's loudness against `yardVolume`: a knock is a single clear event across the yard, not a bed under everything. */
export const TIN_LOUD = 3;

/** A knock, peaking at 0.9: `rattle` adds a short chatter after the bounce. Drawn from `random`, the tin's own stream. */
export function tinKnock(ctx: BaseAudioContext, random: Random, rattle: boolean): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * (rattle ? 0.95 : 0.65));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  // The lift: the sheet bowing up off the purlin, a low bong that swells and goes as the edge lifts.
  const lift = 0.06 + random() * 0.08;
  const bong = 45 + random() * 25;
  for (let i = 0; i < lift * sr && i < len; i++) {
    const t = i / sr;
    d[i] += 0.18 * Math.sin(2 * Math.PI * bong * t) * Math.sin((Math.PI * t) / lift);
  }
  // A strike at `at` s, `amp` loud: a click of noise, the purlin's dull thud and the corrugated sheet's ringing modes, each dying away; `ring` scales how long.
  const thud = 75 + random() * 55;
  const modes = [260 + random() * 120, 610 + random() * 200, 1150 + random() * 300, 2300 + random() * 700];
  const strike = (at: number, amp: number, ring: number): void => {
    const start = Math.floor(at * sr);
    const phase = modes.map(() => random() * Math.PI * 2);
    const decay = [0.09, 0.07, 0.05, 0.02].map((s) => s * ring * (0.8 + random() * 0.4));
    const end = Math.min(len - start, Math.floor(0.4 * ring * sr));
    for (let k = 0; k < end; k++) {
      const t = k / sr;
      let v = 0.7 * Math.sin(2 * Math.PI * thud * t) * Math.exp(-t / (0.05 * ring));
      for (let m = 0; m < modes.length; m++) v += (0.5 - m * 0.1) * Math.sin(2 * Math.PI * modes[m] * t + phase[m]) * Math.exp(-t / decay[m]);
      if (t < 0.004) v += (random() * 2 - 1) * Math.exp(-t / 0.0012);
      d[start + k] += amp * v;
    }
  };
  // The knock, then a bounce or two, smaller each time.
  let at = lift;
  strike(at, 1, 1);
  at += 0.05 + random() * 0.06;
  strike(at, 0.35 + random() * 0.2, 0.7);
  if (random() < 0.3) {
    at += 0.03 + random() * 0.03;
    strike(at, 0.15 + random() * 0.1, 0.5);
  }
  // The rattle: the sheet chattering on its loose fixing, a few quick light taps dying away.
  if (rattle) {
    let amp = 0.28;
    const taps = 3 + Math.floor(random() * 5);
    for (let n = 0; n < taps; n++) {
      at += 0.022 + random() * 0.03;
      strike(at, amp * (0.7 + random() * 0.6), 0.25);
      amp *= 0.78;
    }
  }
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) for (let i = 0; i < len; i++) d[i] *= 0.9 / peak;
  return buf;
}
