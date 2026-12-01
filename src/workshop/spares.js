// The spares shelf in the barn: plugs, inner tubes, drive belts, jets, pistons and rings, and the shed jobs' gaskets, bearings and valve cores are counted, a job that fits one uses it up, and
// when the shelf is bare you order more, which the post van brings (the parcel is left at the barn door, as any other). Pure, tested.

import { TYRE_SIZES, TYRE_SIZE_IDS, tyrePart } from '../vehicle/tyres.js';

/** The parts rack's eight parts. `one` and `many` are how the shelf and the toasts say them. The last three are for the shed kit's jobs (shedJobs.js). */
export const PARTS = {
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
export function rackPartFor(code, ids) {
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  return m ? ids[Number(m[1]) - 1] ?? null : null;
}

/** Tyre plugs live in the toolbox's plug kit, not on the rack: counted and kept like a part, topped up each morning (`startStrip`). */
PARTS.strip = { one: 'tyre plug', many: 'tyre plugs' };

/** The tyres, on their own rack in the barn (tyreRack.js): one part for each size (tyres.js TYRE_SIZES), counted in single tyres. */
export const TYRE_IDS = TYRE_SIZE_IDS.map(tyrePart);
for (const size of TYRE_SIZE_IDS) PARTS[tyrePart(size)] = { ...TYRE_SIZES[size], tyre: size };

/** Everything the shelf counts. */
export const ALL_PART_IDS = Object.keys(PARTS);

/** Which part a bench job uses (on the step that has `part`), and which a toolbox quick fix uses. A plain job uses none. */
export const FIX_PARTS = { puncture: 'tube', belt: 'belt' };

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

const cap = (id) => id[0].toUpperCase() + id.slice(1);

/** "3 spark plugs", "1 inner tube". */
export function partCount(id, n) {
  return `${n} ${n === 1 ? PARTS[id].one : PARTS[id].many}`;
}

export class Spares {
  constructor(params = DEFAULT_SPARES_PARAMS, random = Math.random) {
    this.p = params;
    this.random = random;
    this.counts = Object.fromEntries(ALL_PART_IDS.map((id) => [id, params[`start${cap(id)}`] ?? 0]));
    this.ordered = {}; // part -> how many are on order
    this.waiting = {}; // part -> how many are in the parcel at the barn door
    this.due = null; // seconds until the van sets off for the order, or null when none is waiting to go
    this.engines = []; // engines out of their quads, standing on the floor by the shelf (vehicle/engineSwap.js): not parts you can order
  }

  count(id) {
    return this.counts[id] ?? 0;
  }

  has(id) {
    return this.count(id) > 0;
  }

  /** Uses one up; false (and nothing changes) if there is none. */
  take(id) {
    if (!this.has(id)) return false;
    this.counts[id]--;
    return true;
  }

  /** Puts one back (a jet taken out for the stock one). */
  give(id) {
    this.counts[id] = this.count(id) + 1;
  }

  get hasOrder() {
    return Object.values(this.ordered).some((n) => n > 0);
  }

  get hasParcel() {
    return Object.values(this.waiting).some((n) => n > 0);
  }

  /** How many of a part are on the shelf, ordered and in the parcel. */
  total(id) {
    return this.count(id) + (this.ordered[id] ?? 0) + (this.waiting[id] ?? 0);
  }

  pack(id) {
    return this.p[`pack${cap(id)}`] ?? 1;
  }

  /** Orders a pack. { ok, why }: it is refused if the shelf would be over full. */
  order(id) {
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
  update(dt, postFree) {
    if (this.due === null || !this.hasOrder) return false;
    this.due -= dt;
    return this.due <= 0 && postFree;
  }

  sentOff() {
    this.due = null;
  }

  /** The post has left a parcel: what was ordered is in it. True if it was yours. */
  deliver() {
    if (!this.hasOrder) return false;
    for (const [id, n] of Object.entries(this.ordered)) this.waiting[id] = (this.waiting[id] ?? 0) + n;
    this.ordered = {};
    this.due = null;
    return true;
  }

  /** Opens the parcel onto the shelf. Returns what came out: { id: n }. */
  collect() {
    const got = this.waiting;
    for (const [id, n] of Object.entries(got)) this.counts[id] = this.count(id) + n;
    this.waiting = {};
    return got;
  }

  /** What the shelf says about a part, for the panel: "3 on the shelf, 4 on order". */
  line(id) {
    const bits = [`${this.count(id)} on the shelf`];
    if (this.ordered[id]) bits.push(`${this.ordered[id]} on order`);
    if (this.waiting[id]) bits.push(`${this.waiting[id]} in the parcel`);
    return bits.join(', ');
  }

  /** The parts that are down to the last one or none (for what the girls remark on). */
  low() {
    return PART_IDS.filter((id) => this.count(id) <= 1 && !this.ordered[id] && !this.waiting[id]);
  }

  toJSON() {
    return { counts: { ...this.counts }, ordered: { ...this.ordered }, waiting: { ...this.waiting }, engines: structuredClone(this.engines) };
  }

  restore(s) {
    if (!s) return;
    const n = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
    for (const id of ALL_PART_IDS) {
      if (n(s.counts?.[id]) !== null) this.counts[id] = n(s.counts[id]);
      if (n(s.ordered?.[id])) this.ordered[id] = n(s.ordered[id]);
      if (n(s.waiting?.[id])) this.waiting[id] = n(s.waiting[id]);
    }
    this.counts.strip = Math.max(this.count('strip'), this.p.startStrip); // the plug kit is restocked overnight
    this.due = this.hasOrder ? this.p.orderDelay : null;
    if (Array.isArray(s.engines)) this.engines = structuredClone(s.engines.filter((e) => e && typeof e.family === 'string' && e.params && typeof e.params === 'object'));
  }
}

/** Changing the jet in the toolbox: a size other than stock takes one from the shelf, going back to stock gives it back, one size to another costs nothing. */
export function jetShelfChange(before, after) {
  if (before === 0 && after !== 0) return 'take';
  if (before !== 0 && after === 0) return 'give';
  return null;
}
