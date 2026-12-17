// The yard's own sound (#817): the loose tin on the barn's roof and its gutter rattling in the wind, and a tap dripping into a bucket, heard in the yard and
// fading over `YARD_FADE` m beyond the concrete, silent inside the barn (its own sounds are the barn's). Pure: where you are in, how loud and how often; the audio is
// `EngineAudio.setYard`, which follows the way `rainHeard` (barn.js) feeds the rain on the tin.

/** Metres beyond the slab's edge over which the yard's sound fades out. */
export const YARD_FADE = 14;

/** What the yard's sound reads of the layout: the slab, and the barn wall's gear the tap is at. */
export interface YardBedLayout {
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

/**
 * What to play for `level` (`yardHeard`), the wind (0..1) and the rain (0..1): `tin` the rattle's share (it rises with the wind and a little with rain on it) and
 * `dripEvery` the seconds between drips (a tap that drips every few seconds, faster once the gutter is running), Infinity when the yard is out of earshot.
 */
export function yardBed(level: number, wind: number, rain: number): { tin: number, dripEvery: number } {
  const w = Math.min(1, Math.max(0, wind));
  const r = Math.min(1, Math.max(0, rain));
  return {
    tin: level * (0.15 + 0.85 * w) * (1 + 0.4 * r),
    dripEvery: level < 0.02 ? Infinity : 3.2 - 2.4 * r,
  };
}
