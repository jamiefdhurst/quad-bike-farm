// Where the Moor's fittings stand, as numbers (#1228): the ladder stile over the ridge wall, the trig pillar, the cairn, each cattle grid with its kerbs,
// its bridle gate and its signs, and the outcrops and boulders. The builder (moorProps.ts `buildMoorProps`) stands its things on these, and the farm's list
// of placed things (farmPlacement.ts) lists the same, so the placement rules see them. Pure: no Three.js, and no random numbers drawn.

import { sidePoint, hedgeOffset, moorStretch, MOOR_SIDE, BRIDLE_GATE_OFFSET } from './laneHedges.ts';
import { moorSignSpots } from './lanePlaces.ts';
import { gridPlace, type Moor } from './moor.ts';
import type { Road } from './roads.ts';
import type { KitThing } from './yardPlaces.ts';

const box = (kind: string, name: string, x: number, z: number, hx: number, hz: number, turn: number, solid: boolean, extra: Partial<KitThing> = {}): KitThing =>
  ({ kind, name, x, z, hx, hz, turn, solid, ...extra });
const disc = (kind: string, name: string, x: number, z: number, r: number, solid: boolean): KitThing => ({ ...box(kind, name, x, z, r, r, 0, solid), round: true });

/** What of the Moor's layout (layout.js `MOOR_PLAN`) its places read. */
export interface MoorSpots {
  wall: { points: number[][]; thickness: number };
  stile: { at: number[] };
  trig: { at: number[] };
  cairn: { at: number[]; radius: number; height: number };
  grids: Array<{ id: string; near: number[] }>;
}

/** A cattle grid on the lane and its bridle gate: where along it, where in the world, the lane's way there, and the gate's place. */
export interface MoorGridPlace { id: string; s: number; x: number; z: number; tx: number; tz: number; gate: { s: number, side: number } }

export const MOOR_GRID_LENGTH = 3.6; // m of bars along the lane
export const MOOR_GRID_PITCH = 0.16; // m from one bar to the next

/**
 * Where each cattle grid and its bridle gate are, on the lane (`road`): [{ id, s, x, z, tx, tz, gate: { s, side } }]. A grid lies across the lane where the common's
 * unhedged stretch starts (the first) and ends (the second), the nearest the lane has to the plan's place for it; the bridle gate is in the hedge on the common's side
 * a few metres outside the stretch, so a walker or a horse has its own way through.
 */
export function moorGrids(road: Pick<Road, 'moor' | 'samples' | 'length'>, layout: { moor: Pick<MoorSpots, 'grids'> }): MoorGridPlace[] {
  const stretch = moorStretch(road);
  if (!stretch) return [];
  return layout.moor.grids.map((g) => {
    const place = gridPlace(road, g.near);
    const p = sidePoint(road, place.s, 1, 0);
    return { id: g.id, s: place.s, x: place.x, z: place.z, tx: p.tx, tz: p.tz, gate: { s: place.s + (place.s <= stretch.from + 1e-6 ? -BRIDLE_GATE_OFFSET : BRIDLE_GATE_OFFSET), side: MOOR_SIDE } };
  });
}

/** The ridge wall's way at the stile (the unit vector from the point before it to the point after): the stile's local z lies along it. */
export function stileAlong(M: Pick<MoorSpots, 'wall' | 'stile'>): { x: number, z: number } {
  const [stx = NaN, stz = NaN] = M.stile.at;
  const pts = M.wall.points;
  const k = pts.findIndex((p) => Math.hypot((p[0] ?? NaN) - stx, (p[1] ?? NaN) - stz) < 0.01);
  const [ax = NaN, az = NaN] = pts[Math.max(0, k - 1)] ?? [];
  const [bx = NaN, bz = NaN] = pts[Math.min(pts.length - 1, k + 1)] ?? [];
  const len = Math.hypot(bx - ax, bz - az);
  return { x: (bx - ax) / len, z: (bz - az) / len };
}

/** m: the ladder stile's reach either side of the wall's face (roadSigns.ts `buildLadderStile`: its ladder and a tread's half depth) and its half width along the wall (posts and treads). */
export const LADDER_STILE = { reach: 1.1 + 0.14, half: 0.54 };
/** m: the trig pillar's collider's half width; the cairn's collider's radius as a share of its own, and its half height as a share of its height. */
export const TRIG_HALF = 0.32;
export const CAIRN_SOLID = { r: 0.7, hh: 0.45 };
/** m: a cattle grid's sills either end of its bars, and its kerbs (the wings along each side, roadSigns.ts-style white and grey): their width and how far they run past the bars. */
export const GRID_SILL = 0.4;
export const GRID_KERB = { width: 0.28, past: 0.38 };
/** m: a bridle gate's collider's half length along the hedge and half thickness; a grid sign's post's half width. */
export const BRIDLE_SOLID = { half: 0.75, thick: 0.08 };
export const GRID_SIGN = { post: 0.07 };
/** An outcrop's collider's radius as a share of its own, and a boulder's (only a boulder over `boulder.over` m has one). */
export const ROCK_SOLID = { outcrop: 0.5, boulder: 0.45, over: 0.6 };

/** A grid's bridle gate on the hedge line, and its turn along the lane. */
export function bridleGateAt(lane: Road, gr: MoorGridPlace): { x: number, z: number, tx: number, tz: number, turn: number } {
  const gp = sidePoint(lane, gr.gate.s, gr.gate.side, hedgeOffset(lane, gr.gate.s, gr.gate.side));
  return { ...gp, turn: Math.atan2(-gp.tz, gp.tx) };
}

/** A grid's four signs, the grid warning and the sheep sign out each way (`MOOR_SIGN_AT`) on the verge across from the common, in the order the builder stands them: from the lane's one list of signs (laneSigns.ts), so none stands on another or in a passing place (#1752). */
export function gridSigns(lane: Road, gr: MoorGridPlace): Array<{ kind: 'grid' | 'sheep', dir: number, x: number, z: number, tx: number, tz: number }> {
  return moorSignSpots(lane).filter((sg) => sg.grid === lane.moor?.grids.findIndex((g) => g.id === gr.id)).map((sg) => {
    const { tx, tz } = sidePoint(lane, sg.s, sg.side, 0);
    return { kind: sg.kind === 'grid' ? 'grid' : 'sheep', dir: -sg.facing, x: sg.x, z: sg.z, tx, tz };
  });
}

/** The Moor's fittings as the list takes them: the stile over the wall (no collider of its own: the wall's is), the trig pillar, the cairn, each grid, its kerbs, bridle gate and signs, and the rocks. */
export function moorThings(M: MoorSpots, lane: Road | null, moor: Pick<Moor, 'outcrops' | 'boulders'> | null): KitThing[] {
  const out: KitThing[] = [];
  const [sx = NaN, sz = NaN] = M.stile.at;
  const along = stileAlong(M);
  out.push(box('prop', "the Moor's ladder stile", sx, sz, M.wall.thickness / 2 + LADDER_STILE.reach, LADDER_STILE.half, Math.atan2(along.x, along.z), false));
  const [tx = NaN, tz = NaN] = M.trig.at;
  out.push(box('landmark', "the Moor's trig pillar", tx, tz, TRIG_HALF, TRIG_HALF, 0, true));
  const [cx = NaN, cz = NaN] = M.cairn.at;
  out.push(disc('landmark', "the Moor's cairn", cx, cz, M.cairn.radius * CAIRN_SOLID.r, true));
  if (lane) {
    const width = 2 * lane.halfWidth + 0.5; // moorProps.ts `buildMoorGrid`: the bars' width
    for (const gr of moorGrids(lane, { moor: M })) {
      const turn = Math.atan2(-gr.tz, gr.tx); // local x along the lane
      out.push(box('prop', `the Moor's ${gr.id} cattle grid`, gr.x, gr.z, MOOR_GRID_LENGTH / 2 + GRID_SILL, width / 2 + 0.05, turn, false));
      for (const s of [-1, 1]) {
        const off = s * (width / 2 + GRID_KERB.width / 2); // the kerb's middle out along local z, which turns to (sin, cos)
        out.push(box('prop', `the Moor's ${gr.id} cattle grid's wing`, gr.x + off * Math.sin(turn), gr.z + off * Math.cos(turn), (MOOR_GRID_LENGTH + 2 * GRID_KERB.past) / 2, GRID_KERB.width / 2, turn, false));
      }
      const g = bridleGateAt(lane, gr);
      out.push(box('gate', `the Moor's bridle gate by the ${gr.id} grid`, g.x, g.z, BRIDLE_SOLID.half, BRIDLE_SOLID.thick, g.turn, true, { gate: true }));
      for (const sg of gridSigns(lane, gr)) out.push(box('prop', `the Moor's ${sg.kind} sign by the ${gr.id} grid`, sg.x, sg.z, GRID_SIGN.post, GRID_SIGN.post, 0, true));
    }
  }
  for (const o of moor?.outcrops ?? []) out.push(disc('prop', "the Moor's outcrop", o.x, o.z, o.r * ROCK_SOLID.outcrop, true));
  for (const b of moor?.boulders ?? []) out.push(disc('prop', "the Moor's boulder", b.x, b.z, b.size * ROCK_SOLID.boulder, b.size > ROCK_SOLID.over));
  return out;
}
