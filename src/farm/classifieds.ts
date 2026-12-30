// Second-hand buying: the classified ads pinned up in the barn, the purse you pay from, and the vehicles you have bought (the vehicle mover brings
// one later the same day, or the next morning if it is bought too late: farm/delivery.ts, #1347). Pure logic, no Three.js; the board is drawn in visitors/classifiedsView.ts. Tested in tests/classifieds.test.js.
//
// Any model for sale is advertised, one the farm already has too (#1343): a bought one arrives as its own unit, `bruin-2` beside the `bruin`
// (vehicle/unitIds.ts), and a bought car belongs to nobody. Every vehicle spec has to be in FOR_SALE or NOT_FOR_SALE (a test fails for one that
// is in neither), so a vehicle added later joins the market or says why it stays out.

import { fullName } from '../vehicle/names.ts';
import { modelOf, nextUnitId } from '../vehicle/unitIds.ts';
import { isFiniteNumber, type Random } from '../core/saveData.ts';
import { registrationFor } from './registrations.ts';
import { isRegistration } from '../world/registrations.ts';
import { needs } from '../core/needs.ts';

/** A vehicle's spec, as the market reads it (vehicle/specs). */
export interface MarketSpec {
  id: string;
  label?: string;
  unitId?: string;
  owner?: string;
  car?: string;
  tractor?: boolean;
  utv?: boolean;
  landRover?: boolean;
  hoursRange?: number[];
  odoRange?: number[];
  wearRange?: number[];
}
/** What a model sells at, the colours it comes in, and whether it is sold on its miles and never new. */
interface Sale { price: number, colours: number[], miles?: boolean, vintage?: boolean }
/** An ad on the board. */
export interface Ad {
  id: string;
  specId: string;
  colour: number;
  hours: number;
  miles: number;
  wear: number;
  bodyWear: number;
  price: number;
  text: string;
  brandNew?: boolean;
  project?: boolean;
  nonRunner?: boolean;
  reg?: string; // a road vehicle's, dealt as the ad goes up (registrations.ts, #2301)
}
/** A vehicle bought off the board, as the save keeps it. */
export interface Bought {
  specId: string;
  unitId?: string;
  colour: number;
  hours: number;
  miles: number;
  wear: number;
  bodyWear: number;
  price: number;
  boughtDay?: number | null;
  brandNew?: boolean;
  project?: boolean;
  nonRunner?: boolean;
  reg?: string; // its registration, if it goes on the road (#2301)
  due?: number;
  deliveredDay?: number;
}
/** One line of the tin's card. */
export interface LedgerEntry { day: number | null, deal: 'bought' | 'sold', specId: string, price: number }
/** A vehicle sold today and still here, with the hour the mover comes for it. */
export interface Collection { id: string, day: number | null, due: number | null }
/** What a vehicle is like, as a buyer judges it. */
export interface Condition { wear?: number, bodyWear?: number, faults?: number, nonRunner?: boolean, needsWork?: boolean }

export const DEFAULT_MARKET_PARAMS = {
  startPurseMin: 200, // a new farm starts with a purse dealt from the farm seed, between these (pounds)...
  startPurseMax: 600, // ...and this, in tens
  jobPay: 60, // pounds paid for each farm job ticked off the chalkboard
  adDayChance: 0.3, // chance a day has any ad on the board at all (most days there are none)
  secondAdChance: 0.3, // chance a day with an ad has a second
  thirdAdChance: 0.1, // and, given two, a third
  maxBought: 4, // vehicles you can have bought and not yet sold
  sellCeil: 0.7, // a vehicle in perfect order sells for this fraction of the going rate (below what the cheapest ad costs, so buying to sell never pays)...
  sellFloor: 0.4, // ...and a wrecked one for this
  keepRegulars: 2, // you cannot sell the regular quads below this many, so each girl has one to ride
  priceSpread: 0.12, // an ad's price is the going rate within this fraction either way
  wearDiscount: 0.35, // the fraction of the price a fully worn vehicle loses
  newAdChance: 0.04, // an ad's chance of being for a brand-new one, unworn, at more than the going rate (#1694)
  newPremium: 0.6, // how far over the going rate a brand-new one costs, as a fraction of it
  projectAdChance: 0.08, // an ad's chance of being for a project: worn out and very broken, running badly or not at all, every fault fixable (#1695, #1702, #1705)
  projectPrice: 0.25, // what a project costs, as a fraction of the going rate
  projectNonRunnerChance: 0.5, // a project's chance of being a non-runner rather than running badly (#1705)
  nonRunnerPrice: 0.15, // the most a buyer offers for one that won't start, or a project not yet mended, as a fraction of the going rate (under a project's price, so one can't be flipped)
};

export type MarketParams = typeof DEFAULT_MARKET_PARAMS;

const LEDGER_LENGTH = 5; // deals the tin's card remembers

export const MARKET_PARAM_RANGES = {
  startPurseMin: [0, 1000, 10],
  startPurseMax: [0, 2000, 10],
  jobPay: [0, 500, 5],
  adDayChance: [0, 1, 0.05],
  secondAdChance: [0, 1, 0.05],
  thirdAdChance: [0, 1, 0.05],
  maxBought: [0, 8, 1],
  sellCeil: [0.3, 1, 0.01],
  sellFloor: [0.1, 1, 0.01],
  keepRegulars: [0, 5, 1],
  priceSpread: [0, 0.5, 0.01],
  wearDiscount: [0, 0.8, 0.05],
  newAdChance: [0, 1, 0.01],
  newPremium: [0, 2, 0.05],
  projectAdChance: [0, 1, 0.01],
  projectPrice: [0.05, 1, 0.05],
  projectNonRunnerChance: [0, 1, 0.05],
  nonRunnerPrice: [0.05, 0.5, 0.05],
};

// What can be advertised: `price` is the going rate in pounds for one in fair nick; `colours` are body colours the seller might have it in
// (the spec's own is always one of them). The ad names it from vehicle/names.ts.
export const FOR_SALE: Record<string, Sale> = {
  farm300: { price: 520, colours: [0xa8271f, 0x1f5fb0, 0x2e2e30, 0xd8d4c8] },
  bruin: { price: 560, colours: [0x1d4fa3, 0xa8271f, 0x2e2e30, 0x7f8a45] },
  hornet: { price: 480, colours: [0xe9c21b, 0x1d4fa3, 0xc8c4b8, 0x2e2e30] },
  rb300: { price: 600, colours: [0x28501f, 0x8a3a26, 0x2e2e30, 0xd8d4c8] },
  adder: { price: 640, colours: [0xe86a12, 0x1d4fa3, 0x2e2e30, 0xe9e6dc] },
  asp: { price: 180, colours: [0xd596ad, 0x4f8fd0, 0x6aa84f, 0xe0b030] },
  tz65: { price: 240, colours: [0x3f6fa8, 0xa8271f, 0xe9c21b, 0x2e2e30] },
  shepherd: { price: 420, colours: [0x1d4fa3, 0xe9c21b, 0xc8c4b8, 0x6b7a3a] },
  clipper: { price: 350, colours: [0x2f5f35, 0xa8271f, 0xe9c21b, 0x3f6fa8] },
  t185: { price: 280, colours: [0xb4553f, 0x3f6fa8, 0xd8d4c8, 0x6b7a3a] },
  hartley: { price: 3200, colours: [0xa82a20, 0x2c4f8a, 0x3a6a3a, 0xc8a02c] },
  yak: { price: 2400, colours: [0x3b5b3a, 0x8a6a3a, 0x2e2e30, 0xa82a20] },
  tor: { price: 1700, colours: [0x3b4a36, 0xa8a090, 0x3f5f7a, 0x6b2a22] },
  crag: { price: 2600, colours: [0x3f5f7a, 0x3b4a36, 0xb8b4a8, 0x6b2a22] },
  finch: { price: 1400, colours: [0x7a4f30, 0xd8d4c8, 0x3f5f7a, 0x2e2e30] }, // a second-hand car, bought, is nobody's (#1343)
  griffin: { price: 1100, colours: [0xb8322e, 0x2c4f8a, 0xb8b4a8, 0x2e2e30] },
  vauclair: { price: 1500, colours: [0x8f9396, 0x2e2e30, 0x2c4f8a, 0xd8d4c8] }, // and one like yours, nobody's (#1438)
  ursa: { price: 700, colours: [0xaeb4ba, 0x1d4fa3, 0xa8271f, 0x2e2e30] }, // one of your own, beside the one on loan
  plover: { price: 1200, colours: [0x7f9a74, 0x2e2e30, 0xa8271f, 0x1d4fa3], miles: true, vintage: true }, // restored by someone else, so it runs; sold on its miles, never new
};

// Models a dealt one of which is on loan to the farm: that one is not ours to sell, but one you bought is.
export const ON_LOAN = ['ursa'];

/** What the toasts and the girls call a bought one: a bought Ursa is ours, so it is "the Ursa", not "the loan quad" (#1438). */
export const boughtLabel = (spec: { id: string, label?: string }): string | undefined => (ON_LOAN.includes(spec.id) ? 'Ursa' : spec.label);

// Everything else in the spec files, and why it is not for sale. Another vehicle goes in one list or the other.
export const NOT_FOR_SALE: Record<string, string> = {}; // every vehicle is for sale now (#1438); the ones that can't go are kept back by sellWhyNot

const COLOUR_NAMES = new Map([
  [0xa8271f, 'red'], [0x1f5fb0, 'blue'], [0x2e2e30, 'black'], [0xd8d4c8, 'white'], [0x1d4fa3, 'blue'], [0x7f8a45, 'olive'],
  [0xe9c21b, 'yellow'], [0xc8c4b8, 'cream'], [0x28501f, 'green'], [0x33692c, 'green'], [0x8a3a26, 'rust red'], [0xe86a12, 'orange'], [0xe9e6dc, 'white'],
  [0xd596ad, 'pink'], [0x4f8fd0, 'light blue'], [0x6aa84f, 'green'], [0xe0b030, 'yellow'], [0x3f6fa8, 'blue'], [0xb4553f, 'red'],
  [0x6b7a3a, 'olive green'], [0x2c4f8a, 'blue'], [0x3a6a3a, 'green'], [0xc8a02c, 'mustard'], [0x3b5b3a, 'green'], [0x8a6a3a, 'brown'],
  [0x3b4a36, 'bronze green'], [0xa8a090, 'sand'], [0x3f5f7a, 'blue'], [0x6b2a22, 'maroon'], [0xb8b4a8, 'silver'], [0xa82a20, 'red'],
  [0x7a4f30, 'brown'], [0xb8322e, 'red'], [0x8f9396, 'grey'], [0xaeb4ba, 'silver'], [0x7f9a74, 'sage green'],
]);

/** What a new farm starts with: a round number of pounds between the two limits, from the farm's seed. */
export function dealPurse(random: Random, P: Pick<MarketParams, 'startPurseMin' | 'startPurseMax'> = DEFAULT_MARKET_PARAMS): number {
  const steps = Math.floor((P.startPurseMax - P.startPurseMin) / 10);
  return P.startPurseMin + Math.floor(random() * (steps + 1)) * 10;
}

/**
 * What a buyer offers for a vehicle on the farm, from the going rate and how it is: `cond` is { wear: engine wear 0..1, bodyWear: 0..1,
 * faults: how many it has, nonRunner: it won't start (#1695), needsWork: a project not yet mended (#1702) } . Returns { price, notes } where notes say what pulled it down, for the card.
 * A non-runner, or a project still wanting work, fetches no more than `nonRunnerPrice` of the going rate, under a project's price, so a project
 * bought only pays once it is mended.
 */
export function sellOffer(
  specId: string, cond: Condition, P: Pick<MarketParams, 'sellCeil' | 'sellFloor' | 'nonRunnerPrice'> = DEFAULT_MARKET_PARAMS,
): { price: number, notes: string[] } | null {
  const sale = FOR_SALE[specId];
  if (!sale) return null;
  const clamp = (v: number): number => Math.max(0, Math.min(1, v));
  const wear = clamp(cond.wear ?? 0);
  const body = clamp(cond.bodyWear ?? 0);
  const faults = Math.max(0, cond.faults ?? 0);
  const badness = clamp(0.5 * wear + 0.2 * body + 0.3 * Math.min(1, faults / 3));
  const fraction = P.sellCeil - (P.sellCeil - P.sellFloor) * badness;
  const notes = [];
  if (wear >= 0.5) notes.push('engine tired');
  if (body >= 0.6) notes.push('rough body');
  if (faults > 0) notes.push(faults === 1 ? 'a fault' : `${faults} faults`);
  if (cond.nonRunner) notes.push('non-runner');
  else if (cond.needsWork) notes.push('needs work'); // a project not yet mended (#1702)
  const paid = cond.nonRunner || cond.needsWork ? Math.min(fraction, P.nonRunnerPrice) : fraction;
  return { price: Math.max(10, Math.round((sale.price * paid) / 10) * 10), notes };
}

/** The fleet without the ones you sold (they went in the morning). A dealt vehicle is the first of its model, so its unit id is its spec's. */
export function withoutSold<S extends { id: string }>(chosen: S[], sold: string[]): S[] {
  return chosen.filter((s) => !sold.includes(s.id));
}

/** The unit id a bought record arrives as: its own (#1343), or the model's for one bought before there could be two. */
export const unitIdOf = (record: { unitId?: string, specId: string }): string => record.unitId ?? record.specId;

/** The day's money in a line for the end-of-day card, or null on a day nothing happened. */
export function moneyFacts(today: { earned?: number, spent?: number, sold?: number }, purse: number): string {
  const parts: string[] = [];
  if (today.earned) parts.push(`earned £${today.earned}`);
  if (today.spent) parts.push(`spent £${today.spent}`);
  if (today.sold) parts.push(`sold for £${today.sold}`);
  return `£${purse.toLocaleString('en-GB')} in the tin${parts.length ? ` (${parts.join(', ')})` : ''}`;
}

export function colourName(colour: number): string {
  return COLOUR_NAMES.get(colour) ?? 'painted';
}

/** The spec ids a spec list has that are in neither list (a test fails if any). */
export function unlistedSpecs(specs: { id: string }[]): string[] {
  return specs.map((s) => s.id).filter((id) => !(id in FOR_SALE) && !(id in NOT_FOR_SALE));
}

/**
 * The ads on the board for a day: any model for sale, one the farm has too (#1343), never two of one model on a board. `owned` is the bought
 * records so far. Most days there are none. The same random numbers give the same board.
 * An ad: { id, specId, colour, hours, miles, wear, bodyWear, price, text }. `specs` maps id to the spec (for the hour and mile ranges).
 */
export function dealAds(
  random: Random, { specs, owned = [], P = DEFAULT_MARKET_PARAMS }: { specs: Record<string, MarketSpec>, owned?: unknown[], P?: MarketParams },
): Ad[] {
  if (owned.length >= P.maxBought || random() >= P.adDayChance) return [];
  let count = 1;
  if (random() < P.secondAdChance) count += 1 + (random() < P.thirdAdChance ? 1 : 0);
  const left = Object.keys(FOR_SALE).filter((id) => specs[id]);
  const ads: Ad[] = [];
  while (ads.length < count && left.length) {
    const specId = left.splice(Math.floor(random() * left.length), 1)[0];
    ads.push(makeAd(random, specId, specs[specId], ads.length, P));
  }
  return ads;
}

/**
 * One ad for a model: a colour, readings and wear picked from the spec's own ranges (leaning towards the old end) and a price to match. Now and then
 * (`newAdChance`) it is a brand-new one instead (#1694): no wear, the readings it was delivered with, and over the going rate by `newPremium`. And
 * now and then (`projectAdChance`) a project (#1695): worn to the top, its readings near the top of the range, at `projectPrice` of the going rate.
 * The last draw decides which, so the rest of an ad is dealt as it always was.
 */
export function makeAd(
  random: Random, specId: string, spec: Pick<MarketSpec, 'hoursRange' | 'odoRange'>, n: number, P: MarketParams = DEFAULT_MARKET_PARAMS,
): Ad {
  const sale = FOR_SALE[specId];
  const colour = sale.colours[Math.floor(random() * sale.colours.length)];
  const lean = Math.sqrt(random()); // towards the high end
  const [hLo, hHi] = spec.hoursRange ?? [0, 0];
  const [oLo, oHi] = spec.odoRange ?? [0, 0];
  const rate = 1 + (random() * 2 - 1) * P.priceSpread;
  const onMiles = !(hHi > 0 && !sale.miles); // a road vehicle, whose dash counts miles and no hours, is sold on its miles
  const id = `ad${n}-${specId}`;
  const roll = random();
  if (!sale.vintage && roll < P.newAdChance) {
    const hours = hHi > 0 ? Math.round(lean * 2) : 0; // delivery hours only
    const miles = oHi > 0 ? Math.round(lean * 19) : 0; // and under 20 miles on the clock
    const price = Math.round((sale.price * rate * (1 + P.newPremium)) / 10) * 10;
    return { id, specId, colour, hours, miles, wear: 0, bodyWear: 0, price, brandNew: true, text: newAdText(specId, colour, price, onMiles ? miles : null) };
  }
  if (roll >= P.newAdChance && roll < P.newAdChance + P.projectAdChance) {
    const high = 0.8 + 0.2 * lean; // its readings near the top of the range
    const hours = Math.round(hLo + (hHi - hLo) * high);
    const miles = Math.round(oLo + (oHi - oLo) * high);
    const wear = Math.round((0.85 + 0.1 * lean) * 100) / 100;
    const price = Math.max(10, Math.round((sale.price * rate * P.projectPrice) / 10) * 10);
    const nonRunner = random() < P.projectNonRunnerChance; // or it runs, badly (#1705)
    const text = projectAdText(specId, colour, hours, price, onMiles ? miles : null, nonRunner);
    return { id, specId, colour, hours, miles, wear, bodyWear: wear, price, project: true, ...(nonRunner ? { nonRunner: true } : {}), text };
  }
  const hours = Math.round(hLo + (hHi - hLo) * lean);
  const miles = Math.round(oLo + (oHi - oLo) * lean);
  const wear = Math.round((0.15 + 0.6 * lean) * 100) / 100; // how worn the body looks
  const price = Math.max(10, Math.round((sale.price * rate * (1 - P.wearDiscount * wear)) / 10) * 10);
  return { id, specId, colour, hours, miles, wear, bodyWear: wear, price, text: adText(specId, colour, hours, wear, price, onMiles ? miles : null) };
}

/** How a project's ad reads (#1695, #1702, #1705): "Project. Spares or repair", or "Project. Non-runner, spares or repair", in place of how it has been looked after, with its reading. */
export function projectAdText(specId: string, colour: number, hours: number, price: number, miles: number | null = null, nonRunner: boolean = false): string {
  const name = colourName(colour);
  const reading = miles === null ? `${hours.toLocaleString('en-GB')} hrs` : `${miles.toLocaleString('en-GB')} miles`;
  return `${name[0].toUpperCase()}${name.slice(1)} ${fullName(specId)}. Project. ${nonRunner ? 'Non-runner, spares' : 'Spares'} or repair, ${reading}. £${price.toLocaleString('en-GB')} ono`;
}

/** How a brand-new one's ad reads (#1694): a road vehicle "just registered" (on this year's plates, #2301) with its delivery miles, the rest on delivery hours only. No "ono" on a new one. */
export function newAdText(specId: string, colour: number, price: number, miles: number | null = null): string {
  const name = colourName(colour);
  const state = miles === null ? 'Brand new, delivery hours only' : `Brand new, just registered, ${miles.toLocaleString('en-GB')} miles`;
  return `${name[0].toUpperCase()}${name.slice(1)} ${fullName(specId)}. ${state}. £${price.toLocaleString('en-GB')}`;
}

/**
 * How the ad reads on the board: what it is, how it has been looked after, its reading and the price. `miles` is given for a road vehicle (the Tor, the
 * Crag), whose dash counts miles and no hours; a quad, a tractor or a mower is sold on its hours.
 */
export function adText(specId: string, colour: number, hours: number, wear: number, price: number, miles: number | null = null): string {
  const state = wear < 0.3 ? 'Good order' : wear < 0.55 ? 'Some wear' : 'Well used';
  const name = colourName(colour);
  const reading = miles === null ? `${hours.toLocaleString('en-GB')} hrs` : `${miles.toLocaleString('en-GB')} miles`;
  return `${name[0].toUpperCase()}${name.slice(1)} ${fullName(specId)}. ${state}, ${reading}. £${price.toLocaleString('en-GB')} ono`;
}

/**
 * The spec a bought vehicle has: the model's own with the colour and readings it was sold with. Same id, so everything that knows the model
 * still does; `unitId` says which one it is (#1343). A bought car has no `owner`: either girl or you may drive it, and it parks where a bought
 * vehicle does rather than in her spot on the pad.
 */
export function usedSpec<S extends MarketSpec>(spec: S, record: Bought): S & UsedSpec {
  return {
    ...spec,
    unitId: unitIdOf(record),
    label: boughtLabel(spec),
    ...(spec.car ? { owner: undefined } : {}), // a quad's `owner` is only who goes for it first, and stays
    bodyColor: record.colour,
    hoursRange: [record.hours, record.hours + (record.brandNew ? 0.1 : 1)], // a range with some width: the tractor and UTV divide by it (narrow on a new one, #1694)
    odoRange: [record.miles, record.miles + (record.brandNew ? 0.1 : 1)],
    bodyWear: record.bodyWear,
    ...(record.reg ? { reg: record.reg } : {}), // or it would carry the farm's own one's (#2301)
    wearRange: record.brandNew ? [0, 0] : [Math.max(spec.wearRange?.[0] ?? 0, record.wear * 0.5), Math.max(spec.wearRange?.[1] ?? 0, record.wear * 0.7)],
    ...(record.project ? { project: true } : {}), // arrives wrecked, every fault of it fixable (farm/boughtCondition.ts, #1695)
    ...(record.project && record.nonRunner ? { projectNonRunner: true } : {}), // and won't start until it is mostly mended (#1705)
    ...(record.brandNew ? { brandNew: true } : {}), // arrives pristine, and stays free of what a previous owner leaves (vehicle/pristine.ts, #1694)
  };
}

/** What a bought one's spec has on top of its model's. */
export interface UsedSpec {
  unitId: string;
  label?: string;
  owner?: undefined;
  bodyColor: number;
  hoursRange: number[];
  odoRange: number[];
  bodyWear: number;
  wearRange: number[];
  project?: boolean;
  projectNonRunner?: boolean;
  brandNew?: boolean;
  reg?: string;
}

/** Who a vehicle belongs to and what is on the farm, for whether it may be sold. */
export interface SellContext { onFarm: string[], regulars: string[], owner?: string | null, dealt?: string[] }

/** The money, and the vehicles bought but not yet sold. Saved with the farm. */
export class Market {
  declare p: MarketParams;
  declare purse: number;
  declare bought: Bought[];
  declare sold: string[];
  declare ads: Ad[];
  declare today: { earned: number, spent: number, sold: number };
  declare ledger: LedgerEntry[];
  declare collections: Collection[];
  declare plates: Random | null;

  /** `random` deals a new farm's purse, and `plates` the registrations of the road vehicles that come and go (#2301): without it they have none of their own. */
  constructor(P: MarketParams = DEFAULT_MARKET_PARAMS, random: Random | null = null, plates: Random | null = null) {
    this.p = P;
    this.plates = plates;
    this.purse = random ? dealPurse(random, P) : P.startPurseMin;
    this.bought = []; // { specId, colour, hours, miles, wear, bodyWear, price }
    this.sold = []; // models sold that were dealt with the farm: they leave the fleet in the morning
    this.ads = [];
    this.today = { earned: 0, spent: 0, sold: 0 }; // this day's money, for the end-of-day card (not kept)
    this.ledger = []; // the last few buys and sells, newest last: { day, deal: 'bought' | 'sold', specId, price } (the tin's card)
    this.collections = []; // sold today and still here: { id, day, due } the hour the mover comes for it, or null for the morning (#1348; not kept, as the next load is the next day)
  }

  /** The sold vehicles the mover is still to collect today (#1348), soonest first. */
  toCollect(day: number): (Collection & { due: number })[] {
    return this.collections.filter((c): c is Collection & { due: number } => c.day === day && isFiniteNumber(c.due)).sort((a, b) => a.due - b.due);
  }

  /** The mover has taken it away. */
  collected(id: string): void {
    this.collections = this.collections.filter((c) => c.id !== id);
  }

  note(day: number | null, deal: 'bought' | 'sold', specId: string, price: number): void {
    this.ledger.push({ day, deal, specId, price });
    while (this.ledger.length > LEDGER_LENGTH) this.ledger.shift();
  }

  /** The vehicles that turned up today (`day` is today): unloaded in the yard today, or bought yesterday and not brought then, so here this morning. */
  arrivals(day: number): Bought[] {
    return this.bought.filter((b) => b.deliveredDay === day || (isFiniteNumber(b.boughtDay) && b.boughtDay === day - 1 && b.deliveredDay !== day - 1));
  }

  /** The vehicles bought today that the mover has still to bring (#1347), soonest first: each with its `due` hour. */
  onTheWay(day: number): (Bought & { due: number })[] {
    return this.bought.filter((b): b is Bought & { due: number } => b.boughtDay === day && isFiniteNumber(b.due) && !isFiniteNumber(b.deliveredDay)).sort((a, b) => a.due - b.due);
  }

  /** The mover has unloaded this one in the yard: it is on the farm from now. */
  delivered(record: Bought, day: number): void {
    record.deliveredDay = day;
  }

  earn(amount: number): void {
    this.purse += amount;
    this.today.earned += amount;
  }

  /** Pays `amount` out of the tin for something small (fuel, the shop): false, and nothing taken, if the tin hasn't got it. */
  spend(amount: number): boolean {
    if (!(amount > 0) || this.purse < amount) return false;
    this.purse -= amount;
    this.today.spent += amount;
    return true;
  }

  /**
   * Why this vehicle can't be sold now, or null if it can. `id` is its unit id (`bruin-2`, or a model's for the first of it); `onFarm` is the
   * unit ids here, `regulars` the regular quads' models, `owner` whose it is if anyone's (a girl's own car is hers, not ours to sell), `dealt`
   * the unit ids the farm was dealt (the loan quad among them is on loan: one you bought is yours, #1438).
   */
  sellWhyNot(id: string, { onFarm, regulars, owner = null, dealt = [] }: SellContext, P: Pick<MarketParams, 'keepRegulars'> = this.p): string | null {
    const model = modelOf(id);
    if (owner || !(model in FOR_SALE)) return owner || NOT_FOR_SALE[model] ? 'Not ours to sell' : 'Nobody wants that';
    if (ON_LOAN.includes(model) && dealt.includes(id) && !this.bought.some((b) => unitIdOf(b) === id)) return 'On loan: not ours to sell';
    if (this.sold.includes(id) || this.collections.some((c) => c.id === id)) return 'Already sold: it is being collected';
    if (regulars.includes(model)) {
      const left = onFarm.filter((u) => u !== id && regulars.includes(modelOf(u)) && !this.sold.includes(u) && !this.collections.some((c) => c.id === u)).length;
      if (left < P.keepRegulars) return `Keep ${P.keepRegulars} of the regular quads for the girls`;
    }
    return null;
  }

  /**
   * Takes the offer for the unit `id`: the money now, and the vehicle collected at `due` today (farm/collection.ts), or gone in the morning for none. Returns
   * { price, due } or null if it can't be sold.
   */
  sell(id: string, offer: { price: number } | null, ctx: SellContext, day: number | null = null, due: number | null = null): { price: number, due: number | null } | null {
    if (this.sellWhyNot(id, ctx)) return null;
    const { price } = needs(offer, `an offer for ${id}`); // a sale the board allows has one (farm/farmMarket.ts): checked before the lists change
    this.leave(id);
    this.purse += price;
    this.today.sold += price;
    this.note(day, 'sold', modelOf(id), price);
    const collection = { id, day, due: isFiniteNumber(due) ? due : null };
    this.collections.push(collection);
    return { price, due: collection.due };
  }

  /** Pins up the day's ads in place of the last, each road vehicle's with its registration. */
  post(ads: Ad[]): void {
    this.ads = [];
    for (const ad of ads) this.ads.push(this.plated(ad));
  }

  /** The ad or record with a registration, if it is for a road vehicle and hasn't one: one nobody on the farm, its board or its roads has (#2301). */
  plated<T extends { specId: string, brandNew?: boolean, reg?: string }>(x: T): T {
    if (x.reg || !this.plates) return x;
    const reg = registrationFor(this.plates, x.specId, !!x.brandNew, [...this.bought, ...this.ads].map((o) => o.reg));
    return reg ? { ...x, reg } : x;
  }

  /** Why the ad can't be bought right now, or null if it can. */
  whyNot(ad: Ad): string | null {
    if (!this.ads.includes(ad)) return 'That one has gone';
    if (this.bought.length >= this.p.maxBought) return `You can't take on more than ${this.p.maxBought} bought vehicles`;
    if (this.purse < ad.price) return `You are £${ad.price - this.purse} short`;
    return null;
  }

  /**
   * Pays for the ad and takes it off the board; it turns up as its own unit, with the lowest id of its model that `taken` (every unit id on the
   * farm, the girls' cars at home too) and the other bought ones leave free. `due` is the hour the mover brings it today (farm/delivery.ts), or
   * null for the next morning. Returns the record, or null if it can't be bought.
   */
  buy(ad: Ad, day: number | null = null, taken: string[] = [], due: number | null = null): Bought | null {
    if (this.whyNot(ad)) return null;
    this.purse -= ad.price;
    this.today.spent += ad.price;
    this.ads = this.ads.filter((a) => a !== ad);
    const record = this.record(ad, ad.price, day, taken, due);
    this.note(day, 'bought', ad.specId, ad.price);
    return record;
  }

  /**
   * A vehicle put on the farm for nothing (the console's `spawn`, #2006): kept as bought, so the save has it, with no money, no line on the tin's card and no
   * mover. Null once you have as many bought as you may, as the board says.
   */
  take(ad: Ad, day: number | null = null, taken: string[] = []): Bought | null {
    if (this.bought.length >= this.p.maxBought) return null;
    return this.record(ad, 0, day, taken, null);
  }

  /** The bought record for `ad` at `price`, with the lowest unit id of its model that `taken` and the other bought ones leave free, kept with the bought. */
  record(ad: Ad, price: number, day: number | null, taken: string[], due: number | null): Bought {
    const { specId, colour, hours, miles, wear, bodyWear, reg } = this.plated(ad);
    const unitId: string = nextUnitId(specId, [...taken, ...this.bought.map(unitIdOf)]);
    const record: Bought = { specId, unitId, colour, hours, miles, wear, bodyWear, price, boughtDay: day, ...(ad.brandNew ? { brandNew: true } : {}), ...(ad.project ? { project: true } : {}), ...(ad.nonRunner ? { nonRunner: true } : {}), ...(reg ? { reg } : {}) /* sold as a non-runner (#1705), not whether it starts now */, ...(isFiniteNumber(due) ? { due } : {}) };
    this.bought.push(record);
    return record;
  }

  /** A vehicle gone from the farm for nothing (the console's `remove`, #2006): out of the save as a sold one goes, with no money and no collection. */
  drop(id: string): void {
    this.leave(id);
    this.collections = this.collections.filter((c) => c.id !== id);
  }

  /** Takes the unit `id` out of what the save keeps: a bought one out of the bought, a dealt one on the list that leaves the fleet in the morning. */
  leave(id: string): void {
    const at = this.bought.findIndex((b) => unitIdOf(b) === id);
    if (at >= 0) this.bought.splice(at, 1);
    else if (!this.sold.includes(id)) this.sold.push(id);
  }

  toJSON(): { purse: number, bought: Bought[], sold: string[], ledger: LedgerEntry[] } {
    return { purse: this.purse, bought: this.bought.map((b) => ({ ...b })), sold: [...this.sold], ledger: this.ledger.map((l) => ({ ...l })) };
  }

  restore(s: unknown): void {
    if (!s || typeof s !== 'object') return;
    if ('purse' in s && isFiniteNumber(s.purse)) this.purse = s.purse;
    if ('ledger' in s && Array.isArray(s.ledger)) this.ledger = s.ledger.filter(isSavedLedger).map((l) => ({ ...l })).slice(-LEDGER_LENGTH);
    if ('sold' in s && Array.isArray(s.sold)) this.sold = s.sold.filter((id) => modelOf(id) in FOR_SALE);
    if ('bought' in s && Array.isArray(s.bought)) {
      this.bought = s.bought.filter(isSavedBought).map((b) => ({ ...b, reg: isRegistration(b.reg) ? b.reg : undefined }));
      for (const [i, b] of this.bought.entries()) this.bought[i] = this.plated(b); // one bought before they had registrations, or with one no plate can show, is dealt its own (#2301)
    }
  }
}

// What `restore` keeps of a saved line or bought record: what the JavaScript before it tested, and the rest taken as it was saved (#1891).
function isSavedLedger(l: unknown): l is LedgerEntry {
  return !!l && typeof l === 'object' && 'deal' in l && (l.deal === 'bought' || l.deal === 'sold') && 'specId' in l && String(l.specId) in FOR_SALE
    && 'price' in l && isFiniteNumber(l.price);
}
function isSavedBought(b: unknown): b is Bought {
  return !!b && typeof b === 'object' && 'specId' in b && String(b.specId) in FOR_SALE && 'colour' in b && isFiniteNumber(b.colour)
    && (!('unitId' in b) || b.unitId === undefined || modelOf(b.unitId) === b.specId);
}

/**
 * The fleet with the bought vehicles in it, each in its second-hand spec: one bought as a second of its model joins the fleet beside the first
 * (#1343); one that arrives as the first of its model (its unit id is the model's) takes the place of a dealt one, as before there could be two.
 */
export function withBought<S extends MarketSpec>(chosen: S[], bought: Bought[], specs: Record<string, S | undefined>): (S | (S & UsedSpec))[] {
  const out: (S | (S & UsedSpec))[] = chosen.slice();
  for (const b of bought) {
    const base = specs[b.specId];
    if (!base) continue;
    const used = usedSpec(base, b);
    const at = out.findIndex((s) => (s.unitId ?? s.id) === used.unitId);
    if (at >= 0) out[at] = used;
    else out.push(used);
  }
  return out;
}

/**
 * How the stocked fleet is built (#1343): `quads` are the small ones; `bigs` the tractors, UTVs, Tors, Crags and bought cars in the order they
 * take the big spawns (none starts in the yard, and a bought car has no spot of its own on the pad); `firsts` the first of each big model by
 * model id, built in its slot as ever; `seconds` each big one after the first of its model, or a bought car (the girls' own cars are always
 * the first of theirs), built as an entry of its own.
 */
export function fleetShape<S extends MarketSpec>(stocked: S[]): { quads: S[], bigs: S[], firsts: Record<string, S>, seconds: S[] } {
  const isBig = (s: S): boolean => !!(s.tractor || s.utv || s.landRover || s.car);
  const quads = stocked.filter((s) => !isBig(s));
  const bigs = stocked.filter(isBig);
  const firsts: Record<string, S> = {};
  const seconds: S[] = [];
  for (const s of bigs) {
    if ((s.unitId ?? s.id) === s.id && !s.car) firsts[s.id] = s;
    else seconds.push(s);
  }
  return { quads, bigs, firsts, seconds };
}

/** How full the tin looks, 0 (a coin or two) to 4 (notes piled over the rim), from what is in it. */
export function tinLevel(purse: number, steps: number[] = TIN_STEPS): number {
  return steps.filter((at) => purse >= at).length;
}

export const TIN_STEPS = [100, 400, 1000, 2500];

/** One ledger line for the tin's card: "Day 3: bought the Tamura Hornet 200 for £480". */
export function ledgerText(entry: LedgerEntry): string {
  return `${entry.day ? `Day ${entry.day}: ` : ''}${entry.deal === 'sold' ? 'sold' : 'bought'} the ${fullName(entry.specId)} for £${entry.price.toLocaleString('en-GB')}`;
}
