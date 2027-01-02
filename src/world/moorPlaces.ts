// Where the Moor's fittings stand, as numbers (#1228): the ladder stile over the ridge wall, the trig pillar, the cairn, each cattle grid with its kerbs,
// its bridle gate and its signs, and the outcrops and boulders. The builder (moorProps.ts `buildMoorProps`) stands its things on these, and the farm's list
// of placed things (farmPlacement.ts) lists the same, so the placement rules see them. Pure: no Three.js, and no random numbers drawn.

import { sidePoint, hedgeOffset, moorStretch, MOOR_SIDE, GRID_HEDGE_BACK } from './laneHedges.ts';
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

/** A cattle grid on the lane and its bridle gate: where along it, where in the world, the lane's way there, which way along it is off the common (`out`), and the gate's place (`off` m from the lane's middle). */
export interface MoorGridPlace { id: string; s: number; x: number; z: number; tx: number; tz: number; out: number; gate: { s: number, side: number, off: number } }

export const MOOR_GRID_LENGTH = 3.6; // m of bars along the lane
export const MOOR_GRID_PITCH = 0.16; // m from one bar to the next

/**
 * Where each cattle grid and its bridle gate are, on the lane (`road`): [{ id, s, x, z, tx, tz, gate: { s, side } }]. A grid lies across the lane where the common's
 * unhedged stretch starts (the first) and ends (the second), the nearest the lane has to the plan's place for it; the bridle gate stands in the grid's own line, on the
 * common's side between its kerb and the hedge (#1760), so a walker or a horse has its own way through and the sheep have none.
 */
export function moorGrids(road: Pick<Road, 'moor' | 'samples' | 'length' | 'halfWidth'>, layout: { moor: Pick<MoorSpots, 'grids'> }): MoorGridPlace[] {
  const stretch = moorStretch(road);
  if (!stretch) return [];
  return layout.moor.grids.map((g) => {
    const place = gridPlace(road, g.near);
    const p = sidePoint(road, place.s, 1, 0);
    const out = place.s <= stretch.from + 1e-6 ? -1 : 1;
    return { id: g.id, s: place.s, x: place.x, z: place.z, tx: p.tx, tz: p.tz, out, gate: { s: place.s, side: MOOR_SIDE, off: gridWidth(road) / 2 + GRID_KERB.width + BRIDLE_SOLID.half + 0.01 } };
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
/** m: a bridle gate's collider's half length, out to its posts' outer faces, and half thickness; a grid sign's post's half width. */
export const BRIDLE_SOLID = { half: 0.86, thick: 0.08 };
export const GRID_SIGN = { post: 0.07 };
/** An outcrop's collider's radius as a share of its own, and a boulder's (only a boulder over `boulder.over` m has one). */
export const ROCK_SOLID = { outcrop: 0.5, boulder: 0.45, over: 0.6 };

/** m: a grid's bars' width across the lane, kerb to kerb. */
export const gridWidth = (road: Pick<Road, 'halfWidth'>): number => 2 * road.halfWidth + 0.5;

/** A grid's bridle gate in the boundary's line: its middle, the way along the line out from the lane, and its turn (local x along the line). */
export function bridleGateAt(lane: Pick<Road, 'samples' | 'length'>, gr: MoorGridPlace): { x: number, z: number, tx: number, tz: number, turn: number } {
  const p = sidePoint(lane, gr.gate.s, gr.gate.side, gr.gate.off);
  const [tx, tz] = [p.tz * gr.gate.side, -p.tx * gr.gate.side];
  return { x: p.x, z: p.z, tx, tz, turn: Math.atan2(-tz, tx) };
}

/** m: half a grid rail's collider's thickness, its posts' own. */
export const GRID_RAIL = { thick: 0.07 };

/** A length of post and rail by a grid, from one place on the ground to another; `ditch` where it crosses the lane's ditch and has low rails down in it, `onGate` where its rails start from the bridle gate's own post. */
export interface GridRail { name: string; from: [number, number]; to: [number, number]; ditch?: boolean; onGate?: boolean }

/**
 * The post and rail that closes the rest of the common's line by a grid (#1760). On the common's side from the bridle gate's far post back to the hedge, which stops
 * `GRID_HEDGE_BACK` m short of the line so there is room to ride up to the gate; on the farm's side from the kerb to the ditch's lip and across the ditch into the hedge, which
 * runs on past the grid there. Each ends well inside the hedge's leaves.
 */
export function gridRails(lane: Road, gr: MoorGridPlace): GridRail[] {
  const at = (s: number, side: number, off: number): [number, number] => {
    const p = sidePoint(lane, s, side, off);
    return [p.x, p.z];
  };
  const far = -MOOR_SIDE;
  const hedge = hedgeOffset(lane, gr.s, far);
  const post = GRID_RAIL.thick;
  const back = gr.s + gr.out * (GRID_HEDGE_BACK + 0.25);
  return [
    { name: "the common's rails", from: at(gr.s + gr.out * 0.02, MOOR_SIDE, gr.gate.off + BRIDLE_SOLID.half - 0.05), to: at(back, MOOR_SIDE, hedgeOffset(lane, back, MOOR_SIDE) - 0.1), onGate: true },
    { name: 'the verge rails', from: at(gr.s, far, gridWidth(lane) / 2 + GRID_KERB.width + post), to: at(gr.s, far, hedge - 1.25) },
    { name: 'the ditch rails', from: at(gr.s, far, hedge - 1.25), to: at(gr.s, far, hedge + 0.2), ditch: true },
  ];
}

/** A length of post and rail's box on the ground: its middle, half its length out to its posts' outer faces, and its turn (local x along it). */
export function railBox({ from, to }: GridRail): { x: number, z: number, half: number, turn: number } {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  return { x: (from[0] + to[0]) / 2, z: (from[1] + to[1]) / 2, half: Math.hypot(dx, dz) / 2 + GRID_RAIL.thick, turn: Math.atan2(-dz, dx) };
}

/** A grid's four signs, the grid warning and the sheep sign out each way (`MOOR_SIGN_AT`) on the verge across from the common, in the order the builder stands them: from the lane's one list of signs (laneSigns.ts), so none stands on another or in a passing place (#1752). */
export function gridSigns(lane: Road, gr: MoorGridPlace): Array<{ kind: 'grid' | 'sheep', dir: number, x: number, z: number, tx: number, tz: number }> {
  return moorSignSpots(lane).filter((sg) => sg.grid === lane.moor?.grids.findIndex((g) => g.id === gr.id)).map((sg) => {
    const { tx, tz } = sidePoint(lane, sg.s, sg.side, 0);
    return { kind: sg.kind === 'grid' ? 'grid' : 'sheep', dir: -sg.facing, x: sg.x, z: sg.z, tx, tz };
  });
}

/** The Moor's fittings as the list takes them: the stile over the wall (no collider of its own: the wall's is), the trig pillar, the cairn, each grid, its kerbs, bridle gate, rails and signs, and the rocks. */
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
    const width = gridWidth(lane);
    for (const gr of moorGrids(lane, { moor: M })) {
      const turn = Math.atan2(-gr.tz, gr.tx); // local x along the lane
      out.push(box('prop', `the Moor's ${gr.id} cattle grid`, gr.x, gr.z, MOOR_GRID_LENGTH / 2 + GRID_SILL, width / 2 + 0.05, turn, false));
      for (const s of [-1, 1]) {
        const off = s * (width / 2 + GRID_KERB.width / 2); // the kerb's middle out along local z, which turns to (sin, cos)
        out.push(box('prop', `the Moor's ${gr.id} cattle grid's wing`, gr.x + off * Math.sin(turn), gr.z + off * Math.cos(turn), (MOOR_GRID_LENGTH + 2 * GRID_KERB.past) / 2, GRID_KERB.width / 2, turn, false));
      }
      const g = bridleGateAt(lane, gr);
      out.push(box('gate', `the Moor's bridle gate by the ${gr.id} grid`, g.x, g.z, BRIDLE_SOLID.half, BRIDLE_SOLID.thick, g.turn, true, { gate: true }));
      for (const r of gridRails(lane, gr)) {
        const { x, z, half, turn: along } = railBox(r);
        out.push(box('fence', `the Moor's ${gr.id} grid: ${r.name}`, x, z, half, GRID_RAIL.thick, along, true));
      }
      for (const sg of gridSigns(lane, gr)) out.push(box('prop', `the Moor's ${sg.kind} sign by the ${gr.id} grid`, sg.x, sg.z, GRID_SIGN.post, GRID_SIGN.post, 0, true));
    }
  }
  for (const o of moor?.outcrops ?? []) out.push(disc('prop', "the Moor's outcrop", o.x, o.z, o.r * ROCK_SOLID.outcrop, true));
  for (const b of moor?.boulders ?? []) out.push(disc('prop', "the Moor's boulder", b.x, b.z, b.size * ROCK_SOLID.boulder, b.size > ROCK_SOLID.over));
  return out;
}
