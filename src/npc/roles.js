// Everyone else dressed from the girls' wardrobe (#867): the neighbour, the post's driver, the rolling road's tuner, the vehicle mover and the
// lane kids each have a role, and each day a role is dealt its clothes as Amy and Jess are (outfits.js `dealOutfit`), from a stream of the farm
// seed of its own, so a day replays the same and nobody else's deal moves. A role says which tops it may be dealt and how often, the colours it
// draws from, how many buttons it may have undone, and when a jumper or the wax jacket goes over it for the day's warmth and rain. Uniforms
// (the post's and the Hargreave's) keep their own layers for the weather and are dealt only what a uniform allows. A new character is a new
// line here. Pure: the dressing is outfit.js's, in the hosts that hold each rig.

import { dealOutfit, OUTFIT_KINDS, PLAID_PALETTE, OVER_POLO_COLOURS, SHIRT_COLOURS } from './outfits.js';
import { createRandom } from '../core/random.js';
import { KIDS_TOPS } from '../world/kids.js';
import { postieOutfit, POSTIE } from '../world/postRound.js';
import { tunerOutfit, TUNER } from '../world/tunerLook.js';
import { NEIGHBOUR_HEIGHT } from '../world/neighbourLook.js';

/** Rain falling (0..1) at which a role's wax jacket goes on whatever the warmth, as the post's red jacket does (postRound.js). */
export const COAT_IN_RAIN = 0.1;

/**
 * Each role: `label`; `stream`, its farm-seed stream; `odds`, its tops as `dealOutfit` takes them (never a crop-top: that is Jess's alone);
 * `polos`, `jumpers` and `coats`, the colours it draws from; `colors`, the body's paint under the clothes (shoes, and bare model jeans);
 * `popped`, a collar's chance of being popped; `poloOpen`, `underOpen` and `shirtButtons`, its ranges of buttons undone (a polo, a polo under
 * a second one, a buttoned plaid or a loosened shirt and tie); `tieLoose`; `jumperBelow` and `coatBelow`, °C of the day's warmest under which
 * each goes on (the coat in rain too). A uniformed role has `uniform(weather)`, its own outfit for the weather, and is dealt only its polo's
 * buttons. `slots`: how many of it there are at once (the kids, by their place in the line). `height`: metres, on the girls' model.
 */
export const ROLES = {
  neighbour: {
    label: 'the neighbour',
    stream: 0x8e16,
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
    stream: 0x8e17,
    height: POSTIE.height,
    // The post's red polo (postRound.js), its navy fleece when cool and red jacket when cold or wet: a uniform, so always the polo.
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
    stream: 0x8e18,
    height: TUNER.height,
    // The Hargreave's slate polo, its softshell when cold or wet (tunerLook.js): a uniform. Its short work placket done up, or the top one undone.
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
    stream: 0x8e19,
    height: 1.7,
    // Hi-vis orange: her polo, and a jacket of it in the cold or wet; a plaid over the polo some days, and the dealer's shirt and tie now and then.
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
  },
  kid: {
    label: 'a lane kid',
    stream: 0x8e1a,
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

/** Today's stream for one of a role (`slot`: a kid's place in the line): the farm seed's own for that role, moved on by the day. */
export function roleRandom(farmSeed, day, role, slot = 0) {
  return createRandom((farmSeed ^ role.stream) + day * 7919 + slot * 104729);
}

const pick = (list, x) => (list.length ? list[Math.min(list.length - 1, Math.floor(x * list.length))] : null);
const between = ([lo, hi], x) => lo + Math.min(hi - lo, Math.floor(x * (hi - lo + 1)));

/**
 * One of a role's deal for the day: its top through `dealOutfit` (never warm enough for a crop-top), then its colours and its polo's buttons.
 * Always draws the same number of randoms. Returns { style, polo, jumper, coat, poloOpen }.
 */
export function dealRole(role, random) {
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
export function roleLayers(role, { temperature = 12, rain = 0 } = {}) {
  return { jumper: !!role.jumpers?.length && temperature < role.jumperBelow, coat: !!role.coats?.length && (temperature < role.coatBelow || rain > COAT_IN_RAIN) };
}

/**
 * A role's outfit for outfit.js from its deal and the weather, over `base` (who she is: her hair and anything of her own, neighbourLook.js).
 * A uniform's own outfit for the weather takes only the deal's buttons. Returns { outfit, wears }: `wears` names what she has on, for the
 * panel and the console.
 */
export function roleOutfit(role, deal, weather = {}, base = {}) {
  if (role.uniform) {
    const { outfit, wears } = role.uniform(weather);
    const undone = deal.poloOpen ? [`${deal.poloOpen} button${deal.poloOpen > 1 ? 's' : ''} undone`] : [];
    return { outfit: { ...outfit, poloOpen: deal.poloOpen, style: { ...outfit.style, popped: deal.style.popped } }, wears: [...wears, ...undone] };
  }
  const on = roleLayers(role, weather);
  const outfit = {
    ...base,
    colors: { ...(role.colors ?? {}), ...(base.colors ?? {}), shirt: deal.polo },
    polo: deal.polo,
    poloOpen: deal.poloOpen,
    style: deal.style,
    ...(on.jumper ? { jumper: deal.jumper } : {}),
    ...(on.coat ? { coat: deal.coat } : {}),
  };
  const wears = [describeTop(deal), ...(on.jumper ? [`a ${colourName(deal.jumper)} jumper`] : []), ...(on.coat ? [`a ${colourName(deal.coat)} wax jacket`] : [])];
  return { outfit, wears };
}

/** The roles' colours by name, for the panel and the console. */
export const COLOUR_NAMES = {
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

const colourName = (hex) => COLOUR_NAMES[hex] ?? hex;

/** What one of a role has on top, in words: "a fawn polo", "a red and black plaid shirt open over a plum polo, collar popped". */
export function describeTop({ style, polo, poloOpen }) {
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
export function dressFor(role, random, weather = {}, base = {}) {
  const deal = dealRole(role, random);
  return { ...roleOutfit(role, deal, weather, base), style: deal.style };
}

/** The weather a role dresses for all day: the day's warmest and the rain at the time it is first asked. */
export function dayWeather(weather = {}) {
  return { temperature: weather.peak ?? weather.temperature ?? 12, rain: weather.rain ?? 0 };
}

/**
 * The day's roles for one farm: each deal made once, from its own stream, and its outfit once, for the weather the day is first asked about,
 * so a body keeps the same clothes all day however often it is dressed. `weather()`: the game's weather, read the first time it is needed.
 */
export class RolesToday {
  constructor(farmSeed, day, weather = () => ({})) {
    this.farmSeed = farmSeed;
    this.day = day;
    this.weatherNow = weather;
    this.deals = new Map();
    this.dressed = new Map();
    this.worn = new Map(); // `${id}:${slot}` -> what she was last dressed in, in words
    this.fixed = null;
  }

  /** The day's weather for dressing, fixed the first time it is asked. */
  weather() {
    return (this.fixed ??= dayWeather(this.weatherNow()));
  }

  deal(id, slot = 0) {
    const key = `${id}:${slot}`;
    if (!this.deals.has(key)) this.deals.set(key, dealRole(ROLES[id], roleRandom(this.farmSeed, this.day, ROLES[id], slot)));
    return this.deals.get(key);
  }

  /** One of a role dressed for the day: { outfit, wears }. A uniform may be given the weather it sets out in; any other role has the day's. */
  dress(id, { slot = 0, base = {}, weather = null } = {}) {
    const role = ROLES[id];
    const w = role.uniform && weather ? weather : this.weather();
    const key = `${id}:${slot}:${JSON.stringify(w)}:${JSON.stringify(base)}`;
    if (!this.dressed.has(key)) this.dressed.set(key, roleOutfit(role, this.deal(id, slot), w, base));
    this.worn.set(`${id}:${slot}`, this.dressed.get(key).wears);
    return this.dressed.get(key);
  }

  /** What one of a role has on: as last dressed (a uniform for the weather she set out in), or as the day would dress her. */
  wears(id, slot = 0) {
    return this.worn.get(`${id}:${slot}`) ?? this.dress(id, { slot }).wears;
  }

  /** Each role and what it has on today, one line each (the kids by their place in the line). */
  describe() {
    const lines = [];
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
export function topsFor(role) {
  return Object.keys(OUTFIT_KINDS).filter((k) => k !== 'cropTop' && (role.odds[k] ?? 0) > 0);
}
