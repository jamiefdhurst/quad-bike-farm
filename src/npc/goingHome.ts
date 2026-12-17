// Going home (#100): calling it a day at the wall calendar sends the girls home before the recap. Each takes her own car off the pad by the Dutch
// barn, down the drive over the cattle grid and away down the public lane (or round Back Lane, or onto the A-road); a girl you gave a lift that morning (her car isn't here) goes and sits in
// your car to wait for you instead. Pure: the game says where each girl is and acts on the events; the driving is HerDrive's `park` route.
// Jess's speed on the way out is her own in carGo.js (she gives it everything), and Amy tuts at it. Tested in tests/goingHome.test.js.

import { roadNetwork, type RoadDef, type RoadNetwork } from '../world/roads.ts';
import { laneDeparture, aRoadOut, junctionSOf } from '../world/laneRoutes.ts';

export const DEFAULT_GOING_HOME_PARAMS = {
  giveUpAfter: 360, // seconds before a girl who still hasn't got away is counted gone anyway (stuck, or a very long walk to the pad)
  againAfter: 4, // seconds a girl on her way to her car can stand about (sent while getting off something, or her drive ended short) before she is sent again (#1493)
  laneZ: 95, // how far down the public lane (z) her route runs: past this she is gone
  tutAfter: 1.5, // seconds after Jess sets off that Amy tuts, if Amy is still there to hear it
  backLaneAmy: 0.15, // 0..1 the chance Amy drives home round Back Lane rather than down the lane, where the farm has one (the new farm)
  backLaneJess: 0.45, // and Jess, who likes the road better and drives it as she drives everything
  backLaneMetres: 160, // m along Back Lane from the lane that she is counted gone
  aRoadAmy: 0.4, // 0..1 the chance (of what is left after Back Lane) she drives home north up the lane and out onto the A-road, where the farm has one (#687)
  aRoadJess: 0.4,
  aRoadMetres: 25, // m from the end of her route on the A-road that she is counted gone
};

export const GOING_HOME_PARAM_RANGES = {
  backLaneAmy: [0, 1, 0.05],
  backLaneJess: [0, 1, 0.05],
  backLaneMetres: [60, 400, 10],
  aRoadAmy: [0, 1, 0.05],
  aRoadJess: [0, 1, 0.05],
  aRoadMetres: [10, 80, 5],
  giveUpAfter: [60, 900, 10],
  againAfter: [1, 30, 1],
  laneZ: [20, 200, 5],
  tutAfter: [0, 10, 0.5],
};

/**
 * Where the game puts her car before she walks to it (#1493), as `placeAt`'s [x, z, yaw]: the row is nosed in to the garden wall with no room
 * to turn, so it is swung round towards the drive and a metre out of the row. `slot` is where it is parked ({ x, z }).
 */
export function turnedCar(slot: Flat): [number, number, number] {
  return [slot.x, slot.z + 1, Math.PI / 4];
}

interface Flat { x: number, z: number }

export type HomeParams = typeof DEFAULT_GOING_HOME_PARAMS;

/** The farm's layout as the way home reads it: the public lane, the drive (its z) and the cattle grid on it, and the roads (world/roads.ts). */
export interface HomeLayout { publicLane: { x: number }, road: { z: number, grid: { x: number } }, roads?: RoadDef[] | null }

/** The road network as the way home reads it (world/roads.ts). */
type HomeRoads = RoadNetwork;

/** Where she is counted gone, and which way she went if not down the lane. */
export interface GoneAt extends Flat { aRoad?: boolean, backLane?: boolean }

/** One girl going home (see GoingHome.reset). */
interface HomeGirl { how: string, state: string, sentOff: number | null, stood: number, again: number }

/**
 * Her route out, for her car turned out of the row towards the drive (`turnedCar`): on to the drive, along it over the cattle grid and away down
 * the lane. The last point is `laneZ` down it, where she is gone. `slot` is where her car is parked ({ x, z }). `from`: where her car is now, when
 * she is sent again after stopping short (#1493), so the route starts from the next point ahead of it rather than back at the row (`routeAhead`).
 */
export function leaveRoute(slot: Flat, layout: HomeLayout, p: HomeParams = DEFAULT_GOING_HOME_PARAMS, via = 'lane', from: Flat | null = null): Flat[] {
  const route = routeOut(slot, layout, p, via);
  return from ? routeAhead(route, from) : route;
}

/**
 * The rest of `route` from a car at `at`: from the end of the leg it is nearest to, or that leg's start if it is level with or before it, so a car
 * stopped part-way along drives on rather than back to where it began.
 */
export function routeAhead(route: Flat[], at: Flat): Flat[] {
  let best = Infinity;
  let start = 0;
  for (let k = 0; k < route.length - 1; k++) {
    const a = route[k];
    const b = route[k + 1];
    const len2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((at.x - a.x) * (b.x - a.x) + (at.z - a.z) * (b.z - a.z)) / len2));
    const d = Math.hypot(a.x + (b.x - a.x) * t - at.x, a.z + (b.z - a.z) * t - at.z);
    if (d < best) {
      best = d;
      start = t > 0 ? k + 1 : k;
    }
  }
  return route.slice(start);
}

function routeOut(slot: Flat, layout: HomeLayout, p: HomeParams, via: string): Flat[] {
  const lane = layout.publicLane;
  const roadZ = layout.road.z;
  const gone = goneBeyond(layout, p);
  // The drive (#568): along it, over the cattle grid (no gate to open) and out onto the lane.
  const over = layout.road.grid.x;
  const back = backLaneOf(layout);
  if (via === 'backLane' && back) {
    // Or the other way: out of the drive, north up the lane keeping left, then in at Back Lane's north end and along it.
    const lead = back.pointsAlong('backLane', { step: 14, from: 0, to: p.backLaneMetres });
    return [
      { x: slot.x + 3.5, z: roadZ + 1.5 },
      { x: over - 6, z: roadZ + 1.5 },
      { x: over + 6, z: roadZ + 1.5 },
      { x: lane.x - 5, z: roadZ + 1.5 },
      { x: lane.x - 1.3, z: roadZ - 6 },
      { x: lane.x - 1.3, z: lead[0].z + 24 },
      ...lead.map((q) => ({ x: q.x, z: q.z })),
    ];
  }
  if (via === 'aRoad' && aRoadOf(layout)) {
    // Or north up the lane, round its bend to the A-road and out onto it (#687): the route ends where the A-road leaves the map.
    return [
      { x: slot.x + 3.5, z: roadZ + 1.5 },
      { x: over - 6, z: roadZ + 1.5 },
      { x: over + 6, z: roadZ + 1.5 },
      { x: lane.x - 5, z: roadZ + 1.5 },
      { x: lane.x - 1.3, z: roadZ - 6 },
      ...aRoadRoute(layout, roadZ).map(({ x, z }) => ({ x, z })),
    ];
  }
  return [
    { x: slot.x + 3.5, z: roadZ + 1.5 },
    { x: over - 6, z: roadZ + 1.5 },
    { x: over + 6, z: roadZ + 1.5 },
    { x: lane.x - 5, z: roadZ + 1.5 },
    { x: lane.x - 1.3, z: roadZ + 4.5 },
    { x: lane.x, z: roadZ + 10 },
    { x: lane.x, z: gone.z },
  ];
}

/**
 * Where a girl is counted gone: past the drive's mouth and `laneZ` less 2 m down the lane from it, or at the end of her way along Back Lane or the A-road.
 */
export function goneBeyond(layout: HomeLayout, p: HomeParams = DEFAULT_GOING_HOME_PARAMS, via = 'lane'): GoneAt {
  if (via === 'aRoad' && aRoadOf(layout)) {
    const end = aRoadRoute(layout, layout.road.z).at(-1);
    if (!end) throw new TypeError('goneBeyond: the way out onto the A-road has no points'); // as reading its end would have thrown
    return { x: end.x, z: end.z, aRoad: true };
  }
  const back = backLaneOf(layout);
  if (via === 'backLane' && back) {
    const lead = back.pointsAlong('backLane', { step: 14, from: 0, to: p.backLaneMetres });
    return { x: lead[lead.length - 1].x, z: lead[lead.length - 1].z, backLane: true };
  }
  return { x: layout.publicLane.x - 5, z: layout.road.z + (p.laneZ - 2) };
}

/** Whether a car at `position` is past where its girl is counted gone (`goneBeyond`, with ten metres' give on the way down the lane). */
export function hasGone(layout: HomeLayout, p: HomeParams, position: Flat, via = 'lane'): boolean {
  const away = goneBeyond(layout, p, via);
  if (away.backLane) return Math.hypot(position.x - away.x, position.z - away.z) < 20;
  if (away.aRoad) return Math.hypot(position.x - away.x, position.z - away.z) < p.aRoadMetres;
  return position.x > away.x && position.z > away.z - 10;
}

export class GoingHome {
  declare p: HomeParams;
  declare active: boolean;
  declare clock: number;
  declare girls: Record<string, HomeGirl | undefined>;
  declare tutted: boolean;

  constructor(params: HomeParams = { ...DEFAULT_GOING_HOME_PARAMS }) {
    this.p = params;
    this.reset();
  }

  reset(): void {
    this.active = false;
    this.clock = 0;
    this.girls = {}; // id -> { how: 'drive' | 'lift', state: 'going' | 'gone', sentOff: clock, stood: seconds stood about on her way, again: times sent again }
    this.tutted = false;
  }

  /**
   * She calls it a day. `girls` is [{ id, how }]: 'drive' (her own car is here) or 'lift' (she came with you and waits at your car). A girl with
   * neither is not in it, and she is home as far as the day is concerned.
   */
  begin(girls: { id: string, how: string }[]): { type: string, girl: string, how: string }[] {
    this.reset();
    this.active = true;
    const sent: Record<string, HomeGirl> = {};
    for (const g of girls) sent[g.id] = { how: g.how, state: 'going', sentOff: null, stood: 0, again: 0 };
    this.girls = sent;
    return Object.keys(sent).map((id) => ({ type: 'go', girl: id, how: sent[id].how }));
  }

  /** Whether everyone has got away (or there was no one to send). */
  get done(): boolean {
    return this.active && Object.values(this.girls).every((g) => g?.state === 'gone');
  }

  /** Her car is off down the road: Jess's drives faster, so Amy hears her go. */
  setOff(id: string): void {
    const g = this.girls[id];
    if (g && g.sentOff === null) g.sentOff = this.clock;
  }

  /** She has got away: her car down the lane, or she is sat in yours. */
  gone(id: string): void {
    const g = this.girls[id];
    if (g) g.state = 'gone';
  }

  /**
   * Moves on `dt` seconds. Returns events: { type: 'tut', girl: 'amy' } once, when Jess has been away a moment and Amy is still on the farm;
   * { type: 'again', girl } for a girl driving home who has stood about `againAfter` seconds (`standing`: id -> whether she is stood or sat
   * about rather than on her way), to be sent to her car again; { type: 'giveUp', girl } for each girl who has taken too long; { type: 'done' }
   * once, when everyone has gone.
   */
  update(dt: number, standing: Record<string, boolean | undefined> = {}): { type: string, girl?: string }[] {
    if (!this.active) return [];
    const ev: { type: string, girl?: string }[] = [];
    this.clock += dt;
    for (const [id, g] of Object.entries(this.girls)) {
      if (!g || g.state === 'gone' || g.how !== 'drive') continue;
      g.stood = standing[id] ? g.stood + dt : 0;
      if (g.stood < this.p.againAfter) continue;
      g.stood = 0;
      g.again++;
      ev.push({ type: 'again', girl: id });
    }
    const jess = this.girls.jess;
    const amy = this.girls.amy;
    if (!this.tutted && jess?.how === 'drive' && jess.sentOff !== null && this.clock - jess.sentOff >= this.p.tutAfter && amy && amy.state === 'going') {
      this.tutted = true;
      ev.push({ type: 'tut', girl: 'amy' });
    }
    if (this.clock >= this.p.giveUpAfter) {
      for (const [id, g] of Object.entries(this.girls)) {
        if (!g || g.state === 'gone') continue;
        g.state = 'gone';
        ev.push({ type: 'giveUp', girl: id });
      }
    }
    if (this.done) {
      this.active = false;
      ev.push({ type: 'done' });
    }
    return ev;
  }

  /** In a line, for the console and the Girls tab. */
  describe(names: Record<string, string | undefined> = {}): string {
    if (!this.active) return 'nobody is going home';
    return Object.entries(this.girls)
      .flatMap(([id, g]) => (g ? [[id, g] as const] : [])) // every entry has one: the record's type allows a gap
      .map(([id, g]) => `${names[id] ?? id}: ${g.state === 'gone' ? 'gone' : g.how === 'lift' ? 'going to your car' : g.sentOff === null ? 'walking to her car' : 'driving off'}${g.again && g.state !== 'gone' ? ` (sent again ${g.again}x)` : ''}`)
      .join(', ');
  }
}

/** The road network if the farm has a Back Lane (the new farm), else null. Built once for each layout. */
const networks = new WeakMap<object, HomeRoads | null>();
function backLaneOf(layout: HomeLayout): HomeRoads | null | undefined {
  if (!networks.has(layout)) {
    const net: HomeRoads = roadNetwork(layout);
    networks.set(layout, net.road('backLane') ? net : null);
  }
  return networks.get(layout);
}

/** The road network if the farm has an A-road (the new farm), else null. */
const aNetworks = new WeakMap<object, HomeRoads | null>();
function aRoadOf(layout: HomeLayout): HomeRoads | null | undefined {
  if (!aNetworks.has(layout)) {
    const net: HomeRoads = roadNetwork(layout);
    aNetworks.set(layout, net.road('aRoad') ? net : null);
  }
  return aNetworks.get(layout);
}

/** Her way out along the lane from the drive at z `roadZ`, north round the bend and onto the A-road, up it to where it leaves the map: waypoints { x, z }. */
function aRoadRoute(layout: HomeLayout, roadZ: number): Flat[] {
  const net = aRoadOf(layout);
  if (!net) throw new TypeError('this farm has no A-road'); // its callers ask only where it has one
  // A missing junction counts as 0, as the sums did when it was JavaScript.
  return [...laneDeparture(net, -1, roadZ), ...aRoadOut(net, junctionSOf(net) ?? 0, true)];
}

/**
 * How a girl drives home today: 'backLane', 'aRoad' or 'lane'. `roll` is a 0..1 draw the game makes for her. Only where the farm has a Back Lane and a drive onto the
 * lane (the new farm); Jess takes it more often than Amy (`backLaneJess` against `backLaneAmy`).
 */
export function homeVia(layout: HomeLayout, id: string, roll: number, p: HomeParams = DEFAULT_GOING_HOME_PARAMS): string {
  if (!backLaneOf(layout) || layout.road.grid.x === undefined) return 'lane';
  const back = id === 'jess' ? p.backLaneJess : p.backLaneAmy;
  if (roll < back) return 'backLane';
  if (aRoadOf(layout) && roll < back + (1 - back) * (id === 'jess' ? p.aRoadJess : p.aRoadAmy)) return 'aRoad';
  return 'lane';
}
