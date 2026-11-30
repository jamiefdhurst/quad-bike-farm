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

/**
 * The first entry of a kind, the one the farm started with: there even when its unit isn't (a car left at home). A girl's own car stays the
 * first of its kind while she has it at home, so a bought one (nobody's, #1343) is never taken for hers.
 */
export function bigOf(bigs, kind) {
  const own = bigs.find((b) => b.kind === kind);
  if (own?.spec?.car && own.spec.owner) return own;
  return bigs.find((b) => b.kind === kind && b.unit) ?? own ?? null;
}

/**
 * The entry `x` names (#1342): a unit id (`hartley-2`, that one) or a kind (`tractor`, the first of it). A kind and the first of its model's
 * id can be the same word (`tor`), and then they are the same entry, so either reading is right.
 */
export function bigNamed(bigs, x) {
  if (typeof x !== 'string') return null;
  return bigs.find((b) => b.unit?.id === x) ?? bigOf(bigs, x);
}

/** The entry of a kind nearest a point ({ x, z }), among those here today, or null. */
export function nearestOf(bigs, kind, at) {
  let best = null;
  let bestD = Infinity;
  for (const b of bigsOf(bigs, kind)) {
    const p = b.unit.quad?.position;
    const d = p && at ? (p.x - at.x) ** 2 + (p.z - at.z) ** 2 : 0;
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best;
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
  /** The entry a unit id or a kind names (`bigNamed`): the girls' goes and rides name the one they chose by its unit id (#1342). */
  get(x) { return bigNamed(this.list, x); }
  /** The one of a kind nearest a point: the wheel's slice is for the tractor or UTV she is stood by. */
  nearest(kind, at) { return nearestOf(this.list, kind, at); }
  /** Every entry here today of the kinds given, in order: what she chooses among. */
  allOf(kinds) { return this.list.filter((b) => b.unit && kinds.includes(b.kind)); }

  /** The unit a unit id or a kind names (a kind: the first of it), or null. */
  unitOf(x) { return this.get(x)?.unit ?? null; }
  /** Its seats (a mount the girls climb into), and the riding logic that goes with them, or null. */
  mountOf(x) { return this.get(x)?.mount ?? null; }
  rideOf(x) { return this.get(x)?.ride ?? null; }

  /** The Tor, the Crag and the cars, with and without a unit (a car at home today has none). */
  cabs() { return this.list.filter((b) => CAB_KINDS.includes(b.kind)); }

  isTractor(quad) { return this.of(quad)?.kind === 'tractor'; }

  /** Each tractor's tow chain (items/chain.js); the one in your hand; the one hooked on this quad. */
  chains() { return this.all('tractor').map((b) => b.chain).filter(Boolean); }
  carriedChain() { return this.chains().find((c) => c.state === 'carried') ?? null; }
  chainOn(quad) { return this.chains().find((c) => c.state === 'hooked' && c.target === quad) ?? null; }
}
