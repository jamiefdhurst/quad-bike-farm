// What a girl wants: nine needs, each 0 (met) to 1 (pressing), that build and get met as she goes about the farm. The chooser
// (chooser.js) weighs what she could do against them, so what she does next follows from how she feels rather than a roll of the dice.
// Pure: the game says each frame what she's doing and what it's like where she is.
//
//   warmth      rises with the day's chill outside, faster when it's raining on her; met by an engine, a cab, the barn roof
//   company     rises with nobody near her; met by being near you or her friend
//   excitement  creeps up all the time; met by going fast and by a good shake
//   rest        rises while she's on the go; met by sitting down
//   sleep       creeps up all the time (a bit faster on the go); met only by dozing; the sleepier she is, the less she does and the slower she thinks
//   purpose     rises while she stands about with nothing to do (at the old boredom wait's pace); met by starting anything she chose
//   hunger      rises through the morning towards the middle of the day (hungerCurve), a little through the afternoon; met by eating lunch (fully)
//               or a biscuit (a little)
//   attention   rises while she's with her friend and you're not near her (faster the closer you are to the friend); met by you coming over
//               or talking to her. Jealousy: it is what 'neglected' now means (favour.js), and makes showing off and pranks likelier
//   dry         follows how soaked she is (soaking.js), up and down; met by what dries or covers her (the stove, the bonfire, a jumper, a wax
//               jacket, a heated cab: their scores are DRY_SCORES in chooser.js), and it makes warming her hands count for less (#609)

export const NEEDS = ['warmth', 'company', 'excitement', 'rest', 'sleep', 'purpose', 'attention', 'hunger', 'dry'] as const;

/** One of her needs. */
export type NeedName = (typeof NEEDS)[number];

const isNeed = (n: string): n is NeedName => NEEDS.some((k) => k === n);

/** Her params the needs read (characters.js, the need* keys). */
export interface NeedParams {
  needColdRise: number;
  needWetRise: number;
  needSoakedRise: number;
  needWarmFall: number;
  needLonelyRise: number;
  needCompanyFall: number;
  needThrillRise: number;
  needThrillFall: number;
  needTireRise: number;
  needRestFall: number;
  needSleepRise: number;
  needSleepFall: number;
  needBusyFall: number;
  needAttentionFall: number;
  needJealousRise: number;
  needJealousFriend: number;
  needAttentionFade: number;
  needEatFall: number;
  needHungerRise: number;
  needDryFollow: number;
}

/** What she's doing and what it's like where she is, for Needs.update. */
export interface NeedsNow {
  chill: number;
  wet?: boolean;
  cold?: number;
  warmed?: boolean;
  alone?: boolean;
  together?: boolean;
  thrill?: number;
  active?: boolean;
  sitting?: boolean;
  dozing?: boolean;
  idle?: boolean;
  purposeRate?: number;
  withFriend?: boolean;
  youNear?: boolean;
  youWithFriend?: boolean;
  hour?: number;
  eating?: boolean;
  soak?: number;
}

/** What each need is called in the debug panel. */
export const NEED_LABELS: Record<NeedName, string> = { warmth: 'warmth', company: 'company', excitement: 'excitement', rest: 'rest', sleep: 'sleepiness', purpose: 'something to do', attention: 'your attention', hunger: 'hunger', dry: 'getting dry' };

/** How fast hunger builds at this hour of the day, 0..1 of needHungerRise: breakfast holds her till about eight, then it climbs to a peak
 * at half past twelve, and eases to a slow afternoon creep. */
export function hungerCurve(hour: number): number {
  if (hour < 8) return 0.05;
  if (hour < 12.5) return 0.15 + 0.85 * ((hour - 8) / 4.5) ** 1.5;
  if (hour < 14) return 1;
  if (hour < 18) return 0.35;
  return 0.1;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Needs {
  declare warmth: number;
  declare company: number;
  declare excitement: number;
  declare rest: number;
  declare sleep: number;
  declare purpose: number;
  declare attention: number;
  declare hunger: number;
  declare dry: number;

  constructor(start: Partial<Record<NeedName, number>> = {}) {
    for (const n of NEEDS) this[n] = start[n] ?? 0;
  }

  /**
   * One step. `ctx`: chill (0..1, the day's cold where she is: 0 indoors or in a cab), wet (it's raining on her), cold (0..1, soaked through and chilled by it: soaking.js), warmed (warming up:
   * hands over an engine, a running cab, the barn), alone (nobody within her lonely range), together (someone close, or riding with
   * her), thrill (0..1: speed and shake), active (on the go: walking, driving, getting about), sitting, dozing (asleep or nodding off on the bales), idle (stood about with nothing
   * to do), purposeRate (per second while idle: 1 over her current boredom wait), withFriend (her friend is close), youNear (you are close to her),
   * youWithFriend (you are close to her friend and not to her), hour (the time of day, for hunger), eating (sat with her lunch), soak (0..1, how
   * soaked she is: soaking.js). `p` her params (the need* keys).
   */
  update(dt: number, ctx: NeedsNow, p: NeedParams): void {
    this.warmth += dt * (ctx.chill * p.needColdRise + (ctx.wet ? p.needWetRise : 0) + (ctx.cold ?? 0) * p.needSoakedRise);
    if (ctx.warmed) this.warmth -= dt * p.needWarmFall;
    else if (ctx.chill < 0.15 && !ctx.wet && !((ctx.cold ?? NaN) > 0)) this.warmth -= dt * p.needWarmFall * 0.3; // a mild day, she warms up anyway
    if (ctx.alone) this.company += dt * p.needLonelyRise;
    if (ctx.together) this.company -= dt * p.needCompanyFall;
    this.excitement += dt * (p.needThrillRise - (ctx.thrill ?? 0) * p.needThrillFall);
    if (ctx.active) this.rest += dt * p.needTireRise;
    if (ctx.sitting) this.rest -= dt * p.needRestFall;
    this.sleep += dt * (p.needSleepRise * (ctx.active ? 1.5 : 1));
    if (ctx.dozing) this.sleep -= dt * p.needSleepFall;
    if (ctx.idle) this.purpose += dt * (ctx.purposeRate ?? 0);
    else this.purpose -= dt * p.needBusyFall; // doing something, the itch to do something fades
    if (ctx.youNear) this.attention -= dt * p.needAttentionFall;
    else if (ctx.withFriend) this.attention += dt * p.needJealousRise * (ctx.youWithFriend ? p.needJealousFriend : 1);
    else this.attention -= dt * p.needAttentionFade; // on her own, it fades slowly: there's nobody to be jealous of
    if (ctx.eating) this.hunger -= dt * p.needEatFall;
    else this.hunger += dt * p.needHungerRise * hungerCurve(ctx.hour ?? 0);
    this.dry += ((ctx.soak ?? 0) - this.dry) * Math.min(1, dt * p.needDryFollow); // eases towards how soaked she is, either way
    for (const n of NEEDS) this[n] = clamp01(this[n]);
  }

  /** You paid her friend attention with her stood there (or ignored her): a bump, whatever else is going on. */
  slighted(amount: number): void {
    this.attention = clamp01(this.attention + amount);
  }

  /** You talked to her: it eases at once. */
  noticed(amount: number): void {
    this.attention = clamp01(this.attention - amount);
  }

  /** The most pressing need and how pressing: { need, level }. */
  top(): { need: NeedName, level: number } {
    let best: NeedName = NEEDS[0];
    for (const n of NEEDS) if (this[n] > this[best]) best = n;
    return { need: best, level: this[best] };
  }

  /** She got what she chose: the needs it meets drop by that much (purpose all the way, as she's off doing something). */
  met(satisfies: Record<string, number>): void {
    for (const [n, amount] of Object.entries(satisfies)) if (isNeed(n)) this[n] = clamp01(this[n] - amount * 0.25);
    this.purpose = 0;
  }
}
