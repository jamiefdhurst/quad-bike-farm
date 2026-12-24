// The small sounds of using things: picking something up, putting it down, a latch or switch, a page or a board. Made once as samples
// and played at the listener, so every interaction has a sound (.claude/rules/controls.md). Same shape as coinAudio.ts. Pure.

export const USE_CUES = ['pickUp', 'putDown', 'latch', 'paper', 'tap', 'slip', 'pump', 'hiss', 'binMetal', 'binSoft'];

/** How long after a part lands in the scrap bin it bounces once off the scrap (#2190), and how loud that is against the first. */
const BOUNCE = { at: 0.085, level: 0.45 };

interface Cue { body: number[]; noise: number[]; seconds: number }

// What each cue is: a body note (Hz, how fast it dies, level), a click of noise (how fast it dies, how dark, level) and a length.
const CUES: Record<string, Cue | undefined> = {
  pickUp: { body: [210, 38, 0.35], noise: [70, 0.35, 0.5], seconds: 0.18 }, // a light scuff and knock
  putDown: { body: [120, 26, 0.8], noise: [90, 0.2, 0.35], seconds: 0.25 }, // a duller knock
  latch: { body: [1400, 90, 0.3], noise: [160, 0.6, 0.55], seconds: 0.1 }, // a short dry click
  tap: { body: [2600, 55, 0.5], noise: [220, 0.7, 0.4], seconds: 0.12 }, // a spanner rapped on metal
  slip: { body: [900, 20, 0.35], noise: [30, 0.8, 0.6], seconds: 0.22 }, // a spanner skidding off a hex: a bright scrape and a ring
  paper: { body: [0, 1, 0], noise: [18, 0.7, 0.5], seconds: 0.3 }, // a rustle: noise swelling in and fading out
  pump: { body: [140, 22, 0.3], noise: [9, 0.3, 0.55], seconds: 0.4 }, // a foot pump's stroke (#2121): a soft chuff of air pushed through, the barrel's thud under it
  hiss: { body: [0, 1, 0], noise: [6, 0.85, 0.35], seconds: 0.3 }, // air let out of a tyre valve by a thumb (#2121): a thin bright hiss
  binMetal: { body: [1850, 16, 0.4], noise: [28, 0.75, 0.55], seconds: 0.38 }, // an old plug or piston into the scrap bin (#2190): a bright clatter on steel and a bounce
  binSoft: { body: [95, 30, 0.6], noise: [40, 0.15, 0.4], seconds: 0.25 }, // a paper filter or rubber into it: a dull soft thud
};

/** One cue as samples, deterministic. */
export function useSamples(kind: string, rate: number): Float32Array<ArrayBuffer> {
  const c = CUES[kind];
  if (!c) throw new Error(`No such cue: ${kind}`);
  const n = Math.round(rate * c.seconds);
  const out = new Float32Array(n);
  let seed = 4242 + kind.length * 17;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    lp += (noise - lp) * c.noise[1];
    // A rustle wavers as it swells; a stroke of air and a hiss come in over a few hundredths of a second rather than with a click.
    const swell = kind === 'paper' ? Math.min(1, t * 40) * (0.6 + 0.4 * Math.sin(t * 90)) : kind === 'pump' || kind === 'hiss' ? Math.min(1, t * 30) : 1;
    out[i] = Math.sin(2 * Math.PI * c.body[0] * t) * Math.exp(-t * c.body[1]) * c.body[2] + lp * Math.exp(-t * c.noise[0]) * c.noise[2] * swell;
    const b = t - BOUNCE.at; // metal into the bin rings again as it bounces off the scrap, a little higher
    if (kind === 'binMetal' && b > 0) out[i] += Math.sin(2 * Math.PI * c.body[0] * 1.37 * b) * Math.exp(-b * c.body[1] * 1.3) * c.body[2] * BOUNCE.level + lp * Math.exp(-b * c.noise[0]) * c.noise[2] * BOUNCE.level;
  }
  return out;
}
