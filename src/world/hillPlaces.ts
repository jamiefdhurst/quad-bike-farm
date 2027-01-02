// Where the hill's fittings stand (#1229), pure: no Three.js. hillProps.ts `buildHill` deals the small wood on the hill's west flank and the gorse
// on its banks from the hill's own stream, through the functions here, and stands the flask rock's seat, the oaks round the Wet Meadow's pond and the
// thorns in the sheep field where the layout puts them; `hillThings` hands the placement list the same, the stream replayed as the builder draws it.

import { woodTries } from './hill.ts';
import { skipDraws } from './lanePlaces.ts';
import { HUT_INSIDE, type HutShape } from './hut.ts';
import type { KitThing } from './yardPlaces.ts';
import type { FenceLine } from './electricFence.ts';

type Random = () => number;
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** m: an oak's trunk collider for each unit of its scale, the farm's oak (as hillProps.ts and the meadows stand them). */
export const HILL_OAK_TRUNK = 0.32;

/**
 * The small wood on the hill's west flank (hillProps.ts `buildWood`), drawn from `random` in the order the builder draws: the oaks, dealt with a ragged
 * edge thinning towards the pasture, then the hedgerow oaks (the layout's `hedgeOaks` on the new farm, dealt on the first), then for each oak which
 * of the two lists of oaks it is in and its turn, then the hazel and holly under them, each with its height (m, before the bush model's own height divides it) and turn.
 */
export function hillWoodDeal(
  wood: Rect & { trees?: number, bushes?: number }, pasture: Rect, hedgeOaks: ReadonlyArray<readonly number[]> | null | undefined, random: Random,
): { oaks: Array<{ x: number, z: number, s: number, model: number, yaw: number, dealt: boolean }>, bushes: Array<{ x: number, z: number, h: number, yaw: number }> } {
  const spots: number[][] = [];
  const trees = wood.trees ?? 34;
  for (let tries = 0; spots.length < trees && tries < woodTries(wood); tries++) {
    const x = wood.minX + random() * (wood.maxX - wood.minX);
    const z = wood.minZ + random() * (wood.maxZ - wood.minZ);
    // A ragged edge: fewer towards the pasture side.
    if ((x - wood.minX) / (wood.maxX - wood.minX) > 0.55 + 0.45 * random()) continue;
    if (spots.some(([sx = NaN, sz = NaN, ss = NaN]) => Math.hypot(sx - x, sz - z) < 4.5 + ss * 1.2)) continue;
    spots.push([x, z, 0.8 + random() * 1.1]);
  }
  const dealt = spots.length;
  // Hedgerow oaks along the pasture's far and side hedges.
  const p = pasture;
  if (hedgeOaks) spots.push(...hedgeOaks.map((o) => [...o])); // the new farm names them, along its irregular edge
  else {
    for (const x of [-48, -6, 22]) spots.push([x + (random() - 0.5) * 6, p.maxZ + 0.5, 1.3 + random() * 0.5]);
    spots.push([p.maxX + 0.5, 168 + random() * 8, 1.5], [p.maxX + 0.5, 190, 1.2]);
  }
  const oaks = spots.map(([x = NaN, z = NaN, s = NaN], i) => ({ x, z, s, model: random() < 0.5 ? 0 : 1, yaw: random() * Math.PI * 2, dealt: i < dealt }));
  // Hazel and holly under the oaks: the farm's bush, smaller.
  const bushes: Array<{ x: number, z: number, h: number, yaw: number }> = [];
  const bushCount = wood.bushes ?? 60;
  for (let tries = 0; bushes.length < bushCount && tries < bushCount * 10; tries++) {
    const x = wood.minX + random() * (wood.maxX - wood.minX) * 0.8;
    const z = wood.minZ + random() * (wood.maxZ - wood.minZ);
    const h = 1.4 + random() * 1.4;
    bushes.push({ x, z, h, yaw: random() * Math.PI * 2 });
  }
  return { oaks, bushes };
}

/**
 * How many numbers the gorse clump's shape drew before #2114 (seven lumps, each three, the middle one two as it stands at the middle, and five for each
 * of its 80 faces), still skipped so that nothing dealt after it moves. tests/pitHillWoodPlaces.test.js counts them from tests/helpers/oldGorse.js.
 */
export const GORSE_GEOMETRY_DRAWS = 7 * (3 + 80 * 5) - 1;

/**
 * m: half that shape across x and z at scale 1, as the hill's stream drew it, rounded up a tenth of a millimetre. Today's (`gorseModel`) is fitted to the
 * same box, `GORSE_BOX` in the nature kit. tests/pitHillWoodPlaces.test.js holds these to the old shape and tests/gorse.test.js to the new.
 */
export const GORSE_HALF = { x: 0.9315, z: 0.9531 };

/** m: a gorse clump's collider's radius (hillProps.ts `gorseCollider`): its mean half-width at its scale and stretch, less a tenth. */
export const gorseRadius = (g: { s: number, wx: number, wz: number }): number => 0.9 * (GORSE_HALF.x * g.s * g.wx + GORSE_HALF.z * g.s * g.wz) / 2;

/** What of the hill (hill.ts) the gorse reads: its pasture, how likely gorse is at a point, and whether a clump reaching `r` m round it is in a reserved place. */
export interface GorseHill { pasture: Rect; gorseAt(x: number, z: number): number; gorseKeptOff(x: number, z: number, r: number): boolean }

/**
 * The gorse on the hill's banks (hillProps.ts `buildGorse`), drawn from `random` as the builder draws after the clump's shape: up to 260 clumps dealt, each
 * where `gorseAt` likes it, with its scale `s`, its turn and its stretch across (`wx`, `wz`). One dealt onto the footpath or the trough's place is left
 * out after its draws and still counted (#2138), so every other clump, and every chance after them, is where it was.
 */
export function gorseSpots(hill: GorseHill, random: Random): Array<{ x: number, z: number, s: number, yaw: number, wx: number, wz: number }> {
  const p = hill.pasture;
  const out: Array<{ x: number, z: number, s: number, yaw: number, wx: number, wz: number }> = [];
  let dealt = 0;
  for (let tries = 0; dealt < 260 && tries < 30000; tries++) {
    const x = p.minX + random() * (p.maxX - p.minX);
    const z = p.minZ + random() * (p.maxZ - p.minZ);
    if (random() > hill.gorseAt(x, z)) continue;
    const s = 0.9 + random() * 1.1;
    const yaw = random() * Math.PI * 2;
    const wx = 1 + random() * 0.5;
    const wz = 1 + random() * 0.5;
    dealt++;
    if (!hill.gorseKeptOff(x, z, gorseRadius({ s, wx, wz }))) out.push({ x, z, s, yaw, wx, wz });
  }
  return out;
}

/** The scale an oak by the Wet Meadow's pond is drawn at (hillProps.ts `buildMeadowTrees`): 1.1 and up to 0.6 more. */
export const MEADOW_OAK = { min: 1.1, span: 0.6 };
/** The height a thorn in the sheep field is drawn at (hillProps.ts `buildThorns`), m, and its trunk's collider for each metre of it. */
export const THORN = { min: 2.4, span: 1.2, trunk: 0.22 };
/** Half the flask rock's seat along and across (hillProps.ts `buildViewpoint`), m: its collider, turned with the rock. */
export const FLASK_SEAT = { hx: 0.7, hz: 0.45 };

/**
 * m: how far the electric fence's timber stakes reach from their middles, to a corner (electricFenceBuild.ts: 0.13 m square at the gap, 0.1 m at the
 * energiser), and half a run's width with its tread-in posts and tape.
 */
export const ELECTRIC_FENCE = { stake: (0.13 / 2) * Math.SQRT2, energiser: (0.1 / 2) * Math.SQRT2, run: 0.05 };

/**
 * The electric fence across the pasture (electricFenceBuild.ts `buildElectricFence`, which buildHill calls), none of it solid: each run of tape on its
 * tread-in posts, the timber stakes either side of the gap where quads cross, and the energiser's post at the end on the hedge.
 */
export function electricLineThings(fence: Pick<FenceLine, 'length' | 'gap' | 'pointAt' | 'spans'> | null): KitThing[] {
  if (!fence) return [];
  const out: KitThing[] = [];
  for (const [a = NaN, b = NaN] of fence.spans()) {
    const p = fence.pointAt(a);
    const q = fence.pointAt(b);
    out.push({ kind: 'fence', name: 'the electric fence on the hill', x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, hx: Math.hypot(q.x - p.x, q.z - p.z) / 2, hz: ELECTRIC_FENCE.run, turn: Math.atan2(-(q.z - p.z), q.x - p.x), solid: false, owner: 'hill' });
  }
  const stake = (name: string, s: number, r: number): number => out.push({ kind: 'post', name, ...fence.pointAt(s), hx: r, hz: r, turn: 0, solid: false, round: true });
  stake("a stake at the electric fence's gap", fence.gap.at - fence.gap.half, ELECTRIC_FENCE.stake);
  stake("a stake at the electric fence's gap", fence.gap.at + fence.gap.half, ELECTRIC_FENCE.stake);
  stake("the electric fence's energiser post", fence.length, ELECTRIC_FENCE.energiser);
  return out;
}

/** What of the layout the hill's things read. */
export interface HillPlacesLayout {
  hill: {
    wood: Rect & { trees?: number, bushes?: number }, hedgeOaks?: ReadonlyArray<readonly number[]> | null,
    viewpoint?: { x: number, z: number, yaw: number } | null,
    paddocks?: { west?: { trees: ReadonlyArray<readonly number[]> } | null, east?: { thorns: ReadonlyArray<readonly number[]> } | null } | null,
  };
}

/**
 * Everything the hill stands with a collider that the list has nowhere else (#1229): the west flank's oaks (the dealt ones: its hedgerow oaks are listed
 * as the layout's) and the gorse, from `random`, the hill's own stream, replayed as buildHill draws it; the flask rock's seat; the shepherd's hut's steps
 * (`hut`, hut.ts `hutShape`), their walking ramp as a box; the oaks round the Wet Meadow's pond and the thorns in the sheep field, each by the largest
 * trunk its draw can give it, as they are drawn after the bracken, the tussocks and the pond's reeds.
 */
export function hillThings(layout: HillPlacesLayout, hill: GorseHill, hut: HutShape | null, random: Random): KitThing[] {
  const out: KitThing[] = [];
  const own = { owner: 'hill' };
  const trunk = (name: string, x: number, z: number, r: number, extra = {}): number => out.push({ kind: 'tree', name, x, z, hx: r, hz: r, turn: 0, solid: true, round: true, ...extra });
  const wood = hillWoodDeal(layout.hill.wood, hill.pasture, layout.hill.hedgeOaks, random);
  for (const o of wood.oaks) if (o.dealt) trunk('an oak in the wood on the hill', o.x, o.z, HILL_OAK_TRUNK * o.s, own);
  skipDraws(random, GORSE_GEOMETRY_DRAWS);
  for (const g of gorseSpots(hill, random)) {
    out.push({ kind: 'plant', name: 'a gorse clump on the hill', x: g.x, z: g.z, turn: 0, solid: true, round: true, ...own, hx: gorseRadius(g), hz: gorseRadius(g) });
  }
  const v = layout.hill.viewpoint;
  if (v) out.push({ kind: 'landmark', name: "the flask rock's seat", x: v.x, z: v.z, ...FLASK_SEAT, turn: v.yaw, solid: true, ...own });
  if (hut) {
    const [z0, z1] = HUT_INSIDE.stepZ;
    const mid = hut.toWorld(0, (z0 + z1) / 2);
    // Built onto the hut's door, so listed as part of the building: it stands into the hut's box and nothing else may stand on it.
    out.push({ kind: 'building', name: "the shepherd's hut's steps", x: mid.x, z: mid.z, hx: 0.45, hz: (z1 - z0) / 2, turn: hut.yaw, solid: true, ...own });
  }
  for (const [x = NaN, z = NaN] of layout.hill.paddocks?.west?.trees ?? []) trunk('an oak by the Wet Meadow\'s pond', x, z, HILL_OAK_TRUNK * (MEADOW_OAK.min + MEADOW_OAK.span));
  for (const [x = NaN, z = NaN] of layout.hill.paddocks?.east?.thorns ?? []) trunk('a thorn in the sheep field', x, z, THORN.trunk * (THORN.min + THORN.span));
  return out;
}
