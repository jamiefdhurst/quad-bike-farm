// Where the farmstead's kit stands, as numbers (#1227): the garden's wall, the yard's steel gates, the barn wall's gear, the heaps and the weeds, the
// stackyard's bales and spike, and the floodlight pole behind the tanks. The builders (farmsteadProps.ts `buildGardenWall`, yardKit.ts `buildYardGates`,
// `buildYardFurniture`, `buildStackyardKit`, yardLights.ts `buildYardLights`) stand their things on these, and `farmsteadKitThings` hands the same
// footprints to the farm's list of placed things (farmPlacement.ts), so the placement rules see them. Pure: no Three.js.
//
// Nothing here draws a random number the builders didn't: `weedSpots` draws as it always has, inside `buildYardFurniture`, and the stackyard's bales
// are jittered by the builder from its own stream, in the order it always drew. What a random draw moves (a weed, a bale's turn) is listed by the
// reach it can have whatever is drawn, so the list holds without knowing the stream's state after the textures.

import type { Random } from '../core/saveData.ts';
import { DRYSTONE, piecesAlong, type WallSide } from './wallLay.ts';

type Spot = { x: number; z: number };
type Line = { x0: number; z0: number; x1: number; z1: number };
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/**
 * A thing of the farmstead's kit as the placement list takes it: a box `hx` by `hz` either side of (x, z), turned `turn` as a collider is, with its
 * `kind`, `name` and whether it is solid; `gate` for a gate's own post or leaf, `owner` for the field it belongs in, `round` for a disc of radius `hx`.
 */
export interface KitThing {
  kind: string; name: string; x: number; z: number; hx: number; hz: number; turn: number; solid: boolean; gate?: boolean; /** meant to stand in water */ water?: boolean; owner?: string | Rect; round?: boolean; /** the house whose garden it is grown in */ house?: string;
}

/** What of `layout.farmstead.yard` (layout.js `yardKitLayout`) the yard's places read. */
export interface YardSpots {
  wall: Spot & { yaw: number };
  pallets: Spot & { yaw: number };
  tyres: Spot;
  gully: Spot;
  gates: ReadonlyArray<Spot & { along?: string; inward: number }>;
  muckLines: readonly Line[];
  stack: Spot;
  round: readonly Spot[];
  spike: Spot;
}

const thing = (kind: string, name: string, x: number, z: number, hx: number, hz: number, turn: number, solid: boolean, extra: Partial<KitThing> = {}): KitThing =>
  ({ kind, name, x, z, hx, hz, turn, solid, ...extra });

// The garden's wall -----------------------------------------------------------------------------------------------------------------------------------------------------

/** The garden plot's four sides as the walls kit lays them, the yard side (its north) with the gap for the gate. */
export function gardenSides(garden: { minX: number; maxX: number; minZ: number; maxZ: number; gate: { x: number; width: number } }): WallSide[] {
  return [
    { from: [garden.minX, garden.minZ], to: [garden.maxX, garden.minZ] },
    { from: [garden.maxX, garden.minZ], to: [garden.maxX, garden.maxZ] },
    { from: [garden.maxX, garden.maxZ], to: [garden.minX, garden.maxZ], gate: garden.gate },
    { from: [garden.minX, garden.maxZ], to: [garden.minX, garden.minZ] },
  ];
}

// The yard's steel gates ------------------------------------------------------------------------------------------------------------------------------------------------

/** The yard's gate posts (the gates kit's squared post), m: their width, height out of the ground, depth in it and cap. */
export const YARD_POST = { w: 0.34, h: 1.75, sink: 0.4, cap: 0.42 };
/** m: a yard gate leaf's length, and how far each post stands from its gateway's middle. */
export const YARD_LEAF = 2.42;
export const YARD_GATE_HALF = 2.6;
const GATE_HALF = YARD_GATE_HALF;

/** Every gate post of `gates`: two to each, either side of the gateway's middle along its line. */
export function gatePosts<G extends { x: number, z: number, along?: string }>(gates: readonly G[]): { x: number, z: number, side: number, gate: G }[] {
  return gates.flatMap((g) => [-1, 1].map((side) => ({ x: g.along === 'z' ? g.x : g.x + side * GATE_HALF, z: g.along === 'z' ? g.z + side * GATE_HALF : g.z, side, gate: g })));
}

/**
 * How each yard gate's leaves are tied back open (#1419): `angle` from shut (pointing along the line to the gateway's middle) towards the yard, and
 * `out` m its hinges sit off the line towards the yard. Home Ground's rail stands at the top of the yard's 1 in 5 bank, which falls half a metre over a
 * leaf's length, so its leaves go back 135° beside the rail rather than square out over the bank, hung at the post face's yard-side edge to clear the
 * post as they fold back. The hedges' gateways are level, and their leaves swing square into the yard.
 */
export function yardTieBack(gate: { along?: string }): { angle: number; out: number } {
  return gate.along === 'z' ? { angle: Math.PI * 0.75, out: YARD_POST.w / 2 - 0.02 } : { angle: Math.PI / 2 - 0.05, out: 0 };
}

/**
 * Each post of the yard's gates with the leaf hung on it tied back open (#1419, props.ts `buildYardLeaves`): hinged at (x, z) on the post's face
 * towards the gateway and tied back into the yard as `yardTieBack` says (the rail's +x side, a hedge's `inward` side), `length` m along its local x turned `yaw`.
 */
export function yardExits<G extends Spot & { along?: string; inward: number }>(gates: readonly G[]): Array<{ x: number; z: number; side: number; gate: G; leaf: Spot & { yaw: number; length: number } }> {
  return gatePosts(gates).map(({ x, z, side, gate }) => {
    const alongZ = gate.along === 'z';
    const { angle: t, out } = yardTieBack(gate);
    const lx = alongZ ? x + out : x - side * YARD_POST.w / 2;
    const lz = alongZ ? z - side * YARD_POST.w / 2 : z + Math.sign(gate.inward) * out;
    const yaw = alongZ ? Math.atan2(side * Math.cos(t), Math.sin(t)) : Math.atan2(-Math.sign(gate.inward) * Math.sin(t), -side * Math.cos(t));
    return { x, z, side, gate, leaf: { x: lx, z: lz, yaw, length: YARD_LEAF } };
  });
}

/** The gap in the fields' boundaries whose middle is within `r` m of (x, z), or null: the hedge or rail a yard gate fills (#1419). */
export function gapAt<G extends { at: number }>(boundaries: ReadonlyArray<{ x1: number, z1: number, dx: number, dz: number, gaps: G[] }>, x: number, z: number, r = 1.5): G | null {
  for (const b of boundaries) for (const g of b.gaps) if (Math.hypot(b.x1 + b.dx * g.at - x, b.z1 + b.dz * g.at - z) < r) return g;
  return null;
}

// The yard's furniture --------------------------------------------------------------------------------------------------------------------------------------------------

/** m a weed's card reaches from its spot at the most: half of its 0.45 m width at the largest it is scaled (1.3). */
export const WEED_REACH = 0.3;

/**
 * Where buildYardFurniture stands the barn wall's gear, in the wall's own frame (x along it, z out of it): the hose reel's backplate, its nozzle on the
 * ground (from the backplate), the bucket, the brush and the shovel (along the wall) and the leaned pallet's middle (along it).
 */
export const GEAR_AT = { reel: [0, -0.01], nozzle: [-0.43, 1.32], bucket: [-0.32, 0.3], brush: 0.75, shovel: 1.15, pallet: 3.0 } as const;

/**
 * Each piece of the gear that stands on the yard's ground as [name, minX, maxX, minZ, maxZ] in the wall's frame, round `GEAR_AT`: the reel's crank
 * reaches 0.3 m along, the nozzle 7 cm either side of its middle and the bucket 15 cm, the brush's head 25 cm, the shovel's turned blade 12 cm, the
 * pallet 0.6 m. The twine hangs on its nail at 1.5 m and stands on nothing.
 */
const GEAR: ReadonlyArray<readonly [string, number, number, number, number]> = (() => {
  const { reel, nozzle, bucket, brush, shovel, pallet } = GEAR_AT;
  const nx = reel[0] + nozzle[0];
  const nz = reel[1] + nozzle[1];
  return [
    ['the hose reel on the barn wall, its hose and the bucket', Math.min(nx - 0.07, bucket[0] - 0.15), reel[0] + 0.3, reel[1], Math.max(nz + 0.04, bucket[1] + 0.15)],
    ['the yard brush and the shovel on the barn wall', brush - 0.25, shovel + 0.12, 0, 0.45],
    ['the pallet leaned on the barn wall', pallet - 0.6, pallet + 0.6, 0, 0.3],
  ];
})();

/** The barn's two doorways along its south wall (`muckLines[0]`), as stretches of x the weeds keep out of. */
function weedDoorways(wall: Line): number[][] {
  return [[504.4, 508.5], [513.4, 517.9]].map(([a, b]) => [wall.x0 + (a - 501.8) - 0.3, wall.x0 + (b - 501.8) + 0.3]);
}

/**
 * A weed dealt round `from` (a gate post) moved out of any of `rects` its card could reach into, along the way `from` lies outside it, to a card's
 * reach from its edge (#1227: two nettles at Home Ground's gate reached into the scrap corner kept clear for #712). Nothing else moves.
 */
function keptOut(rects: readonly Rect[], from: Spot, spot: Spot): Spot {
  const R = WEED_REACH;
  for (const r of rects) {
    if (spot.x <= r.minX - R || spot.x >= r.maxX + R || spot.z <= r.minZ - R || spot.z >= r.maxZ + R) continue;
    if (from.x <= r.minX) spot.x = r.minX - R;
    else if (from.x >= r.maxX) spot.x = r.maxX + R;
    else if (from.z <= r.minZ) spot.z = r.minZ - R;
    else if (from.z >= r.maxZ) spot.z = r.maxZ + R;
  }
  return spot;
}

/** `p` less what of it lies in `r`, as up to four rectangles: whatever of `p` is left and right of `r`, then below and above it. */
function rectLess(p: Rect, r: Rect): Rect[] {
  if (r.minX >= p.maxX || r.maxX <= p.minX || r.minZ >= p.maxZ || r.maxZ <= p.minZ) return [p];
  const out: Rect[] = [];
  if (r.minX > p.minX) out.push({ ...p, maxX: r.minX });
  if (r.maxX < p.maxX) out.push({ ...p, minX: r.maxX });
  const mid = { minX: Math.max(p.minX, r.minX), maxX: Math.min(p.maxX, r.maxX) };
  if (r.minZ > p.minZ) out.push({ ...mid, minZ: p.minZ, maxZ: r.minZ });
  if (r.maxZ < p.maxZ) out.push({ ...mid, minZ: r.maxZ, maxZ: p.maxZ });
  return out;
}

/**
 * Where nettles and weeds stand: along the barn's wall foot (not across its doors), at the pallets and tyres, the gully's edge and the gateposts, those
 * at a gatepost kept out of the farmstead's kept-clear rectangles (`keptOut`).
 */
export function weedSpots(layout: { farmstead: { yard: YardSpots; keptClear?: readonly Rect[] | null } }, random: Random): { x: number, z: number }[] {
  const k = layout.farmstead.yard;
  const clear = layout.farmstead.keptClear ?? [];
  const spots = [];
  const wall = k.muckLines[0];
  const doorways = weedDoorways(wall);
  for (let i = 0; i < 26; i++) {
    const x = wall.x0 + random() * (wall.x1 - wall.x0);
    if (doorways.some(([a, b]) => x > a && x < b)) continue;
    spots.push({ x, z: wall.z0 - 0.5 + random() * 0.55 });
  }
  const east = k.muckLines[1]; // and along the east end wall
  for (let i = 0; i < 12; i++) spots.push({ x: east.x0 - 0.3 + random() * 0.5, z: east.z0 + random() * (east.z1 - east.z0) });
  for (const at of [k.pallets, k.tyres]) for (let i = 0; i < 7; i++) spots.push({ x: at.x + (random() - 0.5) * 3, z: at.z + 0.8 + random() * 0.8 });
  for (const p of gatePosts(k.gates)) for (let i = 0; i < 4; i++) spots.push(keptOut(clear, p, { x: p.x + (random() - 0.5) * 1.2, z: p.z + (random() - 0.5) * 1.2 }));
  for (let i = 0; i < 8; i++) spots.push({ x: k.gully.x + (random() - 0.5) * 2.4, z: k.gully.z + (random() - 0.5) * 2.4 });
  return spots;
}

/**
 * The patches `weedSpots` deals its spots in, whatever it draws, each with a weed's own reach round it and `post` for those round a gatepost (on the
 * boundary, so in no one field), a gatepost's less any kept-clear rectangle they are kept out of.
 */
function weedPatches(k: YardSpots, clear: readonly Rect[]): Array<{ name: string; post: boolean } & Rect> {
  const out: Array<{ name: string; post: boolean } & Rect> = [];
  const patch = (name: string, minX: number, maxX: number, minZ: number, maxZ: number, post = false): number =>
    out.push({ name, post, minX: minX - WEED_REACH, maxX: maxX + WEED_REACH, minZ: minZ - WEED_REACH, maxZ: maxZ + WEED_REACH });
  const wall = k.muckLines[0];
  let from = Math.min(wall.x0, wall.x1);
  const to = Math.max(wall.x0, wall.x1);
  for (const [a, b] of [...weedDoorways(wall)].sort((p, q) => p[0] - q[0])) { // the wall's foot in runs between its doorways
    if (a > from) patch('nettles along the barn wall', from, Math.min(a, to), wall.z0 - 0.5, wall.z0 + 0.05);
    from = Math.max(from, b);
  }
  if (to > from) patch('nettles along the barn wall', from, to, wall.z0 - 0.5, wall.z0 + 0.05);
  const east = k.muckLines[1];
  patch('nettles along the barn\'s end wall', east.x0 - 0.3, east.x0 + 0.2, Math.min(east.z0, east.z1), Math.max(east.z0, east.z1));
  for (const [at, what] of [[k.pallets, 'the pallets'], [k.tyres, 'the tyres']] as const) patch(`nettles by ${what}`, at.x - 1.5, at.x + 1.5, at.z + 0.8, at.z + 1.6);
  for (const p of gatePosts(k.gates)) patch('nettles at a yard gate post', p.x - 0.6, p.x + 0.6, p.z - 0.6, p.z + 0.6, true);
  patch('nettles round the gully', k.gully.x - 1.2, k.gully.x + 1.2, k.gully.z - 1.2, k.gully.z + 1.2);
  return out.flatMap((p) => {
    if (!p.post) return [p];
    let left: Rect[] = [p];
    for (const r of clear) left = left.flatMap((q) => rectLess(q, r));
    return left.map((q) => ({ ...q, name: p.name, post: true }));
  });
}

/**
 * What buildYardFurniture stands in the yard: the barn wall's gear (no collider), the stacked pallets and the tyre pile (each its collider), the tyre
 * stood against the pile (none), the gully grate (flush with the concrete), and the weeds' patches. The standing water is the ground's own, as the
 * yard's puddles are (`buildPuddles`), so it is not listed. `clear` is the farmstead's kept-clear rectangles, which the weeds at the gateposts keep out of.
 */
export function yardFurniturePlaces(k: YardSpots, clear: readonly Rect[]): { gear: KitThing[]; pallets: KitThing; tyres: KitThing; leaning: KitThing; gully: KitThing; weeds: KitThing[] } {
  const own = { owner: 'farmstead' };
  const c = Math.cos(k.wall.yaw);
  const s = Math.sin(k.wall.yaw);
  const gear = GEAR.map(([name, x0, x1, z0, z1]) => {
    const lx = (x0 + x1) / 2;
    const lz = (z0 + z1) / 2;
    return thing('prop', name, k.wall.x + lx * c + lz * s, k.wall.z - lx * s + lz * c, (x1 - x0) / 2, (z1 - z0) / 2, k.wall.yaw, false, own); // turned as the builder turns it (rotateY)
  });
  const { x, z } = k.tyres;
  return {
    gear,
    pallets: thing('prop', 'the stack of pallets', k.pallets.x, k.pallets.z, 0.62, 0.45, k.pallets.yaw, true, own),
    tyres: thing('prop', 'the pile of old tyres', x, z, 1.2, 0.42, 0, true, own),
    leaning: thing('prop', 'the tyre stood against the pile', x + 1.5, z + 0.1, 0.4, 0.1, 0.4, false, own), // a ring 0.8 m across and 0.2 m through, turned 0.4
    gully: thing('prop', 'the gully grate', k.gully.x, k.gully.z, 0.35, 0.35, 0, false, own),
    weeds: weedPatches(k, clear).map((p) => thing('plant', p.name, (p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2, (p.maxX - p.minX) / 2, (p.maxZ - p.minZ) / 2, 0, false, p.post ? {} : own)),
  };
}

// The stackyard -------------------------------------------------------------------------------------------------------------------------------------------------------

/** A square bale, m: its length, height and depth (the twine round it stands 6 mm proud of its sides), and the most each is jittered as it is stacked. */
export const SQUARE_BALE = { l: 0.72, h: 0.444, d: 0.37, twine: 0.382, shift: 0.015, turn: 0.09 };

/**
 * A stacked bale's jitter as buildStackyardKit draws it, three numbers a slot: out along and across by up to `SQUARE_BALE.shift` either way, and turned
 * 0.05 to `SQUARE_BALE.turn` one way or the other.
 */
export const baleJitter = (random: () => number): [number, number, number] =>
  [(random() - 0.5) * (2 * SQUARE_BALE.shift), (random() - 0.5) * (2 * SQUARE_BALE.shift), (random() < 0.5 ? -1 : 1) * (0.05 + random() * 0.04)];

/** The half-sizes of a box `hx` by `hz` turned up to `turn` either way, as an unturned box round it. */
const turnedReach = (hx: number, hz: number, turn: number): [number, number] => [hx * Math.cos(turn) + hz * Math.sin(turn), hx * Math.sin(turn) + hz * Math.cos(turn)];

/**
 * The stackyard's places from `layout.farmstead.yard`: the square bales' stack (its collider) and each place in it, three along, two deep and four
 * courses, in the order buildStackyardKit draws their jitter (layer, row, along; `taken` for the two already fed out, whose draws are taken all the
 * same), each with the reach a jittered bale can have; the bale dropped at its foot (no collider), the round bales and the bale spike (each its
 * collider). The loose straw lies flat on the hardcore and is not listed.
 */
export function stackyardPlaces(k: YardSpots): {
  stack: KitThing; slots: Array<{ layer: number; row: number; i: number; taken: boolean; x: number; z: number }>; bales: KitThing[];
  dropped: KitThing & { tip: number }; round: KitThing[]; spike: KitThing;
} {
  const own = { owner: 'farmstead' };
  const { x, z } = k.stack;
  const taken = new Set(['3,0,2', '3,1,0']); // layer, row, along: the bales already fed out
  const slots = [];
  for (let layer = 0; layer < 4; layer++) {
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 3; i++) slots.push({ layer, row, i, taken: taken.has(`${layer},${row},${i}`), x: x + i * 0.8 + (layer % 2 ? 0.4 : 0) - 0.4, z: z + row * 0.47 + layer * 0.025 });
    }
  }
  const B = SQUARE_BALE;
  const [bx, bz] = turnedReach(B.l / 2, B.twine / 2, B.turn);
  const bales = slots.filter((p) => !p.taken).map((p) => thing('prop', 'a square bale in the stackyard\'s stack', p.x, p.z, bx + B.shift, bz + B.shift, 0, false, own));
  const tip = 0.12; // tipped on its edge, so it reaches a little further across
  return {
    // Under the Dutch barn's open west bay on purpose (layout.ts `FARMSTEAD_PLAN.yardKit.stack`), which the building rule doesn't yet allow (#2112).
    stack: thing('prop', 'the stackyard\'s stack of square bales', x + 0.6, z + 0.215, 1.4, 0.42, 0, true, own),
    slots,
    bales,
    dropped: { ...thing('prop', 'the square bale dropped at the stack\'s foot', x + 0.3, z - 0.75, B.l / 2 * Math.cos(tip) + B.h / 2 * Math.sin(tip), B.twine / 2, 0.55, false, own), tip },
    round: k.round.map((r) => thing('prop', 'a round bale in the stackyard', r.x, r.z, 0.6, 0.6, 0, true, own)),
    spike: thing('prop', 'the spare bale spike on its stand', k.spike.x, k.spike.z, 0.86, 0.38, 0, true, own), // the spike east along x, its stand's skids west (#1420)
  };
}

// The floodlight pole ---------------------------------------------------------------------------------------------------------------------------------------------------

/** Where the pole stands: behind the two fuel tanks (the side their labels face away from), halfway between them along their length. */
export function poleSpot(layout: { fuelTank: Spot; dieselBowser: Spot }): { x: number, z: number } {
  const a = layout.fuelTank;
  const b = layout.dieselBowser;
  return { x: (a.x + b.x) / 2, z: Math.min(a.z, b.z) - 2.6 };
}

/** The floodlight pole behind the tanks (yardLights.ts): its spot, its collider's half-width, and what stands, the concrete collar round its foot. */
export function yardLightPole(layout: { fuelTank: Spot; dieselBowser: Spot }): Spot & { collider: number; collar: number } {
  return { ...poleSpot(layout), collider: 0.14, collar: 0.32 };
}

// For the placement list --------------------------------------------------------------------------------------------------------------------------------------------------

/** What of the layout `farmsteadKitThings` reads: the farmstead's garden, yard and kept-clear rectangles, and the tanks the pole stands behind. */
export interface FarmsteadKitLayout {
  farmstead?: { garden?: Parameters<typeof gardenSides>[0] | null; yard?: YardSpots | null; keptClear?: readonly Rect[] | null } | null;
  fuelTank?: Spot | null;
  dieselBowser?: Spot | null;
}

/** Everything the five builders stand, by builder, as the placement list takes it (farmPlacement.ts `farmPlacements`). */
export function farmsteadKitThings(layout: FarmsteadKitLayout): Record<string, KitThing[]> {
  const out: Record<string, KitThing[]> = Object.fromEntries(['buildGardenWall', 'buildYardGates', 'buildYardFurniture', 'buildStackyardKit', 'buildYardLights'].map((n) => [n, []]));
  const garden = layout.farmstead?.garden;
  if (garden) {
    for (const p of piecesAlong(gardenSides(garden), DRYSTONE.piece)) out.buildGardenWall.push(thing('wall', 'the garden\'s wall', p.mx, p.mz, p.length / 2, DRYSTONE.thickness / 2, p.yaw, true)); // its collider
  }
  const k = layout.farmstead?.yard;
  if (!k) return out;
  for (const e of yardExits(k.gates)) {
    out.buildYardGates.push(thing('gate', 'a post of the yard\'s gate', e.x, e.z, YARD_POST.cap / 2, YARD_POST.cap / 2, 0, true, { gate: true }));
    const L = e.leaf;
    out.buildYardGates.push(thing('gate', 'a leaf of the yard\'s gate, tied back open', L.x + Math.cos(L.yaw) * L.length / 2, L.z - Math.sin(L.yaw) * L.length / 2, L.length / 2, 0.05, L.yaw, false, { gate: true }));
  }
  const f = yardFurniturePlaces(k, layout.farmstead?.keptClear ?? []);
  out.buildYardFurniture.push(...f.gear, f.pallets, f.tyres, f.leaning, f.gully, ...f.weeds);
  const s = stackyardPlaces(k);
  out.buildStackyardKit.push(s.stack, ...s.bales, s.dropped, ...s.round, s.spike);
  if (layout.fuelTank && layout.dieselBowser) {
    const p = yardLightPole({ fuelTank: layout.fuelTank, dieselBowser: layout.dieselBowser });
    out.buildYardLights.push(thing('prop', 'the floodlight pole behind the tanks', p.x, p.z, p.collar, p.collar, 0, true, { owner: 'farmstead', round: true })); // its concrete collar, the widest of it
  }
  return out;
}
