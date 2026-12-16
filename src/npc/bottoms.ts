// What each girl wears on her legs today, dealt each morning with her outfit (outfits.js) from the day's weather: her shorts on a warm
// day, and on a cooler one jeans tucked into her wellies, black leggings or grey joggers, never shorts in the cold or the snow. With
// wellies on and not jeans, she may have thick socks folded over their tops; on a dry warm day, trainers in place of the wellies (and
// Jess regrets them in the mud, muddyLines.js). Each girl's odds are in characters.js (bottomOdds). Pure.
// docs/decisions/girls.md, "Bottoms for the weather (#183, was TODO 292)".

export const BOTTOM_KINDS: Record<string, { label: string } | undefined> = {
  shorts: { label: 'her shorts' },
  jeans: { label: 'jeans' },
  leggings: { label: 'leggings' },
  joggers: { label: 'joggers' },
  dungarees: { label: 'dungarees' }, // dealt with her top (outfits.js, #870), on a day for long bottoms
};

/** The long bottoms' colours: mid-blue denim, black leggings, grey marl joggers. Her shorts keep her own colour (outfit.js OUTFITS). */
export const BOTTOM_COLOURS = { jeans: '#4d6a94', leggings: '#1a1a1d', joggers: '#77797d', dungarees: '#4f6f9a' };

/** The dungarees' cloth (#870): mid-blue denim, or navy drill faded with wear. */
export const DUNGAREE_COLOURS = [
  { name: 'mid-blue denim', colour: '#4f6f9a' },
  { name: 'faded navy drill', colour: '#3b4868' },
];

/** Thick welly socks, folded over the tops. */
export const SOCK_COLOURS = [
  { name: 'cream', colour: '#d8cfbd' },
  { name: 'heather grey', colour: '#8d8a86' },
  { name: 'red', colour: '#9a3a34' },
  { name: 'green', colour: '#55653f' },
];

/** White trainers going grey. */
export const TRAINER_COLOUR = '#e2e0da';

/** The kinds of day dry enough for trainers. */
export const DRY_KINDS = ['sunny', 'fair'];

export const DEFAULT_BOTTOM_PARAMS = {
  shortsFrom: 14, // degrees C: a day colder than this at its warmest is never a day for shorts
  shortsSure: 18, // and from this warm, shorts unless she fancies otherwise (her odds); in between, some days each
  trainersFrom: 16, // degrees C: a dry day this warm at its warmest may be a day for trainers rather than wellies
};

export const BOTTOM_PARAM_RANGES = {
  shortsFrom: [0, 25, 0.5],
  shortsSure: [5, 30, 0.5],
  trainersFrom: [5, 30, 0.5],
};

/** What the day is like for her legs: `peak` (the day's warmest, degrees C) and `kind` (a WEATHER_KINDS key). */
/** Her odds for the bottoms: see dealBottoms. */
export interface BottomOdds { shorts?: number, jeans?: number, leggings?: number, joggers?: number, socks?: number, trainers?: number }

/** What she has on her legs and feet, as her style holds it. */
export interface BottomStyle {
  bottoms?: string, socks?: string | null, trainers?: boolean, dungarees?: boolean, dungareesColour?: string, strapDown?: boolean, sideOpen?: boolean,
}

export function bottomsDay(
  { peak, kind }: { peak: number, kind: string },
  p: typeof DEFAULT_BOTTOM_PARAMS = DEFAULT_BOTTOM_PARAMS,
): { shorts: number, dryWarm: boolean } {
  const snow = kind === 'snow';
  const span = Math.max(0.5, p.shortsSure - p.shortsFrom);
  // How much of a day for shorts it is: none in the cold or the snow, all of one from shortsSure up.
  const shorts = snow || peak < p.shortsFrom ? 0 : Math.min(1, 0.25 + (0.75 * (peak - p.shortsFrom)) / span);
  return { shorts, dryWarm: !snow && DRY_KINDS.includes(kind) && peak >= p.trainersFrom };
}

const pick = <T>(list: T[], x: number): T => list[Math.min(list.length - 1, Math.floor(x * list.length))];

/**
 * Today's bottoms for a girl. `day`: bottomsDay's. `odds`: { shorts (her keenness on shorts on a day for them), jeans, leggings, joggers
 * (her shares of the long ones), socks (her chance of socks over her welly tops), trainers (her chance of trainers on a dry warm day) }.
 * Always draws the same number of randoms, so one girl's deal doesn't move the other's. Returns { bottoms, socks, trainers }: a
 * BOTTOM_KINDS key, a sock colour or null, and whether she has trainers on.
 */
export function dealBottoms(
  random: () => number,
  day: { shorts: number, dryWarm: boolean },
  odds: BottomOdds = {},
): { bottoms: string, socks: string | null, trainers: boolean } {
  const r = Array.from({ length: 5 }, () => random());
  const shorts = r[0] < day.shorts * (odds.shorts ?? 1);
  const long = ['jeans', 'leggings', 'joggers'] as const;
  const total = long.reduce((s, k) => s + (odds[k] ?? 1), 0) || 1;
  let bottoms: string = 'jeans';
  let acc = 0;
  for (const k of long) {
    acc += (odds[k] ?? 1) / total;
    if (r[1] < acc) {
      bottoms = k;
      break;
    }
  }
  if (shorts) bottoms = 'shorts';
  const trainers = day.dryWarm && r[2] < (odds.trainers ?? 0);
  // Socks fold over a welly's top: none in trainers, and none over jeans, which are tucked into the wellies.
  const socks = !trainers && bottoms !== 'jeans' && r[3] < (odds.socks ?? 0) ? pick(SOCK_COLOURS, r[4]).colour : null;
  return { bottoms, socks, trainers };
}

/** Her shorts and wellies: what a style dealt before the bottoms existed has. */
export const NO_BOTTOMS: { bottoms: string, socks: string | null, trainers: boolean } = { bottoms: 'shorts', socks: null, trainers: false };

/** Whether a style's bottoms are a kind there is. */
const known = (bottoms: string | undefined): bottoms is string => bottoms !== undefined && !!BOTTOM_KINDS[bottoms];

/**
 * Which bottoms she has on, whatever the style says: an unknown or missing kind is her shorts. Dungarees dealt with her top (`dungarees`,
 * outfits.js) take the place of whatever long bottoms the weather dealt her, never of her shorts on a warm day.
 */
export function bottomsOf(style: BottomStyle = {}): string {
  if (style.dungarees && known(style.bottoms) && style.bottoms !== 'shorts') return 'dungarees';
  return known(style.bottoms) ? style.bottoms : 'shorts';
}

/** The style in dungarees or out of them (the debug panel and the console): into them from her shorts she is in jeans' weather. */
export function withDungarees<S extends BottomStyle>(style: S, on = true): S & { dungarees: boolean, bottoms: string | undefined } {
  if (on) return { ...style, dungarees: true, bottoms: style.bottoms === 'shorts' || !known(style.bottoms) ? 'jeans' : style.bottoms };
  return { ...style, dungarees: false, bottoms: style.bottoms === 'dungarees' ? 'jeans' : style.bottoms };
}

/** What she has on her feet: trainers, or her wellies with or without socks over their tops (never in trainers). Dungarees are tucked into her wellies. */
export function feetOf(style: BottomStyle = {}): { trainers: boolean, wellies: boolean, socks: string | null } {
  if (bottomsOf(style) === 'dungarees') return { trainers: false, wellies: true, socks: null };
  if (style.trainers) return { trainers: true, wellies: false, socks: null };
  return { trainers: false, wellies: true, socks: style.socks ?? null };
}

/** What she notices about the mud on her: a muddy girl in trainers notices the trainers. `kind` is muddiness.js's noticing. */
export function mudRemark(kind: string, style: BottomStyle = {}): string {
  return kind === 'mud' && style.trainers ? 'trainers' : kind;
}

/** A short description for the debug panel and the console, or null for her usual shorts and wellies. */
export function describeBottoms(style: BottomStyle = {}): string | null {
  const kind = bottomsOf(style);
  if (kind === 'dungarees') {
    const cloth = DUNGAREE_COLOURS.find((c) => c.colour === style.dungareesColour)?.name ?? DUNGAREE_COLOURS[0].name;
    return [`${cloth} dungarees tucked into her wellies`, style.strapDown ? 'a strap down' : null, style.sideOpen ? 'a side undone' : null].filter(Boolean).join(', ');
  }
  if (kind === 'shorts' && !style.trainers && !style.socks) return null;
  const legWords: Record<string, string | undefined> = { shorts: 'shorts', jeans: 'jeans tucked into her wellies', leggings: 'leggings', joggers: 'joggers' };
  const legs = legWords[kind];
  if (style.trainers) return `${kind === 'jeans' ? 'jeans' : legs} and white trainers`;
  const sock = SOCK_COLOURS.find((s) => s.colour === style.socks)?.name;
  return sock ? `${legs}, ${sock} socks over her wellies` : `${legs}${kind === 'jeans' ? '' : ' and wellies'}`;
}
