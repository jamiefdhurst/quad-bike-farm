// What each girl wears for the weather beyond her clothes, dealt each day with her outfit (outfits.js) from the day's weather: a
// woolly hat and gloves on a frosty day, sunglasses pushed up on her head on a bright one, a hair band on a windy one. One thing on
// her head at a time: a hat over sunglasses, sunglasses over a band. What is on her head comes off under a helmet or a wax jacket's
// hood and goes back on after; gloves stay on. Each girl's odds are in characters.js (accessoryOdds). Pure.
// docs/decisions/girls.md, "Accessories by the weather (#182, was TODO 291)".

import { WEATHER_KINDS } from '../world/weather.ts';

import { createRandom } from '../core/random.ts';
import { dealBottoms, bottomsDay } from './bottoms.ts';
import type { BottomOdds } from './bottoms.ts';

// Her bottoms are dealt for the weather beside these (#183): game.js takes all she wears for the weather from here (weatherWear).
export { mudRemark } from './bottoms.ts';
import { DEFAULT_BOTTOM_PARAMS, BOTTOM_PARAM_RANGES } from './bottoms.ts';
import { dealGilet, giletDay, DEFAULT_GILET_PARAMS, GILET_PARAM_RANGES } from './gilet.ts';

/** The woolly hats: plain dull colours. */
export const HAT_COLOURS = [
  { name: 'charcoal', colour: '#3b3d42' },
  { name: 'navy', colour: '#2b3447' },
  { name: 'olive', colour: '#4b5140' },
  { name: 'burgundy', colour: '#5c2b31' },
  { name: 'oatmeal', colour: '#8b7f6b' },
];

/** Knitted or fleece gloves. */
export const GLOVE_COLOURS = [
  { name: 'black', colour: '#262629' },
  { name: 'grey', colour: '#55595f' },
  { name: 'brown', colour: '#5a4636' },
  { name: 'green', colour: '#3a4a3b' },
];

/** Stretchy hair bands. */
export const HAIR_BAND_COLOURS = [
  { name: 'black', colour: '#1b1b1e' },
  { name: 'navy', colour: '#28324a' },
  { name: 'dusky pink', colour: '#9c6270' },
  { name: 'grey', colour: '#6c6f74' },
];

/** A named colour on one of the lists. */
export interface NamedColour { name: string, colour: string }

/** A list's colours by a name with no spaces (for the panel and the console), and `none`. */
export function picks(list: NamedColour[]): Record<string, string | null> {
  return { none: null, ...Object.fromEntries(list.map((c) => [c.name.replace(/ /g, '-'), c.colour])) };
}

/** The pick for a colour of a list (picks' key), `none` for none. */
export function pickName(list: NamedColour[], colour: string | null | undefined): string {
  const hit = list.find((c) => c.colour === colour);
  return hit ? hit.name.replace(/ /g, '-') : 'none';
}

/** The kinds of day that bring each out. */
export const BRIGHT_KINDS = ['sunny', 'fair'];

export const DEFAULT_ACCESSORY_PARAMS = {
  hatBelow: 3, // degrees C: a day this cold at its warmest is a day for a woolly hat and gloves
  windyFrom: 1, // a day whose wind (weather.ts, 1 an ordinary overcast day's) is this or more is a day for a hair band
};

export const ACCESSORY_PARAM_RANGES = {
  hatBelow: [-5, 15, 0.5],
  windyFrom: [0, 2, 0.05],
};

/** What the day is like for them: `peak` (the day's warmest, degrees C) and `kind` (a WEATHER_KINDS key). */
export function accessoryDay(
  { peak, kind }: { peak: number, kind: string },
  p: typeof DEFAULT_ACCESSORY_PARAMS = DEFAULT_ACCESSORY_PARAMS,
): AccessoryDay {
  const kinds: Record<string, { wind?: number } | undefined> = WEATHER_KINDS;
  return {
    cold: peak <= p.hatBelow,
    bright: BRIGHT_KINDS.includes(kind),
    windy: (kinds[kind]?.wind ?? 1) >= p.windyFrom,
  };
}

/** What a day is like for the accessories. */
export interface AccessoryDay { cold: boolean, bright: boolean, windy: boolean }

/** Her chance of each on a day for it, and of a bobble on her hat. */
export interface AccessoryOdds { hat?: number, gloves?: number, sunglasses?: number, hairBand?: number, bobble?: number }

/** What she wears beyond her clothes: a colour or null for the hat, gloves and band. */
export interface AccessoryStyle { hat?: string | null, bobble?: boolean, gloves?: string | null, sunglasses?: boolean, hairBand?: string | null }

const pick = (list: NamedColour[], x: number) => list[Math.min(list.length - 1, Math.floor(x * list.length))].colour;

/**
 * Today's accessories for a girl. `day`: accessoryDay's. `odds`: her chance of each on a day for it ({ hat, gloves, sunglasses,
 * hairBand }) and `bobble`, her chance of a bobble on her hat. Always draws the same number of randoms, so one girl's deal doesn't move
 * the other's. Returns { hat, bobble, gloves, sunglasses, hairBand }: a colour or null for the hat, gloves and band.
 */
export function dealAccessories(
  random: () => number,
  day: AccessoryDay,
  odds: AccessoryOdds = {},
): { hat: string | null, bobble: boolean, gloves: string | null, sunglasses: boolean, hairBand: string | null } {
  const r = Array.from({ length: 8 }, () => random());
  const hat = day.cold && r[0] < (odds.hat ?? 0);
  const gloves = day.cold && r[1] < (odds.gloves ?? 0);
  const sunglasses = !hat && day.bright && r[2] < (odds.sunglasses ?? 0);
  const hairBand = !hat && !sunglasses && day.windy && r[3] < (odds.hairBand ?? 0);
  return {
    hat: hat ? pick(HAT_COLOURS, r[4]) : null,
    bobble: hat && r[5] < (odds.bobble ?? 0),
    gloves: gloves ? pick(GLOVE_COLOURS, r[6]) : null,
    sunglasses,
    hairBand: hairBand ? pick(HAIR_BAND_COLOURS, r[7]) : null,
  };
}

/** What she has on her head, one thing at a time whatever the style says (the panel can set them all): a hat, else sunglasses, else a band. */
export function onHead(style: AccessoryStyle = {}): { hat: boolean, sunglasses: boolean, hairBand: boolean } {
  return { hat: !!style.hat, sunglasses: !style.hat && !!style.sunglasses, hairBand: !style.hat && !style.sunglasses && !!style.hairBand };
}

/**
 * Which of them she has on now: what is on her head is off under a helmet or her hood (in her pocket, it came through the hood's
 * cloth); gloves stay on whatever is on her head.
 */
export function accessoriesShown(
  style: AccessoryStyle = {},
  { helmet = false, hood = false }: { helmet?: boolean, hood?: boolean } = {},
): { hat: boolean, sunglasses: boolean, hairBand: boolean, gloves: boolean } {
  const worn = onHead(style);
  return {
    hat: worn.hat && !helmet && !hood,
    sunglasses: worn.sunglasses && !helmet && !hood,
    hairBand: worn.hairBand && !helmet && !hood,
    gloves: !!style.gloves,
  };
}

/** A short description for the debug panel and the console, or null with none of them. */
export function describeAccessories(style: AccessoryStyle = {}): string | null {
  const name = (list: NamedColour[], c: string) => list.find((x) => x.colour === c)?.name ?? '';
  const a = (word: string) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`);
  const parts: string[] = [];
  if (style.hat) parts.push(`${a(`${name(HAT_COLOURS, style.hat)} woolly hat`.trim())}${style.bobble ? ' with a bobble' : ''}`);
  if (style.gloves) parts.push(`${name(GLOVE_COLOURS, style.gloves)} gloves`.trim());
  if (style.sunglasses) parts.push('sunglasses pushed up on her head');
  if (style.hairBand) parts.push(a(`${name(HAIR_BAND_COLOURS, style.hairBand)} hair band`.trim()));
  return parts.length ? parts.join(', ') : null;
}

/**
 * What the girls wear for a day's weather: the accessories, the bottoms and a gilet, each from its own stream of the farm seed for the day, so a day
 * replays the same and one doesn't move the other. `weather`: { peak, kind }; `params`: DEFAULT_WEATHER_WEAR_PARAMS's. Returns a deal for each girl in turn, `(character)` to the
 * style fields both add.
 */
export function weatherWear(
  farmSeed: number,
  day: number,
  weather: { peak: number, kind: string },
  params: typeof DEFAULT_WEATHER_WEAR_PARAMS = DEFAULT_WEATHER_WEAR_PARAMS,
): (character: { accessoryOdds?: AccessoryOdds, bottomOdds?: BottomOdds, giletOdds?: object }) => object {
  const accessoryRandom = createRandom((farmSeed ^ 0xacc5) + day * 7919);
  const bottomsRandom = createRandom((farmSeed ^ 0xb077) + day * 7919);
  const giletRandom = createRandom((farmSeed ^ 0x9113) + day * 7919); // a gilet on a cool day (gilet.js, #184), on its own stream too
  const accessories = accessoryDay(weather, params);
  const bottoms = bottomsDay(weather, params);
  const gilet = giletDay(weather, params);
  return (character) => ({
    ...dealAccessories(accessoryRandom, accessories, character.accessoryOdds),
    ...dealBottoms(bottomsRandom, bottoms, character.bottomOdds),
    ...dealGilet(giletRandom, gilet, character.giletOdds),
  });
}

/** Everything they wear for the weather tuned as one: the accessories' numbers, the bottoms' (bottoms.js) and the gilet's (gilet.js), whose names don't clash. */
export const DEFAULT_WEATHER_WEAR_PARAMS = { ...DEFAULT_ACCESSORY_PARAMS, ...DEFAULT_BOTTOM_PARAMS, ...DEFAULT_GILET_PARAMS };
export const WEATHER_WEAR_PARAM_RANGES = { ...ACCESSORY_PARAM_RANGES, ...BOTTOM_PARAM_RANGES, ...GILET_PARAM_RANGES };

