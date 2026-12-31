import { BALE } from '../world/outbuildings.ts';
import { barnBaleSeats } from '../world/barn.ts';
import type { CompanionParams } from './companionParams.ts';

// What a girl sits on when it isn't a seat (#611): a straw bale on its side, a log by the bonfire, the top rail of Home Ground's fence, a pub
// bench, the hut's bunk. Each rest spot names its `surface`, and each surface is a few solid shapes in the spot's own frame (origin on the
// ground under the spot's point, +z the way she faces, +x her left, y up), which tests/sitSpots.test.js measures her legs against; how far
// forward of the spot's point her hips go (`forward`); and, on a low one, where her feet go (`feet`). Pure: no Three.js.
//
// Her seat and the backs of her thighs hang HIP_CLEAR below her hips sat (the hips bone is high in the model), and every spot's `seat`
// had her hips 6 to 8 cm above the top, so she sat 9 to 13 cm into it. Each spot's seat is now its surface's top plus HIP_CLEAR.
// A round bale lying down needed moving as well: sat on its crown, the sitting clip hangs her shins straight down, 25 cm into its curve.
// She sits forward on its shoulder instead, her thighs on the slope and her lower legs hanging clear of its face, as you would. And on a
// seat as low as a log, the clip's shins left her feet in the air, so they are reached down to the ground (carFeet.js placeFeet).

/** Metres below her hips (the model's Hips bone) that her seat and the backs of her thighs reach, sat; her shorts' crotch a little more. */
export const HIP_CLEAR = 0.215;

/** The log seats round the bonfire (world/bonfireView.ts): 1.2 m logs, 0.21 to 0.23 m round, on the ground. */
const LOG = { r: 0.23, y: 0.21, half: 0.6 };

/** Home Ground's post-and-rail (world/farmsteadProps.ts RAIL): three rails 5 cm thick and 12 cm deep, their middles at these heights. */
export const FENCE_RAILS = [0.42, 0.78, 1.14];
const RAIL_HALF = [0.025, 0.06];

/** The hill's viewpoint rock, an ellipsoid of these half sizes centred on the ground (layout.hill.viewpoint.height is its top). */
export const ROCK = { rx: 0.75, ry: 0.45, rz: 0.5 };

/** Feet on the ground in front of a low seat: the balls of her feet `ahead` of her hips, `apart` either side of her middle, `y` up. */
const ON_GROUND = { ahead: 0.48, apart: 0.11, y: 0 };

/**
 * Each surface: `shapes` (a cylinder lying along x, { cyl: [y, z, r, halfLength] }, a box, { box: [x0, x1, y0, y1, z0, z1] }, or an
 * ellipsoid on the ground, { ell: [rx, ry, rz] }), `top`
 * (where her hips sit HIP_CLEAR above, at `forward`), `forward` and `feet`. `floorRaised`: it stands on a floor `floor` up (the hut's).
 * `give`: metres it squashes under her (a mattress), which her thighs may sink into.
 */
export type SitShape = { cyl: [number, number, number, number] } | { ell: [number, number, number] }
  | { box: [number, number, number, number, number, number] };

/** A surface as written: its shapes, and where her hips and feet go if not the usual. */
interface SurfaceShape { shapes: SitShape[], forward?: number, feet?: typeof ON_GROUND, floorRaised?: boolean, give?: number }

/** A surface with its tops worked out: `crown` straight above the spot's point, `top` at `forward`. */
export interface SitSurface extends SurfaceShape { forward: number, crown: number, top: number }

// Each surface's `forward` (0 if it says none), then the tops, kept in that order on it as they were when the loop below filled them in.
const surface = (s: SurfaceShape): SitSurface => {
  const forward = s.forward ?? 0;
  return { ...s, forward, crown: topAt(s, 0), top: topAt(s, forward) };
};

export const SIT_SURFACES: Record<string, SitSurface> = {
  roundBale: surface({ shapes: [{ cyl: [BALE.radius - 0.06, 0, BALE.radius, BALE.length / 2] }], forward: 0.42 }),
  log: surface({ shapes: [{ cyl: [LOG.y, 0, LOG.r, LOG.half] }], feet: ON_GROUND }),
  // Sat on the top rail, facing out over the field, her legs down its far side.
  rail: surface({ shapes: FENCE_RAILS.map((y): SitShape => ({ box: [-1.5, 1.5, y - RAIL_HALF[1], y + RAIL_HALF[1], -RAIL_HALF[0], RAIL_HALF[0]] })) }),
  // The pub's picnic tables (world/pubGardenProps.ts picnicTable): she sits 8 cm in from the middle of her bench, facing the table, whose top is
  // 0.62 m ahead of her and the far bench 1.32 m.
  bench: surface({
    shapes: [
      { box: [-0.95, 0.95, 0.45, 0.49, -0.215, 0.055] },
      { box: [-0.95, 0.95, 0.7475, 0.7925, 0.24, 1.0] },
      { box: [-0.95, 0.95, 0.45, 0.49, 1.185, 1.455] },
    ],
    feet: ON_GROUND,
  }),
  // The flat rock at the top of the hill (world/hillProps.ts buildViewpoint): a squashed boulder 1.5 by 1 m, its top `ROCK.ry` up, half sunk.
  rock: surface({ shapes: [{ ell: [ROCK.rx, ROCK.ry, ROCK.rz] }], forward: 0.25, feet: ON_GROUND }), // forward on its front, as on a bale
  // The hut's bunk (world/hut.js HUT_INSIDE.bunk): its front edge 0.2 m ahead of her hips, its top 0.42 m above the floor.
  bunk: surface({ shapes: [{ box: [-1, 1, 0, 0.42, -0.8, 0.2] }], feet: ON_GROUND, floorRaised: true, give: 0.02 }), // a mattress: it gives under her
};

/** The highest point of a surface's shapes straight above `z` in its frame, at its middle. */
function topAt(s: SurfaceShape, z: number) {
  let top = 0;
  for (const sh of s.shapes) {
    if ('cyl' in sh) {
      const [y, cz, r] = sh.cyl;
      const dz = z - cz;
      if (Math.abs(dz) < r) top = Math.max(top, y + Math.sqrt(r * r - dz * dz));
    } else if ('ell' in sh) {
      const [, ry, rz] = sh.ell;
      if (Math.abs(z) < rz) top = Math.max(top, ry * Math.sqrt(1 - (z / rz) ** 2));
    } else if (z >= sh.box[4] && z <= sh.box[5] && sh.box[0] <= 0 && sh.box[1] >= 0) top = Math.max(top, sh.box[3]);
  }
  return top;
}

/** A spot's `seat` for its surface: her hips HIP_CLEAR above the top under its point, plus the floor it stands on. */
export const seatFor = (surface: string, floor = 0): number => floor + SIT_SURFACES[surface].crown + HIP_CLEAR;

/** A rest spot as far as sitting on it goes: where her hips go (`seat`, if she sits) and on what. */
export interface SitSpot { id?: string, seat?: number, surface?: string }

/** The surface a sitting rest spot is on. Throws for a spot she sits on (it has a `seat`) that names none, so a new one is caught. */
export function sitSurface(spot: SitSpot): SitSurface | null {
  if (spot.seat === undefined) return null;
  const s = spot.surface === undefined ? undefined : SIT_SURFACES[spot.surface]; // no surface named finds none, as indexing by undefined did
  if (!s) throw new Error(`rest spot ${spot.id} has a seat but no surface she sits on (sitSpots.js SIT_SURFACES): ${spot.surface}`);
  return s;
}

/**
 * Where her hips go on a spot, in its frame: { forward, up } above the ground under the spot's point: its `seat`, or forward of it on a
 * surface that wants her there (a bale's shoulder), as much lower as the surface falls away.
 */
export function perchOf(spot: SitSpot): { forward: number, up: number } {
  const s = sitSurface(spot);
  // A surface is found only for a spot with a seat, so the second test never changes the answer: it lets the seat be read as a number.
  if (!s || spot.seat === undefined) return { forward: 0, up: spot.seat ?? 0 };
  return { forward: s.forward, up: spot.seat - (s.crown - s.top) };
}

/** Where the balls of her feet go on a spot, in its frame, { L, R } as [x, y, z] (her left +x), or null where they hang as she sits. */
export function restFeet(spot: SitSpot): { L: [number, number, number], R: [number, number, number] } | null {
  const s = sitSurface(spot);
  if (!s?.feet) return null;
  const { ahead, apart, y } = s.feet;
  // As in perchOf: with a surface found, the spot has a seat and names its surface.
  const floor = s.floorRaised && spot.seat !== undefined && spot.surface !== undefined ? spot.seat - seatFor(spot.surface) : 0;
  const z = perchOf(spot).forward + ahead;
  return { L: [apart, floor + y, z], R: [-apart, floor + y, z] };
}

/** How far a point { x, y, z } in a spot's frame is inside its surface, in metres (0 outside). `floor` lifts a raised surface (the hut's). */
export function depthIn(surface: { shapes: SitShape[] }, p: { x: number, y: number, z: number }, floor = 0): number {
  let deepest = 0;
  for (const sh of surface.shapes) {
    if ('cyl' in sh) {
      const [y, z, r, half] = sh.cyl;
      if (Math.abs(p.x) > half) continue;
      const d = r - Math.hypot(p.y - floor - y, p.z - z);
      if (d > deepest) deepest = Math.min(d, half - Math.abs(p.x));
    } else if ('ell' in sh) {
      const [rx, ry, rz] = sh.ell;
      const r = Math.hypot(p.x / rx, (p.y - floor) / ry, p.z / rz);
      const d = (1 - r) * Math.min(rx, ry, rz); // a little under the true depth off its middle, never over it
      if (d > deepest) deepest = d;
    } else {
      const [x0, x1, y0, y1, z0, z1] = sh.box;
      const py = p.y - floor;
      const d = Math.min(p.x - x0, x1 - p.x, py - y0, y1 - py, p.z - z0, z1 - p.z);
      if (d > deepest) deepest = d;
    }
  }
  return deepest;
}

/** The rock at the top of the hill as a rest spot (game.ts, the flask), or null where the layout has none. */
export function viewpointSpot(layout: { hill?: { viewpoint?: { x: number, z: number, yaw: number } } }):
  { id: string, kind: string, x: number, z: number, yaw: number, seat: number, surface: string } | null {
  const v = layout.hill?.viewpoint;
  return v ? { id: 'viewpoint', kind: 'rock', x: v.x, z: v.z, yaw: v.yaw, seat: seatFor('rock'), surface: 'rock' } : null;
}

/** A rest spot: where it is, which way she faces on it and, if she sits, how high and on what. */
export interface RestSpot { id: string, kind: string, x: number, z: number, yaw?: number, seat?: number, surface?: string }

/** What of the layout the rest spots come from. */
export interface RestLayout {
  restSpots?: RestSpot[], strawBaleSpots?: number[][], baleSeat?: number, village?: { pub: { benches: { x: number, z: number }[] } } | null,
}

/**
 * The farm's rest spots that come from its layout (game.ts `restSpots`): the layout's own (the fence, the Dutch barn's bales, the field
 * shed's places to stand), the bales in the barn, the straw bales out in the fields (all of them: game.ts leaves out any by the track) and
 * the pub's benches. The bonfire's logs and the hut's bunk are made by their own hosts.
 */
export function farmRestSpots(layout: RestLayout): RestSpot[] {
  return [
    ...(layout.restSpots ?? []),
    // Inside the barn, sat on the bales out of the rain, facing the doors.
    ...barnBaleSeats(layout),
    ...(layout.strawBaleSpots ?? []).map(([x, z, yaw], i) => ({ id: `bale${i}`, kind: 'bale', x, z, yaw, seat: layout.baleSeat, surface: 'roundBale' })),
    // The village pub's picnic tables: a bench each side, facing across the table (the north bench looks south to the road).
    ...(layout.village?.pub.benches ?? []).flatMap((t, i) => [
      { id: `pubBench${i}n`, kind: 'bench', x: t.x, z: t.z - 0.62, yaw: 0, seat: seatFor('bench'), surface: 'bench' },
      { id: `pubBench${i}s`, kind: 'bench', x: t.x, z: t.z + 0.62, yaw: Math.PI, seat: seatFor('bench'), surface: 'bench' },
    ]),
  ];
}

/**
 * Where her root goes on a pillion, in its anchor's frame (she faces +z, +x her left): her hips on the seat, and side-saddle (`side` +1 her
 * legs over her left, -1 her right, or anything between as she turns) turned by `sideSaddleTurn` and slid `sideSaddleShift` towards that
 * side, so her knees come out past the rear fender and her legs hang clear of it (#611). `perch`: the anchor's own `userData.perch`
 * ({ forward, drop, side: { forward, across, drop } }), where a vehicle's pillion wants her moved from the usual; `side` is how far along the
 * seat she is side-saddle, her slide and, where it isn't the same, how far down. Returns { x, y, z, turn }.
 */
export function pillionOffset(hips: { x: number, y: number, z: number },
  p: Pick<CompanionParams, 'sideSaddleTurn' | 'seatForward' | 'sideSaddleShift' | 'seatRaise'>, side = 0,
  perch: { forward?: number, drop?: number, side?: { forward: number, across: number, drop?: number } } | null = null): { x: number, y: number, z: number, turn: number } {
  const turn = side * p.sideSaddleTurn;
  const x = -hips.x;
  const z = -hips.z + p.seatForward;
  const forward = perch?.forward ?? 0;
  const drop = perch?.drop ?? 0;
  const own = perch?.side;
  return {
    x: x * Math.cos(turn) + z * Math.sin(turn) + side * (own?.across ?? p.sideSaddleShift),
    y: -hips.y + p.seatRaise - drop - Math.abs(side) * ((own?.drop ?? drop) - drop),
    z: -x * Math.sin(turn) + z * Math.cos(turn) + forward + Math.abs(side) * ((own?.forward ?? forward) - forward),
    turn,
  };
}
