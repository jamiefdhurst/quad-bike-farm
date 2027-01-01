// The lap race, the drag race, follow the leader and the jump's clear line (#1890, from game.ts): where you are for each, what the girls' chooser
// is told to offer one, and what is done about each of its events. The per-frame parts are features (raceFeature.ts, dragFeature.ts,
// convoyFeature.ts); the game keeps a line for each of these that the chooser, the wheel, the panel and the console call. Tested on a stand-in
// game in tests/contestsLoadParts.test.js.

import { stream } from '../core/random.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';
import { planLap } from './race.ts';
import { dragRoute } from './drag.ts';
import { rampPoint, type Ramp } from './jumps.ts';
import { stripFrame } from '../world/layout.ts';
import { roundByGap, type FencedLayout } from '../world/electricFence.ts';

/** Metres behind the start line the girls stage before they come up to the grid. */
export const RACE_STAGE_BACK = 14;

interface Spot { x: number; z: number }
interface Point extends Spot { y: number }

/** A quad, as the races see it. */
export interface RaceQuad {
  position: Point;
  forwardSpeed: number;
  yaw: number;
  throttle?: number;
  engine: { isRunning: boolean };
  bog: { stuck: boolean };
  placeAt(x: number, z: number, yaw: number): void;
}
export interface RaceUnit { id: string; quad: RaceQuad }

/** What a girl is handed to drive a race: her route, where on it the grid is, and the race's hooks. */
interface RacePlan {
  route: Spot[];
  gridIndex: number;
  assistYaw?: number;
  [hook: string]: unknown;
}

/** A girl, as the races see her. */
export interface RaceGirl {
  character: { id: string };
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  fsm: { is(...states: string[]): boolean };
  params: { driveConfidence: number };
  driveConfidence?: number;
  quad?: RaceQuad | null;
  drive?: { race?: RacePlan | null, phase?: string, done?: boolean, startPass(): boolean, endActivity(): void } | null;
  availability(o?: object): { free: boolean };
  mayRide(q: RaceQuad): boolean;
  canDrive(q: RaceQuad): boolean;
  takenByOther(q: RaceQuad, role?: string): boolean;
  requestDrive(q: RaceQuad, o?: object): unknown;
}

interface Track { totalLength: number; sample(f: number): { x: number, z: number, tx: number, tz: number } }
interface RaceEvent {
  type: string;
  challenger?: string;
  other?: string;
  youIn?: boolean;
  picks?: Record<string, string>;
  girl?: string;
  time?: number;
  place?: number;
  ahead?: string[];
  winner?: string;
  loser?: string;
}
interface ConvoyEvent { type: string; leader?: string; follower?: string; picks?: Record<string, string> }
interface DragApproachEvent { girl?: string | null; pick?: string | null }
type Ridden = RaceUnit | null | undefined;

interface RacesGame {
  companions: RaceGirl[];
  girlUnits: RaceUnit[];
  player: { position: Spot };
  world: {
    layout: { dragStrip: { x: number, z: number, yaw: number, length: number, runOff: number }, puddleRadius: number } & FencedLayout;
    heights: { puddles?: Spot[] };
    track: Track;
    bogHazards(): { x: number, z: number, radius: number }[];
  };
  raceStart: number;
  race: {
    p: { routeSpacing: number, hazardMargin: number, nearLine: number, gridSpacing: number, cruiseBase: number, cruiseConfidence: number, cruiseSpread: number, throttle: number, keepRidingChance: number };
    active: boolean;
    phase: string;
    challenger?: string | null;
    picks?: Record<string, string> | null;
    go(): boolean;
    grid(id: string): void;
    finish(id: string): void;
    abort(id: string): void;
  };
  drag: {
    p: { nearStrip: number, gridBack: number };
    active: boolean;
    phase: string;
    grid(id: string): void;
    abort(id: string): void;
    blipping(): boolean;
    cancel(why: unknown[], quiet: boolean): void;
  };
  convoy: { passFailed(): void };
  fallingOut: { active: boolean };
  ownership: { claims: object };
  asking: { kind: string } | null;
  hud: { toast(text: string, seconds?: number): void };
  later: { add(seconds: number, fn: () => void): void };
  dayEvents: { add(kind: string, o?: object): void };
  achievements: { note(what: string): void };
  raceResult?: { winner: string, loser: string } | null;
  /** set only once the bell has been rung, so it is not asked for */
  recalling?: unknown;
  askGirls(kind: string): void;
  askedGirls(asked: boolean): object[];
  askedOptions(ridden: Ridden, asked: boolean): object;
  sendToDrive(c: RaceGirl, quad: RaceQuad, options: object): void;
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): object;
  noteOutcome(who: string, what: string): void;
  noteFriction(kind: string, who: string): void;
  herOn(q: RaceQuad): RaceGirl | null | undefined;
}
const READS = [
  'companions', 'girlUnits', 'player', 'world', 'raceStart', 'race', 'drag', 'convoy', 'fallingOut', 'ownership', 'asking', 'hud', 'later', 'dayEvents',
  'achievements', 'askGirls', 'askedGirls', 'askedOptions', 'sendToDrive', 'noteRecord', 'noteOutcome', 'noteFriction', 'herOn',
];
const isRacesGame = (g: object): g is RacesGame => hasAll(g, READS);

export class RacesHost {
  late: LateGame<RacesGame>;
  /** how fast each girl cruises the lap and whether she rides on after it, from a stream of the game's seed */
  random: () => number;

  constructor(game: object, seed: number) {
    this.late = new LateGame(game, isRacesGame, 'the races need the girls, the quads, the track and the strip');
    this.random = stream(seed, 'races');
  }

  get game(): RacesGame { return this.late.get(); }

  /**
   * The lap as waypoints for a girl on her side of the track: a staging point `RACE_STAGE_BACK` metres behind the line (so she comes at the
   * grid along the track and ends up facing the right way), the grid point, then round the loop and back to the grid point.
   */
  raceRoute(lateral: number): Spot[] {
    const g = this.game;
    const L = g.world.layout;
    const hazards = [...g.world.bogHazards(), ...(g.world.heights.puddles ?? []).map((p) => ({ x: p.x, z: p.z, radius: L.puddleRadius + 1.5 }))]; // a puddle at speed drowns the engine, so well clear
    const track = g.world.track;
    const at = (back: number): Spot => {
      const s = track.sample(g.raceStart - back / track.totalLength);
      return { x: s.x - s.tz * lateral, z: s.z + s.tx * lateral };
    };
    return [at(RACE_STAGE_BACK), at(0), ...planLap(track, g.raceStart, hazards, { spacing: g.race.p.routeSpacing, margin: g.race.p.hazardMargin, lateral })];
  }

  /** Where you are for the race: on a quad or not, how near the start line, and whether you've sat still there. */
  raceYou(ridden: Ridden): { riding: string | null, near: boolean, still: boolean } {
    const g = this.game;
    const q = ridden?.quad;
    if (!ridden || !q || !g.girlUnits.some((u) => u === ridden)) return { riding: null, near: false, still: false };
    const line = g.world.track.sample(g.raceStart);
    return {
      riding: ridden.id,
      near: Math.hypot(q.position.x - line.x, q.position.z - line.z) < g.race.p.nearLine,
      still: Math.abs(q.forwardSpeed) < 1 && q.engine.isRunning,
    };
  }

  /** You ask the girls for a race, from the saddle near the start line. They start one as soon as both are free. */
  askForRace(ridden: Ridden): void {
    const g = this.game;
    if (!this.raceYou(ridden).riding) return g.hud.toast('You need to be on a quad to ask for a race', 2);
    if (!this.raceYou(ridden).near) return g.hud.toast('Ride up to the start line by the yard first', 2);
    if (g.race.active) return g.hud.toast('There is a race on already', 1.6);
    g.askGirls('race');
  }

  /** What a race needs to know (npc/race.ts): who is free, which quads each could take, and you at the line. */
  raceContext(ridden: Ridden): object {
    const g = this.game;
    const asked = g.asking?.kind === 'race';
    return { girls: g.askedGirls(asked), options: g.askedOptions(ridden, asked), claims: g.ownership.claims, you: this.raceYou(ridden) };
  }

  /**
   * The girls struggled to get onto the start line and face along it, so once one has arrived and is holding on the grid she is eased onto her
   * exact point and round to face the right way, over about a second, until the start. (Used by both the lap race and the drag race.)
   */
  helpOnGrid(dt: number): void {
    const g = this.game;
    if (!(g.race.phase === 'gather' || g.race.phase === 'countdown' || g.drag.phase === 'gather' || g.drag.phase === 'countdown')) return;
    for (const c of g.companions) {
      const race = c.drive?.race;
      if (!race || race.assistYaw === undefined || c.drive?.phase !== 'grid') continue;
      const q = c.quad;
      const target = race.route[race.gridIndex];
      if (!q || !target || Math.abs(q.forwardSpeed) > 1.5) continue;
      const k = Math.min(1, dt * 2.5);
      const dx = target.x - q.position.x;
      const dz = target.z - q.position.z;
      const dist = Math.hypot(dx, dz);
      const off = Math.atan2(Math.sin(race.assistYaw - q.yaw), Math.cos(race.assistYaw - q.yaw));
      if (dist < 0.05 && Math.abs(off) < 0.02) continue;
      if (dist > 5) continue; // she's nowhere near it: not for this to fix
      q.placeAt(q.position.x + dx * k, q.position.z + dz * k, q.yaw + off * k);
    }
  }

  /** Acts on a race (npc/race.ts): the invite (one of them suggested it, or Jess dared you), the count, the go, the finish. */
  handleRaceEvent(e: RaceEvent): void {
    const g = this.game;
    const { race, hud } = g;
    const p = race.p;
    const byId: Record<string, RaceGirl | undefined> = Object.fromEntries(g.companions.map((c) => [c.character.id, c]));
    const say = (id: string | null | undefined, key: string): unknown => (id ? byId[id]?.voice.say(key, { force: true }) : undefined);
    if (e.type === 'invite') {
      say(e.challenger, e.youIn ? 'raceInviteYou' : 'raceInvite');
      g.later.add(3.5, () => say(e.other, e.youIn ? 'raceJoinYou' : 'raceAccept'));
      if (e.youIn) hud.toast('Race: line up on the start line by the yard, pointing along the track', 4);
      let side = 1;
      for (const [id, spec] of Object.entries(e.picks ?? {})) {
        const c = byId[id];
        if (!c) continue; // you
        const quad = g.girlUnits.find((u) => u.id === spec)?.quad;
        if (!quad) continue;
        const confidence = c.driveConfidence ?? c.params.driveConfidence;
        const start = g.world.track.sample(g.raceStart);
        const plan = {
          route: this.raceRoute((e.youIn ? p.gridSpacing : 1.5) * side),
          gridIndex: 1,
          assistYaw: Math.atan2(start.tx, start.tz), // eased round on the grid (helpOnGrid), not driven round again
          cruise: p.cruiseBase + p.cruiseConfidence * confidence + (this.random() * 2 - 1) * p.cruiseSpread,
          throttle: p.throttle,
          keepDriving: this.random() < p.keepRidingChance,
          go: () => race.go(),
          alive: () => race.active,
          onGrid: () => race.grid(id),
          onFinish: () => race.finish(id),
          onAbort: () => race.abort(id),
        };
        side = -side;
        g.sendToDrive(c, quad, { race: plan });
      }
    } else if (e.type === 'countdown') say(race.challenger, 'raceCount');
    else if (e.type === 'go') {
      if (race.picks?.you) hud.toast('Go!', 1.2);
    } else if (e.type === 'youDropped') hud.toast('The girls are going without you', 2.5);
    else if (e.type === 'finish' && e.girl) {
      const girl = e.girl;
      const place = e.place ?? 0;
      g.noteRecord('lap', girl, e.time ?? 0, race.picks?.[girl]);
      if (girl === 'you') {
        g.dayEvents.add('youRaced', { place });
        g.achievements.note('races');
        if (place === 1) g.achievements.note('raceWins');
      }
      if (girl === 'you') hud.toast(['', 'You won!', 'You came second', 'You came third'][place] ?? `You finished`, 3);
      else if (place === 1) say(girl, e.youIn ? 'raceBeatYou' : 'raceWin');
      else g.later.add(2.5, () => say(girl, e.ahead?.includes('you') ? 'raceLoseToYou' : 'raceLose'));
    } else if (e.type === 'out') {
      if (e.girl === 'you') hud.toast('You are out of the race', 2.5);
      else say(e.girl, 'raceOut');
    } else if (e.type === 'result' && e.winner && e.loser) {
      g.raceResult = { winner: e.winner, loser: e.loser };
      g.noteOutcome(e.winner, 'raceWon');
      g.noteOutcome(e.loser, 'raceLost');
      g.noteFriction('race', e.loser);
      g.dayEvents.add('race', { winner: e.winner, loser: e.loser });
    }
  }

  /** Where you are for the drag race: on a quad or not, how near the start line, how still, your throttle and which side of the strip's middle. */
  dragYou(ridden: Ridden): { riding: string | null, near: boolean, still: boolean, stalled: boolean, throttle: number, across: number } {
    const g = this.game;
    const q = ridden?.quad;
    if (!ridden || !q || !g.girlUnits.some((u) => u === ridden)) return { riding: null, near: false, still: false, stalled: true, throttle: 0, across: 0 };
    const f = stripFrame(g.world.layout.dragStrip, q.position.x, q.position.z);
    return {
      riding: ridden.id,
      near: Math.hypot(f.along, f.across) < g.drag.p.nearStrip,
      still: Math.abs(q.forwardSpeed) < 1 && q.engine.isRunning,
      stalled: !q.engine.isRunning,
      throttle: q.throttle ?? 0,
      across: f.across,
    };
  }

  /** You ask one of the girls for a drag race, from the saddle near the strip's start. */
  askForDrag(ridden: Ridden): void {
    const g = this.game;
    if (g.race.active || g.drag.active) return g.hud.toast('There is a race on already', 1.6);
    if (!this.dragYou(ridden).riding) return;
    g.askGirls('drag');
  }

  /** The route for a girl in the drag race: the staging point behind the line, her grid point, then down the strip and past the finish. */
  dragRoute(lane: number): Spot[] {
    const g = this.game;
    return dragRoute(g.world.layout.dragStrip, lane, g.drag.p.gridBack);
  }

  /** What the drag challenge needs to know to offer it (npc/drag.ts): who is free, which quads each could take, and you. */
  dragContext(ridden: Ridden): object {
    const g = this.game;
    const asked = g.asking?.kind === 'drag';
    return { girls: g.askedGirls(asked), options: g.askedOptions(ridden, asked), claims: g.ownership.claims, busy: g.race.active, you: this.dragYou(ridden) };
  }

  /** Jess drives over to sit beside you and challenge you (her choice: npc/drag.ts). */
  dragApproach(e: DragApproachEvent, ridden: Ridden): void {
    const g = this.game;
    const drag = g.drag;
    const q = ridden?.quad;
    const c = g.companions.find((o) => o.character.id === e.girl);
    const id = e.girl;
    if (!q || !c || !id) return drag.cancel([], true);
    const side = { x: -Math.cos(q.yaw), z: Math.sin(q.yaw) };
    const beside = { x: q.position.x + side.x * 3.2, z: q.position.z + side.z * 3.2 };
    const quad = g.girlUnits.find((u) => u.id === e.pick)?.quad;
    if (!quad) return;
    const route = roundByGap(g.world.layout, [{ x: quad.position.x, z: quad.position.z }, beside]).slice(1); // not through the hill's electric fence (#1647)
    c.requestDrive(quad, {
      race: {
        route,
        gridIndex: route.length - 1,
        cruise: 9,
        throttle: 0.7,
        go: () => false,
        alive: () => drag.active,
        onGrid: () => drag.grid(id),
        onFinish: () => {},
        onAbort: () => drag.abort(id),
        blip: () => drag.blipping(),
      },
    });
  }

  /** What follow the leader needs to know (npc/convoy.ts): who is free, which quads each could take, and whether anything else is on. */
  convoyContext(ridden: Ridden): object {
    const g = this.game;
    const girls = g.companions.map((c) => ({ id: c.character.id, free: c.availability().free }));
    const options: Record<string, string[]> = {};
    for (const c of g.companions) {
      options[c.character.id] = g.girlUnits.filter((u) => u !== ridden && c.mayRide(u.quad) && c.canDrive(u.quad) && !c.takenByOther(u.quad) && !g.herOn(u.quad) && !u.quad.bog.stuck).map((u) => u.id);
    }
    return { girls, options, claims: g.ownership.claims, busy: g.race.active || g.drag.active || !!g.recalling || g.fallingOut.active };
  }

  /** Acts on follow the leader (npc/convoy.ts): the invite (one of them suggested it), the follower overtaking, the end. */
  handleConvoyEvent(e: ConvoyEvent): void {
    const g = this.game;
    const byId: Record<string, RaceGirl | undefined> = Object.fromEntries(g.companions.map((c) => [c.character.id, c]));
    if (e.type === 'invite') {
      const lead = e.leader ? byId[e.leader] : undefined;
      const follower = e.follower ? byId[e.follower] : undefined;
      lead?.voice.say('convoyInvite', { force: true });
      g.later.add(3.5, () => follower?.voice.say('convoyAccept', { force: true }));
      const quadOf = (id: string | undefined): RaceQuad | undefined => g.girlUnits.find((u) => id && u.id === e.picks?.[id])?.quad;
      const leadQuad = quadOf(e.leader);
      const followQuad = quadOf(e.follower);
      if (leadQuad) lead?.requestDrive(leadQuad, { convoyLead: true });
      if (followQuad) follower?.requestDrive(followQuad, { follow: true, followWho: () => quadOf(e.leader) });
    } else if (e.type === 'swap') {
      // The follower is to overtake whoever is in front.
      const f = e.follower ? byId[e.follower] : undefined;
      if (!f?.drive?.startPass()) g.convoy.passFailed();
    } else if (e.type === 'end') {
      for (const c of g.companions) if (c.fsm.is('driving') && c.drive && !c.drive.done) c.drive.endActivity();
    }
  }

  /** Whether the line from the run-up to well past the landing is free of parked quads, you and the other girl (not the quad she's going to take). */
  jumpLineClear(girl: RaceGirl, ramp: Ramp, jp: { runUp: number }): boolean {
    const g = this.game;
    const others = [...g.girlUnits.map((u) => u.quad.position), g.player.position, ...g.companions.filter((o) => o !== girl).map((o) => o.root.position)];
    for (let along = -jp.runUp; along <= ramp.length + 24; along += 3) {
      const pt = rampPoint(ramp, along);
      if (others.some((o) => Math.hypot(o.x - pt.x, o.z - pt.z) < 3)) return false;
    }
    return true;
  }
}
