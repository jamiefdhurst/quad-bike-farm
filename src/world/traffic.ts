// Traffic on the public lane just outside the farm's east hedge, and the visitors who come in up the drive. Pure: no Three.js, no
// sound. `Drive` is a vehicle following waypoints (it brakes for anything ahead); `Traffic` deals the vehicles that go by and the
// visits; `Visit` is one visitor's trip (the post van's parcel, a neighbour calling) as a list of steps. The game draws it (trafficView.ts),
// owns the gate, and gets back events to sound and tell the girls about. The rolling road's tuner (farm/rollingRoad.ts) comes the same way but
// stays all day (a `stay` step), as a visit of her own that the traffic does not deal.

import { rigSite } from './rollingRoadSite.ts';
import { roadNetwork, KEEP_LEFT, type RoadNetwork } from './roads.ts';
import { barnFrame } from './barn.ts';
import { prop } from '../core/saveData.ts';
import { LaneDrive } from './backLaneTraffic.ts';
import { passRoute, laneApproach, laneDeparture, pastEnd, aRoadIn, aRoadOut } from './laneRoutes.ts';
import { sAlong } from './laneSigns.ts';
import { DEFAULT_POST_PARAMS, postSteps, cabOut, cabIn, actSpot, doorAt, waveAt, postDueToday, vanToWorld, VAN_SPOTS } from './postRound.ts';

export const DEFAULT_TRAFFIC_PARAMS = {
  passEvery: 160, // s: on average between vehicles going by on the lane by day (0 turns the lane's traffic off)
  nightQuiet: 3, // by night the lane is this many times quieter
  visitEvery: 540, // s: on average between visitors coming in through the gate (0 turns the visitors off)
  firstVisit: 150, // s into a game before the first visitor can set out
  postShare: 0.6, // 0..1 how many visitors are the post van; the rest are a neighbour calling
  leftOpenChance: 0.25, // 0..1 a visitor leaves the gate open behind them
  laneSpeedMin: 11, // m/s: a car or van on the lane
  laneSpeedMax: 17,
  tractorSpeed: 6.5, // m/s: a tractor on the lane
  farmSpeed: 7, // m/s: a visitor on the farm road
  parcelSeconds: 60, // s the post van's driver waits at the barn door, in case someone comes for it (found testing #1204)
  chatSeconds: 30, // s a neighbour stands about at the barn
  honkAfter: 3, // s a visitor waits behind something in the way before she hoots
  backEvery: 300, // s: on average between vehicles setting off round Back Lane on the new farm (0 turns it off)
  backSpeedMin: 5, // m/s: a car or van on Back Lane, single track, so slower than on the lane
  backSpeedMax: 9,
  aRoadEvery: 12, // s: on average between vehicles on the A-road on the new farm, drawn only (0 turns it off); 5 to 20 s in practice
  aRoadSpeedMin: 22, // m/s: 50 mph
  aRoadSpeedMax: 27, // 60 mph
  spares: 4, // idle copies of each lane, A-road and visitor body and kids' bike made behind the start card, so one is ready to send out without copying in play (#1827)
  driverNear: 18, // m: nearer than this and in view, whoever drives past is her whole self, moving; further, a still figure of her in the same seat (#1740)
};

export type TrafficParams = typeof DEFAULT_TRAFFIC_PARAMS;
export type PostParams = typeof DEFAULT_POST_PARAMS;

type XZ = { x: number, z: number };

/** A waypoint a `Drive` follows: where, how fast (the drive's cruise if none), and whether it stops there. */
export type DrivePoint = XZ & { speed?: number, stop?: boolean };

/** Something in a drive's way: you, a quad, a girl. `hold` is waited at for as long as it stands (the drag race's ends, #616). */
export type Blocker = XZ & { hold?: boolean };

/** What goes by: the model built for it, its paints, the registration each paint carries (one a paint, so no more bodies are built), how often it comes, and its speed (`'tractor'`, or null for the lane's). */
export interface TrafficKind { model: string; colours: readonly number[]; regs: readonly string[]; weight: number; speed?: 'tractor' | null }

/** A visitor: what she drives, in what paint and with what plates, and what she does at the barn. */
export interface VisitorSpec { model: string; colour?: number; colours?: number[]; regs: string[]; does: string; dealt?: boolean }

export type VisitorKind = 'post' | 'neighbour' | 'tuner' | 'mover';

/**
 * One step of a visit (see `planVisit`, and postRound.ts `postSteps` for the post's acts): a type, not an interface, so it reads as a plain record where
 * the vehicle mover's route lists its own (deliveryRoute.ts). `leg`, `phase`, `swungAt` and `done` are kept on it as it runs.
 */
export type VisitStep = {
  type: string;
  path?: DrivePoint[];
  event?: string;
  to?: XZ[];
  leg?: number;
  seconds?: string | number;
  hold?: string | number;
  at?: XZ;
  act?: string;
  from?: XZ;
  move?: number[];
  into?: XZ;
  back?: number[];
  doors?: Record<string, string>;
  startEvent?: string;
  endEvent?: string;
  carry?: boolean;
  seat?: boolean;
  gate?: string;
  open?: boolean;
  if?: string;
  phase?: 'out' | 'swing' | 'back' | null;
  swungAt?: number;
  done?: boolean;
};

/** A gate a visitor can swing: whether it is open, and setting it (false if something is in the way). */
export interface VisitGate { isOpen: boolean; set(open: boolean): boolean }

/** What the traffic and a visit are told each step. */
export interface TrafficCtx {
  darkness?: number;
  blockers?: Blocker[];
  watchers?: Array<XZ & { id: string }>;
  gate?: VisitGate | null;
  gates?: Record<string, VisitGate | undefined> | null;
  swingSeconds?: number;
  holdAtDoor?: boolean;
  stayOver?: boolean;
  holdVisits?: boolean;
}

/** What a visit says happened: its events, with where. */
export interface VisitEvent { type: string | undefined; x?: number; z?: number; at?: string; open?: boolean; which?: string }

/** The visit's driver, in her seat or on foot, and what she is doing for the view to pose her. */
export interface VisitDriver {
  mode: 'seat' | 'foot' | 'hidden'; x: number; // hidden: in the cab of a vehicle the mover collects (visitors/collectionHost.ts)
  z: number; heading: number; walking: boolean; backwards?: boolean; action: { kind: string | undefined, k: number } | null; carrying: boolean;
}

/** A step's place, which a step that stands somewhere has. */
function atOf(s: VisitStep): XZ {
  const at = s.at;
  if (!at) throw new TypeError(`a '${s.type}' step has nowhere to stand`); // reading its x threw
  return at;
}

export const TRAFFIC_PARAM_RANGES = {
  passEvery: [0, 900, 10],
  nightQuiet: [1, 10, 0.5],
  visitEvery: [0, 1800, 30],
  firstVisit: [0, 900, 10],
  postShare: [0, 1, 0.05],
  leftOpenChance: [0, 1, 0.05],
  laneSpeedMin: [5, 25, 0.5],
  laneSpeedMax: [5, 30, 0.5],
  tractorSpeed: [2, 12, 0.5],
  farmSpeed: [2, 14, 0.5],
  parcelSeconds: [1, 120, 1],
  chatSeconds: [5, 90, 5],
  honkAfter: [1, 10, 0.5],
  backEvery: [0, 900, 10],
  backSpeedMin: [2, 15, 0.5],
  backSpeedMax: [2, 20, 0.5],
  aRoadEvery: [0, 120, 1],
  aRoadSpeedMin: [10, 35, 0.5],
  aRoadSpeedMax: [10, 40, 0.5],
  spares: [1, 6, 1],
  driverNear: [0, 60, 1],
};

/**
 * What goes by on the A-road (#687): cars, vans and lorries, the farm's own models in more paints, the cars the girls' Finch and Griffin, the vans the Crag,
 * the lorries a box-bodied lorry (lorryModel.ts).
 */
const VAN_COLOURS = [0xe8e8e4, 0x1d3d73, 0x6b7076, 0xf2f0e6];
const VAN_REGS = ['J518 RNV', 'K274 HBN', 'L903 GWT', 'H661 PKD']; // 1990 to 1993, as the Crag was sold (farm/registrations.ts PLATE_YEARS)
export const A_ROAD_KINDS: Record<string, TrafficKind> = {
  finch: { model: 'finch', colours: [0x9fb8cc], regs: ['BRV 736T'], weight: 3 },
  griffin: { model: 'griffin', colours: [0x2c4a36], regs: ['M582 LHW'], weight: 3 },
  van: { model: 'passingCrag', colours: VAN_COLOURS, regs: VAN_REGS, weight: 2 }, // the lane's own vans' paints and registrations, so no more bodies are built for them
  lorry: { model: 'lorry', colours: [0xe8e8e4, 0xa8261f], regs: ['BK18 TVN', 'PN65 LGR'], weight: 1.5 },
};

/**
 * What goes by on the lane: which model to build (the farm's own vehicles), the paints it comes in and each one's registration (#1741), how often it is the one that comes, and
 * its speed (a range in m/s, or null for the params' lane speeds).
 */
export const LANE_KINDS: Record<string, TrafficKind> = {
  van: { model: 'passingCrag', colours: VAN_COLOURS, regs: VAN_REGS, weight: 3, speed: null },
  tor: { model: 'tor', colours: [0x3b4a36, 0x7a2a22, 0x8c8f90, 0x2d3f66], regs: ['HKT 427P', 'RBD 315S', 'LVK 862T', 'CWP 549M'], weight: 2, speed: null },
  tractor: { model: 'tractor', colours: [0x2f6b34, 0x234d8a, 0xb02a20], regs: ['DFR 316N', 'PKN 774K', 'WVG 208R'], weight: 1, speed: 'tractor' },
  utv: { model: 'utv', colours: [0x4f5b3a, 0xb8860b, 0x7a2a22], regs: ['YX14 HKB', 'FN17 RPV', 'KP21 DWT'], weight: 1, speed: null },
};

/** The two kinds of visitor: what drives, in what paint, and what they do at the barn. */
export const VISITOR_KINDS: Record<VisitorKind, VisitorSpec> = {
  post: { model: 'postCrag', colour: 0xc8102e, regs: ['G342 TVR'], does: 'parcel' }, // a Crag with the post's logo on its doors (postLivery.ts)
  neighbour: { model: 'visitingTor', colour: 0x5d6d4a, regs: ['K412 PBW'], does: 'chat' }, // her own Tor, the one parked in her yard (layout.neighbourFarm.parked)
  // The rolling road's tuner: always the farm's Crag towing the trailer (#1507), who stays until she is sent home (rollingRoadHost.ts). Not dealt with the others.
  tuner: { model: 'visitingCrag', colour: 0x2f3b45, regs: ['N481 RRD'], does: 'stay', dealt: false },
  // The vehicle mover bringing what you bought (#1347): her pickup towing the tilt-bed trailer (visitors/deliveryHost.ts, its own route). Not dealt with the others.
  mover: { model: 'pickup', colour: 0xeeeeea, regs: ['DV19 KXW'], does: 'unload', dealt: false },
};

const wrap = (a: number): number => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Heading (0 is +z, as the rest of the game) from (x, z) to (tx, tz). */
export const headingTo = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

const STEER_OVER = 1.5; // m a waypoint vehicle goes in turning its front wheels

/**
 * A vehicle following waypoints ({ x, z, speed?, stop? }). It steers at a turning circle of `radius`, slows for a sharp turn and for a
 * waypoint it must stop at, and brakes for anything in `blockers` ({ x, z }) in the way ahead of it. A blocker with `hold: true` (the drag race's ends, #616)
 * is waited at for as long as it stands: the vehicle never edges past it as it does a person who is not moving.
 */
export class Drive {
  declare x: number;
  declare z: number;
  declare yaw: number;
  declare speed: number;
  declare cruise: number;
  declare radius: number;
  declare accel: number;
  declare brake: number;
  declare path: DrivePoint[];
  declare waited: number;
  declare patience: number;
  declare ignoring: number;
  declare blocked: boolean;
  declare held: boolean;
  declare bend: number;

  constructor({ x, z, yaw = 0, speed = 0, cruise = 8, radius = 4, accel = 2.5, brake = 5 }: {
    x: number, z: number, yaw?: number, speed?: number, cruise?: number, radius?: number, accel?: number, brake?: number,
  }) {
    Object.assign(this, { x, z, yaw, speed, cruise, radius, accel, brake });
    this.path = [];
    this.waited = 0; // s held up by something in the way
    this.patience = 40; // s it waits for something to move before it edges past regardless
    this.ignoring = 0;
    this.blocked = false;
    this.bend = 0; // how sharply it is turning, in radians a metre, more than 0 to its left: what its front wheels are steered by (#1743)
    this.held = false; // waiting at a `hold` blocker, which it does until that is taken away
  }

  go(path: readonly DrivePoint[]): void {
    this.path = path.map((p) => ({ ...p }));
  }

  get arrived(): boolean {
    return this.path.length === 0;
  }

  /** Whether something in `blockers` is in the way ahead: within a car's length plus the stopping room, and not off to the side. */
  inTheWay(blockers: readonly XZ[], aim: number = this.yaw): boolean {
    const reach = 5 + this.speed * 1.2;
    const fx = Math.sin(aim);
    const fz = Math.cos(aim);
    for (const b of blockers) {
      const dx = b.x - this.x;
      const dz = b.z - this.z;
      const ahead = dx * fx + dz * fz;
      const across = Math.abs(dx * fz - dz * fx);
      if (ahead > 0.5 && ahead < reach && across < 1.6) return true;
    }
    return false;
  }

  update(dt: number, blockers: readonly Blocker[] = []): void {
    const wp: DrivePoint | undefined = this.path[0];
    // Looks along where it is heading and along where the next waypoint lies, so a corner doesn't swing it into something it hadn't faced yet.
    const toward = wp ? headingTo(this.x, this.z, wp.x, wp.z) : this.yaw;
    const holds = blockers.filter((b) => b.hold);
    const turning = Math.abs(wrap(toward - this.yaw)) > 0.2;
    this.held = holds.length > 0 && (this.inTheWay(holds) || (turning && this.inTheWay(holds, toward)));
    this.blocked = this.held || (this.ignoring > 0 ? false : this.inTheWay(blockers) || (turning && this.inTheWay(blockers, toward)));
    if (this.ignoring > 0) this.ignoring -= dt;
    this.waited = this.blocked && this.speed < 0.3 ? this.waited + dt : 0;
    if (this.waited > this.patience && !this.held) {
      this.ignoring = 8; // held up too long by something that is not moving: edge past it
      this.waited = 0;
    }
    let want = 0;
    const was = this.yaw;
    if (wp) {
      const dist = Math.hypot(wp.x - this.x, wp.z - this.z);
      const turn = wrap(headingTo(this.x, this.z, wp.x, wp.z) - this.yaw);
      want = wp.speed ?? this.cruise;
      if (Math.abs(turn) > 0.5) want = Math.min(want, 3.5); // round a corner slowly
      if (wp.stop) want = Math.min(want, Math.sqrt(2 * this.brake * 0.6 * Math.max(0, dist - 0.3)) + 0.4);
      if (this.blocked) want = 0;
      const rate = Math.max(this.speed, 1.5) / this.radius;
      this.yaw = wrap(this.yaw + clamp(turn, -rate * dt, rate * dt));
      if (dist < (wp.stop ? 0.6 : 2.2) || (wp.stop && this.speed < 0.2 && dist < 1.5)) {
        this.path.shift();
        if (wp.stop) {
          this.speed = 0;
          want = 0;
        }
      }
    }
    this.speed = this.speed < want ? Math.min(want, this.speed + this.accel * dt) : Math.max(want, this.speed - this.brake * dt);
    const gone = this.speed * dt;
    this.x += Math.sin(this.yaw) * gone;
    this.z += Math.cos(this.yaw) * gone;
    // It turns to each waypoint in a frame or two, so the turn is eased over the distance it goes: stood still, its wheels stay as they were.
    if (gone > 0) this.bend += (clamp(wrap(this.yaw - was) / gone, -1 / this.radius, 1 / this.radius) - this.bend) * Math.min(1, gone / STEER_OVER);
  }
}

/** A weighted pick from `kinds` (LANE_KINDS unless given): [id, kind]. */
export function pickKind(random: () => number, kinds: Record<string, TrafficKind> = LANE_KINDS): [string, TrafficKind] {
  const total = Object.values(kinds).reduce((s, k) => s + k.weight, 0);
  let r = random() * total;
  for (const [id, k] of Object.entries(kinds)) {
    r -= k.weight;
    if (r <= 0) return [id, k];
  }
  return Object.entries(kinds)[0];
}

/** One of a kind's paints, by a draw `r` of 0 to 1, and the registration that goes with it. */
export function paintOf(kind: Pick<TrafficKind, 'colours' | 'regs'>, r: number): { colour: number, reg: string } {
  const i = Math.floor(r * kind.colours.length);
  return { colour: kind.colours[i], reg: kind.regs[i] };
}

const exponential = (random: () => number, mean: number): number => -Math.log(1 - random() * 0.999) * mean;

/**
 * Where the lane and the drive are, from the layout: `lane` { x, halfWidth, minZ, maxZ }, `gate` { x, z } (where the drive meets the lane),
 * `road` { z, halfWidth, fromX } the drive, `over` its cattle grid, `barn` the stopping spot and the door the visitors go to, `turn` the loop to turn round in.
 */
export type VisitLayout = Parameters<typeof roadNetwork>[0] & {
  publicLane: { x: number, halfWidth: number, minZ?: number, maxZ?: number },
  road: { z: number, halfWidth: number, fromX: number, grid: { x: number } },
  barn: { x: number, z: number, yaw?: number, halfX: number },
};

function placesOf(layout: VisitLayout) {
  const lane = layout.publicLane;
  const road = layout.road;
  // The drive (#568) is open to the lane over its cattle grid: no gate, so the visitor goes straight in, and `gate` is only where it meets the lane.
  const gate = { x: lane.x, z: road.z };
  const barn = layout.barn;
  const frame = barnFrame(layout); // the places below are written for a barn whose doors face east: they turn with it
  const at = (dx: number, dz: number): XZ => frame.toWorld(barn.x + dx, barn.z + dz);
  return {
    lane,
    lanes: roadNetwork(layout), // the lane's route in and out is asked of the road network (world/roads.ts)
    route: laneRoutes(roadNetwork(layout), gate.z),
    gate,
    road,
    over: { x: road.grid.x, z: road.z }, // the drive's cattle grid, which a visitor drives over
    // The barn's big doors face out onto the yard, measured in the barn's own frame (`at`); the bell is by the doors. The vehicle stops out
    // from the door, facing the barn, and turns round clear of it.
    stop: at(14, 7.5),
    door: at(barn.halfX + 1.8, 2.6), // where the driver goes
    parcel: at(barn.halfX + 1.4, 4.2),
    turn: { z0: at(14, 7.5).z, z1: at(14, 7.5).z + 9, r: 4.5, dx: 3 }, // a loop as wide as the vehicle's own turning circle (4 m) needs, or it orbits a waypoint it cannot reach
    // The tuner's rig: her Crag stops where the other visitors do, facing west, and the trailer stands behind it.
    rig: rigSite({ ...at(14, 7.5), yaw: -Math.PI / 2 }),
  };
}

/** Where the lane, the drive and the barn's visiting places are: see `visitPlaces`. */
export type VisitPlaces = ReturnType<typeof placesOf>;

/** Where the lane and the drive are, and the visitors' places, from the layout: as `placesOf` above says. */
export function visitPlaces(layout: VisitLayout): VisitPlaces {
  return placesOf(layout);
}

/**
 * How a visitor comes in and goes out along the lane, from the road network (#687): `in(from)` is { start, path } (where it appears and the waypoints to the
 * stretch before the drive; `from` +1 from the north, -1 from the south) and `out(to, north)` the waypoints on from the drive. With an A-road it comes in from
 * the A-road's end and goes out by the bend and the junction onto it (up it if `north`, else down it) or off the lane's south end; without, between the lane's ends.
 */
export function laneRoutes(net: RoadNetwork, driveZ: number): { in(from: number): { start: XZ, path: DrivePoint[] }, out(to: number, north?: boolean): DrivePoint[] } {
  const lane = net.road('lane');
  const aRoad = net.road('aRoad');
  const s = lane && aRoad ? sAlong(aRoad, lane.samples[0].x, lane.samples[0].z) : 0;
  return {
    in(from: number): { start: XZ, path: DrivePoint[] } {
      if (!aRoad) return { start: net.lanePath('lane', from, 10)[0], path: [] };
      const pts = [...(from > 0 ? aRoadIn(net, s, true) : []), ...laneApproach(net, from, driveZ)];
      const [first] = pts;
      const start = from > 0 ? first : { x: first.x, z: first.z - (first.tz ?? 0) * 10 };
      return { start, path: pts.slice(1) };
    },
    out(to: number, north = true): DrivePoint[] {
      if (!aRoad) return [net.lanePath('lane', to, 20)[1]];
      const pts = laneDeparture(net, to, driveZ);
      return to > 0 ? [...pts, pastEnd(pts, 30)] : [...pts, ...aRoadOut(net, s, north)];
    },
  };
}

/** The lane x for a vehicle heading `dir` (+1 south, towards +z, -1 north): the left of the road, as it is here. */
export const laneX = (lane: { x: number, halfWidth: number }, dir: number): number => lane.x + (dir > 0 ? 1 : -1) * lane.halfWidth * KEEP_LEFT;

/**
 * The steps of one visit, in order: in over the drive's cattle grid, to the barn and back out the same way. `from` is the way it comes in
 * (+1 heading south, -1 north), `to` the way it leaves. Steps: drive { path }, exit / enter (the driver gets out or in), walk { to },
 * wait { seconds, event }, stay.
 */
export function planVisit({ places, from, to, does, farmSpeed, north = true }: {
  places: VisitPlaces, from: number, to: number, does: string, farmSpeed: number, north?: boolean, leaveOpen?: boolean,
}): VisitStep[] {
  const { lane, road, stop, door, turn, over } = places;
  const entry = places.route.in(from).path; // along the lane from where it appears (the A-road's end, or the lane's end)
  const exit = places.route.out(to, north); // and out along it the way it came or the other way, to where it leaves the map
  const steps: VisitStep[] = [];
  const sp = (p: DrivePoint): DrivePoint => ({ ...p, speed: farmSpeed });
  // In along the lane, turn across it into the drive and over the grid, and along the drive on the left (heading west, that is the south side).
  const inZ = road.z + 1;
  steps.push({
    type: 'drive',
    path: [
      ...entry,
      { x: laneX(lane, from), z: road.z - from * 16 },
      { x: lane.x - 0.8, z: road.z - from * 6, speed: 5 },
      { x: lane.x - 6, z: road.z + 1, speed: 5 },
      sp({ x: over.x + 4, z: road.z + 1, speed: 3 }),
      sp({ x: over.x - 4, z: road.z + 1, speed: 3 }),
      sp({ x: road.fromX + 6, z: inZ }),
    ],
  });
  steps.push({
    type: 'drive',
    path: [
      sp({ x: road.fromX - 6, z: inZ }), // on past the drive's end into the yard
      sp({ x: (road.fromX + stop.x) / 2 + 10, z: (inZ + stop.z) / 2 - 2 }),
      { x: stop.x + 8, z: stop.z, speed: 4 },
      { ...stop, stop: true },
    ],
  });
  const van = { ...stop, yaw: headingTo(stop.x + 8, stop.z, stop.x, stop.z) };
  // The tuner (#1507) steps down out of the cab and back up into it as Bev does, stepping clear of the driver's door as it shuts (postRound.js `cabOut`).
  const cab = vanToWorld(van, VAN_SPOTS.clear.lx, VAN_SPOTS.clear.lz);
  if (does === 'parcel') {
    // The post (#122): she gets out, takes the parcel from the back, leaves it at the barn door and gets back in (postRound.js).
    steps.push(...postSteps(van, door));
  } else {
    steps.push({ type: 'event', event: 'arrived' });
    steps.push(...(does === 'stay' ? cabOut(van) : [{ type: 'exit' }]));
  }
  if (does === 'stay') {
    // Sets up and stays by the trailer until she is sent home, then packs up and gets back in.
    steps.push({ type: 'walk', to: [places.rig.stand] });
    steps.push({ type: 'stay', event: 'setUp', at: places.rig.stand });
    steps.push({ type: 'event', event: 'packUp' });
  } else if (does !== 'parcel') {
    steps.push({ type: 'walk', to: [door] });
    steps.push({ type: 'wait', seconds: 'chatSeconds', event: 'chat', at: door });
  }
  if (does === 'stay') {
    steps.push({ type: 'walk', to: [cab] });
    steps.push(...cabIn(van));
    steps.push({ type: 'event', event: 'started' }); // the engine on and the handbrake off
  } else if (does !== 'parcel') {
    steps.push({ type: 'walk', to: [{ x: stop.x - 0.2, z: stop.z - 1.4 }] });
    steps.push({ type: 'enter' });
  }
  // Round the loop to face east again, and back out along the road on the other side.
  const cx = stop.x - turn.dx;
  const mid = (turn.z0 + turn.z1) / 2;
  steps.push({
    type: 'drive',
    path: [
      { x: cx, z: turn.z0, speed: 4 },
      { x: cx - turn.r, z: mid, speed: 3.5 },
      { x: cx, z: turn.z1, speed: 4 },
      { x: stop.x + 6, z: turn.z1 - 1, speed: 5 },
      sp({ x: (road.fromX + stop.x) / 2, z: (road.z - 1 + stop.z) / 2 }),
      sp({ x: road.fromX + 6, z: road.z - 1 }),
    ],
  });
  // Back along the drive on its north side, over the grid and out onto the lane.
  steps.push({
    type: 'drive',
    path: [
      sp({ x: over.x - 4, z: road.z - 1, speed: 3 }),
      sp({ x: over.x + 4, z: road.z - 1, speed: 3 }),
      { x: lane.x - 5, z: road.z - 1, speed: 5 },
      { x: laneX(lane, to) - to * 0.3, z: road.z + to * 6, speed: 5 },
      { x: laneX(lane, to), z: road.z + to * 18 },
      ...exit,
    ],
  });
  return steps;
}

/**
 * One visit under way. `gate` is told in ctx on each update: { isOpen, set(open) -> boolean }. The vehicle is `drive`; the driver is `driver`
 * ({ mode: 'seat' | 'foot', x, z, heading, walking }). Events come back from update(): arrived, parcel, chat, setUp, packUp, gate (opened/shut), honk, leftOpen, done.
 * A `stay` step holds the driver at her spot until ctx.stayOver is true.
 */
export class Visit {
  declare kind: VisitorKind;
  declare postParams: PostParams;
  declare doors: Record<string, number>;
  declare waved: Record<string, number | undefined>;
  declare waving: number;
  declare reg: string;
  declare colour: number | undefined;
  declare params: TrafficParams;
  declare places: VisitPlaces;
  declare leaveOpen: boolean | undefined;
  declare from: number;
  declare model: string;
  declare steps: VisitStep[];
  declare drive: Drive;
  declare driver: VisitDriver;
  declare step: number;
  declare t: number;
  declare openedByVisitor: boolean;
  declare done: boolean;
  declare clock?: number;
  declare honkedAt?: number;
  declare tookParcel?: boolean;

  constructor({ kind, places, from, to, leaveOpen, params, colour, reg = null, north = true, steps = null, postParams = DEFAULT_POST_PARAMS }: {
    kind: VisitorKind, places: VisitPlaces, from: number, to: number, leaveOpen?: boolean, params: TrafficParams, colour?: number, reg?: string | null,
    north?: boolean, steps?: VisitStep[] | null, postParams?: PostParams,
  }) {
    this.kind = kind;
    this.postParams = postParams;
    this.doors = { driver: 0, back: 0 }; // how open the post's Crag's doors are, 0..1 (postieView.ts swings them)
    this.waved = {}; // who the post's driver has waved at, and when
    this.waving = 0; // s left of a wave
    this.reg = reg ?? VISITOR_KINDS[kind].regs[0];
    this.colour = colour;
    this.params = params;
    this.places = places;
    this.leaveOpen = leaveOpen;
    this.from = from;
    const spec = VISITOR_KINDS[kind];
    this.model = spec.model;
    this.steps = steps ?? planVisit({ places, from, to, does: spec.does, leaveOpen, farmSpeed: params.farmSpeed, north }); // a visitor with a route of her own brings it (the mover's)
    const start = places.route.in(from).start;
    this.drive = new Drive({ x: start.x, z: start.z, yaw: from > 0 ? 0 : Math.PI, speed: 10, cruise: 12 });
    this.driver = { mode: 'seat', x: 0, z: 0, heading: 0, walking: false, action: null, carrying: false };
    this.step = -1;
    this.t = 0;
    this.openedByVisitor = false;
    this.done = false;
    this.next();
  }

  get current(): VisitStep | null {
    return this.steps[this.step] ?? null;
  }

  /** A param of the visit's, by name, from the traffic's or the post's. */
  param(name: string | number | undefined): number {
    if (typeof name !== 'string') return name ?? NaN; // (a step's own number, or none, which compares as nothing)
    const v = prop(this.params, name) ?? prop(this.postParams, name);
    return typeof v === 'number' ? v : NaN;
  }

  /**
   * Starts the visit already stood at the barn, as if just arrived (the debug panel and the scene: to look at the van and its driver without waiting for it
   * to come up the drive). Skips the drive in.
   */
  parkAtBarn(): boolean {
    const i = this.steps.findIndex((s) => s.type === 'event' && s.event === 'arrived');
    if (i < 0) return false;
    const drives = this.steps.slice(0, i).filter((s) => s.type === 'drive');
    const path = drives[drives.length - 1].path;
    if (!path) throw new TypeError('a drive step with no path'); // reading its length threw
    const stop = path[path.length - 1];
    const prev = path[path.length - 2] ?? { x: stop.x + 1, z: stop.z };
    Object.assign(this.drive, { x: stop.x, z: stop.z, yaw: headingTo(prev.x, prev.z, stop.x, stop.z), speed: 0 });
    this.drive.go([]);
    this.step = i - 1;
    this.next();
    return true;
  }

  next(): void {
    this.step++;
    this.t = 0;
    const s = this.current;
    if (!s) return;
    if (s.type === 'drive') this.drive.go(s.path ?? []);
    else this.drive.speed = 0; // anything but driving has the vehicle stood
  }

  /** The place beside the vehicle's driver door that she climbs out at, and the seat she climbs back into. */
  doorSpot(): XZ {
    const d = this.drive;
    return { x: d.x - Math.cos(d.yaw) * 1.45, z: d.z + Math.sin(d.yaw) * 1.45 };
  }

  /** Walks the driver towards (x, z); true once there. */
  walkTo(dt: number, x: number, z: number): boolean {
    const d = this.driver;
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.15) {
      d.walking = false;
      return true;
    }
    d.heading = Math.atan2(dx, dz);
    const step = Math.min(dist, 1.5 * dt);
    d.x += (dx / dist) * step;
    d.z += (dz / dist) * step;
    d.walking = true;
    return false;
  }

  update(dt: number, ctx: TrafficCtx): VisitEvent[] {
    const events: VisitEvent[] = [];
    if (this.done) return events;
    const s = this.current;
    if (!s) {
      this.done = true;
      events.push({ type: 'done' });
      return events;
    }
    this.t += dt;
    if (this.waving > 0) this.waving = Math.max(0, this.waving - dt);
    if (s.type === 'drive') {
      this.drive.update(dt, ctx.blockers ?? []);
      if (this.kind === 'post' && ctx.watchers && this.waving <= 0) {
        // She waves as she goes by you or a girl (postRound.js `waveAt`), out of her window.
        const now = (this.clock = (this.clock ?? 0) + dt);
        const who = waveAt({ drive: this.drive, watchers: ctx.watchers, waved: this.waved, now, p: this.postParams });
        if (who) {
          this.waved[who.id] = now;
          this.waving = this.postParams.waveSeconds;
          events.push({ type: 'wave', at: who.id, x: this.drive.x, z: this.drive.z });
        }
      } else if (this.kind === 'post') this.clock = (this.clock ?? 0) + dt;
      if (this.drive.waited > this.params.honkAfter && (this.honkedAt === undefined || this.t - this.honkedAt > 6)) {
        this.honkedAt = this.t;
        events.push({ type: 'honk', x: this.drive.x, z: this.drive.z });
      }
      if (this.drive.arrived) {
        this.next();
      }
    } else if (s.type === 'event') {
      events.push({ type: s.event, x: this.drive.x, z: this.drive.z });
      this.next();
    } else if (s.type === 'exit') {
      const at = this.doorSpot();
      Object.assign(this.driver, { mode: 'foot', x: at.x, z: at.z, heading: this.drive.yaw });
      this.next();
    } else if (s.type === 'enter') {
      this.driver.mode = 'seat';
      this.driver.walking = false;
      this.next();
    } else if (s.type === 'walk') {
      const to = s.to ?? [];
      const leg = (s.leg ??= 0);
      if (this.walkTo(dt, to[leg].x, to[leg].z) && (s.leg = leg + 1) >= to.length) {
        s.leg = 0;
        this.next();
      }
    } else if (s.type === 'act') {
      this.act(dt, s, events);
    } else if (s.type === 'wait') {
      this.driver.walking = false;
      const secs = this.param(s.seconds);
      if (this.t === dt) events.push({ type: s.event, x: atOf(s).x, z: atOf(s).z });
      const held = s.hold && ctx.holdAtDoor && this.t < secs + this.param(s.hold); // a word at the door keeps her, for a while
      if (this.t >= secs && !held) this.next();
    } else if (s.type === 'stay') {
      this.driver.walking = false;
      if (this.t === dt) events.push({ type: s.event, x: atOf(s).x, z: atOf(s).z });
      if (ctx.stayOver) this.next();
    } else if (s.type === 'gate') this.gateStep(dt, s, ctx, events);
    return events;
  }

  /**
   * One of the post driver's acts (postRound.js `postSteps`): she stands at `at` (or in the seat, at the end of climbing in) while it runs, the van's doors
   * follow their curves, and `driver.action` says what she is doing and how far through it (`k`, 0..1) for the view to pose her.
   */
  act(dt: number, s: VisitStep, events: VisitEvent[]): void {
    const d = this.driver;
    const secs = this.param(s.seconds);
    const k = Math.min(1, this.t / Math.max(0.01, secs));
    if (this.t === dt) {
      // Stood by the cab she faces it (the girls' step in starts and the step out ends that way); at the back doors she faces them.
      if (s.act === 'climbOut') Object.assign(d, { mode: 'foot', x: atOf(s).x, z: atOf(s).z });
      if (s.act === 'climbOut' || s.act === 'climbIn') d.heading = this.drive.yaw + Math.PI / 2;
      else if (s.act !== 'putDown') d.heading = this.drive.yaw;
      if (s.startEvent) events.push({ type: s.startEvent, x: this.drive.x, z: this.drive.z });
    }
    d.action = { kind: s.act, k };
    // Stepping back from the cab's door or up to it, she walks between the act's spots, facing the way she goes (postRound.js `actSpot`).
    const from = s.from;
    const spot = from || s.into ? actSpot({ at: atOf(s), from, move: s.move, into: s.into, back: s.back }, k) : null;
    d.walking = !!spot?.walking;
    d.backwards = !!spot?.backwards;
    if (spot) Object.assign(d, { x: spot.x, z: spot.z });
    if (spot?.walking && from) d.heading = Math.atan2(atOf(s).x - from.x, atOf(s).z - from.z);
    for (const [door, curve] of Object.entries(s.doors ?? {})) this.doors[door] = doorAt(curve, k);
    if (k >= 1) {
      d.backwards = false;
      if (s.carry !== undefined) d.carrying = s.carry;
      if (s.carry) this.tookParcel = true; // the top parcel is out of the van's stack
      if (s.seat) d.mode = 'seat';
      d.action = null;
      if (s.endEvent) events.push({ type: s.endEvent, x: s.at?.x ?? this.drive.x, z: s.at?.z ?? this.drive.z });
      this.next();
    }
  }

  /** Gets out, walks to the gate, swings it, walks back and gets in. Skipped if the gate is already as asked (an `if: 'shut'` one only when shut). */
  gateStep(dt: number, s: VisitStep, ctx: TrafficCtx, events: VisitEvent[]): void {
    const d = this.driver;
    const g = s.gate ? ctx.gates?.[s.gate] : ctx.gate;
    if (!g) return this.next(); // a gate this stand-in world has not got
    if (!s.phase) {
      const needed = g.isOpen !== s.open && (s.if !== 'shut' || !g.isOpen);
      if (!needed) return this.next();
      s.phase = 'out';
      const at = this.doorSpot();
      Object.assign(d, { mode: 'foot', x: at.x, z: at.z, heading: this.drive.yaw });
    }
    if (s.phase === 'out') {
      if (this.walkTo(dt, atOf(s).x, atOf(s).z)) {
        s.phase = 'swing';
        s.swungAt = this.t;
        if (g.set(!!s.open)) {
          events.push({ type: 'gate', open: s.open, which: s.gate ?? 'road' });
          if (s.open && !s.gate) this.openedByVisitor = true;
        } else s.phase = 'back'; // something in the way of shutting it: leave it
      }
    } else if (s.phase === 'swing') {
      d.walking = false;
      if (this.t - (s.swungAt ?? NaN) > (ctx.swingSeconds ?? NaN)) s.phase = 'back';
    } else if (s.phase === 'back') {
      const at = this.doorSpot();
      if (this.walkTo(dt, at.x, at.z)) {
        d.mode = 'seat';
        d.walking = false;
        s.phase = null;
        s.done = true;
        this.next();
      }
    }
  }
}

/** The lane's traffic and the visitors: when the next vehicle goes by, when a visitor sets out, and what is on the lane now. */
/** Something going by: on the lane (a `Drive`), or on Back Lane or the A-road (a `LaneDrive`). */
export interface TrafficVehicle {
  id: number; kind: string; model: string; colour: number; reg: string; dir: number; drive: Drive | LaneDrive; passed: boolean; aRoad?: boolean; backLane?: boolean;
}

/** What the traffic says happened, and the visit's own events. */
export type TrafficEvent = VisitEvent | { type: 'pass' | 'gone', vehicle: TrafficVehicle } | { type: 'visit' | 'visitEnded', visit: Visit };

/** What a body is asked for before it is dealt: whether it is built (trafficView.ts). */
export interface BodyAsk { model: string; colour: number | undefined; reg?: string; visitor?: VisitorKind }

/** The lane, which a farm with an A-road has. */
function laneOf(places: VisitPlaces): NonNullable<ReturnType<RoadNetwork['road']>> {
  const lane = places.lanes.road('lane');
  if (!lane) throw new TypeError('an A-road with no lane to meet it'); // reading its samples threw
  return lane;
}

/** A visitor's paints, for one with more than one. */
function coloursOf(spec: VisitorSpec): number[] {
  if (!spec.colours) throw new TypeError(`a ${spec.model} visitor with no paint`); // reading its paint threw
  return spec.colours;
}

const isVisitorKind = (k: unknown): k is VisitorKind => typeof k === 'string' && Object.hasOwn(VISITOR_KINDS, k);

export class Traffic {
  declare places: VisitPlaces;
  declare p: TrafficParams;
  declare postParams: PostParams;
  declare postDay: number | null;
  declare day: number | null;
  declare random: () => number;
  declare vehicles: TrafficVehicle[];
  declare visit: Visit | null;
  declare clock: number;
  declare nextPass: number;
  declare backRoad: ReturnType<RoadNetwork['road']> | null;
  declare backAll: LaneDrive[];
  declare backHeld: TrafficVehicle[];
  declare nextBack: number;
  declare aRoad: ReturnType<RoadNetwork['road']> | null;
  declare junctionS: number;
  declare aAll: LaneDrive[];
  declare nextARoad: number;
  declare nextVisit: number;
  declare count: number;
  declare forcedVisit: VisitorKind | null;
  declare ready: (body: BodyAsk) => boolean;

  constructor({ places, params = DEFAULT_TRAFFIC_PARAMS, random, postParams = DEFAULT_POST_PARAMS }: {
    places: VisitPlaces, params?: TrafficParams, random: () => number, postParams?: PostParams,
  }) {
    this.places = places;
    this.p = params;
    this.postParams = postParams;
    this.postDay = null; // the farm's day the post last called: it comes once a day (#122)
    this.day = null; // today, told by the host
    this.random = random;
    this.vehicles = []; // going by: { id, kind, colour, dir, drive }
    this.visit = null;
    this.clock = 0;
    this.nextPass = exponential(random, Math.max(1, params.passEvery)) * 0.5;
    this.nextVisit = params.firstVisit + exponential(random, Math.max(1, params.visitEvery) * 0.5); // before the newer roads' draws, so a seed's first visitor comes when she always has (#1019)
    this.backRoad = places.lanes?.road?.('backLane') ?? null; // Back Lane, on the new farm
    this.backAll = []; // the vehicles on it, which watch each other for meeting on the single track
    this.backHeld = []; // dealt but not yet on it: the end they come in at has one going their way too near it (#1015)
    this.aRoad = places.lanes?.road?.('aRoad') ?? null; // the A-road, on the new farm: where the lane meets it, and the traffic on it
    this.junctionS = this.aRoad ? sAlong(this.aRoad, laneOf(places).samples[0].x, laneOf(places).samples[0].z) : 0;
    this.aAll = [];
    this.nextARoad = 3 + random() * 9;
    this.nextBack = this.backRoad ? exponential(random, Math.max(1, params.backEvery)) * 0.5 : Infinity; // no draw on a farm without one
    this.count = 0;
    this.forcedVisit = null;
    this.ready = () => true; // ({ model, colour, reg, visitor }) => whether its body is built: what the timers deal waits for it (trafficView.ts, #1783)
  }

  /**
   * Sets a vehicle off along the lane now (the debug panel's button, and the timer). `kind` a LANE_KINDS id, or random. On the new farm it comes in from the
   * A-road (up or down it), follows the lane round its bend and out of the south end, or the other way; on today's, between the lane's two ends.
   */
  spawnPass(kind?: string, { waitReady = false }: { waitReady?: boolean } = {}): TrafficVehicle | null {
    const [id, spec] = kind && LANE_KINDS[kind] ? [kind, LANE_KINDS[kind]] : pickKind(this.random);
    const dir = this.random() < 0.5 ? 1 : -1;
    const p = this.p;
    const speed = spec.speed === 'tractor' ? p.tractorSpeed : p.laneSpeedMin + this.random() * Math.max(0, p.laneSpeedMax - p.laneSpeedMin);
    let path: DrivePoint[];
    let start: XZ;
    if (this.aRoad) {
      const route = passRoute(this.places.lanes, dir, this.junctionS, this.random() < 0.5);
      [start] = route;
      path = route.slice(1).map((q) => ({ x: q.x, z: q.z, speed }));
    } else {
      const [from, to] = this.places.lanes.lanePath('lane', dir, [12, 30]);
      start = from;
      path = [{ x: to.x, z: to.z, speed }];
    }
    const drive = new Drive({ x: start.x, z: start.z, yaw: path[0] ? headingTo(start.x, start.z, path[0].x, path[0].z) : dir > 0 ? 0 : Math.PI, speed, cruise: speed });
    drive.go(path);
    const { colour, reg } = paintOf(spec, this.random());
    if (waitReady && !this.ready({ model: spec.model, colour, reg })) return null;
    const v = { id: ++this.count, kind: id, model: spec.model, colour, reg, dir, drive, passed: false };
    this.vehicles.push(v);
    return v;
  }

  /** Sets a vehicle off down the A-road now (the debug panel's button, and the timer): from either end, at 50 to 60 mph, drawn only. Null where there is no A-road. */
  spawnARoad(kind?: string, dir: number = this.random() < 0.5 ? 1 : -1, { waitReady = false }: { waitReady?: boolean } = {}): TrafficVehicle | null {
    const aRoad = this.aRoad;
    if (!aRoad) return null;
    const [id, spec] = kind && A_ROAD_KINDS[kind] ? [kind, A_ROAD_KINDS[kind]] : pickKind(this.random, A_ROAD_KINDS);
    const p = this.p;
    const speed = p.aRoadSpeedMin + this.random() * Math.max(0, p.aRoadSpeedMax - p.aRoadSpeedMin);
    const drive = new LaneDrive({ id: this.count + 1, road: aRoad, all: [], dir, speed });
    const { colour, reg } = paintOf(spec, this.random());
    if (waitReady && !this.ready({ model: spec.model, colour, reg })) return null;
    const v = { id: ++this.count, kind: id, model: spec.model, colour, reg, dir, drive, passed: true, aRoad: true };
    this.vehicles.push(v);
    return v;
  }

  /**
   * Sets a vehicle off round Back Lane now, from one end or the other (new farm only). `kind` a LANE_KINDS id, or random. Null where there is no Back Lane.
   * If one going the same way has only just left that end, it is held off the road until that one is its following distance on (`backEndClear`), so it is
   * never dealt on top of it.
   */
  spawnBackLane(kind?: string, dir: number = this.random() < 0.5 ? 1 : -1, { waitReady = false }: { waitReady?: boolean } = {}): TrafficVehicle | null {
    const backRoad = this.backRoad;
    if (!backRoad) return null;
    const [id, spec] = kind && LANE_KINDS[kind] ? [kind, LANE_KINDS[kind]] : pickKind(this.random);
    const p = this.p;
    const speed = spec.speed === 'tractor' ? Math.min(p.tractorSpeed, p.backSpeedMax) : p.backSpeedMin + this.random() * Math.max(0, p.backSpeedMax - p.backSpeedMin);
    const drive = new LaneDrive({ id: this.count + 1, road: backRoad, all: this.backAll, dir, speed });
    const { colour, reg } = paintOf(spec, this.random());
    if (waitReady && !this.ready({ model: spec.model, colour, reg })) return null;
    const v = { id: ++this.count, kind: id, model: spec.model, colour, reg, dir, drive, passed: true, backLane: true };
    this.backHeld.push(v);
    this.releaseBackLane();
    return v;
  }

  /** Puts each held Back Lane vehicle on the road once its end is clear, in the order they were dealt at each end. */
  releaseBackLane(): void {
    const waiting = new Set<number>(); // the ends with one still held, which those behind it wait behind
    this.backHeld = this.backHeld.filter((v) => {
      if (waiting.has(v.dir) || !(v.drive instanceof LaneDrive) || !this.backEndClear(v.drive)) {
        waiting.add(v.dir);
        return true;
      }
      this.putOnBackLane(v);
      return false;
    });
  }

  /** Whether `drive`, at its end of Back Lane, has its following distance to every vehicle there going its way: `followGap` plus `followTime` a m/s. */
  backEndClear(drive: LaneDrive): boolean {
    const { followGap, followTime } = drive.p;
    return this.backAll.every((o) => o.dir !== drive.dir || (o.s - drive.s) * drive.dir >= followGap + drive.cruise * followTime);
  }

  putOnBackLane(v: TrafficVehicle): void {
    if (v.drive instanceof LaneDrive) this.backAll.push(v.drive); // (a Back Lane vehicle's always is)
    this.vehicles.push(v);
  }

  /**
   * Sets a visitor off now, if there is not one: `kind` 'post' or 'neighbour', or random (the post only if it hasn't called today). `leaveOpen` forces the
   * gate's fate; `parked` starts it stood at the barn, just arrived (`Visit.parkAtBarn`).
   */
  startVisit(kind?: string, leaveOpen?: boolean, { parked = false, waitReady = false }: { parked?: boolean, waitReady?: boolean } = {}): Visit | null {
    if (this.visit) return null;
    const dealt = this.random() < this.p.postShare && postDueToday(this.postDay, this.day ?? NaN) ? 'post' : 'neighbour';
    const asked = isVisitorKind(kind) ? kind : null;
    const k: VisitorKind = asked && VISITOR_KINDS[asked].dealt === false ? 'post' : asked ?? dealt;
    const spec = VISITOR_KINDS[k];
    const paint = spec.colours ? Math.floor(this.random() * spec.colours.length) : 0; // each neighbour's car is one paint with one reg, so there are few to build
    const colour = spec.colour ?? coloursOf(spec)[paint];
    if (waitReady && !this.ready({ model: spec.model, colour, reg: spec.regs[paint % spec.regs.length], visitor: k })) return null;
    if (k === 'post') this.postDay = this.day;
    const from = this.random() < 0.5 ? 1 : -1;
    const to = this.random() < 0.5 ? 1 : -1;
    const north = this.random() < 0.5; // turning onto the A-road, up it or down it
    this.visit = new Visit({
      kind: k,
      places: this.places,
      from,
      to,
      north,
      leaveOpen: leaveOpen ?? this.random() < this.p.leftOpenChance,
      params: this.p,
      colour,
      reg: spec.regs[paint % spec.regs.length],
      postParams: this.postParams,
    });
    if (parked) this.visit.parkAtBarn();
    return this.visit;
  }

  /**
   * Moves everything on. ctx: darkness (0..1), blockers ([{ x, z }]: you, the quads, the girls), gate ({ isOpen, set }), gates ({ grid: the same, for the gate by the cattle grid }), swingSeconds.
   * Returns events: { type: 'pass', vehicle } when one goes by the gate, { type: 'gone', vehicle }, { type: 'visit', visit } as one sets
   * off, and the visit's own.
   */
  update(dt: number, ctx: TrafficCtx): TrafficEvent[] {
    const events: TrafficEvent[] = [];
    const p = this.p;
    this.clock += dt;
    const quiet = 1 + (p.nightQuiet - 1) * (ctx.darkness ?? 0);
    if (this.backHeld.length) this.releaseBackLane();
    if (this.backRoad && p.backEvery > 0 && this.backAll.length + this.backHeld.length < 3) {
      this.nextBack -= dt;
      if (this.nextBack <= 0) {
        this.spawnBackLane(undefined, undefined, { waitReady: true });
        this.nextBack = exponential(this.random, p.backEvery * quiet);
      }
    }
    if (this.aRoad && p.aRoadEvery > 0 && this.vehicles.filter((v) => v.aRoad).length < 8) {
      this.nextARoad -= dt;
      if (this.nextARoad <= 0) {
        this.spawnARoad(undefined, undefined, { waitReady: true });
        this.nextARoad = p.aRoadEvery * quiet * (0.4 + this.random() * 1.2); // 5 to 20 s at the default
      }
    }
    if (p.passEvery > 0 && this.vehicles.filter((v) => !v.backLane && !v.aRoad).length < 3) {
      this.nextPass -= dt;
      if (this.nextPass <= 0) {
        this.spawnPass(undefined, { waitReady: true });
        this.nextPass = exponential(this.random, p.passEvery * quiet);
      }
    }
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      v.drive.update(dt, ctx.blockers ?? []);
      if (!v.passed && Math.abs(v.drive.x - this.places.gate.x) < 30 && Math.abs(v.drive.z - this.places.gate.z) < v.drive.speed * dt + 1) {
        v.passed = true;
        events.push({ type: 'pass', vehicle: v });
      }
      if (v.drive.arrived) {
        if (v.backLane && v.drive instanceof LaneDrive) this.backAll.splice(this.backAll.indexOf(v.drive), 1);
        this.vehicles.splice(i, 1);
        events.push({ type: 'gone', vehicle: v });
      }
    }
    if (!this.visit && p.visitEvery > 0 && this.clock > p.firstVisit) {
      this.nextVisit -= dt;
      if (this.nextVisit <= 0 && (ctx.darkness ?? 0) < 0.7 && !ctx.holdVisits) {
        const v = this.startVisit(undefined, undefined, { waitReady: true });
        if (v) events.push({ type: 'visit', visit: v });
        this.nextVisit = exponential(this.random, p.visitEvery);
      }
    }
    const visit = this.visit;
    if (visit) {
      for (const e of visit.update(dt, ctx)) {
        events.push(e);
        if (e.type === 'done') {
          events.push({ type: 'visitEnded', visit });
          this.visit = null;
        }
      }
    }
    return events;
  }
}
