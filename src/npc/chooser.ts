// What she does next, chosen by what she needs (needs.js) rather than each thing rolling its own dice. Features offer what she could
// do now (an offer is { key, weight, ...the feature's own data }); each kind of offer says which needs it meets and by how much
// (OFFER_KINDS). Every couple of seconds while she's free she weighs them: the needs each meets times its weight (her taste for it,
// mostly the old chance params) times a whim, and she takes the best if it clears the bar. Pure.
//
// The pattern (.claude/rules/girls-minds.md): a new thing a girl decides to do on her own is an offer with an OFFER_KINDS entry, not
// a timer and a random() in its own module. A test fails if an offer kind meets no need or names one that doesn't exist.

import { gaussian } from './boredom.ts';
import type { CompanionParams } from './companionParams.ts';
import type { NeedName } from './needs.ts';

/** Something she could do now: its kind, how keen she is on it, and the feature's own data. */
export interface Offer { key: string, weight?: number, for?: string, [data: string]: unknown }

/** Each need's level, 0..1, by name (needs.ts): her Needs, or a plain object of them. */
export type NeedLevels = Partial<Record<NeedName, number>>;

/** Her level of need `n`, 0 for one not there. */
function levelOf(needs: NeedLevels, n: string): number {
  const v: unknown = Reflect.get(needs, n);
  return typeof v === 'number' ? v : 0;
}

/** A kind of thing she could choose: see OFFER_KINDS. */
export interface OfferKind {
  label: string,
  satisfies: Record<string, number>,
  urgent?: boolean,
  pace?: 'hurry' | 'brisk' | 'dawdle',
  fromSeat?: boolean,
  handsOnly?: boolean,
}

/**
 * How much each thing that dries or covers her meets her need to get dry (needs.js), and how much of hand-warming's worth a soaked girl
 * loses, as her hands are all it warms (#609). Shared by both girls; the "Getting dry" tuning. The offers read them live (the `dry` getters).
 */
export const DRY_SCORES = {
  stove: 1, // a sit by the stove in the shepherd's hut
  fire: 1, // a sit by the bonfire
  cab: 1, // a Tor or a Crag with the heater on
  jumper: 0.8, // fetching a jumper
  coat: 0.8, // fetching a wax jacket, or putting her own back on
  hands: 0.6, // how much less warming her hands on an engine counts, soaked through (none of it when dry)
};

export const DRY_SCORE_RANGES = {
  stove: [0, 3, 0.05],
  fire: [0, 3, 0.05],
  cab: [0, 3, 0.05],
  jumper: [0, 3, 0.05],
  coat: [0, 3, 0.05],
  hands: [0, 1, 0.05],
};

/**
 * Each kind of thing she could choose: label (for the debug panel: "she chose to ..."), satisfies (need -> how much it meets it),
 * urgent (she'll stop something idle for it: get up off a seat, leave her hands over an engine; shelter from the rain), pace (how she
 * walks there: 'hurry', 'brisk' or 'dawdle', intent.js; left out, she just walks), fromSeat (she can choose it sat about on a quad),
 * handsOnly (it warms only her hands, so it counts for less the wetter she is: DRY_SCORES.hands). What meets `dry` reads its amount from
 * DRY_SCORES through a getter, so the tuning moves it and a dry girl's scores are as they were.
 */
export const OFFER_KINDS: Record<string, OfferKind | undefined> = {
  wander: { label: 'wander off for a look round', satisfies: { purpose: 0.6 }, pace: 'dawdle' },
  mount: { label: 'get on a quad to wait', satisfies: { purpose: 0.5, rest: 0.4 } },
  start: { label: 'have a go at starting one', satisfies: { purpose: 0.6, excitement: 0.2, warmth: 0.3 } }, // an engine to warm her hands by
  drive: { label: 'take one for a drive', satisfies: { purpose: 0.6, excitement: 0.8 }, pace: 'brisk' },
  rest: { label: 'go and sit somewhere', satisfies: { purpose: 0.4, rest: 1 }, pace: 'dawdle' },
  doze: { label: 'doze off in the sun on the bales', satisfies: { sleep: 1, rest: 0.5 }, pace: 'dawdle' },
  join: { label: "hop on the back of her friend's", satisfies: { purpose: 0.5, company: 0.8, excitement: 0.4 }, pace: 'hurry' },
  buzz: { label: 'sit on a rough one for the shake', satisfies: { purpose: 0.5, excitement: 0.7, rest: 0.3 } },
  lineUp: { label: 'tidy the quads', satisfies: { purpose: 0.9 } },
  showOff: { label: 'show off to you', satisfies: { purpose: 0.5, excitement: 0.7, company: 0.5, attention: 1 }, pace: 'brisk' },
  jumps: { label: 'jump the ramp', satisfies: { purpose: 0.5, excitement: 1 }, pace: 'brisk' },
  doughnuts: { label: 'spin doughnuts', satisfies: { purpose: 0.5, excitement: 0.9 }, pace: 'brisk' },
  practise: { label: 'practise the clutch on a parked manual', satisfies: { purpose: 0.7, excitement: 0.2 }, pace: 'brisk' },
  warmHands: { label: 'warm her hands on an engine', satisfies: { warmth: 1 }, handsOnly: true },
  warmHandsJoin: { label: 'warm her hands with her friend', satisfies: { warmth: 1, company: 0.4 }, handsOnly: true },
  shelterBarn: { label: 'shelter in the barn doorway', satisfies: { warmth: 0.8 }, urgent: true, pace: 'hurry' },
  goIn: { label: 'go in out of the dark', satisfies: { warmth: 0.7, rest: 0.5 }, pace: 'brisk' },
  shelterCab: { label: 'shelter in a cab', satisfies: { warmth: 0.9, rest: 0.3 }, urgent: true, pace: 'hurry' },
  warmCab: { label: "sit in a Moorland with the heater on", satisfies: { warmth: 1, rest: 0.4, get dry() { return DRY_SCORES.cab; } } },
  tea: { label: 'make a cup of tea', satisfies: { warmth: 0.4, rest: 0.3, purpose: 0.5 } },
  fire: { label: 'sit by the bonfire', satisfies: { warmth: 0.9, rest: 0.6, company: 0.5, purpose: 0.3, get dry() { return DRY_SCORES.fire; } }, pace: 'dawdle' },
  hut: { label: 'sit in the shepherd\'s hut on the hill', satisfies: { warmth: 0.9, rest: 0.7, company: 0.4, purpose: 0.3, get dry() { return DRY_SCORES.stove; } }, pace: 'dawdle' },
  flask: { label: 'have a cup of tea from the flask at the top of the hill', satisfies: { warmth: 0.4, rest: 0.6, company: 0.6, purpose: 0.4 }, pace: 'dawdle' },
  lunch: { label: 'fetch her bag and have lunch', satisfies: { hunger: 1, rest: 0.3, company: 0.3, purpose: 0.3 }, pace: 'brisk' },
  biscuit: { label: 'have a biscuit from the tin in the barn', satisfies: { hunger: 0.4, purpose: 0.3 }, pace: 'brisk' },
  favour: { label: 'ask you a favour', satisfies: { purpose: 0.5, company: 0.5, attention: 0.8 } },
  getOff: { label: 'get off the quad she was sat on', satisfies: { purpose: 0.8 }, fromSeat: true },
  lesson: { label: 'give you a driving lesson from the back', satisfies: { purpose: 0.7, company: 0.5 }, fromSeat: true },
  jumper: { label: 'fetch a jumper', satisfies: { warmth: 0.9, get dry() { return DRY_SCORES.jumper; } } },
  coat: { label: 'fetch a wax jacket out of the rain', satisfies: { warmth: 0.8, get dry() { return DRY_SCORES.coat; } }, pace: 'hurry' },
  helmet: { label: 'fetch her helmet from the hooks', satisfies: { purpose: 0.5 } },
  refuel: { label: "top a quad up (from the wrong can)", satisfies: { purpose: 0.7 } },
  prank: { label: 'play a prank on you', satisfies: { purpose: 0.5, excitement: 0.5, company: 0.3, attention: 0.8 } },
  rockPrank: { label: "blip her friend's quad from beside it", satisfies: { excitement: 0.5, company: 0.4, purpose: 0.3 } },
  conker: { label: 'throw a conker at you', satisfies: { excitement: 0.7, company: 0.5, purpose: 0.3, attention: 0.6 } },
  headStart: { label: 'start your quad for you', satisfies: { company: 1, purpose: 0.6 }, pace: 'hurry' },
  snub: { label: 'start her own instead of yours', satisfies: { purpose: 0.6, attention: 0.5 }, pace: 'brisk' },
  nick: { label: 'nick your quad', satisfies: { excitement: 0.8, purpose: 0.5, company: 0.2, attention: 0.5 }, pace: 'hurry' },
  bigGo: { label: 'take a big one for a go', satisfies: { excitement: 0.9, purpose: 0.6 }, pace: 'brisk' },
  carGo: { label: 'take her car down the road and back', satisfies: { excitement: 0.7, purpose: 0.6 }, pace: 'brisk' },
  hayLoad: { label: 'carry a hay bale up onto the trailer', satisfies: { purpose: 0.9, excitement: 0.2 }, pace: 'brisk' },
  lPlates: { label: "tape L plates on Amy's quad", satisfies: { purpose: 0.5, excitement: 0.3, company: 0.3 } },
  lPlatesTractor: { label: 'put the L plates on the tractor', satisfies: { purpose: 0.7 } },
  convoy: { label: 'go for a ride together', satisfies: { company: 0.8, excitement: 0.6, purpose: 0.5 }, pace: 'brisk' },
  race: { label: 'race her friend', satisfies: { excitement: 1, company: 0.4, purpose: 0.5 }, pace: 'brisk' },
  raceDare: { label: 'dare you to a race', satisfies: { excitement: 1, company: 0.6, purpose: 0.5, attention: 0.6 }, pace: 'brisk' },
  dragDare: { label: 'challenge you to a drag race', satisfies: { excitement: 1, company: 0.6, purpose: 0.4, attention: 0.6 }, pace: 'brisk' },
  climb: { label: 'time herself up the hill', satisfies: { excitement: 1, purpose: 0.6 }, pace: 'brisk' },
  cones: { label: 'weave round the cones', satisfies: { excitement: 0.8, purpose: 0.8 }, pace: 'brisk' },
  compare: { label: 'compare notes on the shake', satisfies: { company: 0.7, purpose: 0.4 } },
  invite: { label: 'ask you round the back of the barn', satisfies: { company: 1 } },
  dare: { label: 'dare you to do something daft', satisfies: { excitement: 0.9, company: 0.6, purpose: 0.3, attention: 0.6 } },
  benchWork: { label: 'work on a quad at the bench', satisfies: { purpose: 0.9, company: 0.2 }, pace: 'brisk' },
  shedCompressor: { label: 'set the tyre pressures at the compressor', satisfies: { purpose: 0.8 }, pace: 'brisk' },
  shedWasher: { label: 'clean a part in the parts washer', satisfies: { purpose: 0.85 }, pace: 'brisk' },
  phoneCall: { label: 'take a call on her phone', satisfies: { company: 0.6, excitement: 0.3 } },
  fetchLost: { label: 'bring back something you left lying', satisfies: { purpose: 0.7 }, pace: 'brisk' },
  borrowTool: { label: 'borrow a tool off the board', satisfies: { purpose: 0.5, excitement: 0.3 } },
  generatorStart: { label: 'start the generator', satisfies: { purpose: 0.8 }, pace: 'brisk' },
  tidyLoad: { label: 'load or unload the back of the Tor or the Crag', satisfies: { purpose: 0.7 }, pace: 'brisk' },
  tidyUp: { label: 'tidy up after you: shut a gate, put a can back, hang up a helmet or put a tool back', satisfies: { purpose: 0.7 }, pace: 'brisk' },
  workLight: { label: 'bring something round to light the way for you', satisfies: { purpose: 0.9, company: 0.6 }, pace: 'brisk' },
  trailerGuide: { label: 'guide you back with the trailer', satisfies: { purpose: 0.9, company: 0.5 }, pace: 'hurry' },
  pairUp: { label: 'go and stand with her friend', satisfies: { company: 0.9, purpose: 0.4 } },
  makeUpTea: { label: 'take her friend a cup of tea to make up', satisfies: { company: 1, purpose: 0.4 } },
  makeUpQuad: { label: 'offer her friend her own quad to make up', satisfies: { company: 1, purpose: 0.4 } },
  moverWatch: { label: 'watch the mover load or unload a vehicle', satisfies: { purpose: 0.6, excitement: 0.5, company: 0.2 }, pace: 'brisk' },
  meetPost: { label: 'go and meet the post at the barn door', satisfies: { purpose: 0.6, company: 0.8, excitement: 0.5 }, pace: 'brisk' },
  lift: { label: 'go a long way: ask you for a lift, or take a quad', satisfies: { purpose: 0.6, rest: 0.1 }, pace: 'brisk' },
  tagAlong: { label: 'tag along with her friend', satisfies: { company: 0.8, purpose: 0.5 }, pace: 'brisk' },
};

/**
 * Seconds until she weighs things up again: her usual gap, but log-normal so some thoughts come quickly and some she mulls for a
 * good while (never under a fifth of it), and slower the sleepier she is.
 */
export function nextThink(every: number, sleepy = 0, random: () => number): number {
  return Math.max(0.2 * every, every * Math.exp(gaussian(random) * 0.6 - 0.18)) * (1 + sleepy);
}

/** How long she stands settling in after the game starts: a few seconds to a quarter of a minute, different for each girl. */
export function firstThink(every: number, random: () => number): number {
  return every * (1.5 + random() * 6);
}

/** How much this offer would do for her now: the needs it meets, weighted by how much she cares for it. */
export function scoreOffer(offer: Offer, needs: NeedLevels): number {
  const kind = OFFER_KINDS[offer.key];
  if (!kind) return 0;
  let sum = 0;
  for (const [n, amount] of Object.entries(kind.satisfies)) sum += levelOf(needs, n) * amount;
  if (kind.handsOnly) sum *= 1 - (needs.dry ?? 0) * DRY_SCORES.hands; // soaked, warm hands don't get her dry (#609)
  return sum * (offer.weight ?? 1);
}

/**
 * The needs met when she takes an offer: its kind's, except a lift to a far place (farWalk.js), which meets those of the offer she is
 * going there for (#1066), so the same far offer doesn't come round again on the way.
 */
export function needsMetBy(offer: Offer): Record<string, number> {
  const kind = OFFER_KINDS[offer.key === 'lift' && offer.for !== undefined && OFFER_KINDS[offer.for] ? offer.for : offer.key];
  return kind?.satisfies ?? {};
}

/** Which of her needs this offer mostly answered (the biggest share of its score): what she did it for. */
export function mainNeed(offer: Offer, needs: NeedLevels): string | null {
  const kind = OFFER_KINDS[offer.key];
  if (!kind) return null;
  let best: string | null = null;
  let bestShare = -1;
  for (const [n, amount] of Object.entries(kind.satisfies)) {
    const share = levelOf(needs, n) * amount;
    if (share > bestShare) {
      best = n;
      bestShare = share;
    }
  }
  return best;
}

/** Her mind (the companion's `mind`): what she last chose and for which need, how long ago, the runners-up, why she's waiting, and when she thinks next. */
export interface Mind {
  last: { key: string, need: string | null, score?: number, asking?: boolean } | null; // (no need when it met none of hers)
  since: number;
  scored: { key: string, score: number }[];
  waiting: string | null;
  thinkIn: number;
}

/**
 * What her mind is doing, said for the debug panel and the console (`mind` is the companion's: { last, since, scored, waiting, thinkIn }):
 * { chose, nearly, next }.
 */
export function describeMind(mind: Mind): { chose: string, nearly: string, next: string } {
  const label = (key: string) => OFFER_KINDS[key]?.label ?? key;
  const chose = mind.last ? `${label(mind.last.key)}, for ${NEED_WORDS[String(mind.last.need)] ?? mind.last.need} (${Math.round(mind.since)} s ago)` : 'nothing yet';
  const others = mind.scored.slice(0, 3);
  const nearly = others.length ? others.map((s) => `${label(s.key)} ${s.score.toFixed(2)}`).join('; ') : 'nothing on offer';
  const next = mind.waiting ? `not now: ${mind.waiting}` : `thinks again in ${Math.max(0, mind.thinkIn).toFixed(1)} s`;
  return { chose, nearly, next };
}

const NEED_WORDS: Record<string, string | undefined> = { warmth: 'warmth', company: 'company', excitement: 'excitement', rest: 'a rest', sleep: 'sleep', purpose: 'something to do', hunger: 'hunger', dry: 'getting dry' };

/**
 * Her choice: { pick, scored } where scored is every offer with its score (best first, for the debug panel) and pick the one she
 * takes, or null. Nothing is taken unless the best scores at least `chooseMin`: as a score is the needs it meets, a girl whose needs
 * are all met, or who's offered nothing that meets the ones that press, is content to stand. Each score gets a whim (log-normal,
 * `chooseWhim` wide) so she isn't predictable.
 */
export function choose<O extends Offer>(
  needs: NeedLevels,
  offers: O[],
  p: Pick<CompanionParams, 'chooseWhim' | 'chooseMin'>,
  random: () => number,
): { pick: O | null, scored: { offer: O, score: number }[] } {
  const scored = offers
    .map((o) => ({ offer: o, score: scoreOffer(o, needs) * Math.exp(gaussian(random) * p.chooseWhim) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  const pick = best && best.score >= p.chooseMin ? best.offer : null;
  return { pick, scored };
}
