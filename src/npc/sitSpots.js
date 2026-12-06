import { BALE } from '../world/outbuildings.js';
import { barnBaleSeats } from '../world/barn.js';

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

/** The log seats round the bonfire (world/bonfireView.js): 1.2 m logs, 0.21 to 0.23 m round, on the ground. */
const LOG = { r: 0.23, y: 0.21, half: 0.6 };

/** Home Ground's post-and-rail (world/farmsteadProps.js RAIL): three rails 5 cm thick and 12 cm deep, their middles at these heights. */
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
export const SIT_SURFACES = {
  roundBale: { shapes: [{ cyl: [BALE.radius - 0.06, 0, BALE.radius, BALE.length / 2] }], forward: 0.42 },
  log: { shapes: [{ cyl: [LOG.y, 0, LOG.r, LOG.half] }], feet: ON_GROUND },
  // Sat on the top rail, facing out over the field, her legs down its far side.
  rail: { shapes: FENCE_RAILS.map((y) => ({ box: [-1.5, 1.5, y - RAIL_HALF[1], y + RAIL_HALF[1], -RAIL_HALF[0], RAIL_HALF[0]] })) },
  // The pub's picnic tables (world/villageBuildings.js picnicTable): she sits 8 cm in from the middle of her bench, facing the table, whose top is
  // 0.62 m ahead of her and the far bench 1.32 m.
  bench: {
    shapes: [
      { box: [-0.95, 0.95, 0.45, 0.49, -0.215, 0.055] },
      { box: [-0.95, 0.95, 0.7475, 0.7925, 0.24, 1.0] },
      { box: [-0.95, 0.95, 0.45, 0.49, 1.185, 1.455] },
    ],
    feet: ON_GROUND,
  },
  // The flat rock at the top of the hill (world/hillProps.js buildViewpoint): a squashed boulder 1.5 by 1 m, its top `ROCK.ry` up, half sunk.
  rock: { shapes: [{ ell: [ROCK.rx, ROCK.ry, ROCK.rz] }], forward: 0.25, feet: ON_GROUND }, // forward on its front, as on a bale
  // The hut's bunk (world/hut.js HUT_INSIDE.bunk): its front edge 0.2 m ahead of her hips, its top 0.42 m above the floor.
  bunk: { shapes: [{ box: [-1, 1, 0, 0.42, -0.8, 0.2] }], feet: ON_GROUND, floorRaised: true, give: 0.02 }, // a mattress: it gives under her
};
for (const s of Object.values(SIT_SURFACES)) {
  s.forward ??= 0;
  s.crown = topAt(s, 0);
  s.top = topAt(s, s.forward);
}

/** The highest point of a surface's shapes straight above `z` in its frame, at its middle. */
function topAt(s, z) {
  let top = 0;
  for (const sh of s.shapes) {
    if (sh.cyl) {
      const [y, cz, r] = sh.cyl;
      const dz = z - cz;
      if (Math.abs(dz) < r) top = Math.max(top, y + Math.sqrt(r * r - dz * dz));
    } else if (sh.ell) {
      const [, ry, rz] = sh.ell;
      if (Math.abs(z) < rz) top = Math.max(top, ry * Math.sqrt(1 - (z / rz) ** 2));
    } else if (z >= sh.box[4] && z <= sh.box[5] && sh.box[0] <= 0 && sh.box[1] >= 0) top = Math.max(top, sh.box[3]);
  }
  return top;
}

/** A spot's `seat` for its surface: her hips HIP_CLEAR above the top under its point, plus the floor it stands on. */
export const seatFor = (surface, floor = 0) => floor + SIT_SURFACES[surface].crown + HIP_CLEAR;

/** The surface a sitting rest spot is on. Throws for a spot she sits on (it has a `seat`) that names none, so a new one is caught. */
export function sitSurface(spot) {
  if (spot.seat === undefined) return null;
  const s = SIT_SURFACES[spot.surface];
  if (!s) throw new Error(`rest spot ${spot.id} has a seat but no surface she sits on (sitSpots.js SIT_SURFACES): ${spot.surface}`);
  return s;
}

/**
 * Where her hips go on a spot, in its frame: { forward, up } above the ground under the spot's point: its `seat`, or forward of it on a
 * surface that wants her there (a bale's shoulder), as much lower as the surface falls away.
 */
export function perchOf(spot) {
  const s = sitSurface(spot);
  if (!s) return { forward: 0, up: spot.seat ?? 0 };
  return { forward: s.forward, up: spot.seat - (s.crown - s.top) };
}

/** Where the balls of her feet go on a spot, in its frame, { L, R } as [x, y, z] (her left +x), or null where they hang as she sits. */
export function restFeet(spot) {
  const s = sitSurface(spot);
  if (!s?.feet) return null;
  const { ahead, apart, y } = s.feet;
  const floor = s.floorRaised ? spot.seat - seatFor(spot.surface) : 0;
  const z = perchOf(spot).forward + ahead;
  return { L: [apart, floor + y, z], R: [-apart, floor + y, z] };
}

/** How far a point { x, y, z } in a spot's frame is inside its surface, in metres (0 outside). `floor` lifts a raised surface (the hut's). */
export function depthIn(surface, p, floor = 0) {
  let deepest = 0;
  for (const sh of surface.shapes) {
    if (sh.cyl) {
      const [y, z, r, half] = sh.cyl;
      if (Math.abs(p.x) > half) continue;
      const d = r - Math.hypot(p.y - floor - y, p.z - z);
      if (d > deepest) deepest = Math.min(d, half - Math.abs(p.x));
    } else if (sh.ell) {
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

/** The rock at the top of the hill as a rest spot (game.js, the flask), or null where the layout has none. */
export function viewpointSpot(layout) {
  const v = layout.hill?.viewpoint;
  return v ? { id: 'viewpoint', kind: 'rock', x: v.x, z: v.z, yaw: v.yaw, seat: seatFor('rock'), surface: 'rock' } : null;
}

/**
 * The farm's rest spots that come from its layout (game.js `restSpots`): the layout's own (the fence, the Dutch barn's bales, the field
 * shed's places to stand), the bales in the barn, the straw bales out in the fields (all of them: game.js leaves out any by the track) and
 * the pub's benches. The bonfire's logs and the hut's bunk are made by their own hosts.
 */
export function farmRestSpots(layout) {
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
 * ({ forward, drop }), where a vehicle's pillion wants her moved from the usual. Returns { x, y, z, turn }.
 */
export function pillionOffset(hips, p, side = 0, perch = null) {
  const turn = side * p.sideSaddleTurn;
  const x = -hips.x;
  const z = -hips.z + p.seatForward + (perch?.forward ?? 0);
  return {
    x: x * Math.cos(turn) + z * Math.sin(turn) + side * p.sideSaddleShift,
    y: -hips.y + p.seatRaise - (perch?.drop ?? 0),
    z: -x * Math.sin(turn) + z * Math.cos(turn),
    turn,
  };
}
