// What each girl wears on top today. Most days a polo; some days a plaid flannel shirt over it, buttoned (her polo's collar out over
// the plaid's) or worn open; some days a second polo, white or black and a size bigger, over her own; now and then a white or pale
// blue shirt and a tie in her polo's colour, on its own or over the polo, done right up or loosened; and on a very warm day Jess may
// wear just a string crop-top; on a cool day a knitted cardigan, buttoned or open, over her polo, a shirt or a buttoned plaid (#868); and
// some days a hooped rugby shirt in place of her polo (#869); and over any of a polo, a plaid, two polos or a rugby shirt, some days
// dungarees in place of her long bottoms (#870). Any other collar may be popped. Dealt for each day of the farm from its own stream of the farm seed, so a day replays the same, with each girl's
// odds in characters.js (outfitOdds, poppedChance, cardiganOpenChance). Pure.

import { describeAccessories, type AccessoryStyle } from './accessories.ts';
import { describeBottoms, DUNGAREE_COLOURS, type BottomStyle } from './bottoms.ts';
import { describeGilet, NO_GILET } from './gilet.ts';

/** What she has on top today (dealOutfit). */
export interface OutfitTop {
  kind: string;
  plaid: string[];
  plaidOpen: boolean;
  over: string;
  crop: string;
  popped: boolean;
  underOpen: number;
  shirtButtons: number;
  shirt: string;
  shirtOverPolo: boolean;
  tieLoose: boolean;
  tieDrop: number;
  cardigan: string;
  cardiganOpen: boolean;
  cardiganButtons: number;
  cardiganOver: string;
  cardiganPushed: boolean;
  rugby: string[];
  rugbyButtons: number;
  dungarees: boolean;
  strapDown: boolean;
  sideOpen: boolean;
  dungareesColour: string;
}

/** A day's style as the descriptions read it: any of the top, her hair, the gilet, her bottoms and her accessories. */
export type StyleSeen = Partial<OutfitTop> & AccessoryStyle & BottomStyle & { ponytail?: boolean, gilet?: string | null, quilt?: string };

/** A girl's odds of each top (characters.js outfitOdds). */
export type OutfitOdds = Record<string, number | undefined>;

export const OUTFIT_KINDS = {
  polo: { label: 'her polo' },
  plaid: { label: 'a plaid shirt' },
  doublePolo: { label: 'two polos' },
  cropTop: { label: 'a crop-top (a warm day)' },
  shirtTie: { label: 'shirt and tie' },
  cardigan: { label: 'a cardigan (a cool day)' },
  rugby: { label: 'a rugby shirt' },
};

/** The rugby shirt's hoops (#869): two colours, the first also its badge's. */
export const RUGBY_COLOURS = [
  { name: 'navy and gold', colours: ['#1f2d4f', '#d8a93a'] },
  { name: 'bottle green and white', colours: ['#1f4a32', '#efece2'] },
  { name: 'red and navy', colours: ['#a3262c', '#1f2d4f'] },
  { name: 'burgundy and sky blue', colours: ['#7a1f33', '#9cc3e4'] },
];

/** The rugby shirt's colour pairs by name for the debug panel and the console ('navy-and-gold'), and the name of a pair she has on. */
export const RUGBY_PICKS: Record<string, string[]> = Object.fromEntries(RUGBY_COLOURS.map((c) => [c.name.replace(/ /g, '-'), c.colours]));
export function rugbyPick(colours: string[] | null | undefined): string {
  return Object.keys(RUGBY_PICKS).find((k) => RUGBY_PICKS[k][0] === colours?.[0]) ?? Object.keys(RUGBY_PICKS)[0];
}

/** The cardigan's wool (#868): oatmeal, bottle green, navy or mustard. */
export const CARDIGAN_COLOURS = [
  { name: 'oatmeal', colour: '#d6c8a8' },
  { name: 'bottle green', colour: '#2a4a36' },
  { name: 'navy', colour: '#2b3550' },
  { name: 'mustard', colour: '#c29a2f' },
];

/** What she has on under a cardigan, with its share: her polo, a shirt (no tie) or a plaid buttoned over her polo. */
export const CARDIGAN_UNDER: [string, number][] = [
  ['polo', 0.5],
  ['shirt', 0.25],
  ['plaid', 0.25],
];

/** The most buttons undone on a shirt or plaid under a cardigan: a cool day, as a shirt and tie's (#1626). */
export const CARDIGAN_SHIRT_BUTTONS = 2;

/** The plaid flannels: a ground, a broad check across it and a thin line. */
export const PLAID_PALETTE = [
  { name: 'red and black', colours: ['#a3222a', '#1b1414', '#d9c9a0'] },
  { name: 'green and navy', colours: ['#2f5a3c', '#1d2740', '#c9b45a'] },
  { name: 'blue and white', colours: ['#3d6aa8', '#e8e6e0', '#1c2a48'] },
  { name: 'brown and cream', colours: ['#6b4a32', '#e3d6b8', '#2a1d14'] },
];

/** The polo worn over her own: white or black. */
export const OVER_POLO_COLOURS = ['#f1efe8', '#1c1c1e'];

/** The string crop-top. */
export const CROP_COLOURS = ['#151515', '#f3f0ea', '#d4508c', '#58b5c9'];

/** The shirt worn with a tie: white or pale blue. */
export const SHIRT_COLOURS = [
  { name: 'white', colour: '#f4f3ef' },
  { name: 'pale blue', colour: '#c4d7ec' },
];

export const DEFAULT_OUTFIT_PARAMS = {
  warmAbove: 20, // degrees C: a day this warm at its warmest is a day for a crop-top
  plaidOpenChance: 0.5, // how often a plaid shirt is worn open over the polo rather than buttoned over it
  shirtOverPoloChance: 0.5, // how often a shirt and tie is worn over the polo rather than on its own
  cardiganBelow: 15, // degrees C: a day whose warmest is under this may be a day for a cardigan (#868)
};

export const OUTFIT_PARAM_RANGES = {
  warmAbove: [10, 30, 0.5],
  plaidOpenChance: [0, 1, 0.05],
  shirtOverPoloChance: [0, 1, 0.05],
  cardiganBelow: [0, 25, 0.5],
};

/** Whether a day whose warmest is `peak` (degrees C) is cool enough for a cardigan. */
export function cardiganDay(peak: number, p: Pick<typeof DEFAULT_OUTFIT_PARAMS, 'cardiganBelow'> = DEFAULT_OUTFIT_PARAMS): boolean {
  return peak < p.cardiganBelow;
}

/**
 * Today's outfit for a girl. `odds`: { polo, plaid, doublePolo, cropTop } (they needn't add up to 1), and `shirtTie`, the chance
 * that a shirt and tie takes the place of whatever else she'd have worn; `warm`: whether the day is warm enough for a crop-top (if
 * not, its share goes to the polo); `popped`: her chance of a popped collar; `underOpen` and `shirtButtons`: her ranges of buttons
 * undone on the polo under a second one and on a shirt (a buttoned plaid, or a shirt and tie when it's loosened); `tieLoose`: her chance of wearing a shirt and tie loosened rather
 * than done right up. Always draws the same number of randoms, so one girl's deal doesn't move the other's. The shirt and tie's
 * come from `extra`, a stream of their own, so adding it moved nobody's other outfits (without one they follow on in `random`).
 * A cardigan (#868) comes from `knit`, a stream of its own too, and only on a `cool` day (cardiganDay): her `odds.cardigan` is the
 * chance of one, `cardiganOpenChance` of wearing it open, `cardiganButtons` her range undone when buttoned, and `cardiganPushed`
 * whether she wears its sleeves pushed up. Without `knit` there is never one and nothing is drawn for it.
 * A rugby shirt (#869) comes from `rugger`, a stream of its own, on any day but a crop-top one (`warm`): her `odds.rugby` is the chance
 * of one, in place of whatever else she'd wear but a cardigan on a cool day, and `rugbyButtons` her range of its two buttons undone.
 * Without `rugger` there is never one.
 * Dungarees (#870) come from `bib`, a stream of their own, over any top in DUNGAREE_TOPS: `dungarees` her chance of them, `strapDown` and
 * `sideOpen` her chances of a strap let down and a hip button undone. They take the place of her long bottoms (bottoms.js bottomsOf), so
 * on a day for shorts she wears her shorts. Without `bib` there are never any.
 * Returns { kind, plaid, plaidOpen, over, crop, popped, underOpen, shirtButtons, shirt, shirtOverPolo,
 * tieLoose, tieDrop, cardigan, cardiganOpen, cardiganButtons, cardiganOver, cardiganPushed, rugby, rugbyButtons, dungarees, strapDown,
 * sideOpen, dungareesColour }.
 */
/** The most of a shirt and tie's buttons undone on a day that isn't warm enough for a crop-top: loosened, never opened up (#1626). */
export const SHIRT_TIE_COOL_BUTTONS = 2;

/** The rest of what dealOutfit is told: her habits, the day, and the streams for the later garments. */
export interface OutfitDealOpts {
  warm?: boolean;
  popped?: number;
  underOpen?: number[];
  shirtButtons?: number[];
  tieLoose?: number;
  extra?: (() => number) | null;
  cool?: boolean;
  knit?: (() => number) | null;
  cardiganOpenChance?: number;
  cardiganButtons?: number[];
  cardiganPushed?: boolean;
  rugger?: (() => number) | null;
  rugbyButtons?: number[];
  bib?: (() => number) | null;
  dungarees?: number;
  strapDown?: number;
  sideOpen?: number;
  p?: typeof DEFAULT_OUTFIT_PARAMS;
}

export function dealOutfit(
  random: () => number,
  odds: OutfitOdds,
  {
    warm = false,
    popped = 0,
    underOpen = [0, 0],
    shirtButtons = [0, 0],
    tieLoose = 0,
    extra = null,
    cool = false,
    knit = null,
    cardiganOpenChance = 0,
    cardiganButtons = [1, 1],
    cardiganPushed = false,
    rugger = null,
    rugbyButtons = [0, 0],
    bib = null,
    dungarees = 0,
    strapDown = 0,
    sideOpen = 0,
    p = DEFAULT_OUTFIT_PARAMS,
  }: OutfitDealOpts = {},
): OutfitTop {
  const r = Array.from({ length: 8 }, () => random());
  const e = Array.from({ length: 5 }, () => (extra ?? random)());
  const c = knit ? Array.from({ length: 5 }, () => knit()) : [1, 1, 0, 0, 0];
  const g = rugger ? Array.from({ length: 3 }, () => rugger()) : [1, 0, 0];
  const d = bib ? Array.from({ length: 4 }, () => bib()) : [1, 1, 1, 0];
  const between = ([lo, hi]: number[], x: number) => lo + Math.min(hi - lo, Math.floor(x * (hi - lo + 1)));
  const share: OutfitOdds = { ...odds };
  if (!warm) {
    share.polo = (share.polo ?? 0) + (share.cropTop ?? 0);
    share.cropTop = 0;
  }
  share.shirtTie = 0;
  share.cardigan = 0;
  share.rugby = 0;
  const kinds = Object.keys(OUTFIT_KINDS);
  const total = kinds.reduce((s, k) => s + (share[k] ?? 0), 0) || 1;
  let kind = 'polo';
  let acc = 0;
  for (const k of kinds) {
    acc += (share[k] ?? 0) / total;
    if (r[0] < acc) {
      kind = k;
      break;
    }
  }
  if (e[0] < (odds.shirtTie ?? 0)) kind = 'shirtTie';
  // A rugby shirt in place of it, but not on a day warm enough for a crop-top: heavy cotton with long sleeves (#869).
  if (!warm && g[0] < (odds.rugby ?? 0)) kind = 'rugby';
  // On a cool day a cardigan takes the place of whatever else she'd have worn, a shirt and tie too (#868).
  if (cool && c[0] < (odds.cardigan ?? 0)) kind = 'cardigan';
  // A shirt and tie open past its second button only on a crop-top day; any other day it is done right up or loosened (#1626); a shirt
  // or plaid under a cardigan the same.
  const buttons = between(shirtButtons, r[7]);
  const pick = <T>(list: T[], x: number): T => list[Math.min(list.length - 1, Math.floor(x * list.length))];
  let under = 0;
  const cardiganOver = CARDIGAN_UNDER.find(([, share]) => c[4] < (under += share))?.[0] ?? 'polo';
  const cooled = (kind === 'shirtTie' && !warm) || kind === 'cardigan';
  // Dungarees (#870) over her polo, a plaid, two polos or a rugby shirt, in place of whatever long bottoms the weather deals her (bottoms.js).
  const bibbed = DUNGAREE_TOPS.includes(kind) && d[0] < dungarees;
  return {
    kind,
    plaid: pick(PLAID_PALETTE, r[1]).colours,
    plaidOpen: r[2] < p.plaidOpenChance,
    over: pick(OVER_POLO_COLOURS, r[3]),
    crop: pick(CROP_COLOURS, r[4]),
    popped: !['cropTop', 'shirtTie', 'cardigan', 'rugby'].includes(kind) && r[5] < popped, // nobody pops a collar with a tie on, under a cardigan or a rugby shirt's stiff one
    underOpen: between(underOpen, r[6]), // in two polos, the buttons undone on hers under the other (the top one has her usual)
    shirtButtons: cooled ? Math.min(kind === 'cardigan' ? CARDIGAN_SHIRT_BUTTONS : SHIRT_TIE_COOL_BUTTONS, buttons) : buttons, // a shirt's buttons undone: none, done right up, to a few
    shirt: pick(SHIRT_COLOURS, e[1]).colour,
    shirtOverPolo: e[2] < p.shirtOverPoloChance,
    tieLoose: e[3] < tieLoose,
    tieDrop: Math.round((0.02 + 0.01 * e[4]) * 1000) / 1000, // loosened, the knot pulled 2 to 3 cm down (or to the open neck's point)
    cardigan: pick(CARDIGAN_COLOURS, c[3]).colour,
    cardiganOpen: c[1] < cardiganOpenChance,
    cardiganButtons: between(cardiganButtons, c[2]), // buttoned, how many from the top are undone
    cardiganOver, // what she has on under it
    cardiganPushed: !!cardiganPushed, // its sleeves pushed up her forearms
    rugby: pick(RUGBY_COLOURS, g[1]).colours,
    rugbyButtons: between(rugbyButtons, g[2]), // of its two, how many are undone from the top
    dungarees: bibbed,
    strapDown: bibbed && d[1] < strapDown, // one strap let down, hanging behind her
    sideOpen: bibbed && d[2] < sideOpen, // the upper button at her left hip undone
    dungareesColour: pick(DUNGAREE_COLOURS, d[3]).colour,
  };
}

/**
 * Whether the game deals dungarees on its own (#870). Off until the bib holds together under her bust and the back waistband lies flat
 * at her right hip: the girls' odds stay in characters.js, and the panel, the console and `scene dungarees` still put them on.
 */
export const DUNGAREES_DEALT = false;

/** The tops dungarees go over (#870): not a crop-top, a shirt and tie or a cardigan. */
export const DUNGAREE_TOPS = ['polo', 'plaid', 'doublePolo', 'rugby'];

/** A style as completeStyle fills it in: the top, her hair, her bottoms and the gilet (and anything else the style had, untyped here). */
export interface CompleteStyle extends OutfitTop {
  ponytail: boolean;
  band: string;
  bottoms: string;
  socks: string | null;
  trainers: boolean;
  gilet: string | null;
  quilt: string;
  giletChest: boolean;
}

/** A style with anything missing filled in, so the debug panel can switch to any kind (e.g. one dealt before a field existed). */
export function completeStyle(style: object = {}): CompleteStyle {
  return {
    kind: 'polo',
    plaid: PLAID_PALETTE[0].colours,
    plaidOpen: false,
    over: OVER_POLO_COLOURS[0],
    crop: CROP_COLOURS[0],
    popped: false,
    underOpen: 0,
    shirtButtons: 0,
    shirt: SHIRT_COLOURS[0].colour,
    shirtOverPolo: false,
    tieLoose: false,
    tieDrop: 0.025,
    cardigan: CARDIGAN_COLOURS[0].colour,
    cardiganOpen: false,
    cardiganButtons: 1,
    cardiganOver: 'polo',
    cardiganPushed: false,
    rugby: RUGBY_COLOURS[0].colours,
    rugbyButtons: 0,
    dungarees: false,
    strapDown: false,
    sideOpen: false,
    dungareesColour: DUNGAREE_COLOURS[0].colour,
    ponytail: false,
    band: '#151515',
    bottoms: 'shorts',
    socks: null,
    trainers: false,
    ...NO_GILET,
    ...style,
  };
}

/**
 * How many of her shirt's buttons are undone as she has it on: a buttoned plaid's are her `shirtButtons`; a shirt and tie's are
 * none with the tie done right up, and loosened at least the top one. One number for both, set by "shirt buttons undone".
 */
export function shirtButtonsUndone(style: StyleSeen = {}): number {
  const n = style.shirtButtons ?? 0;
  if (style.kind !== 'shirtTie') return n;
  return style.tieLoose ? Math.max(1, n) : 0;
}

/**
 * The style with that many shirt buttons undone. On a shirt and tie the tie goes with them: done right up with none undone,
 * loosened with any.
 */
export function withShirtButtons<S extends StyleSeen>(style: S, n: number): S & { shirtButtons: number } {
  const next = { ...style, shirtButtons: n };
  return style.kind === 'shirtTie' ? { ...next, tieLoose: n > 0 } : next;
}

/** Which outfits a girl may wear: the crop-top only for one with a chance of it (Jess). */
export function outfitsFor(odds: { cropTop?: number } = {}): string[] {
  return Object.keys(OUTFIT_KINDS).filter((k) => k !== 'cropTop' || (odds.cropTop ?? 0) > 0);
}

/** A short description for the debug panel and the console, with her hair if it's tied back, her bottoms and what she has on for the weather. */
export function describeOutfit(o: StyleSeen | null | undefined): string {
  const top = describeTop(o);
  const acc = describeAccessories(o ?? {});
  return [o?.ponytail ? `${top}, her hair in a ponytail` : top, describeGilet(o ?? {}), describeBottoms(o ?? {}), acc].filter(Boolean).join(', ');
}

const plaidName = (o: StyleSeen) => PLAID_PALETTE.find((q) => q.colours === o.plaid || q.colours[0] === o.plaid?.[0])?.name ?? 'plaid';

function describeTop(o: StyleSeen | null | undefined) {
  if (!o || o.kind === 'polo' || !o.kind) return `her polo${o?.popped ? ', collar popped' : ''}`;
  if (o.kind === 'cropTop') return 'a crop-top';
  if (o.kind === 'shirtTie') {
    const shirt = SHIRT_COLOURS.find((s) => s.colour === o.shirt)?.name ?? 'white';
    return `a ${shirt} shirt and tie${o.shirtOverPolo ? ' over her polo' : ''}, ${o.tieLoose ? 'the tie loosened' : 'done right up'}`;
  }
  if (o.kind === 'cardigan') {
    const wool = CARDIGAN_COLOURS.find((c) => c.colour === o.cardigan)?.name ?? 'oatmeal';
    const under = o.cardiganOver === 'shirt' ? `a ${SHIRT_COLOURS.find((s) => s.colour === o.shirt)?.name ?? 'white'} shirt` : o.cardiganOver === 'plaid' ? `a ${plaidName(o)} plaid shirt` : 'her polo';
    return `${/^[aeiou]/.test(wool) ? 'an' : 'a'} ${wool} cardigan ${o.cardiganOpen ? 'worn open' : 'buttoned'} over ${under}`;
  }
  if (o.kind === 'rugby') {
    const pair = RUGBY_COLOURS.find((q) => q.colours === o.rugby || q.colours[0] === o.rugby?.[0])?.name ?? 'hooped';
    const n = o.rugbyButtons ?? 0;
    return `a ${pair} rugby shirt, ${n === 0 ? 'done up' : n === 1 ? 'one button undone' : 'both buttons undone'}`;
  }
  if (o.kind === 'doublePolo') return `two polos (${o.over === OVER_POLO_COLOURS[0] ? 'white' : 'black'} over hers)${o.popped ? ', collars popped' : ''}`;
  return `a ${plaidName(o)} plaid shirt, ${o.plaidOpen ? 'open over her polo' : 'buttoned over her polo'}${o.popped ? ', collar popped' : ''}`;
}

/**
 * What she says about her clothes the first time you talk to her on a day she's in something that wants explaining (a shirt and
 * tie: the voice line's name), or null. `saidOn`: the day she last said it.
 */
export function outfitRemark(style: { kind?: string } | null | undefined, day: number, saidOn: number | null | undefined): string | null {
  return style?.kind === 'shirtTie' && saidOn !== day ? 'shirtTie' : null;
}
