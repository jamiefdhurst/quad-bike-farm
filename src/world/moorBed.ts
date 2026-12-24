// The Moor's sound (#821): the wind is always stronger up on the open common, and curlews and skylarks call over it in spring. Pure: where you are and the date in,
// how much of each out; the audio is `EngineAudio.setMoor` (`audio/moorAudio.ts`), which follows the way `yardHeard` (yardBed.ts) feeds the yard's tin.

/** Metres east of the lane over which the Moor's sound fades out, on the farm's side of it. */
export const MOOR_FADE = 40;

/** Farm months (0 for January) the curlews and skylarks are calling: March to June (the larks sing on into July). */
export const CURLEW_MONTHS: number[] = [2, 5];
export const LARK_MONTHS: number[] = [2, 6];

/** What the Moor's sound reads of the Moor: its bounds and the lane's edge. */
export interface HeardMoor { bounds: { minX: number; maxX: number; minZ: number; maxZ: number }; laneEdge(z: number): number }

/** How much the curlews and larks are calling, 0..1 each. */
export interface MoorBirds { curlew: number; lark: number }

/** 0..1: how much of the Moor's open sky to play for a listener at (x, z): 1 on the common, fading to 0 over `fade` m past the lane's edge (`moor.laneEdge`), or past its north and south ends. */
export function moorHeard(moor: HeardMoor | null | undefined, x: number, z: number, fade = MOOR_FADE): number {
  if (!moor) return 0; // (a stand-in layout with no Moor)
  const b = moor.bounds;
  const east = Math.max(0, x - moor.laneEdge(z));
  const ends = Math.max(b.minZ - z, 0, z - b.maxZ);
  const west = Math.max(0, b.minX - x);
  return Math.max(0, 1 - Math.hypot(east, ends, west) / fade);
}

const inMonths = ([a, b]: number[], month: number): boolean => month >= a && month <= b;

/** How much the birds are calling on this date and at this darkness (0 night, 1 full dark): none out of season, fewer at dusk and none at night. */
export function moorBirds(date: { month: number }, darkness = 0): MoorBirds {
  const day = 1 - Math.min(1, Math.max(0, (darkness - 0.2) / 0.4));
  return { curlew: inMonths(CURLEW_MONTHS, date.month) ? day : 0, lark: inMonths(LARK_MONTHS, date.month) ? day : 0 };
}

/** The sound params `windHeard` reads (audio/audioParams.ts). */
export interface MoorWindParams { moorWind: number; moorWindCutoff: number; moorWindSwing: number; moorWindSwell: number; moorWhistleFrom: number }

/**
 * The ambient wind for the gust now (0.4 to 1, `EngineAudio.update`'s), how much of the Moor you are on (`moorHeard`, 0..1) and its extra wind (`moorBed`'s
 * `wind`) (#1431): `gain` and `cutoff` for the wind's noise and lowpass, and `whistle` 0..1 for the grass's hiss. Off the Moor the gust moves the cutoff from
 * 300 to 550 Hz as it always has. On it the cutoff sits in one broad band and the gust swells the loudness instead, as wind over open ground does, and the
 * grass hisses on a fixed band only at the top of the strongest gusts: a cutoff swept by the gust over loud noise warbled like a synth.
 */
export function windHeard(gust: number, level: number, extra: number, p: MoorWindParams): { gain: number; cutoff: number; whistle: number } {
  const m = Math.min(1, Math.max(0, level));
  const d = Math.min(1, Math.max(-1, (gust - 0.7) / 0.3)); // where the gust is from its lull (-1) to its top (1)
  const off = 300 + 250 * gust;
  const moor = p.moorWindCutoff * (1 + p.moorWindSwing * d);
  const top = Math.max(0, (gust - p.moorWhistleFrom) / (1 - Math.min(0.99, p.moorWhistleFrom)));
  return {
    gain: gust ** (1 + p.moorWindSwell * m) * (1 + p.moorWind * extra),
    cutoff: off + (moor - off) * m,
    whistle: m * Math.min(1, extra) * top * top,
  };
}

/**
 * What to play for `level` (`moorHeard`), `birds` (`moorBirds`) and the weather's wind (0..1): `wind` the extra share of wind (never none, even in a calm: the Moor is open),
 * and `curlewEvery` and `larkEvery`, the seconds between their calls, Infinity when out of earshot or season.
 */
export function moorBed(level: number, birds: MoorBirds, wind: number): { wind: number; curlewEvery: number; larkEvery: number } {
  const w = Math.min(1, Math.max(0, wind));
  const heard = level > 0.05;
  return {
    wind: level * (0.5 + 0.5 * w),
    curlewEvery: heard && birds.curlew > 0.05 ? 14 / birds.curlew : Infinity,
    larkEvery: heard && birds.lark > 0.05 ? 9 / birds.lark : Infinity,
  };
}
