// The barn's shed kit, built up over games (docs/decisions/items.md, #32): a compressor, a parts washer and a pit, bought from the
// catalogue that lies on the workbench with money from the tin. A piece paid for today stands in the barn tomorrow morning, like a second-hand vehicle. Each puts
// right faults that nothing else can (vehicle/shedFaults.ts, workshop/shedJobs.ts). Pure, tested.

import { isFiniteNumber, isObjectLike, prop } from '../core/saveData.ts';

export const SHED_PIECES = {
  compressor: {
    name: 'Compressor',
    blurb: 'Sets the tyre pressures about four times quicker than the foot pump, and seals a leaking bead, a dud valve core and uneven or cold-shrunk tyres.',
  },
  washer: {
    name: 'Parts washer',
    blurb: 'A solvent tank for the carb, the fuel tap and its filter, the chain and the brakes: gummed, clogged and caked parts come clean.',
  },
  pit: {
    name: 'Inspection pit',
    blurb: 'Drive a vehicle over it and work from underneath: a holed silencer, a weeping sump gasket, a dragging caliper and a worn wheel bearing.',
  },
};

export const SHED_PIECE_IDS = Object.keys(SHED_PIECES);

export const DEFAULT_SHED_PARAMS = {
  compressorPrice: 120, // £ for the compressor
  washerPrice: 200, // £ for the parts washer
  pitPrice: 450, // £ for the pit
  hoseReach: 13, // metres from the compressor a vehicle can be and still be reached by its hose (the pressure settings in the toolbox): the two bays of the new barn are 12.5 m from it
};

export type ShedParams = typeof DEFAULT_SHED_PARAMS;

export const SHED_PARAM_RANGES = {
  compressorPrice: [0, 2000, 10],
  washerPrice: [0, 2000, 10],
  pitPrice: [0, 3000, 10],
  hoseReach: [2, 30, 1],
};

/** A piece paid for, and the farm day it was paid for on (null for old stock or one handed over at once). */
export interface ShedRecord { piece: string, boughtDay: number | null }
/** The tin, as the shed pays from it. */
interface Tin { purse: number, today: { spent: number } }
/** Where a point stands on the ground. */
interface Spot { x: number, z: number }

/** A saved record the shed keeps: what `b && b.piece in SHED_PIECES && ...` let through. */
function isSavedRecord(b: unknown): b is { piece: string, boughtDay?: number | null } {
  if (!b || !isObjectLike(b)) return false;
  const day = prop(b, 'boughtDay');
  return String(prop(b, 'piece')) in SHED_PIECES && (day === null || isFiniteNumber(day));
}

export class Shed {
  declare p: ShedParams;
  declare bought: ShedRecord[];

  constructor(P: ShedParams = DEFAULT_SHED_PARAMS) {
    this.p = P;
    this.bought = []; // { piece, boughtDay }
  }

  price(piece: string): number {
    const prices: Record<string, number> = this.p;
    return prices[`${piece}Price`];
  }

  /** Paid for, whether or not it has turned up yet. */
  ordered(piece: string): boolean {
    return this.bought.some((b) => b.piece === piece);
  }

  /** Standing in the barn: paid for on an earlier day, so it was delivered in the morning. `day` is today. A piece with no day recorded is old stock. */
  has(piece: string, day: number): boolean {
    return this.bought.some((b) => b.piece === piece && (!isFiniteNumber(b.boughtDay) || b.boughtDay < day));
  }

  /** Paid for today, due tomorrow morning. */
  onTheWay(piece: string, day: number): boolean {
    return this.ordered(piece) && !this.has(piece, day);
  }

  /** Pieces that turned up this morning (`day` is today). */
  arrivals(day: number): string[] {
    return this.bought.filter((b) => isFiniteNumber(b.boughtDay) && b.boughtDay === day - 1).map((b) => b.piece);
  }

  /** Why it can't be bought now, or null if it can. `purse` is what is in the tin. */
  whyNot(piece: string, purse: number): string | null {
    if (!(piece in SHED_PIECES)) return 'The catalogue has no such thing';
    if (this.ordered(piece)) return 'You have this already';
    const price = this.price(piece);
    if (purse < price) return `You are £${price - purse} short`;
    return null;
  }

  /** Pays from `market` (anything with `purse` and `today.spent`) and orders it. Returns the piece's record, or null if it can't be bought. */
  buy(piece: string, market: Tin, day: number | null = null): ShedRecord | null {
    if (this.whyNot(piece, market.purse)) return null;
    const price = this.price(piece);
    market.purse -= price;
    market.today.spent += price;
    const record = { piece, boughtDay: day };
    this.bought.push(record);
    return record;
  }

  /** Hands the piece over at once (the debug panel and the console). */
  give(piece: string): boolean {
    if (!(piece in SHED_PIECES)) return false;
    this.bought = this.bought.filter((b) => b.piece !== piece);
    this.bought.push({ piece, boughtDay: null });
    return true;
  }

  take(piece: string): void {
    this.bought = this.bought.filter((b) => b.piece !== piece);
  }

  toJSON(): { bought: ShedRecord[] } {
    return { bought: this.bought.map((b) => ({ ...b })) };
  }

  restore(s: unknown): void {
    const bought = prop(s, 'bought');
    if (!s || !Array.isArray(bought)) return;
    this.bought = bought.filter(isSavedRecord).map((b) => ({ piece: b.piece, boughtDay: b.boughtDay ?? null }));
  }
}

/**
 * Why a vehicle's tyres can't have the compressor's air, or null if they can: it has to be bought and delivered, and the vehicle within the hose's
 * reach. Without it the foot pump does the job, slower (workshop.ts tuneWhyNot, #2121).
 */
export function pressureWhyNot(
  shed: Pick<Shed, 'has' | 'onTheWay'>, day: number, compressor: Spot, x: number, z: number, reach: number = DEFAULT_SHED_PARAMS.hoseReach,
): string | null {
  if (!shed.has('compressor', day)) {
    return shed.onTheWay('compressor', day)
      ? 'The compressor turns up tomorrow morning'
      : 'There is no compressor: the foot pump from the tool board does it, slower. There is one in the catalogue on the workbench';
  }
  return inHoseReach(compressor, x, z, reach) ? null : "The compressor's hose does not reach this far: bring it into the barn";
}

/** Whether a vehicle at (x, z) is within the compressor hose's reach. */
export function inHoseReach(compressor: Spot, x: number, z: number, reach: number = DEFAULT_SHED_PARAMS.hoseReach): boolean {
  return Math.hypot(x - compressor.x, z - compressor.z) <= reach;
}
