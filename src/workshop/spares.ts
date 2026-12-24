// The spares shelf in the barn: plugs, inner tubes, drive belts, jets, pistons and rings, and the shed jobs' gaskets, bearings and valve cores are counted, a job that fits one uses it up, and
// when the shelf is bare you order more, which the post van brings (the parcel is left at the barn door, as any other). Pure, tested.

import { TYRE_SIZES, TYRE_SIZE_IDS, tyrePart } from '../vehicle/tyres.ts';
import { isFiniteNumber, isObjectLike, prop } from '../core/saveData.ts';

/** A part as the shelf and the toasts say it, one and many; a tyre's names its size. */
export interface PartWords {
  one: string;
  many: string;
  tyre?: string;
}

/** An engine out of its vehicle, standing by the shelf (vehicle/engineSwap.ts): its family and its numbers, and whatever else it was. */
export interface SpareEngine {
  family: string;
  params: object;
  [key: string]: unknown;
}

/** The parts rack's eight parts. `one` and `many` are how the shelf and the toasts say them. The last three are for the shed kit's jobs (shedJobs.ts). */
export const PARTS: Record<string, PartWords> = {
  plug: { one: 'spark plug', many: 'spark plugs' },
  tube: { one: 'inner tube', many: 'inner tubes' },
  belt: { one: 'drive belt', many: 'drive belts' },
  jet: { one: 'main jet', many: 'main jets' },
  piston: { one: 'piston and rings', many: 'pistons and rings' },
  gasket: { one: 'sump gasket', many: 'sump gaskets' },
  bearing: { one: 'wheel bearing', many: 'wheel bearings' },
  core: { one: 'valve core', many: 'valve cores' },
};
export const PART_IDS = Object.keys(PARTS); // the parts rack's: the number keys order these

/** The rack's number keys: Digit1 to Digit9 (or the keypad's) pick the first nine of `ids`. The id a key orders, or null. */
export function rackPartFor(code: string, ids: readonly string[]): string | null {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return m ? ids[Number(m[1]) - 1] ?? null : null;
}

/** Tyre plugs live in the toolbox's plug kit, not on the rack: counted and kept like a part, topped up each morning (`startStrip`). */
PARTS.strip = { one: 'tyre plug', many: 'tyre plugs' };

/** The tyres, on their own rack in the barn (tyreRack.js): one part for each size (tyres.js TYRE_SIZES), counted in single tyres. */
export const TYRE_IDS = TYRE_SIZE_IDS.map(tyrePart);
for (const [size, words] of Object.entries(TYRE_SIZES)) PARTS[tyrePart(size)] = { ...words, tyre: size }; // (TYRE_SIZE_IDS is these keys, in this order)

/** The parts a job by hand has you fetch off the shelf before it fits one (#2189): the parts rack's and the tyre rack's, not the tyre plugs in the toolbox's kit. */
export const ON_SHELF = new Set([...PART_IDS, ...TYRE_IDS]);

/** Everything the shelf counts. */
export const ALL_PART_IDS = Object.keys(PARTS);

/** Where a lot of new parts off the shelf is (#2189): in your hands, laid ready at the job by hand that fits it, in the toolbox's well, or put down at your feet. */
export type LotPlace = 'hand' | 'job' | 'box' | 'ground';

/** New parts off the shelf, not yet fitted (#2189): counted off the shelf when taken, so a save puts them back on it (`toJSON`). */
export interface PartLot {
  id: string;
  n: number;
  where: LotPlace;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
}

/** Which rack a part is ordered from: a tyre from the tyre rack, the rest from the parts rack. */
export const rackOf = (id: string): string => (PARTS[id]?.tyre ? 'tyre rack' : 'parts rack');

/** A part's words with how many: "a new spark plug", "2 new quad tyres". */
export function newParts(id: string, n: number): string {
  return n === 1 ? `a new ${PARTS[id].one}` : `${n} new ${PARTS[id].many}`;
}

/**
 * What a step that fits a part says with your hands empty of it (#2189): fetch it from the shelf, or, with the shelf bare, the job's start's
 * own words for no part, and where to order one.
 */
export function fetchText(shelf: Pick<Spares, 'count'>, id: string, n: number): string {
  if (shelf.count(id) < n) return `No ${n === 1 ? PARTS[id].one : PARTS[id].many} left on the shelf: order ${n === 1 ? 'one' : 'them'} from the ${rackOf(id)}`;
  return `Fetch ${newParts(id, n)} from the ${PARTS[id].tyre ? 'tyre rack' : 'spares shelf'}`;
}

/** Which part a bench job uses (on the step that has `part`), and which a toolbox quick fix uses. A plain job uses none. */
export const FIX_PARTS: Record<string, string | undefined> = { puncture: 'tube', belt: 'belt' };

export const DEFAULT_SPARES_PARAMS = {
  startPlug: 3, // spark plugs on the shelf at the start of the first day
  startTube: 2, // inner tubes
  startBelt: 2, // drive belts
  startJet: 2, // main jets (a size other than the stock one takes one; going back to stock gives it back)
  startPiston: 1, // pistons and rings
  startGasket: 1, // sump gaskets (the pit's gasket job fits one)
  startBearing: 1, // wheel bearings (the pit's bearing job)
  startCore: 2, // valve cores (the compressor's valve core job)
  startStrip: 4, // tyre plugs in the toolbox's plug kit, which the kit is topped back up to every morning
  startTyreKid: 2, // tyres, singly: enough for an axle of the small quads
  startTyreQuad: 4,
  startTyreSport: 2,
  startTyreTrike: 2,
  startTyreUtv: 0, // the big vehicles come with whatever they were last fitted with: order when they need them
  startTyreMoorland: 0,
  startTyreCar: 0,
  startTyreTractor: 0,
  packPlug: 4, // how many come in one order
  packTube: 2,
  packBelt: 2,
  packJet: 2,
  packPiston: 1,
  packGasket: 2,
  packBearing: 2,
  packCore: 4,
  packTyreKid: 2, // tyres come two at a time, an axle's worth
  packTyreQuad: 2,
  packTyreSport: 2,
  packTyreTrike: 2,
  packTyreUtv: 2,
  packTyreMoorland: 2,
  packTyreCar: 2,
  packTyreTractor: 2,
  maxOnShelf: 8, // most of one part the shelf (plus what is ordered or in a parcel) will hold
  orderDelay: 270, // seconds from ordering to the post van setting off (it waits for a clear lane and daylight, then drives up: five or six minutes in all)
  orderJitter: 30, // and it is this much early or late
};

/** The shelf's tuning: each part's start and pack are read by the part's name (`startPlug`, `packTyreQuad`). */
export type SparesParams = typeof DEFAULT_SPARES_PARAMS & Record<string, number>;

export const SPARES_PARAM_RANGES = {
  startPlug: [0, 10, 1],
  startTube: [0, 10, 1],
  startBelt: [0, 10, 1],
  startJet: [0, 10, 1],
  startPiston: [0, 10, 1],
  startGasket: [0, 10, 1],
  startBearing: [0, 10, 1],
  startCore: [0, 10, 1],
  startStrip: [0, 10, 1],
  ...Object.fromEntries(TYRE_IDS.map((id) => [`start${id[0].toUpperCase()}${id.slice(1)}`, [0, 12, 1]])),
  ...Object.fromEntries(TYRE_IDS.map((id) => [`pack${id[0].toUpperCase()}${id.slice(1)}`, [1, 8, 1]])),
  packPlug: [1, 10, 1],
  packTube: [1, 10, 1],
  packBelt: [1, 10, 1],
  packJet: [1, 10, 1],
  packPiston: [1, 10, 1],
  packGasket: [1, 10, 1],
  packBearing: [1, 10, 1],
  packCore: [1, 10, 1],
  maxOnShelf: [1, 20, 1],
  orderDelay: [0, 900, 5],
  orderJitter: [0, 120, 5],
};

const cap = (id: string) => id[0].toUpperCase() + id.slice(1);

/** "3 spark plugs", "1 inner tube". */
export function partCount(id: string, n: number): string {
  return `${n} ${n === 1 ? PARTS[id].one : PARTS[id].many}`;
}

/** An engine kept in the save as JavaScript checked one: a family named, and its numbers. */
export const isSpareEngine = (e: unknown): e is SpareEngine => isObjectLike(e) && typeof e.family === 'string' && isObjectLike(e.params);

export class Spares {
  declare p: SparesParams;
  declare random: () => number;
  declare counts: Record<string, number>;
  declare ordered: Record<string, number>;
  declare waiting: Record<string, number>;
  declare due: number | null;
  declare engines: SpareEngine[];
  declare out: PartLot[];

  constructor(params: SparesParams = DEFAULT_SPARES_PARAMS, random: () => number) {
    this.p = params;
    this.random = random;
    this.counts = Object.fromEntries(ALL_PART_IDS.map((id) => [id, params[`start${cap(id)}`] ?? 0]));
    this.ordered = {}; // part -> how many are on order
    this.waiting = {}; // part -> how many are in the parcel at the barn door
    this.due = null; // seconds until the van sets off for the order, or null when none is waiting to go
    this.engines = []; // engines out of their quads, standing on the floor by the shelf (vehicle/engineSwap.ts): not parts you can order
    this.out = []; // new parts taken off the shelf and not yet fitted (#2189): in your hands, laid at the job, in the toolbox or at your feet
  }

  // New parts off the shelf (#2189) ---------------------------------------------------------------------------------------------------------

  /** The lot at `where` (the one in your hands, or laid at the job), or null. */
  lotAt(where: LotPlace, id: string | null = null): PartLot | null {
    return this.out.find((l) => l.where === where && (id === null || l.id === id)) ?? null;
  }

  /** The new parts in your hands, or null. */
  get inHand(): PartLot | null {
    return this.lotAt('hand');
  }

  /** How many of `id` are off the shelf and not fitted, wherever they are. */
  outOf(id: string): number {
    return this.out.reduce((n, l) => n + (l.id === id ? l.n : 0), 0);
  }

  /** Takes up to `n` of `id` off the shelf into your hands, which must be empty of parts: how many came off the count. */
  toHand(id: string, n: number): number {
    if (this.inHand || !PARTS[id]) return 0;
    const got = Math.min(n, this.count(id));
    if (got <= 0) return 0;
    this.counts[id] -= got;
    this.out.push({ id, n: got, where: 'hand' });
    return got;
  }

  /** The parts in your hands go back on the shelf: how many the count went up by. */
  putBack(): number {
    const lot = this.inHand;
    if (!lot) return 0;
    this.out.splice(this.out.indexOf(lot), 1);
    this.counts[lot.id] = this.count(lot.id) + lot.n;
    return lot.n;
  }

  /** Moves a lot somewhere else (laid at the job, into the toolbox, down at your feet, back into your hands), joining one of the same part there. */
  move(lot: PartLot, where: LotPlace, n: number = lot.n, spot: { x?: number, y?: number, z?: number, yaw?: number } = {}): PartLot | null {
    if (!this.out.includes(lot) || n <= 0 || n > lot.n) return null;
    const there = where === 'ground' ? null : this.lotAt(where, lot.id);
    if (where === 'hand' && this.inHand && this.inHand.id !== lot.id) return null; // your hands hold another part
    lot.n -= n;
    if (lot.n === 0) this.out.splice(this.out.indexOf(lot), 1);
    if (there && there !== lot) {
      there.n += n;
      return there;
    }
    const moved: PartLot = { id: lot.id, n, where, ...spot };
    this.out.push(moved);
    return moved;
  }

  /** `n` of `id` fitted from the lot at `where` (your hands, or laid at the job): nothing more comes off the count. False if there aren't that many there. */
  fit(id: string, n: number, where: LotPlace = 'hand'): boolean {
    const lot = this.lotAt(where, id);
    if (!lot || lot.n < n) return false;
    lot.n -= n;
    if (lot.n === 0) this.out.splice(this.out.indexOf(lot), 1);
    return true;
  }

  /** Parts laid at a job that stopped go back on the shelf: what was there, { id: n }. */
  unlay(): Record<string, number> {
    const back: Record<string, number> = {};
    for (const lot of this.out.filter((l) => l.where === 'job')) {
      this.out.splice(this.out.indexOf(lot), 1);
      this.counts[lot.id] = this.count(lot.id) + lot.n;
      back[lot.id] = (back[lot.id] ?? 0) + lot.n;
    }
    return back;
  }

  count(id: string): number {
    return this.counts[id] ?? 0;
  }

  has(id: string): boolean {
    return this.count(id) > 0;
  }

  /** Uses one up; false (and nothing changes) if there is none. */
  take(id: string): boolean {
    if (!this.has(id)) return false;
    this.counts[id]--;
    return true;
  }

  /** Puts one back (a jet taken out for the stock one). */
  give(id: string): void {
    this.counts[id] = this.count(id) + 1;
  }

  get hasOrder(): boolean {
    return Object.values(this.ordered).some((n) => n > 0);
  }

  get hasParcel(): boolean {
    return Object.values(this.waiting).some((n) => n > 0);
  }

  /** How many of a part are on the shelf, ordered and in the parcel. */
  total(id: string): number {
    return this.count(id) + (this.ordered[id] ?? 0) + (this.waiting[id] ?? 0) + this.outOf(id); // one off the shelf comes back to it (#2189)
  }

  pack(id: string): number {
    return this.p[`pack${cap(id)}`] ?? 1;
  }

  /** Orders a pack. { ok, why }: it is refused if the shelf would be over full. */
  order(id: string): { ok: boolean, why: string } {
    if (!PARTS[id]) return { ok: false, why: 'nothing by that name' };
    if (this.total(id) + this.pack(id) > this.p.maxOnShelf) return { ok: false, why: `there is room for no more ${PARTS[id].many}` };
    this.ordered[id] = (this.ordered[id] ?? 0) + this.pack(id);
    if (this.due === null) this.due = Math.max(0, this.p.orderDelay + (this.random() * 2 - 1) * this.p.orderJitter);
    return { ok: true, why: '' };
  }

  /**
   * Counts the wait down. `postFree`: the van could set off now (no visitor, and daylight). True once the order is due and it could:
   * the game sends the post, then calls sentOff().
   */
  update(dt: number, postFree: boolean): boolean {
    if (this.due === null || !this.hasOrder) return false;
    this.due -= dt;
    return this.due <= 0 && postFree;
  }

  sentOff(): void {
    this.due = null;
  }

  /** The post has left a parcel: what was ordered is in it. True if it was yours. */
  deliver(): boolean {
    if (!this.hasOrder) return false;
    for (const [id, n] of Object.entries(this.ordered)) this.waiting[id] = (this.waiting[id] ?? 0) + n;
    this.ordered = {};
    this.due = null;
    return true;
  }

  /** Opens the parcel onto the shelf. Returns what came out: { id: n }. */
  collect(): Record<string, number> {
    const got = this.waiting;
    for (const [id, n] of Object.entries(got)) this.counts[id] = this.count(id) + n;
    this.waiting = {};
    return got;
  }

  /** What the shelf says about a part, for the panel: "3 on the shelf, 4 on order". */
  line(id: string): string {
    const bits = [`${this.count(id)} on the shelf`];
    if (this.ordered[id]) bits.push(`${this.ordered[id]} on order`);
    if (this.waiting[id]) bits.push(`${this.waiting[id]} in the parcel`);
    return bits.join(', ');
  }

  /** The parts that are down to the last one or none (for what the girls remark on). */
  low(): string[] {
    return PART_IDS.filter((id) => this.count(id) <= 1 && !this.ordered[id] && !this.waiting[id]);
  }

  toJSON(): { counts: Record<string, number>, ordered: Record<string, number>, waiting: Record<string, number>, engines: SpareEngine[] } {
    // A new part off the shelf and not fitted (in your hands, at a job, in the toolbox, at your feet) goes back on it: nothing new in the save (#2189).
    const counts = { ...this.counts };
    for (const lot of this.out) counts[lot.id] = (counts[lot.id] ?? 0) + lot.n;
    return { counts, ordered: { ...this.ordered }, waiting: { ...this.waiting }, engines: structuredClone(this.engines) };
  }

  restore(s: unknown): void {
    if (!s) return;
    const n = (v: unknown) => (isFiniteNumber(v) && v >= 0 ? Math.floor(v) : null);
    const counts = prop(s, 'counts');
    const ordered = prop(s, 'ordered');
    const waiting = prop(s, 'waiting');
    for (const id of ALL_PART_IDS) {
      const c = n(prop(counts, id));
      if (c !== null) this.counts[id] = c;
      const o = n(prop(ordered, id));
      if (o) this.ordered[id] = o;
      const w = n(prop(waiting, id));
      if (w) this.waiting[id] = w;
    }
    this.out = []; // whatever was off the shelf is counted back on it
    this.counts.strip = Math.max(this.count('strip'), this.p.startStrip); // the plug kit is restocked overnight
    this.due = this.hasOrder ? this.p.orderDelay : null;
    const engines = prop(s, 'engines');
    if (Array.isArray(engines)) this.engines = structuredClone(engines.filter(isSpareEngine));
  }
}

/** Changing the jet in the toolbox: a size other than stock takes one from the shelf, going back to stock gives it back, one size to another costs nothing. */
export function jetShelfChange(before: number, after: number): 'take' | 'give' | null {
  if (before === 0 && after !== 0) return 'take';
  if (before !== 0 && after === 0) return 'give';
  return null;
}
