// Talking with her hands (#192, was TODO 301): what her hands do with a line she says. A line about a quad has her point at it, a line
// to you has her point at you, and the rest she may talk with her hands, more or less as she is (Jess more than Amy). Pure: the voice
// asks `gestureFor` as she starts a line, and the companion poses the answer (companionWaving.js).

/**
 * What a situation's lines point at: 'quad' (the quad the line is about) or 'you'. A lines table can tag its own situation instead, with
 * `gesture` on its entry (as `shout`), which wins over these.
 */
export const SITUATION_GESTURES: [RegExp, string][] = [
  [/^(fault|diagnose|engine|heat|oil|diesel|water)[A-Z]/, 'quad'], // what is wrong with that one
  [/^(stallSad|stallRelief|crankFlat|silencerLoud|silencerBlown|bodgeExhaust|coldIdleNearby)$/, 'quad'],
  [/^(playerBack|sprayedHer)$/, 'you'], // "there you are", "you'll pay for that"
];

/** What a situation's lines point at, or null. */
export function gestureTag(situation: unknown, entry: { gesture?: string } | null | undefined): string | null {
  if (entry?.gesture) return entry.gesture;
  if (typeof situation !== 'string') return null;
  for (const [pattern, tag] of SITUATION_GESTURES) if (pattern.test(situation)) return tag;
  return null;
}

/** How far round from where she faces (`facing`, 0 facing +z) `at` is, seen from `from`: 0 straight ahead, π right behind her. */
export function offFacing(from: { x: number, z: number }, at: { x: number, z: number }, facing: number): number {
  const a = Math.atan2(at.x - from.x, at.z - from.z) - facing;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
}

/**
 * The gesture for a line she is starting, or null for none. `line` is what she says (a { sound } gets none); `ctx` has `handsFree`
 * (stood about with nothing in her hands), `from` (where she is, { x, y, z }), `you` (your head) and `quad` (the quad the line is about,
 * a position), `facing` (her heading, 0 facing +z), `chance` (her `talkHandsChance`), `minPoint` and `maxPoint` (metres), `maxAngle`
 * (radians off her facing) and `random`. She points only at something far enough off to point at, near enough to mean and not behind
 * her (she would have to turn round); otherwise a tagged line is talked with her hands like any other, by chance.
 */
interface Eye { x: number, y: number, z: number }

/** What the voice knows as she starts a line (see gestureFor). */
export interface GestureContext {
  handsFree: unknown, from?: Eye | null, you?: Eye | null, quad?: Eye | null, facing?: number | null,
  chance: number, minPoint: number, maxPoint: number, maxAngle: number, random: () => number,
}

export type Gesture = { kind: 'point', at: Eye } | { kind: 'talk' };

export function gestureFor(situation: unknown, entry: { gesture?: string } | null | undefined, line: unknown, ctx: GestureContext): Gesture | null {
  if (typeof line !== 'string' || !ctx.handsFree) return null;
  const tag = gestureTag(situation, entry);
  const at = tag === 'you' ? ctx.you : tag === 'quad' ? ctx.quad : null;
  if (at && ctx.from) {
    const d = Math.hypot(at.x - ctx.from.x, at.z - ctx.from.z);
    const off = ctx.facing == null ? 0 : offFacing(ctx.from, at, ctx.facing);
    if (d >= ctx.minPoint && d <= ctx.maxPoint && off <= ctx.maxAngle) return { kind: 'point', at: { x: at.x, y: at.y, z: at.z } };
  }
  return ctx.random() < ctx.chance ? { kind: 'talk' } : null;
}

/** How far her hands move this moment while she talks with them, 0 to 1, from how loud her voice is and a slow sway of their own. */
export function talkBeat(loudness: number, t: number): number {
  return Math.min(1, 0.35 + 0.65 * Math.max(0, loudness)) * (0.75 + 0.25 * Math.sin(t * 2.3));
}
