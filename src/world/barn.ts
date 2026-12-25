// The barn as a place: where its walls and doorway are, whether you (or a quad, or a drop of rain) are under its roof,
// and how it sounds and keeps an engine from there. Pure logic, no Three.js; barnBuild.ts draws it.
//
// It is one box under one roof, its big doors (always open) in the +x wall of its own frame (barnWide.ts draws it, its ridge along that wall).
//
// The barn can stand turned a quarter (`layout.barn.yaw`, #682): `barnShape` and everything that draws or hangs on the barn is in the barn's own
// frame, the one it has at yaw 0 about its anchor, and `barnFrame` turns a point of it into the world's and back. What answers for the world (is
// this point inside, where the walls are, how level the ground is) takes a world point and does that itself. `layout.barnLocal` holds the barn's
// own things (the bench, the bays, the desk) as they are in that frame, for the code that works along the barn's axes.

export const DEFAULT_BARN_PARAMS = {
  reverbWet: 0.55, // how much of a sound's echo off the tin and brick comes back (0..1) when you and it are both inside
  reverbWetOutside: 0.2, // the same when only one of you is inside: heard through the doorway
  boomDb: 6, // dB of bass added to an engine you can hear from inside
  rainTin: 3, // how much louder rain is, and how much more it clatters, when you are under the tin roof
  rainSpeak: 0.35, // how much rain you can still hear from just outside the door, as a fraction of the way in
  doorFade: 1.5, // metres either side of the threshold over which indoors fades in
  lampShadowShare: 0.5, // the share of the lamps' light the two shadow-casting spotlights give under them; the point lights give the rest, and all the roof's (#465)
  lampShadowReach: 40, // metres from the barn within which the lit lamps' shadows are redrawn each frame; further off they are left as they were (#465)
};

export const BARN_PARAM_RANGES = {
  reverbWet: [0, 1.5, 0.01],
  reverbWetOutside: [0, 1.5, 0.01],
  boomDb: [0, 18, 0.5],
  rainTin: [1, 8, 0.1],
  rainSpeak: [0, 1, 0.01],
  doorFade: [0.1, 6, 0.1],
  lampShadowShare: [0, 1, 0.05],
  lampShadowReach: [0, 150, 1],
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number): number => t * t * (3 - 2 * t);

const COS = [1, 0, -1, 0];
const SIN = [0, 1, 0, -1];

type Spot = { x: number, z: number };
type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** The barn as the layout has it (`layout.barn`): its anchor, its yaw, its size and its doors. */
export interface BarnData {
  x: number;
  z: number;
  yaw?: number;
  halfX: number;
  halfZ: number;
  wall: number;
  wallHeight: number;
  ridge: number;
  door: { halfWidth: number, height: number };
}

/** Where something hangs on one of the barn's inside walls (barnPlan.ts), in the barn's own frame, `y` up from its floor. */
export interface WallSpot { x: number, z: number, y: number }

/** What the barn's questions read of the layout. A layout without a barn is a TypeError, as reading it always was. */
export interface BarnLayout { barn?: BarnData | null }

/** Whether `v` is the layout's barn (the farm's comes from its plan's anchors, barnPlan.ts, untyped by key, so it is checked where it is read). */
export const isBarnData = (v: unknown): v is BarnData =>
  typeof v === 'object' && v !== null && 'x' in v && 'z' in v && 'halfX' in v && 'halfZ' in v && 'door' in v && typeof v.x === 'number' && typeof v.z === 'number' && typeof v.door === 'object';

/** Whether `layout` has a barn the barn's questions can read, or none at all. */
export const isBarnLayout = (layout: object): layout is BarnLayout => !('barn' in layout) || layout.barn === null || layout.barn === undefined || isBarnData(layout.barn);

/** The layout's barn, or a TypeError naming it where there is none. */
function barnOf<B>(layout: { barn?: B | null }): B {
  const b = layout.barn;
  if (b === null || b === undefined) throw new TypeError('the layout has no barn');
  return b;
}

/** How the barn stands in the world: see `barnFrame`. */
export interface BarnFrame {
  x: number;
  z: number;
  yaw: number;
  q: number;
  turned: boolean;
  toWorld(x: number, z: number): Spot;
  toLocal(x: number, z: number): Spot;
  vecToWorld(dx: number, dz: number): Spot;
  yawToWorld(y: number): number;
  headingToWorld(h: number): number;
}

/**
 * How the barn stands in the world: its anchor `x`, `z`, its `yaw` (a quarter turn, 0 to 3 of them in `q`) and the two ways across.
 * `toWorld` takes a point in the barn's own frame (where it is at yaw 0 about its anchor) to the world's, `toLocal` the other way, and `yawToWorld`
 * a facing. Turned the way `layoutAnchors.js` turns an offset, which is the way Three.js turns an object about y.
 */
export function barnFrame(layout: { barn?: Pick<BarnData, 'x' | 'z' | 'yaw'> | null }): BarnFrame {
  const b = barnOf(layout);
  const yaw = b.yaw ?? 0;
  const q = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
  const c = COS[q];
  const s = SIN[q];
  return {
    x: b.x,
    z: b.z,
    yaw,
    q,
    turned: q !== 0,
    toWorld: (x: number, z: number): Spot => ({ x: b.x + (x - b.x) * c + (z - b.z) * s, z: b.z - (x - b.x) * s + (z - b.z) * c }),
    toLocal: (x: number, z: number): Spot => ({ x: b.x + (x - b.x) * c - (z - b.z) * s, z: b.z + (x - b.x) * s + (z - b.z) * c }),
    /** A step (dx, dz) along the barn's own axes as a step in the world's. */
    vecToWorld: (dx: number, dz: number): Spot => ({ x: dx * c + dz * s, z: -dx * s + dz * c }),
    yawToWorld: (y: number): number => y + yaw,
    /** The heading (a wind's, a facing: 0 towards +z, a quarter turn east) a heading in the barn's own frame is in the world. */
    headingToWorld: (h: number): number => h + yaw,
  };
}

/**
 * Puts `object` at the barn-frame point (lx, lz), `y` up, turned with the barn: for what hangs on a wall or stands in the barn, built facing the
 * way it would at yaw 0 (its own rotation about y, if it has one, is kept and turned with it). Set once, before anything else turns it.
 */
export function placeInBarn<O extends { position: { set(x: number, y: number, z: number): unknown }, rotation: { y: number } }>(
  layout: { barn?: Pick<BarnData, 'x' | 'z' | 'yaw'> | null }, object: O, lx: number, y: number, lz: number,
): O {
  const f = barnFrame(layout);
  const p = f.toWorld(lx, lz);
  object.position.set(p.x, y, p.z);
  object.rotation.y += f.yaw;
  return object;
}

/** What each of `count` lamps in the barn gives, so that all of them together give what two bulbs of `each` did (the new barn hangs three lights, today's two). */
export const barnLampShare = (each: number, count: number): number => (each * 2) / Math.max(1, count);

/**
 * Whether the barn lamps' shadow maps are redrawn this frame (#465): only with the lamps lit and you within `lampShadowReach` of the barn. Unlit the
 * lamp gives no light, so its shadows can't show; from further off what moves inside can't be told, and the last ones drawn stand.
 */
export const lampShadowLive = (lit: unknown, distance: number, params: Pick<BarnParams, 'lampShadowReach'> = DEFAULT_BARN_PARAMS): boolean => Boolean(lit) && distance <= params.lampShadowReach;

export type BarnParams = typeof DEFAULT_BARN_PARAMS;

/**
 * Lights the barn: each of its point `lamps` gets `level` less the shadow lamps' share (`lampShadowShare`), and each of its shadow lamps (`barn.shadowLamps`)
 * that share, so under them the floor is as bright as the points alone made it. The shadow lamps redraw their shadows only while `lampShadowLive` says so,
 * you `distance` m off.
 */
export function lightBarn(
  barn: { shadowLamps?: Array<{ intensity: number, shadow: { autoUpdate: boolean } }> | null }, lamps: Iterable<{ intensity: number }>, level: number, distance: number,
  params: Pick<BarnParams, 'lampShadowShare' | 'lampShadowReach'> = DEFAULT_BARN_PARAMS,
): void {
  const spots = barn.shadowLamps ?? [];
  const share = spots.length ? params.lampShadowShare : 0;
  for (const l of lamps) l.intensity = level * (1 - share);
  const live = lampShadowLive(level > 0, distance, params);
  for (const l of spots) {
    l.intensity = level * share;
    l.shadow.autoUpdate = live;
  }
}

/** The seats on the bales inside the barn, as the girls' rest spots (npc/places.ts): each sat on facing `yaw`, out of the rain. */
export const barnBaleSeats = <S>(layout: { barnBaleSpots?: Array<readonly number[]> | null, baleSeat?: S }): Array<{
  id: string, kind: string, x: number, z: number, yaw: number, seat: S | undefined, surface: string,
}> => (layout.barnBaleSpots ?? []).map(([x, z, yaw], i) => ({ id: `barnBale${i}`, kind: 'shelter', x, z, yaw, seat: layout.baleSeat, surface: 'roundBale' }));

/** m: how far in front of the workbench you stand to work at it, as `tp me to bench` stands you. */
export const BENCH_STAND = 1.4;

/**
 * Where you stand at the workbench (#2227): `BENCH_STAND` in front of it and `along` metres along it from its middle (towards its vice end),
 * whichever way the barn is turned. Null with no barn or bench.
 */
export function benchStand(
  layout: { barn?: Pick<BarnData, 'x' | 'z' | 'yaw'> | null, bench?: Spot | null, barnLocal?: { bench?: Spot | null } | null },
  along = 0,
): Spot | null {
  const b = (layout.barnLocal ?? layout).bench;
  return b && layout.barn ? barnFrame(layout).toWorld(b.x + along, b.z + BENCH_STAND) : null;
}

/** The barn's own things (`bench`, `bay`, `desk`...) in the barn's frame: `layout.barnLocal`, or the layout itself when the barn is not turned. */
// Typed as the layout it is given: the barn's own things are the same names in the same shape, only turned.
export const barnLocal = <L extends object>(layout: L & { barnLocal?: Omit<L, 'barnLocal'> | null }): Omit<L, 'barnLocal'> => layout.barnLocal ?? layout;

/** The layout with the barn's own things laid over it (`{ ...layout, ...layout.barnLocal }`), for `barnShape` in the barn's own frame; a TypeError if its barn is not one. */
export function barnInOwnFrame(layout: object): BarnLayout {
  const local = 'barnLocal' in layout && typeof layout.barnLocal === 'object' ? layout.barnLocal : null;
  const both = { ...layout, ...local };
  if (!isBarnLayout(both)) throw new TypeError('the barn in its own frame is not a barn');
  return both;
}

/** The barn's outline, rooms and doorway: see `barnShape`. */
export interface BarnShape {
  x: number;
  z: number;
  outer: Rect;
  inner: Rect;
  wall: number;
  wallHeight: number;
  ridge: number;
  door: { x: number, minZ: number, maxZ: number, height: number };
}

/** The outside and inside rectangles, the doorway and the heights, from the layout's `barn`. */
export function barnShape(layout: BarnLayout): BarnShape {
  const b = barnOf(layout);
  const inner = { minX: b.x - b.halfX + b.wall, maxX: b.x + b.halfX - b.wall, minZ: b.z - b.halfZ + b.wall, maxZ: b.z + b.halfZ - b.wall };
  const outer = { minX: b.x - b.halfX, maxX: b.x + b.halfX, minZ: b.z - b.halfZ, maxZ: b.z + b.halfZ };
  return {
    x: b.x,
    z: b.z,
    outer,
    inner,
    wall: b.wall,
    wallHeight: b.wallHeight,
    ridge: b.ridge,
    // The doorway is in the +x wall, centred on the barn's z.
    door: { x: b.x + b.halfX, minZ: b.z - b.door.halfWidth, maxZ: b.z + b.door.halfWidth, height: b.door.height },
  };
}

/**
 * The barn as a building she walks round (npc/detour.ts), in the world: the box round its walls with its doorway, `out` being the way out of it, in a
 * list as detour.js takes one for each building. A quarter turn keeps a box a box, so it is on the world's own axes.
 */
export function detourBoxes(layout: BarnLayout): Array<Rect & { door: Spot & { halfWidth: number, out: Spot } }> {
  const s = barnShape(layout);
  const f = barnFrame(layout);
  const out = f.vecToWorld(1, 0);
  const box = (o: Rect, doorX: number, doorZ: number, halfWidth: number): Rect & { door: Spot & { halfWidth: number, out: Spot } } => {
    const a = f.toWorld(o.minX, o.minZ);
    const c = f.toWorld(o.maxX, o.maxZ);
    return { minX: Math.min(a.x, c.x), maxX: Math.max(a.x, c.x), minZ: Math.min(a.z, c.z), maxZ: Math.max(a.z, c.z), door: { ...f.toWorld(doorX, doorZ), halfWidth, out } };
  };
  return [box(s.outer, s.door.x, s.z, s.door.maxZ - s.z)];
}

/** The doorways in the +x wall: the one pair of doors, as a list for what walks along that wall (localWallBoxes). */
export function barnDoors(layout: BarnLayout): Array<BarnShape['door']> {
  return [barnShape(layout).door];
}

/** Whether the world point (x, z) is inside the walls, `margin` metres in from their outsides (the cat's and the dog's idea of the barn). */
export function inBarnWalls(layout: BarnLayout, wx: number, wz: number, margin = 0.5): boolean {
  const b = barnOf(layout);
  const { x, z } = barnFrame(layout).toLocal(wx, wz);
  return Math.abs(x - b.x) < b.halfX - margin && Math.abs(z - b.z) < b.halfZ - margin;
}

/** Whether the world point (x, z) is in the doorway, a little inside and a little out of it. */
export function inDoorway(layout: BarnLayout, wx: number, wz: number, reach = 0.6): boolean {
  const b = barnOf(layout);
  const { x, z } = barnFrame(layout).toLocal(wx, wz);
  return Math.abs(z - b.z) < b.door.halfWidth - 0.4 && x > b.x + b.halfX - reach && x < b.x + b.halfX + reach;
}

/**
 * The world point `out` metres out of the doors (negative: inside), `side` metres along the door wall from its middle (positive: towards the
 * barn's own +z). `facing` is the heading to look out of the door, in the world.
 */
export function outsideDoor(layout: BarnLayout, out: number, side = 0): Spot & { facing: number } {
  const b = barnOf(layout);
  const f = barnFrame(layout);
  return { ...f.toWorld(b.x + b.halfX + out, b.z + side), facing: f.headingToWorld(Math.PI / 2) };
}

/** Whether the world point (x, z) is inside the walls, `margin` metres in from them (negative: that far outside). */
export function insideBarn(layout: BarnLayout, wx: number, wz: number, margin = 0): boolean {
  const inner = barnShape(layout).inner;
  const { x, z } = barnFrame(layout).toLocal(wx, wz);
  return x > inner.minX + margin && x < inner.maxX - margin && z > inner.minZ + margin && z < inner.maxZ - margin;
}

/** Whether the world point (x, z) is under the roof, which overhangs the walls a little. */
export function underRoof(layout: BarnLayout, wx: number, wz: number): boolean {
  const outer = barnShape(layout).outer;
  const { x, z } = barnFrame(layout).toLocal(wx, wz);
  return x > outer.minX - 0.3 && x < outer.maxX + 0.3 && z > outer.minZ - 0.3 && z < outer.maxZ + 0.3;
}

/**
 * How far indoors you are, 0 to 1, for lighting and for hearing the rain on the roof: 0 outside, rising across the threshold
 * over `doorFade` metres, 1 once you're properly in.
 */
export function indoorLevel(layout: BarnLayout, wx: number, wz: number, p: Pick<BarnParams, 'doorFade'> = DEFAULT_BARN_PARAMS): number {
  const { inner, door } = barnShape(layout);
  const { x, z } = barnFrame(layout).toLocal(wx, wz);
  if (z <= inner.minZ || z >= inner.maxZ || x <= inner.minX) return 0;
  // Depth from the open end: positive inside, negative out in the yard (only through the doorway does the yard see in).
  const depth = door.x - x;
  const fade = Math.max(0.05, p.doorFade);
  if (depth < 0) return 0;
  const side = Math.min(z - inner.minZ, inner.maxZ - z);
  return smooth(clamp01(depth / fade)) * smooth(clamp01(side / 0.6));
}

/** Echo level for a sound from `sourceIn` heard by a listener who is `listenerIn` (booleans). */
export function reverbSend(listenerIn: unknown, sourceIn: unknown, p: Pick<BarnParams, 'reverbWet' | 'reverbWetOutside'> = DEFAULT_BARN_PARAMS): number {
  if (listenerIn && sourceIn) return p.reverbWet;
  if (listenerIn || sourceIn) return p.reverbWetOutside;
  return 0;
}

/** Bass boost in dB for an engine heard from inside the barn (whether or not it's inside too). */
export function boomFor(listenerIn: unknown, sourceIn: unknown, p: Pick<BarnParams, 'boomDb'> = DEFAULT_BARN_PARAMS): number {
  if (listenerIn && sourceIn) return p.boomDb;
  if (listenerIn) return p.boomDb * 0.4;
  return 0;
}

/** The rain level to play: louder and clattier under the tin roof. Returns { level, tin } with tin 0..1 the share of drumming. */
export function rainHeard(rain: number, indoor: number, p: Pick<BarnParams, 'rainTin'> = DEFAULT_BARN_PARAMS): { level: number, tin: number } {
  const r = clamp01(rain);
  const tin = r > 0 ? clamp01(indoor) : 0;
  return { level: Math.min(1.5, r * (1 + (p.rainTin - 1) * 0.35 * tin)), tin };
}

/**
 * The solid wall boxes as { id, x, z, hx, hz } (centres and half-sizes in the ground plane of the world, full wall height): the back, side and far
 * walls and the door wall in pieces either side of the doorway. Named for the barn's own frame (west, north, south and the east wall's two
 * pieces), whichever way it stands.
 */
/** A solid wall of the barn: its name, its middle and its half-sizes on the ground. */
export interface WallBox { id: string; x: number; z: number; hx: number; hz: number }

export function wallBoxes(layout: BarnLayout): WallBox[] {
  const frame = barnFrame(layout);
  return localWallBoxes(layout).map((b) => {
    const p = frame.toWorld(b.x, b.z);
    return frame.q % 2 ? { id: b.id, x: p.x, z: p.z, hx: b.hz, hz: b.hx } : { ...b, x: p.x, z: p.z };
  });
}

/** `wallBoxes` in the barn's own frame. */
export function localWallBoxes(layout: BarnLayout): WallBox[] {
  const { outer, wall, door } = barnShape(layout);
  const cx = (outer.minX + outer.maxX) / 2;
  const cz = (outer.minZ + outer.maxZ) / 2;
  const hx = (outer.maxX - outer.minX) / 2;
  const hz = (outer.maxZ - outer.minZ) / 2;
  const w = wall / 2;
  const boxes: WallBox[] = [
    { id: 'west', x: outer.minX + w, z: cz, hx: w, hz },
    { id: 'north', x: cx, z: outer.minZ + w, hx, hz: w },
    { id: 'south', x: cx, z: outer.maxZ - w, hx, hz: w },
  ];
  // The east wall in two pieces, either side of the doorway.
  for (const [id, z0, z1] of [['eastNorth', outer.minZ, door.minZ], ['eastSouth', door.maxZ, outer.maxZ]] as const) {
    boxes.push({ id, x: outer.maxX - w, z: (z0 + z1) / 2, hx: w, hz: (z1 - z0) / 2 });
  }
  return boxes;
}

/** Weight (0..1) at a world point to flatten the ground to the barn's floor: 1 under the building, easing off over `reach` metres outside it. */
export function floorBlend(layout: BarnLayout, wx: number, wz: number, reach = 2.5): number {
  const outer = barnShape(layout).outer;
  const { x, z } = barnFrame(layout).toLocal(wx, wz);
  const dx = Math.max(outer.minX - x, 0, x - outer.maxX);
  const dz = Math.max(outer.minZ - z, 0, z - outer.maxZ);
  return 1 - smooth(clamp01(Math.hypot(dx, dz) / reach));
}

/**
 * How a switched-off engine's temperature moves in a step: it cools toward the open air (`openFloor`, 0 if not given), or, in the barn, only down to
 * `warmFloor` and `coolFactor` times slower (the engine's `barnWarmC` above the air and `barnCoolFactor`), so a quad left under cover starts better on a
 * cold morning. It never warms up by itself.
 */
export function offTemperature(temperature: number, h: number, coolDownSeconds: number, sheltered: unknown, p: { warmFloor: number, openFloor?: number, coolFactor: number }): number {
  const floor = sheltered ? p.warmFloor : (p.openFloor ?? 0); // (the air's own temperature, when it's in degrees)
  if (temperature <= floor) return temperature;
  const tau = Math.max(1, coolDownSeconds) * (sheltered ? p.coolFactor : 1);
  return temperature + ((floor - temperature) * h) / tau;
}
