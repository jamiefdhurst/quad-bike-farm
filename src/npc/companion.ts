import * as THREE from 'three';
import { attachKeepingSize } from './attachKeepingSize.ts';
import { recallPlan, strandedOnVehicle } from './recallPlan.ts';
import { StateMachine } from './stateMachine.ts';
import type * as R from '@dimforge/rapier3d';
import { CharacterRig } from './characterRig.ts';
import { DEFAULT_COMPANION_PARAMS, type CompanionParams } from './companionParams.ts';
import { outfitsFor } from './outfits.ts';
import { Fitter } from './fitter.ts';
import { sharedSwapQueue } from './swapQueue.ts';
import { applyOutfit, refitOutfit, reshapeFigure, reshirt, withJumper, withCoat, withOveralls, withTiedJumper, withSleevesUp, sitOnTiedJumper, setHood, settleHead, OUTFITS, PALETTE, type Outfit, type OutfitStyle } from './outfit.ts';
import { shapeFigure } from './figure.ts';
import { BodyShake } from './bodyShakeView.ts';
import { ClothWind } from './clothWindView.ts';
import { StartingAttempt, DEFAULT_STARTING_PARAMS } from './startingAttempt.ts';
import { TractorStartAttempt, DEFAULT_TRACTOR_START_PARAMS } from './tractorStart.ts';
import { drivingStates, drivingMethods, type DrivingMixin, type DrivingGirl, type GirlDrive, type NickJob, type Lift, type DriveAsk } from './companionDriving.ts';
import { hayRideStates, hayRideMethods, DEFAULT_HAYSEAT_PARAMS, type HayRideMixin } from './companionHayRide.ts';
import { DRIVER } from '../vehicle/doorSwing.ts';
import { thrownStates, DEFAULT_THROWN_PARAMS } from './companionThrown.ts';
import { DEFAULT_MOTO_PARAMS } from './motoGo.ts';
import { restingMethods, restingStates, type RestingMixin } from './companionResting.ts';
import { warmingMethods, type WarmingMixin } from './companionWarming.ts';
import { lowLookMethods, type LowLookMixin, type LowLooking } from './companionLowLook.ts';
import { cuppingMethods, type CuppingMixin, type Cup, type Pat } from './companionCupping.ts';
import { keepAliveMethods, type KeepAliveMixin } from './companionKeepAlive.ts';
import { numbMethods, type NumbMixin, type NumbPlan } from './companionNumb.ts';
import { carryingMethods, type CarryingMixin, type Carrying } from './companionCarrying.ts';
import { carryParams } from './carrying.ts';
import { Contentment } from './contentment.ts';
import { SideSaddleSlip, pickSideSaddle } from './sideSaddle.ts';
import { exhaustSideOf, pipeHeat, dismountSideFor, burns } from './exhaustBurn.ts';
import { wavingMethods, type WavingMixin, type Waving, type Pointing, type TalkHands } from './companionWaving.ts';
import { donningMethods, type DonningMixin, type Donning } from './companionDonning.ts';
import { controlHandsMethods, pullCordAt, type ControlHandsMixin } from './companionControlHands.ts';
import { strandedMethods, type StrandedMixin } from './companionStranded.ts';
import { throwingMethods, type ThrowingMixin, type Throwing } from './companionThrowing.ts';
import { waitingMethods, type WaitingMixin, type WaitWeather } from './companionWaiting.ts';
import type { OutingSpot } from './outings.ts';
import { DEFAULT_DOUGHNUT_PARAMS, ringPoints } from './doughnuts.ts';
import { DEFAULT_SHOWOFF_PARAMS, pickTrick } from './showOff.ts';
import { DEFAULT_JUMP_PARAMS, type Ramp as JumpRamp } from './jumps.ts';
import { DEFAULT_LINEUP_PARAMS, nextJob, assignSlots, rowSlots, crookedSlot, parkRoute, nudgePose, type Placed } from './lineUp.ts';
import { DEFAULT_HOME_PARAMS, jogging } from './homeParking.ts';
import { callsAfter } from './farWalk.ts';
import { PillionPose } from './pillionPose.ts';
import { pillionOffset } from './sitSpots.ts';
import { createMuddiness, addGrease, greaseHands, wantsWipe, wipeHands } from './muddiness.ts';
import { suitColour } from './overalls.ts';
import { GirlMud } from '../effects/girlMud.ts';
import { createSoak } from './soaking.ts';
import { createComplexion } from './complexion.ts';
import { canRideRack } from './rackSeat.ts';
import { nextBoredWait, driftRestlessness, boredOdds, BORED_NORM } from './boredom.ts';
import { Settled } from './settled.ts';
import { moveMethods, DEFAULT_MOVE_PARAMS, type MoveMixin, type Moving } from './companionMoves.ts';
import { DEFAULT_IDLE_POSE_PARAMS, type SampledMove } from './poseMoves.ts';
import type { DEFAULT_LOW_LOOK_PARAMS } from './lookingLow.ts';
import type { DEFAULT_STRANDED_PARAMS } from './stranded.ts';
import type { CharacterModel, RigOffsets } from './characterRig.ts';
import { Attention, DEFAULT_NOTICE_PARAMS, hearingFactor, type Looking, type AttentionView, type NoticeIn } from './attention.ts';
import { reactingMethods, type ReactingMixin, type Reacting } from './companionReacting.ts';
import { gaitMethods, type GaitMixin } from './companionGait.ts';
import { shiverMethods, type ShiverMixin } from './companionShiver.ts';
import { climbMethods, type ClimbMixin } from './companionClimbing.ts';
import { GroundGait } from './groundGait.ts';
import { freshWalkProgress, type WalkProgress } from './walkStuck.ts';
import type { GirlGround } from './girlGround.ts';
import type { Gesture } from './talkGestures.ts';
import type { Stranded, StrandedEvent } from './stranded.ts';
import type { RidingStance } from './ridingStance.ts';
import type { GateClimb, ClimbGateway } from './gateClimb.ts';
import type { CHARACTERS } from './characters.ts';
import { blankData, type GirlData, type GirlLook, type GirlQuad, type GirlRestSpot, type GirlState, type RideMount, type RideSlot, type StandAt } from './girlState.ts';
import type { CompanionVoice } from './companionVoice.ts';

export { makeGirlGround } from './girlGround.ts'; // for game.ts, which builds it once for both girls
import { availabilityOf, JOBS, type Availability, type AvailabilityAsk } from './availability.ts';
import { Needs } from './needs.ts';
import { BackNap } from './backNap.ts';
import { Blink, SQUEEZING_REACTIONS } from './blink.ts';
import { reactionWeight } from './reactions.ts';
import { addEyelids } from './eyelids.ts';
import { addEyes } from './eyes.ts';
import { EyeGaze, aimFrom } from './eyeGaze.ts';
import { addFace } from './face.ts';
import { Face } from './faceExpression.ts';
import { MouthTalk, withTalk } from './mouthTalk.ts';
import { firstThink, type Mind } from './chooser.ts';
import { DEFAULT_DOZE_PARAMS, dozePose } from './dozing.ts';
import { Memory } from './memory.ts';
import { QuadOpinion, OPINION_PARAMS } from './quadOpinion.ts';
import { bonusFor, STRENGTH_PARAMS } from '../vehicle/strength.ts';
import { Agenda } from './agenda.ts';
import { Intent, walkPace } from './intent.ts';
import { Mood } from './mood.ts';
import { standBy, tagPoint } from './pair.ts';
import type { StandingIdles } from './poseMoves.ts';
import type { Chances } from '../core/random.ts';

const NO_CONTACT_FORCES = 0xffff0000; // in every solver group, pushes against none
const CAPSULE_HALF_HEIGHT = 0.55;
const CAPSULE_RADIUS = 0.25;
const smooth = (t: number): number => t * t * (3 - 2 * t);

function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** `x`, or the TypeError reading a field of it would have thrown where it was missing. */
function needs<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new TypeError(`no ${what}`);
  return x;
}

/** A point on the ground. */
interface Flat { x: number, z: number }

/** A point she walks to, as a vector: itself if it is one, or one made where it is now (it may be a plain { x, y, z } that is moved). */
const asVector = (p: Flat & { y?: number }): THREE.Vector3 => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p.x, p.y, p.z));

/** A point in the world. */
interface Pt { x: number, y: number, z: number }

/** One of the two girls (characters.ts): who she is, what she wears and the idles she has. */
type Character = (typeof CHARACTERS)[number];

/** The farm, as she walks about it: the ground's height, its fields, gateways and buildings, and where the wet is. */
export interface CompanionWorld {
  heightAt(x: number, z: number): number;
  standAt?(x: number, z: number): number | null | undefined;
  bogAt(x: number, z: number): number;
  puddleAt?(x: number, z: number): number;
  inBarn?(x: number, z: number): boolean;
  nextWaypoint?(pos: Flat, to: Flat, route: unknown): Flat | null | undefined;
  detour?(pos: Flat, via: Flat, corner: unknown): Flat | null | undefined;
  layout: DrivingGirl['world']['layout'] & { jumpRamp?: JumpRamp | null };
  fields?: (NonNullable<DrivingGirl['world']['fields']> & {
    areaOf(x: number, z: number): string;
    clampToArea(area: string, x: number, z: number, margin: number): Flat;
    gateways?: Iterable<ClimbGateway> | null;
  }) | null;
  roads?: DrivingGirl['world']['roads'];
  terrain: { collider: { handle: number } };
}

/** Her rig, with the body shake and the cloth in the wind it is given as she is built. */
type CompanionRig = CharacterRig & { bodyShake: BodyShake, clothWind: ClothWind };

/** Her figure's tunables (bust, waist and hips), as she was last shaped to. */
type Figure = Pick<CompanionParams, 'bust' | 'waist' | 'hips'>;
const FIGURE_KEYS = ['bust', 'waist', 'hips'] as const;

/** You, as she watches: where your eyes are and which way they point, whether you're talking to her, and who and what is about. */
interface Viewer {
  position: THREE.Vector3;
  forward?: Flat | null;
  talking?: boolean;
  world?: AttentionWorld | null;
}

/** Who and what is about, as the game hands it to her attention (attention.ts): people, vehicles, the rain and the engines going. */
export interface AttentionWorld {
  people: NonNullable<AttentionView['people']>;
  vehicles: NonNullable<AttentionView['vehicles']>;
  rain?: number;
  engines?: Flat[];
}

/** Something you can ask her (the wheel, the menu): what kind, the words for it, the quad it is about, and doing it. */
/** A place she stands by a vehicle, the way she faces there, and the side of it (+1 its left) where that matters. */
type StandSpot = StandAt & { side?: number };

/** The shake of what she sits on (vibration/vibrationModel.ts), as she reads it. */
interface ShakeOn { camera: { pitch: number, roll: number }, body: { pitch: number, heave: number } }

/** Something she could choose to do out of boredom (chooser.ts): its key, how keen she is, and doing it. */
export interface BoredOffer { key: string, weight: number, take: () => void, girl?: string }

export interface GirlAction { kind: string, label: string, run: () => void, quad?: GirlQuad, short?: string }

/** A job tidying the row in front of the barn (lineUp.ts): the quad, its slot, driving it there or nudging it, and whether on purpose crooked. */
interface LineUpJob { quad: GirlQuad, slot: Placed, mode: string, crooked: boolean }

/** The stranded mixin's tunables (stranded.ts). */
type StrandedMixinParams = typeof DEFAULT_STRANDED_PARAMS;

/** What she is built with: the scene, the physics, the farm, the quad she starts beside, her model, her tunables, her name and her eyes. */
interface CompanionSetup {
  scene: THREE.Scene;
  physics: R.World;
  RAPIER: typeof R;
  world: CompanionWorld;
  quad: GirlQuad;
  gltf: CharacterModel;
  params?: CompanionParams;
  name?: string;
  iris?: THREE.ColorRepresentation;
  chance: Chances;
}

/**
 * The companion NPC. Behaviour is a small state machine:
 *
 *   idle ──walk──▶ walking ──arrive──▶ idle | starting | mounting ──▶ seated ──▶ dismounting ──▶ idle
 *                                                 mounting (front) ──▶ driving ──▶ dismounting | shuffling ──▶ seated
 *
 * Requests (the menu options) are methods that pick the next state, and
 * getActions() lists only the ones that make sense right now. New requests
 * slot in as another method plus an entry in getActions().
 */
export class Companion {
  declare name: string;
  declare scene: THREE.Scene;
  declare physics: R.World;
  declare RAPIER: typeof R;
  declare world: CompanionWorld;
  declare quad: GirlQuad;
  declare params: CompanionParams;
  declare rig: CompanionRig;
  declare figure: Figure;
  declare outfit: Outfit;
  declare fitter: Fitter;
  declare eyelids: ReturnType<typeof addEyelids>;
  declare blink: Blink;
  declare laughLeft: number;
  declare faceParts: ReturnType<typeof addFace>;
  declare expression: Face;
  declare eyes: ReturnType<typeof addEyes> | null;
  declare gaze: EyeGaze;
  declare talk: MouthTalk;
  declare faceNow: Record<string, number>;
  declare mucky: ReturnType<typeof createMuddiness>;
  declare girlMud: GirlMud;
  declare soaked: ReturnType<typeof createSoak>;
  declare complexion: ReturnType<typeof createComplexion>;
  declare root: THREE.Group;
  declare sitHips: THREE.Vector3;
  declare standHips: THREE.Vector3;
  declare moveParams: typeof DEFAULT_MOVE_PARAMS;
  declare idlePoseParams: typeof DEFAULT_IDLE_POSE_PARAMS;
  declare moving: Moving | null;
  declare sittingPose: string | null;
  declare movingSeatPose: string | null;
  declare proxy: THREE.Mesh;
  declare body: R.RigidBody;
  declare collider: R.Collider;
  declare tmpV: THREE.Vector3;
  declare avoidSide: number;
  declare avoidTimer: number;
  declare holdTimer: number;
  declare holdAngle: number | null;
  declare stuckTimer: number;
  declare rerouteTimer: number;
  declare walkStuck: WalkProgress;
  declare heading: number;
  declare lastPos: THREE.Vector3;
  declare fsm: StateMachine<Companion, GirlData, GirlState<Companion>>;
  declare attention: Attention;
  declare lookPick: Looking | null;
  declare lookPoint: THREE.Vector3 | null;
  declare lookTurn: number | null;
  declare callSpot: unknown;
  declare benchAt: { x: number, z: number, yaw: number } | null; // where she stands at the bench, the compressor or the washer
  declare attendHint: (Pt & { weight: number, left: number }) | null;
  declare lookLeadLeft: number;
  declare dozeParams: typeof DEFAULT_DOZE_PARAMS;
  declare dozeT: number;
  declare dozeK: number;
  declare needs: Needs;
  declare mind: Mind;
  declare intent: Intent;
  declare opinion: QuadOpinion;
  declare memory: Memory;
  declare agenda: Agenda;
  declare mood: Mood;
  declare pace: string | null;
  declare paceMul: number;
  declare wetNow: boolean;
  declare holds: Map<string, string>;
  declare worldHold: (() => string | null) | null;
  declare fidgetTimer: number;
  declare fidget: { type: string, side: number, t: number, duration: number } | null;
  declare startEvents: string[];
  declare quads: GirlQuad[];
  declare others: () => Companion[];
  declare fallenOut: () => boolean;
  declare recoil: { vx: number, vz: number, t: number, k: number } | null;
  declare restlessness: number;
  declare boredAfter: number;
  declare settled: Settled;
  declare nickJob: NickJob | null;
  declare selfEvents: string[];
  declare favourView: () => { mood: string, warmth: number, sulk: number, standing?: number };
  declare reach: number;
  declare seatKind: string;
  declare drive: GirlDrive | null;
  declare driveEvents: string[];
  declare crankEvents: string[];
  declare pushEvents: string[];
  declare gripReach: number;
  declare pillion: PillionPose;
  declare nap: BackNap;
  declare content: Contentment;
  declare sideSaddle: number;
  declare forceBurn: boolean;
  declare burnPending: boolean;
  declare burntLeg: boolean;
  declare sideBlend: number;
  declare sideSlip: SideSaddleSlip;
  declare slipping: boolean;
  declare gait: GroundGait;
  declare ground: GirlGround | null;
  declare warmingAt: GirlQuad | null | undefined;
  declare warmSide: number | undefined;
  declare lowLook: LowLooking | null;
  declare lowLookParams: typeof DEFAULT_LOW_LOOK_PARAMS | null;
  declare walkRoundLook: (() => { name: string, at: Pt } | null | undefined) | null;
  declare carry: Carrying | null;
  declare carryParams: typeof carryParams;
  declare carryPace: number;
  declare cup: Cup | null;
  declare pat: Pat | null;
  declare hay: typeof DEFAULT_HAYSEAT_PARAMS;
  declare thrownParams: typeof DEFAULT_THROWN_PARAMS;
  declare motoParams: typeof DEFAULT_MOTO_PARAMS;
  declare trailer: RideMount | null;
  declare traSlot: RideSlot | null;
  declare mayJog: boolean;
  declare jogging: boolean;
  declare paceBoost: number;
  declare hayFell: boolean;
  declare hayLanded: boolean;
  declare waving: Waving | null;
  declare pointing: Pointing | null;
  declare talkHands: TalkHands | null;
  declare gesture: Gesture | null;
  declare stranded: Stranded | null;
  declare strandedParams: StrandedMixinParams | null;
  declare strandedHost: ((girl: Companion, e: StrandedEvent) => void) | null;
  // Set by the debug panel's and console's buttons for her next one (debug/girlActions.ts), and cleared by the file that reads it.
  declare forceClimbStyle?: string | null; // companionClimbing.ts
  declare outingForced?: boolean; // companionDriving.ts
  declare sightForced?: boolean; // companionDriving.ts
  declare talkHandsForced?: boolean; // companionWaving.ts
  declare ridingStance?: RidingStance | null; // her lean while she drives, made the first time (ridingPose.ts)
  declare throwing: Throwing | null;
  declare donning: Donning | null;
  declare helmetAnchor: THREE.Object3D | null;
  declare helmetWasOn: boolean | undefined;
  declare reaction: Reacting | null;
  declare reactTurn: number | null;

  // Set as she goes, or by the game and the features that use her.
  declare character: Character;
  declare voice: CompanionVoice; // put on her by the game as it loads (girlsHost.ts)
  declare viewer?: Viewer | null;
  declare driveConfidence?: number;
  declare driveMood?: number;
  declare skillLevels?: DrivingGirl['skillLevels'];
  declare showOffParams?: typeof DEFAULT_SHOWOFF_PARAMS | null;
  declare doughnutParams?: typeof DEFAULT_DOUGHNUT_PARAMS | null;
  declare jumpParams?: typeof DEFAULT_JUMP_PARAMS | null;
  declare lineUpParams?: typeof DEFAULT_LINEUP_PARAMS | null;
  declare homeParams?: typeof DEFAULT_HOME_PARAMS | null;
  declare tractorStartParams?: typeof DEFAULT_TRACTOR_START_PARAMS | null;
  declare restSpotsNear?: ((here: THREE.Vector3) => GirlRestSpot[]) | null;
  declare restSpot?: GirlRestSpot | null; // where she sits or lies (companionResting.ts)
  declare numbPlan?: NumbPlan | null; // walking off a numb bum, from the first time she does (companionNumb.ts)
  declare standingIdles?: StandingIdles; // her idles while she stands, made the first time she does (companionMoves.ts)
  declare outfitRemarkedOn?: number; // the farm day you last said something about her outfit, so it is said once a day (interaction/girlWheel.ts)
  declare coveredNow?: boolean; // under a roof or in a cab, out of the rain (soakingFeature.ts sets it)
  // What her mind (mindsHost.ts) puts on her each frame or as she chooses: how warm and chilled she is, the weather for her waiting about,
  // a lift the far way and where she is driving herself to.
  declare warmedNow?: boolean;
  declare chillNow?: number;
  declare waitWeather?: WaitWeather | null;
  declare lift?: Lift | null;
  declare outingTo?: OutingSpot | null;
  declare restStayFor?: (() => number) | null;
  declare borrowPick?: ((ids: (string | undefined)[]) => string | null | undefined) | null;
  declare jumpClear?: ((ramp: JumpRamp, p: typeof DEFAULT_JUMP_PARAMS) => boolean) | null;
  declare farFrom?: number | null;
  declare pairFacing?: number | null;
  declare forceWalkRound?: boolean;
  declare claimedSpec?: string | null;
  declare purposeRate: number;
  declare askedToGetOff?: boolean;
  declare askIn?: number | null;
  declare backBoredIn?: number | null;
  declare seatedByChoice?: boolean;
  declare afterDismount?: (() => void) | null;
  declare afterStart?: ((ran: boolean) => void) | null;
  declare afterCrank?: (() => void) | null;
  declare afterClimb?: (() => void) | null;
  declare leaveWhenUp?: boolean;
  declare startSettleAt?: number | null;
  declare lineUpOn?: boolean;
  declare lineUpJob?: LineUpJob | null;
  declare lineUpWhy?: string | null;
  declare nudge?: { quad: GirlQuad, from: Placed, to: Placed, t: number } | null;
  declare crookedNotice?: number;
  declare recallTarget?: THREE.Vector3 | Flat;
  declare runaway?: { time: number, likes: boolean, after: number } | null;
  declare takeOverPlan?: string | null;
  declare friendDrove?: boolean;
  declare friendOffIn?: number | null;
  declare sideOnPending?: boolean;
  declare keyOffIn?: number | null;
  declare detourCorner?: Flat | null;
  declare routeVia?: Flat | null;
  declare gaitPicking?: number;
  declare hearingK?: number;
  declare prankDone?: boolean;
  declare dismountingFrom?: string | null;
  declare dismountSide?: number;
  declare startHeading: number;
  declare startPos: THREE.Vector3;
  declare target?: StandSpot | null;
  declare slipTarget?: StandSpot | null;
  declare interruptedMount?: { k: number, kind: string | undefined, side: number, front: boolean | undefined } | null;
  /** Her own named streams off the day's seed: `this.chance('fidget')()` is the next number for her fidgets and moves nothing else of hers (#1893). */
  declare chance: Chances;
  declare attempt: StartingAttempt | TractorStartAttempt | null;
  declare moveFrame: SampledMove | null;
  declare climb: GateClimb | null;
  declare lowReach?: number;
  declare waitTurn?: number | null;
  declare restPhase: string | null;

  constructor({ scene, physics, RAPIER, world, quad, gltf, params = { ...DEFAULT_COMPANION_PARAMS }, name = 'Her', iris, chance }: CompanionSetup) {
    this.chance = chance;
    this.name = name;
    this.scene = scene;
    this.physics = physics;
    this.RAPIER = RAPIER;
    this.world = world;
    this.quad = quad;
    this.params = params;

    const rig = new CharacterRig(gltf, params.height);
    // Shape her first so the fitted garments follow the figure.
    this.figure = this.figureAmounts();
    shapeFigure(rig, this.figure);
    this.outfit = OUTFITS[params.outfit] ?? OUTFITS.original;
    // Her clothes are fitted once the game has dealt her shirt colour and buttons (setShirt, or dress), not twice.
    applyOutfit(rig, this.outfit, { garments: false });
    // Her changes of clothes in play fitted in a worker and swapped in whole (fitter.js, #1641); on the page where there is no worker. Its
    // meshes are made and swapped in a few milliseconds a frame, in a queue both girls share (swapQueue.js, #1642).
    this.fitter = new Fitter(rig, { queue: sharedSwapQueue() });
    // Her eyelids, painted over her painted eyes, and when they close (blink.js). The game points the blink at the shared tuning.
    this.eyelids = addEyelids(rig);
    this.blink = new Blink(undefined, { slow: params.blinkSlow, steady: params.blinkSteady, random: chance('blink') });
    this.laughLeft = 0; // seconds of laughing still to go: her eyes screw up
    // Her brows and mouth, and the expression she wears (face.js, faceExpression.js). The game points the expression at the shared tuning.
    this.faceParts = addFace(rig, { hair: this.outfit.colors?.hair ?? PALETTE.hair });
    this.expression = new Face();
    // Her eyes drawn in place of the painted ones, looking where attention picked a beat before her head turns (eyes.js, eyeGaze.js).
    // After the face, which finds the painted eyes before they are hidden.
    this.eyes = this.eyelids && this.faceParts ? addEyes(rig, this.eyelids.parts.map((q) => q.eye), { colour: iris, painted: this.faceParts.eyes, skinUV: this.faceParts.skinUV }) : null;
    this.gaze = new EyeGaze();
    this.talk = new MouthTalk(); // her mouth as she talks (mouthTalk.js), read from her voice (this.voice, set by the game), on the shared tuning
    this.faceNow = {}; // her face's channels with her talking laid over them, as laid on her mouth
    this.mucky = createMuddiness(); // how muddy and dusty she is (muddiness.js)
    this.girlMud = new GirlMud(rig); // and how that looks on her
    this.soaked = createSoak(); // how wet and cold the rain has made her (soaking.js)
    const freckles: unknown = Reflect.get(params, 'freckles'); // (a tunable some girls' params may carry)
    this.complexion = createComplexion(typeof freckles === 'number' ? freckles : 0); // the colour the cold, the heat and the wind bring to her face (complexion.js)
    // Her body giving with the shake (bodyShake.js): the game points it at the shared tuning.
    const bodyShake = new BodyShake(rig, { figure: () => this.figure });
    rig.bodyShake = bodyShake;
    const clothWind = new ClothWind(rig); // and an open shirt's fronts in the wind (clothWind.js), on tuning both share
    this.rig = Object.assign(rig, { bodyShake, clothWind });
    this.root = this.rig.root;
    this.root.name = `companion ${name}`;
    // Not a vehicle's part while she rides one: the far detail and the merge leave her alone (world/farDetail.ts eachOwnPart, #1682).
    this.root.userData.rider = true;
    scene.add(this.root);

    // Where her hips sit in the sitting pose, so she can be placed on the seat.
    this.sitHips = this.rig.measureHips('SitIdle', 0);
    // And standing, so getting on can carry her hips from one to the other (companionMoves.js).
    this.standHips = this.rig.measureHips('Idle', 0);
    this.moveParams = { ...DEFAULT_MOVE_PARAMS }; // the game shares one set between them, for tuning
    this.idlePoseParams = { ...DEFAULT_IDLE_POSE_PARAMS };
    this.moving = null; // getting on or off, while she is (companionMoves.js)
    this.sittingPose = null; // how she sits on the seat she's on (SEAT_POSES in poseMoves.js)
    this.movingSeatPose = null; // and on the one she's getting on or off
    this.rig.play('Idle', { fade: 0 });

    // Invisible proxy for "look at her and press E".
    this.proxy = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, 1.0, 4, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.proxy.position.y = 0.85;
    this.root.add(this.proxy);

    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS), this.body);
    // She's moved by hand, so she can end up overlapping a quad; a kinematic body then shoves it away. Pushing against nothing
    // (as the player's does when stumbling) keeps the quads where they are; the player's controller still can't walk through her.
    this.collider.setSolverGroups(NO_CONTACT_FORCES);

    this.tmpV = new THREE.Vector3();
    this.avoidSide = 1;
    this.avoidTimer = 0;
    this.holdTimer = 0; // seconds left of keeping to a way round something
    this.holdAngle = null;
    this.stuckTimer = 0;
    this.rerouteTimer = 0; // seconds left of keeping to the other way round after getting nowhere (walkStuck.ts)
    this.walkStuck = freshWalkProgress(); // whether her walk is getting her nearer (walkStuckFeature.ts)

    // Start beside the quad on its left, facing it.
    const stand = this.standPoint(1);
    this.root.position.copy(stand.position);
    this.heading = stand.facing;
    this.root.rotation.y = this.heading;
    this.setColliderEnabled(true);
    this.lastPos = this.root.position.clone();

    this.fsm = new StateMachine(this, STATES, 'idle', blankData);

    // What she looks at (attention.js): who and what is about, what she's busy with, where she's off to, what just happened.
    this.attention = new Attention(this.params, DEFAULT_NOTICE_PARAMS, chance('attention'));
    this.lookPick = null; // what attention picked this frame
    this.lookPoint = null; // where her eyes are now, sweeping towards the pick
    this.lookTurn = null; // a heading to turn and face, when a look over her shoulder is held (idle uses it)
    this.callSpot = null; // where she has gone off to take a phone call (phoneCalls.js)
    this.benchAt = null; // stood at the barn bench working on a quad (girlBench.js): she faces it and doesn't turn to look about
    this.attendHint = null; // a sub-activity's own focus: { x, y, z, weight, left } (attend())
    this.lookLeadLeft = 0; // seconds she still looks where she's going before setting off
    // What she wants (needs.js), started a little different for each so they don't move in step, and what she last chose and nearly
    // chose (chooser.js, run by the game's updateMinds; the debug panel's "why").
    this.dozeParams = DEFAULT_DOZE_PARAMS; // the game points this at the shared tuning (Places)
    this.dozeT = 0; // seconds into dozing
    this.dozeK = 0; // how far gone she is (0..1), for her head
    const starts = chance('needs');
    this.needs = new Needs({ purpose: starts() * 0.5, excitement: starts() * 0.4, company: starts() * 0.3, rest: starts() * 0.3 });
    this.mind = { thinkIn: firstThink(this.params.thinkEvery, chance('think')), last: null, since: 0, scored: [], waiting: null };
    // What she's set on (intent.js): how she walks to it, and whether you've stopped her on her way.
    this.intent = new Intent();
    this.opinion = new QuadOpinion(''); // which quads she thinks are best on a hill, in mud, on tarmac (quadOpinion.js)
    this.memory = new Memory(); // how each kind of thing has gone for her (memory.js), nudging what she chooses
    this.agenda = new Agenda(null, this.params, chance('agenda')); // what she has in mind for today (agenda.js), boosting those offers; the game deals hers once it knows who she is
    this.mood = new Mood(); // how she's been feeling over the last few minutes (mood.js)
    this.pace = null; // the chosen thing's pace for the walk to it ('hurry', 'brisk', 'dawdle'), cleared when the walk ends
    this.paceMul = 1;
    this.wetNow = false; // it's raining on her (the game sets it with her needs)
    // Whether she's free (availability.js): features that have her for a while, and what on the farm holds both girls (set by the game).
    this.holds = new Map(); // key -> what she's doing for it
    this.worldHold = null; // () => why both girls are held, or null
    this.fidgetTimer = this.randomBetween('fidget', params.fidgetEveryMin, params.fidgetEveryMax);
    this.fidget = null;
    this.startEvents = []; // what she's done while starting a quad, for her voice to pick up
    this.quads = [quad]; // every quad on the farm, for doing things on her own (set by the game)
    this.others = () => []; // the other companions, whose quads she leaves alone (set by the game)
    this.fallenOut = () => false; // she and her friend have fallen out, so they won't share a quad (set by the game, fallingOut.js)
    this.recoil = null; // a jump back from a boil-over, while it lasts (jumpBack)
    this.restlessness = 0.7 + chance('restless')() * 0.8; // drifts while she's about (boredom.js)
    this.boredAfter = nextBoredWait(params, this.restlessness, chance('bored'));
    this.settled = new Settled(); // told to stop and stand about for a while (settle)
    this.nickJob = null; // a quad of yours she has taken off: { quad, phase: 'away' | 'back', ... } (nicking.js)
    this.selfEvents = []; // things she decided to do on her own, for her voice
    this.favourView = () => ({ mood: 'even', warmth: 1, sulk: 1 }); // how you've treated her (favour.js); the game swaps in the real thing
    this.reach = 0; // how far she's reaching for the bars, 0..1
    this.seatKind = 'pillion'; // which seat she's after or in on the back: 'pillion', or 'rack' (sat on the front rack)
    this.drive = null; // her go at driving, while she's on the front seat (herDriving.js)
    this.driveEvents = []; // what's happened while she's driving, for her voice
    this.crankEvents = []; // what's happened at the Tor's or Crag's starting handle ('keyOn', 'swing', 'kick', 'caught', 'noLuck'), for the game to say something about
    this.pushEvents = []; // what's happened while she pushes a vehicle for a bump-start ('start', 'now', 'caught', 'tired'), for the game to say something about
    this.gripReach = 0; // how far her hands are on the grips, 0..1
    // Holding on, leaning and looking about while she rides pillion.
    this.pillion = new PillionPose(this);
    this.nap = new BackNap(); // asleep on the back of a smooth ride (backNap.js); the game points it at the shared tuning
    this.content = new Contentment(chance('content')); // what she likes about the quads: them running, the seat shaking her (contentment.js)
    this.sideSaddle = 0; // which way her legs hang on the back this ride: 0 astride, +1 her left, -1 her right (sideSaddle.js)
    this.forceBurn = false; // the debug panel: the next dismount is over the exhaust side and burns (exhaustBurn.js)
    this.burnPending = false;
    this.burntLeg = false;
    this.sideBlend = 0; // 0..1: how far she's turned round to sit that way
    this.sideSlip = new SideSaddleSlip();
    this.slipping = false; // she's coming off the back because she slid
    // The ground in her walk: arms out on the rough, round puddles, hunched into the wind, a slip on ice (companionGait.js, #190). First,
    // so whatever has her hands (carrying, a mug) poses over it.
    this.gait = new GroundGait(chance('gait'));
    this.ground = null; // the game's (girlGround.js): { params, at(x, z, heading), puddles(), water, wind() }
    this.rig.posers.push((dt) => this.poseGait(dt));
    // Soaked and cold, a shiver on the move: hunched, shoulders up, a tremor (companionShiver.js, #608). Before the pillion pose and the
    // bars, so her hands still reach the rails and the grips from wherever it has put her shoulders.
    this.rig.posers.push((dt) => this.poseShiver(dt));
    this.rig.posers.push((dt) => this.pillion.apply(dt));
    // Hands on the bars while she's driving (companionDriving.js).
    this.rig.posers.push((dt) => this.poseDriving(dt));
    this.rig.posers.push((dt) => this.poseCranking(dt));
    this.rig.posers.push((dt) => this.posePushing(dt));
    // Her hands and feet on the controls: the key, the choke, the cord, her toe on the gear lever (companionControlHands.js, #193).
    this.rig.posers.push((dt) => this.poseControlHands(dt));
    // Hands over a running engine on a cold day (companionWarming.js).
    this.warmingAt = null;
    this.rig.posers.push((dt) => this.poseWarming(dt));
    // Down by a wheel, under the engine or at the bowl, to look (companionLowLook.js, lookingLow.js, #197).
    this.lowLook = null; // { name, at, left, facing }
    this.lowLookParams = null; // the game's tunable copy
    this.walkRoundLook = null; // the game's: before she gets on to drive, where her walk-round gets her down, { name, at } or null
    this.rig.posers.push((dt) => this.poseLowLook(dt));
    // Something in her right hand: the jerry can, the toolbox, a mug (companionCarrying.js).
    this.carry = null;
    this.carryParams = carryParams;
    this.carryPace = 1; // times her walking speed while she carries something heavy
    this.rig.posers.push((dt) => this.poseCarrying(dt));
    // A mug in both hands at the flask, and a pat on the tank (companionCupping.js).
    this.cup = null; // { mug, kind, t, k }: a mug in both hands, or the flask while she pours (companionCupping.js)
    this.pat = null; // { t, quad }
    this.rig.posers.push((dt) => this.poseCupping(dt));
    this.rig.posers.push((dt) => this.posePatting(dt));
    // Riding on the bale trailer (companionHayRide.js).
    this.hay = { ...DEFAULT_HAYSEAT_PARAMS };
    this.thrownParams = DEFAULT_THROWN_PARAMS; // coming off the mini moto (companionThrown.js); the game swaps in its tunable copy
    this.motoParams = DEFAULT_MOTO_PARAMS; // her nerve on the mini moto (motoGo.js)
    this.trailer = null;
    this.traSlot = null;
    this.mayJog = false; // the walking state says whether this walk is one she'd jog (homeParking.js)
    this.jogging = false;
    this.paceBoost = 1; // times her walking speed: more when she's running after the trailer
    this.hayFell = false; // she has come off the trailer and wants to catch it up
    this.hayLanded = false;
    this.rig.posers.push((dt) => this.poseHayRide(dt));
    // Her feet on the floor or the pedals in a car (carFeet.js).
    this.rig.posers.push(() => { if (!this.pillion.footed) this.poseCarFeet(); });
    // Her feet on the ground in front of a low rest spot (companionResting.js, #611).
    this.rig.posers.push(() => this.poseRestFeet());
    // Waving two-stroke smoke away (companionWaving.js).
    this.waving = null;
    this.rig.posers.push((dt) => this.poseWaving(dt));
    // Pointing at what she's brought you to see (companionWaving.js).
    this.pointing = null;
    this.rig.posers.push((dt) => this.posePointing(dt));
    // Talking with her hands (companionWaving.js, talkGestures.js): what her hands do with a line she says, a point or her hands moving.
    this.talkHands = null; // { left, t } while she talks with them
    this.gesture = null; // the last line's gesture, for the debug panel: 'point' or 'talk'
    this.rig.posers.push((dt) => this.poseTalkHands(dt));
    // Stuck out in the field, waving for you (companionStranded.js).
    this.stranded = null;
    this.strandedParams = null; // the game swaps in its tunable copy
    this.strandedHost = null; // game.ts: (girl, event) => the shout, the thanks, the favour
    // Throwing a conker at you (companionThrowing.js).
    this.throwing = null;
    this.rig.posers.push((dt) => this.poseThrowing(dt));
    // Her phone in her hand while she checks it, waiting about (companionWaiting.js).
    this.rig.posers.push(() => this.posePhone());
    // Putting her helmet on: both hands lifting it over her head, the strap, the goggles (companionDonning.js, #196). Over whatever she was
    // doing with her hands, the bars included.
    this.donning = null; // { t, params, goggles }
    this.helmetAnchor = null; // the helmet on her head (npc/helmetView.ts sets it)
    this.helmetWasOn = undefined; // her helmet on her head last frame (helmetOnHead); unknown until the first
    this.rig.posers.push((dt) => this.poseDonning(dt));
    // A reaction (a flinch, hands over her ears, a cheer: companionReacting.js) shows over everything else, so it goes last.
    this.reaction = null; // { type, t, from, strength, hold, close }
    this.reactTurn = null; // a heading to turn to while she turns away from something
    this.rig.posers.push(() => this.poseReacting());
    // Her head tipped back as she laughs, after everything else.
    this.rig.posers.push(() => this.rig.rotateAboutRootAxis(this.rig.bones.Neck, FACE_TILT, -0.22 * this.expression.ch.headBack));
  }

  figureAmounts(): Figure {
    const { bust, waist, hips } = this.params;
    return { bust, waist, hips };
  }

  /** Reshapes her and refits her clothes if the figure tunables have changed. */
  refreshFigure(): void {
    const next = this.figureAmounts();
    if (FIGURE_KEYS.every((k) => next[k] === this.figure[k])) return; // (the keys figureAmounts gives, in its order)
    this.figure = next;
    reshapeFigure(this.rig, next, this.outfit);
    this.fitter.adopt(this.outfit);
  }

  /** Her shirt in the colour of her favourite quad, which isn't known until the game has dealt them out. */
  setShirt(color: string | number): void {
    this.outfit = reshirt(this.rig, this.outfit, color);
    this.fitter.adopt(this.outfit); // fitted on the page while the game loads, then given to the worker behind the card
  }

  /** Fits her clothes as her outfit stands (when nothing else is going to). */
  dress(): void {
    refitOutfit(this.rig, this.outfit);
    this.fitter.adopt(this.outfit);
  }

  /** Her clothes fitted again for her outfit as it now stands: in the worker, swapped in whole once made (`repaint`: her body under them too). */
  refit(options?: Parameters<Fitter['refit']>[1]): ReturnType<Fitter['refit']> {
    return this.fitter.refit(this.outfit, options);
  }

  /** How many of her polo's buttons are undone (0 to 5, all of them), refitting it. */
  setPoloOpen(n: number): void {
    this.outfit = { ...this.outfit, poloOpen: Math.max(0, Math.min(5, Math.round(n))) };
    this.refit();
  }

  /** What she has on top today (npc/outfits.ts), repainting and refitting her. */
  setStyle(style: OutfitStyle | undefined): void {
    if (style?.kind && !outfitsFor(this.character?.outfitOdds).includes(style.kind)) return; // only Jess wears the crop-top
    this.outfit = { ...this.outfit, style };
    this.refit({ repaint: true });
  }

  /** Puts a jumper on (a colour), or takes it off (null), refitting what's under it. */
  setJumper(color: string | null | undefined): void {
    this.outfit = withTiedJumper(withJumper(this.outfit, color), null); // on, or hung up: either way no longer round her waist
    this.refit();
  }

  /** Ties her jumper round her waist by its sleeves (a colour, #186) rather than wearing it, or unties it (null), refitting her. */
  setJumperTied(color: string | null | undefined): void {
    this.outfit = withTiedJumper(withJumper(this.outfit, null), color);
    this.refit();
  }

  /** Her sleeves pushed or rolled up, or down (#186, sleeves.js). Only acts on a change. */
  setSleevesUp(up: unknown): void {
    if (!!this.outfit.sleevesUp === !!up) return;
    this.outfit = withSleevesUp(this.outfit, up);
    this.refit();
  }

  /**
   * Puts her boiler suit on (a colour) over everything, or takes it off (null) (#185): repainted under it as well as refitted, so her body
   * is the suit's colour wherever it could come through. Only acts on a change.
   */
  setOveralls(color: string | null | undefined): void {
    if ((this.outfit.overalls ?? null) === (color ?? null)) return;
    this.outfit = withOveralls(this.outfit, color);
    this.refit({ repaint: true });
  }

  /**
   * The bench's events about her clothes (girlBench.js, #185): her boiler suit on or off ('suit'), or grease on her clothes from a step
   * without it ('grease'), or on her hands from any step ('hands', #187). Returns whether it was one of those.
   */
  benchClothes(e: { type: string, on?: boolean, amount?: number }): boolean {
    if (e.type === 'suit') this.setOveralls(e.on ? suitColour(this.character.id) : null);
    else if (e.type === 'grease') addGrease(this.mucky, e.amount ?? NaN);
    else if (e.type === 'hands') greaseHands(this.mucky, e.amount ?? NaN);
    else return false;
    return true;
  }

  /**
   * Her hands black from the bench or the dipstick (#187): once they're past `wipeFrom`, and again every `wipeGap` while they still are,
   * she wipes them down the fronts of her thighs (the `wipeHands` reaction) whenever she could remark on something with her hands free:
   * stood about, sat resting, or stood at the bench between steps, as people do. It leaves a smear there (muddiness.js). Returns whether
   * she did.
   */
  wipeIfGreasy(p: Parameters<typeof wantsWipe>[1] & Parameters<typeof wipeHands>[1]): boolean {
    if (!wantsWipe(this.mucky, p) || !this.availability().canRemark || !this.react('wipeHands')) return false;
    wipeHands(this.mucky, p, { suited: !!this.outfit?.overalls });
    return true;
  }

  /** Puts a wax jacket on (a colour), or takes it off (null), over whatever else she has on. */
  setCoat(color: string | null | undefined): void {
    this.outfit = withCoat(this.outfit, color);
    if (!color) this.rig.hoodIsUp = false;
    this.refit();
  }

  /**
   * Whether she has a helmet on: her ponytail comes out under the back of its rim (outfit.js, ponytailView.js), and her hat, sunglasses
   * or hair band come off while it's on and go back on after (accessories.js). Only acts on a change: it is called every frame.
   */
  setUnderHelmet(on: unknown): void {
    if (this.rig.underHelmet === !!on) return;
    this.rig.underHelmet = !!on;
    settleHead(this.rig);
  }

  /** Her coat's hood up or down (only shows with a coat on). */
  setHood(up: boolean): void {
    this.rig.hoodIsUp = !!up;
    setHood(this.rig, up);
  }

  /** A number from `a` to `b` from her stream `name`. */
  randomBetween(name: string, a: number, b: number): number {
    return a + this.chance(name)() * Math.max(0, b - a);
  }

  get state(): string | null {
    return this.fsm.name;
  }

  get isSeated(): boolean {
    return this.fsm.is('seated');
  }

  /** The quad she's busy with (on her way to get on, start or drive it, or on it), if any. */
  get claimedQuad(): GirlQuad | null {
    const s = this.fsm;
    if (s.is('idle', 'boarding', 'onTrailer', 'sliding', 'thrown')) return null;
    if (s.is('walking')) return ['mount', 'start', 'drive'].includes(String(s.data?.goal)) ? this.quad : null; // (no goal is none of them)
    return this.quad;
  }

  /** Which seat of her claimed quad she's after or in: 'rider' (the front, or at the bars), 'pillion', or 'both' while sliding between them. */
  get claimedSeat(): string | null {
    const s = this.fsm;
    if (!this.claimedQuad) return null;
    if (s.is('walking')) return s.data?.goal === 'mount' ? this.seatKind : 'rider';
    if (s.is('mounting')) return s.data?.seat === 'rider' ? 'rider' : this.seatKind;
    if (s.is('seated')) return this.seatKind;
    if (s.is('shuffling')) return 'both';
    if (s.is('dismounting')) return this.dismountingFrom ?? this.seatKind;
    return 'rider'; // starting it or driving it
  }

  /** On the back, or getting on or off it, with you or her friend close in front of her: no room there for her arms (companionReacting.ts, companionDonning.ts). */
  get behindSomeone(): boolean {
    const seat = this.claimedSeat;
    if ((seat !== 'pillion' && seat !== 'both') || this.fsm.is('walking')) return false;
    const q = this.quad;
    if (q.rider || (q.frontGirl && q.frontGirl !== this)) return true;
    // Or her friend on her way onto the front seat or off it: she is only the quad's `frontGirl` while she drives it.
    for (const o of this.others()) if (o.claimedQuad === q && o.claimedSeat === 'rider' && o.fsm.is('mounting', 'dismounting')) return true;
    return false;
  }

  /** Her hands on the bars or a wheel: startled, she keeps hold rather than letting go (companionReacting.ts). */
  get atControls(): boolean {
    return this.gripReach > 0.5 && !this.stranded && this.fsm.is('driving', 'shuffling', 'mounting');
  }

  /** Room for this fidget: turned side-saddle with somebody close beside her, an arm out went through them, so she sits it out. */
  fidgetFits(type: string): boolean {
    return type === 'lean' || !this.sideAngle || !this.behindSomeone;
  }

  /**
   * Another companion is busy with this quad (or, given a seat, with that seat
   * of it), so she leaves it alone. With a seat each, they can share one: one
   * driving, the other on the back.
   */
  takenByOther(quad: GirlQuad, seat: string | null = null): boolean {
    return this.others().some((o) => o.claimedQuad === quad && (!seat || o.claimedSeat === seat || o.claimedSeat === 'both'));
  }

  /** A quad that's one girl's alone (the kids' quad is Jess's) isn't ridden by the other. */
  mayRide(quad: GirlQuad): boolean {
    if (quad.loadedOn || quad.unit?.collecting) return false; // strapped on the trailer, or the mover has taken it (#1348)
    const owner = quad.unit?.spec.owner;
    return !owner || owner === this.character?.id;
  }

  /** It's hers: when she picks a quad to drive she goes for it first. */
  ownsQuad(quad: GirlQuad): boolean {
    return !!this.character && (quad.unit?.spec.owner === this.character.id || quad.unit?.id === this.claimedSpec);
  }

  /** Fallen out, she won't get on a quad her friend is on or about to be on. */
  avoidsFriendOn(quad: GirlQuad): boolean {
    return this.fallenOut() && this.others().some((o) => o.claimedQuad === quad);
  }

  /** The other girl driving this quad (or about to), if any. */
  friendDriving(quad: GirlQuad): Companion | null {
    return this.others().find((o) => o.claimedQuad === quad && o.claimedSeat === 'rider') ?? null;
  }

  /**
   * She could get on the back of this quad: it has a seat there with nobody in
   * it, and if her friend's driving it, it's her own drive (not following you
   * or giving you a ride), so she'll stop to let her on.
   */
  canRidePillion(quad: GirlQuad): boolean {
    if (this.seatOff(quad)) return false; // (#922)
    if (this.avoidsFriendOn(quad) || this.refusesStorm() || this.motMind(quad) === 'refuses') return false;
    if (!quad.hasPillion || quad.isTipped || quad.passenger || this.takenByOther(quad, 'pillion')) return false;
    const friend = this.friendDriving(quad);
    return !friend?.drive || (!friend.drive.follow && !friend.drive.waitForPassenger);
  }

  /**
   * She could sit on the front rack: her friend's driving with you on the back
   * (so the back is taken), or the quad's parked with nobody on it and you've
   * asked her to, and nobody else is up there.
   */
  canRideRackOn(quad: GirlQuad): boolean {
    if (this.refusesStorm() || this.seatOff(quad)) return false;
    if (this.avoidsFriendOn(quad)) return false;
    const friend = this.friendDriving(quad);
    return canRideRack({
      hasRack: quad.hasRack,
      tipped: quad.isTipped,
      rackTaken: this.takenByOther(quad, 'rack'),
      friendDriving: !!friend,
      friendBusy: !!(friend?.drive && (friend.drive.follow || (friend.drive.waitForPassenger && !quad.passenger))),
      pillionFree: !quad.passenger && !this.takenByOther(quad, 'pillion'),
      parked: !friend && !quad.rider && !quad.driver && !quad.passenger && quad.speed < 0.5,
    });
  }

  // Requests ----------------------------------------------------------------

  /**
   * Menu options that make sense right now. With several quads, each gets its
   * own options, nearest to her first.
   */
  getActions(quads: GirlQuad[] = [this.quad]): GirlAction[] {
    const s = this.fsm;
    const here = this.root.getWorldPosition(new THREE.Vector3());
    const sorted = quads.filter((q) => !(this.takenByOther(q, 'rider') && this.takenByOther(q, 'pillion'))).sort((a, b) => a.position.distanceTo(here) - b.position.distanceTo(here));
    // Only quads with a free pillion seat can carry her (her friend may be driving it).
    const rideable = (q: GirlQuad): boolean => !this.refusesStorm() && this.canRidePillion(q);
    const actions: GirlAction[] = [];
    if (s.is('driving')) return this.drivingActions();
    if (s.is('boarding', 'onTrailer', 'sliding')) return actions; // on the hay ride: nothing to ask of her
    if (s.is('thrown')) return actions; // lying on the grass
    if (s.is('shuffling')) return actions;
    const drivable = (q: GirlQuad): boolean => this.canDrive(q) && !this.takenByOther(q, 'rider') && !(s.is('walking') && s.data?.goal === 'drive' && q === this.quad);
    const boarding = s.is('seated', 'mounting') || (s.is('walking') && s.data?.goal === 'mount');
    if (boarding) {
      // She's asked if she can get off: answer her.
      if (s.is('seated') && this.askedToGetOff) {
        actions.push({ kind: 'letOff', label: 'Yes, hop off', run: () => this.requestStandBeside(this.quad) });
        actions.push({ kind: 'keepOn', label: 'No, stay there', run: () => this.keepOn() });
      }
      actions.push({ kind: 'stand', label: `Get off the ${this.quad.label}`, run: () => this.requestStandBeside(this.quad) });
      for (const q of sorted) {
        if (q !== this.quad && rideable(q)) actions.push({ kind: 'mount', quad: q, short: 'Get on it', label: `Get on the ${q.label}`, run: () => this.requestMount(q) });
        if (q !== this.quad && this.canRideRackOn(q)) actions.push({ kind: 'mountRack', quad: q, short: 'Sit on the front', label: `Sit on the front of the ${q.label}`, run: () => this.requestMount(q, { seat: 'rack' }) });
        if (drivable(q)) actions.push({ kind: 'drive', quad: q, short: 'Drive it', label: `Drive the ${q.label}`, run: () => this.requestDrive(q) });
        else if (this.refusesMoto(q) || this.refusesStorm()) actions.push({ kind: 'drive', quad: q, short: 'Drive it', label: `Drive the ${q.label}`, run: () => (this.refusesStorm() ? this.refuseStorm() : this.refuseMoto()) });
      }
      return actions;
    }
    if (s.is('dismounting')) return actions;
    // She can have a go at starting any quad that isn't running and has nobody on it.
    const startable = (q: GirlQuad): boolean => !q.engine.isRunning && !q.rider && !q.isTipped && !q.isGhostRiding && !this.takenByOther(q, 'rider');
    for (const q of sorted) {
      if (drivable(q) && rideable(q)) actions.push({ kind: 'giveRide', quad: q, short: 'Take me for a ride', label: `Take me for a ride on the ${q.label}`, run: () => this.requestDrive(q, { giveRide: true }) });
      if (drivable(q)) actions.push({ kind: 'follow', quad: q, short: 'Follow me on it', label: `Follow me on the ${q.label}`, run: () => this.requestDrive(q, { follow: true }) });
      if (startable(q) && !(s.is('starting') && q === this.quad)) {
        actions.push({ kind: 'start', quad: q, short: 'Start it', label: `Start the ${q.label}`, run: () => this.requestStart(q) });
      }
      if (drivable(q)) actions.push({ kind: 'drive', quad: q, short: 'Drive it', label: `Drive the ${q.label}`, run: () => this.requestDrive(q) });
      else if (this.refusesMoto(q) || this.refusesStorm()) actions.push({ kind: 'drive', quad: q, short: 'Drive it', label: `Drive the ${q.label}`, run: () => (this.refusesStorm() ? this.refuseStorm() : this.refuseMoto()) });
      if (rideable(q)) actions.push({ kind: 'mount', quad: q, short: 'Get on it', label: `Get on the ${q.label}`, run: () => this.requestMount(q) });
      else if (this.seatOff(q) && q.hasPillion && !q.isTipped && !q.rider) actions.push({ kind: 'mount', quad: q, short: 'Get on it', label: `Get on the ${q.label}`, run: () => this.refuseSeat() }); // (#922)
      else if (this.motMind(q) === 'refuses' && q.hasPillion && !q.isTipped && !q.passenger) actions.push({ kind: 'mount', quad: q, short: 'Get on it', label: `Get on the ${q.label}`, run: () => this.refuseMot() });
      if (this.canRideRackOn(q)) actions.push({ kind: 'mountRack', quad: q, short: 'Sit on the front', label: `Sit on the front of the ${q.label}`, run: () => this.requestMount(q, { seat: 'rack' }) });
      if (!this.isStandingBeside(q)) actions.push({ kind: 'stand', quad: q, short: 'Stand next to it', label: `Stand next to the ${q.label}`, run: () => this.requestStandBeside(q) });
    }
    return actions;
  }

  requestMount(quad: GirlQuad = this.quad, { ownChoice = false, seat = 'pillion' }: { ownChoice?: boolean, seat?: string } = {}): void {
    if (!(seat === 'rack' ? quad.hasRack : quad.hasPillion)) return;
    if (this.seatOff(quad)) return this.refuseSeat(); // its seat is off: she says so and stays where she is (#922)
    if (seat === 'pillion' && this.motMind(quad) === 'grumbles') this.voice.say('motGrumble', { chance: 1 }); // Jess gets on, and says what she thinks of it
    // On the back because she chose to: she can get bored and get off again. Put there by you, she waits to be asked.
    this.seatedByChoice = ownChoice;
    // Driving this one: onto the back. Another: off this one first.
    if (this.stopDriving(quad === this.quad ? 'back' : 'off', quad === this.quad ? null : () => this.requestMount(quad, { ownChoice, seat }))) return;
    if (this.fsm.is('seated', 'mounting') && quad !== this.quad) {
      // Off this one first, then over to the other.
      this.afterDismount = () => this.requestMount(quad, { ownChoice, seat });
      this.fsm.transition('dismounting');
      return;
    }
    if (this.fsm.is('seated')) return;
    this.quad = quad;
    this.seatKind = seat;
    this.sideSaddle = seat === 'pillion' ? pickSideSaddle(this.params, this.chance('sideSaddle')) : 0;
    this.sideBlend = 0;
    this.sideSlip.reset();
    this.fsm.transition('walking', { goal: 'mount', target: () => this.mountPoint() });
  }

  /**
   * Left standing about long enough, she does something on her own: wanders
   * off for a look round, gets on a quad to wait, has a go at starting one, or
   * has a little drive of one.
   * Once she's sat on a quad she stays there until you ask her to get off.
   */
  /**
   * Her restlessness drifts, and how soon she'll want something to do: her need for it (needs.js, purpose) builds while she stands
   * about, at a pace set by her boredom wait (boredom.js), drawn afresh each time she takes something up (chose()).
   */
  updateBoredom(dt: number): void {
    this.restlessness = driftRestlessness(this.restlessness, dt, this.params, this.chance('restless'));
    this.purposeRate = 1 / Math.max(1, this.boredAfter);
  }

  /** She's taken something up (the chooser picked for her): her next wait is drawn. */
  chose(): void {
    this.boredAfter = nextBoredWait(this.params, this.restlessness, this.chance('bored'));
  }

  /**
   * What she could do on her own, out of boredom (the old boredom choices), as offers for the chooser (chooser.js): each
   * { key, weight, take }, weighted as the old odds were (her bored*Chance params, driving by her appetite for it, starting by how
   * few are running), and taking one does what that choice always did.
   */
  boredOffers(viewer: { position: THREE.Vector3 } | null | undefined): BoredOffer[] {
    const p = this.params;
    const here = this.root.position;
    const near = (q: GirlQuad): boolean => q.position.distanceTo(here) < 40 && this.mayRide(q) && !this.takenByOther(q) && !q.rider && !q.isTipped && !q.isGhostRiding && q.speed < 0.5;
    // Her friend about to set off on one (walking to it, getting on, starting it or about to go): she might hop on the back.
    const settingOff = (q: GirlQuad): boolean => {
      const f = this.friendDriving(q);
      if (!f) return false;
      return f.fsm.is('walking', 'mounting') || (f.fsm.is('driving') && ['start', 'settle'].includes(String(f.drive?.phase)));
    };
    const drivable = this.quads.filter((q) => near(q) && this.canDrive(q));
    // Doughnuts want a clear stretch of field to spin in, found now so she only picks it when there is one.
    const doughnutPlan = p.boredDoughnutChance > 0 && drivable.length ? this.doughnutPlan() : null;
    const jumpPlan = p.boredJumpChance > 0 && drivable.length ? this.jumpPlan() : null;
    // Showing off wants you near enough to see her and a girl sure enough of herself; a wheelie wants a two-stroke.
    const showParams = this.showOffParams ?? DEFAULT_SHOWOFF_PARAMS;
    const showable = p.boredShowOffChance > 0 && (this.driveConfidence ?? p.driveConfidence) >= 0.5 && viewer && viewer.position.distanceTo(here) < showParams.planRange;
    const lineUpJob = p.boredLineUpChance > 0 ? this.planLineUp() : null;
    const options = {
      lineUp: lineUpJob ? [lineUpJob.quad] : [],
      doughnuts: doughnutPlan ? drivable : [],
      showOff: showable ? drivable.filter((q) => !q.tractor) : [],
      jumps: jumpPlan ? drivable.filter((q) => !q.tractor) : [],
      join: this.quads.filter((q) => q.position.distanceTo(here) < 25 && q.speed < 0.5 && !q.rider && settingOff(q) && (this.canRidePillion(q) || this.canRideRackOn(q))),
      buzz: this.quads.filter((q) => near(q) && q.hasPillion && q.engine.wear >= p.buzzWear && this.canRidePillion(q)).sort((a, b) => b.engine.wear - a.engine.wear),
      mount: this.quads.filter((q) => near(q) && q.hasPillion),
      start: this.quads.filter((q) => near(q) && !q.engine.isRunning),
      drive: this.quads.filter((q) => near(q) && this.canDrive(q)),
      rest: this.restSpotsNear?.(here) ?? [],
    };
    const favour = this.favourView();
    const odds = boredOdds(p, { confidence: this.driveConfidence ?? p.driveConfidence, sulk: favour.sulk, startUrge: this.content.startUrge(p) });
    const pick = <T,>(list: T[]): T => list[Math.floor(this.chance('boredPick')() * list.length)];
    const offer = (key: keyof typeof odds, run: () => void, say: string = key): BoredOffer => ({ key, weight: odds[key] / BORED_NORM, take: () => { this.selfEvents.push(say); run(); } });
    const out = [offer('wander', () => this.wander())];
    if (options.join.length) out.push(offer('join', () => {
      const q = pick(options.join);
      this.requestMount(q, { ownChoice: true, seat: this.canRidePillion(q) ? 'pillion' : 'rack' });
    }));
    // The roughest one near her; started first if it is off, then she sits on the back and stays a while.
    if (options.buzz.length) out.push(offer('buzz', () => this.requestBuzzSit(options.buzz[0])));
    if (options.mount.length) out.push(offer('mount', () => this.requestMount(pick(options.mount), { ownChoice: true })));
    if (options.start.length) out.push(offer('start', () => this.requestStart(pick(options.start))));
    if (options.lineUp.length) out.push(offer('lineUp', () => this.startLineUp(needs(lineUpJob, 'job')))); // (there is one wherever the list has its quad)
    if (options.showOff.length) out.push(offer('showOff', () => {
      const q = pick(options.showOff);
      this.requestDrive(q, { showOff: { trick: pickTrick(q.engine.params.strokes === 2, showParams, this.chance('showOff')), p: showParams } });
    }));
    if (options.jumps.length) out.push(offer('jumps', () => this.requestDrive(pick(options.jumps), { jump: jumpPlan })));
    if (options.doughnuts.length) out.push(offer('doughnuts', () => this.requestDrive(pick(options.doughnuts), { doughnut: doughnutPlan })));
    if (options.drive.length) {
      // Jess now and then takes her friend's quad, to wind her up (ownership.js); neglected, she takes one off alone to make a point.
      const borrowSpec = this.borrowPick?.(options.drive.map((q) => q.unit?.id));
      const borrowed = borrowSpec ? options.drive.find((q) => q.unit?.id === borrowSpec) : null;
      const say = borrowed ? 'borrow' : favour.mood === 'neglected' ? 'sulkOff' : 'drive';
      out.push(offer('drive', () => {
        if (borrowed) this.requestDrive(borrowed);
        else this.requestDrive(this.pickByOpinion(options.drive.some((q) => this.ownsQuad(q)) ? options.drive.filter((q) => this.ownsQuad(q)) : options.drive));
      }, say));
    }
    if (options.rest.length) out.push(offer('rest', () => this.goRest(pick(options.rest), { stay: this.restStayFor?.() }), 'restGo'));
    return out.filter((o) => o.weight > 0);
  }

  /** One of these quads, at random but leaning to the ones she thinks are good at something (quadOpinion.js): 1 plus `pull` times her keenness. */
  pickByOpinion(quads: GirlQuad[]): GirlQuad {
    // (A quad with no unit has no id to be found by, which reading the spec of the one found would have thrown on.)
    const truthOf = (id: string, kind: string): number => {
      const found = this.quads.find((q) => q.unit?.id === id);
      return bonusFor(found ? needs(found.unit, 'unit').spec : undefined, kind);
    };
    const weights = quads.map((q) => 1 + OPINION_PARAMS.pull * this.opinion.keenness(needs(q.unit, 'unit').id, truthOf, STRENGTH_PARAMS.amount));
    let r = this.chance('opinion')() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < quads.length; i++) {
      r -= weights[i];
      if (r <= 0) return quads[i];
    }
    return quads[quads.length - 1];
  }

  /**
   * Her next job tidying the quads in front of the barn (lineUp.js): { quad, slot, mode, crooked }, or null if there is nothing
   * to do. The tidy sort works down the untidy ones nearest first; the other sort (lineUpCrookedChance) takes one quad and
   * parks it a bit off its slot on purpose.
   */
  planLineUp(crookedChance: number = this.params.lineUpCrookedChance ?? 0): LineUpJob | null {
    const lp = this.lineUpParams ?? DEFAULT_LINEUP_PARAMS;
    const here = this.root.position;
    const quads = this.quads.filter((q) => q.position.distanceTo(here) < lp.nearRange && this.mayRide(q) && !this.takenByOther(q) && this.canDrive(q));
    if (!quads.length) return null;
    const poses = quads.map((q) => ({ x: q.position.x, z: q.position.z, yaw: q.yaw }));
    const random = this.chance('lineUp');
    if (random() < crookedChance) {
      const slots = assignSlots(poses, rowSlots(poses.length, lp));
      const i = Math.floor(random() * quads.length);
      return { quad: quads[i], slot: crookedSlot(needs(slots[i], 'slot'), lp, random), mode: 'drive', crooked: true };
    }
    const job = nextJob(poses, { x: here.x, z: here.z }, lp);
    return job ? { quad: quads[job.index], slot: job.slot, mode: job.mode, crooked: false } : null;
  }

  /** Does a tidying job: drives the quad to its slot, or goes and nudges it straight by hand. */
  startLineUp(job: LineUpJob): void {
    const lp = this.lineUpParams ?? DEFAULT_LINEUP_PARAMS;
    this.lineUpOn = !job.crooked;
    this.lineUpJob = job;
    this.lineUpWhy = null;
    if (job.crooked) this.selfEvents.push('lineUpCrooked');
    if (job.mode === 'drive') {
      this.requestDrive(job.quad, { park: { route: parkRoute(job.slot, lp), yaw: job.slot.yaw, crooked: job.crooked } });
      return;
    }
    const q = job.quad;
    const side = q.localToWorld(1.2, 0, 0.5);
    const set = this.sneakTo({ x: side.x, z: side.z }, () => {
      this.selfEvents.push('straighten');
      this.nudge = { quad: q, from: { x: q.position.x, z: q.position.z, yaw: q.yaw }, to: job.slot, t: 0 };
    }, lp.shoveSeconds + 1);
    if (!set) this.endLineUp('could not walk to it');
  }

  /**
   * Nicking a quad you left running (nicking.js): she takes it for `seconds`, then brings it back to where it stood (`from`:
   * { x, z, yaw }) at `returnSpeed`. `nickJob.phase` is 'away' and then 'back'; game.ts watches it for the mud and the fuel.
   */
  nickQuad(quad: GirlQuad, { seconds, returnSpeed }: { seconds: number, returnSpeed: number }): void {
    this.nickJob = { quad, phase: 'away', seconds, returnSpeed, slot: { x: quad.position.x, z: quad.position.z, yaw: quad.yaw }, laughed: 0 };
    this.selfEvents.push('nickGo');
    this.requestDrive(quad);
  }

  /** After one is in place she often goes on to the next, until they are all in a row. */
  continueLineUp(): void {
    const lp = this.lineUpParams ?? DEFAULT_LINEUP_PARAMS;
    this.lineUpJob = null;
    if (!this.lineUpOn) return this.endLineUp('that was the one job');
    if (this.chance('lineUp')() >= lp.continueChance) return this.endLineUp('got bored of it');
    const job = this.planLineUp(0);
    if (job) this.startLineUp(job);
    else this.endLineUp('nothing left to move');
  }

  /** She's done with tidying, and why (shown in the debug panel). */
  endLineUp(why: string): void {
    this.lineUpOn = false;
    this.lineUpJob = null;
    this.lineUpWhy = why;
  }

  /** For the debug panel: what she's doing about the row. */
  get lineUpStatus(): string {
    const j = this.lineUpJob;
    if (j) return `${this.nudge ? 'nudging' : j.mode === 'shove' ? 'going to nudge' : 'driving'} the ${j.quad.label}${j.crooked ? ' crooked' : ''} (${this.lineUpOn ? 'then the next' : 'just this one'})`;
    return this.lineUpWhy ? `stopped: ${this.lineUpWhy}` : 'not tidying';
  }

  /** Called on her friend when someone has just left a quad crooked on purpose: she'll see it in a few seconds and go and put it right. */
  noticeCrooked(): void {
    if (this.params.lineUpCrookedChance > 0 || !this.params.boredLineUpChance) return;
    this.crookedNotice = 5 + this.chance('lineUp')() * 5;
  }

  /** The nudge in progress, and noticing something crooked. */
  updateLineUp(dt: number): void {
    const lp = this.lineUpParams ?? DEFAULT_LINEUP_PARAMS;
    if (this.crookedNotice !== undefined && this.crookedNotice > 0 && this.fsm.is('idle') && (this.crookedNotice -= dt) <= 0) { // (none until she's told)
      this.crookedNotice = 0;
      const job = this.planLineUp(0);
      if (job) {
        this.selfEvents.push('lineUpNotice');
        this.startLineUp(job);
        this.lineUpOn = false; // just the one she was cross about
      }
    }
    const n = this.nudge;
    if (!n) return;
    n.t += dt / lp.shoveSeconds;
    const pose = nudgePose(n.from, n.to, Math.min(1, n.t));
    n.quad.placeAt(pose.x, pose.z, pose.yaw);
    if (n.t >= 1 || n.quad.rider) {
      this.nudge = null;
      this.continueLineUp();
    }
  }

  /**
   * A circle of clear field to spin doughnuts in, a little way from her: { centre, radius, dir, seconds, p }, or null if
   * she can't find one (a ring that is clear of bogs, puddles, obstacles and slopes). `scale` makes the circle bigger
   * and the throttle a touch gentler (Amy having a go).
   */
  doughnutPlan(scale = 1): DriveAsk['doughnut'] {
    const dp = this.doughnutParams ?? DEFAULT_DOUGHNUT_PARAMS;
    const radius = dp.radius * scale;
    const from = this.root.position;
    for (let tries = 0; tries < 14; tries++) {
      const a = this.chance('doughnut')() * Math.PI * 2;
      const d = dp.findFrom + this.chance('doughnut')() * (dp.findTo - dp.findFrom);
      const centre = { x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d };
      const ring = ringPoints(centre, radius + dp.clearExtra, 12);
      const level = this.world.heightAt(centre.x, centre.z);
      const open = [centre, ...ring].every((pt) => !((this.world.bogAt?.(pt.x, pt.z) ?? NaN) > 0) && !((this.world.puddleAt?.(pt.x, pt.z) ?? NaN) > 0) && Math.abs(this.world.heightAt(pt.x, pt.z) - level) < 0.8);
      if (!open || !this.driveClear(from, centre) || !ring.every((pt) => this.driveClear(centre, pt))) continue;
      return { centre, radius, dir: this.chance('doughnut')() < 0.5 ? 1 : -1, seconds: this.randomBetween('doughnut', dp.forMin, dp.forMax), p: { ...dp, throttle: dp.throttle * (scale > 1 ? 0.85 : 1) } };
    }
    return null;
  }

  /** Her next go at the ramp in the field (jumps.js): { ramp, p }, or null if there isn't one or its run-up and landing are blocked. */
  /** Where you are and which way your eyes point, for her showing off to you: { x, z, fx, fz }. */
  showOffYou(): { x: number, z: number, fx: number, fz: number } {
    const v = this.viewer;
    if (!v) return { x: this.root.position.x, z: this.root.position.z, fx: 0, fz: 0 };
    return { x: v.position.x, z: v.position.z, fx: v.forward?.x ?? 0, fz: v.forward?.z ?? 0 };
  }

  jumpPlan(): { ramp: JumpRamp, p: typeof DEFAULT_JUMP_PARAMS } | null {
    const ramp = this.world.layout.jumpRamp;
    if (!ramp) return null;
    const jp = this.jumpParams ?? DEFAULT_JUMP_PARAMS;
    // Nothing standing on the line (a quad, you, the other girl) from the run-up to the end of the landing.
    const clear = this.jumpClear?.(ramp, jp) ?? true;
    return clear ? { ramp, p: jp } : null;
  }

  /**
   * Walks to a point and stands there, facing `facing`, dropping whatever else she was up to. A point with no height of its own
   * ({ x, z }, as the gate climb's is) is put on the ground: where she walks to is also where she looks, and a look with no height
   * left her neck and head NaN for good.
   */
  walkTo(spot: Flat & { y?: number }, facing: number | undefined): void {
    const point = Number.isFinite(spot.y) ? spot : new THREE.Vector3(spot.x, this.world.heightAt(spot.x, spot.z), spot.z);
    this.warmingAt = null;
    this.waving = null;
    this.throwing = null;
    this.recallTarget = point;
    this.fsm.transition('walking', { goal: 'stand', target: () => ({ position: asVector(point), facing }) });
  }

  /** Walks back to stand `gap` metres from you, wherever you have got to by then, facing you. */
  walkToYou(you: Flat, gap = 1.8): void {
    this.warmingAt = null;
    this.waving = null;
    this.throwing = null;
    this.fsm.transition('walking', {
      goal: 'stand',
      callAfter: true, // past the walking limit from you she stops and calls (farWalk.js)
      target: () => {
        const r = this.root.position;
        const d = Math.hypot(you.x - r.x, you.z - r.z) || 1;
        const x = you.x - ((you.x - r.x) / d) * gap;
        const z = you.z - ((you.z - r.z) / d) * gap;
        return { position: new THREE.Vector3(x, this.world.heightAt(x, z), z), facing: Math.atan2(you.x - r.x, you.z - r.z) };
      },
    });
  }

  /** You asked her to come here: off whatever she's driving or sat on first, then over to you. */
  requestComeHere(you: Flat): void {
    this.getDownThen(() => this.walkToYou(you));
  }

  /** You asked her to stop where she is (she was on her way somewhere): she stands there. */
  requestStop(): void {
    this.warmingAt = null;
    this.waving = null;
    this.throwing = null;
    this.fsm.transition('idle');
  }

  /** Goes over to stand with her friend at talking distance, facing her (pair.js), wherever her friend has got to by then. */
  standWith(friend: { root: THREE.Object3D }, p: Parameters<typeof standBy>[2]): void {
    this.warmingAt = null;
    this.waving = null;
    this.throwing = null;
    const target = () => {
      const f = friend.root.position;
      const at = standBy(this.root.position, f, p);
      return { position: new THREE.Vector3(at.x, this.world.heightAt(at.x, at.z), at.z), facing: at.facing };
    };
    this.fsm.transition('walking', { goal: 'stand', target });
  }

  /**
   * Tags along with her friend on foot (pair.js): a step behind and to `side` while her friend walks, then stood by her facing her
   * once she gets there (or after `p.tagFor` seconds, whatever her friend is doing).
   */
  tagAlong(friend: { name: string, fsm: { is(...states: string[]): boolean }, root: THREE.Object3D, heading: number }, side: number, p: Parameters<typeof standBy>[2] & Parameters<typeof tagPoint>[2] & { tagFor: number }): void {
    this.warmingAt = null;
    this.waving = null;
    this.throwing = null;
    const going = () => friend.fsm.is('walking') && this.fsm.time < p.tagFor;
    const target = () => {
      const f = friend.root.position;
      const at = going() ? tagPoint({ x: f.x, z: f.z, heading: friend.heading }, side, p) : standBy(this.root.position, f, p);
      return { position: new THREE.Vector3(at.x, this.world.heightAt(at.x, at.z), at.z), facing: Math.atan2(f.x - at.x, f.z - at.z) };
    };
    this.fsm.transition('walking', { goal: 'follow', friend, going, target });
  }

  /**
   * Stop whatever she's doing and go to a point (called back to the barn). Driving she pulls up and gets off first; sat
   * on a quad or on the bales she gets down first. Safe to call again every so often until she's there: where she is
   * mid-change (sliding between seats, getting off) it takes effect when that's done.
   */
  recall(point: Flat & { y?: number }, facing: number | undefined): void {
    this.interrupt(); // on her way to something of her own, she says so
    const s = this.fsm;
    const go = () => this.walkTo(point, facing);
    if (s.is('walking') && s.data?.goal === 'stand' && this.recallTarget === point) return;
    this.getDownThen(go);
  }

  /**
   * Stops her wherever she is: off whatever she is on, out of what she is walking to or doing, then stood about where she is for
   * `settleSeconds` starting nothing of her own, so she can be given something else at once (the console's `reset amy`).
   */
  settle(): void {
    this.intent.interrupt(this.params); // what she had on her mind is dropped, without the line she says when you cut across her
    this.settled.start(this.params.settleSeconds, this.params.ownMind);
    this.params.ownMind = false;
    this.getDownThen(() => {
      if (this.fsm.is('walking')) this.fsm.transition('idle', { facing: this.heading });
    });
  }

  /** A last guard (recallPlan.js): stood or walking about but still parented to a vehicle's seat, she'd float for the rest of the game, so put her on the ground where she is. */
  dropIfStranded(): void {
    if (!strandedOnVehicle(needs(this.fsm.name, 'state'), this.root.parent === this.scene)) return;
    console.warn(`${this.character.id} was left on a vehicle's seat while ${this.fsm.name}: dropped to the ground`);
    attachKeepingSize(this.scene, this.root);
    const e = new THREE.Euler().setFromQuaternion(this.root.quaternion, 'YXZ');
    this.heading = e.y;
    this.root.rotation.set(0, e.y, 0);
    this.root.position.y = this.world.heightAt(this.root.position.x, this.root.position.z);
    this.rig.legSpread = 0;
    this.sittingPose = null;
    this.movingSeatPose = null;
    this.freeTrailerSlot();
    this.setColliderEnabled(true);
  }

  /**
   * Whatever she's on or doing, gets her to her feet on the ground and then does `go` (recallPlan.js): off the quad or the cab seat or the
   * trailer first, never walking from a seat, which would leave her floating over the ground still parented to the vehicle. Safe to call again
   * every so often: where she is mid-change it takes effect when that's done.
   */
  getDownThen(go: () => void): void {
    const s = this.fsm;
    switch (recallPlan(needs(s.name, 'state'), s.data?.goal)) {
      case 'stopDriving':
        if (!this.stopDriving('off', go)) go();
        break;
      case 'dismount':
        this.afterDismount = go;
        s.transition('dismounting');
        break;
      case 'afterDismount':
        this.afterDismount = go;
        break;
      case 'leaveRest':
        this.leaveRest(go);
        break;
      case 'climbDown':
        this.afterClimb = go;
        this.leaveTrailer();
        break;
      case 'afterBoarding':
        this.afterClimb = go;
        this.leaveWhenUp = true;
        break;
      case 'abortBoarding':
        this.abortBoarding();
        go();
        break;
      case 'wait':
        break;
      default:
        go();
    }
  }

  /**
   * Sneaks over to `spot` ({ x, z }) to play a prank (pranks.js): once there she pauses a moment,
   * does `act()`, then carries on. Only when she's stood about; returns whether she set off.
   * `via` is a list of { x, z } she walks through first, in order (the way in through a door), and `out` a point she
   * walks to afterwards instead of just standing there (the way back out).
   */
  sneakTo(spot: Flat, act: () => void, stay = 2.6, { via = [], out = null }: { via?: Flat[], out?: Flat | null } = {}): boolean {
    if (!this.fsm.is('idle')) return false;
    const target = new THREE.Vector3(spot.x, this.world.heightAt(spot.x, spot.z), spot.z);
    const facing = Math.atan2(this.root.position.x - spot.x, this.root.position.z - spot.z) + Math.PI;
    const stops = via.map((v) => new THREE.Vector3(v.x, this.world.heightAt(v.x, v.z), v.z));
    const next = () => {
      while (stops.length && stops[0].distanceTo(this.root.position) < 0.9) stops.shift();
      return stops[0] ?? target;
    };
    this.fsm.transition('walking', { goal: 'prank', target: () => ({ position: next(), facing }), act, stay, out });
    return true;
  }

  /** Walks to `spot` ({ x, z }) with something in her hand and calls `arrive()` when she's there (to put it down). Only when she's stood about or pranking. */
  carryTo(spot: Flat, arrive: () => void): boolean {
    if (!this.fsm.is('idle', 'pranking')) return false;
    const target = new THREE.Vector3(spot.x, this.world.heightAt(spot.x, spot.z), spot.z);
    const facing = Math.atan2(spot.x - this.root.position.x, spot.z - this.root.position.z);
    this.fsm.transition('walking', { goal: 'carry', target: () => ({ position: target, facing }), arrive });
    return true;
  }

  /** `target` moved inside the hedges of the field she is in, and onto the ground. */
  keepToField(target: THREE.Vector3): THREE.Vector3 {
    const here = this.root.position;
    const fields = this.world.fields;
    const area = fields ? fields.areaOf(here.x, here.z) : undefined;
    if (fields && area !== undefined && area !== 'out') { // (there is an area wherever there are fields)
      const c = fields.clampToArea(area, target.x, target.z, area === 'road' || area === 'end' ? 1.5 : 6);
      target.x = c.x;
      target.z = c.z;
    }
    target.y = this.world.heightAt(target.x, target.z);
    return target;
  }

  /** A stroll to somewhere nearby on the farm, staying inside the hedges of the field she's in. */
  wander(): void {
    const p = this.params;
    const here = this.root.position;
    const angle = this.chance('wander')() * Math.PI * 2;
    const dist = this.randomBetween('wander', p.wanderMin, p.wanderMax) * (this.chance('wander')() < p.wanderFarChance ? 2.5 : 1);
    const target = this.keepToField(new THREE.Vector3(here.x + Math.sin(angle) * dist, 0, here.z + Math.cos(angle) * dist));
    const facing = this.chance('wander')() * Math.PI * 2;
    this.fsm.transition('walking', { goal: 'wander', target: () => ({ position: target, facing }) });
  }

  /**
   * Sat on the back, every so often she asks if she can get off (parked) or if
   * you can stop soon (on a long ride). She only gets off if you say so.
   */
  askToGetOff(dt: number): void {
    const p = this.params;
    const q = this.quad;
    if (q.driver) return; // her friend's driving: it's not you she'd ask
    const riding = !!q.rider && q.speed > 1;
    this.askIn ??= this.randomBetween('askOff', p.askOffAfterMin, p.askOffAfterMax);
    this.askIn -= dt;
    if (this.askIn > 0) return;
    if (riding) {
      this.selfEvents.push('askStop');
      this.askIn = this.randomBetween('askOff', p.askOffAfterMin, p.askOffAfterMax);
    } else if (!q.rider) {
      this.selfEvents.push('askOff');
      this.askedToGetOff = true;
      this.askIn = this.randomBetween('askOff', p.askOffAgainMin, p.askOffAgainMax);
    } else {
      this.askIn = 10; // you're on but stopped: ask again in a bit
    }
  }

  /**
   * Sat on the back with nobody else on it, in the end she gets bored and gets
   * off. On there by her own choice, that's after a minute or two; put there by
   * you, she's far more patient (and asks first), but not endlessly.
   */
  /**
   * Put on the back by you and left there: her patience runs out and she gets off (a reaction, on her own clock). Sat there by her own
   * choice, getting off when she's bored of it is a choice like any other: an offer (seatOffers) weighed by the chooser.
   */
  boredOnTheBack(dt: number): void {
    const p = this.params;
    const q = this.quad;
    if (this.seatedByChoice || q.rider || q.driver || q.passenger || !p.ownMind) {
      this.backBoredIn = null;
      return;
    }
    this.backBoredIn ??= this.randomBetween('backBored', p.placedPatienceMin, p.placedPatienceMax);
    this.backBoredIn -= dt;
    if (this.backBoredIn > 0) return;
    this.backBoredIn = null;
    this.selfEvents.push('getOffWaited');
    this.requestStandBeside(q);
  }

  /** Sat on a parked quad by her own choice, with nobody at the front or on it with her: as good as stood about, for wanting something to do. */
  sittingAbout(): boolean {
    const q = this.quad;
    return this.fsm.is('seated') && !!this.seatedByChoice && !q.rider && !q.driver && !q.passenger;
  }

  /** What she could choose to do from the seat she's sat about on (chooser.js): get off, as keen as her boredGetOffWeight says. */
  seatOffers(): BoredOffer[] {
    if (!this.sittingAbout()) return [];
    const q = this.quad;
    return [{ key: 'getOff', girl: this.character?.id, weight: this.params.boredGetOffWeight, take: () => {
      this.selfEvents.push('getOff');
      this.requestStandBeside(q);
    } }];
  }

  /**
   * Left on the back of a quad driving itself: each time she either loves it or
   * hates it (`ghostLikes`). Hating it, after a while she climbs onto the front
   * and either stops it and gets off, or drives it about herself.
   */
  watchRunaway(dt: number): void {
    const p = this.params;
    const q = this.quad;
    if (!q.isGhostRiding || q.rider) {
      this.runaway = null;
      return;
    }
    if (!this.runaway) {
      this.runaway = { time: 0, likes: this.chance('runaway')() < p.ghostFunChance, after: this.randomBetween('runaway', p.takeOverAfterMin, p.takeOverAfterMax) };
    }
    const r = this.runaway;
    r.time += dt;
    if (r.likes || r.time < r.after) return;
    // Enough. Over the seat to the front.
    q.releaseGhost();
    this.takeOverPlan = this.chance('runaway')() < p.takeOverDriveChance ? 'drive' : 'stop';
    this.selfEvents.push(this.takeOverPlan === 'drive' ? 'takeOverDrive' : 'takeOverStop');
    this.runaway = null;
    this.fsm.transition('shuffling', { to: 'rider' });
  }

  /** How she feels about the quad she's on driving itself (null when it isn't). */
  get ghostLikes(): boolean | null {
    return this.runaway ? this.runaway.likes : null;
  }

  /** On the back while her friend drove: once her friend's got off at the end, she gets off too, after a moment. */
  afterFriendsRide(dt: number): void {
    const q = this.quad;
    if (this.friendDriving(q)) {
      this.friendDrove = true;
      this.friendOffIn = null;
      return;
    }
    if (!this.friendDrove || q.rider || q.speed > 0.4) return;
    this.friendOffIn ??= this.randomBetween('friendOff', 1, 3);
    this.friendOffIn -= dt;
    if (this.friendOffIn > 0) return;
    this.friendDrove = false;
    this.friendOffIn = null;
    this.requestStandBeside(q);
  }

  /** You told her to stay on: she grumbles and doesn't ask again for a good while. */
  keepOn(): void {
    const p = this.params;
    this.askedToGetOff = false;
    this.askIn = this.randomBetween('askOff', p.askOffAfterMin, p.askOffAfterMax) * 1.5;
  }

  /**
   * Side-saddle on the back: she eases round to sit that way, and holds on less well than astride, so a hard corner or a big
   * bump can have her slide (sideSaddle.js): a yelp first, and then she's off, left where she landed.
   */
  watchSideSaddle(dt: number): void {
    const p = this.params;
    if (this.seatKind !== 'pillion' || !this.sideSaddle) return;
    if (this.sideOnPending) this.selfEvents.push('sideOn');
    this.sideOnPending = false;
    this.sideBlend = Math.min(1, this.sideBlend + dt / 0.6);
    this.root.rotation.y = this.sideAngle;
    const q = this.quad;
    const a = this.pillion.dynamics.accel;
    const event = this.sideSlip.update(dt, { speed: q.speed, lateral: a.left, up: a.up, side: this.sideSaddle, holding: !!(q.rider || this.pillion.near) }, p);
    if (event === 'wobble') this.selfEvents.push('sideWobble');
    else if (event === 'off') {
      this.selfEvents.push('sideSlip');
      this.slipping = true;
      this.fsm.transition('dismounting');
    }
  }

  /** Where she ends up on the ground when she slides off: beside the quad on the side her legs hang, where it was. */
  slipSpot(): StandSpot {
    const p = this.quad.localToWorld(this.sideSaddle * 1.1, 0, -0.4);
    p.y = this.world.heightAt(p.x, p.z);
    return { position: p, facing: this.startHeading };
  }

  /**
   * Sat on the back of a quad left running with nobody driving it, now and then
   * (rarely) she leans forward after a while and switches it off.
   */
  mindTheEngine(dt: number): void {
    if (this.holdIdle(dt)) {
      this.keyOffIn = null;
      return;
    }
    const q = this.quad;
    const idling = q.engine.isRunning && !q.rider && !q.driver && !q.isGhostRiding && q.speed < 0.3;
    if (!idling) {
      this.keyOffIn = null;
      return;
    }
    // Decided once each time she's left sitting there.
    this.keyOffIn ??= this.chance('keyOff')() < this.params.keyOffChance * this.content.keyOffFactor(this.params) ? this.randomBetween('keyOff', this.params.keyOffAfterMin, this.params.keyOffAfterMax) : Infinity;
    this.keyOffIn -= dt;
    if (this.keyOffIn <= 0) {
      this.keyOffIn = null;
      q.engine.setIgnition(false);
      this.selfEvents.push('keyOff');
    }
  }

  /** Goes and sits on the back of a rough quad for the shake: started first if it is off. */
  requestBuzzSit(q: GirlQuad): void {
    if (q.engine.isRunning) this.requestMount(q, { ownChoice: true });
    else this.requestStart(q, { then: (ran) => (ran ? this.requestMount(q, { ownChoice: true }) : null) });
  }

  /** Walks to the bars of a quad and has a go at starting it. */
  requestStart(quad: GirlQuad, { then = null, settleAt = null }: { then?: ((ran: boolean) => void) | null, settleAt?: number | null } = {}): void {
    if (this.stopDriving('off', () => this.requestStart(quad, { then, settleAt }))) return;
    if (this.fsm.is('seated', 'mounting')) {
      this.afterDismount = () => this.requestStart(quad, { then, settleAt });
      this.fsm.transition('dismounting');
      return;
    }
    this.quad = quad;
    if (this.needsHandle(quad)) {
      // The Tor or Crag on a flat battery: the handle, and she is done once it is running.
      this.afterCrank = () => then?.(true);
      this.fsm.transition('walking', { goal: 'crank', target: () => this.crankPoint(quad) });
      return;
    }
    this.startSettleAt = settleAt; // temperature (0..1) at which she stops minding the choke and leaves it, or null to wait until it's fully warm
    this.afterStart = then; // called with whether it's running when she's done (not if something else interrupts her first)
    this.fsm.transition('walking', { goal: 'start', target: () => this.startPoint() });
  }

  requestStandBeside(quad: GirlQuad = this.quad): void {
    if (this.stopDriving('off', quad !== this.quad ? () => this.requestStandBeside(quad) : null)) return;
    if (this.fsm.is('seated', 'mounting')) {
      this.afterDismount = quad !== this.quad ? () => this.requestStandBeside(quad) : null;
      this.fsm.transition('dismounting');
    } else {
      this.quad = quad;
      this.fsm.transition('walking', { goal: 'stand', target: () => this.standPoint() });
    }
  }

  // Positions around the quad ---------------------------------------------

  /** Side of the bike (+1 left, -1 right) nearer to her. */
  nearSide(quad: GirlQuad = this.quad): number {
    const local = quad.model.worldToLocal(this.root.getWorldPosition(this.tmpV));
    return local.x >= 0 ? 1 : -1;
  }

  /** Standing spot beside the pillion seat, facing the bike. */
  standPoint(sideAsked?: number, quad: GirlQuad = this.quad): StandSpot {
    // (Before her state machine is made, as she is built, she has no state.)
    const fsm: Companion['fsm'] | undefined = this.fsm;
    if (quad.driverStand && (!fsm?.is('dismounting') || this.dismountingFrom === 'rider')) return this.driverDoor(quad);
    const auto = sideAsked === undefined;
    const side = sideAsked === undefined ? (this.root.parent === this.scene ? this.nearSide(quad) : 1) : sideAsked;
    // Off the front rack she lands beside the front, not the back.
    const z = fsm?.is('dismounting') && this.dismountingFrom === 'rack' ? 0.7 : -0.35;
    let p = quad.localToWorld(side * this.params.standOffset, 0, z);
    // Someone else already standing there: the other side.
    if (auto && this.others().some((o) => o.root.position.distanceTo(p) < 0.9)) p = quad.localToWorld(-side * this.params.standOffset, 0, z);
    p.y = this.world.heightAt(p.x, p.z);
    const c = quad.position;
    return { position: p, facing: Math.atan2(c.x - p.x, c.z - p.z) };
  }

  /** The driver's door of the UTV, Tor or Crag, on the right: where she steps in from and down to, facing the cab. Side is always -1. */
  driverDoor(quad: GirlQuad = this.quad): StandSpot {
    const d = needs(quad.driverStand, 'driver\'s door');
    const p = quad.model.localToWorld(new THREE.Vector3(d.x, 0, d.z));
    p.y = this.world.heightAt(p.x, p.z);
    const c = quad.position;
    return { position: p, facing: Math.atan2(c.x - p.x, c.z - p.z), side: -1 };
  }

  /** Where she climbs on from: beside the footboard, in front of the back wheel, for the back; beside the front for the rack. */
  mountPoint(): StandSpot {
    const side = this.nearSide();
    const p = this.quad.localToWorld(side * 0.85, 0, this.seatKind === 'rack' ? 0.75 : 0);
    p.y = this.world.heightAt(p.x, p.z);
    return { position: p, facing: this.quad.yaw, side };
  }

  /** Beside the handlebars on her nearer side, facing them, within reach of the key and starter. */
  startPoint(quad: GirlQuad = this.quad): StandSpot {
    if (quad.driverStand) return this.driverDoor(quad); // reaching in for the key
    // A flat battery or no starter on one with a cord or a kickstart: beside its handle or pedal, on its side, as that is what she will be working (#193, #2367).
    const cord = pullCordAt(quad, this.params.startPullWhenFlat > 0);
    if (cord) {
      const p = quad.localToWorld(Math.sign(cord.x) * 0.75, 0, cord.z - 0.15);
      p.y = this.world.heightAt(p.x, p.z);
      const at = quad.localToWorld(cord.x, cord.y, cord.z);
      return { position: p, facing: Math.atan2(at.x - p.x, at.z - p.z), side: Math.sign(cord.x) };
    }
    const side = this.root.parent === this.scene ? this.nearSide(quad) : 1;
    const p = quad.localToWorld(side * 0.8, 0, 0.3);
    p.y = this.world.heightAt(p.x, p.z);
    const bars = quad.localToWorld(0, 0, 0.35);
    return { position: p, facing: Math.atan2(bars.x - p.x, bars.z - p.z), side };
  }

  /** Where she steps down to off a seat she was astride: by the footboard, clear of the wheels, facing the quad. */
  stepOffPoint(side: number, front: boolean): StandSpot {
    const p = this.quad.localToWorld(side * 0.9, 0, front ? 0.1 : 0);
    p.y = this.world.heightAt(p.x, p.z);
    const c = this.quad.position;
    return { position: p, facing: Math.atan2(c.x - p.x, c.z - p.z) };
  }

  isStandingBeside(quad: GirlQuad = this.quad): boolean {
    if (!this.fsm.is('idle')) return false;
    const s = this.standPoint(undefined, quad);
    return s.position.distanceTo(this.root.position) < 0.6 && Math.abs(angleTo(this.heading, s.facing)) < 0.6;
  }

  /** Root-local transform that puts her hips on the pillion seat (or the front seat). */
  seatOffset(front = false): THREE.Vector3 {
    const p = this.params;
    if (!front && this.seatKind === 'rack') return new THREE.Vector3(-this.sitHips.x, -this.sitHips.y + p.rackSeatRaise - (this.quad?.rackAnchor?.userData.perch?.drop ?? 0), -this.sitHips.z + p.rackSeatForward);
    if (front && this.quad?.driverStand) return this.haySeatOffset(); // sat on a bench, as the girls in the UTV, Tor and Crag are
    // On the ride-on mower she sits back in its seat, against the back, clear of the wheel (#193).
    if (front) return new THREE.Vector3(-this.sitHips.x, -this.sitHips.y + p.driveSeatRaise - (this.quad?.riderAnchor?.userData.perch?.drop ?? 0), -this.sitHips.z + p.driveSeatForward - (this.quad?.unit?.spec.mower ? p.mowerSeatBack : 0));
    // Turned to one side, her hips swing round with her, so she's put back on the seat by the same amount, and slid towards that side (sitSpots.js).
    const o = pillionOffset(this.sitHips, p, this.seatKind === 'pillion' ? this.sideSaddle * this.sideBlend : 0, this.quad?.pillionAnchor?.userData.perch);
    return new THREE.Vector3(o.x, o.y, o.z);
  }

  /** How far she's turned about the vertical to sit side-saddle, in radians (positive towards her left). */
  get sideAngle(): number {
    return this.seatKind === 'pillion' ? this.sideSaddle * this.sideBlend * this.params.sideSaddleTurn : 0;
  }

  /** The legs' spread for the back seat she's in: astride the pillion, nearly together on the front rack. */
  seatSpread(): number {
    if (this.seatKind === 'pillion' && this.sideSaddle) return 0; // both legs over one side
    return this.params.legSpread * (this.seatKind === 'rack' ? this.params.rackLegSpread : 1);
  }

  // Movement ------------------------------------------------------------------

  /** Walks toward `target`; returns true on arrival. */
  walkToward(dt: number, target: THREE.Vector3): boolean {
    const p = this.params;
    const pos = this.root.position;
    const final = Math.hypot(target.x - pos.x, target.z - pos.z);
    // Over a shut gate in front of her (companionClimbing.js, #191): while she's on it she doesn't walk, and she finishes it before she has arrived.
    if (this.climb) {
      this.stepClimb(dt);
      return false;
    }
    if (final < p.arriveRadius) return true;
    // In another field, she heads for the gateways on the way (world/fields.js) rather than straight at a hedge, or over a shut gate on it.
    let via = this.world.nextWaypoint?.(pos, target, this.climbRoute()) ?? target;
    this.routeVia = via === target ? null : via; // the gateway she is making for, for the stuck check's way left (walkStuck.ts)
    if (this.stepClimb(dt, via)) return false; // at a shut gate with where she's going beyond it
    // A building in the way (the barn, mostly): aimed at its corner, or its doorway, rather than at the wall.
    const round = this.world.detour?.(pos, via, this.detourCorner);
    this.detourCorner = round;
    if (round) via = round;
    const to = this.tmpV.set(via.x - pos.x, 0, via.z - pos.z);
    const leg = to.length(); // to the gateway, or the end if there's none on the way
    const dist = final;
    to.normalize();

    let desired = Math.atan2(to.x, to.z);
    // A puddle in her way: she picks round it (groundGait.js), unless something solid has her going round already.
    const puddle = this.puddleTurn(pos, desired, via); // up to the next gateway, so one past it doesn't turn her early
    desired += puddle.turn;
    this.gaitPicking = puddle.picking;
    this.avoidTimer -= dt;
    this.holdTimer -= dt;
    this.rerouteTimer -= dt;
    if (this.stuckTimer < 5) {
      // A gate she'll climb: look for anything solid short of it, not at it (its collider stands 0.2 m out from its line: props.ts).
      const gate = this.gateInWay(desired, via);
      const look = Math.min(p.probeDistance, leg - 0.1, gate === null ? Infinity : gate - 0.35);
      const straight = this.blocked(desired, look);
      if (this.holdTimer > 0 && this.holdAngle !== null && this.angleClear(desired, this.holdAngle, p.probeDistance)) {
        // Still going round: keep the heading she chose, even once the straight line looks clear, or she turns back in and clips the corner.
        desired = this.holdAngle;
      } else {
        this.holdAngle = null;
        if (straight) {
          // Try angles either side, keeping to one side for a while so she doesn't dither. Re-routed after getting nowhere (walkStuck.ts),
          // every angle on her side comes before any on the other, so she goes round the other way rather than back to the near gap.
          const offsets = [0.4, 0.8, 1.2, 1.6, 2.0, 2.5];
          const tries = this.rerouteTimer > 0
            ? [...offsets.map((o) => [o, this.avoidSide]), ...offsets.map((o) => [o, -this.avoidSide])]
            : offsets.flatMap((o) => [[o, this.avoidSide], [o, -this.avoidSide]]);
          let found: number | null = null;
          for (const [o, side] of tries) {
            if (found === null && !this.blocked(desired + side * o, p.probeDistance)) {
              found = desired + side * o;
              if (side !== this.avoidSide && this.avoidTimer <= 0) {
                this.avoidSide = side;
                this.avoidTimer = 1.5;
              }
            }
          }
          if (found !== null) {
            desired = found;
            this.holdAngle = found;
            this.holdTimer = p.avoidHold;
          }
        }
      }
    }

    this.heading += angleTo(this.heading, desired) * Math.min(1, p.turnRate * dt);
    // Slow down when turning sharply and near the end.
    const turnFactor = Math.max(0.2, Math.cos(angleTo(this.heading, desired)));
    // A way to go and she jogs (not when sneaking up on someone or wandering about, which the walking state says).
    this.jogging = this.mayJog && jogging(this.jogging, dist, this.homeParams ?? DEFAULT_HOME_PARAMS);
    const jog = this.jogging ? (this.homeParams ?? DEFAULT_HOME_PARAMS).jogBoost : 1;
    const ground = this.gaitNow.now.pace * this.gaitNow.slipPace(this.gaitP); // slower on the rough, into the wind, and caught in a slip
    const speed = p.walkSpeed * this.paceBoost * this.paceMul * this.carryPace * jog * ground * turnFactor * Math.min(1, dist / 0.6 + 0.3);
    pos.x += Math.sin(this.heading) * speed * dt;
    pos.z += Math.cos(this.heading) * speed * dt;
    pos.y = this.world.standAt?.(pos.x, pos.z) ?? this.world.heightAt(pos.x, pos.z); // down the barn pit's steps when she goes in (she walks round it otherwise)
    this.root.rotation.y = this.heading;
    this.rig.setTimeScale(Math.min((speed / p.walkAnimSpeed) * this.gaitNow.now.steps, this.jogging ? (this.homeParams ?? DEFAULT_HOME_PARAMS).jogAnimMax : Infinity)); // shorter, quicker steps on the rough

    // Track progress so she can push through if she gets wedged.
    if (pos.distanceTo(this.lastPos) < 0.3 * dt) this.stuckTimer += dt;
    else this.stuckTimer = Math.max(0, this.stuckTimer - dt);
    this.lastPos.copy(pos);
    return false;
  }

  /**
   * Her walk has got her no nearer for a while (walkStuck.ts): she drops the corner or heading she was holding and goes round the other way,
   * keeping to that side for `hold` seconds.
   */
  reroute(hold: number): void {
    this.detourCorner = null;
    this.holdAngle = null;
    this.holdTimer = 0;
    this.avoidSide = -this.avoidSide;
    this.avoidTimer = hold;
    this.rerouteTimer = hold;
  }

  /** A walk of her own that has got her nowhere (walkStuck.ts): she gives it up and stands where she is, free to choose something else. */
  giveUpWalk(): void {
    if (!this.fsm.is('walking')) return;
    if (this.fsm.data?.goal === 'rest') this.restSpot = null; // the seat she was going to is free again
    this.rerouteTimer = 0;
    this.fsm.transition('idle', { facing: this.heading });
  }

  /** Whether the way held at `angle` is still clear at the hold's reach, from the heading she wanted. */
  angleClear(desired: number, angle: number, distance: number): boolean {
    return Math.abs(angleTo(desired, angle)) < 2.6 && !this.blocked(angle, distance);
  }

  /** Whether something is in the way along `angle`: down her middle and, with room to look, past each shoulder, so she clears a corner. */
  blocked(angle: number, distance: number): boolean {
    if (distance <= 0.05) return false;
    const pos = this.root.position;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const terrain = this.world.terrain.collider.handle;
    const own = this.collider.handle;
    const offsets = distance > 1 ? [0, -this.params.probeWidth, this.params.probeWidth] : [0];
    for (const off of offsets) {
      const ray = new this.RAPIER.Ray({ x: pos.x + dz * off, y: pos.y + 0.5, z: pos.z - dx * off }, { x: dx, y: 0, z: dz });
      const hit = this.physics.castRay(ray, distance, true, undefined, undefined, undefined, undefined, (c) => {
        return c.handle !== terrain && c.handle !== own;
      });
      if (hit) return true;
    }
    return false;
  }

  /**
   * Whether she's free to be given something to do, and if not what has her (availability.js): { free, why, settled, held }. Every
   * feature asks this rather than checking her state and flags. `asked`: you're asking her (the wheel, the debug panel); `mine`: the
   * asking feature's own job (a JOBS flag or hold key), which doesn't count against her.
   */
  availability({ asked = false, mine = null, pull = false }: AvailabilityAsk = {}): Availability {
    const jobs: Record<string, unknown> = {};
    for (const [flag] of JOBS) jobs[flag] = Reflect.get(this, flag);
    const restingSat = this.fsm.is('resting') && this.restPhase === 'sat';
    return availabilityOf({ state: needs(this.fsm.name, 'state'), restingSat, jobs, holds: [...this.holds], held: this.worldHold?.() ?? null }, { asked, mine, pull });
  }

  /**
   * Not free, but only doing something idle that something urgent (the rain) can take her from: sat resting, or one of the soft jobs
   * (warming her hands, tidying, walking off a numb bum). The chooser offers her only urgent things then (chooser.js).
   */
  interruptible(): boolean {
    const a = this.availability();
    if (a.free) return false;
    return (this.fsm.is('resting') && this.restPhase === 'sat') || (this.fsm.is('idle') && this.availability({ asked: true }).free && !a.held);
  }

  /**
   * Something else has her now (you asked through the wheel, the bell): if she was on her way to something she'd chosen she says so,
   * and it stays on her mind (intent.js). Returns what she was on her way to, or null.
   */
  interrupt(): ReturnType<Intent['interrupt']> {
    const key = this.intent.interrupt(this.params);
    if (key) this.voice?.say('interrupted', { urgent: true, chance: 0.85 });
    return key;
  }

  /** You've asked her something: in a low mood she's short about it (mood.js). */
  answerAsked(): void {
    if (this.mood.state === 'low') this.voice?.say('moodCurt', { urgent: true, chance: this.params.moodCurtChance });
  }

  /** A feature has her for a while (`why` says what for, for the debug panel): she isn't free until it lets her go. */
  hold(key: string, why: string): void {
    this.holds.set(key, why);
  }

  release(key: string): void {
    this.holds.delete(key);
  }

  /** Stood about with nothing holding her in place (her hands over an engine, a wave, a start), so she may turn to look at something. */
  freeToTurn(): boolean {
    return this.fsm.is('idle') && !this.warmingAt && !this.waving && !this.donning && !this.throwing && !this.recoil && !this.attempt && !this.benchAt && !this.lowLook && !this.callSpot && !this.waitPinned();
  }

  turnToward(dt: number, facing: number | undefined): void {
    this.heading += angleTo(this.heading, facing ?? NaN) * Math.min(1, this.params.turnRate * dt); // (none turns her to NaN, as it always did)
    this.root.rotation.y = this.heading;
  }

  syncCollider(): void {
    const p = this.root.position;
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS, z: p.z });
  }

  /** The anchor for the seat she's getting on: the front seat, the back, or the front rack. */
  seatAnchor(front: boolean): THREE.Object3D | null {
    if (front) return this.quad.riderAnchor ?? null; // (every vehicle she drives has one)
    return this.seatKind === 'rack' ? this.quad.rackAnchor : this.quad.pillionAnchor;
  }

  setColliderEnabled(on: boolean): void {
    this.collider.setEnabled(on);
    if (on) {
      const p = this.root.position;
      this.body.setTranslation({ x: p.x, y: p.y + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS, z: p.z }, true);
    }
  }

  /** Each frame: her state, her mind's clocks, her looks and her pose; `vibration` the quad's shake, `viewer` you (where your eyes are). */
  update(dt: number, vibration: ShakeOn | null | undefined, viewer: Viewer | null | undefined): void {
    this.viewer = viewer; // who's watching, for showing off to (showOffYou)
    this.fsm.update(dt);
    this.dropIfStranded();
    this.updateNumbPlan(dt);
    this.updateRecoil(dt);
    this.updateTipCall(dt);
    this.updateReaction(dt);
    this.updateBoredom(dt);
    const back = this.settled.step(dt);
    if (back) this.params.ownMind = back.ownMind;
    this.updateLineUp(dt);
    if (viewer) this.updateAttention(dt, viewer);
    this.updateGaze(dt);
    this.updateFidget(dt);
    this.updateFace(dt);
    this.updateEyes(dt);
    this.updateCarry(dt);
    this.updateWaiting(dt);
    this.updatePose(dt);
    sitOnTiedJumper(this.rig, this.fsm.is('seated', 'driving', 'resting', 'mounting', 'shuffling', 'onTrailer')); // she sits on a jumper tied round her waist (#186)
    if (this.root.parent === this.scene) this.syncCollider();

    // Seated riders shake with the bike; the rig adds a little upper-body lag.
    if ((this.isSeated || this.fsm.is('driving')) && vibration) {
      const k = this.params.rideBounce;
      this.rig.spineSway.pitch = vibration.camera.pitch * 2 * k + vibration.body.pitch * 0.8 * k;
      this.rig.spineSway.roll = vibration.camera.roll * 2 * k;
      this.rig.bodyShake.heave = vibration.body.heave; // the seat's buzz, too fast for her soft parts to follow: a shiver
    } else {
      this.rig.spineSway.pitch = 0;
      this.rig.spineSway.roll = 0;
      this.rig.bodyShake.heave = 0;
    }
    this.rig.update(dt);
  }
}

/** What the files mixed into her add (each its own file's mixin), and the methods put on her below. */
export interface Companion extends DrivingMixin, HayRideMixin, WarmingMixin, KeepAliveMixin, NumbMixin, CarryingMixin, CuppingMixin, WavingMixin,
  LowLookMixin, DonningMixin, ControlHandsMixin, StrandedMixin, ThrowingMixin, WaitingMixin, MoveMixin, RestingMixin, ReactingMixin, GaitMixin,
  ShiverMixin, ClimbMixin {
  jumpBack(from: Flat): void;
  updateRecoil(dt: number): void;
  notice(n: NoticeIn): void;
  attend(point: Pt, opts?: { weight?: number, seconds?: number }): void;
  stateLook(): Exclude<GirlLook, 'free'>;
  lookAtVehicle(q: VehicleAt | null | undefined, up?: number, weight?: number): GirlLook;
  lookAhead(q: VehicleAt | null | undefined, metres: number, weight?: number): GirlLook;
  updateAttention(dt: number, viewer: Viewer): void;
  updateGaze(dt: number): void;
  updateEyes(dt: number): void;
  updateFace(dt: number): void;
  updateFidget(dt: number): void;
}

/** A vehicle as she looks at it: where it is and which way it faces. */
interface VehicleAt { position: THREE.Vector3, yaw: number }

Object.assign(Companion.prototype, drivingMethods);
// (hayRideMethods has a getter too.)
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(hayRideMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(warmingMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(keepAliveMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(numbMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(carryingMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(cuppingMethods));
Object.assign(Companion.prototype, wavingMethods);
Object.assign(Companion.prototype, lowLookMethods);
Object.assign(Companion.prototype, donningMethods);
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(controlHandsMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(strandedMethods));
Object.assign(Companion.prototype, throwingMethods);
Object.assign(Companion.prototype, waitingMethods);
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(moveMethods));
// (restingMethods has getters, so copy its descriptors rather than assigning.)
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(restingMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(reactingMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(gaitMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(shiverMethods));
Object.defineProperties(Companion.prototype, Object.getOwnPropertyDescriptors(climbMethods));

// Idle behaviour -------------------------------------------------------------

/** Jumps back from something (a boil-over): a quick hop away from `from`, arms up. */
Companion.prototype.jumpBack = function (this: Companion, from: Flat) {
  const here = this.root.position;
  const dx = here.x - from.x;
  const dz = here.z - from.z;
  const d = Math.hypot(dx, dz) || 1;
  this.recoil = { vx: (dx / d) * this.params.recoilSpeed, vz: (dz / d) * this.params.recoilSpeed, t: 0, k: 1 };
};

Companion.prototype.updateRecoil = function (this: Companion, dt: number) {
  const r = this.recoil;
  if (!r) return;
  r.t += dt;
  const left = Math.max(0, 1 - r.t / this.params.recoilSeconds);
  r.k = left;
  if (this.fsm.is('idle', 'resting', 'walking')) {
    this.root.position.x += r.vx * left * dt;
    this.root.position.z += r.vz * left * dt;
  }
  if (left <= 0) this.recoil = null;
};

/** Tells her something happened (a notice for attention.js: { kind, key, x, y, z, strength }); game.notice calls this. */
Companion.prototype.notice = function (this: Companion, n: NoticeIn) {
  this.attention.notice(n);
  this.reactToNotice(n); // and it may make her move (reactions.js)
  this.wakeToNotice(n); // or wake her, if she's dozing (dozing.js)
};

/**
 * For a sub-activity inside a state (warming her hands, carrying something, waving): look at `point` while doing it, as strongly as
 * `weight` (1 is like a state's focus), for `seconds`. Call it each frame to keep it, or once to hold it a while.
 */
Companion.prototype.attend = function (this: Companion, point: Pt, { weight = 1, seconds = 0.2 }: { weight?: number, seconds?: number } = {}) {
  this.attendHint = { x: point.x, y: point.y, z: point.z, weight, left: seconds };
};

/** What her state says she looks at: a focus { x, y, z, weight, intent? }, 'own' (another poser has her head) or null. */
Companion.prototype.stateLook = function (this: Companion) {
  const def = needs(this.fsm.current, 'state').look;
  const look = typeof def === 'function' ? def.call(this, needs(this.fsm.data, 'state data')) : def;
  return look === 'free' ? null : look ?? null;
};

/** A point on a vehicle (`up` metres above its middle) to look at, as a focus. */
Companion.prototype.lookAtVehicle = function (this: Companion, q: VehicleAt | null | undefined, up = 0.8, weight = 1) {
  return q ? { x: q.position.x, y: q.position.y + up, z: q.position.z, weight } : null;
};

/** The ground `metres` ahead of a vehicle, for watching where it's going, as a focus. */
Companion.prototype.lookAhead = function (this: Companion, q: VehicleAt | null | undefined, metres: number, weight = 1) {
  if (!q) return null;
  const yaw = q.yaw;
  return { x: q.position.x + Math.sin(yaw) * metres, y: q.position.y, z: q.position.z + Math.cos(yaw) * metres, weight };
};

/** Each frame: what she looks at (attention.js), from the game's view of who and what is about (viewer.world), and her head following. */
Companion.prototype.updateAttention = function (this: Companion, dt: number, viewer: Viewer) {
  const p = this.params;
  const rig = this.rig;
  const look = this.stateLook();
  const own = look === 'own' || !!this.donning; // putting her helmet on, she keeps her head still under it (companionDonning.js)
  const dozy = this.dozeK > 0.2; // nodding off or asleep: her head is hers, not attention's
  const at = this.root.getWorldPosition(this.tmpV);
  const dir = this.root.getWorldDirection(_dirV);
  const self = { x: at.x, y: at.y + p.height * 0.93, z: at.z };
  const id = this.character?.id;
  const world = viewer.world ?? { people: [], vehicles: [] };
  const fond = Math.max(-0.6, Math.min(1, this.favourView?.().standing ?? 0));
  const people = world.people.filter((o) => o.key !== id).map((o) => (o.key === 'you' ? { ...o, talkingToMe: !!viewer.talking, warmth: fond } : o));
  const onIt = this.root.parent !== this.scene ? this.quad?.unit?.id : null;
  const vehicles = world.vehicles.filter((v) => v.key !== onIt);
  // A sub-activity's own focus takes over from the state's while it lasts.
  const hint = this.attendHint;
  if (hint && (hint.left -= dt) <= 0) this.attendHint = null;
  const focus = hint ?? (own || !look || look.intent ? null : look);
  const intent = !own && look?.intent ? look : null;
  // What she can hear of the world beyond: the rain, the barn roof, an engine going beside her (attention's hearingFactor).
  const hearing = hearingFactor(
    { rain: world.rain, indoors: !!this.world.inBarn?.(at.x, at.z), engines: (world.engines ?? []).map((e) => Math.hypot(e.x - at.x, e.z - at.z)) },
    this.attention.noticeParams,
  );
  this.hearingK = hearing;
  const pick = this.attention.update(dt, { self, facing: Math.atan2(dir.x, dir.z), people, vehicles, focus, intent, noGaze: own, hearing });
  this.lookPick = pick;
  this.lookTurn = !own && pick ? pick.turnTo : null;
  // On the back behind you the pillion pose has her head, and turns it to whatever catches her eye.
  this.pillion.attend = own && !this.donning ? pick : null;
  if (own || !pick || dozy) {
    rig.lookWeight += (0 - rig.lookWeight) * Math.min(1, p.lookSpeed * dt);
    return;
  }
  // Her eyes sweep to the next thing rather than jumping there.
  if (!this.lookPoint) this.lookPoint = new THREE.Vector3(pick.x, pick.y, pick.z);
  else this.lookPoint.lerp(_pickV.set(pick.x, pick.y, pick.z), Math.min(1, p.lookSweep * dt));
  rig.lookTarget.copy(this.lookPoint);
  rig.lookWeight += (1 - rig.lookWeight) * Math.min(1, p.lookSpeed * dt);
};

const _dirV = new THREE.Vector3();
const _pickV = new THREE.Vector3();
const _gazeV = new THREE.Vector3();

/**
 * Her eyes (eyeGaze.js): aimed from where her head points now at what attention picked, so they get there first and come back to the
 * middle as her head catches up. In the middle with nothing picked, and while she nods off or sleeps.
 */
Companion.prototype.updateGaze = function (this: Companion, dt: number) {
  if (!this.eyes) return;
  const pick = this.lookPick;
  let aim = null;
  if (pick && this.dozeK < 0.2 && !this.nap.asleep) {
    const [x, y, z] = this.eyes.centre;
    this.rig.bones.Head.worldToLocal(_gazeV.set(pick.x, pick.y, pick.z));
    aim = aimFrom(_gazeV.x - x, _gazeV.y - y, _gazeV.z - z);
  }
  this.eyes.setGaze(this.gaze.update(dt, aim), this.gaze.p);
};

// Small movements, each with a shape over its life (0..1) and offsets to apply.
const FACE_TILT = new THREE.Vector3(1, 0, 0); // her head tips back about her own side-to-side axis

const FIDGETS: Record<string, ((k: number, side: number) => Partial<RigOffsets>) | undefined> = {
  // Lifts one arm out and bends the elbow, as if adjusting her grip or hair.
  arm: (k, side) => (side > 0 ? { leftArmOut: 0.55 * k, leftElbow: 0.9 * k } : { rightArmOut: 0.55 * k, rightElbow: 0.9 * k }),
  // Shifts her weight to one side.
  lean: (k, side) => ({ spineRoll: 0.24 * k * side, headYaw: -0.2 * k * side }),
  // Stretches back with both arms out a little.
  stretch: (k: number) => ({ spinePitch: -0.18 * k, leftArmOut: 0.35 * k, rightArmOut: 0.35 * k, leftElbow: 0.3 * k, rightElbow: 0.3 * k }),
};
// (Looking about is attention.js's gazing, not a fidget.)
const SEATED_FIDGETS = ['arm', 'lean', 'stretch', 'arm'];
const STANDING_FIDGETS = ['lean'];

/** Her eyelids: blinking, shut asleep, screwed up laughing or flinching (blink.js, eyelids.js). */
Companion.prototype.updateEyes = function (this: Companion, dt: number) {
  this.laughLeft = Math.max(0, this.laughLeft - dt);
  const r = this.reaction;
  const flinching = r && SQUEEZING_REACTIONS.includes(r.type) ? reactionWeight(r.type, r.t) : 0;
  const face = this.expression.ch;
  const lid = this.blink.update(dt, { asleep: this.nap.asleep || this.isDozing, squeeze: Math.max(flinching, this.laughLeft > 0 ? 1 : 0, face.squeeze) });
  // A smile narrows her eyes a little: the cheeks lifting under them.
  this.eyelids?.setLid(Math.max(lid, face.squint));
};

/** Her expression: her mood's resting face, a reaction's for its length, laughing (faceExpression.js), laid on her brows and mouth (face.js). */
Companion.prototype.updateFace = function (this: Companion, dt: number) {
  const r = this.reaction;
  const ch = this.expression.update(dt, {
    mood: this.mood.value,
    reaction: r ? { type: r.type, weight: reactionWeight(r.type, r.t) } : null,
    laughing: this.laughLeft > 0,
  });
  // Her lips part with her voice's loudness, over whatever face she's pulling; not under a helmet.
  const open = this.talk.update(dt, this.voice?.loudness() ?? 0, { helmet: !!this.rig.underHelmet });
  this.faceParts?.setFace(withTalk(ch, open, this.talk.p, this.faceNow));
};

Companion.prototype.updateFidget = function (this: Companion, dt: number) {
  const p = this.params;
  const offsets = this.rig.offsets;
  for (const key in offsets) Reflect.set(offsets, key, 0);
  // Nodding off or asleep (dozing.js): her head droops and she doesn't fidget.
  this.dozeK += ((this.isDozing ? 1 : 0) - this.dozeK) * Math.min(1, dt * (this.isDozing ? 1.5 : 4));
  if (this.dozeK > 0.01) {
    const d = dozePose(this.dozeT, this.dozeK, this.dozeParams.dozeDropSeconds);
    offsets.headDown = d.headDown;
    offsets.spinePitch = d.spinePitch;
    return;
  }
  if (this.recoil) Object.assign(offsets, { leftArmOut: 0.8 * this.recoil.k, rightArmOut: 0.8 * this.recoil.k, leftElbow: 0.6 * this.recoil.k, rightElbow: 0.6 * this.recoil.k, spinePitch: -0.25 * this.recoil.k });

  // Reaching for the key and the starter while she gets a quad going.
  const a = this.attempt;
  const want = a && !a.done ? (a.starter || a.phase === 'reach' ? 1 : 0.45) : 0;
  this.reach += (want - this.reach) * Math.min(1, dt * 5);
  if (this.reach > 0.01) {
    const k = smooth(Math.min(1, this.reach));
    // Leant in to it: her hand goes to the key, the choke or the cord itself (companionControlHands.js).
    Object.assign(offsets, { spinePitch: 0.12 * k });
    return;
  }

  const seated = this.isSeated;
  const standing = this.fsm.is('idle');
  if (!this.fidget && (seated || standing)) {
    if ((this.fidgetTimer -= dt) <= 0) {
      const random = this.chance('fidget');
      const list = seated ? SEATED_FIDGETS : STANDING_FIDGETS;
      this.fidget = {
        type: list[Math.floor(random() * list.length)],
        side: random() < 0.5 ? -1 : 1,
        t: 0,
        duration: 1.6 + random() * 1.6,
      };
      // Standing, she fidgets less often.
      this.fidgetTimer = this.randomBetween('fidget', p.fidgetEveryMin, p.fidgetEveryMax) * (seated ? 1 : 2);
    }
  }
  if (!this.fidget) return;
  const f = this.fidget;
  f.t += dt / f.duration;
  if (f.t >= 1 || !(seated || standing)) {
    this.fidget = null;
    return;
  }
  // Ease in, hold, ease out.
  const k = smooth(Math.min(1, f.t / 0.3)) * smooth(Math.min(1, (1 - f.t) / 0.3)) * p.fidgetScale;
  if (!this.fidgetFits(f.type)) return;
  Object.assign(offsets, needs(FIDGETS[f.type], 'fidget')(k, f.side));
};

// State definitions. `this` is the Companion. Every state says what she looks at while in it (`look`, attention.js): 'free'
// (nothing in particular, so whatever catches her eye), 'own' (another poser has her head), or a function of the state's data
// returning a focus ({ x, y, z, weight }, or with intent: true for where she's about to go). tests/girlsMinds.test.js fails until
// a new state has one.
export const STATES: Record<string, GirlState<Companion>> = {
  ...drivingStates,
  ...hayRideStates,
  ...thrownStates,
  ...restingStates,

  idle: {
    look: 'free', // a sub-activity (warming her hands) says what it looks at with attend()
    enter() {
      this.rig.play('Idle');
    },
    update(dt, data) {
      // Turning away from smoke (reactions.js); something held over her shoulder a while, she turns to face it (attention.js); either
      // way she turns back to what she was facing after.
      if (this.reactTurn !== null && !this.warmingAt && !this.attempt) this.turnToward(dt, this.reactTurn);
      else if (this.throwing) this.turnToward(dt, this.throwing.facing); // to where she's throwing
      else if (this.waitTurn != null) this.turnToward(dt, this.waitTurn); // to the tyre she's kicking or the seat she's wiping
      else if (this.lowLook) this.turnToward(dt, this.lowLook.facing); // to the wheel or the engine she's down at (#197)
      else if (this.lookTurn !== null && this.freeToTurn()) this.turnToward(dt, this.lookTurn);
      else if (this.pairFacing != null && this.freeToTurn()) {
        // Stood with her friend: facing her, opened up to you when you come over (pair.js). She keeps facing that way after.
        data.facing = this.pairFacing;
        this.turnToward(dt, data.facing);
      } else if (data.facing !== undefined) this.turnToward(dt, data.facing);
    },
    exit() {
      this.warmingAt = null; // whatever she does next, the hands come down
    },
  },

  walking: {
    // Where she's going: first as her intent, looked at before she sets off from standing, then as what she watches as she goes.
    look(data) {
      const t = data.target?.()?.position;
      if (!t) return null;
      return this.lookLeadLeft > 0 ? { x: t.x, y: t.y + 0.9, z: t.z, intent: true } : { x: t.x, y: t.y + 0.9, z: t.z, weight: 0.8 };
    },
    enter(data) {
      this.stuckTimer = 0;
      this.jogging = false;
      // From standing about she looks where she's going before she sets off, unless it's a hurry (attention.js).
      this.lookLeadLeft = this.fsm.previous === 'idle' || this.fsm.previous === 'resting' ? (data.hurry ? 0 : this.params.lookLead) : 0;
      if (this.lookLeadLeft <= 0) this.rig.play('Walking', { fade: 0.25 });
    },
    exit() {
      this.forceWalkRound = false; // the debug panel's, for this walk only (items/toolsHost.ts walkRoundAhead)
      this.endClimb(); // over on the far side if she was part-way over a gate
      this.endGait(); // stood up straight if a slip had her down
      this.mayJog = false;
      this.jogging = false;
      this.pace = null; // the walk's over; the next one has its own
      this.paceMul = 1;
    },
    update(dt, data) {
      // How she walks: the pace of what she chose, the rain, how tired or keyed up she is (intent.js).
      const pace = walkPace(this.pace, { wet: this.wetNow, tired: this.needs.rest, excited: this.needs.excitement, mood: this.mood.pace(this.params) }, this.params);
      this.paceMul = pace.mul;
      this.mayJog = pace.jog === 'auto' ? data.goal !== 'prank' && data.goal !== 'wander' : pace.jog === 'yes';
      // Down by the wheel on her walk-round (#197), then up and on.
      const lowWait = data.lowWait;
      if (lowWait !== undefined && lowWait > 0) {
        if (this.lowLook) this.turnToward(dt, this.lowLook.facing);
        if ((data.lowWait = lowWait - dt) > 0 && (this.lowLook || (this.lowReach ?? 0) > 0.005)) return; // down, or still getting up
        // Up again (or the quad moved off and got her up): on as she would have without it, through the guards below.
        data.lowWait = 0;
        this.rig.play('Walking', { fade: 0.25 });
      }
      if (this.lookLeadLeft > 0) {
        if ((this.lookLeadLeft -= dt) > 0) return;
        this.rig.play('Walking', { fade: 0.25 });
      }
      // The ground under her and the wind (companionGait.js): down from a slip, she doesn't walk on until she's up.
      if (this.stepGait(dt)) return;
      const t = needs(data.target, 'walk target')();
      // Hold back near a moving quad until it stops.
      if ((data.goal === 'mount' || data.goal === 'drive') && this.quad.speed > this.params.maxMountSpeed) {
        if (t.position.distanceTo(this.root.position) < 1.2) {
          this.rig.setTimeScale(0);
          return;
        }
      }
      // Wait for the trailer to slow down before climbing on, as she does for a quad.
      if (data.goal === 'board' && (needs(needs(this.trailer, 'trailer').motion, 'trailer\'s motion').speed ?? NaN) > 1.2 && t.position.distanceTo(this.root.position) < 1.2) {
        this.rig.setTimeScale(0);
        return;
      }
      // Walking to you from further than she'd walk on her own choice: she stops where she is and calls after you (npc/farWalk.ts).
      if (data.callAfter && this.farFrom && callsAfter(t.position.distanceTo(this.root.position), { liftFrom: this.farFrom })) {
        this.voice.say('farStop', { force: true });
        this.fsm.transition('idle', { facing: t.facing });
        return;
      }
      // Tagging along, she waits a step behind until her friend gets there.
      if (data.goal === 'follow' && needs(data.going, 'friend\'s walk')() && t.position.distanceTo(this.root.position) < this.params.arriveRadius) {
        this.rig.setTimeScale(0);
        return;
      }
      if (this.walkToward(dt, t.position)) {
        // Its seat came off while she walked over (#922): she says so and stays stood there.
        if ((data.goal === 'mount' || data.goal === 'drive') && this.seatOff(this.quad)) {
          this.refuseSeat();
          this.fsm.transition('idle', { facing: t.facing });
        } else if (data.goal === 'board') this.fsm.transition('boarding');
        else if (data.goal === 'mount') this.fsm.transition('mounting', { side: t.side });
        // If you've beaten her to the front seat, she gets on the back; to drive, Amy may walk round it first, down by a wheel (#197).
        else if (data.goal === 'drive' && !this.quad.rider && this.startWalkRoundLow(data)) return;
        else if (data.goal === 'drive') this.fsm.transition('mounting', { side: t.side, seat: this.quad.rider ? 'pillion' : 'rider' });
        else if (data.goal === 'start') this.fsm.transition('starting', { facing: t.facing, side: t.side });
        else if (data.goal === 'crank') this.fsm.transition('cranking', { facing: t.facing });
        else if (data.goal === 'push') this.fsm.transition('pushing');
        else if (data.goal === 'carry') {
          this.fsm.transition('idle', { facing: t.facing });
          needs(data.arrive, 'arrival')();
        } else if (data.goal === 'prank') this.fsm.transition('pranking', { facing: t.facing, act: data.act, stay: data.stay, out: data.out });
        else if (data.goal === 'rest') this.fsm.transition('resting', { spot: data.spot, stay: data.stay, doze: data.doze });
        else if (data.goal === 'warm') {
          this.fsm.transition('idle', { facing: t.facing });
          this.startWarming(data.quad, data.side);
        } else this.fsm.transition('idle', { facing: t.facing });
      }
    },
  },

  // Up to no good: a quiet moment at the thing she's meddling with, then done.
  pranking: {
    look(data) {
      // Down at whatever she's meddling with, in front of her.
      const r = this.root.position;
      const facing = data.facing ?? NaN; // (as reading none did)
      return { x: r.x + Math.sin(facing) * 1.2, y: r.y + 0.5, z: r.z + Math.cos(facing) * 1.2, weight: 2 };
    },
    enter() {
      this.rig.play('Idle', { fade: 0.3 });
      this.prankDone = false;
    },
    update(dt, data) {
      this.turnToward(dt, data.facing);
      if (!this.prankDone && this.fsm.time > 1.4) {
        this.prankDone = true;
        needs(data.act, 'prank')();
      }
      if (this.fsm.time > (data.stay ?? 2.6)) {
        if (data.out) this.walkTo(new THREE.Vector3(data.out.x, this.world.heightAt(data.out.x, data.out.z), data.out.z), data.facing);
        else this.fsm.transition('idle', { facing: data.facing });
      }
    },
  },

  // Having a go at starting the quad: key, tap, choke, starter, then minding the choke as it warms.
  starting: {
    look() {
      return this.lookAtVehicle(this.quad, 0.9, 2);
    },
    enter(_data) {
      this.rig.play('Idle', { fade: 0.3 });
      // The diesels (the tractor, the UTV) have a key and glow plugs rather than a tap and a choke.
      if (this.quad.tractor || this.quad.engine.params?.compressionIgnition) this.attempt = new TractorStartAttempt(this.quad, { random: this.chance('starting'), params: this.tractorStartParams ?? DEFAULT_TRACTOR_START_PARAMS });
      else this.attempt = new StartingAttempt(this.quad, { random: this.chance('starting'), params: { ...DEFAULT_STARTING_PARAMS, pullWhenFlat: this.params.startPullWhenFlat, settleAt: this.startSettleAt } });
    },
    update(dt, data) {
      this.turnToward(dt, data.facing);
      const a = needs(this.attempt, 'start'); // (made as she came into this state)
      // You've got on, or it's gone over: she leaves it to you.
      if (this.quad.rider || this.quad.isTipped) a.abandon();
      for (const e of a.update(dt)) this.startEvents.push(e);
      this.quad.helperStarter = a.starter;
      if (a.done) {
        this.quad.startTrouble = a.result === 'running' ? (a.bursts ?? 0) + ('pulls' in a ? a.pulls ?? 0 : 0) : 0; // how many goes it took, for keepAlive.js
        if (a.result === 'running' && !this.quad.rider) this.startEvents.push('warmedUp');
        const then = this.afterStart;
        const ran = this.quad.engine.isRunning;
        this.afterStart = null;
        this.fsm.transition('idle', { facing: data.facing });
        then?.(ran);
      }
    },
    exit() {
      this.quad.helperStarter = false;
      this.afterStart = null;
      this.attempt = null;
    },
  },

  // Getting on: astride with a leg over, or sat back onto the seat side-saddle or on the rack (companionMoves.js).
  mounting: {
    look() {
      return this.lookAtVehicle(this.quad, 0.7, 2);
    },
    enter(data) {
      this.setColliderEnabled(false);
      const front = data.seat === 'rider';
      const side = data.side ?? this.nearSide();
      // Side-saddle, her legs go over the side she got on from.
      if (!front && this.seatKind === 'pillion' && this.sideSaddle) {
        this.sideSaddle = side;
        this.sideBlend = 1;
        this.sideOnPending = true;
      }
      const kind = this.quadMoveKind(front);
      this.movingSeatPose = this.seatPoseName(front);
      this.beginMove({
        kind, side, dir: 1, duration: front && this.quad.driverStand ? this.hay.stepSeconds : this.params.mountDuration, seat: this.seatAnchor(front),
        seatEnd: () => this.quadSeatEnd(front), standEnd: () => this.standPoint(side),
        twistTo: kind === 'hopOn' ? this.quad.yaw + (side * Math.PI) / 2 : undefined,
      });
      data.front = front;
      data.side = side;
    },
    update(dt, data) {
      // Into a car's or a cab's driver's seat, she waits for its door to swing open first (#309).
      if (data.front && this.quad.driverStand && !this.doorOpenFor(dt, data, this.quad.mount, DRIVER)) return void this.stepMove(0);
      const done = this.stepMove(dt);
      const f = needs(this.moveFrame, 'move frame'); // (her move's first step sets it)
      const spread = data.front ? (this.quad.driverStand ? 0 : this.params.legSpread) : this.seatSpread();
      this.rig.legSpread = spread * (needs(this.moving, 'move').kind === 'legOver' ? f.spread : f.sit);
      if (done) {
        data.done = true;
        this.fsm.transition(data.front ? 'driving' : 'seated');
      }
    },
    exit() {
      const d = needs(this.fsm.data, 'state data');
      // Called off part-way (asked to get down): getting off runs this back from where she'd got to (the side set as she began).
      this.interruptedMount = d.done ? null : { k: this.moveK, kind: this.moving?.kind, side: needs(d.side, 'side'), front: d.front };
      this.endMove();
      this.movingSeatPose = null;
    },
  },

  seated: {
    // On the back the pillion pose has her head (and turns it to what catches her eye); on the rack she watches where it's going.
    look() {
      return this.seatKind === 'rack' ? this.lookAhead(this.quad, 12, 1.2) : 'own';
    },
    enter() {
      const rack = this.seatKind === 'rack';
      needs(this.seatAnchor(false), 'seat').add(this.root);
      this.root.position.copy(this.seatOffset());
      this.root.quaternion.identity();
      this.root.rotation.y = this.sideAngle;
      this.rig.play('SitIdle', { fade: 0.4 });
      this.rig.legSpread = this.seatSpread();
      this.sittingPose = this.seatPoseName(false);
      // On the rack there's nobody to hold on to: the sitting clip's hands on her lap will do.
      if (rack) this.quad.rackRider = this;
      else this.pillion.engage();
    },
    update(dt) {
      // Pick up live tuning of the seat position.
      this.root.position.copy(this.seatOffset());
      this.rig.legSpread = this.seatSpread();
      if (this.seatKind === 'rack') {
        this.afterFriendsRide(dt);
        return;
      }
      this.pillion.update(dt);
      this.watchSideSaddle(dt);
      this.mindTheEngine(dt);
      this.askToGetOff(dt);
      this.updateNumb(dt);
      this.boredOnTheBack(dt);
      this.watchRunaway(dt);
      this.afterFriendsRide(dt);
    },
    exit() {
      this.releaseIdle();
      this.sittingPose = null;
      this.askedToGetOff = false;
      this.askIn = null;
      if (this.quad.rackRider === this) this.quad.rackRider = null;
      this.pillion.release();
    },
  },

  dismounting: {
    look() {
      const t = this.target?.position;
      return t ? { x: t.x, y: t.y + 0.2, z: t.z, weight: 2 } : null;
    },
    enter() {
      const im = this.interruptedMount;
      this.interruptedMount = null;
      const parent = this.root.parent;
      this.dismountingFrom = im ? (im.front ? 'rider' : this.seatKind === 'rack' ? 'rack' : 'pillion') : parent === this.quad.riderAnchor ? 'rider' : parent === this.quad.rackAnchor ? 'rack' : 'pillion';
      const front = this.dismountingFrom === 'rider';
      // Off on the left, unless her friend's getting off or standing there; side-saddle, off the side her legs are.
      let outSide = this.others().some((o) => o.root.position.distanceTo(this.standPoint(1).position) < 0.9 || (o.quad === this.quad && o.fsm.is('dismounting') && o.dismountSide === 1)) ? -1 : 1;
      if (this.dismountingFrom === 'pillion' && this.sideSaddle) outSide = this.sideSaddle;
      if (front && this.quad.driverStand) outSide = -1; // out of the driver's door
      if (im) outSide = im.side;
      this.dismountSide = outSide;
      // Over the exhaust side with a leg (exhaustBurn.js): Jess sometimes picks it, and a hot pipe catches her calf.
      this.burnPending = false;
      const exhaustSide = exhaustSideOf(this.quad);
      if (!im && this.quadMoveKind(front) === 'legOver' && exhaustSide) {
        const forced = this.forceBurn;
        this.dismountSide = outSide = forced ? exhaustSide : dismountSideFor({ side: outSide, exhaustSide, p: this.params, random: this.chance('burn') });
        const heat = forced ? 1 : pipeHeat(this.quad.engine);
        this.burnPending = burns({ side: outSide, exhaustSide, heat, p: this.params, forced, random: this.chance('burn') });
      }
      this.forceBurn = false;
      // Back into the world, keeping her current world transform.
      attachKeepingSize(this.scene, this.root);
      const e = new THREE.Euler().setFromQuaternion(this.root.quaternion, 'YXZ');
      this.root.rotation.set(0, e.y, 0);
      this.heading = this.startHeading = e.y;
      this.target = this.standPoint(outSide);
      this.slipTarget = this.slipping ? this.slipSpot() : null;
      this.slipping = false;
      const side = outSide;
      const kind = im?.kind ?? this.quadMoveKind(front);
      this.movingSeatPose = this.seatPoseName(front);
      this.beginMove({
        kind, side, dir: -1, from: im ? im.k : 1, duration: front && this.quad.driverStand ? this.hay.stepSeconds : this.params.dismountDuration, seat: this.seatAnchor(front),
        seatEnd: () => this.quadSeatEnd(front), standEnd: () => (this.target = this.slipTarget ?? (kind === 'legOver' ? this.stepOffPoint(side, front) : this.standPoint(side))),
        twistTo: kind === 'hopOn' ? this.quad.yaw + (side * Math.PI) / 2 : undefined,
      });
    },
    update(dt, data) {
      const p = this.params;
      // Out of a car's or a cab's driver's seat, she waits for its door to swing open first (#309).
      if (this.dismountingFrom === 'rider' && this.quad.driverStand && !this.doorOpenFor(dt, data, this.quad.mount, DRIVER)) return void this.stepMove(0);
      const done = this.stepMove(dt);
      const f = needs(this.moveFrame, 'move frame');
      const spread = (this.dismountingFrom === 'rider' && this.quad.driverStand) ? 0 : this.dismountingFrom === 'rack' || (this.dismountingFrom === 'pillion' && this.sideSaddle) ? this.seatSpread() : p.legSpread;
      this.rig.legSpread = spread * (needs(this.moving, 'move').kind === 'legOver' ? f.spread : f.sit);
      // Her leg goes over the pipe about half way through.
      if (this.burnPending && this.moveK < 0.55) {
        this.burnPending = false;
        this.burntLeg = true;
        this.selfEvents.push('burntLeg');
      }
      if (done) {
        this.endMove();
        this.movingSeatPose = null;
        this.rig.legSpread = 0;
        this.slipTarget = null;
        this.setColliderEnabled(true);
        if (this.dismountingFrom === 'rider') {
          if (this.chance('parkBrake')() < p.parkBrakeChance || this.quad.driverStand) this.quad.parkBrake = true; // a car's handbrake: always, or it creeps on the slope
          this.quad.lastLeft = { who: this.character.id, braked: this.quad.parkBrake };
        }
        this.fsm.transition('idle', { facing: needs(this.target, 'stand point').facing });
        if (this.burntLeg) {
          this.burntLeg = false;
          this.react('flinch', { from: this.quad.position, strength: 1 }); // snatches her leg away
        }
        // A request that needed her off this quad first (e.g. getting on the other one).
        const next = this.afterDismount;
        this.afterDismount = null;
        next?.();
      }
    },
    exit() {
      if (this.moving) this.endMove();
      this.movingSeatPose = null;
    },
  },
};
