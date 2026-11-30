// The tractor, the UTV, the Tor and the Crag and the cars, as a list rather than a slot each (#1341). Each is an entry
// { kind, spec, unit, ... } in game.js's `bigs`, holding what belongs to that one vehicle (its seats, its bed, its tow chain, its load), so a
// second tractor or a second Tor is another entry with its own. A kind is what the game asks for ('tractor', 'utv', 'tor', ...); a model
// is a spec id ('hartley', 'yak', 'tor', ...). A girl's car left at home today has an entry with no unit.

/** The kind each big vehicle's model is. */
export const KIND_OF_MODEL = { hartley: 'tractor', yak: 'utv', tor: 'tor', crag: 'crag', finch: 'finch', griffin: 'griffin', vauclair: 'vauclair' };

/** The kind of a unit or spec ({ model } or { id }), or null for a quad or anything not big. */
export function kindOf(x) {
  const model = x?.model ?? x?.spec?.id ?? x?.id;
  return KIND_OF_MODEL[model] ?? null;
}

/** Every entry of a kind that is on the farm today (has its unit), in the order they were added. */
export function bigsOf(bigs, kind) {
  return bigs.filter((b) => b.kind === kind && b.unit);
}

/** The first entry of a kind, the one the farm started with: there even when its unit isn't (a car left at home). */
export function bigOf(bigs, kind) {
  return bigs.find((b) => b.kind === kind && b.unit) ?? bigs.find((b) => b.kind === kind) ?? null;
}

/** The entry a unit, a quad (its physics body) or a mount belongs to, or null. */
export function bigFor(bigs, x) {
  if (!x) return null;
  return bigs.find((b) => b.unit && (b.unit === x || b.unit.quad === x || b.mount === x)) ?? null;
}

const CAB_KINDS = ['tor', 'crag', 'finch', 'griffin', 'vauclair']; // a cab with seats behind the wheel

/**
 * The list as game.js holds it (`game.bigs`), with the lookups everything else asks: `first(kind)` the farm's own one, `all(kind)` each
 * here today, `of(unit, quad or mount)` the one it is, and what belongs to one (its seats, its riders, its tow chain).
 */
export class BigFleet {
  constructor() {
    this.list = [];
  }

  push(entry) {
    this.list.push(entry);
    return entry;
  }

  all(kind) { return bigsOf(this.list, kind); }
  first(kind) { return bigOf(this.list, kind); }
  of(x) { return bigFor(this.list, x); }

  /** The first of a kind's unit, or null: what the girls' goes, rides and wheel ask for until #1342 lets them choose between two. */
  unitOf(kind) { return this.first(kind)?.unit ?? null; }
  /** The first of a kind's seats (a mount the girls climb into), and the riding logic that goes with them, or null. */
  mountOf(kind) { return this.first(kind)?.mount ?? null; }
  rideOf(kind) { return this.first(kind)?.ride ?? null; }

  /** The Tor, the Crag and the cars, with and without a unit (a car at home today has none). */
  cabs() { return this.list.filter((b) => CAB_KINDS.includes(b.kind)); }

  isTractor(quad) { return this.of(quad)?.kind === 'tractor'; }

  /** Each tractor's tow chain (items/chain.js); the one in your hand; the one hooked on this quad. */
  chains() { return this.all('tractor').map((b) => b.chain).filter(Boolean); }
  carriedChain() { return this.chains().find((c) => c.state === 'carried') ?? null; }
  chainOn(quad) { return this.chains().find((c) => c.state === 'hooked' && c.target === quad) ?? null; }
}
