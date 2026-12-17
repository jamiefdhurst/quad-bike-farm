// Starting positions that vary each game: the quads are shuffled between their
// parking slots and nudged, sometimes left elsewhere on the farm, and the jerry
// can is left at one of a few likely spots.

import { barnFrame, underRoof, type BarnLayout } from './barn.ts';
import { prop, isFiniteNumber, isObjectLike } from '../core/saveData.ts';
import type { Track } from './track.ts';

type XZ = { x: number, z: number };
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** A parking slot in the yard. */
export interface SpawnSlot { x: number; z: number; yaw: number }
/** A spot out on the farm a vehicle can be left at; a `tight` one is no place for a big one, and may have a jitter of its own. */
export interface AwaySpot { x: number; z: number; where: string; tight?: boolean; jitter?: number | null }
/** Where the vehicles start (`layout.spawn`): the yard's slots, the spots about the farm, and how much each is jiggled. */
export interface SpawnPlan {
  quads: SpawnSlot[]; yardMax?: number | null; away: AwaySpot[]; awayChance: number; awayJitter: number;
  quadFlipChance: number; quadJitter: number; quadYawJitter: number;
}
/** Where a vehicle starts. */
export interface Spawned { x: number; z: number; yaw: number; where: string }
/** Ground no vehicle may start on: `r` m round (x, z). */
export interface KeepOut { x: number; z: number; r: number; what: string }
/** A spot a jerry can is left at. */
export interface JerryCanSpot { x: number; z: number; yaw: number; where: string }

/** What the keep-out reads of the layout: everything that stands about the yard and the field that a vehicle mustn't start on. */
export interface SpawnLayout extends BarnLayout {
  tipTrailer?: XZ | null; sprayer?: XZ | null; harrows?: XZ | null; trailer?: XZ | null; fuelTank?: XZ | null; dieselBowser?: XZ | null;
  hose?: XZ | null; bell?: XZ | null; silage?: XZ | null; bonfire?: XZ | null;
  paddock?: { x: number, z: number, half: number } | null;
  strawBaleSpots?: number[][] | null;
  jumpRamp?: { x: number, z: number, yaw: number, length: number } | null;
  farmAnimals?: { pen: Rect, sty: Rect } | null;
  bogs?: Array<{ radius: number } & ({ track: number } | { x: number, z: number })> | null;
  cars?: Record<string, XZ | null | undefined> | null;
}

/** What the jerry cans read of the layout. */
export interface JerryCanLayout { jerryCanSpots: JerryCanSpot[]; jerryCanJitter: number }

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const MIN_GAP = 4.5; // metres between quad centres
const BIG_GAP = 6; // and between a tractor, UTV, Tor or Crag and anything else, centre to centre
const NUDGES = 8; // goes at a random nudge that misses `blocked` before a vehicle is put on its spot's middle
const LEFT_BALE_CLEAR = 2.5; // metres a vehicle's centre keeps from a silage bale you left (a straw bale's 3.5 less a little)
const STEP_OFF = 0.3; // metres past a left thing's keep-out that a spot's middle is moved to when the thing is on it
const STEP_RING_GAP = 1.5; // and each further ring out, when the first lands on another left thing
const STEP_RINGS = 8; // rings tried before the middle is kept as it is
const FIXED_CLEAR = 3.5; // metres from a car's pad or the tipping trailer's spot that a bale left on it is moved to, clear of the body (#1385)
const BALE_GAP = 1.6; // metres between the middles of a bale moved off a fixed place and any other bale (a bale is 1.5 across)

/**
 * Where each vehicle starts. One quad, picked at random from the first `homeCount`, is hers: it's always in the yard, and she starts beside it.
 * Up to `spawn.yardMax` go in the yard (hers among them); the rest, and now and then one that could have been in the yard, are left elsewhere
 * on the farm. `big` flags the tractor, UTV and the Tor and the Crag (by index): they are always left out on the farm, keep further from their
 * neighbours and aren't left in a tight spot such as the Dutch barn's bay. `blocked(x, z)` says a nudged position is in the way of something
 * (spawnBlocked): it is nudged again, and at worst put on the spot's middle, which the layout keeps clear. `left` is what the farm put back
 * where you left it (leftKeepOut), which the layout can't keep clear: a spot with one on its middle has its middle moved just off it first.
 * Returns { placed: [{ x, z, yaw, where }], home }.
 */
export function randomiseQuadSpawns(
  spawn: SpawnPlan, count: number, random: () => number,
  { homeCount = count, big = [], blocked = () => null, left = [] }: { homeCount?: number, big?: boolean[], blocked?: (x: number, z: number) => unknown, left?: ReadonlyArray<XZ & { r: number }> } = {},
): { placed: Spawned[], home: number } {
  const slots = spawn.quads;
  const yardRoom = Math.min(slots.length, spawn.yardMax ?? slots.length);
  const home = Math.floor(random() * homeCount);
  const gapOf = (i: number): number => (big[i] ? BIG_GAP : MIN_GAP);
  const indices = Array.from({ length: count }, (_, i) => i);
  // Only a spot with something left on it draws from `random` here, so a farm with nothing left about deals as it always did.
  const offLeft = (x: number, z: number): XZ => {
    const onLeft = (px: number, pz: number): boolean => left.some((k) => Math.hypot(px - k.x, pz - k.z) < k.r);
    const on = left.find((k) => Math.hypot(x - k.x, z - k.z) < k.r);
    if (!on) return { x, z };
    const from = Math.hypot(x - on.x, z - on.z) > 1e-6 ? Math.atan2(z - on.z, x - on.x) : random() * Math.PI * 2;
    let first: XZ | null = null;
    // Rings round the bale it is on, further out each time, so a block of bales is stepped clear of as a whole.
    for (let ring = 0; ring < STEP_RINGS; ring++) {
      const reach = on.r + STEP_OFF + ring * STEP_RING_GAP;
      for (let n = 0; n < 12; n++) {
        const a = from + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (Math.PI / 6); // straight out first, then either side of it
        const at = { x: on.x + Math.cos(a) * reach, z: on.z + Math.sin(a) * reach };
        if (onLeft(at.x, at.z)) continue;
        first ??= at;
        if (!blocked(at.x, at.z)) return at;
      }
      if (first) return first;
    }
    return { x, z };
  };
  const nudge = (sx: number, sz: number, j: number): XZ => {
    const { x, z } = offLeft(sx, sz);
    for (let n = 0; n < NUDGES; n++) {
      const at = { x: x + (random() * 2 - 1) * j, z: z + (random() * 2 - 1) * j };
      if (!blocked(at.x, at.z)) return at;
    }
    return { x, z };
  };
  for (let attempt = 0; attempt < 60; attempt++) {
    // Who is left away from the yard: the big ones, then some by chance, then whoever there isn't room for.
    const away = indices.map((i) => i !== home && (big[i] || random() < spawn.awayChance));
    const stay = indices.filter((i) => !away[i]);
    while (stay.length > yardRoom) {
      const out = stay.splice(Math.floor(random() * stay.length), 1)[0];
      if (out === home) stay.push(out); // hers stays; try again
      else away[out] = true;
    }
    // The big ones choose first, so they have their pick of the roomy spots.
    const awaySpots = spawn.away.slice().sort(() => random() - 0.5);
    const placed: Spawned[] = [];
    let enough = true;
    for (const i of indices.filter((k) => away[k]).sort((a, b) => (big[b] ? 1 : 0) - (big[a] ? 1 : 0))) {
      const at = awaySpots.findIndex((a) => !(big[i] && a.tight));
      if (at < 0) {
        enough = false;
        break;
      }
      const a = awaySpots.splice(at, 1)[0];
      const p = nudge(a.x, a.z, a.jitter ?? spawn.awayJitter); // a tight spot has its own
      placed[i] = { ...p, yaw: random() * Math.PI * 2, where: a.where };
    }
    if (!enough) continue;
    const order = slots.map((s, i) => i).sort(() => random() - 0.5); // which stays where
    let next = 0;
    for (const i of stay) {
      const s = slots[order[next++]];
      const flip = random() < spawn.quadFlipChance ? Math.PI : 0;
      const p = nudge(s.x, s.z, spawn.quadJitter);
      placed[i] = { ...p, yaw: s.yaw + flip + (random() * 2 - 1) * spawn.quadYawJitter, where: 'in the yard' };
    }
    const clear = placed.every((a, i) => placed.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) >= Math.max(gapOf(i), gapOf(j))));
    if (clear) return { placed, home };
  }
  // Nothing fitted: the parking slots, then the open spots, unjittered (the big ones only on the open spots).
  const yard = slots.map((s) => ({ ...s, ...offLeft(s.x, s.z), where: 'in the yard' }));
  const open = spawn.away.filter((a) => !a.tight).map((a) => ({ ...offLeft(a.x, a.z), yaw: 0, where: a.where }));
  let y = 0;
  let o = 0;
  return { placed: indices.map((i) => (!big[i] && y < yardRoom ? yard[y++] : open[o++ % open.length])), home: indices.find((i) => !big[i]) ?? 0 };
}

/**
 * Ground no vehicle may start on, as circles { x, z, r, what }: the trailers, the fuel tank and bowser, the silage stack, the barn and its
 * doorway, the paddock, the straw bales, the bell, the hens' run and the pig's sty, the trees by the barn, the jump and its run-up, the drag strip and the bog in the field.
 * `r` is how far a vehicle's centre must keep from the middle. The track is checked separately (spawnBlocked). `left` adds what the farm
 * put back where you left it (leftKeepOut). Pure, from the layout.
 */
export function spawnKeepOut(layout: SpawnLayout, left: readonly KeepOut[] = []): KeepOut[] {
  const out = [...left];
  const add = (x: number, z: number, r: number, what: string): number => out.push({ x, z, r, what });
  const L = layout;
  if (L.tipTrailer) add(L.tipTrailer.x, L.tipTrailer.z, 5.5, 'the tipping trailer');
  if (L.sprayer) add(L.sprayer.x, L.sprayer.z, 4.5, 'the sprayer');
  if (L.harrows) add(L.harrows.x, L.harrows.z, 5, 'the harrows');
  if (L.trailer) add(L.trailer.x, L.trailer.z, 8, 'the bale trailer');
  if (L.fuelTank) add(L.fuelTank.x, L.fuelTank.z, 4, 'the petrol tank');
  if (L.dieselBowser) add(L.dieselBowser.x, L.dieselBowser.z, 4, 'the diesel bowser');
  if (L.hose) add(L.hose.x, L.hose.z, 3, 'the hose');
  if (L.bell) add(L.bell.x, L.bell.z, 3, 'the bell');
  if (L.barn) {
    const f = barnFrame(L); // written along the barn's own axes, put in the world turned with it
    const own = (x: number, z: number): XZ => f.toWorld(x, z);
    add(L.barn.x, L.barn.z, Math.hypot(L.barn.halfX, L.barn.halfZ) + 3, 'the barn');
    add(own(L.barn.x + L.barn.halfX + 3, L.barn.z).x, own(L.barn.x + L.barn.halfX + 3, L.barn.z).z, 7, 'the barn doorway');
    if (L.silage) add(L.silage.x + 2.5, L.silage.z + 1.5, 5, 'the silage'); // the wrapped bales stacked beside the barn (props.js)
  }
  if (L.paddock) add(L.paddock.x, L.paddock.z, L.paddock.half * Math.SQRT2 + 3, 'the paddock');
  for (const [x, z] of L.strawBaleSpots ?? []) add(x, z, 3.5, 'a straw bale');
  for (const [x, z] of [[-76, 72], [-84, 52]]) add(x, z, 4, 'a tree by the barn'); // the trees behind the barn (props.js)
  if (L.jumpRamp) {
    const r = L.jumpRamp;
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    for (let a = -22; a <= r.length + 14; a += 6) add(r.x + fx * a, r.z + fz * a, 6, 'the jump');
  }
  if (L.bonfire) add(L.bonfire.x, L.bonfire.z, 6, 'the bonfire');
  if (L.farmAnimals) {
    for (const [r, what] of [[L.farmAnimals.pen, "the hens' run"], [L.farmAnimals.sty, "the pig's sty"]] as const) {
      add((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, Math.hypot(r.maxX - r.minX, r.maxZ - r.minZ) / 2 + 3, what);
    }
  }
  for (const b of L.bogs ?? []) if ('x' in b && b.x !== undefined) add(b.x, b.z, b.radius + 4, 'the bog');
  return out;
}

/**
 * What the farm puts back where you left it yesterday that no vehicle may be dealt on, as keep-out circles { x, z, r, what }: the silage
 * bales (`save.bales`, rows of [id, x, z, ...]), but not one left where the barn stands, which goes back to its start (items/baleSpike.ts
 * keepOutside). Each stays where you left it, even in a gateway or on the track; only the vehicles keep off it. Anything else the save
 * comes to put back loose about the farm joins it here.
 */
export function leftKeepOut(save: unknown, layout: SpawnLayout | null | undefined): KeepOut[] {
  const out: KeepOut[] = [];
  for (const row of listOf(prop(save, 'bales'))) {
    if (!Array.isArray(row)) continue;
    const x: unknown = row[1];
    const z: unknown = row[2];
    if (!isFiniteNumber(x) || !isFiniteNumber(z)) continue;
    if (layout?.barn && underRoof(layout, x, z)) continue;
    out.push({ x, z, r: LEFT_BALE_CLEAR, what: 'a bale you left' });
  }
  return out;
}

/**
 * The fixed places a vehicle is put down on each morning without being dealt (#1385): the cars' pads by the garden and the tipping
 * trailer's spot. Each { x, z, what }.
 */
export function fixedPlaces(layout: SpawnLayout | null | undefined): Array<XZ & { what: string }> {
  const out: Array<XZ & { what: string }> = [];
  for (const [kind, c] of Object.entries(layout?.cars ?? {})) if (c && isFiniteNumber(c.x)) out.push({ x: c.x, z: c.z, what: `the ${kind}'s pad` });
  if (layout?.tipTrailer) out.push({ x: layout.tipTrailer.x, z: layout.tipTrailer.z, what: "the tipping trailer's spot" });
  return out;
}

/**
 * Moves any bale you left on a fixed place (fixedPlaces) off it, in the save itself, and returns the save: the vehicle stays where it is
 * laid out, so your car is where you arrive (#1385). A bale counts when its leftKeepOut circle covers the place, and goes to the nearest
 * clear ground beside it: rings round the place, straight out towards the bale first, at least FIXED_CLEAR from every fixed place, clear
 * of every other bale and of whatever `blocked(x, z)` says is in the way (by default the layout's keep-out, less the trailer's own circle,
 * as its spot is one of the places). The rows it moves are new arrays; the rest are left as they were. No random.
 */
export function clearFixedPlaces<S>(save: S, layout: SpawnLayout, { blocked = layoutBlocked(layout) }: { blocked?: (x: number, z: number) => unknown } = {}): S {
  const saved = prop(save, 'bales');
  if (!Array.isArray(saved) || !isObjectLike(save)) return save; // (bales are only ever on an object)
  const rows: unknown[] = saved.slice();
  const places = fixedPlaces(layout);
  const counted = new Set(leftKeepOut(save, layout).map((k) => `${k.x},${k.z}`));
  const bales = rows.filter((r): r is unknown[] => Array.isArray(r) && counted.has(`${r[1]},${r[2]}`));
  /** A counted bale's x (1) or z (2): a number, or a value that reads as the same number in the sums. */
  const at = (r: unknown[], i: number): number => Number(r[i]);
  const clear = (x: number, z: number, self: unknown[]): boolean =>
    places.every((p) => Math.hypot(x - p.x, z - p.z) >= FIXED_CLEAR) &&
    bales.every((r) => r === self || Math.hypot(x - at(r, 1), z - at(r, 2)) >= BALE_GAP) &&
    !blocked(x, z);
  for (const row of bales) {
    const on = places.find((p) => Math.hypot(at(row, 1) - p.x, at(row, 2) - p.z) < LEFT_BALE_CLEAR);
    if (!on) continue;
    const from = Math.hypot(at(row, 1) - on.x, at(row, 2) - on.z) > 1e-6 ? Math.atan2(at(row, 2) - on.z, at(row, 1) - on.x) : 0;
    let to: XZ | null = null;
    for (let ring = 0; ring < STEP_RINGS && !to; ring++) {
      const reach = FIXED_CLEAR + 0.2 + ring;
      for (let n = 0; n < 24 && !to; n++) {
        const a = from + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * (Math.PI / 12); // straight out first, then either side of it
        const at = { x: on.x + Math.cos(a) * reach, z: on.z + Math.sin(a) * reach };
        if (clear(at.x, at.z, row)) to = at;
      }
    }
    if (!to) continue; // nowhere clear in reach: it stays, and the vehicle is put down by it as before
    const moved = [row[0], Math.round(to.x * 100) / 100, Math.round(to.z * 100) / 100, ...row.slice(3)];
    rows[rows.indexOf(row)] = moved;
    bales[bales.indexOf(row)] = moved;
  }
  const kept: Record<string, unknown> = save;
  kept.bales = rows;
  return save;
}

function layoutBlocked(layout: SpawnLayout): (x: number, z: number) => string | null {
  const stands = spawnKeepOut(layout).filter((k) => k.what !== 'the tipping trailer');
  return (x: number, z: number): string | null => spawnBlocked(stands, x, z);
}

/**
 * What's in the way of a vehicle starting at (x, z), or null if nothing is: one of the keep-out circles, or the track (closer than
 * `trackClear` metres to its edge, if a track is given).
 */
export function spawnBlocked(
  keepOut: readonly KeepOut[], x: number, z: number,
  { track = null, trackHalfWidth = 2.3, trackClear = 3 }: { track?: Pick<Track, 'distanceTo'> | null, trackHalfWidth?: number, trackClear?: number } = {},
): string | null {
  const hit = keepOut.find((k) => Math.hypot(x - k.x, z - k.z) < k.r);
  if (hit) return hit.what;
  if (track && track.distanceTo(x, z, trackHalfWidth + trackClear + 1) < trackHalfWidth + trackClear) return 'the track';
  return null;
}

/** Where `count` jerry cans start: each at a different one of the layout's spots, picked at random, with a little jitter. */
export function randomJerryCanSpots(layout: JerryCanLayout, random: () => number, count: number): JerryCanSpot[] {
  const left = [...layout.jerryCanSpots];
  return Array.from({ length: Math.min(count, left.length) }, () => jerryCanSpotAt(layout, left.splice(Math.floor(random() * left.length), 1)[0], random));
}

export function randomJerryCanSpot(layout: JerryCanLayout, random: () => number): JerryCanSpot {
  return randomJerryCanSpots(layout, random, 1)[0];
}

function jerryCanSpotAt(layout: JerryCanLayout, spot: JerryCanSpot, random: () => number): JerryCanSpot {
  const j = layout.jerryCanJitter;
  return {
    x: spot.x + (random() * 2 - 1) * j,
    z: spot.z + (random() * 2 - 1) * j,
    yaw: spot.yaw + (random() * 2 - 1) * 0.6,
    where: spot.where,
  };
}
