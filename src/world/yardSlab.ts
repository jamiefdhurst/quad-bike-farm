// The farmstead's concrete slab as laid (#1404): a flat shelf in the land, one plane with a gentle fall along the drain to its gully, and grass
// banks easing it back into the land beyond its edges. The slab is plan (425 to 615, 317 to 415), 190 by 98 m, on land that falls about 10 m from
// west to east across it, so the flat yard is cut about 5 m into the land on its west side and stands on about 6 m of fill on its east, and the land
// beyond keeps falling (about 1 in 12) away from it. So each bank has a set steepness, rounded at its crest and toe, and meets the land where it
// can, rather than a set width, which would be steep where the yard stands highest. Pure: no Three.js.

type Rect = { minX: number, maxX: number, minZ: number, maxZ: number };

/** The slab's fall along the drain to its gully: 1 in 80, as a yard is laid so its water runs off without its being seen to slope. */
export const SLAB_FALL = 1 / 80;
/** The banks' steepest, rise over run: 1 in 5, a grass bank a quad drives up and a tractor mows across. Gentler banks reach further than the land
 * lets them: it falls about 1 in 12 away from the yard, so a 1 in 8 bank would run 130 m out where the yard stands 6 m over it, and a 1 in 6 one
 * reaches the wood's gate, the hill's fittings and a quad's spot past the track's far bend, which stand where they stood. */
export const BANK = 1 / 5;
/** The drive's steepest down its bank to the yard, rise over run: 1 in 8, gentler than the bank so a loaded trailer comes up it in a low gear. It
 * runs on down the drive on a bank of fill of its own until it meets the land, about 90 m from the yard's edge, with 1 in 5 sides. */
export const DRIVE_RAMP = 1 / 8;
/** m either side of the drive's tarmac laid level with it before its sides fall away. */
const DRIVE_VERGE = 1;
/** m over which the drive's sides are rounded from that verge, so their edge is no kerb. */
const DRIVE_CREST = 2;
/** The drive's sides, rise over run across it: with the ramp's fall along it, their face is no steeper than `BANK` either. */
const DRIVE_SIDE = Math.sqrt(BANK * BANK - DRIVE_RAMP * DRIVE_RAMP);
/** m over which a bank's crest is rounded from the flat of the slab, so its edge is no kerb. */
export const CREST = 8;
/** m of height over which a bank's toe is rounded into the land. */
const TOE = 0.8;
/** m either side of the slab's edge over which its surface goes from concrete to whatever is beyond: a hand's width, as the roads' edge is. */
const EDGE = 0.05;

/** m (x, z) is inside the rectangle's nearest edge: negative outside it. */
const inside = (r: Rect, x: number, z: number): number => Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);

/** m from (x, z) out to the rectangle, 0 on or in it: round at the corners, so the banks turn them as one slope. */
export const outsideSlab = (r: Rect, x: number, z: number): number =>
  Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));

/** 0..1 how far (x, z) is over the crest of the slab's bank: 0 on the slab, 1 once the bank is at its steepest. */
export function slabCrest(r: Rect, x: number, z: number): number {
  const t = Math.min(1, outsideSlab(r, x, z) / CREST);
  return t * t * (3 - 2 * t);
}

/** 0..1 how much of (x, z) is the slab's concrete, with a soft edge a hand's width across; 0 on a layout with no slab. */
export function slabAt(r: Rect | null | undefined, x: number, z: number): number {
  if (!r) return 0;
  const d = inside(r, x, z);
  return d >= EDGE ? 1 : d <= -EDGE ? 0 : (d + EDGE) / (2 * EDGE);
}

/** The slab's plane, and the ground as laid round it: `laid(x, z, h)` is the ground at (x, z) that was `h` before the yard was laid. */
export interface SlabPlane {
  rect: Rect;
  at(x: number, z: number): number;
  /** `bank`: the steepest the ground falls or rises from the slab, `BANK` unless a drive's ramp asks for gentler. */
  laid(x: number, z: number, h: number, bank?: number): number;
  /** m the plane rises a metre east (x) and south (z), up the drain from its gully. */
  fall: { x: number, z: number };
}

/** `v` held within ±`c`, rounded over `t` either side of the limit so the bank's toe has no kink. */
function softClamp(v: number, c: number, t: number): number {
  const a = Math.abs(v);
  const r = Math.min(t, c);
  if (a <= c - r) return v;
  if (a >= c + r) return Math.sign(v) * c;
  const over = a - (c - r);
  return Math.sign(v) * (a - over * over / (4 * r));
}

/**
 * The slab laid flat through `level` at `through` (the barn's floor at the yard's anchor, so its doors open onto it), falling `SLAB_FALL` along
 * `drain` from its head (`z0`) to its gully (`z1`) and level past the gully, which is its lowest point (#2195). Beyond its edges the ground is held within a bank of `BANK` of the plane, so the land comes up
 * or down to meet it.
 */
export function slabPlane(rect: Rect, through: { x: number, z: number }, level: number, drain: { x: number, z0: number, z1: number }): SlabPlane {
  const fall = { x: 0, z: Math.sign(drain.z0 - drain.z1) * SLAB_FALL };
  /** How far down the drain's line z is: itself as far as the gully, and the gully's from there on. */
  const falling = (z: number): number => (drain.z0 >= drain.z1 ? Math.max(z, drain.z1) : Math.min(z, drain.z1));
  const at = (x: number, z: number): number => level + fall.x * (x - through.x) + fall.z * (falling(z) - falling(through.z));
  const laid = (x: number, z: number, h: number, bank = BANK): number => {
    const d = outsideSlab(rect, x, z);
    const p = at(x, z);
    if (d <= 0) return p;
    const run = d < CREST ? d * d / (2 * CREST) : d - CREST / 2; // the bank's run, rounded at its crest
    const c = bank * run;
    if (Math.abs(h - p) <= c - Math.min(TOE, c)) return h; // the land beyond the bank's toe, as it lay
    return p + softClamp(h - p, c, TOE);
  };
  return { rect, at, laid, fall };
}

/**
 * The ground `across` m from a drive's middle, where `h` is the ground as the slab's banks left it, `base` that ground on the middle and `level`
 * the drive's ramp there. On the tarmac and its verge it is the ramp; beyond, it falls from it at `DRIVE_SIDE`, rounded at the crest and the toe, until
 * it meets the ground. It is never raised more than the ramp stands over `base`, so the fill fades out where the ramp meets the land.
 */
export function onDriveFill(level: number, base: number, h: number, across: number, halfWidth: number): number {
  const raise = level - base;
  if (raise <= 0) return h;
  const s = Math.max(0, across - halfWidth - DRIVE_VERGE);
  const run = s < DRIVE_CREST ? s * s / (2 * DRIVE_CREST) : s - DRIVE_CREST / 2;
  const g = level - DRIVE_SIDE * run - h; // how far the side's face stands over the ground
  const lift = g >= TOE ? g : g <= -TOE ? 0 : (g + TOE) * (g + TOE) / (4 * TOE);
  return h + Math.min(lift, raise);
}
