// How she reacts with her body. Something sudden near her makes her move: a bang makes her flinch, a quad lurching at her makes her
// step back, revs right beside her make her cover her ears, a quad going over makes her gasp, someone's jump makes her cheer, and
// smoke makes her turn away. Most come from the notices attention.js already gets (NOTICE_REACTIONS); a feature can also start one
// directly (companion.react). Pure: which reaction, if any, and how strongly it shows over its life. companionReacting.js poses it.
//
// The pattern (.claude/rules/girls-minds.md): a notice kind that should make her move gets a rule here; a new reaction type goes in
// REACTIONS with a pose in companionReacting.js, who may do it in mayReact there, and a debug button in girlActions.ts.

import type { CompanionParams } from './companionParams.ts';

/** A reaction's shape: how long it lasts, how soon it's full on, how long it eases off, and whether it takes her hands, her feet or neither. */
export interface Reaction { seconds: number, rise: number, fall: number, needs: 'any' | 'feet' | 'hands' }

/** Her params that hold a reaction's chance, by name. */
type ChanceParam = 'reactEarsChance' | 'reactStartleChance' | 'reactCheerChance' | 'reactWaveChance';

/** What a notice kind makes her do (see NOTICE_REACTIONS). */
export interface NoticeRule { reaction: string, within: number, minStrength?: number, chance?: number | ChanceParam, notOwn?: boolean }

/** The reaction under way: its type and how many seconds in. */
export interface ReactionUnderWay { type: string, t: number }

/** Each reaction: how long it lasts (seconds), how soon it's full on and how long it eases off at the end, and what it takes. */
export const REACTIONS: Record<string, Reaction> = {
  flinch: { seconds: 0.9, rise: 0.08, fall: 0.5, needs: 'any' }, // shoulders up, head down, arms in
  stepBack: { seconds: 1.1, rise: 0.1, fall: 0.6, needs: 'feet' }, // a quick hop or two away from it, arms up
  coverEars: { seconds: 2.2, rise: 0.25, fall: 0.5, needs: 'hands' }, // both hands over her ears
  gasp: { seconds: 2.4, rise: 0.2, fall: 0.6, needs: 'hands' }, // both hands to her mouth
  cheer: { seconds: 2.2, rise: 0.2, fall: 0.5, needs: 'hands' }, // arms up (or a clap, as her cheerArms says)
  turnAway: { seconds: 3, rise: 0.4, fall: 0.8, needs: 'feet' }, // turns her face away and waves it off (smoke)
  wave: { seconds: 2.6, rise: 0.3, fall: 0.5, needs: 'hands' }, // a hand up, waving at someone going by
  pose: { seconds: 3.4, rise: 0.3, fall: 0.6, needs: 'hands' }, // a hand on her hip, head tilted, for the camera
  face: { seconds: 3.4, rise: 0.25, fall: 0.5, needs: 'hands' }, // both hands up by her cheeks, head wobbling, pulling a face for the camera
  palm: { seconds: 3, rise: 0.2, fall: 0.6, needs: 'hands' }, // a flat hand up in front of her face: put that away
  leanIn: { seconds: 3.2, rise: 0.5, fall: 0.8, needs: 'feet' }, // bent forward at the waist and the neck, to see something close up
  slip: { seconds: 0.9, rise: 0.06, fall: 0.5, needs: 'feet' }, // a foot gone from under her: arms flung out, her weight thrown back (groundGait.js)
  wipeHands: { seconds: 2.2, rise: 0.35, fall: 0.5, needs: 'hands' }, // black hands wiped down the fronts of her thighs (#187, muddiness.js)
};

/**
 * Which notices (attention.js NOTICE_KINDS) make her react, and how: within (metres of her), minStrength (the notice's strength),
 * chance (a number, or the name of her param that holds it), notOwn (not for the vehicle she's on: you don't cheer your own jump).
 */
export const NOTICE_REACTIONS: Record<string, NoticeRule> = {
  backfire: { reaction: 'flinch', within: 20 },
  bang: { reaction: 'flinch', within: 20 },
  spitBack: { reaction: 'flinch', within: 4 },
  pop: { reaction: 'flinch', within: 3, chance: 0.3 },
  horn: { reaction: 'flinch', within: 4, chance: 0.6, notOwn: true },
  lurch: { reaction: 'stepBack', within: 3.5, notOwn: true },
  boilOver: { reaction: 'stepBack', within: 4, notOwn: true },
  rev: { reaction: 'coverEars', within: 5, minStrength: 0.8, chance: 'reactEarsChance', notOwn: true },
  tipped: { reaction: 'gasp', within: 40, notOwn: true },
  pheasant: { reaction: 'flinch', within: 14, chance: 'reactStartleChance' },
  fox: { reaction: 'flinch', within: 70, minStrength: 0.5 }, // a vixen's scream in the dark: both girls jump, whoever laughs at a pheasant (#1248)
  zap: { reaction: 'flinch', within: 25, notOwn: true },
  thunder: { reaction: 'flinch', within: 400, minStrength: 0.9, chance: 'reactStartleChance' }, // only a close crack: the far rumbles are only heard
  spray: { reaction: 'turnAway', within: 8, chance: 0.5 },
  jump: { reaction: 'cheer', within: 45, chance: 'reactCheerChance', notOwn: true },
  traffic: { reaction: 'wave', within: 45, chance: 'reactWaveChance' },
  kids: { reaction: 'wave', within: 45, chance: 'reactWaveChance' },
  part: { reaction: 'leanIn', within: 4 }, // a part you hold up at the bench (workshop/heldPart.ts)
};

/** The reactions that are a start at something sudden (the ones the dark makes more likely). */
export const startles = (reaction: string): boolean => reaction === 'flinch' || reaction === 'stepBack' || reaction === 'gasp';

/** Stronger things take over from weaker ones already under way. */
const RANK: Record<string, number> = { slip: 4, wipeHands: 0, leanIn: 1, wave: 1, pose: 1, face: 1, palm: 1, cheer: 1, turnAway: 1, coverEars: 2, gasp: 2, flinch: 3, stepBack: 4 };

/**
 * The reaction a notice gets from her, or null. `ctx`: distance (metres from her), own (it's the vehicle she's on), can(type) (whether
 * she's free to do that one now), current (the reaction under way, if any: { type, t }). `p` her params (the chances).
 */
export function reactionTo(
  notice: { kind: string, x: number, y: number, z: number, strength?: number },
  ctx: { distance: number, own?: unknown, dark?: number, can: (type: string) => boolean, current?: ReactionUnderWay | null },
  p: Pick<CompanionParams, ChanceParam> & Partial<Pick<CompanionParams, 'reactDarkRange' | 'reactDarkChance'>>,
  random: () => number = Math.random,
): { type: string, from: { x: number, y: number, z: number }, strength: number } | null {
  const rule = NOTICE_REACTIONS[notice.kind];
  if (!rule) return null;
  // After dark every bump is louder: the startling reactions are noticed from further off and more often (more so for a jumpy girl).
  const dark = startles(rule.reaction) ? Math.max(0, Math.min(1, ctx.dark ?? 0)) : 0;
  if (ctx.distance > rule.within * (1 + dark * (p.reactDarkRange ?? 0))) return null;
  if (rule.notOwn && ctx.own) return null;
  if ((notice.strength ?? 1) < (rule.minStrength ?? 0)) return null;
  if (!mayInterrupt(rule.reaction, ctx.current)) return null;
  if (!ctx.can(rule.reaction)) return null;
  const base = typeof rule.chance === 'string' ? p[rule.chance] : rule.chance ?? 1;
  const chance = Math.min(1, base + dark * (p.reactDarkChance ?? 0));
  if (random() >= chance) return null;
  return { type: rule.reaction, from: { x: notice.x, y: notice.y, z: notice.z }, strength: Math.min(1.5, notice.strength ?? 1) };
}

/** Whether `type` can start while `current` ({ type, t }) is under way: nothing on, it's nearly over, or the new one ranks higher. */
export function mayInterrupt(type: string, current: ReactionUnderWay | null | undefined): boolean {
  if (!current) return true;
  const r = REACTIONS[current.type];
  if (current.t >= r.seconds - r.fall) return true;
  return RANK[type] > RANK[current.type];
}

/** How far into showing it she is (0..1) at `t` seconds: up quickly, held, eased off at the end. 0 once it's over. */
export function reactionWeight(type: string, t: number): number {
  const r = REACTIONS[type];
  if (!r || t < 0 || t >= r.seconds) return 0;
  const up = r.rise > 0 ? Math.min(1, t / r.rise) : 1;
  const down = r.fall > 0 ? Math.min(1, (r.seconds - t) / r.fall) : 1;
  const k = Math.min(up, down);
  return k * k * (3 - 2 * k);
}
