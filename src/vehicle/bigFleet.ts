// The tractor, the UTV, the Tor and the Crag and the cars, as a list rather than a slot each (#1341). Each is an entry
// { kind, spec, unit, ... } in game.ts's `bigs`, holding what belongs to that one vehicle (its seats, its bed, its tow chain, its load), so a
// second tractor or a second Tor is another entry with its own. A kind is what the game asks for ('tractor', 'utv', 'tor', ...); a model
// is a spec id ('hartley', 'yak', 'tor', ...). A girl's car left at home today has an entry with no unit.


/** The kind each big vehicle's model is. */
export const KIND_OF_MODEL = { hartley: 'tractor', yak: 'utv', tor: 'tor', crag: 'crag', finch: 'finch', griffin: 'griffin', vauclair: 'vauclair' };
const KIND_BY_MODEL: Record<string, string> = KIND_OF_MODEL;

/** What of a big vehicle's unit the list reads: its id and where its body is. */
export interface BigUnit { id: string; quad?: { position?: { x: number; z: number } | null } | null }

/** One big vehicle's entry: its kind, spec and unit (none for a car at home today), and what belongs to it. */
export interface BigEntry {
  kind: string | null;
  spec?: { id?: string; car?: unknown; owner?: unknown } | null;
  unit?: BigUnit | null;
  mount?: unknown;
  ride?: unknown;
  chain?: TowChain | null;
}

/** An entry that is on the farm today: it has its unit. */
export type BigHere<E extends BigEntry> = E & { unit: NonNullable<E['unit']> };

/** A tractor's tow chain, as the list asks it (items/chain.ts). */
export interface TowChain { state?: unknown; target?: unknown }

/** The kind of a unit or spec ({ model } or { id }), or null for a quad or anything not big. */
export function kindOf(x: { model?: string; spec?: { id?: string } | null; id?: string } | null | undefined): string | null {
  const model = x?.model ?? x?.spec?.id ?? x?.id;
  return (model === undefined ? undefined : KIND_BY_MODEL[model]) ?? null;
}

/** The kind of a big vehicle's spec, which every big one has: a spec with none is a quad, and building a big entry from it is a mistake. */
export function bigKindOf(spec: { model?: string; id?: string }): string {
  const kind = kindOf(spec);
  if (kind === null) throw new TypeError(`${spec.id ?? spec.model ?? 'a spec'} is not a big vehicle`);
  return kind;
}

/** Every entry of a kind that is on the farm today (has its unit), in the order they were added. */
export function bigsOf<E extends BigEntry>(bigs: readonly E[], kind: string): BigHere<E>[] {
  return bigs.filter((b): b is BigHere<E> => b.kind === kind && !!b.unit);
}

/**
 * The first entry of a kind, the one the farm started with: there even when its unit isn't (a car left at home). A girl's own car stays the
 * first of its kind while she has it at home, so a bought one (nobody's, #1343) is never taken for hers.
 */
export function bigOf<E extends BigEntry>(bigs: readonly E[], kind: string): E | null {
  const own = bigs.find((b) => b.kind === kind);
  if (own?.spec?.car && own.spec.owner) return own;
  return bigs.find((b) => b.kind === kind && b.unit) ?? own ?? null;
}

/**
 * The entry `x` names (#1342): a unit id (`hartley-2`, that one) or a kind (`tractor`, the first of it). A kind and the first of its model's
 * id can be the same word (`tor`), and then they are the same entry, so either reading is right.
 */
export function bigNamed<E extends BigEntry>(bigs: readonly E[], x: unknown): E | null {
  if (typeof x !== 'string') return null;
  return bigs.find((b) => b.unit?.id === x) ?? bigOf(bigs, x);
}

/** The entry of a kind nearest a point ({ x, z }), among those here today, or null. */
export function nearestOf<E extends BigEntry>(bigs: readonly E[], kind: string, at?: { x: number; z: number } | null): BigHere<E> | null {
  let best: BigHere<E> | null = null;
  let bestD = Infinity;
  for (const b of bigsOf(bigs, kind)) {
    const p = b.unit.quad?.position;
    const d = p && at ? (p.x - at.x) ** 2 + (p.z - at.z) ** 2 : 0;
    if (d < bestD) [best, bestD] = [b, d];
  }
  return best;
}

/** The entry a unit, a quad (its physics body) or a mount belongs to, or null. */
export function bigFor<E extends BigEntry>(bigs: readonly E[], x: unknown): E | null {
  if (!x) return null;
  return bigs.find((b) => b.unit && (b.unit === x || b.unit.quad === x || b.mount === x)) ?? null;
}

const CAB_KINDS = ['tor', 'crag', 'finch', 'griffin', 'vauclair']; // a cab with seats behind the wheel

/**
 * The list as game.ts holds it (`game.bigs`), with the lookups everything else asks: `first(kind)` the farm's own one, `all(kind)` each
 * here today, `of(unit, quad or mount)` the one it is, and what belongs to one (its seats, its riders, its tow chain).
 */
export class BigFleet<E extends BigEntry = BigEntry> {
  declare list: E[];

  constructor() {
    this.list = [];
  }

  push(entry: E): E {
    this.list.push(entry);
    return entry;
  }

  all(kind: string): BigHere<E>[] { return bigsOf(this.list, kind); }
  first(kind: string): E | null { return bigOf(this.list, kind); }
  of(x: unknown): E | null { return bigFor(this.list, x); }
  /** The entry a unit id or a kind names (`bigNamed`): the girls' goes and rides name the one they chose by its unit id (#1342). */
  get(x: unknown): E | null { return bigNamed(this.list, x); }
  /** The one of a kind nearest a point: the wheel's slice is for the tractor or UTV she is stood by. */
  nearest(kind: string, at?: { x: number; z: number } | null): BigHere<E> | null { return nearestOf(this.list, kind, at); }
  /** Every entry here today of the kinds given, in order: what she chooses among. */
  allOf(kinds: readonly (string | null)[]): E[] { return this.list.filter((b) => b.unit && kinds.includes(b.kind)); }

  /** The unit a unit id or a kind names (a kind: the first of it), or null. */
  unitOf(x: unknown): E['unit'] | null { return this.get(x)?.unit ?? null; }
  /** Its seats (a mount the girls climb into), and the riding logic that goes with them, or null. */
  mountOf(x: unknown): E['mount'] | null { return this.get(x)?.mount ?? null; }
  rideOf(x: unknown): E['ride'] | null { return this.get(x)?.ride ?? null; }

  /** The Tor, the Crag and the cars, with and without a unit (a car at home today has none). */
  cabs(): E[] { return this.list.filter((b) => b.kind !== null && CAB_KINDS.includes(b.kind)); }

  isTractor(quad: unknown): boolean { return this.of(quad)?.kind === 'tractor'; }

  /** Each tractor's tow chain (items/chain.ts); the one in your hand; the one hooked on this quad. */
  chains(): NonNullable<E['chain']>[] { return this.all('tractor').flatMap((b) => (b.chain ? [b.chain] : [])); }
  carriedChain(): NonNullable<E['chain']> | null { return this.chains().find((c) => c.state === 'carried') ?? null; }
  chainOn(quad: unknown): NonNullable<E['chain']> | null { return this.chains().find((c) => c.state === 'hooked' && c.target === quad) ?? null; }
}
