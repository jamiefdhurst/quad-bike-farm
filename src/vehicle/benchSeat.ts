/** Marks a bench seat as yours, in a mount's slots where a girl would be (game.js, seatMoveHost.js). */
export const YOU_ABOARD = { you: true };

/** The bench seats you can take beside a girl who is driving the UTV or the Tor or Crag, nearest the door first. */
export const BENCH_SEATS = ['left', 'mid'];

interface XYZ { x: number; y: number; z: number }

/**
 * Which seat you get in: the one by the door if it is free, else the middle (the other girl is by the window). `taken` is a Set or array
 * of seat names with someone in them or on the way. Null when the bench is full.
 */
export function pickBenchSeat(taken: Iterable<string>): string | null {
  const t = new Set(taken);
  return BENCH_SEATS.find((s) => !t.has(s)) ?? null;
}

/** Where you step down: the door side, a little further out each try, then behind it (model frame, x towards the left). */
export function benchDismountSpots(stand: { x: number; z: number }): [number, number][] {
  return [
    [stand.x, stand.z],
    [stand.x + 0.5, stand.z],
    [stand.x, stand.z - 1.1],
    [stand.x, stand.z + 1.1],
  ];
}

/** What `E` says for each seat you can move to from another (#917). A back seat is any of the 200TDi's back bench. */
export function seatMoveLabel(seat: string): string {
  if (seat === 'driver') return 'Move over to the wheel';
  if (seat === 'left') return 'Move to the passenger seat';
  if (seat === 'mid') return 'Move to the middle seat';
  return 'Move into the back';
}

/**
 * The seat you are looking at from your own, or null: of `seats` ({ name, at } with `at` a point on the cushion), the one nearest the
 * middle of your view from `eye` along `dir` (a unit vector), if it is within `maxDeg` degrees and nearer than `range` metres. Your own
 * seat (`yours`) is left out, so looking down at your lap is nothing. Any frame will do, so long as all the points share it.
 */
export function seatLookedAt(
  eye: XYZ, dir: XYZ, seats: Iterable<{ name: string; at: XYZ }>,
  { yours = null, maxDeg = 20, range = 3 }: { yours?: string | null; maxDeg?: number; range?: number } = {},
): string | null {
  let best: string | null = null;
  let bestAngle = maxDeg;
  for (const s of seats) {
    if (s.name === yours) continue;
    const dx = s.at.x - eye.x;
    const dy = s.at.y - eye.y;
    const dz = s.at.z - eye.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-6 || d > range) continue;
    const cos = (dx * dir.x + dy * dir.y + dz * dir.z) / d;
    const angle = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    if (angle < bestAngle) {
      best = s.name;
      bestAngle = angle;
    }
  }
  return best;
}

/**
 * The seat `E` moves you to (#917): the one you are looking at (`lookingAt`, a seat's name, or null or anything else for the door or
 * nothing), if the vehicle has it (`seats`, names), nobody is in it (`taken`, names, a Set or array, with or without yours) and it isn't
 * your own (`yours`). Null otherwise, and `E` gets you out as before.
 */
export function seatYouCanMoveTo(
  { seats, taken = [], lookingAt, yours = null }: { seats: readonly unknown[]; taken?: Iterable<unknown>; lookingAt: unknown; yours?: unknown },
): string | null {
  if (!lookingAt || lookingAt === yours || typeof lookingAt !== 'string' || !seats.includes(lookingAt)) return null;
  return new Set(taken).has(lookingAt) ? null : lookingAt;
}
