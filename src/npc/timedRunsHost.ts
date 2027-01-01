// The timed runs and the chalkboard (#1890, from game.ts): the hill climb, the pit climb and Amy's cone course asked for and set off, the records
// and challenges put on the board, and how a race or a run went remembered by the girl who ran it. The per-frame parts are features
// (climbFeature.ts, conesFeature.ts, world/pitClimbFeature.ts, world/challengesFeature.ts); the game keeps a line for each of these that the
// chooser, the wheel, the board, the panel and the console call. Tested on a stand-in game in tests/contestsLoadParts.test.js.

import { stream } from '../core/random.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';
import { climbRoute, type Gate } from './hillClimb.ts';
import { createElectricFence, type FencePlan } from '../world/electricFence.ts';
import { CONE_ASK_MESSAGE, knockRoute } from './coneCourse.ts';
import { RECORD_KINDS, formatValue } from '../world/records.ts';
import { CHALLENGE_KINDS, DEFAULT_CHALLENGE_PARAMS, formatChallenge, judgeLineUp } from '../world/challenges.ts';
import { PIT_ASK_MESSAGE } from '../world/pitClimb.ts';

interface Spot { x: number; z: number }

/** A quad, as the timed runs see it. */
interface RunQuad { position: Spot; yaw: number; speed: number; rider?: unknown; driver?: unknown }
interface RunUnit { id: string; quad: RunQuad; engine: { isRunning: boolean } }

/** A girl, as the timed runs see her. */
interface RunGirl {
  character: { id: string };
  params: { driveConfidence: number };
  driveConfidence?: number;
  voice: { say(key: string, o?: object): unknown };
  memory: { note(outcome: string, params: object): void };
  availability(o?: object): { canRemark?: boolean };
}

/** A timed run a girl can be set off on (npc/hillClimb.ts, npc/coneCourse.ts). */
interface Run {
  active: boolean;
  forced?: boolean;
  p: { nearStart: number, gridBack: number, cruise: number, cruiseJess: number, cruiseAmy: number };
  arm(): void;
  stand(): void;
  go(): boolean;
  grid(id: string): void;
  abort(id: string): void;
}
interface RunEvent { girl?: string; pick?: string }
interface Result { record?: boolean, best?: boolean }
/** A kind's words on the board, by its name (world/records.ts, world/challenges.js). */
const labelOf = (kinds: Record<string, { label: string } | undefined>, kind: string): string => kinds[kind]?.label ?? kind;

interface TimedRunsGame {
  companions: RunGirl[];
  girlUnits: RunUnit[];
  world: { layout: { hill: { lane: Spot, stream: { z: number }, fence?: FencePlan | null } }, fields: { route(from: Spot, to: Spot): Spot[] } };
  records: { submit(kind: string, who: string, value: number, quadId: string | undefined): Result };
  challenges: { submit(kind: string, value: number): Result, lines(): { label: string, text: string }[] };
  challengeParams: typeof DEFAULT_CHALLENGE_PARAMS;
  coldRun: { active: boolean, time: number, total: number, left: Set<string>, cancel(): void, start(ids: string[]): boolean };
  ranToday: Set<string>;
  lineUpBays: { bays: Parameters<typeof judgeLineUp>[0] };
  jobBoardView: { refresh(): void };
  hillClimb: Run;
  climbGates: Gate[];
  pitClimb: { arm(): void } | null;
  coneCourse: Run & { knocksOnPurpose(id: string): boolean };
  coneField: { standUp(): void };
  coneGates: Gate[];
  coneKnocking: boolean;
  race: { active: boolean, p: { keepRidingChance: number } };
  drag: { active: boolean };
  fallingOut: { active: boolean };
  daylight: { darkness: number };
  ownership: { claims: object };
  asking: { kind: string } | null;
  hud: { toast(text: string, seconds?: number): void };
  achievements: { note(what: string): void };
  /** set only once the bell has been rung, so it is not asked for */
  recalling?: unknown;
  askGirls(kind: string): void;
  askedGirls(asked: boolean): object[];
  askedOptions(ridden: unknown, asked: boolean): object;
  sendToDrive(c: RunGirl, quad: RunQuad, options: object): void;
}
const READS = [
  'companions', 'girlUnits', 'world', 'records', 'challenges', 'challengeParams', 'coldRun', 'ranToday', 'lineUpBays', 'jobBoardView', 'hillClimb',
  'climbGates', 'pitClimb', 'coneCourse', 'coneField', 'coneGates', 'coneKnocking', 'race', 'drag', 'fallingOut', 'daylight', 'ownership', 'asking',
  'hud', 'achievements', 'askGirls', 'askedGirls', 'askedOptions', 'sendToDrive',
];
const isTimedRunsGame = (g: object): g is TimedRunsGame => hasAll(g, READS);

export class TimedRunsHost {
  late: LateGame<TimedRunsGame>;
  /** whether she rides on after a climb or the cones, from a stream of the game's seed */
  random: () => number;

  constructor(game: object, seed: number) {
    this.late = new LateGame(game, isTimedRunsGame, 'the timed runs need the girls, the quads, the board and the runs');
    this.random = stream(seed, 'timedRuns');
  }

  get game(): TimedRunsGame { return this.late.get(); }

  /** A result for the chalkboard. Returns { record, quadBest, previous }; you are told when you set one. */
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): Result {
    const g = this.game;
    const r = g.records.submit(kind, who, value, quadId);
    if (r.record) {
      g.jobBoardView.refresh();
      if (who === 'you') {
        g.achievements.note('records');
        g.hud.toast(`New record on the board: ${labelOf(RECORD_KINDS, kind)}, ${formatValue(kind, value)}`, 4);
      }
    }
    return r;
  }

  /** Something has gone well or badly for a girl (npc/memory.ts): she feels differently about that kind of thing for a while. `id` may be 'you'. */
  noteOutcome(id: string, outcome: string): void {
    const c = this.game.companions.find((o) => o.character.id === id);
    c?.memory.note(outcome, c.params);
  }

  /** The quads that are cold: not run since the day began. */
  coldQuadIds(): string[] {
    const g = this.game;
    return g.girlUnits.filter((u) => !g.ranToday.has(u.id) && !u.engine.isRunning).map((u) => u.id);
  }

  /** The chalkboard's 1: the cold-start clock runs from now, until every quad that is cold has been started. */
  startColdStart(): void {
    const g = this.game;
    if (g.coldRun.active) {
      g.coldRun.cancel();
      g.hud.toast('Cold start: called off', 2.5);
      return;
    }
    const cold = this.coldQuadIds();
    if (!g.coldRun.start(cold)) {
      g.hud.toast(`Cold start: only ${cold.length} quad${cold.length === 1 ? ' is' : 's are'} cold, it needs ${g.challengeParams.coldMin}. They have been run today`, 5);
      return;
    }
    g.hud.toast(`Cold start: ${cold.length} quads to start in ${formatChallenge('coldStart', g.challengeParams.coldLimit)}. Go!`, 5);
  }

  /** How the quads stand in the bays now, without putting it on the board. */
  lineUpNow(): ReturnType<typeof judgeLineUp> {
    const g = this.game;
    const parked = g.girlUnits.map((u) => ({
      id: u.id, x: u.quad.position.x, z: u.quad.position.z, yaw: u.quad.yaw, speed: Math.abs(u.quad.speed),
      occupied: !!(u.quad.rider || u.quad.driver),
    }));
    return judgeLineUp(g.lineUpBays.bays, parked, g.challengeParams);
  }

  /** The chalkboard's 2: judges the quads parked in the yard's bays. */
  judgeLineUp(): ReturnType<typeof judgeLineUp> {
    const r = this.lineUpNow();
    if (!r.ok) {
      this.game.hud.toast(`Line-up: ${r.why}`, 5);
      return r;
    }
    this.finishChallenge('lineUp', r.score ?? 0);
    return r;
  }

  /** What the challenges are doing, for the panel and the console. */
  describeChallenges(): string {
    const g = this.game;
    const cold = g.coldRun;
    const running = cold.active ? `cold start running: ${Math.floor(cold.time)} s, ${cold.left.size} of ${cold.total} left` : `${this.coldQuadIds().length} quads are cold`;
    return `${g.challenges.lines().map((l) => `${l.label}: ${l.text}`).join('; ')}. ${running}`;
  }

  /** A result for a challenge: to the board with a toast, and a girl says something. */
  finishChallenge(kind: string, value: number): Result {
    const g = this.game;
    const r = this.noteChallenge(kind, value);
    const text = formatChallenge(kind, value);
    g.hud.toast(`${labelOf(CHALLENGE_KINDS, kind)}: ${text}${r.best ? '. Your best!' : ''}`, 4);
    g.companions.find((c) => c.availability().canRemark)?.voice.say(r.best ? 'challengeBest' : 'challengeDone', { force: true });
    return r;
  }

  noteChallenge(kind: string, value: number): Result {
    const g = this.game;
    const r = g.challenges.submit(kind, value);
    if (r.best) g.jobBoardView.refresh();
    return r;
  }

  /** You ask to be timed up the hill (Enter by the start cones): the clock runs when you ride through them. */
  askForClimb(): void {
    const g = this.game;
    g.hillClimb.arm();
    g.askGirls('climb');
    g.hud.toast('Hill climb: ride through the start cones when you are ready, then up through the gates to the top', 5);
  }

  /** What the hill climb needs to know to offer it to a girl (npc/hillClimb.ts). */
  climbContext(ridden: unknown, kind = 'climb'): object {
    const g = this.game;
    const asked = g.asking?.kind === kind;
    return {
      girls: g.askedGirls(asked),
      options: g.askedOptions(ridden, asked),
      claims: g.ownership.claims,
      busy: g.race.active || g.drag.active || (kind === 'climb' ? g.coneCourse.active : g.hillClimb.active) || !!g.recalling || g.fallingOut.active,
      dark: !asked && g.daylight.darkness > 0.6, // asked, she'll go up in the dark (the quads have lights)
    };
  }

  /** The girl and the quad a run's event names, or nothing. */
  private runner(e: RunEvent): { c: RunGirl, unit: RunUnit, id: string } | null {
    const g = this.game;
    const c = g.companions.find((o) => o.character.id === e.girl);
    const unit = g.girlUnits.find((u) => u.id === e.pick);
    return c && unit && e.girl ? { c, unit, id: e.girl } : null;
  }

  /** Her drive through a run's gates (HerDrive's race mode): from `via` to the start, `there` through the gates, at `cruise`. */
  private runPlan(run: Run, id: string, via: Spot[], there: Spot[], start: Gate, cruise: number): object {
    return {
      race: {
        route: [...via, ...there],
        gridIndex: via.length + 1,
        assistYaw: Math.atan2(start.tx, start.tz),
        cruise,
        throttle: 1,
        keepDriving: this.random() < this.game.race.p.keepRidingChance,
        go: () => run.go(),
        alive: () => run.active,
        onGrid: () => run.grid(id),
        onFinish: () => {},
        onAbort: () => run.abort(id),
      },
    };
  }

  /** She chose to climb: she drives her quad to the cones, waits a moment, then goes (HerDrive's race mode through the gates). */
  startHillClimb(e: RunEvent): void {
    const g = this.game;
    const r = this.runner(e);
    if (!r) return g.hillClimb.stand();
    const hc = g.hillClimb;
    // From the farm she goes by the gateways (world/fields.ts): in from Brook Meadow, or down the lane and across the ford, then along the pasture's
    // bottom to the cones. Wherever her way meets the electric fence she goes round by its gap (#1647).
    const { lane, stream: water } = g.world.layout.hill;
    const there: Spot[] = climbRoute(g.climbGates, hc.p);
    const via = g.world.fields.route(r.unit.quad.position, there[0]).slice(0, -1).map((p) => ({ x: p.x, z: p.z }));
    const last = via[via.length - 1];
    if (last && Math.abs(last.x - lane.x) < 6) via.push({ x: lane.x, z: water.z + 9 }); // in by the ford: straight on over it before she turns
    const wire = createElectricFence(g.world.layout);
    const way = wire ? wire.wayThrough([r.unit.quad.position, ...via, there[0]]).slice(1, -1).map((p) => ({ x: p.x, z: p.z })) : via;
    const confidence = r.c.driveConfidence ?? r.c.params.driveConfidence;
    r.c.voice.say('climbOff', { force: true });
    g.sendToDrive(r.c, r.unit.quad, this.runPlan(hc, r.id, way, there, g.climbGates[0], hc.p.cruise + 3 * confidence));
  }

  /** You ask to be timed up the gravel pit's wall (Enter by the cones on its floor): the clock runs when you ride through them. */
  askForPit(): void {
    const g = this.game;
    g.pitClimb?.arm();
    g.hud.toast(PIT_ASK_MESSAGE, 5);
  }

  /** You ask to be timed round the cones (Enter by the first ones): Amy lays them out, and the clock runs when you ride through the start. */
  askForCones(): void {
    const g = this.game;
    g.coneField.standUp();
    g.coneCourse.arm();
    g.askGirls('cones');
    g.hud.toast(CONE_ASK_MESSAGE, 5);
  }

  /** Stands the cones up (your E at them, or Amy tidying, or a new run starting). */
  standCones(): void {
    this.game.coneField.standUp();
  }

  /** She chose the cone course: she drives to the first cones, waits, then weaves through (HerDrive's race mode through the gates). */
  startConeCourse(e: RunEvent): void {
    const g = this.game;
    const r = this.runner(e);
    if (!r) return g.coneCourse.stand();
    const cc = g.coneCourse;
    g.coneField.standUp();
    let there: Spot[] = climbRoute(g.coneGates, cc.p, 5);
    g.coneKnocking = cc.knocksOnPurpose(r.id);
    if (g.coneKnocking) there = knockRoute(g.coneGates, there);
    const via = g.world.fields.route(r.unit.quad.position, there[0]).slice(0, -1).map((p) => ({ x: p.x, z: p.z }));
    const confidence = r.c.driveConfidence ?? r.c.params.driveConfidence;
    r.c.voice.say(g.coneKnocking ? 'coneKnock' : 'coneOff', { force: true });
    g.sendToDrive(r.c, r.unit.quad, this.runPlan(cc, r.id, via, there, g.coneGates[0], (r.id === 'jess' ? cc.p.cruiseJess : cc.p.cruiseAmy) + confidence));
  }
}
