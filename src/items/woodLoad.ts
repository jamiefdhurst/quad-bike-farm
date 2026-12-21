// Rounds and logs carried on a trailer (#342): where each one sits on the tipping trailer's tub or the bale trailer's bed, how many fit and
// what they weigh on the tow. Pure, no Three.js: the trailers parent the pieces' models to the spots this gives (items/woodPieces.ts puts
// them there), so they ride and tip with the tub. Tested in tests/woodLoad.test.js.

import { STACK_SHAPE } from './logSplitter.ts';

export const DEFAULT_WOOD_LOAD_PARAMS = {
  tubRoom: 9, // rounds and logs that fit in the tipping trailer's tub
  bedRoom: 20, // and on the bale trailer's bed
  pieceKg: 15, // what one weighs on the tow, in kg (a jerry can is 18)
};

/** How much wood a trailer takes, and its weight. */
export type WoodLoadParams = typeof DEFAULT_WOOD_LOAD_PARAMS;

/** A round or a split log. */
export type WoodKind = 'round' | 'log';

/** A floor wood lies on: its width, its back and front in its part's frame, its height, and how many go across. */
export interface WoodFloor {
  halfWidth: number;
  backZ: number;
  frontZ: number;
  y: number;
  across: number;
}

/** Where a piece's model sits on a floor, in the floor's frame. */
export interface WoodSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const WOOD_LOAD_PARAM_RANGES: Record<keyof WoodLoadParams, [number, number, number]> = {
  tubRoom: [3, 18, 1],
  bedRoom: [6, 40, 1],
  pieceKg: [2, 40, 1],
};

// The pieces' sizes, shared with their models (items/woodPieces.ts): a round stands on its end, a log lies on its curved side with its flat
// face up, the model's origin on that face.
export const ROUND = { radius: 0.15, height: 0.3 };
export const LOG = { radius: 0.15, length: STACK_SHAPE.logLength };
const HEIGHT: Record<WoodKind, number> = { round: ROUND.height, log: LOG.radius * 0.95 };
const LIFT: Record<WoodKind, number> = { round: ROUND.height / 2, log: LOG.radius * 0.95 }; // from what it rests on to its model's origin

// The floors the wood goes on, in the frame of the part it rides on: the tub (z from its back edge, the floor at y 0) and the bale trailer's
// body (z from the axle). The tub leaves its front row for the cans and the toolbox (tipTrailerModel's CARGO_SPOTS are at 0.3 from the
// axle, so 1.25 into the tub); the bed leaves the low bales the girls sit on at the front.
export const WOOD_FLOORS: { tub: WoodFloor, bed: WoodFloor } = {
  tub: { halfWidth: 0.5, backZ: 0.06, frontZ: 1.06, y: 0.01, across: 3 },
  bed: { halfWidth: 0.95, backZ: -1.62, frontZ: 0.36, y: 0.78, across: 5 },
};
const ALONG = 0.4; // m: a row along the floor, a log's length and a gap

/** How many columns a floor has: across by the rows that fit along it. */
export function floorColumns(floor: WoodFloor): number {
  return floor.across * Math.max(1, Math.floor((floor.frontZ - floor.backZ) / ALONG));
}

/**
 * Where each of `kinds` ('round' or 'log', in the order they went on, or null for a gap left by one taken off) sits on `floor`: { x, y, z, yaw }
 * of its model's origin in the floor's frame, or null for a gap. They fill the front rows first, a row across at a time, then go on top of
 * the ones below in the same column; a gap holds nothing up, so what was on it settles onto what is under it.
 */
export function woodSpots(kinds: (WoodKind | null)[], floor: WoodFloor): (WoodSpot | null)[] {
  const cols = floorColumns(floor);
  const rows = cols / floor.across;
  const step = (floor.halfWidth * 2) / floor.across;
  const tops: number[] = new Array(cols).fill(floor.y);
  return kinds.map((kind, i) => {
    if (!kind) return null;
    const col = i % cols;
    const row = Math.floor(col / floor.across);
    const x = -floor.halfWidth + step * ((col % floor.across) + 0.5);
    const z = floor.frontZ - ((floor.frontZ - floor.backZ) / rows) * (row + 0.5);
    const y = tops[col] + LIFT[kind];
    tops[col] += HEIGHT[kind];
    const yaw = (((i * 37) % 7) - 3) * 0.05; // a little off square, as thrown on
    return { x, y, z, yaw };
  });
}

/**
 * The wood on one trailer's floor: the pieces (anything with a `kind`) in the places they went on. One taken off leaves a gap, so the rest
 * don't shuffle about; the next one on fills the first gap with nothing above it, or goes on the end.
 */
export class WoodLoad<P extends { kind: WoodKind } = { kind: WoodKind }> {
  declare floor: WoodFloor;
  declare places: (P | null)[];

  constructor(floor: WoodFloor) {
    this.floor = floor;
    this.places = []; // a piece, or null where one was taken off
  }

  get pieces(): P[] {
    return this.places.filter((p): p is P => !!p);
  }

  get count(): number {
    return this.places.reduce((n, p) => n + (p ? 1 : 0), 0);
  }

  has(piece: P): boolean {
    return this.places.includes(piece);
  }

  /** Puts `piece` on and returns its place's index. */
  add(piece: P): number {
    const cols = floorColumns(this.floor);
    const open = this.places.findIndex((p, i) => !p && !this.places.some((q, j) => q && j > i && j % cols === i % cols));
    if (open >= 0) {
      this.places[open] = piece;
      return open;
    }
    this.places.push(piece);
    return this.places.length - 1;
  }

  /** Takes `piece` off; returns whether it was on. */
  remove(piece: P): boolean {
    const i = this.places.indexOf(piece);
    if (i < 0) return false;
    this.places[i] = null;
    while (this.places.length && !this.places[this.places.length - 1]) this.places.pop();
    return true;
  }

  clear(): void {
    this.places = [];
  }

  /** [piece, spot] for each piece on, where it sits now (woodSpots). */
  spots(): [P, WoodSpot][] {
    const spots = woodSpots(this.places.map((p) => p?.kind ?? null), this.floor);
    const out: [P, WoodSpot][] = [];
    this.places.forEach((p, i) => {
      const spot = spots[i];
      if (!p) return;
      if (!spot) throw new TypeError('a piece of wood on the trailer has no kind'); // woodSpots gives null only for a gap
      out.push([p, spot]);
    });
    return out;
  }
}

/** What the wood weighs on the tow, in kg. */
export function woodKg(count: number, p: Pick<WoodLoadParams, 'pieceKg'> = DEFAULT_WOOD_LOAD_PARAMS): number {
  return count * p.pieceKg;
}

/**
 * The prompt at a trailer with a round or a log in your hands. `what` 'round' or 'log', `into` 'in the trailer' or 'on the bale trailer',
 * `blocked` the reason it can't go on now (or null), `count` and `room` how many are on and fit.
 */
export function woodLoadPrompt({ what, into, count, room, blocked = null }: { what: string, into: string, count: number, room: number, blocked?: string | null }): string | { text: string } {
  const down = `[G] put the ${what} down`;
  if (blocked) return { text: `${blocked}   ·   ${down}` };
  if (count >= room) return { text: `The trailer is full   ·   ${down}` };
  return `Put the ${what} ${into} (${count + 1} of ${room})`;
}
