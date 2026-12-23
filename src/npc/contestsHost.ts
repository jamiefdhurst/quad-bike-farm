// The contests set up in the load (#1890, from game.ts's load): the doughnuts and the jump, the race and the drag race with their start lines,
// follow the leader, the hill climb, the pit climb, Amy's cone course, the records and the chalkboard's challenges, and the hosts that act on
// them (racesHost.ts, timedRunsHost.ts). Each is called where its block of the load was, so nothing is built in a different order; each run is
// dealt from a stream of its own. Tested on a stand-in game in tests/contestsLoadParts.test.js.

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { stream } from '../core/random.ts';
import { DoughnutWatch, DOUGHNUT_PARAM_RANGES } from './doughnuts.ts';
import { JumpWatch, type Ramp } from './jumps.ts';
import { Convoy, CONVOY_PARAM_RANGES } from './convoy.ts';
import { Race, RACE_PARAM_RANGES } from './race.ts';
import { Drag, DRAG_PARAM_RANGES } from './drag.ts';
import { HillClimb, climbGates, CLIMB_PARAM_RANGES, DEFAULT_CLIMB_PARAMS, type ClimbCourse } from './hillClimb.ts';
import { ConeCourse, ConeField, coneGates, coneSpots, courseRules, DEFAULT_CONE_PARAMS, CONE_PARAM_RANGES, type ConeLayout } from './coneCourse.ts';
import { RacesHost, type RaceGirl } from './racesHost.ts';
import { TimedRunsHost } from './timedRunsHost.ts';
import { Records, DEFAULT_RECORD_PARAMS, RECORD_PARAM_RANGES } from '../world/records.ts';
import { PitClimb, PIT_PARAM_RANGES } from '../world/pitClimb.ts';
import { Challenges, ColdStartRun, CleanWatch, DEFAULT_CHALLENGE_PARAMS, CHALLENGE_PARAM_RANGES } from '../world/challenges.ts';
import { nearestTrackFraction, buildStartLine, buildClimbCones, buildClimbFlags, buildConeCourse } from '../world/startLine.ts';
import type { Track } from '../world/track.ts';
import { buildDragStrip, type DragStrip } from '../world/dragStrip.ts';
import { buildLineUpBays } from '../world/lineUpBays.ts';

interface Spot { x: number; z: number }
type HeightAt = (x: number, z: number) => number;

/** A girl, as the jump and the doughnuts hand her their numbers. */
interface JumpGirl extends RaceGirl {
  doughnutParams?: object;
  jumpParams?: object;
  jumpClear?: (ramp: Ramp, jp: { runUp: number }) => boolean;
}
interface JumpsGame {
  seed: number;
  companions: JumpGirl[];
  doughnutWatch?: DoughnutWatch;
  jumpWatch?: JumpWatch;
  /** built later in the load (setUpContests), so read when she asks */
  racesHost?: RacesHost;
}
const isJumpsGame = (g: object): g is JumpsGame => 'companions' in g && 'seed' in g;

/** Amy watching Jess's doughnuts and having a go (npc/doughnuts.ts), and the girls taking turns at the ramp (npc/jumps.ts). */
export function setUpJumps(game: object): void {
  if (!isJumpsGame(game)) throw new Error('the jump and the doughnuts need the girls and the seed');
  const doughnuts = new DoughnutWatch(undefined, stream(game.seed, 'doughnuts'));
  game.doughnutWatch = doughnuts;
  const jumps = new JumpWatch(undefined, stream(game.seed, 'jumps')); // and they rate each other's landings
  game.jumpWatch = jumps;
  for (const c of game.companions) {
    c.doughnutParams = doughnuts.p;
    c.jumpParams = jumps.p;
    c.jumpClear = (ramp, jp) => game.racesHost?.jumpLineClear(c, ramp, jp) ?? false;
  }
}

/** What the contests' set-up reads. What it builds is written on the game by name, for the features, the hosts and the panel. */
interface ContestsGame {
  scene: THREE.Object3D;
  seed: number;
  farm: { day: number };
  world: {
    track: Pick<Track, 'sample'>;
    layout: {
      yard: Spot;
      trackHalfWidth: number;
      dragStrip: DragStrip;
      hill: { climb: ClimbCourse };
      coneCourse: ConeLayout;
      lineUp: Parameters<typeof buildLineUpBays>[2];
    };
    fields: { quarry?: { climb: ClimbCourse } | null };
    heightAt: HeightAt;
  };
  [built: string]: unknown;
}
const isContestsGame = (g: object): g is ContestsGame => ['scene', 'seed', 'farm', 'world'].every((n) => n in g);

/**
 * Racing: follow the leader (npc/convoy.ts), the girls' lap of the track from a start line by the yard (npc/race.ts), a drag race down the
 * straight against one girl (npc/drag.ts), the bests kept from day to day on the barn's chalkboard (world/records.ts), timed runs up the hill
 * pasture (npc/hillClimb.ts) and the gravel pit's climb wall (world/pitClimb.ts), Amy's cone course (npc/coneCourse.ts), and the challenges on
 * the chalkboard (world/challenges.js): the cold start, the line-up in the yard's painted bays and the clean climb.
 */
export function setUpContests(game: object): void {
  if (!isContestsGame(game)) throw new Error('the contests need the scene, the seed, the day and the world');
  const { scene, world } = game;
  const L = world.layout;
  const heightAt: HeightAt = (x, z) => world.heightAt(x, z);
  game.convoy = new Convoy(undefined, stream(game.seed, 'convoy'));
  game.race = new Race(undefined, stream(game.seed, 'racePicks'));
  const raceStart = nearestTrackFraction(world.track, L.yard.x, L.yard.z);
  game.raceStart = raceStart;
  buildStartLine(scene, heightAt, world.track, raceStart, L.trackHalfWidth);
  game.drag = new Drag(undefined, stream(game.seed, 'dragPicks'));
  buildDragStrip(scene, heightAt, L.dragStrip);
  game.records = new Records(game.farm.day);
  const recordParams = { ...DEFAULT_RECORD_PARAMS };
  game.recordParams = recordParams;
  const hillGates = climbGates(L.hill.climb);
  game.climbGates = hillGates;
  const hillClimb = new HillClimb(hillGates, { ...DEFAULT_CLIMB_PARAMS }, stream(game.seed, 'hillClimb'));
  game.hillClimb = hillClimb;
  buildClimbCones(scene, heightAt, hillGates);
  registerTuning(TUNE.girlsDo, 'Hill climb', hillClimb.p, CLIMB_PARAM_RANGES);
  const quarry = world.fields.quarry;
  const pitGates = quarry ? climbGates(quarry.climb) : null;
  game.pitGates = pitGates;
  const pitClimb = pitGates ? new PitClimb(pitGates) : null;
  game.pitClimb = pitClimb;
  if (pitGates && pitClimb) {
    buildClimbFlags(scene, heightAt, pitGates); // flags planted in the wall, not cones standing plumb against it
    registerTuning(TUNE.world, 'Pit climb', pitClimb.p, PIT_PARAM_RANGES);
  }
  const gates = coneGates(L.coneCourse);
  game.coneGates = gates;
  const coneParams = { ...DEFAULT_CONE_PARAMS }; // the course's own (its `p`), which the cones read too
  const coneCourse = new ConeCourse(gates, coneParams, stream(game.seed, 'coneCourse'));
  game.coneCourse = coneCourse;
  const coneField = new ConeField(coneSpots(gates), coneParams);
  game.coneField = coneField;
  game.coneView = buildConeCourse(scene, heightAt, coneField.cones, { gates, rules: courseRules(gates, coneParams) }); // the numbers, the board and the poles (#831)
  game.coneKnocking = false; // the girl running it means to knock the cones (Jess, now and then)
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 3), new THREE.MeshBasicMaterial({ visible: false })); // look at it and press E to stand them up
  proxy.position.set(gates[0].x, world.heightAt(gates[0].x, gates[0].z) + 0.7, gates[0].z);
  scene.add(proxy);
  game.coneProxy = proxy;
  registerTuning(TUNE.girlsDo, 'Cone course', coneCourse.p, CONE_PARAM_RANGES);
  registerTuning(TUNE.items, 'Records', recordParams, RECORD_PARAM_RANGES);
  const challengeParams = { ...DEFAULT_CHALLENGE_PARAMS };
  game.challengeParams = challengeParams;
  registerTuning(TUNE.items, 'Challenges', challengeParams, CHALLENGE_PARAM_RANGES);
  game.challenges = new Challenges(game.farm.day);
  game.coldRun = new ColdStartRun(challengeParams);
  game.cleanWatch = new CleanWatch();
  game.ranToday = new Set(); // ids of the quads whose engine has run since this day began: the rest are cold
  game.lineUpBays = buildLineUpBays(scene, heightAt, L.lineUp);
  game.racesHost = new RacesHost(game, game.seed);
  game.timedRuns = new TimedRunsHost(game, game.seed);
}

interface Tuned { p: object }
interface TunedGame { race: Tuned; drag: Tuned; convoy: Tuned; doughnutWatch: Tuned }
const isTunedGame = (g: object): g is TunedGame => ['race', 'drag', 'convoy', 'doughnutWatch'].every((n) => n in g);

/** The contests' tuning, where the girls' others are registered, so the Tune tab lists them in the same order as before. */
export function tuneContests(game: object): void {
  if (!isTunedGame(game)) throw new Error('the contests are tuned once they are set up');
  registerTuning(TUNE.girlsDo, 'Racing', game.race.p, RACE_PARAM_RANGES);
  registerTuning(TUNE.girlsDo, 'Drag race', game.drag.p, DRAG_PARAM_RANGES);
  registerTuning(TUNE.girlsDo, 'Follow the leader', game.convoy.p, CONVOY_PARAM_RANGES);
  registerTuning(TUNE.girlsDo, 'Doughnuts', game.doughnutWatch.p, DOUGHNUT_PARAM_RANGES);
}

/** What the records board reads: the chalkboard's view, and whether your hands are free. */
interface RecordsBoardGame {
  interaction: { add(entry: object): void };
  jobBoardView: { recordsProxy: THREE.Object3D, recordsPrompt(): string, open(): void };
  player: { isRiding: boolean };
  handsFull?: unknown;
}
const isRecordsBoardGame = (g: object): g is RecordsBoardGame => ['interaction', 'jobBoardView', 'player'].every((n) => n in g);

/** The records on the barn's chalkboard (world/records.ts): look at them and press E to read them up close. */
export function addRecordsReading(game: object): void {
  if (!isRecordsBoardGame(game)) throw new Error('the records board needs the chalkboard and the interaction list');
  game.interaction.add({
    target: game.jobBoardView.recordsProxy,
    isAvailable: () => !game.handsFull && !game.player.isRiding,
    prompt: () => game.jobBoardView.recordsPrompt(),
    feedback: 'paper',
    interact: () => game.jobBoardView.open(),
  });
}

/** What standing the cones up reads: the cones, whether a run is on, and whether your hands are free. */
interface ConeTidyGame {
  interaction: { add(entry: object): void };
  coneProxy: THREE.Object3D;
  coneField: { downCount: number };
  coneCourse: { active: boolean };
  player: { isRiding: boolean };
  handsFull?: unknown;
  standCones(): void;
}
const isConeTidyGame = (g: object): g is ConeTidyGame => ['interaction', 'coneProxy', 'coneField', 'coneCourse', 'player', 'standCones'].every((n) => n in g);

/** The cone course: look at the first cones and press E to stand the knocked ones up. */
export function addConeTidy(game: object): void {
  if (!isConeTidyGame(game)) throw new Error('standing the cones up needs the cones and the interaction list');
  game.interaction.add({
    target: game.coneProxy,
    isAvailable: () => !game.handsFull && !game.player.isRiding && game.coneField.downCount > 0 && !game.coneCourse.active,
    prompt: () => 'Stand the cones up',
    feedback: 'putDown',
    interact: () => game.standCones(),
  });
}
