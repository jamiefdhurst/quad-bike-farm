// The yard's own sound (#817): a loose sheet of tin on the barn's roof knocking in the gusts (#1408), and a tap dripping into a bucket, heard in the yard and
// fading over `YARD_FADE` m beyond the concrete, silent inside the barn (its own sounds are the barn's). Pure: where you are in, how loud and how often; the audio is
// `EngineAudio.setYard`, which follows the way `rainHeard` (barn.js) feeds the rain on the tin.

import { barnFrame, type BarnData } from './barn.ts';

/** Metres beyond the slab's edge over which the yard's sound fades out. */
export const YARD_FADE = 14;

/** What the yard's sound reads of the layout: the slab, and the barn wall's gear the tap is at. */
export interface YardBedLayout {
  barn?: Pick<BarnData, 'x' | 'z' | 'yaw' | 'halfX' | 'halfZ' | 'wallHeight'> | null;
  farmstead?: { slab?: { minX: number, maxX: number, minZ: number, maxZ: number } | null, yard?: { wall?: { x: number, z: number, yaw: number } | null } | null } | null;
}

/** 0..1: how much of the yard's bed to play for a listener at (x, z), `indoor` (0..1) how far inside the barn they are: 1 on the concrete, fading to 0 `YARD_FADE` m outside it. */
export function yardHeard(layout: YardBedLayout, x: number, z: number, indoor = 0, fade = YARD_FADE): number {
  const s = layout.farmstead?.slab;
  if (!s) return 0; // (a stand-in layout with no farmstead)
  const dx = Math.max(s.minX - x, 0, x - s.maxX);
  const dz = Math.max(s.minZ - z, 0, z - s.maxZ);
  const out = Math.hypot(dx, dz);
  const near = Math.max(0, 1 - out / fade);
  return near * (1 - Math.min(1, Math.max(0, indoor)));
}

/** Metres from the tap at the barn wall's gear over which its drip fades out: heard as you pass it, not across the yard. */
export const TAP_REACH = 10;

/** Where the dripping tap is: at the barn wall's gear, half a metre out of the wall and `y` m above the ground (the bucket's water), or null with no yard kit. */
export function tapAt(layout: YardBedLayout): { x: number, y: number, z: number } | null {
  const w = layout.farmstead?.yard?.wall;
  if (!w) return null;
  return { x: w.x + Math.sin(w.yaw) * 0.5, y: 0.4, z: w.z + Math.cos(w.yaw) * 0.5 };
}

/** 0..1: how loud the tap's drip is for a listener at (x, z), falling off over `TAP_REACH` m, silent inside the barn. */
export function tapHeard(layout: YardBedLayout, x: number, z: number, indoor = 0, reach = TAP_REACH): number {
  const at = tapAt(layout);
  if (!at) return 0;
  const near = Math.max(0, 1 - Math.hypot(x - at.x, z - at.z) / reach);
  return near * near * (1 - Math.min(1, Math.max(0, indoor)));
}

/** The day's wind (0..1, `weather.wind` over 1.5 as `setRain` gives it) below which the loose tin lies still: still air or a light breeze (fog's is 0.2). */
export const TIN_STILL = 0.3;

/**
 * Where the loose sheet is (#1408): on the barn roof's eaves over its door wall, near the corner, `y` m above the ground; null with no barn. The wind lifts
 * its edge and drops it back on the purlin.
 */
export function tinAt(layout: YardBedLayout): { x: number, y: number, z: number } | null {
  const b = layout.barn;
  if (!b) return null;
  const at = barnFrame(layout).toWorld(b.x + b.halfX + 0.3, b.z + b.halfZ - 2);
  return { x: at.x, y: b.wallHeight + 0.4, z: at.z };
}

/**
 * What to play for `level` (`yardHeard`), the wind (0..1), the rain (0..1) and the gust now (0..1, `Wind.gust`). The loose tin (#1408): nothing in still air or
 * below a light breeze (`TIN_STILL`); past it the sheet knocks, mostly in the gusts, more often and harder the stronger the wind, and the rain adds nothing
 * (it has its own sound). `tin` is how hard a knock is (0 when none), `knockEvery` the usual seconds between knocks (Infinity for none) and `rattle` the
 * chance a knock trails a short rattle. `dripEvery` is the seconds between drips (a tap that drips every few seconds, faster once the gutter is running).
 * Each is silent when the yard is out of earshot.
 */
export function yardBed(level: number, wind: number, rain: number, gust = 0): { tin: number, knockEvery: number, rattle: number, dripEvery: number } {
  const w = Math.min(1, Math.max(0, wind));
  const r = Math.min(1, Math.max(0, rain));
  const g = Math.min(1, Math.max(0, gust));
  // How far the wind is past a light breeze, and how hard it pulls at the sheet now: mostly in a gust, a little between them (a few knocks a gust on an
  // overcast day with the wind's real gusts, about one between them in a few minutes).
  const lift = Math.max(0, (w - TIN_STILL) / (1 - TIN_STILL));
  const drive = lift * Math.max(g, 0.05);
  const heard = level >= 0.02 && drive > 0;
  return {
    tin: heard ? level * (0.45 + 0.55 * drive) : 0,
    knockEvery: heard ? 0.5 / drive : Infinity,
    rattle: heard ? 0.25 + 0.6 * drive : 0,
    dripEvery: level < 0.02 ? Infinity : 3.2 - 2.4 * r,
  };
}
