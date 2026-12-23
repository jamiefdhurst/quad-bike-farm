// A climb's course on the ground (#1229), pure: its gates from the layout's points, and where the cone or flag at each side of a gate stands. The hill
// climb's cones and the pit climb's flags (startLine.ts) stand here, and the placement list reads the same (farmPlacement.ts). The climb's rules are
// npc/hillClimb.ts, which takes its gates from here.

/** A gate of cones: where its middle is, the way through it (tx, tz, a unit vector) and half its width. */
export interface Gate { x: number, z: number, tx: number, tz: number, half: number }

/** A course of cones as the layout gives it: its points in order and half a gate's width. */
export interface ClimbCourse { points: [number, number][], gateHalf: number }

/** The cones' gates from the course's points: each faces along the course towards the next point (the last as the one before it). */
export function climbGates(climb: { points: ReadonlyArray<readonly number[]>, gateHalf: number }): Gate[] {
  const pts = climb.points;
  return pts.map(([x = NaN, z = NaN], i) => {
    const [nx = NaN, nz = NaN] = pts[Math.min(i + 1, pts.length - 1)] ?? [];
    const [px = NaN, pz = NaN] = pts[i === pts.length - 1 ? i - 1 : i] ?? [];
    const dx = i === pts.length - 1 ? x - px : nx - x;
    const dz = i === pts.length - 1 ? z - pz : nz - z;
    const len = Math.hypot(dx, dz) || 1;
    return { x, z, tx: dx / len, tz: dz / len, half: climb.gateHalf };
  });
}

/** m: how far a climb's marker reaches from its middle: a hill climb cone's base at the end gates' size (startLine.ts, 0.17 m half-side by 2.2, to its corner), a flag's collar. */
export const MARKER_REACH = { cone: 0.17 * 2.2 * Math.SQRT2, flag: 0.1 };

/** Where the marker (a cone or a flag) at `side` (-1 or 1) of gate `g` stands: half a metre out from the gate's edge, across the way through. */
export function climbMarker(g: Gate, side: number): { x: number, z: number } {
  return { x: g.x - g.tz * (g.half + 0.5) * side, z: g.z + g.tx * (g.half + 0.5) * side };
}
