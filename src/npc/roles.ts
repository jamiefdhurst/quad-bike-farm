// Everyone else dressed from the girls' wardrobe (#867): the neighbour, the post's driver, the rolling road's tuner, the vehicle mover and the
// lane kids each have a role, and each day a role is dealt its clothes as Amy and Jess are (outfits.js `dealOutfit`), from a stream of the farm
// seed of its own, so a day replays the same and nobody else's deal moves. A role says which tops it may be dealt and how often, the colours it
// draws from, how many buttons it may have undone, and when a jumper or the wax jacket goes over it for the day's warmth and rain. Uniforms
// (the post's and the Hargreave's) keep their own layers for the weather and are dealt only what a uniform allows. A new character is a new
// line here. Pure: the dressing is outfit.js's, in the hosts that hold each rig.

import { dealOutfit, OUTFIT_KINDS, PLAID_PALETTE, OVER_POLO_COLOURS, SHIRT_COLOURS, type OutfitOdds, type OutfitTop } from './outfits.ts';
import { stream } from '../core/random.ts';
import { KIDS_TOPS } from '../world/kids.ts';
import { postieOutfit, POSTIE } from '../world/postRound.ts';
import { tunerOutfit, TUNER } from '../world/tunerLook.ts';
import { NEIGHBOUR_HEIGHT } from '../world/neighbourLook.ts';

/** Rain falling (0..1) at which a role's wax jacket goes on whatever the warmth, as the post's red waterproof does (postRound.js). */
export const COAT_IN_RAIN = 0.1;

/** The weather a role dresses for: °C and rain falling (0..1). */
export interface RoleWeather { temperature?: number, rain?: number }

/** An outfit for outfit.js, as far as the roles build one: anything of the body's own, and its colours. */
export type RoleOutfit = Record<string, unknown> & { colors?: Record<string, string | null>, style?: object };

/** A role's outfit and what it has on, in words. */
export interface Dressed { outfit: RoleOutfit, wears: string[] }

/** One role (see ROLES). */
export interface Role {
  label: string;
  stream: string;
  height: number;
  slots?: number;
  odds: OutfitOdds;
  polos: string[];
  jumpers: string[];
  coats: string[];
  colors?: Record<string, string>;
  popped?: number;
  poloOpen?: number[];
  underOpen?: number[];
  shirtButtons?: number[];
  tieLoose?: number;
  jumperBelow?: number;
  coatBelow?: number | null;
  workJacket?: boolean;
  uniform?: (weather: RoleWeather) => Dressed;
}

/** One of a role's deal for the day. */
export interface RoleDeal { style: OutfitTop, polo: string | null, jumper: string | null, coat: string | null, poloOpen: number }

/**
 * Each role: `label`; `stream`, its farm-seed stream; `odds`, its tops as `dealOutfit` takes them (never a crop-top: that is Jess's alone);
 * `polos`, `jumpers` and `coats`, the colours it draws from; `colors`, the body's paint under the clothes (shoes, and bare model jeans);
 * `popped`, a collar's chance of being popped; `poloOpen`, `underOpen` and `shirtButtons`, its ranges of buttons undone (a polo, a polo under
 * a second one, a buttoned plaid or a loosened shirt and tie); `tieLoose`; `jumperBelow` and `coatBelow`, °C of the day's warmest under which
 * each goes on (the coat in rain too); `workJacket`, its coat a matt zipped work jacket, not the wax one. A uniformed role has `uniform(weather)`, its own outfit for the weather, and is dealt only its polo's
 * buttons. `slots`: how many of it there are at once (the kids, by their place in the line). `height`: metres, on the girls' model.
 */
export const ROLES: Record<string, Role> = {
  neighbour: {
    label: 'the neighbour',
    stream: 'neighbour',
    height: NEIGHBOUR_HEIGHT,
    // A dairy farmer: her polo most days, a plaid over it often, now and then two polos; never a shirt and tie in the yard.
    odds: { polo: 0.4, plaid: 0.45, doublePolo: 0.15, shirtTie: 0 },
    polos: ['#6b4a6e', '#4f5d3a', '#7a6a58', '#5d6670'], // plum (her jumper's), moss, fawn, slate
    jumpers: ['#6b4a6e', '#4a3a4c'], // her plum jumper, or a darker one
    coats: ['#4a4a32', '#3b3326'], // an olive wax jacket, or a brown one
    colors: { shoes: '#2f3a2c' },
    popped: 0.05,
    poloOpen: [0, 1],
    underOpen: [0, 1],
    shirtButtons: [0, 1],
    tieLoose: 0,
    jumperBelow: 15, // she feels the cold sooner than the girls
    coatBelow: 8,
  },
  post: {
    label: 'Bev, the post',
    stream: 'post',
    height: POSTIE.height,
    // The post's red polo (postRound.js), its navy fleece when cool and red waterproof when cold or wet: a uniform, so always the polo.
    odds: { polo: 1 },
    polos: ['#c8102e'],
    jumpers: ['#1f2a44'],
    coats: ['#b3141f'],
    popped: 0,
    poloOpen: [0, 1],
    uniform: (weather) => postieOutfit(weather),
  },
  tuner: {
    label: 'the tuner',
    stream: 'tuner',
    height: TUNER.height,
    // The Hargreave's slate polo, its softshell when cold or wet (tunerLook.ts): a uniform. Its short work placket done up, or the top one undone.
    odds: { polo: 1 },
    polos: ['#26333d'],
    jumpers: [],
    coats: ['#26333d'],
    popped: 0,
    poloOpen: [0, 1],
    uniform: (weather) => tunerOutfit(weather),
  },
  mover: {
    label: 'the vehicle mover',
    stream: 'mover',
    height: 1.7,
    // Hi-vis orange: her polo, and a zipped work jacket of it, matt, in the cold or wet (the girls' wax jacket shone in it); a plaid over the polo some days, and the dealer's shirt and tie now and then.
    odds: { polo: 0.7, plaid: 0.3, shirtTie: 0.1 },
    polos: ['#e8731c'],
    jumpers: ['#2b3447', '#3a3a3a'],
    coats: ['#e8731c'],
    colors: { shoes: '#1d1d1f' },
    popped: 0.1,
    poloOpen: [0, 2],
    underOpen: [0, 1],
    shirtButtons: [0, 1],
    tieLoose: 0.5,
    jumperBelow: 12,
    coatBelow: 6,
    workJacket: true,
  },
  kid: {
    label: 'a lane kid',
    stream: 'kid',
    height: 1.3, // a ten-year-old
    slots: 3,
    // A polo in one of the kids' colours, a plaid over it some days, two polos now and then; never a shirt and tie (their school look is #547).
    // Never the wax jacket: they only ride out on a fine day, and cut for a grown woman it came 50 mm through a kid's thighs sat on her
    // mini moto (tests/rolesClothesKid.test.js). Their jumper on a cool one.
    odds: { polo: 0.5, plaid: 0.35, doublePolo: 0.15, shirtTie: 0 },
    polos: KIDS_TOPS,
    jumpers: KIDS_TOPS,
    coats: [],
    colors: { shoes: '#2a2a2a' },
    popped: 0.15,
    poloOpen: [0, 1],
    underOpen: [0, 1],
    shirtButtons: [0, 1],
    tieLoose: 0,
    jumperBelow: 14,
    coatBelow: null,
  },
};

/** Today's stream for one of a role (`slot`: a kid's place in the line): the farm seed's own for that role and day. */
export function roleRandom(farmSeed: number, day: number, role: Pick<Role, 'stream'>, slot = 0): () => number {
  return stream(farmSeed, 'clothes', role.stream, day, slot);
}

const pick = (list: string[], x: number) => (list.length ? list[Math.min(list.length - 1, Math.floor(x * list.length))] : null);
const between = ([lo, hi]: number[], x: number) => lo + Math.min(hi - lo, Math.floor(x * (hi - lo + 1)));

/**
 * One of a role's deal for the day: its top through `dealOutfit` (never warm enough for a crop-top), then its colours and its polo's buttons.
 * Always draws the same number of randoms. Returns { style, polo, jumper, coat, poloOpen }.
 */
export function dealRole(role: Role, random: () => number): RoleDeal {
  const style = dealOutfit(random, role.odds, {
    warm: false,
    popped: role.popped ?? 0,
    underOpen: role.underOpen ?? [0, 0],
    shirtButtons: role.shirtButtons ?? [0, 0],
    tieLoose: role.tieLoose ?? 0,
  });
  const r = Array.from({ length: 4 }, () => random());
  return { style, polo: pick(role.polos, r[0]), jumper: pick(role.jumpers, r[1]), coat: pick(role.coats, r[2]), poloOpen: between(role.poloOpen ?? [0, 0], r[3]) };
}

/** What a role puts on for the weather ({ temperature, rain }): its jumper under its `jumperBelow`, its wax jacket under `coatBelow` or in rain. */
export function roleLayers(role: Pick<Role, 'jumpers' | 'coats' | 'jumperBelow' | 'coatBelow'>, { temperature = 12, rain = 0 }: RoleWeather = {}):
  { jumper: boolean, coat: boolean } {
  // Number() as the comparison took them: no `coatBelow` never puts it on for the cold, a null one only below 0 °C.
  return {
    jumper: !!role.jumpers?.length && temperature < Number(role.jumperBelow),
    coat: !!role.coats?.length && (temperature < Number(role.coatBelow) || rain > COAT_IN_RAIN),
  };
}

/**
 * A role's outfit for outfit.js from its deal and the weather, over `base` (who she is: her hair and anything of her own, neighbourLook.js).
 * A uniform's own outfit for the weather takes only the deal's buttons. Returns { outfit, wears }: `wears` names what she has on, for the
 * panel and the console.
 */
export function roleOutfit(role: Role, deal: RoleDeal, weather: RoleWeather = {}, base: RoleOutfit = {}): Dressed {
  if (role.uniform) {
    const { outfit, wears } = role.uniform(weather);
    const undone = deal.poloOpen ? [`${deal.poloOpen} button${deal.poloOpen > 1 ? 's' : ''} undone`] : [];
    return { outfit: { ...outfit, poloOpen: deal.poloOpen, style: { ...outfit.style, popped: deal.style.popped } }, wears: [...wears, ...undone] };
  }
  const on = roleLayers(role, weather);
  const outfit: RoleOutfit = {
    ...base,
    // Under a work jacket the model's own shirt is painted as her jeans, or its tail hung out below the jacket's hem all round.
    colors: { ...(role.colors ?? {}), ...(base.colors ?? {}), shirt: on.coat && role.workJacket ? 'trousers' : deal.polo },
    polo: deal.polo,
    poloOpen: deal.poloOpen,
    style: deal.style,
    ...(on.jumper ? { jumper: deal.jumper } : {}),
    ...(on.coat ? { coat: deal.coat, ...(role.workJacket ? { workJacket: true } : {}) } : {}),
  };
  const wears = [describeTop(deal), ...(on.jumper ? [`a ${colourName(deal.jumper)} jumper`] : []), ...(on.coat ? [`a ${colourName(deal.coat)} ${role.workJacket ? 'work' : 'wax'} jacket`] : [])];
  return { outfit, wears };
}

/** The roles' colours by name, for the panel and the console. */
export const COLOUR_NAMES: Record<string, string | undefined> = {
  '#6b4a6e': 'plum',
  '#4f5d3a': 'moss green',
  '#7a6a58': 'fawn',
  '#5d6670': 'slate grey',
  '#4a3a4c': 'dark plum',
  '#4a4a32': 'olive',
  '#3b3326': 'brown',
  '#e8731c': 'hi-vis orange',
  '#2b3447': 'navy',
  '#3a3a3a': 'charcoal',
  '#c0392b': 'red',
  '#2a6f97': 'blue',
  '#e0a21f': 'yellow',
  '#5b8c3a': 'green',
  '#8a4f9e': 'purple',
};

// A colour left out (null, where the role has none) reads as "null", as it did in the template.
const colourName = (hex: string | null) => (hex === null ? null : COLOUR_NAMES[hex]) ?? hex;

/** What one of a role has on top, in words: "a fawn polo", "a red and black plaid shirt open over a plum polo, collar popped". */
export function describeTop({ style, polo, poloOpen }: Pick<RoleDeal, 'style' | 'polo' | 'poloOpen'>): string {
  const mine = `a ${colourName(polo)} polo${poloOpen && style.kind === 'polo' ? `, ${poloOpen} button${poloOpen > 1 ? 's' : ''} undone` : ''}`;
  const popped = style.popped ? ', collar popped' : '';
  if (style.kind === 'plaid') {
    const plaid = PLAID_PALETTE.find((q) => q.colours[0] === style.plaid?.[0])?.name ?? 'check';
    return `a ${plaid} plaid shirt ${style.plaidOpen ? 'open' : 'buttoned'} over ${mine}${popped}`;
  }
  if (style.kind === 'doublePolo') return `a ${style.over === OVER_POLO_COLOURS[0] ? 'white' : 'black'} polo over ${mine}${popped}`;
  if (style.kind === 'shirtTie') {
    const shirt = SHIRT_COLOURS.find((s) => s.colour === style.shirt)?.name ?? 'white';
    return `a ${shirt} shirt and a ${colourName(polo)} tie${style.shirtOverPolo ? ` over ${mine}` : ''}, ${style.tieLoose ? 'the tie loosened' : 'done right up'}`;
  }
  return `${mine}${popped}`;
}

/** Deals a role's clothes from `random` and dresses it for the weather: { outfit, wears, style }. */
export function dressFor(role: Role, random: () => number, weather: RoleWeather = {}, base: RoleOutfit = {}): Dressed & { style: OutfitTop } {
  const deal = dealRole(role, random);
  return { ...roleOutfit(role, deal, weather, base), style: deal.style };
}

/** The weather a role dresses for all day: the day's warmest and the rain at the time it is first asked. */
export function dayWeather(weather: RoleWeather & { peak?: number } = {}): { temperature: number, rain: number } {
  return { temperature: weather.peak ?? weather.temperature ?? 12, rain: weather.rain ?? 0 };
}

/**
 * The day's roles for one farm: each deal made once, from its own stream, and its outfit once, for the weather the day is first asked about,
 * so a body keeps the same clothes all day however often it is dressed. `weather()`: the game's weather, read the first time it is needed.
 */
export class RolesToday {
  declare farmSeed: number;
  declare day: number;
  declare weatherNow: () => RoleWeather & { peak?: number };
  declare deals: Map<string, RoleDeal>;
  declare dressed: Map<string, Dressed>;
  declare worn: Map<string, string[]>;
  declare fixed: { temperature: number, rain: number } | null;

  constructor(farmSeed: number, day: number, weather: () => RoleWeather & { peak?: number } = () => ({})) {
    this.farmSeed = farmSeed;
    this.day = day;
    this.weatherNow = weather;
    this.deals = new Map();
    this.dressed = new Map();
    this.worn = new Map(); // `${id}:${slot}` -> what she was last dressed in, in words
    this.fixed = null;
  }

  /** The day's weather for dressing, fixed the first time it is asked. */
  weather(): { temperature: number, rain: number } {
    return (this.fixed ??= dayWeather(this.weatherNow()));
  }

  deal(id: string, slot = 0): RoleDeal {
    const key = `${id}:${slot}`;
    const dealt = this.deals.get(key) ?? dealRole(ROLES[id], roleRandom(this.farmSeed, this.day, ROLES[id], slot));
    this.deals.set(key, dealt);
    return dealt;
  }

  /** One of a role dressed for the day: { outfit, wears }. A uniform may be given the weather it sets out in; any other role has the day's. */
  dress(id: string, { slot = 0, base = {}, weather = null }: { slot?: number, base?: RoleOutfit, weather?: RoleWeather | null } = {}): Dressed {
    const role = ROLES[id];
    const w = role.uniform && weather ? weather : this.weather();
    const key = `${id}:${slot}:${JSON.stringify(w)}:${JSON.stringify(base)}`;
    const dressed = this.dressed.get(key) ?? roleOutfit(role, this.deal(id, slot), w, base);
    this.dressed.set(key, dressed);
    this.worn.set(`${id}:${slot}`, dressed.wears);
    return dressed;
  }

  /** What one of a role has on: as last dressed (a uniform for the weather she set out in), or as the day would dress her. */
  wears(id: string, slot = 0): string[] {
    return this.worn.get(`${id}:${slot}`) ?? this.dress(id, { slot }).wears;
  }

  /** Each role and what it has on today, one line each (the kids by their place in the line). */
  describe(): string[] {
    const lines: string[] = [];
    for (const [id, role] of Object.entries(ROLES)) {
      for (let slot = 0; slot < (role.slots ?? 1); slot++) {
        const wears = this.wears(id, slot);
        lines.push(`${role.slots ? `${role.label} ${slot + 1}` : role.label}: ${wears.join(', ')}`);
      }
    }
    return lines;
  }
}

/** The tops a role can be dealt: any its odds give a share, never the crop-top. */
export function topsFor(role: Pick<Role, 'odds'>): string[] {
  return Object.keys(OUTFIT_KINDS).filter((k) => k !== 'cropTop' && (role.odds[k] ?? 0) > 0);
}
