import * as THREE from 'three';
import { attachKeepingSize } from './attachKeepingSize.ts';
import { driveMood, pickConfidence, afterDrive } from './driveMood.ts';
import { HerDrive } from './herDriving.ts';
import { DEFAULT_STARTING_PARAMS } from './startingAttempt.ts';
import { DEFAULT_LINEUP_PARAMS, parkRoute, type Placed } from './lineUp.ts';
import { DEFAULT_HOME_PARAMS, bringsItHome, pickHomeSpot } from './homeParking.ts';
import { solveTwoBone, orientHand } from './armIK.ts';
import { curlHand } from './companionGrip.ts';
import { barHold, closeOnBar, newBarHold } from './barHold.ts';
import { WHEEL_CURL, isWheelGrip, wheelFingers } from './wheelHold.ts';
import { AutoShifter, NoviceShifter, DEFAULT_SHIFTER_PARAMS, DEFAULT_NOVICE_PARAMS } from '../vehicle/autoShifter.ts';
import { DEFAULT_TRACTOR_START_PARAMS } from './tractorStart.ts';
import { CrankAttempt, DEFAULT_CRANK_ATTEMPT_PARAMS, needsStartingHandle } from './crankAttempt.ts';
import { PushStart, DEFAULT_PUSH_PARAMS } from './pushStart.ts';
import { onTarmac } from './tarmac.ts';
import { crossesWire, driveNext, driveRoute, type FencePlan } from '../world/electricFence.ts';
import { isTail, towedBy } from '../vehicle/trailerObstacle.ts';
import { pickOuting, roadSpots, type DEFAULT_OUTING_PARAMS, type OutingLayout, type OutingSpot } from './outings.ts';
import { DEFAULT_SIGHT_PARAMS, pickSight, sightsFrom, type SightsFound } from './sights.ts';
import { TowSteer, DEFAULT_TOW_STEER_PARAMS, type TowLine } from './towSteer.ts';
import { MotoNerve, refusesMoto, speedShare, DEFAULT_MOTO_PARAMS } from './motoGo.ts';
import { poseRiding } from './ridingPose.ts';
import { reachForGrips } from './gripReach.ts';
import { updateShoulderLook, twistSpine, type ShoulderLook } from './shoulderLook.ts';
import type { DriveParams, DriveSkill, FollowWay, HerDriveOptions, HerOuting, Lead } from './herDriving.ts';
import type { CompanionParams } from './companionParams.ts';
import type { GirlData, GirlLook, GirlQuad, GirlState, WalkTarget } from './girlState.ts';
import type { CharacterRig } from './characterRig.ts';
import type { Chances } from '../core/random.ts';

// Her driving a quad herself, as Companion states and methods: getting on the
// front, driving (the logic is HerDrive in herDriving.js), shuffling between
// the front seat and the back, and her hands on the grips. Mixed into
// Companion by companion.js.

/** A point on the ground. */
interface Flat { x: number, z: number }

/** Where she is to put a quad: the way there and which way it faces, and what it is for (the row, bringing it home, yours back, a light to work by). */
export interface ParkPlan {
  route: Flat[];
  yaw?: number;
  crooked?: boolean;
  nick?: boolean;
  home?: boolean;
  light?: boolean;
  then?: (result: string | null) => void;
}

/** Her taking yours off for a spin (nickIt.ts): how far through, for how long, how fast she brings it back and where to. */
export interface NickJob { quad: GirlQuad, phase: string, seconds: number, returnSpeed: number, slot: Placed, laughed: number }

/** A lift somewhere far (#1066): how, where it parks near, and what she does on arrival. */
export interface Lift {
  how: string;
  parkWithin?: number;
  arrive?: (() => unknown) | null;
  // What mindsHost.takeLift keeps on it: what for, the place, the quad, how long since, and whether she's on.
  for?: string;
  place?: { x: number, z: number };
  quad?: GirlQuad | null;
  since?: number;
  boarded?: boolean;
}

/** A sight she drives you to (sights.ts): where she points, and her line. */
interface SightSeen { look: Flat, line: string }

/** Whether a trip's sight is one she can point at and talk about. */
function isSight(x: object): x is SightSeen {
  return 'look' in x && typeof x.look === 'object' && x.look !== null && 'line' in x && typeof x.line === 'string';
}

/** The thing she is following's collider: a vehicle, which always has one. */
function colliderOf(lead: object): number {
  if (!('physics' in lead) || typeof lead.physics !== 'object' || lead.physics === null || !('collider' in lead.physics)) {
    throw new TypeError('following something with no collider');
  }
  const c: unknown = lead.physics.collider;
  if (typeof c !== 'object' || c === null || !('handle' in c) || typeof c.handle !== 'number') throw new TypeError('following something with no collider');
  return c.handle;
}

/** Her drive, as she runs it: HerDrive (herDriving.ts), or TowSteer on the end of a rope (towSteer.ts). */
/** Her own go at the front (herDriving.ts), as the wheel and coaching reach into it: what a tow (towSteer.ts) or a wait in a bog has none of. */
export type OwnDrive = GirlDrive & Pick<HerDrive, 'phase' | 'cruiseScale' | 'boost' | 'waveStop' | 'pullUp' | 'resume' | 'setCruiseScale' | 'coachable' | 'isMoment'>;
const isOwnDrive = (d: GirlDrive): d is OwnDrive => 'pullUp' in d && typeof d.pullUp === 'function';

/** Her drive as her own go at the front, or null for a tow or a wait in a bog: coaching and the ride's wheel treat those as no drive (#1891). */
export function ownDriveOrNull(d: GirlDrive | null | undefined): OwnDrive | null {
  return d && isOwnDrive(d) ? d : null;
}

/** Her drive as her own go at the front. Throws for a tow or a wait in a bog, as the JavaScript did calling what they haven't got. */
export function ownDrive(d: GirlDrive): OwnDrive {
  if (!isOwnDrive(d)) throw new TypeError('her drive is not her own go at the front (herDriving.ts)');
  return d;
}

export interface GirlDrive {
  // her own go at the front has these (herDriving.ts), for the wheel and coaching; a tow or a wait in a bog has none
  isMoment?(skill: string): boolean;
  boost?: number;
  race?: unknown;
  canWaveStop?(): boolean;
  jump?: HerDrive['jump'];
  done: boolean;
  result: string | null;
  towing?: boolean;
  strandedInBog?: boolean;
  park: ParkPlan | null;
  follow: (() => Lead | null) | null;
  trip?: HerDrive['trip'];
  controls: { throttle: number, brake: number, steer: number, starter?: boolean, reverse?: boolean };
  armSignal?: { fresh: boolean, way: string | null, out: boolean, k: number, update(dt: number, at: null, random: () => number): unknown, force?(way: string, seconds?: number): void };
  /** HerDrive's: the lane's tarmac, where she gives arm signals, and backing up on demand (the debug panel) */
  lane?: ((x: number, z: number) => boolean) | null;
  forceReverse?(seconds?: number): boolean;
  attempt?: unknown;
  /** where her drive has got to ('start', 'settle', 'drive' and the rest) */
  phase: string;
  /** HerDrive's: waiting for someone to get on the back, and how many times she has stalled it */
  waitForPassenger?: boolean;
  stalls?: number;
  stop(reason?: string): void;
  update(dt: number): string[];
}

/** The other girl, as her driving reads her. */
interface OtherGirl {
  onHayRide?: boolean;
  trailer?: { quad?: unknown } | null;
  fsm: { is(...states: string[]): boolean };
  claimedQuad?: unknown;
  claimedSeat?: string | null;
  noticeCrooked?(): void;
}

/** A thing to steer round, as a ray from the physics finds it. */
interface RayHit { timeOfImpact?: number, toi?: number }

/** Her go on a big vehicle: how fast, how long, how much throttle and how often Jess stalls it. */
type GoDrive = typeof DEFAULT_TRACTOR_GO_DRIVE;

/** What the mixin adds to her. */
export interface DrivingMixin {
  goParams(params: DriveParams): void;
  requestDrive(quad: GirlQuad, opts?: DriveAsk): void;
  requestTowSteer(quad: GirlQuad, rope: TowLine): void;
  canSteerTowed(quad: GirlQuad, rope: { state?: string, target?: unknown } | null | undefined): boolean;
  needsHandle(quad: GirlQuad): boolean | undefined;
  crankPoint(quad?: GirlQuad): WalkTarget;
  poseCranking(dt: number): void;
  canPushStart(quad: GirlQuad): boolean;
  requestPush(quad: GirlQuad): void;
  pushPoint(quad?: GirlQuad): WalkTarget;
  posePushing(dt: number): void;
  offerRide(quad: GirlQuad): void;
  canOfferRide(quad: GirlQuad): boolean;
  stopDriving(how: string, next?: (() => void) | null): boolean;
  endDrive(): void;
  finishParking(park: ParkPlan, result?: string | null): void;
  friendOnBack(): string | null;
  drivingActions(): { kind: string, label: string, run: () => void }[];
  refusesMoto(q: GirlQuad): boolean;
  refusesStorm(): boolean;
  refuseStorm(): void;
  motMind(q: GirlQuad): string;
  refuseMot(): void;
  seatOff(q: GirlQuad | null | undefined): boolean;
  refuseSeat(): void;
  refuseMoto(): void;
  stepMoto(dt: number): boolean;
  canDrive(q: GirlQuad): boolean;
  wontRide(q: GirlQuad): string | null; // the finding, or '' for a unit with an empty id, as `id &&` gives
  driveMountPoint(): WalkTarget;
  driveProbe(heading: number, distance: number): number;
  followWay(pos: Flat, point: Flat, lead: Flat): FollowWay;
  outingFor(quad: GirlQuad, opts?: { road?: boolean }): HerOuting;
  showSight(sight: object | null | undefined): void;
  driveClear(a: Flat, b: Flat): boolean;
  castFrom(x: number, y: number, z: number, dx: number, dz: number, distance: number, quad: GirlQuad): number;
  poseDriving(dt: number): void;
}

/** What she is asked to do with a drive (requestDrive). */
export interface DriveAsk {
  giveRide?: boolean;
  follow?: boolean;
  race?: NonNullable<HerDriveOptions['race']> & { throttle: number } | null;
  followWho?: (() => Lead | null) | null;
  convoyLead?: boolean;
  doughnut?: Omit<NonNullable<HerDriveOptions['doughnut']>, 'spinning' | 't'> | null;
  jump?: HerDriveOptions['jump'];
  park?: ParkPlan | null;
  showOff?: Omit<NonNullable<HerDriveOptions['showOff']>, 'you'> | null;
}

/** The farm's fields as her driving finds its way about them (world/fields.js). */
interface DriveFields {
  route(from: Flat, to: Flat): Flat[];
  nextWaypoint(pos: Flat, to: Flat, within: number): Flat;
  inFarm(x: number, z: number, margin: number): boolean;
  hill?: { pastFoot(x: number, z: number): boolean, waitSpot: Flat } | null;
  woods?: { pastGate(x: number, z: number): boolean, waitSpot: Flat } | null;
  quarry?: { pastGate(x: number, z: number): boolean, waitSpot: Flat } | null;
}

/** The girl the methods and states are mixed into, as they read her. */
export interface DrivingGirl extends DrivingMixin {
  chance: Chances;
  quad: GirlQuad;
  quads: GirlQuad[];
  drive: GirlDrive | null;
  driveExit: { how: string, next: (() => void) | null } | null;
  params: CompanionParams;
  root: THREE.Object3D;
  scene: THREE.Object3D;
  heading: number;
  character: { id: string };
  fsm: { is(...states: string[]): boolean, transition(name: string, data?: GirlData): void, data: GirlData | null, time: number };
  rig: Pick<CharacterRig, 'bones' | 'play' | 'legSpread' | 'rotateAboutRootAxis' | 'setTimeScale' | 'restPose' | 'restTurns'> & Parameters<typeof poseRiding>[0]['rig'];
  world: {
    fields?: DriveFields | null;
    roads?: { tarmacAt(x: number, z: number): number, road(name: string): unknown, onRoad(name: string, x: number, z: number): boolean } | null;
    layout: Pick<OutingLayout, 'road'> & { hill?: { fence?: FencePlan | null } | null };
    terrain: { collider: { handle: number } };
    heightAt(x: number, z: number): number;
    bogAt(x: number, z: number): number;
  };
  voice: { say(key: string, opts?: { chance?: number, urgent?: boolean }): unknown };
  shoulderLook?: ShoulderLook;
  ridingStance?: ReturnType<typeof poseRiding> | null;
  sittingPose?: string | null;
  seatKind?: string | null;
  driveConfidence?: number;
  driveMood?: number;
  giveRide?: boolean;
  offeredRide?: boolean;
  followWanted?: boolean;
  raceWanted?: DriveAsk['race'];
  followWhoWanted?: DriveAsk['followWho'];
  convoyLeadWanted?: boolean;
  doughnutWanted?: DriveAsk['doughnut'];
  jumpWanted?: DriveAsk['jump'];
  showOffWanted?: DriveAsk['showOff'];
  parkWanted?: ParkPlan | null;
  towWanted?: { rope: TowLine } | null;
  towSteerParams?: typeof DEFAULT_TOW_STEER_PARAMS | null;
  motoRide?: boolean;
  motoNerve?: MotoNerve;
  motoParams: typeof DEFAULT_MOTO_PARAMS;
  nickJob?: NickJob | null;
  tractorStartParams?: typeof DEFAULT_TRACTOR_START_PARAMS | null;
  skillLevels?: DriveSkill & { doubleDeclutch?: number, bumpStart?: number };
  skillMomentWindow?: () => number;
  tarmacParams?: { boostRate: number, speedBoost: number, scareBoost: number } | null;
  outingParams?: typeof DEFAULT_OUTING_PARAMS | null;
  outingSpots?: (() => OutingSpot[]) | null;
  outingForced?: boolean;
  outingTo?: OutingSpot | null;
  followTarget?: (() => Lead | null) | null;
  stranded?: unknown;
  driveEvents: string[];
  startEvents: string[];
  selfEvents: string[];
  crankEvents: string[];
  pushEvents: string[];
  afterDismount?: (() => void) | null;
  probeIgnore?: number | null;
  ctlHand?: { arm: number } | null;
  ctlHandK?: number;
  onPractice?: ((what: string) => void) | null;
  crankAttempt?: CrankAttempt | null;
  crankParams?: typeof DEFAULT_CRANK_ATTEMPT_PARAMS | null;
  crankReach?: number;
  crankAngle?: number;
  afterCrank?: (() => void) | null;
  pushAttempt?: PushStart | null;
  pushParams?: typeof DEFAULT_PUSH_PARAMS | null;
  pushReach?: number;
  pushWalking?: boolean;
  shuffleFrom: THREE.Vector3;
  takeOverPlan?: string | null;
  carGo?: { driveFor(id: string): { speedMin: number, speedMax: number, forMin: number, forMax: number, maxThrottle: number } } | null;
  tractorGo?: GoDrive | null;
  cabGo?: GoDrive | null;
  utvGo?: GoDrive | null;
  noviceParams?: typeof DEFAULT_NOVICE_PARAMS | null;
  isResting: boolean;
  restPhase?: string | null;
  lift?: Lift | null;
  homeParams?: typeof DEFAULT_HOME_PARAMS | null;
  lineUpParams?: typeof DEFAULT_LINEUP_PARAMS | null;
  seatedByChoice?: boolean;
  inStorm?: boolean;
  motMinds?: ((id: string) => string) | null;
  knows?: { blocking(id: string, q: GirlQuad, p: unknown): string | null } | null;
  walkParams?: unknown;
  sightParams?: typeof DEFAULT_SIGHT_PARAMS | null;
  sightForced?: boolean;
  sightsNow?: (() => SightsFound) | null;
  driveRandom?: (() => number) | null;
  RAPIER: { Ray: new (origin: { x: number, y: number, z: number }, dir: { x: number, y: number, z: number }) => unknown };
  physics: {
    castRay(ray: unknown, max: number, solid: boolean, flags?: unknown, groups?: unknown, collider?: unknown, body?: unknown,
      filter?: (c: { handle: number }) => boolean): RayHit | null;
  };
  collider: { handle: number };
  trailers?: (() => Parameters<typeof towedBy>[0]) | null;
  gripReach: number;
  lookAhead(quad: GirlQuad, distance: number, weight: number): GirlLook;
  lookAtVehicle(quad: GirlQuad, height: number, weight: number): GirlLook;
  setColliderEnabled(on: boolean): void;
  seatOffset(front?: boolean): THREE.Vector3;
  standOffset(): THREE.Vector3;
  seatPoseName(front: boolean): string;
  takenByOther(q: GirlQuad, seat?: string): boolean;
  endCall(): void;
  beginTipCall(): void;
  beginBogCall(): void;
  turnToward(dt: number, yaw: number | undefined): void;
  showOffYou(): ReturnType<NonNullable<HerDriveOptions['showOff']>['you']>;
  driverDoor(): WalkTarget;
  nearSide(): number;
  leaveRest(then?: (() => void) | null): boolean;
  endLineUp(why: string): void;
  continueLineUp(): void;
  others(): OtherGirl[];
  requestStandBeside(q: GirlQuad): void;
  requestMount(q: GirlQuad): void;
  avoidsFriendOn(q: GirlQuad): boolean;
  startPointing(at: { x: number, y: number, z: number }, seconds: number): void;
}

/** How a girl drives the tractor, apart from the clutch (the novice shifter's own numbers are in autoShifter.js). */
export const DEFAULT_TRACTOR_GO_DRIVE = {
  jessSpeedMin: 1.4, // m/s she is happy at...
  jessSpeedMax: 3.4,
  amySpeedMin: 2.5,
  amySpeedMax: 5.5,
  forMin: 40, // seconds of driving before she has had enough
  forMax: 70,
  maxThrottle: 0.7, // the most throttle she gives it
  jessMaxStalls: 6, // she stalls it a lot, and keeps going
};

export const TRACTOR_GO_DRIVE_RANGES = {
  jessSpeedMin: [0.5, 6, 0.1],
  jessSpeedMax: [0.5, 8, 0.1],
  amySpeedMin: [0.5, 8, 0.1],
  amySpeedMax: [0.5, 8.5, 0.1],
  forMin: [10, 300, 5],
  forMax: [10, 400, 5],
  maxThrottle: [0.2, 1, 0.05],
  jessMaxStalls: [0, 15, 1],
};

/** The UTV's go: an automatic, so no clutch to fumble; quicker than the tractor, and neither of them frightened by the speed. */
export const DEFAULT_UTV_GO_DRIVE = {
  jessSpeedMin: 2,
  jessSpeedMax: 5,
  amySpeedMin: 3,
  amySpeedMax: 6,
  forMin: 40,
  forMax: 70,
  maxThrottle: 0.8,
  jessMaxStalls: 6,
};

/** The Tor's or Crag's go: a four-speed with a heavy clutch, so Jess stays in second (8 m/s) and Amy goes up to third. */
export const DEFAULT_CAB_GO_DRIVE = {
  jessSpeedMin: 2,
  jessSpeedMax: 6,
  amySpeedMin: 3,
  amySpeedMax: 8,
  forMin: 40,
  forMax: 70,
  maxThrottle: 0.7,
  jessMaxStalls: 6,
};

const smooth = (t: number): number => t * t * (3 - 2 * t);
const SHUFFLE_DURATION = 0.9; // seconds to slide between the front seat and the back

const _target = new THREE.Vector3();
const _targets = [new THREE.Vector3(), new THREE.Vector3()];
const _holds = [newBarHold(), newBarHold()];
const _hole = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _fingers = new THREE.Vector3();
const _palm = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _toModel = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const ARMS = [
  { side: 1, arm: 'LeftArm', fore: 'LeftForeArm', hand: 'LeftHand', finger: 'LeftHandIndex1', thumb: 'LeftHandThumb1', grip: 'gripLeft' },
  { side: -1, arm: 'RightArm', fore: 'RightForeArm', hand: 'RightHand', finger: 'RightHandIndex1', thumb: 'RightHandThumb1', grip: 'gripRight' },
];

/** A thing she needs by now (her drive, the attempt she started): it is always there in the states that read it. */
function needs<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new TypeError(`no ${what}`);
  return x;
}

/** Her drive params that carry on when an activity is over (HerDrive.carryOn). */
/** The seats behind the driver a friend can be on. */
const BACK_SEATS: (string | null | undefined)[] = ['pillion', 'rack'];

const AFTER_KEYS = ['driveMaxThrottle', 'driveScareSpeed', 'drivePauseChance', 'driveForMin', 'driveForMax', 'driveLoopRadiusMin', 'driveLoopRadiusMax'] as const;

export const drivingStates: Record<string, GirlState<DrivingGirl>> = {
  // On the front seat with the quad hers: starting it, driving, stopping.
  driving: {
    // The way she's going, strongly: a driver glances away now and then, or at a bang, but mostly watches the road (attention.js).
    // Backing up, she looks behind instead, over her shoulder (shoulderLook.js, #194).
    look() {
      if (this.shoulderLook?.looking) return this.shoulderLook.focus(this.quad);
      return this.lookAhead(this.quad, 10, 2);
    },
    enter() {
      const q = this.quad;
      this.setColliderEnabled(false);
      needs(q.riderAnchor, 'driving seat').add(this.root);
      q.frontGirl = this;
      this.root.position.copy(this.seatOffset(true));
      this.root.quaternion.identity();
      this.rig.play('SitIdle', { fade: 0.4 });
      this.rig.legSpread = q.driverStand ? 0 : this.params.legSpread;
      this.sittingPose = this.seatPoseName(true);
      this.driveExit = null;
      // How she feels about it this time: careful, confident or somewhere between.
      this.driveConfidence ??= this.params.driveConfidence;
      const mood = pickConfidence(this.driveConfidence, this.params.driveMoodSwing, this.chance('driveMood'));
      this.driveMood = mood;
      // Giving you a ride: bigger loops, and she waits for you to get on.
      const ride = this.giveRide;
      this.giveRide = false;
      // Her own idea to take you out: it lasts about as long as any drive of hers, rather than until you say stop.
      const offered = this.offeredRide;
      this.offeredRide = false;
      const following = this.followWanted;
      this.followWanted = false;
      const race = this.raceWanted;
      this.raceWanted = null;
      const followWho = this.followWhoWanted;
      this.followWhoWanted = null;
      const convoyLead = this.convoyLeadWanted;
      this.convoyLeadWanted = false;
      const doughnut = this.doughnutWanted;
      this.doughnutWanted = null;
      const jump = this.jumpWanted;
      this.jumpWanted = null;
      const showOff = this.showOffWanted;
      this.showOffWanted = null;
      let park = this.parkWanted;
      this.parkWanted = null;
      // From another field, by the gateways (world/electricFence.ts `driveRoute`): the way to the first point of her route, without it.
      const via = park && this.world.fields ? driveRoute({ fields: this.world.fields, layout: this.world.layout }, this.quad.position, park.route[0]).slice(0, -1) : [];
      if (via.length && park) park = { ...park, route: [...via.map((p) => ({ x: p.x, z: p.z })), ...park.route] };
      // Sat on a dead quad on the tow rope: no engine to start and nowhere of her own to go, just the bars and the brake (towSteer.js).
      const tow = this.towWanted;
      this.towWanted = null;
      if (tow?.rope.target === q) {
        this.drive = new TowSteer(q, tow.rope, { random: this.chance('towSteer'), params: this.towSteerParams ?? { ...DEFAULT_TOW_STEER_PARAMS }, horizon: this.params.towHorizon, distractChance: this.params.towDistractChance });
        q.setDriver(this.drive);
        return;
      }
      const params: DriveParams = driveMood(this.params, mood);
      params.driveSpeedMaxBase = this.params.driveSpeedMax;
      // The mini moto: she is nervous at first and slow, braver the longer she is on it, and in the end comes off (motoGo.js).
      this.motoRide = !!q.unit?.spec.miniMoto && !this.refusesMoto(q);
      if (this.motoRide) {
        this.motoNerve ??= new MotoNerve(this.motoParams, this.chance('motoNerve'));
        this.motoNerve.begin();
        const share = speedShare(this.motoNerve.nerve, this.motoParams);
        params.driveSpeedMax *= share;
        params.driveSpeedMin = Math.min(params.driveSpeedMin, params.driveSpeedMax);
        this.voice.say(this.motoNerve.goes === 1 ? 'motoStart' : 'motoBrave', { chance: 1 });
      }
      // What she goes back to if she carries on driving when an activity is over (HerDrive.carryOn).
      const after = Object.fromEntries(AFTER_KEYS.map((k) => [k, params[k]]));
      if (offered) {
        params.driveForMin = this.params.offerRideForMin;
        params.driveForMax = this.params.offerRideForMax;
      }
      if (following) {
        // Keeping up with you takes more throttle than pottering about, and she minds speed less.
        params.driveMaxThrottle = Math.min(1, this.params.followMaxThrottle * (params.driveSpeedMax / this.params.driveSpeedMax));
        params.driveScareSpeed = this.params.followScareSpeed;
      }
      if (convoyLead) {
        // Out in front of the other girl: big loops, and she keeps going until the convoy ends.
        params.driveForMin = params.driveForMax = 1e6;
        params.driveLoopRadiusMin *= this.params.rideLoopScale;
        params.driveLoopRadiusMax *= this.params.rideLoopScale;
      }
      if (doughnut || jump || showOff) {
        params.driveMaxThrottle = 1;
        params.driveScareSpeed = 99; // she's not frightened by the speed, only by tipping over
      }
      const nick = this.nickJob;
      if (nick?.phase === 'away') params.driveForMin = params.driveForMax = nick.seconds; // having fun with yours, for as long as she likes
      if (park) {
        // Tidying: slow and careful, nothing frightens her off. Bringing yours back is quicker.
        params.driveSpeedMin = params.driveSpeedMax = park.nick ? needs(nick, 'job of bringing yours back').returnSpeed : this.params.parkSpeed;
        params.driveScareSpeed = 99;
        params.drivePauseChance = 0;
      }
      if (race) {
        // Racing: flat out, no pauses, nothing frightens her off.
        params.driveMaxThrottle = race.throttle;
        params.driveScareSpeed = 99;
        params.drivePauseChance = 0;
      }
      if (ride || q.passenger) {
        params.driveLoopRadiusMin *= this.params.rideLoopScale;
        params.driveLoopRadiusMax *= this.params.rideLoopScale;
      }
      if (q.tractor || q.driverStand) this.goParams(params);
      this.drive = new HerDrive(q, {
        params,
        random: this.chance('driving'),
        tractorStarting: this.tractorStartParams ?? DEFAULT_TRACTOR_START_PARAMS,
        passenger: () => !!q.passenger,
        skill: this.skillLevels,
        startingParams: { ...DEFAULT_STARTING_PARAMS, pullWhenFlat: this.params.startPullWhenFlat },
        momentWindow: this.skillMomentWindow?.(),
        friend: () => this.friendOnBack(),
        waitForPassenger: ride,
        after,
        race,
        park,
        doughnut: doughnut ? { ...doughnut, spinning: false, t: 0 } : null,
        jump,
        lane: q.signals || q.tractor || q.driverStand || !this.world.roads ? null : (x, z) => needs(this.world.roads, 'roads').tarmacAt(x, z) > 0.5,
        tarmac: this.tarmacParams && needs(this.world.roads, 'roads').road('farm') && !q.tractor && !q.driverStand ? { at: (x, z) => onTarmac(this.world.roads, x, z), p: this.tarmacParams } : null,
        showOff: showOff ? { ...showOff, you: () => this.showOffYou() } : null,
        outing: q.car && this.outingParams && this.outingSpots && this.world.fields
          ? this.outingFor(q, { road: true })
          : this.outingParams && this.outingSpots && this.world.fields && !race && !park && !doughnut && !jump && !showOff && !following && !convoyLead && !q.tractor && !q.driverStand && !this.motoRide
            ? this.outingFor(q)
            : null,
        tires: offered,
        follow: following ? () => {
          const lead = (followWho ?? this.followTarget)?.();
          return lead && lead !== q ? lead : null;
        } : null,
        followWay: following && this.world.fields ? (pos, point, lead) => this.followWay(pos, point, lead) : null,
        probe: (heading, distance) => this.driveProbe(heading, distance),
        isClear: (a, b) => this.driveClear(a, b),
      });
      q.setDriver(this.drive);
    },
    update(dt) {
      const q = this.quad;
      const d = needs(this.drive, 'drive');
      this.root.position.copy(this.stranded ? this.standOffset() : this.seatOffset(true));
      this.rig.legSpread = q.driverStand || this.stranded ? 0 : this.params.legSpread;

      // You've got on: she moves onto the back (or off, if there's no back).
      if (q.rider) {
        d.stop('taken');
        q.setDriver(null);
        this.driveEvents.push('taken');
        if (q.hasPillion && !this.takenByOther(q, 'pillion')) this.fsm.transition('shuffling', { to: 'pillion' });
        else this.fsm.transition('dismounting');
        return;
      }
      if (q.isTipped) {
        this.endCall();
        q.setDriver(null);
        this.driveEvents.push('done:scared');
        this.afterDismount = () => this.beginTipCall(); // out and stood beside it, waving for you (companionStranded.js)
        this.fsm.transition('dismounting');
        return;
      }

      const lead = d.follow?.();
      this.probeIgnore = lead ? colliderOf(lead) : null;
      for (const e of d.update(dt)) {
        if (e.startsWith('practice:')) this.onPractice?.(e.slice(9));
        else if (e.startsWith('start:')) this.startEvents.push(e.slice(6));
        else if (e.startsWith('sight:')) this.showSight(d.trip?.sight);
        else this.driveEvents.push(e);
      }
      if (this.motoRide && !d.done && this.stepMoto(dt)) return;
      if (d.done && d.strandedInBog && !this.stranded) return this.beginBogCall(); // given up on the mud: stays up on it, waving, rather than getting off
      if (d.done) this.endDrive();
    },
    exit() {
      this.endCall();
      this.sittingPose = null;
      this.motoRide = false;
      this.motoNerve?.end();
      if (this.quad.driver === this.drive) this.quad.setDriver(null);
      if (this.quad.frontGirl === this) this.quad.frontGirl = null;
    },
  },

  // At the front of the Tor or Crag with its starting handle in the bumper, swinging it because the battery is flat (crankAttempt.js).
  cranking: {
    look() {
      return this.lookAtVehicle(this.quad, 0.6, 2);
    },
    enter() {
      this.rig.play('Idle', { fade: 0.3 });
      this.crankAttempt = new CrankAttempt(this.quad, this.character.id, { random: this.chance('crank'), params: this.crankParams ?? DEFAULT_CRANK_ATTEMPT_PARAMS });
      this.crankReach = 0;
    },
    update(dt, data) {
      this.turnToward(dt, data.facing);
      const a = needs(this.crankAttempt, 'go with the starting handle');
      const q = this.quad;
      if (q.rider) a.abandon(); // you've got in: she leaves it to you
      for (const e of a.update(dt)) this.crankEvents.push(e);
      if (a.done) {
        const ran = q.engine.isRunning;
        const then = this.afterCrank;
        this.afterCrank = null;
        if (!ran) this.crankEvents.push('noLuck');
        this.fsm.transition('idle', { facing: data.facing });
        if (ran) then?.();
      }
    },
    exit() {
      if (this.crankAttempt && !this.crankAttempt.done) this.crankAttempt.abandon();
      this.crankAttempt = null;
      this.afterCrank = null;
      this.quad.helperPull = false;
    },
  },

  // Behind a vehicle with a flat battery, leaning on the back and walking it along so you can drop the clutch and bump-start it (pushStart.js).
  pushing: {
    look() {
      return this.lookAtVehicle(this.quad, 0.8, 1.5);
    },
    enter() {
      this.rig.play('Idle', { fade: 0.3 });
      this.pushWalking = false;
      this.pushReach = 0;
      this.setColliderEnabled(false);
      const mass = this.quad.physics.body.mass();
      this.pushAttempt = new PushStart(this.quad, this.character.id, mass, { random: this.chance('pushStart'), params: this.pushParams ?? DEFAULT_PUSH_PARAMS, skill: this.skillLevels?.bumpStart ?? 0.5 });
    },
    update(dt) {
      const a = needs(this.pushAttempt, 'push');
      const q = this.quad;
      // You've got off (or never got on): she stops.
      if (!q.rider && !a.done) a.abandon();
      for (const e of a.update(dt)) this.pushEvents.push(e);
      // She keeps to the back of it, a pace behind however it moves.
      const t = this.pushPoint(q);
      const pos = this.root.position;
      const dx = t.position.x - pos.x;
      const dz = t.position.z - pos.z;
      const d = Math.hypot(dx, dz);
      const step = Math.min(d, Math.max(3, q.speed + 2) * dt);
      if (d > 0.001) {
        pos.x += (dx / d) * step;
        pos.z += (dz / d) * step;
      }
      pos.y = this.world.heightAt(pos.x, pos.z);
      this.heading = q.yaw;
      this.root.rotation.y = q.yaw;
      if (a.accel > 0) {
        const m = q.physics.body.mass() * a.accel * dt;
        q.physics.body.applyImpulse({ x: Math.sin(q.yaw) * m, y: 0, z: Math.cos(q.yaw) * m }, true);
      }
      const walking = q.speed > 0.25 || d > 0.3;
      if (walking !== this.pushWalking) {
        this.pushWalking = walking;
        this.rig.play(walking ? 'Walking' : 'Idle', { fade: 0.25 });
      }
      if (walking) this.rig.setTimeScale(Math.min(2, Math.max(0.6, q.speed / this.params.walkAnimSpeed)));
      if (a.done) this.fsm.transition('idle', { facing: q.yaw });
    },
    exit() {
      if (this.pushAttempt && !this.pushAttempt.done) this.pushAttempt.abandon();
      this.pushAttempt = null;
      this.setColliderEnabled(true);
    },
  },

  // Sliding back onto the pillion, or forward onto the front seat.
  shuffling: {
    look() {
      return this.lookAhead(this.quad, 6, 1.5);
    },
    enter(data) {
      const q = this.quad;
      if (data.to === 'pillion' && q.driver === this.drive) q.setDriver(null);
      attachKeepingSize(q.model, this.root);
      this.shuffleFrom = this.root.position.clone();
      this.sittingPose = 'astride';
    },
    exit() {
      this.sittingPose = null;
    },
    update(dt, data) {
      const q = this.quad;
      // You've got on while she was sliding forward: back she goes.
      if (data.to === 'rider' && q.rider) {
        data.to = 'pillion';
        this.shuffleFrom = this.root.position.clone();
        this.fsm.time = 0;
      }
      const front = data.to === 'rider';
      const t = Math.min(1, this.fsm.time / SHUFFLE_DURATION);
      const k = smooth(t);
      const anchor = front ? q.riderAnchor : q.pillionAnchor;
      const end = needs(anchor, 'seat').position.clone().add(this.seatOffset(front));
      this.root.position.lerpVectors(this.shuffleFrom, end, k);
      this.root.position.y += Math.sin(Math.PI * k) * 0.06;
      this.root.quaternion.identity();
      if (t >= 1) {
        // Climbed forward to stop a runaway: once it's stopped, key off and get down.
        if (front && !q.rider && this.takeOverPlan === 'stop') {
          if (q.speed > 0.4) return;
          this.takeOverPlan = null;
          q.engine.setIgnition(false);
          this.fsm.transition('dismounting');
          return;
        }
        this.takeOverPlan = null;
        this.fsm.transition(front && !q.rider ? 'driving' : 'seated');
      }
    },
  },
};

export const drivingMethods: DrivingMixin & ThisType<DrivingGirl> = {
  /**
   * Her go on the tractor, the UTV or the Tor or Crag: slow and steady, not scared off by speed, and (on the two with a clutch) her own
   * way with it: Jess's is the novice's (stays in the low gears, kangaroos, stalls it, grinds the Tor's or Crag's first and second),
   * Amy's is a good driver's. `params` is her drive params for this go, changed in place.
   */
  goParams(params) {
    const jess = this.character.id === 'jess';
    const q = this.quad;
    if (q.car) {
      // Her own car: she drives it every day, so a driver's gear changes, and her own pace (carGo.js: Amy careful, Jess not).
      const d = this.carGo?.driveFor(this.character.id) ?? { speedMin: 5, speedMax: 10, forMin: 70, forMax: 130, maxThrottle: 0.7 };
      params.driveSpeedMin = d.speedMin;
      params.driveSpeedMax = d.speedMax;
      params.driveForMin = d.forMin;
      params.driveForMax = d.forMax;
      params.driveMaxThrottle = d.maxThrottle;
      params.driveScareSpeed = 99;
      this.quad.shifter = new AutoShifter();
      return;
    }
    const t = q.tractor ? this.tractorGo ?? DEFAULT_TRACTOR_GO_DRIVE : q.landRover ? this.cabGo ?? DEFAULT_CAB_GO_DRIVE : this.utvGo ?? DEFAULT_UTV_GO_DRIVE;
    params.driveSpeedMin = jess ? t.jessSpeedMin : t.amySpeedMin;
    params.driveSpeedMax = jess ? t.jessSpeedMax : t.amySpeedMax;
    params.driveForMin = t.forMin;
    params.driveForMax = t.forMax;
    params.driveMaxThrottle = t.maxThrottle;
    params.driveScareSpeed = 99;
    params.driveMaxStalls = jess ? t.jessMaxStalls : params.driveMaxStalls;
    if (q.manual) {
      this.quad.shifter = jess ? new NoviceShifter(DEFAULT_SHIFTER_PARAMS, this.noviceParams ?? DEFAULT_NOVICE_PARAMS, this.chance('noviceShifter')) : new AutoShifter();
      this.quad.shifter.declutchLevel = () => this.skillLevels?.doubleDeclutch; // how often she grinds a gear with no synchromesh
    }
  },

  /** Walks to the front of a quad, gets on and has a little drive; with `giveRide`, waits for you on the back. */
  requestDrive(quad, { giveRide = false, follow = false, race = null, followWho = null, convoyLead = false, doughnut = null, jump = null, park = null, showOff = null } = {}) {
    if (this.seatOff(quad)) return this.refuseSeat(); // its seat is off (#922)
    this.giveRide = giveRide;
    this.offeredRide = false;
    this.followWanted = follow;
    this.raceWanted = race; // a race to drive in (npc/race.ts)
    this.followWhoWanted = followWho; // following something other than you: a convoy (npc/convoy.ts)
    this.convoyLeadWanted = convoyLead; // leading one
    this.doughnutWanted = doughnut; // spinning doughnuts (npc/doughnuts.ts)
    this.showOffWanted = showOff; // riding at you to do a wheelie or a skid (npc/showOff.ts)
    this.jumpWanted = jump; // riding at the ramp in the field (npc/jumps.ts)
    this.parkWanted = park; // moving it into the row in front of the barn (npc/lineUp.ts)
    if (this.fsm.is('driving')) {
      if (quad !== this.quad) this.stopDriving('off', () => this.requestDrive(quad, { giveRide, follow, race, followWho, convoyLead, doughnut, jump, park, showOff }));
      return;
    }
    if (this.fsm.is('shuffling', 'dismounting')) return;
    if (this.fsm.is('seated') && quad === this.quad && this.seatKind !== 'rack') {
      this.fsm.transition('shuffling', { to: 'rider' });
      return;
    }
    if (this.fsm.is('seated', 'mounting')) {
      this.afterDismount = () => this.requestDrive(quad, { giveRide, follow, race, followWho, convoyLead, doughnut, jump, park, showOff });
      this.fsm.transition('dismounting');
      return;
    }
    this.quad = quad;
    if (this.needsHandle(quad)) {
      // A flat battery on the Tor or Crag: the handle first, then she gets in.
      this.afterCrank = () => this.requestDrive(quad, { giveRide, follow, race, followWho, convoyLead, doughnut, jump, park, showOff });
      this.fsm.transition('walking', { goal: 'crank', target: () => this.crankPoint(quad) });
      return;
    }
    if (quad.driverStand) quad.driverGirl = this; // the car's or cab's driver's door opens for her (utvMount.js driverBusy, #309)
    this.fsm.transition('walking', { goal: 'drive', target: () => this.driveMountPoint() });
  },

  /** She gets on a dead quad that is on the end of the tow rope and steers and brakes it behind the towing quad (towSteer.js). */
  requestTowSteer(quad, rope) {
    this.requestDrive(quad);
    this.towWanted = { rope }; // after requestDrive, which can be a drive she was already on: it is read when she sits down
  },

  /** The rope is on this quad, the quad is still, nobody is on it, and she could sit on it. */
  canSteerTowed(quad, rope) {
    return rope?.state === 'hooked' && rope.target === quad && !quad.passenger && quad.speed < 0.5 && this.canDrive(quad);
  },

  /** The Tor's or Crag's battery is too flat for the starter and it is not running: she will have to swing the handle. */
  needsHandle(quad) {
    return needsStartingHandle(quad);
  },

  /** Where she stands to swing the starting handle: in front of the bumper, facing the hole. */
  crankPoint(this: DrivingGirl, quad = this.quad) {
    const hole = needs(quad.crankHole, 'starting handle hole').getWorldPosition(new THREE.Vector3());
    const fx = Math.sin(quad.yaw);
    const fz = Math.cos(quad.yaw);
    const p = new THREE.Vector3(hole.x + fx * 0.8, 0, hole.z + fz * 0.8);
    p.y = this.world.heightAt(p.x, p.z);
    return { position: p, facing: Math.atan2(-fx, -fz) };
  },

  /** Bent forward to the handle in the bumper, both hands on it, turning it while the engine turns over. Runs as a rig poser. */
  poseCranking(dt) {
    if (!this.crankAttempt) {
      this.crankReach = 0;
      return;
    }
    const on = this.fsm.is('cranking') && !this.crankAttempt.done;
    this.crankReach = (this.crankReach ?? 0) + ((on ? 1 : 0) - (this.crankReach ?? 0)) * Math.min(1, dt * 5);
    if (this.crankReach < 0.01) return;
    const k = smooth(Math.min(1, this.crankReach));
    const q = this.quad;
    const rig = this.rig;
    const b = rig.bones;
    rig.rotateAboutRootAxis(b.Spine, AXIS_X, 0.35 * k);
    rig.rotateAboutRootAxis(b.Spine1, AXIS_X, 0.25 * k);
    const hole = needs(q.crankHole, 'starting handle hole').getWorldPosition(_hole);
    // The handle goes round in a circle across the front of the car while she swings.
    this.crankAngle = (this.crankAngle ?? 0) + (this.crankAttempt.turning ? dt * 9 : 0);
    const r = this.crankAttempt.holding ? 0.03 : 0.12;
    _palm.set(Math.cos(this.crankAngle) * r, Math.sin(this.crankAngle) * r + 0.05, 0).applyAxisAngle(AXIS_Y, q.yaw);
    hole.add(_palm);
    const cx = hole.x;
    const cy = hole.y;
    const cz = hole.z;
    for (const a of ARMS) {
      b[a.arm].getWorldPosition(_pole);
      _pole.add(_fingers.set(a.side * 0.3, -0.3, 0.1));
      _fingers.set(a.side * 0.04, 0, 0).applyAxisAngle(AXIS_Y, q.yaw);
      _target.set(cx + _fingers.x, cy, cz + _fingers.z);
      solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, _pole, k);
    }
  },

  /** The vehicle is one she could push-start: a manual (so there is a clutch to drop) that is not running, with you in the seat. */
  canPushStart(quad) {
    return !!quad.manual && !quad.engine.isRunning && !!quad.rider && !quad.isTipped;
  },

  /** Walks round to the back of the vehicle and starts pushing it. */
  requestPush(quad) {
    if (this.stopDriving('off', () => this.requestPush(quad))) return;
    if (this.fsm.is('seated', 'mounting')) {
      this.afterDismount = () => this.requestPush(quad);
      this.fsm.transition('dismounting');
      return;
    }
    this.quad = quad;
    this.fsm.transition('walking', { goal: 'push', target: () => this.pushPoint(quad) });
  },

  /** Where she leans on it: a pace behind the back of the vehicle, facing the way it points. */
  pushPoint(this: DrivingGirl, quad = this.quad) {
    const rearZ = Math.min(...quad.wheels.map((w) => w.z));
    const p = quad.localToWorld(0, 0, rearZ - 0.8);
    p.y = this.world.heightAt(p.x, p.z);
    return { position: p, facing: quad.yaw };
  },

  /** Bent into it, both hands on the back of the vehicle. Runs as a rig poser. */
  posePushing(dt) {
    const a = this.pushAttempt;
    const on = this.fsm.is('pushing') && a && !a.done;
    this.pushReach = (this.pushReach ?? 0) + ((on && a.pushing ? 1 : 0) - (this.pushReach ?? 0)) * Math.min(1, dt * 5);
    if (this.pushReach < 0.01 || !this.pushAttempt) return;
    const k = smooth(Math.min(1, this.pushReach));
    const q = this.quad;
    const rig = this.rig;
    const b = rig.bones;
    rig.rotateAboutRootAxis(b.Spine, AXIS_X, 0.3 * k);
    rig.rotateAboutRootAxis(b.Spine1, AXIS_X, 0.2 * k);
    const rearZ = Math.min(...q.wheels.map((w) => w.z));
    for (const a of ARMS) {
      b[a.arm].getWorldPosition(_pole);
      _pole.add(_fingers.set(a.side * 0.3, -0.3, 0.1));
      q.model.localToWorld(_target.set(a.side * 0.25, 0.95, rearZ - 0.1));
      solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, _pole, k);
    }
  },

  /** You're sat on the back of this parked quad with nobody driving it: she goes over, gets on the front and takes you for a ride. */
  offerRide(quad) {
    // Sat out somewhere: she gets down first.
    if (this.isResting) return void this.leaveRest(() => this.offerRide(quad));
    this.selfEvents.push('offerRide');
    this.requestDrive(quad, { giveRide: true });
    this.offeredRide = true; // after requestDrive, which resets it for anything else she's asked to do
  },

  /** Free to offer you a ride on this quad: standing about, and nobody else is on it or heading for it. */
  canOfferRide(quad) {
    return (this.fsm.is('idle') || (this.fsm.is('resting') && this.restPhase === 'sat')) && this.canDrive(quad) && !this.takenByOther(quad);
  },

  /**
   * If she's driving, she pulls up and then gets off (and does `next`) or
   * moves onto the back. Returns whether she was driving.
   */
  stopDriving(how, next = null) {
    if (!this.fsm.is('driving')) return false;
    this.driveExit = { how, next };
    needs(this.drive, 'drive').stop('asked');
    return true;
  },

  /** Stopped, and had enough: onto the back to wait, or off to stand beside it. */
  endDrive() {
    const q = this.quad;
    const d = needs(this.drive, 'drive');
    const p = this.params;
    const exit = this.driveExit;
    this.driveExit = null;
    this.endCall();
    this.driveEvents.push(`done:${d.result}`);
    if (d.park && !d.park.nick && !d.park.home && d.result !== 'parked') this.endLineUp(`the drive ended: ${d.result}`);
    const nick = this.nickJob;
    if (nick?.phase === 'away' && !exit && d.result === 'bored') {
      // Had her fun: back to where you left it, still driving.
      nick.phase = 'back';
      this.parkWanted = { route: parkRoute(nick.slot, this.lineUpParams ?? DEFAULT_LINEUP_PARAMS), yaw: nick.slot.yaw, crooked: false, nick: true };
      q.setDriver(null);
      this.fsm.transition('driving');
      return;
    }
    if (nick && !(nick.phase === 'back' && d.result === 'parked')) this.nickJob = null; // anything else ends it: she's done, or you've got it back
    this.driveConfidence = afterDrive(this.driveConfidence ?? p.driveConfidence, d.result);
    // A lift to a far place on a quad of her own (#1066): parked there, she gets off and does what she went for (MindsHost.liftArrived).
    // A drive that ended any other way drops it.
    const lift = this.lift?.how === 'quad' ? this.lift : null;
    if (lift) this.lift = null;
    const arrived = !!lift && d.result === 'arrived' && !exit;
    let how = exit?.how;
    if (!how) how = d.towing || d.result === 'parked' || d.result === 'arrived' || d.result === 'gaveUp' || d.result === 'rescued' || d.result === 'noRoom' || this.chance('driveDone')() >= p.driveBackChance ? 'off' : 'back';
    // Done, and getting off: most of the time she drives it back near the barn first, into clear ground east of the row (not at the end of a lift).
    if (how === 'off' && d.result !== 'arrived' && !d.park && !d.towing && !nick && !q.tractor && !q.driverStand) {
      const home = this.homeParams ?? DEFAULT_HOME_PARAMS;
      const lp = this.lineUpParams ?? DEFAULT_LINEUP_PARAMS;
      const wants = bringsItHome({ result: d.result ?? '', pos: q.position, hasPassenger: !!q.passenger, asked: !!exit }, this.chance('driveDone'), home, lp);
      const spot = wants ? pickHomeSpot(this.quads.filter((o) => o !== q).map((o) => ({ x: o.position.x, z: o.position.z })), this.chance('driveDone'), home, lp) : null;
      if (spot) {
        this.parkWanted = { route: parkRoute(spot, lp), yaw: spot.yaw, crooked: false, home: true };
        this.driveEvents.push('bringHome');
        q.setDriver(null);
        this.fsm.transition('driving');
        return;
      }
    }
    q.setDriver(null);
    if (how === 'back' && q.hasPillion && !q.passenger && !this.takenByOther(q, 'pillion')) {
      if (!exit) this.driveEvents.push('toBack');
      this.seatedByChoice = !exit; // moved back by herself: she can get bored of it too
      this.fsm.transition('shuffling', { to: 'pillion' });
      return;
    }
    if (!exit) this.driveEvents.push('getOff');
    // Getting off, she nearly always leaves it running (on the tractor, switching it off is the stop knob).
    if (q.engine.isRunning && !d.park?.light && this.chance('driveDone')() < p.driveKeyOffChance) { // brought round to light you (workLight.js), it stays running
      if (q.tractor) q.engine.stopKnob();
      else q.engine.setIgnition(false);
    }
    this.afterDismount = exit?.next ?? (arrived && lift ? lift.arrive : d.park && (d.result === 'parked' || d.park.then) ? () => this.finishParking(needs(d.park, 'place to park'), d.result) : null);
    this.fsm.transition('dismounting');
  },

  /** She has put a quad in its place in the row: if it was left crooked on purpose her friend notices, otherwise she goes on to the next. */
  finishParking(park, result = 'parked') {
    if (park.then) return park.then(result); // brought round for something (lights to work by, workLight.js): the game carries on
    if (park.home) return; // brought it home and left it: nothing more to do
    if (park.nick) {
      this.nickJob = null;
      this.selfEvents.push('nickBack');
      return;
    }
    if (park.crooked) for (const o of this.others()) o.noticeCrooked?.();
    else this.continueLineUp();
  },

  /** Her friend on the back of the quad she's driving: 'on', 'coming' (on her way to get on), or null. */
  friendOnBack() {
    // Up on the tractor's wheel arch counts as the back of it.
    const up = this.others().find((o) => o.onHayRide && o.trailer?.quad === this.quad);
    if (up) return up.fsm.is('onTrailer') ? 'on' : 'coming';
    const o = this.others().find((o) => o.claimedQuad === this.quad && BACK_SEATS.includes(o.claimedSeat));
    if (!o) return null;
    if (o.fsm.is('seated')) return 'on';
    return o.fsm.is('walking', 'mounting') ? 'coming' : null;
  },

  /** Menu while she's driving. */
  drivingActions() {
    const q = this.quad;
    const actions = [{ kind: 'stopDrive', label: `Stop and get off the ${q.label}`, run: () => this.requestStandBeside(q) }];
    if (q.hasPillion) actions.push({ kind: 'back', label: 'Stop and move onto the back', run: () => this.requestMount(q) });
    return actions;
  },

  /** The mini moto, and a girl who won't go near it (only Amy, motoGo.js). */
  refusesMoto(q) {
    return !!q.unit?.spec.miniMoto && refusesMoto(this.character.id, this.motoParams);
  },

  /** A thunderstorm, and a girl who won't ride in one (only Amy): she won't get on or drive anything until it has passed. The game sets `inStorm`. */
  refusesStorm() {
    return !!this.inStorm && this.params.stormWont > 0;
  },

  refuseStorm() {
    this.voice.say('stormWont', { urgent: true, chance: 1 });
  },

  /** A vehicle whose latest MOT failed: 'refuses' (Amy won't get on the back), 'grumbles' (Jess does and says so) or 'ok'. The game sets `motMinds`. */
  motMind(q) {
    const id = q.unit?.id;
    return id && this.motMinds ? this.motMinds(id) : 'ok';
  },

  refuseMot() {
    this.voice.say('motWont', { urgent: true, chance: 1 });
  },

  /** A quad whose seat is off, or not yet back on (#922): nobody gets on it. */
  seatOff(q) {
    return !!q?.liftSeat && !q.liftSeat.seated;
  },

  /** Asked to get on a quad with its seat off, she says so (#922). */
  refuseSeat() {
    this.voice.say('shoutSeat', { urgent: true, chance: 1 });
  },

  /** She says she isn't getting on it. */
  refuseMoto() {
    this.voice.say('motoWont', { urgent: true, chance: 1 });
  },

  /**
   * One step of her go on the mini moto: the bars wobble while she is nervous, and when it is time she loses it on the grass and is thrown
   * off. True if she came off (she's in the thrown state now).
   */
  stepMoto(dt) {
    const q = this.quad;
    const d = needs(this.drive, 'drive');
    const road = this.world.roads;
    const r = needs(this.motoNerve, 'nerve on the mini moto').update(dt, { speed: Math.abs(q.speed), grass: !onTarmac(road, q.position.x, q.position.z) });
    d.controls.steer = Math.max(-1, Math.min(1, d.controls.steer + r.wobble));
    if (Math.abs(r.wobble) > this.motoParams.wobbleAmp * 0.2) this.voice.say('motoWobble', { chance: 0.3 });
    if (!r.fall) return false;
    const lean = q.physics.lean().lean;
    q.fallOver(Math.sign(lean) || Math.sign(d.controls.steer) || 1);
    d.stop('thrown');
    q.setDriver(null);
    this.fsm.transition('thrown', { side: needs(q.bike, 'bike lean').fallSide });
    return true;
  },

  /** A quad she could have a drive on: nobody on it, upright and parked. */
  canDrive(q) {
    return !this.seatOff(q) && !q.rider && !q.isTipped && !q.isGhostRiding && q.speed < 0.5 && !this.wontRide(q) && !this.refusesMoto(q) && !this.refusesStorm() && !this.avoidsFriendOn(q);
  },

  /** The fault (a walk-round finding) she knows this quad has and won't ride it for, or null. Only Amy ever has any (wontRide.js). */
  wontRide(q) {
    const id = q.unit?.id;
    return id && this.knows ? this.knows.blocking(id, q, this.walkParams) : null;
  },

  /** Where she climbs onto the front seat from, beside the footboard on her nearer side. */
  driveMountPoint() {
    if (this.quad.driverStand) return this.driverDoor();
    const side = this.root.parent === this.scene ? this.nearSide() : 1;
    const p = this.quad.localToWorld(side * 0.85, 0, 0.1);
    p.y = this.world.heightAt(p.x, p.z);
    return { position: p, facing: this.quad.yaw, side };
  },

  /** Distance to the nearest thing in front of her quad along a heading, or Infinity. */
  driveProbe(heading, distance) {
    const q = this.quad;
    const pos = q.position;
    const y = this.world.heightAt(pos.x, pos.z) + 0.55;
    const dx = Math.sin(heading);
    const dz = Math.cos(heading);
    let best = Infinity;
    // Down the middle and either side, about the width of the quad.
    const half = q.driverStand ? 0.95 : 0.6; // the UTV and the Tor or Crag are wider
    for (const off of [-half, 0, half]) {
      const hit = this.castFrom(pos.x + dz * off, y, pos.z - dx * off, dx, dz, distance, q);
      if (hit < best) best = hit;
    }
    return best;
  },

  /**
   * Following, the way to the point behind the lead: through the gateways (world/fields.js), passing a gateway point within 3 m (she's
   * moving), and, once the lead is up the hill past its foot (world/hill.js) in among the wood's trees (world/woods.ts) or down the gravel pit's road (world/quarry.ts), only as far as the foot or the gate, where she waits.
   */
  followWay(pos, point, lead) {
    const fields = needs(this.world.fields, 'fields');
    const hill = fields.hill;
    const woods = fields.woods;
    const waitHill = !!hill && hill.pastFoot(lead.x, lead.z) && !hill.pastFoot(pos.x, pos.z);
    // The same for the wood: she waits just inside its gate rather than driving in among the trees.
    const waitWood = !waitHill && !!woods && woods.pastGate(lead.x, lead.z) && !woods.pastGate(pos.x, pos.z);
    // And for the gravel pit: just inside its gate, not down the haul road after you.
    const quarry = fields.quarry;
    const waitPit = !waitHill && !waitWood && !!quarry && quarry.pastGate(lead.x, lead.z) && !quarry.pastGate(pos.x, pos.z);
    // Which place she has pulled up at, so what she says fits it: the foot of the hill, the wood's gate or the pit's top (#1202).
    const wait = waitHill ? 'hill' : waitWood ? 'wood' : waitPit ? 'pit' : false;
    const to = waitHill && hill ? hill.waitSpot : waitWood && woods ? woods.waitSpot : waitPit && quarry ? quarry.waitSpot : point;
    return { point: driveNext(this.world.layout, pos, fields.nextWaypoint(pos, to, 3)), wait, to }; // round by the gap in the electric fence, if that is between (#1647)
  },

  /** Her drive's way of going somewhere now and then (herDriving.js `outing`): a place picked from the farm's, the gateways there and the way back. */
  outingFor(quad, { road = false } = {}) {
    const fields = this.world.fields;
    const clear = (a: Flat, b: Flat) => this.driveClear(a, b);
    const origin = { x: quad.position.x, z: quad.position.z };
    const way = (from: Flat, to: Flat) => driveRoute({ fields: needs(fields, 'fields'), layout: this.world.layout }, from, to);
    const outing = needs(this.outingParams, 'outing params'); // she only plans an outing with them
    const forced = this.outingForced; // from the debug panel: this drive goes somewhere for certain
    this.outingForced = false;
    // Sent somewhere far on her own choice (farWalk.js): that one place, certain, however far.
    const to = this.outingTo;
    this.outingTo = null;
    // Going there for something (MindsHost.takeLift, #1066): one way, parking near the place rather than turning round at it.
    const oneWay = to && this.lift?.how === 'quad' ? { oneWay: true, parkWithin: this.lift.parkWithin } : null;
    // A car only ever goes out along the farm road and back (outings.js roadSpots), every time, however far the road's end is.
    const p: HerOuting['p'] & Pick<typeof DEFAULT_OUTING_PARAMS, 'minDistance' | 'maxDistance'> = to
      ? { ...outing, chance: 1, minDistance: 0, maxDistance: Infinity, ...oneWay }
      : road ? { ...outing, chance: 1, maxDistance: Infinity } : forced ? { ...outing, chance: 1 } : outing;
    const spots = () => (to ? [to] : road ? roadSpots(this.world.layout) : needs(this.outingSpots, 'outing spots')());
    // With you on the back, somewhere to show you (sights.js). Forced (the debug panel): even with nobody on, and certain. Not on her way somewhere far.
    const sp = this.sightParams ?? DEFAULT_SIGHT_PARAMS;
    const sightForced = this.sightForced;
    this.sightForced = false;
    const sights = road || to || !this.sightsNow ? null : {
      p: sightForced ? { ...sp, chance: 1 } : sp,
      forced: sightForced,
      pick: (from: Flat) => pickSight(from, sightsFrom(from, needs(this.sightsNow, 'sights')(), sp), way, clear, this.driveRandom ?? this.chance('outing'), sp),
    };
    return {
      p,
      sights,
      pick: (from: Flat) => pickOuting(from, spots(), way, clear, this.driveRandom ?? this.chance('outing'), p),
      back: (from: Flat) => way(from, origin),
    };
  },

  /** She has pulled up at what she brought you to see: looks at it, points, and says why. */
  showSight(sight) {
    if (!sight) return;
    if (!isSight(sight)) throw new TypeError('a sight with nothing to point at'); // every sight has its look and line (sights.ts)
    const sp = this.sightParams ?? DEFAULT_SIGHT_PARAMS;
    const y = this.world.heightAt(sight.look.x, sight.look.z) + 1.2;
    this.startPointing({ x: sight.look.x, y, z: sight.look.z }, sp.pointSeconds);
    this.voice.say(sight.line, { urgent: true, chance: 1 });
  },

  /** Whether she could drive straight from a to b: inside the farm's hedges, nothing in the way (the hedges between fields included). */
  driveClear(a, b) {
    if (this.world.fields && !this.world.fields.inFarm(b.x, b.z, 6)) return false;
    if (crossesWire(this.world.layout, a, b)) return false; // the hill's electric fence, which has no collider to meet
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return true;
    const ux = dx / len;
    const uz = dz / len;
    const y = this.world.heightAt(a.x, a.z) + 0.55;
    for (const off of this.quad.driverStand ? [-1.2, 0, 1.2] : [-0.9, 0, 0.9]) {
      if (this.castFrom(a.x + uz * off, y, a.z - ux * off, ux, uz, len + 1.5, this.quad) < Infinity) return false;
    }
    // Not through a bog: she's seen what happens.
    if (this.world.bogAt(b.x, b.z) > 0.15 || this.world.bogAt((a.x + b.x) / 2, (a.z + b.z) / 2) > 0.15) return false;
    // Not over a steep bank.
    return Math.abs(this.world.heightAt(b.x, b.z) - this.world.heightAt(a.x, a.z)) < len * 0.25 + 0.3;
  },

  castFrom(x, y, z, dx, dz, distance, quad) {
    const ray = new this.RAPIER.Ray({ x, y, z }, { x: dx, y: 0, z: dz });
    const terrain = this.world.terrain.collider.handle;
    const own = this.collider.handle;
    const bike = quad.physics.collider.handle;
    const tail = quad.physics.tail?.collider.handle; // the mower's collector (following someone, any there is)
    const hit = this.physics.castRay(ray, distance, true, undefined, undefined, undefined, undefined, (c) => {
      // Following you, your quad isn't an obstacle: she keeps her gap from it anyway.
      return c.handle !== terrain && c.handle !== own && c.handle !== bike && c.handle !== tail && c.handle !== this.probeIgnore && !(this.probeIgnore != null && isTail(c)) && !towedBy(this.trailers?.() ?? [], c.handle, quad);
    });
    return hit ? (hit.timeOfImpact ?? hit.toi ?? NaN) : Infinity; // a hit always has one of the two, by the Rapier version
  },

  /** Leans her in a touch and puts her hands on the grips, following the bars. Runs as a rig poser. */
  poseDriving(dt) {
    const q = this.quad;
    const s = this.fsm;
    const front = s.is('driving') || (s.is('shuffling') && needs(s.data, 'state data').to === 'rider' && s.time > 0.4);
    const mountingFront = s.is('mounting') && needs(s.data, 'state data').seat === 'rider' && s.time > this.params.mountDuration * 0.6;
    this.gripReach += ((front || mountingFront ? 1 : 0) - this.gripReach) * Math.min(1, dt * 4);
    const k = smooth(Math.min(1, this.gripReach));
    // Riding it properly: into the turns, up on the footboards, back downhill (ridingPose.js, #189).
    poseRiding(this, dt, this.gripReach < 0.01 ? 0 : k);
    // Over her shoulder backing up: her body turns from the hips before her hands go back to the grips, so her arms follow (#194).
    const look = updateShoulderLook(this, dt);
    if (this.gripReach < 0.01) return;
    const rig = this.rig;
    const b = rig.bones;
    twistSpine(rig, look.twist() * k);
    rig.rotateAboutRootAxis(b.Spine1, AXIS_X, 0.18 * k);
    // Jess can't see over the tractor's bonnet: she cranes up and leans first one way and then the other to look round it.
    if (q.tractor && s.is('driving') && this.character.id === 'jess') {
      rig.rotateAboutRootAxis(b.Spine1, AXIS_Z, 0.16 * Math.sin(s.time * 1.1) * k);
      rig.rotateAboutRootAxis(b.Spine1, AXIS_X, -0.12 * k);
    }
    const model = q.model;
    model.updateMatrixWorld(true);
    const modelQ = model.getWorldQuaternion(_q);
    // Leant and her shoulders forward as far as she needs to get her hands there: her arms are short for a quad's bars (gripReach.js, #1638).
    const targets = ARMS.map((a, i) => {
      const grip = (q.grips ??= {})[a.grip] ??= model.getObjectByName(a.grip);
      if (!grip || !b[a.arm]) return null;
      return isWheelGrip(grip) ? grip.localToWorld(_targets[i].set(0, 0.055, 0)) : _targets[i].copy(barHold(_holds[i], rig, grip, a.side, modelQ, this.params).wrist);
    });
    // An arm out for a turn off the lane, on a quad with no indicators (girlControls.js, #195): eased off its grip, straight out to her side.
    const arm = this.drive?.armSignal;
    if (arm && !arm.fresh) arm.update(dt, null, this.chance('driving'));
    if (arm) arm.fresh = false;
    const out = arm?.way ? smooth(arm.k) : 0; // leaving the driving seat, it eases in with the rest rather than snapping to the grip
    const outSide = arm?.way === 'left' ? 1 : -1;
    // The reach forward is for the hand still on its grip: the arm out has no grip to get to.
    reachForGrips(rig, ARMS, out > 0.5 ? targets.map((t, i) => (ARMS[i].side === outSide ? null : t)) : targets, k, this.params);
    for (const [i, a] of ARMS.entries()) {
      if (!targets[i]) continue;
      const signalling = out > 0 && a.side === outSide ? out : 0;
      _target.copy(targets[i]);
      b[a.arm].getWorldPosition(_pole);
      if (signalling) {
        // Straight out from her shoulder, a little low and forward, as the arm signal is given: further than she reaches, so it's straight.
        model.worldToLocal(_hole.copy(_pole)).add(_fingers.set(a.side * 0.55, -0.05, 0.02));
        _target.lerp(model.localToWorld(_hole), signalling);
      }
      // Elbows a little out and down, as you'd hold the bars (and below the arm held out, so it bends no way but straight).
      model.worldToLocal(_pole).add(_fingers.set(a.side * 0.35, -0.25 - 0.1 * signalling, -0.1 + 0.05 * signalling));
      model.localToWorld(_pole);
      solveTwoBone(b[a.arm], b[a.fore], b[a.hand], _target, _pole, k);
      // Over a handlebar's grip or across a wheel's rim, and round it; held out, fingers pointing out to her side and palm down.
      if (b[a.finger] && b[a.thumb]) {
        const grip = needs(q.grips, 'grips')[a.grip];
        const wheel = !!grip && isWheelGrip(grip);
        if (wheel) wheelFingers(_fingers, grip, a.side, modelQ);
        else _fingers.copy(_holds[i].fingers).applyQuaternion(_toModel.copy(modelQ).invert());
        _fingers.lerp(_palm.set(a.side, -0.05, 0.1).normalize(), signalling).normalize().applyQuaternion(modelQ);
        if (wheel) _palm.set(-a.side * 0.4 * (1 - signalling), -1, 0).normalize().applyQuaternion(modelQ);
        else _palm.set(0, -1, 0).applyQuaternion(modelQ).lerp(_holds[i].palm, 1 - signalling).normalize();
        orientHand(b[a.hand], b[a.finger], b[a.thumb], _fingers, _palm, a.side, k);
        // Closed round it; open again as she puts her arm out, or takes that hand to the key or the choke (companionControlHands.ts).
        const away = this.ctlHand?.arm === a.side ? smooth(Math.min(1, this.ctlHandK ?? 0)) : 0;
        const closed = (1 - signalling) * (1 - away);
        _palm.addScaledVector(_fingers, -_palm.dot(_fingers)).normalize();
        if (wheel) curlHand(rig, a.side, _fingers, _palm, WHEEL_CURL * closed, k);
        else closeOnBar(rig, a.side, _holds[i], _fingers, _palm, closed * k);
      }
    }
  },
};
