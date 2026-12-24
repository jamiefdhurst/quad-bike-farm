// The inspection pit as a hole you can fall into (#329): where its opening, steps and floor are, how far down the ground is at any point over
// it, the boxes that make it solid for Rapier, and the heightfield lowered under it so those boxes are what a wheel or a foot meets. Pure: no
// Three.js and no Rapier, so the drawn pit (shedModels.ts), the colliders (pitBody.ts), the player, the girls and the tests all read one shape.

export const PIT_DEPTH = 1.4; // from the floor to the floor of the pit
export const PIT_STEPS = 4; // concrete steps down at the +x end, each a fifth of the way
export const PIT_TREAD = 0.28; // how deep each tread is
export const PIT_KERB = 0.09; // the angle iron round the opening, standing 3.5 cm proud of the floor
export const PIT_RISE = PIT_DEPTH / (PIT_STEPS + 1);
/**
 * The cover's drum (#1423), hung in the -x end of the opening under the floor so nothing parked over the pit meets it: its axis `inset` in from
 * the end wall and `y` below the floor, and `r` the slats wound on it. `slats` is the slats' half width across the pit, resting on a steel ledge
 * `ledge` wide down each side of the opening.
 */
export const PIT_DRUM = { inset: 0.15, y: -0.125, r: 0.105, slats: 0.405, ledge: 0.062 };
const HOUSING_PAST_DRUM = 0.09; // the housing's lid runs this far on past the drum's axis, to a slot before the cover's flat starts
const HOUSING_HY = 0.05; // half the housing lid's collider's height, its top the cover's
const SLAB = 0.011; // the barn's slab stands this far above the ground (barnBuild.ts): the drawn pit hangs from it
const RING = 2.6; // how far the floor's boxes reach out from the opening: past every 1 m triangle of the ground that is lowered (LOWER_REACH + a diagonal)
const LOWER_REACH = 1.05; // the ground's grid points this near the opening are lowered, so no triangle of it spans any of the hole
const RING_BELOW = 0.6; // the floor's boxes go this far below the pit's floor, so their inner faces are its walls all the way down

/** The pit's opening: its middle, its half length (along, to the steps) and half width, and how it is turned. */
export interface Pit {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  yaw?: number;
}

/** A point on the ground. */
export interface FlatPoint { x: number; z: number }

/** A solid box for Rapier: its middle, half sizes and how it is turned. */
export interface PitBox { x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number }

/** A wheel's contact with the ground, as the pit reads it. */
export interface WheelContact { contact: boolean; point: { x: number, y: number, z: number } }

/** The physics ground's grid: how many 1 m cells each way, from where. */
export interface HeightGrid { nx: number; nz: number; minX: number; minZ: number }

/** Where (x, z) is in the pit's own frame: +x along it to the steps, z across. The pit is turned by `yaw` as three.js turns a group. */
export function pitLocal(pit: Pit, x: number, z: number): FlatPoint {
  const dx = x - pit.x;
  const dz = z - pit.z;
  const c = Math.cos(pit.yaw ?? 0);
  const s = Math.sin(pit.yaw ?? 0);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** The world point of (lx, lz) in the pit's frame. */
export function pitWorld(pit: Pit, lx: number, lz: number): FlatPoint {
  const c = Math.cos(pit.yaw ?? 0);
  const s = Math.sin(pit.yaw ?? 0);
  return { x: pit.x + lx * c + lz * s, z: pit.z - lx * s + lz * c };
}

/** The length of the opening the cover can span, kerb to kerb. */
export function coverLength(pit: Pick<Pit, 'halfX'>): number {
  return pit.halfX * 2 + PIT_KERB * 2;
}

/**
 * Where the drum housing's chequer-plate lid ends along the pit (#1423): it covers the -x end of the opening from the kerb to here for good,
 * whatever the cover does, so only the opening past it can be open. The drawn lid (shedModels.ts) and its collider (pitBoxes) both read it.
 */
export function housingEnd(pit: Pick<Pit, 'halfX'>): number {
  return -pit.halfX + PIT_DRUM.inset + HOUSING_PAST_DRUM;
}

/** Whether (x, z) is over the part of the opening that can be open, past the housing's lid, `margin` metres larger each way. */
function inOpenPart(pit: Pit, x: number, z: number, margin = 0): boolean {
  return inOpening(pit, x, z, margin) && pitLocal(pit, x, z).x > housingEnd(pit) - margin;
}

/** Whether (x, z) is over the opening, `margin` metres larger each way (negative: in from its edges). */
export function inOpening(pit: Pit, x: number, z: number, margin = 0): boolean {
  const l = pitLocal(pit, x, z);
  return Math.abs(l.x) < pit.halfX + margin && Math.abs(l.z) < pit.halfZ + margin;
}

/** Whether (x, z) is under the cover, which runs from the -x end `covered` metres along, or under the housing's lid, which never opens. */
export function underCover(pit: Pit, x: number, z: number, covered: number): boolean {
  return pitLocal(pit, x, z).x < Math.max(-pit.halfX - PIT_KERB + covered, housingEnd(pit));
}

/** The step (0 the top) whose tread is under local x, or -1 for the floor. */
export function stepAt(pit: Pit, lx: number): number {
  const i = Math.floor((pit.halfX - lx) / PIT_TREAD);
  return i >= 0 && i < PIT_STEPS ? i : -1;
}

/**
 * How far below the floor the ground you stand on is at (x, z): 0 off the opening or under the cover, a tread's height on the steps, the
 * whole depth on the pit's floor. `open` false (no pit bought): 0 everywhere.
 */
export function pitDrop(pit: Pit, x: number, z: number, covered = 0, open = true): number {
  if (!open || !inOpening(pit, x, z) || underCover(pit, x, z, covered)) return 0;
  const i = stepAt(pit, pitLocal(pit, x, z).x);
  return i >= 0 ? -PIT_RISE * (i + 1) : -PIT_DEPTH;
}

/** Whether someone at (x, z) with their feet at `y` is down in the pit: over its open part and below the floor (`floorY`, the ground there). */
export function downInPit(pit: Pit, x: number, z: number, y: number, floorY: number): boolean {
  return inOpenPart(pit, x, z) && y < floorY - PIT_RISE * 1.5;
}

/**
 * Whether a vehicle has gone down into the pit: a wheel touching below the floor over the opening, or its body sunk below the floor near it.
 * `wheels` are its wheels' contacts ({ contact, point }), `at` its body's position.
 */
export function vehicleDown(pit: Pit, floorY: number, wheels: WheelContact[] = [], at: { x: number, y: number, z: number } | null = null): boolean {
  if (wheels.some((w) => w.contact && w.point.y < floorY - 0.1 && inOpenPart(pit, w.point.x, w.point.z, 0.3))) return true;
  return !!at && at.y < floorY - 0.3 && inOpenPart(pit, at.x, at.z, 1);
}

/** Whether someone at (x, z), feet at `y`, stands on the cover where winding it back to `next` metres would open the pit under them. */
export function onCoverToOpen(pit: Pit, x: number, z: number, y: number, floorY: number, covered: number, next: number): boolean {
  return y > floorY - 0.2 && inOpening(pit, x, z, 0.15) && underCover(pit, x, z, covered) && !underCover(pit, x, z, next);
}

/** The open part of the opening on the world's axes, `margin` larger each way, for walking round (npc/detour.ts), or null when the cover is right over. */
export function openBox(pit: Pit, covered: number, margin = 0): { minX: number, maxX: number, minZ: number, maxZ: number } | null {
  const from = -pit.halfX - PIT_KERB + covered;
  if (from >= pit.halfX) return null;
  const lx0 = Math.max(-pit.halfX, from) - margin; // over the housing's lid too: walking round it as well costs a girl nothing
  const lx1 = pit.halfX + margin;
  const lz = pit.halfZ + margin;
  const pts = [pitWorld(pit, lx0, -lz), pitWorld(pit, lx1, -lz), pitWorld(pit, lx1, lz), pitWorld(pit, lx0, lz)];
  return { minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) };
}

/** Where a girl goes to get down in it: the head of the steps on the floor, the foot of them, and a spot on the pit's floor facing back up them. */
export function pitWalk(pit: Pit): { head: FlatPoint, foot: FlatPoint, spot: FlatPoint, facing: number } {
  const head = pitWorld(pit, pit.halfX + 0.55, 0);
  const foot = pitWorld(pit, pit.halfX - PIT_TREAD * PIT_STEPS - 0.25, 0);
  const spot = pitWorld(pit, pit.halfX - PIT_TREAD * PIT_STEPS - 1.1, 0);
  const up = pitWorld(pit, pit.halfX, 0);
  return { head, foot, spot, facing: Math.atan2(up.x - spot.x, up.z - spot.z) };
}

/** A box on the pit's own axes: centre (lx, y, lz) and half sizes, turned to the world with the pit. */
function box(pit: Pit, lx: number, y: number, lz: number, hx: number, hy: number, hz: number): PitBox {
  const at = pitWorld(pit, lx, lz);
  return { x: at.x, y, z: at.z, hx, hy, hz, yaw: pit.yaw ?? 0 };
}

/**
 * The solid boxes of the pit with the floor at `floorY` (the ground's height there, which the barn keeps flat): four round the opening whose
 * tops are the floor and whose inner faces are the walls, the pit's floor, a block for each step, and the drum housing's lid over the -x end
 * of the opening from its kerb (#1423), held whatever the cover does. The ground under them is lowered
 * (`lowerUnderPit`), so these are what is met.
 */
export function pitBoxes(pit: Pit, floorY: number): PitBox[] {
  const D = PIT_DEPTH;
  const { halfX: hx, halfZ: hz } = pit;
  const hy = (D + RING_BELOW) / 2;
  const y = floorY - hy;
  const top = floorY + SLAB;
  const out = [
    box(pit, 0, y, hz + RING / 2, hx + RING, hy, RING / 2),
    box(pit, 0, y, -hz - RING / 2, hx + RING, hy, RING / 2),
    box(pit, hx + RING / 2, y, 0, RING / 2, hy, hz),
    box(pit, -hx - RING / 2, y, 0, RING / 2, hy, hz),
    box(pit, 0, top - D - 0.2, 0, hx, 0.2, hz), // the pit's floor
  ];
  const lid0 = -hx - PIT_KERB;
  const lid1 = housingEnd(pit);
  out.push(box(pit, (lid0 + lid1) / 2, floorY + 0.02 - HOUSING_HY, 0, (lid1 - lid0) / 2, HOUSING_HY, hz + PIT_KERB)); // the housing's lid
  for (let i = 0; i < PIT_STEPS; i++) {
    const t = top - PIT_RISE * (i + 1);
    out.push(box(pit, hx - PIT_TREAD * (i + 0.5), (t + top - D) / 2, 0, PIT_TREAD / 2, (t - (top - D)) / 2, hz));
  }
  return out;
}

/** The cover as a solid plate over the `covered` metres of the opening from the -x end, or null when it is wound right back. */
export function lidBox(pit: Pit, floorY: number, covered: number): PitBox | null {
  const len = Math.min(coverLength(pit), Math.max(0, covered));
  if (len < 0.01) return null;
  return box(pit, -pit.halfX - PIT_KERB + len / 2, floorY + 0.02 - HOUSING_HY, 0, len / 2, HOUSING_HY, pit.halfZ + PIT_KERB);
}

/**
 * The physics ground's heights (Rapier's order, `ix * (nz + 1) + iz` from `minX`, `minZ`) with every grid point near the opening dropped below
 * the pit's floor, so no 1 m triangle of the ground spans any of the hole. A copy: the drawn ground keeps its own.
 */
export function lowerUnderPit(heights: ArrayLike<number>, grid: HeightGrid, pit: Pit, floorY: number): Float32Array {
  const out = Float32Array.from(heights);
  const stride = grid.nz + 1;
  const low = floorY - PIT_DEPTH - 1;
  const r = Math.hypot(pit.halfX, pit.halfZ) + LOWER_REACH + 1;
  for (let ix = Math.max(0, Math.floor(pit.x - r - grid.minX)); ix <= Math.min(grid.nx, Math.ceil(pit.x + r - grid.minX)); ix++) {
    for (let iz = Math.max(0, Math.floor(pit.z - r - grid.minZ)); iz <= Math.min(grid.nz, Math.ceil(pit.z + r - grid.minZ)); iz++) {
      if (inOpening(pit, grid.minX + ix, grid.minZ + iz, LOWER_REACH)) out[ix * stride + iz] = low;
    }
  }
  return out;
}
