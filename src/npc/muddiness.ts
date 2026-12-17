// How muddy and dusty a girl is. Pure logic, no Three.js. Riding on a muddy quad (the pillion most, behind the back wheel) marks her jeans and
// boots, dust off the stubble gets in her face and hair. Mud dries and is brushed off as she walks about; the hose takes it off quickest.
// Grease from the bench, on a girl who works there without her boiler suit (#185), is ground into her clothes: it neither dries nor
// brushes off, and the hose shifts it only slowly. Her hands go black at the bench, suit or not, and from the dipstick (#187); now and
// then she wipes them down the fronts of her thighs (a reaction), leaving a smear there that the hose takes off as slowly as the rest.
// Amy minds once it shows; Jess laughs (the lines are in muddyLines.js, the look is effects/girlMud.ts, on her skin and her clothes).

export const DEFAULT_MUDDY_PARAMS = {
  mudRate: 0.05, // mud a second on her at full spray (a quad caked in mud, flat out), for the pillion
  riderShare: 0.45, // how much of that the rider (or driver) takes: she is further from the back wheel
  puddleRate: 0.18, // extra a second from a puddle splash, scaled by the quad's speed and how muddy its wheels already are
  dustRate: 0.04, // dust a second in a full cloud of the stubble's dust (her own quad's or one she is following through)
  dryTime: 240, // seconds for fresh mud to dry from wet to dry (dry mud is lighter and flakes off)
  flakeRate: 0.0012, // dry mud lost a second just from moving about, riding or not
  brushRate: 0.012, // a second more while she is walking about (she slaps it off her jeans)
  dustBrushRate: 0.02, // dust a second she loses when she is out of it (rubbed off her face, shaken from her hair)
  washRate: 0.4, // a second when the hose is on her
  backBias: 0.15, // how much of the spray reaches the front of her clothes compared with the back (the look only; 1 is all round)
  wellyBoost: 2.5, // her wellies catch more than the rest of her: the mud on her is multiplied by this for them (the look only)
  noticeAt: 0.3, // how much mud makes her notice and say something
  dustNoticeAt: 0.4, // and how much dust
  forgetAt: 0.12, // she is clean enough to say something again once she is below this
  remarkGap: 150, // seconds between her remarks about herself
  greaseWash: 0.1, // how much of the hose's washRate takes grease off her clothes: ground in, it barely shifts (#185)
  dipHands: 0.3, // grease on her hands from Amy pulling the dipstick on her walk-round (#187; the bench's is girlBench.js handsPerStep)
  handsFade: 0.0006, // a second it wears off her hands on its own (about half an hour from black)
  handsWash: 0.6, // how much of the hose's washRate takes it off her hands: she rubs them under it, so quicker than her clothes
  wipeFrom: 0.2, // how black her hands are before she wipes them on her shorts
  wipeGap: 25, // seconds before she wipes them again while they still are
  wipeTake: 0.35, // the share of the grease on her hands a wipe takes off
  wipeSmear: 0.8, // how much of what comes off is left on her shorts as a smear (ground in like the bench's grease)
};

export const MUDDY_PARAM_RANGES = {
  mudRate: [0, 0.3, 0.005],
  riderShare: [0, 1, 0.05],
  puddleRate: [0, 1, 0.01],
  dustRate: [0, 0.3, 0.005],
  dryTime: [10, 1200, 10],
  flakeRate: [0, 0.02, 0.0002],
  brushRate: [0, 0.1, 0.001],
  dustBrushRate: [0, 0.2, 0.002],
  washRate: [0, 2, 0.05],
  backBias: [0, 1, 0.05],
  wellyBoost: [1, 6, 0.1],
  noticeAt: [0.05, 1, 0.05],
  dustNoticeAt: [0.05, 1, 0.05],
  forgetAt: [0, 0.5, 0.01],
  remarkGap: [10, 600, 10],
  greaseWash: [0, 1, 0.01],
  dipHands: [0, 1, 0.05],
  handsFade: [0, 0.01, 0.0001],
  handsWash: [0, 2, 0.05],
  wipeFrom: [0.05, 1, 0.05],
  wipeGap: [3, 300, 1],
  wipeTake: [0, 1, 0.05],
  wipeSmear: [0, 2, 0.05],
};

type MuddyParams = typeof DEFAULT_MUDDY_PARAMS;

/**
 * How mucky she is, 0..1 each, and when she last remarked on it. Grease, her hands, the smear and the wipe came later (#185, #187), so a
 * state made before them may lack them, and each is read as nothing yet.
 */
export interface Muddiness {
  mud: number;
  dust: number;
  wet: number;
  grease?: number;
  hands?: number;
  smear?: number;
  sinceWipe?: number;
  noticedMud: boolean;
  noticedDust: boolean;
  sinceRemark: number;
}

/** Her ride this step, for updateMuddiness. */
export interface MuddyRide { pillion: boolean, wheels: number, body: number, speed: number, puddle?: number, dust: number }

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createMuddiness(): Muddiness {
  return { mud: 0, dust: 0, wet: 0, grease: 0, hands: 0, smear: 0, sinceWipe: 1e9, noticedMud: false, noticedDust: false, sinceRemark: 1e9 };
}

/**
 * One step. `s`: the state, changed in place. `ctx`:
 *   ride: null, or { pillion, wheels (the quad's mud on its wheels 0..1), body (0..1), speed (m/s), puddle (0..1, how much of that is puddle splash), dust (0..1, the cloud she is in) },
 *   walking: she is on her feet and moving, hosed: the hose is on her (0..1 how squarely).
 */
export function updateMuddiness<S extends Muddiness>(s: S, dt: number, ctx: { ride?: MuddyRide | null, walking?: boolean, hosed: number }, p: MuddyParams): S {
  s.sinceRemark += dt;
  s.sinceWipe = (s.sinceWipe ?? 1e9) + dt;
  s.hands = clamp01((s.hands ?? 0) - p.handsFade * dt);
  const r = ctx.ride;
  if (r) {
    const share = r.pillion ? 1 : p.riderShare;
    const speed = Math.min(Math.abs(r.speed), 12) / 12;
    const flung = clamp01(r.wheels * 0.7 + r.body * 0.3) * speed;
    const splash = (r.puddle ?? 0) * speed * p.puddleRate;
    const gain = (flung * p.mudRate + splash) * share * dt;
    if (gain > 0) {
      s.mud = clamp01(s.mud + gain * (1 - s.mud * 0.5)); // it takes less once she is plastered
      s.wet = clamp01(s.wet + gain * 8);
    }
    if (r.dust > 0) s.dust = clamp01(s.dust + r.dust * p.dustRate * dt * (r.pillion ? 1 : 0.8));
  }
  s.wet = clamp01(s.wet - dt / p.dryTime);
  if (!r || !(r.dust > 0)) s.dust = clamp01(s.dust - p.dustBrushRate * dt * (ctx.walking ? 1.5 : 0.4));
  // Wet mud stays put; once it has dried it flakes off, quicker when she's brushing at it.
  const dryness = 1 - s.wet;
  s.mud = clamp01(s.mud - (p.flakeRate + (ctx.walking ? p.brushRate : 0)) * dryness * dt);
  if (ctx.hosed > 0) {
    s.mud = clamp01(s.mud - p.washRate * ctx.hosed * dt);
    s.grease = clamp01((s.grease ?? 0) - p.washRate * p.greaseWash * ctx.hosed * dt);
    s.smear = clamp01((s.smear ?? 0) - p.washRate * p.greaseWash * ctx.hosed * dt);
    s.hands = clamp01(s.hands - p.washRate * p.handsWash * ctx.hosed * dt);
    s.dust = clamp01(s.dust - p.washRate * 1.5 * ctx.hosed * dt);
    s.wet = 1; // she is soaked
  }
  if (s.mud < p.forgetAt) s.noticedMud = false;
  if (s.dust < p.forgetAt) s.noticedDust = false;
  return s;
}

/** Grease on her clothes from a step at the bench without her suit on (girlBench.js 'grease'), `amount` of 0..1. */
export function addGrease<S extends Pick<Muddiness, 'grease'>>(s: S, amount: number): S {
  s.grease = clamp01((s.grease ?? 0) + amount);
  return s;
}

/** Grease on her hands (#187), `amount` of 0..1: from a step at the bench (suit or not) or Amy pulling the dipstick. */
export function greaseHands<S extends Pick<Muddiness, 'hands'>>(s: S, amount: number): S {
  s.hands = clamp01((s.hands ?? 0) + amount);
  return s;
}

/** Whether her hands are black enough to wipe on her shorts, and it's a while since she last did. */
export function wantsWipe(s: Pick<Muddiness, 'hands' | 'sinceWipe'>, p: Pick<MuddyParams, 'wipeFrom' | 'wipeGap'>): boolean {
  return (s.hands ?? 0) >= p.wipeFrom && (s.sinceWipe ?? 1e9) >= p.wipeGap;
}

/**
 * She has wiped her hands down the fronts of her thighs: some of it off her hands, most of that left on her shorts as a smear. In her
 * boiler suit (`suited`) she wipes them on that, which is filthy already, so her own clothes get none.
 */
export function wipeHands<S extends Pick<Muddiness, 'hands' | 'smear' | 'sinceWipe'>>(s: S, p: Pick<MuddyParams, 'wipeTake' | 'wipeSmear'>, { suited = false } = {}): S {
  const off = (s.hands ?? 0) * p.wipeTake;
  s.hands = clamp01((s.hands ?? 0) - off);
  if (!suited) s.smear = clamp01((s.smear ?? 0) + off * p.wipeSmear);
  s.sinceWipe = 0;
  return s;
}

/**
 * Whether she has just noticed the state she is in: 'mud', 'dust' or null. Once per time she gets dirty (until she is clean again)
 * and no more often than `remarkGap`. Call `markRemarked` when she has said something.
 */
export function noticing(s: Muddiness, p: Pick<MuddyParams, 'remarkGap' | 'noticeAt' | 'dustNoticeAt'>): 'mud' | 'dust' | null {
  if (s.sinceRemark < p.remarkGap) return null;
  if (!s.noticedMud && s.mud >= p.noticeAt) return 'mud';
  if (!s.noticedDust && s.dust >= p.dustNoticeAt) return 'dust';
  return null;
}

export function markRemarked(s: Muddiness, kind: string, _p?: unknown): void {
  if (kind === 'mud') s.noticedMud = true;
  if (kind === 'dust') s.noticedDust = true;
  s.sinceRemark = 0;
}

/** Clean her (the debug panel's button, the "Put it right"). */
export function cleanUp<S extends Muddiness>(s: S): S {
  s.mud = 0;
  s.dust = 0;
  s.wet = 0;
  s.grease = 0;
  s.hands = 0;
  s.smear = 0;
  s.noticedMud = s.noticedDust = false;
  return s;
}
