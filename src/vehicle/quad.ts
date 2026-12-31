import * as THREE from 'three';
import { RadioKey, type Radio } from './radio.ts';
import { stationById } from '../audio/radioStation.ts';
import { idealAdvance } from '../engine/ignitionTiming.ts';
import { lampSupply } from '../engine/charging.ts';
import type { EngineModel, EngineControls } from '../engine/engineModel.ts';
import type { QuadUnit } from './quadUnit.ts';
import type { HayTrailer } from './hayTrailer.ts';
import type { VibrationModel } from '../vibration/vibrationModel.ts';
import type { UtvBed } from './utvBed.ts';
import {
  buildQuadModel, poseSuspension, setHeadlights, setTaillights, setSignalLamps, poseSignalControls, poseParkBrake, type QuadModelOpts,
} from './quadModel.ts';
import { FuelSystem, type FuelParams } from './fuelSystem.ts';
import { QuadPhysics, QUAD_LAYOUT, settledWheels, type Layout, type LayoutWheel } from './quadPhysics.ts';
import type { DEFAULT_VEHICLE_PARAMS } from './vehicleParams.ts';
import type { Dash, DashState } from './dash.ts';
import type { ChainDrive } from './detail/chainDrive.ts';
import { CrankHandle, DEFAULT_CRANK_PARAMS } from './crankHandle.ts';
import type { Chances } from '../core/random.ts';
import type { StrengthSpec } from './strength.ts';
import type { BySide } from './doorSwing.ts';
import type { DoorEvent } from './doorSounds.ts';
import { unscaleAnchors } from './unscaleAnchors.ts';
import { Drivetrain } from './drivetrain.ts';
import { QuirkSet } from './quirks.ts';
import { headlightLook, taillightLevel } from './headlight.ts';
import { Spotlamps } from './spotlamps.ts';
import { addSpotlamps, setSpotlamps } from './spotlampModel.ts';
import { Bodges, canBodge } from './bodges.ts';
import { addBodges, setBodges } from './bodgeModel.ts';
import { Snorkel } from './snorkel.ts';
import { addSnorkel, setSnorkel } from './snorkelModel.ts';
import { SnowBlade } from './snowBlade.ts';
import { addSnowBlade, setSnowBlade } from './snowBladeModel.ts';
import { SnowChains } from './snowChains.ts';
import { addSnowChains, setSnowChains } from './snowChainsModel.ts';
import { LightSwitch, LIGHT_MODES, SIMPLE_LIGHT_MODES, lightLook, lightLamps } from './lightSwitch.ts';
import { poseBarPod, poseThumbThrottle, POD } from './farm300Controls.ts';
import { Indicators, INDICATOR_PARAMS } from './indicators.ts';
import { Wipers } from './wipers.ts';
import { poseWipers, poseWiperStalk } from './wiperModel.ts';
import { SeatBelts, BELT_SEATS, beltLampMode, beltLampLit } from './seatBelts.ts';
import { TyreSet, type TyrePsi } from './tyres.ts';
import { wearLook, wornTyre } from './detail/tread.ts';
import { frostTexture } from './frostTexture.ts';
import { frostAfter, frostedColour, DEFAULT_FROST_PARAMS } from './seatFrost.ts';
import { ManualDrivetrain, gearLabel, type GearboxParams } from './manualDrivetrain.ts';
import { AutoShifter, NoviceShifter, grindsGear } from './autoShifter.ts';
import { poseTractorControls } from './tractorModel.ts';
import { poseCabControls, poseSeatTips, CRAG_REAR_SEATS } from './cabModel.ts';
import { poseTorDoors, poseTorTailgate } from './torModel.ts';
import { poseCragBackDoor } from './cragModel.ts';
import { poseFinchHatch } from './finchModel.ts';
import { poseVauclairHatch } from './vauclairModel.ts';
import { poseGriffinHatch } from './griffinModel.ts';
import { Tailgate } from './tailgate.ts';
import { Bonnet, hasBonnet, bonnetActs, Seat } from './bonnet.ts';
import { poseSeat } from './underSeat.ts';
import { poseBonnet } from './engineBay.ts';
import { DoorSounds } from './doorSounds.ts';
import { poseCarControls, poseCarSeats } from './carModel.ts';

import { poseUtvControls, poseUtvBelts, poseUtvDoors } from './utvModel.ts';
import { poseRangeLever } from './bruinControls.ts';
import { DoorSwing } from './doorSwing.ts';
import { EngineLoad } from './engineLoad.ts';
import { waterGulp, deepWaterGulp } from '../engine/water.ts';
import { AirFilter } from './airFilter.ts';
import { CarbIcing } from './carbIcing.ts';
import { dustLevel } from '../world/dust.ts';
import { CruiseControl } from './cruise.ts';
import { Creep, mayCreep, DEFAULT_CREEP_PARAMS } from './creep.ts';
import { stepPedalKey, DEFAULT_BRAKE_KEY_PARAMS, DEFAULT_THROTTLE_KEY_PARAMS } from './pedalKeys.ts';
import { Bog } from './bog.ts';
import { Sump, hasSump, oilPressureLamp } from './sump.ts';
import { stepHand } from './handLever.ts';
import { chainWear } from './chainShape.ts';
import { Faults, faultKindsFor, clutchSlipping, clutchSlipUnderPower, applyTyreFaults } from './faults.ts';
import { CrashWatch, damageFor, DEFAULT_CRASH_PARAMS, rollImpact, type Impact, type Damage } from './crashDamage.ts';
import { PlasticMarks } from './plasticMarks.ts';
import { partsAheadSteps, tyresOf, nextLook } from './partsAhead.ts';
import { toppleLoad } from './topple.ts';
import { BikeLean, DEFAULT_BIKE_PARAMS } from './bikeLean.ts';
import { CentreStand, type StandState } from './centreStand.ts';
import { RiderLean, DEFAULT_RIDER_LEAN_PARAMS } from './riderLean.ts';
import { holdsItself } from './handbrake.ts';
import { BrakeState } from './brakeState.ts';
import { FrozenCable } from './frozenCable.ts';
import { SeatSpring, UpAccel, DEFAULT_SEAT_PARAMS, type SeatParams, type SeatSlam } from './seatRide.ts';
import { DriveSwitch, driveEffects, DEFAULT_DRIVE_PARAMS, stepTransfer } from './driveMode.ts';
import { fuelWaterLevel } from './fuelWater.ts';
import { DEFAULT_DIESEL_WAX_PARAMS, stepWax } from './dieselWax.ts';
import { StickyStarter, DEFAULT_STICKY_PARAMS } from './stickyStarter.ts';
import { DEFAULT_BLEED_PARAMS, runsDry, stepBleed, type BleedParams } from './bleeding.ts';
import { strengthEffects, bonusFor } from './strength.ts';
import { reverseAllowed, chokeReach, hasChoke, DEFAULT_CONTROLS_PARAMS, type ControlsParams } from './controls.ts';
import { MotWear } from '../farm/mot.ts';
import { advanceUsage, isNeutral, dashClock, lampStates, keyOnClock } from './dashState.ts';
import type { MowBlade } from '../world/mowing.ts';

const REAR_SEATS = Object.keys(CRAG_REAR_SEATS); // a back bench's seats, where a model has one (the 200TDi)

// Height of the ground below the chassis origin with the bike at rest.
const GROUND_OFFSET = -0.36;
const CHOKE_STEP = 0.1;
const CHOKE_MORE_KEY = 'KeyQ';
const CHOKE_LESS_KEY = 'KeyZ';
// Holding a choke key steps again after this delay, then at this interval.
const CHOKE_REPEAT_DELAY = 0.35;
const CHOKE_REPEAT_INTERVAL = 0.12;
// The manual controls: Shift is the clutch, 1 to 4 the gears, 0 neutral and B reverse. The tractor also sets the quads' choke keys and
// automatic drive aside: Q and Z move its hand throttle and O pulls its stop knob.
const CLUTCH_KEYS = ['ShiftLeft', 'ShiftRight'];
const GEAR_KEYS = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5, Digit0: 0, KeyB: -1 };
const HAND_THROTTLE_UP_KEY = 'KeyQ';
const HAND_THROTTLE_DOWN_KEY = 'KeyZ';
const STOP_KNOB_KEY = 'KeyO'; // not X (the tow chain and winch) or C (look back)
const PULL_KEY = 'KeyO'; // the recoil pull-start's: P is the lights (the tractor, which has the stop knob on O, has no pull-start)
// The Tor's or Crag's hand throttle, a knob on the dash: Q and Z are its choke, so the brackets open and close it.
const HAND_KNOB_OUT_KEY = 'BracketRight';
const HAND_KNOB_IN_KEY = 'BracketLeft';
const NOTE_SECONDS = 2.5;

/**
 * The quad as a game object: rider controls, drivetrain, Rapier physics and
 * the visual model, with the engine model plugged in from outside.
 */
/** Throttle and brake from W and S on a manual: forwards W goes and S stops; in reverse gear S goes (backwards) and W stops. */
export function pedals(w: boolean, s: boolean, reverse: boolean): [number, number] {
  const go = reverse ? s : w;
  const stop = reverse ? w : s;
  return [go ? 1 : 0, stop ? 1 : 0];
}

/**
 * A vehicle's model and everything fitted to it that the `Quad` built round it would otherwise build: the spotlamps, snorkel, snow blade and chains where
 * it takes them, a previous owner's bodges where it can have them, the cracked plastics' marks and the invisible box you look at to use it. Takes the
 * model options `Quad` takes (QuadUnit's `quadOptions`). Built here for a vehicle at the load, or ahead of time behind a card for one that arrives in
 * play (looksAhead.ts, #1801), and handed to `new Quad({ look })`.
 */
export function buildQuadLook({
  build, dashStyle, bodyColor, style, solo, plateNumber, chokeStyle, tapStyle, drive, decay = null, layout = QUAD_LAYOUT, scale = 1, tractor = false, utv = false,
  car = false, noHeadlight = false, landRover = false, proxy = null, groundOffset = GROUND_OFFSET,
}: QuadLookOpts): QuadLook {
  const model = build ? build({ dashStyle }) : buildQuadModel({ bodyColor, dashStyle, style, solo, plateNumber, chokeStyle, tapStyle, driveSwitch: drive, decay, wheels: layout.tyre ?? null });
  model.scale.setScalar(scale);
  // The frost's grain on the seat from the start, at no strength (Quad.updateFrost raises it), so a frosty morning links no program of its own (#1805).
  const seat: THREE.MeshStandardMaterial | undefined = model.userData.seatMaterial;
  if (seat && !seat.bumpMap && typeof document !== 'undefined') {
    seat.bumpMap = frostTexture();
    seat.bumpScale = 0;
  }
  const fitted = {
    spotlamps: !tractor && !utv && !car && !noHeadlight && !!addSpotlamps(model), // at the bench to the quads and the Tor and the Crag, by their headlamps (spotlamps.ts)
    snorkel: landRover && !!addSnorkel(model), // the Tor and the Crag only (snorkel.ts)
    snowBlade: style === 'rb300' && !!addSnowBlade(model), // the RB300 only, on a push frame under its nose with the lift strap up to its winch (snowBlade.ts)
    snowChains: landRover && !!addSnowChains(model), // for each wheel of the Tor and the Crag, the spare sets in a bag in the back (snowChains.ts)
  };
  const chainDrive: ChainDrive | undefined = model.getObjectByName('chainDrive')?.userData.drive; // the chain and sprockets of a chain-driven model (detail/chainDrive.ts)
  if (chainDrive) (model.userData.liveMaterials ??= []).push(...chainDrive.materials);
  // A previous owner's bodges (bodges.ts): only a four-wheeled quad with a front rack can have them; the game deals them to one.
  const fits: QuadLook['fits'] = { ...fitted, bodges: canBodge({ tractor, utv, landRover, car }, { rack: !!model.getObjectByName('rackAnchor'), wheels: layout.wheels.length }) && addBodges(model) };
  // The quads' plastics crack in a crash and are bodged with cable ties (#144); the bikes, the mower, the tractor, the cabs and the cars
  // (each built from its own model) have none to crack. Where each piece sits is found on the model the first time one is needed.
  const plasticMarks = build ? null : new PlasticMarks(model, layout.wheels);
  // Invisible box used for "look at it and press E". Reaches about 1.45 m off the ground so it's easy to target from a few metres away.
  const box = proxy ?? { w: 1.25, h: 1.45, d: 2.2 };
  const proxyMesh = new THREE.Mesh(new THREE.BoxGeometry(box.w, box.h, box.d), PROXY_MATERIAL);
  proxyMesh.position.y = groundOffset + box.h / 2;
  model.add(proxyMesh);
  // Down on its wheels as the Quad sets it, after the fittings as before (the spotlamps take their height from the headlamps where they stand now),
  // so a coat made on it ahead sees it as one made on the Quad does.
  bodyRootOf(model).position.y = groundOffset;
  return { model, fits, plasticMarks, proxy: proxyMesh };
}

/** A part every vehicle model has (its bodyRoot, bars and wheels): the JavaScript threw where one hadn't, as this does, naming it. */
function partOf(model: THREE.Object3D, name: string): THREE.Object3D {
  const found = model.getObjectByName(name);
  if (!found) throw new TypeError(`quad: the model ${model.name} has no ${name}`);
  return found;
}
const bodyRootOf = (model: THREE.Object3D): THREE.Object3D => partOf(model, 'bodyRoot');

/** A part every vehicle of a kind has (the UTV's light switch, a cab's bonnet): the JavaScript threw where it was missing, as this does, naming it. */
function got<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new TypeError(`quad: no ${what}`);
  return value;
}

/** What `buildQuadLook` builds a vehicle's look to: its model's options (buildQuadModel's, or its own `build`), its layout, and what it is. */
export interface QuadLookOpts {
  /** A model of its own, not a quad's (the bikes, the mower, the tractor, the UTV, the cabs, the cars). */
  build?: ((o: { dashStyle?: string }) => THREE.Group) | null;
  dashStyle?: string;
  bodyColor?: THREE.ColorRepresentation;
  style?: string;
  solo?: boolean;
  plateNumber?: string;
  chokeStyle?: string;
  tapStyle?: string;
  drive?: { lock?: boolean } | null;
  decay?: QuadModelOpts['decay'];
  layout?: Layout;
  scale?: number;
  tractor?: boolean;
  utv?: boolean;
  car?: boolean;
  noHeadlight?: boolean;
  landRover?: boolean;
  /** The box you look at to use it, if not the quads'. */
  proxy?: { w: number; h: number; d: number } | null;
  groundOffset?: number;
}

/** A vehicle's look: its model, what is fitted to it, its plastics' marks (the quads') and the box you look at to use it. */
export interface QuadLook {
  model: THREE.Group;
  fits: { spotlamps: boolean; snorkel: boolean; snowBlade: boolean; snowChains: boolean; bodges: boolean };
  plasticMarks: PlasticMarks | null;
  proxy: THREE.Mesh;
}

const PROXY_MATERIAL = new THREE.MeshBasicMaterial({ visible: false }); // never drawn, so every vehicle's box shares it

/**
 * What a vehicle reads of the world it drives in (world/): the ground's height, mud, water and feel under each wheel, the day's weather, and the
 * marks it leaves. Each part is there or not by what the farm has.
 */
export interface QuadWorld {
  heightAt(x: number, z: number): number;
  mudAt(x: number, z: number): number;
  puddleAt?(x: number, z: number): number;
  bogAt?(x: number, z: number): number;
  tarmacAt?(x: number, z: number): number;
  /** The ground's feel under a wheel: `roll` how freely it rolls and `grip` how it holds, `chain` how much of a snow chain is on that wheel. */
  surfaceFeelAt?(x: number, z: number, chain?: number): { roll: number; grip: number };
  stubbleAt?(x: number, z: number): number;
  covered?(x: number, z: number): boolean;
  warmCover?(x: number, z: number): boolean;
  gulpBoostAt?(x: number, z: number): number;
  deepWaterAt?(x: number, z: number): number;
  wet?: number;
  temperature?: number;
  warmth?: number;
  chill?: number;
  damp?: number;
  weather?: { temperature?: number; rain?: number; wet?: number; cover?: number } | null;
  dustParams?: (Parameters<typeof dustLevel>[0] & { filterBoost?: number }) | null;
  ice?: {
    coverAt(x: number, z: number): number;
    load(x: number, z: number, load: number, speed: number, dt: number): string | null | undefined;
    params: { gripSlip: number };
  } | null;
  roadMud?: { roll(mud: number, x: number, z: number, metres: number, wet: number): number; tarmacAt(x: number, z: number): number } | null;
  wear?: { trample(x: number, z: number, metres: number, o: { spin: number; wet: number; dt: number; weight: number }): void } | null;
  grassTracks?: { press(x: number, z: number, speed: number): void } | null;
  farDetail?: { wake(o: THREE.Object3D): void, stir?(o: THREE.Object3D): void } | null;
}

/** The keys a vehicle reads from whoever works it, on it or beside it (core/input.ts). */
export interface QuadKeys {
  wasPressed(code: string): boolean;
  isDown(code: string): boolean;
}
/** And from whoever is on it: the bars' axis, the wheel's steps and a pad's triggers too. */
export interface QuadInput extends QuadKeys {
  steerAxis(): number;
  takeWheelSteps(): unknown;
  fromPad?(code: string): boolean;
  amount(code: string): number;
}
/** A girl at the controls (npc/): what she works this step, throttle and brake 0..1 and steer -1..1 positive left. */
export interface QuadDriver {
  controls: { throttle: number; brake: number; steer: number; starter?: boolean; reverse?: boolean };
  /** Stuck in a bog, working the throttle while you shove (npc/stranded.ts). */
  stranded?: unknown;
}
/** An accessory pod on the bars (pods.ts): stood on the mount, and shown the dash's state each frame. */
export interface QuadPod { group: THREE.Object3D; update(state: DashState): void }
/** One of the model's wheels as the quad poses it: its layout's, its mount's height, its group and the part of it that turns. */
interface QuadWheel extends LayoutWheel {
  topY: number;
  object: THREE.Object3D;
  spin: THREE.Object3D;
  tyreLook?: number;
  tyreMesh?: THREE.Mesh | null;
}
/** How the frame shakes this frame (vibration/vibrationModel.ts): the body's heave, pitch and roll, the bars', and how hard overall. */
type Shake = Pick<VibrationModel, 'body' | 'bars' | 'intensity'>;
/** A seat riding on its own spring (seatRide.ts): the anchors and eyes on it, where they sit at rest. */
interface SeatRide { kind: string; spring: SeatSpring; objs: { o: THREE.Object3D; y: number; z: number }[] }
/** The bars or the throttle stuck where the rider left them (carryOn, holdRev). */
interface Ghost { steer: number; stuckTime: number; hold?: number }
/** Something to tell whoever's at the controls (say), for `left` seconds (a refusal's `why`, which can be missing, as it was). */
interface Note { text: string | undefined; left: number; shown?: boolean }

/** You on its front seat (player/player.ts), as the vehicle keeps you and the girl on the back reads you (npc/pillionPose.ts). */
export interface QuadRider {
  lookBack?: number;
  vehicle?: { cameraAnchor?: THREE.Object3D | null } | null;
  lookBackOffset(out: THREE.Vector3): THREE.Vector3;
}

/** What `Quad` is built with: its look's options (buildQuadLook), its controls and fittings (QuadUnit's `quadOptions`), and where it is. */
export interface QuadOpts extends QuadLookOpts {
  scene: THREE.Object3D;
  physics: ConstructorParameters<typeof QuadPhysics>[0];
  RAPIER: ConstructorParameters<typeof QuadPhysics>[1];
  world: QuadWorld;
  engine: EngineModel;
  params: typeof DEFAULT_VEHICLE_PARAMS;
  label?: string;
  spawn: { x: number; z: number; yaw: number };
  fuelParams: FuelParams;
  gearbox?: GearboxParams | null;
  wheelShake?: number;
  steadyLights?: boolean;
  reverseStyle?: string;
  controlsParams?: ControlsParams;
  wipers?: readonly string[] | null;
  handLever?: boolean;
  /** It has a starting handle (the Tor's), worked from the front. */
  crank?: boolean;
  /** Its own streams of the day's chances, by name (made by QuadUnit): a puncture's wheel, a false neutral, a kick of the handle. */
  luck: Chances;
  lightSwitch?: boolean;
  /** true: the pod's off / dipped / main beam; 'switch': a plain on / off switch (a string, as the specs give it). */
  barLights?: boolean | string;
  driverStand?: { x: number; z: number } | null;
  /** Its kind's stock tyre pressures, front and rear (quadSpecs.ts TYRE_PSI); none on a quad, which runs on the toolbox's (#2183). */
  tyrePsi?: TyrePsi | null;
  benchStand?: { x: number; z: number } | null;
  chainDrive?: boolean;
  strengthSpec?: StrengthSpec | null;
  liftSeat?: boolean;
  look?: QuadLook | null;
}

export class Quad {
  declare strengthSpec: StrengthSpec | null;
  declare reverseStyle: string;
  declare chokeStyle: string;
  declare tapStyle: string;
  declare controlsParams: ControlsParams;
  declare drive: DriveSwitch | null;
  declare handLever: boolean;
  declare crank: CrankHandle | null;
  declare luck: Chances;
  declare atCrank: boolean;
  declare kicked: boolean;
  declare landRover: boolean;
  declare liftSeat: Seat | null;
  declare bonnet: Bonnet | null;
  declare tipBed: UtvBed | null;
  declare car: boolean;
  declare utv: boolean;
  declare hornHeld: boolean;
  declare radio: Radio | null;
  declare barLights: LightSwitch | null;
  declare lights: LightSwitch | null;
  declare signals: Indicators | null;
  declare signalClick: 'on' | 'off' | null;
  declare wipers: Wipers | null;
  declare wiperClick: boolean;
  declare belts: SeatBelts | null;
  declare driverStand: { x: number; z: number } | null;
  declare benchStand: { x: number; z: number } | null;
  declare driveParams: typeof DEFAULT_DRIVE_PARAMS;
  declare driveShown: number;
  declare driveEffects: ReturnType<typeof driveEffects>;
  declare handOff: number;
  declare pushDir: number;
  declare pushLeft: number;
  declare inHand: boolean;
  declare seenKey: boolean | null;
  declare seenChoke: number;
  declare seenHand: number;
  declare seenOn: number;
  declare seenRun: boolean;
  declare noHeadlight: boolean;
  declare steadyLights: boolean;
  declare towJam: boolean;
  declare rackLoad: { kg: number; driveFactor: number; brakeFactor: number };
  declare tow: { driveFactor: number; brakeFactor: number };
  declare wheelShake: number;
  declare scale: number;
  declare world: QuadWorld;
  declare engine: EngineModel;
  declare params: typeof DEFAULT_VEHICLE_PARAMS;
  declare label: string;
  declare spawn: { x: number; z: number; yaw: number };
  declare layout: Layout;
  declare groundOffset: number;
  declare model: THREE.Group;
  declare dash: Dash;
  declare spotlamps: Spotlamps;
  declare snorkel: Snorkel;
  declare snowBlade: SnowBlade;
  declare bladeClock: number;
  declare snowChains: SnowChains;
  declare motWear: MotWear | null;
  declare fuel: FuelSystem;
  declare faults: Faults;
  declare clutchSlip: number;
  declare lastUp: number;
  declare crashWatch: CrashWatch;
  declare lastCrash: { impact: Impact; bent: Damage[] } | null;
  declare plasticMarks: PlasticMarks | null;
  declare wasTipped: boolean;
  declare sump: Sump | null;
  declare sumpClock: number;
  declare carbIce: CarbIcing;
  declare doorEvents: (DoorEvent & { heavy: boolean })[];
  declare iceHits: string[];
  declare grinds: number;
  declare bleedParams: BleedParams;
  declare waxParams: typeof DEFAULT_DIESEL_WAX_PARAMS;
  declare iceCable: FrozenCable;
  declare brakes: BrakeState;
  declare filter: AirFilter;
  declare dust: number;
  declare dustIn: number;
  declare tripMiles: number;
  declare usage: { hours: number; odoMiles: number };
  declare pod: QuadPod | null;
  declare body: THREE.Object3D;
  declare chainDrive: ChainDrive | null;
  declare bodyRoot: THREE.Object3D;
  declare handlebars: THREE.Object3D;
  declare handlebarsBase: THREE.Vector3;
  declare fuelTap: THREE.Object3D | undefined;
  declare bladeLever: THREE.Object3D | undefined;
  declare bladeShown: number;
  declare sedimentWater: THREE.Object3D | undefined;
  declare chokeLever: THREE.Object3D | undefined;
  declare kickStart: THREE.Object3D | undefined;
  declare kickFoot: THREE.Object3D | undefined;
  declare stand: CentreStand | null;
  declare kickOut: number; // how far its folding foot is turned out, 0 to 1
  declare advanceArm: THREE.Object3D | undefined;
  declare tickler: THREE.Object3D | undefined;
  declare tickleShown: number;
  declare kickLocked: boolean;
  declare kickBack: number;
  declare driveRocker: THREE.Object3D | undefined;
  declare diffLockButton: THREE.Object3D | undefined;
  declare riderHands: THREE.Object3D | undefined;
  declare cameraAnchor: THREE.Object3D | undefined;
  declare pillionCameraAnchor: THREE.Object3D | undefined;
  declare benchCameras: Record<string, THREE.Object3D | null | undefined>;
  declare rearSeats: string[];
  declare seatTips: Record<string, number>;
  declare pillionAnchor: THREE.Object3D | null;
  declare rackAnchor: THREE.Object3D | null;
  declare mugAnchor: THREE.Object3D | null;
  declare rackRider: unknown;
  declare riderAnchor: THREE.Object3D | undefined;
  declare seatParams: SeatParams;
  declare seatUp: UpAccel;
  declare seatSlams: SeatSlam[];
  declare seatRides: SeatRide[];
  declare exhaustTip: THREE.Object3D | undefined;
  declare bodges: Bodges;
  declare canBodge: boolean;
  declare wheels: QuadWheel[];
  declare wheelHeights: number[];
  declare exhaustFlap: THREE.Object3D | null;
  declare towHitch: THREE.Object3D | null;
  declare crankHole: THREE.Object3D | null;
  declare flap: number;
  declare proxy: THREE.Mesh;
  declare physics: QuadPhysics;
  declare lightTime: number;
  declare seatFrost: number;
  declare dayFrost: number | null;
  declare seatMaterial: THREE.MeshStandardMaterial | null;
  declare seatBase: { color: number; roughness: number } | null;
  declare shownFrost: number;
  declare tyres: TyreSet;
  declare tyrePsi: TyrePsi | null;

  /** Fits a set dealt on the quads' scale: on its real wheels, at its kind's own pressures (#2183). */
  fitTyres(set: TyreSet): void {
    set.useLayout(this.layout.wheels);
    set.useStock(this.tyrePsi);
    this.tyres = set;
  }
  declare riderLean: RiderLean | null;
  declare bike: BikeLean | null;
  declare manual: boolean;
  declare tractor: boolean;
  declare gearbox: GearboxParams | null;
  declare shifter: AutoShifter;
  declare declutched: boolean;
  declare drivetrain: ManualDrivetrain | Drivetrain;
  declare handSetting: number;
  declare stickyParams: typeof DEFAULT_STICKY_PARAMS;
  declare sticky: StickyStarter | null;
  declare quirks: QuirkSet;
  declare sinceKeyOn: number;
  declare note: Note | null;
  declare bog: Bog;
  declare pinned: { pos: THREE.Vector3; quat: THREE.Quaternion } | null;
  declare loadedOn: HayTrailer | null;
  declare towed: boolean;
  declare engineLoad: EngineLoad;
  declare cruise: CruiseControl;
  declare creep: Creep;
  declare creeping: boolean;
  declare creepLimit: number;
  declare creepStalled: boolean;
  declare rider: QuadRider | null;
  declare input: QuadInput | null;
  declare remoteInput: QuadKeys | null;
  declare helperStarter: boolean;
  declare helperPull: boolean;
  declare helperGrip: string;
  declare pullByHer: boolean;
  declare keyCheck: (() => boolean) | null;
  declare lastLeft: { who: string; braked: boolean } | null;
  declare pto: { throttle: number; load: number; governed: number };
  declare parkBrake: boolean;
  declare startTrouble: number;
  declare helperThrottle: number;
  declare tyreMud: number[];
  declare churn: number;
  declare wheelie: number;
  declare wheelieShown: number;
  declare handThrottle: number;
  declare pullHeld: number;
  declare blade: MowBlade | null;
  declare bladeDrive: number;
  declare passenger: unknown;
  declare backRider: boolean;
  declare driver: QuadDriver | null;
  declare throttle: number;
  declare brake: number;
  declare throttleKey: number;
  declare brakeKey: number;
  declare steer: number;
  declare reverse: boolean;
  declare choke: number;
  declare starter: boolean;
  declare displayChoke: number;
  declare displayPark: number;
  declare displayRpm: number;
  declare ghost: Ghost | null;
  declare prevPos: THREE.Vector3;
  declare currPos: THREE.Vector3;
  declare prevQuat: THREE.Quaternion;
  declare currQuat: THREE.Quaternion;
  // Set by the unit that owns it (quadUnit.ts), and in play.
  declare unit: QuadUnit;
  declare doorBoarding: BySide | undefined;
  // Made the first time each is wanted.
  declare tyreGeos: THREE.BufferGeometry[] | undefined;
  declare clutchHeld: boolean | undefined;
  declare stopPull: number | undefined;
  declare radioKeyState: RadioKey | undefined;
  declare chokeTimers: Record<string, number> | undefined;
  declare rearAxleZ: number | undefined;
  declare backAxleZ: number | undefined;
  declare shownFuel: number;
  declare lamps: Record<string, boolean>;
  declare headlightLevel: number;
  declare headlightColour: number;
  declare headlightReach: number;
  declare doorSwing: DoorSwing | undefined;
  declare tailgate: Tailgate | undefined;
  declare tipHold?: Record<string, number>; // a cab's: seconds each front backrest stays tipped after you climb past it (npc/ridingKit.ts)
  declare doorSounds: DoorSounds | undefined;
  declare advanceShown: number | undefined;

  constructor({
    scene, physics, RAPIER, world, engine, params, label = 'quad', spawn, bodyColor, dashStyle, style, scale = 1, solo = false, plateNumber, fuelParams, build,
    layout = QUAD_LAYOUT, groundOffset = GROUND_OFFSET, gearbox = null, tractor = false, proxy = null, wheelShake = 0.6, noHeadlight = false, steadyLights = false,
    decay = null, reverseStyle = 'knee', chokeStyle = 'thumb', tapStyle = 'left', controlsParams = DEFAULT_CONTROLS_PARAMS, drive = null, wipers = null,
    handLever = false, crank = false, landRover = false, utv = false, car = false, lightSwitch = false, barLights = false, driverStand = null, benchStand = null,
    chainDrive = false, strengthSpec = null, liftSeat = false, look = null, luck, tyrePsi = null,
  }: QuadOpts) {
    this.luck = luck;
    this.strengthSpec = strengthSpec;
    this.reverseStyle = reverseStyle; // where its reverse is and what it takes (controls.js)
    this.chokeStyle = chokeStyle;
    this.tapStyle = tapStyle;
    this.controlsParams = controlsParams;
    this.drive = drive ? new DriveSwitch(drive) : null; // the 2WD / 4WD switch (and diff lock), on the red and blue only (driveMode.js)
    this.handLever = handLever; // a hand throttle knob as well as the tractor's lever (the Tor's or Crag's, on its dash)
    this.crank = crank ? new CrankHandle({ ...DEFAULT_CRANK_PARAMS }, luck('crank')) : null; // the Tor's starting handle (crankHandle.js), worked from the front
    this.atCrank = false; // set by the game while you stand at the front, looking at it
    this.kicked = false; // the handle has just kicked back (the game reads and clears it)
    this.landRover = landRover;
    this.liftSeat = liftSeat ? new Seat() : null; // a four-wheeled quad's seat, off with E at the back to get at the battery and the air box (bonnet.js, #922)
    this.bonnet = hasBonnet({ landRover, car, utv }) ? new Bonnet(undefined, bonnetActs({ utv })) : null; // the Tor's, the Crag's, the cars' and the Yak's, lifted with E at the front (bonnet.js, #920, #921, #924)
    this.tipBed = null; // the Yak's tipping bed (utvBed.ts), set by the game: its engine is under it (bonnet.js bedAccess, #924)
    this.car = car; // the girls' cars (carModel.js): cab vehicles like the Tor and the Crag, with two seats in front and two behind
    this.utv = utv;
    this.hornHeld = false; // set by the game while the horn sounds (the UTV's wheel pad sinks)
    this.radio = null; // the Tor's and Crag's and the girls' cars' radio, fitted by the unit (radio.js)
    this.barLights = barLights ? new LightSwitch('low', barLights === 'switch' ? SIMPLE_LIGHT_MODES : LIGHT_MODES) : null; // the red's lights and HI / LO rockers on the bars: P cycles them, starting dipped (headlights follow the engine as they always did; the switch only turns them off or to main beam)
    this.lights = lightSwitch ? new LightSwitch() : null; // the UTV's and the Tor's and Crag's three-way light switch: off, dipped, main beam (lightSwitch.js)
    this.signals = lightSwitch ? new Indicators() : null; // and their indicators and hazards (indicators.js)
    this.signalClick = null; // the relay's tick: 'on' or 'off' on the frame the lamp changes (the game plays it and clears it)
    this.wipers = wipers ? new Wipers(wipers) : null; // the windscreen wipers, on everything with a screen: X steps the stalk (wipers.js)
    this.wiperClick = false; // the stalk has moved a notch this frame (the game plays it and clears it)
    this.belts = lightSwitch || landRover ? new SeatBelts() : null; // the UTV's and the Tor's or Crag's seat belts (seatBelts.js)
    this.driverStand = driverStand; // where a girl climbs in to drive from, on the model's right: the UTV, Tor and Crag step in through a door ({ x, z } in the model's frame, x negative: the right)
    this.benchStand = benchStand; // where you get in and out beside the bench, on the model's left (the other side from the driver's door), same frame as above
    this.driveParams = DEFAULT_DRIVE_PARAMS;
    this.driveShown = 0; // the switch's rocker, eased towards the mode: 0 for 2WD, 1 for 4WD
    this.driveEffects = driveEffects('4wd', this.driveParams); // what the mode does this step; a quad with no switch keeps its own drive
    this.handOff = 1; // how much steering you keep while a hand is off the bars for the choke
    this.pushDir = 0; // set by the game while someone on foot shoves it along: +1 forwards, -1 backwards, 0 not
    this.pushLeft = 0; // seconds since it was last pushed, counting down: the roll watch doesn't blame anyone for a quad being pushed
    this.inHand = false; // set by the bench while it is open at this vehicle: worked on by hand (#1402)
    this.seenKey = null; // the key, choke and hand throttle as the last frame left them, to tell when they are worked (`stirred`, #1402); null before the first
    this.seenChoke = 0;
    this.seenHand = 0;
    this.seenOn = 0; // who was on it or at its controls (`aboard`)
    this.seenRun = false;
    this.noHeadlight = noHeadlight; // the lamp is only for show (the yellow and orange): it never lights
    this.steadyLights = steadyLights; // a battery runs the headlight, so it doesn't follow the engine (headlight.js)
    this.towJam = false; // a trailer on the hook is folded against it: no more reversing into it (vehicle/trailer.ts)
    this.rackLoad = { kg: 0, driveFactor: 1, brakeFactor: 1 }; // what a load on the rear rack takes off the drive and brakes (vehicle/rackLoad.ts)
    this.tow = { driveFactor: 1, brakeFactor: 1 }; // what a trailer on the hook takes off its drive and brakes (vehicle/towing.ts)
    this.wheelShake = wheelShake; // how much of the body's vibration the wheels share (the tractor's shake more than the quads', which share about 0.6 of it)
    this.scale = scale; // 1, or smaller for the kids' quad: the model and the physics chassis both shrink by this
    this.world = world;
    this.engine = engine;
    this.params = params;
    this.label = label;
    this.spawn = spawn;

    this.layout = layout;
    this.groundOffset = groundOffset; // chassis origin to ground, at rest
    // Its model with what is fitted to it, built here or ahead of time (vehicle/looksAhead.ts: one that arrives in play is never built in a frame of it, #1801).
    look ??= buildQuadLook({ build, dashStyle, bodyColor, style, solo, plateNumber, chokeStyle, tapStyle, drive, decay, layout, scale, tractor, utv, car, noHeadlight, landRover, proxy, groundOffset });
    this.model = look.model;
    this.dash = this.model.userData.dash;
    this.spotlamps = new Spotlamps(look.fits.spotlamps);
    this.snorkel = new Snorkel(look.fits.snorkel);
    this.snowBlade = new SnowBlade(look.fits.snowBlade);
    this.bladeClock = 0; // seconds, for a sloppy pin's rattle
    this.snowChains = new SnowChains(look.fits.snowChains, layout.wheels.length);
    // The Tor's and Crag's bulbs, wiper rubbers and horn contacts, which the MOT at Hollis Motors looks at (farm/mot.ts).
    this.motWear = landRover ? new MotWear() : null;
    this.fuel = new FuelSystem(fuelParams);
    this.faults = new Faults(undefined, luck('faults')); // which wheel a puncture is on, and so on; the game deals some their own luck (roll)
    // Only the faults it has the parts for (#258): no belt behind a gearbox, no carb faults on a diesel or an injected engine, no clogged tap without one.
    const kinds = (this.faults.kinds = faultKindsFor({ gearbox, tractor, landRover, car, utv, chainDrive, engine: engine.params, fuel: this.fuel.params }));
    this.faults.hasBoot = kinds.has('leak'); // a diesel has no intake boot to split
    this.faults.hasBattery = kinds.has('terminals'); // a pull-start-only machine has no battery to corrode
    this.faults.hasValves = kinds.has('valves'); // every four-stroke has valves to go out of adjustment; a two-stroke has none
    this.faults.hasClutch = kinds.has('clutch'); // a manual quad's plate wears with slipping it; the cars' and tractor's are not modelled
    this.clutchSlip = 0; // 0..1 how far a worn clutch is slipping under power just now (clutchSlipUnderPower)
    this.faults.hasChain = kinds.has('chain'); // only the chain-driven ones can stretch one
    this.lastUp = 0; // vertical speed last step, for the jolt a slack chain slaps on
    this.crashWatch = new CrashWatch({ ...DEFAULT_CRASH_PARAMS }); // a hard hit or landing can bend a rod or a rim (crashDamage.js)
    this.lastCrash = null; // { impact, bent: [{ kind, wheel, level }] } the last one, for the panel
    this.faults.steerWheels = layout.wheels.flatMap((w, i) => (!w.outrigger && (w.front ?? i < 2) ? [i] : []));
    // The quads' plastics crack in a crash and are bodged with cable ties (#144); the bikes, the mower, the tractor, the cabs and the cars
    // (each built from its own model) have none to crack. Where each piece sits is found on the model the first time one is needed.
    this.plasticMarks = look.plasticMarks;
    this.faults.plasticPieces = build ? [] : [0, 1, 2, 3, 4];
    this.wasTipped = false; // on its side or roof last step, so a roll counts once
    this.sump = hasSump(engine.params) ? new Sump() : null; // every four-stroke's engine oil; the game deals each its level (sump.js)
    this.faults.hasSump = !!this.sump; // so a gasket can weep
    this.sumpClock = 0;
    // A layout's outrigger wheels (the mini moto's) are never the flat one.
    if (layout.wheels.some((w) => w.outrigger) || layout.wheels.length !== 4) {
      this.faults.tyreWheels = layout.wheels.flatMap((w, i) => (w.outrigger ? [] : [i]));
      this.faults.wheelSides = layout.wheels.map((w) => ({ side: w.x >= 0 ? 1 : -1, front: !!w.front }));
    }
    this.carbIce = new CarbIcing(undefined, !engine.params.compressionIgnition && !engine.params.injected); // ice in the carb on a cold, damp day (carbIcing.js); a diesel or an injected engine has no carb
    this.doorEvents = []; // door and tailgate sounds (doorSounds.js), taken by takeDoorSounds()
    this.iceHits = []; // 'crack' / 'break' from wheels on puddle ice, taken by takeIceHits()
    this.grinds = 0; // gears or the range crunched since the sound last asked (takeGrinds)
    this.bleedParams = DEFAULT_BLEED_PARAMS; // a diesel run dry and bled at the lift pump (bleeding.js); the game swaps in this game's tuning
    this.waxParams = DEFAULT_DIESEL_WAX_PARAMS; // diesel waxing in a hard frost (dieselWax.js); the game swaps in this game's tuning
    this.iceCable = new FrozenCable(undefined, luck('frozenCable')); // a throttle cable frozen on a frosty morning (frozenCable.js); the game gives it this game's tuning and deals it
    this.brakes = new BrakeState(undefined, luck('brakes')); // wet and binding brakes (brakeState.js); the game gives it this game's tuning and deals the binding ones
    this.filter = new AirFilter(); // clogs with mud, puddles and dust; cleaned at the toolbox
    this.dust = 0; // 0..1 how much dust it is throwing up (fast over dry stubble)
    this.dustIn = 0; // 0..1 the thickest cloud of another quad's it is in (the game sets it)
    this.tripMiles = 0;
    this.usage = { hours: 0, odoMiles: 0 }; // what the hour meter and odometer show; the game sets the starting readings
    this.pod = null; // the accessory pod fitted to the bars, if any (see pods.js)
    scene.add(this.model);
    const part = (name: string) => this.model.getObjectByName(name);
    this.body = partOf(this.model, 'body'); // (the JavaScript threw on the first frame without it)
    this.chainDrive = part('chainDrive')?.userData.drive ?? null; // the chain and sprockets of a chain-driven model (detail/chainDrive.ts)
    this.bodyRoot = bodyRootOf(this.model);
    this.bodyRoot.position.y = this.groundOffset;
    this.handlebars = partOf(this.model, 'handlebars');
    this.handlebarsBase = this.handlebars.position.clone();
    this.fuelTap = part('fuelTap');
    this.bladeLever = part('bladeLever'); // the mower's blade engage lever, swung back while the blade is on
    this.bladeShown = 0;
    this.sedimentWater = part('sedimentWater'); // the water showing in the glass bowl under the tap (not on the diesels, which have no tap)
    this.chokeLever = part('chokeLever');
    this.kickFoot = part('kickFoot');
    this.kickOut = 0;
    this.stand = this.model.userData.stand ? new CentreStand() : null; // the old bike's (centreStand.ts)
    this.kickStart = part('kickStart'); // the old bike's pedal, its advance-retard lever's arm and the carb's tickler (ploverModel.js): posed from the engine's state
    this.advanceArm = part('advanceArm');
    this.tickler = part('tickler');
    this.tickleShown = 0; // how far the tickler's button is down, 0..1
    this.kickLocked = false; // the kickstart is seized (the old bike's barn job): a kick does nothing
    this.kickBack = 0; // seconds left of a kick-back for the game to react to (a girl says something); it counts down by itself
    this.driveRocker = part('driveSwitchRocker'); // the 2WD / 4WD rocker on the bars (the red and blue)
    this.diffLockButton = part('diffLockButton'); // the blue's diff lock button beside it
    this.riderHands = part('riderHands');
    this.cameraAnchor = part('cameraAnchor');
    this.pillionCameraAnchor = part('pillionCameraAnchor');
    this.benchCameras = { left: part('cameraLeft') ?? null, mid: part('cameraMid') ?? null }; // your eyes in the UTV's, Tor's and Crag's other seats
    // And in the 200TDi's back bench, which it alone has (its belts too).
    this.rearSeats = REAR_SEATS.filter((s) => part(`camera${s[0].toUpperCase()}${s.slice(1)}`));
    for (const s of this.rearSeats) this.benchCameras[s] = part(`camera${s[0].toUpperCase()}${s.slice(1)}`);
    if (this.belts && this.rearSeats.length) this.belts = new SeatBelts(undefined, [...BELT_SEATS, ...this.rearSeats]);
    this.seatTips = { left: 0, driver: 0 }; // the 200TDi's front backrests, tipped forward to let someone into the back (0..1)
    this.pillionAnchor = part('pillionAnchor') ?? null; // every spec's model has one
    this.rackAnchor = part('rackAnchor') ?? null; // only quads with a front rack
    this.mugAnchor = part('mugAnchor') ?? null; // the same quads' rear rack: where a girl leaves her tea (items/mug.ts)
    this.rackRider = null; // the girl sitting on the front rack, if any
    this.riderAnchor = part('riderAnchor');
    // Whoever sits on a smaller quad is still full size: undo the model's scale on the anchors people hang from.
    unscaleAnchors(this.model, scale);
    // Each seat rides on its own spring (seatRide.js): the anchor, and your eyes if you sit there, move with it.
    this.seatParams = { ...DEFAULT_SEAT_PARAMS };
    this.seatUp = new UpAccel();
    this.seatSlams = []; // { kind, strength, up } this step, for the girls sat there to react to
    this.seatRides = [];
    const seat = (kind: string, ...names: string[]) => {
      const objs = names.map(part).filter((o): o is THREE.Object3D => !!o).map((o) => ({ o, y: o.position.y, z: o.position.z }));
      if (objs.length) this.seatRides.push({ kind, spring: new SeatSpring(kind, this.seatParams), objs });
    };
    seat('pillion', 'pillionAnchor', 'pillionCameraAnchor');
    seat('rack', 'rackAnchor');
    seat('front', 'seatLeft', 'cameraLeft');
    seat('front', 'seatMid', 'cameraMid');
    for (const r of this.rearSeats) seat('rear', `seat${r[0].toUpperCase()}${r.slice(1)}`, `camera${r[0].toUpperCase()}${r.slice(1)}`);
    seat('bed', 'bedSeat');
    this.exhaustTip = part('exhaustTip');
    // A previous owner's bodges (bodges.js): only a four-wheeled quad with a front rack can have them; the game deals them to one.
    this.bodges = new Bodges();
    this.canBodge = look.fits.bodges;
    // Every model names each wheel and its turning part: the JavaScript threw here without the wheel, and on the first frame without the part.
    this.wheels = layout.wheels.map((w) => ({ ...w, topY: w.y ?? layout.topY, object: partOf(this.model, w.name), spin: partOf(partOf(this.model, w.name), 'spin') }));
    // Wheel centre heights in bodyRoot space, for posing the suspension arms.
    this.wheelHeights = this.wheels.map(() => 0);
    this.exhaustFlap = part('exhaustFlap') ?? null; // the tractor's upright exhaust has a flap that lifts with each beat
    this.towHitch = part('towHitch') ?? null; // a towing jaw at the back (the Tor's or Crag's), for the little trailer
    this.crankHole = part('crankHole') ?? null; // the starting handle's hole in the front bumper
    this.flap = 0; // how far it's lifted, 0..1

    this.proxy = look.proxy;

    const s = spawn;
    this.physics = new QuadPhysics(physics, RAPIER, params, {
      x: s.x,
      y: world.heightAt(s.x, s.z) - this.groundOffset * scale + 0.05 * scale - (layout.spawnSag ?? 0), // already sunk on its springs, if it has any to sink on
      z: s.z,
      yaw: s.yaw,
    }, scale, layout);
    this.lightTime = 0;
    this.seatFrost = 0; // 0 bare to 1 white over; the game sets it on a freezing day, and sitting on it clears it (seatFrost.js)
    this.dayFrost = null; // the day's frost now (Weather.frost, set by the game each frame): the seat's frosts or thaws towards it
    this.seatMaterial = this.model.userData.seatMaterial ?? null;
    this.seatBase = this.seatMaterial ? { color: this.seatMaterial.color.getHex(), roughness: this.seatMaterial.roughness } : null;
    this.shownFrost = 0;
    this.tyres = new TyreSet(); // pressures, brands and tread (tyres.js); the game deals this game's
    this.physics.tyres = this.tyres;
    this.riderLean = this.model.userData.riderLean ? new RiderLean(DEFAULT_RIDER_LEAN_PARAMS) : null; // the three-wheeler's rider leaning in (riderLean.js)
    this.bike = this.model.userData.bike ? new BikeLean(DEFAULT_BIKE_PARAMS) : null; // a two-wheeler's balance and lean (bikeLean.js)
    this.tyres.useLayout(layout.wheels);
    this.tyrePsi = tyrePsi; // every set dealt it is put on these (TyreSet.useStock)
    this.tyres.useStock(tyrePsi);
    this.physics.applyParams();
    // The tractor has a clutch pedal and a gearbox rather than a CVT; everything reads the same drivetrain fields.
    this.manual = !!gearbox; // a clutch and gearbox: the tractor and the manual quads
    this.tractor = tractor; // the tractor's own controls and body on top of that
    this.gearbox = gearbox;
    this.shifter = new AutoShifter(); // what the girls do with the clutch and lever when one of them drives
    this.declutched = false; // set when you double-declutch into a gear with no synchromesh; npc/watching.ts reads and clears it
    this.drivetrain = gearbox ? new ManualDrivetrain(params, gearbox, luck('gearbox')) : new Drivetrain(params); // (manual is just whether it has a gearbox)
    this.handSetting = gearbox?.handStart ?? 0; // the tractor's hand throttle, 0..1: it stays where it was put, even with nobody on it
    this.stickyParams = DEFAULT_STICKY_PARAMS; // the game swaps in this game's tuning
    this.sticky = null; // a StickyStarter if this vehicle has worn starter brushes (stickyStarter.js); the game deals it
    this.quirks = new QuirkSet([], undefined, luck('quirks')); // this game's oddities (quirks.js); the game gives it the ones it picked
    this.physics.tyreScale = (i) => this.bodges.tyreScale(i); // a bodged quad's odd tyre is smaller (bodges.js)
    this.sinceKeyOn = Infinity; // seconds since the key went on with power, for the dash's bulb check (Infinity: it was on before we looked)
    this.note = null; // something to tell whoever's at the controls, taken by the game (see takeNote)
    this.bog = new Bog(); // how far it's sunk into a bog (bog.js)
    this.pinned = null; // { pos, quat } while it is on the bale trailer's ramps or bed: the trailer holds its body there
    this.loadedOn = null; // the bale trailer carrying it, while it is
    this.towed = false; // on the end of the winch: brakes off
    this.engineLoad = new EngineLoad(params);
    this.cruise = new CruiseControl(params);
    this.creep = new Creep(DEFAULT_CREEP_PARAMS); // the tractor walking off by itself in first (creep.js)
    this.creeping = false;
    this.creepLimit = 0;
    this.creepStalled = false; // it has just stalled against something while creeping: the game reads this and clears it

    // Controls, set by the rider.
    this.rider = null;
    this.input = null;
    this.remoteInput = null; // set while someone on foot is looking at the bike
    this.helperStarter = false; // she's holding the starter button
    this.helperPull = false; // she's holding the pull-start cord (or the Tor's or Crag's starting handle)
    this.helperGrip = 'along'; // how she holds the starting handle: 'round' (it can kick back) or 'along'
    this.pullByHer = false;
    this.keyCheck = null; // asked before K switches it on: false when there is no key in it (workshop/keyBoard.ts, #210)
    this.lastLeft = null; // who last got off it and whether they set the parking brake: { who: 'you' | a girl's id, braked } (handbrake.js)
    this.pto = { throttle: 0, load: 0, governed: 0 }; // a hydraulic fitting at work (the tractor's log splitter): the throttle its governor holds and the load it puts on the engine, both 0..1; and the mower's blade, a load the governor answers without the revs sagging (#1400)
    this.parkBrake = false; // the parking brake: wheels locked, so the throttle only revs the engine (toggled with Space)
    this.startTrouble = 0; // how many goes the last start by a girl took (npc/keepAlive.ts reads it)
    this.helperThrottle = 0; // she's blipping the throttle (a quad's starting knack)
    this.tyreMud = []; // 0..1 per wheel, mud the tyre is carrying (world/roadMud.ts)
    this.churn = 0; // 0..1 the ground torn up under the wheels, whatever it is (a girl's doughnuts: npc/doughnuts.ts): it acts as mud
    this.wheelie = 0; // radians she wants the nose up, a girl showing off (npc/showOff.ts); wheelieShown eases towards it
    this.wheelieShown = 0;
    this.handThrottle = 0; // a girl on the back reaching round to open it over your hand (npc/throttleGrab.ts)
    this.pullHeld = 0; // seconds the cord's been held, until it's let go (the yank)
    this.blade = null; // the mower's blade (world/mowing.ts): the game gives the mower one and runs it
    this.bladeDrive = 1; // what the blade takes off the drive in long grass
    this.passenger = null; // you, riding on the back while she drives
    this.backRider = false; // a girl on the back (the game sets it each step), for the toppling weight
    this.driver = null; // someone else at the controls (her), see setDriver()
    this.throttle = 0;
    this.brake = 0;
    this.throttleKey = 0; // how far you've opened the throttle on the keyboard (pedalKeys.js)
    this.brakeKey = 0; // and squeezed the brake
    this.steer = 0;
    this.reverse = false;
    this.choke = 0;
    this.starter = false;
    this.displayChoke = 0;
    this.displayPark = 0; // the bar lever's squeeze, eased
    this.displayRpm = 0;
    // Set while it carries on with nobody on it: { steer, stuckTime }, see carryOn().
    this.ghost = null;

    this.prevPos = new THREE.Vector3();
    this.currPos = new THREE.Vector3();
    this.prevQuat = new THREE.Quaternion();
    this.currQuat = new THREE.Quaternion();
    this.recordTransform();
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
    this.model.position.copy(this.currPos);
    this.model.quaternion.copy(this.currQuat);
  }

  get hasRack(): boolean {
    return !!this.rackAnchor;
  }

  /** The UTV, Tor and Crag: you can ride in the bench's other seats while a girl drives. */
  get hasBench(): boolean {
    return !!this.benchCameras.left;
  }

  get hasPillion(): boolean {
    return !!this.pillionAnchor;
  }

  /**
   * Puts the wheels where they will stand settled on the springs, before the physics has posed them (`settledWheels`), and returns the model: for
   * the barn finds' tarps, which are shaped round them (#1618).
   */
  poseWheelsSettled(): THREE.Group {
    for (const p of settledWheels(this.layout, this.params, this.scale)) partOf(this.model, p.name).position.set(p.x, p.y, p.z);
    this.model.updateMatrixWorld(true);
    return this.model;
  }

  /** Gives it a previous owner's bodges (bodges.js): `kinds` from BODGE_KINDS, `tyre` the odd tyre's wheel. False if it can't have them. */
  giveBodges(kinds: readonly string[], tyre?: number): boolean {
    if (!this.canBodge) return false;
    this.bodges.set(kinds, tyre);
    this.physics.applyParams(); // the odd tyre's radius
    return true;
  }

  get forwardSpeed(): number {
    return this.physics.forwardSpeed;
  }

  get speed(): number {
    return this.physics.speed;
  }

  get position(): THREE.Vector3 {
    return this.model.position;
  }

  get velocity(): { x: number; y: number; z: number } {
    return this.physics.body.linvel();
  }

  get yaw(): number {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.model.quaternion);
    return Math.atan2(fwd.x, fwd.z);
  }

  /** Sine of the climb: how far its nose points up (negative downhill). */
  get climb(): number {
    return new THREE.Vector3(0, 0, 1).applyQuaternion(this.currQuat).y;
  }

  /** How steep, muddy and tarmacked it is under it now (the wheels' own last readings, 0..1 for the last two): strength.js and the girls' judging. */
  groundUnder(): { climb: number; mud: number; tarmac: number; speed: number } {
    // (These are the layout's wheels, which carry no readings, so mud and tarmac read 0: the readings are in physics.wheelInfo: #1971.)
    const w: readonly (LayoutWheel & { mud?: number; tarmac?: number })[] = this.physics.wheels;
    const mean = (k: 'mud' | 'tarmac') => w.reduce((s, x) => s + (x[k] || 0), 0) / w.length;
    return { climb: this.climb, mud: mean('mud'), tarmac: mean('tarmac'), speed: Math.abs(this.physics.forwardSpeed) };
  }

  /** True while all four wheels are off the ground. */
  get airborne(): boolean {
    return this.physics.airborne;
  }

  /** How upright it is: 1 level, 0 on its side. */
  get upY(): number {
    return new THREE.Vector3(0, 1, 0).applyQuaternion(this.currQuat).y;
  }

  /** True when the bike is on its side or roof. */
  get isTipped(): boolean {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.currQuat);
    return up.y < 0.45 || !!this.bike?.fallen; // a bike that has gone down may be lying at a lean it could otherwise ride at
  }

  /** Hard knocks while someone is at the controls: a hit on a post or a bad landing can bend a rod or a rim (crashDamage.js). */
  /** The shed's faults on the tyres and the sump (shedFaults.js): the air seeping out, the cold morning's ceiling, the odd tyre, the weeping gasket. */
  shedEffects(dt: number): void {
    if (this.tyres) applyTyreFaults(this.tyres, this.faults, dt);
    if (this.sump) this.sump.level = Math.max(0, this.sump.level - this.faults.gasketLoss(dt, this.engine.isRunning));
  }

  checkCrash(dt: number): void {
    const tipped = this.isTipped;
    const rolled = tipped && !this.wasTipped;
    this.wasTipped = tipped;
    if (!this.rider && !this.driver) return this.crashWatch.reset(); // parked: stopping it by hand isn't a crash
    const impact = this.crashWatch.update(dt, this.physics.body.linvel());
    if (impact) this.crash(impact);
    if (rolled) {
      // Which side went down: the way the world's down points in the quad's own frame.
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.currQuat.clone().invert());
      this.crash(rollImpact(this.speed, down.x, this.crashWatch.params));
    }
  }

  /**
   * The steps that make its parts that are wanted only later (what is under the seat, the Yak's bed bay, its tyres' next worn look, its plastics'
   * marks), hidden, behind a card (partsAhead.js, #1801). Asked again on each paused frame, so a tyre that wore to its next look in play has the one
   * after made at the next card; a step finds anything made already and skips it.
   */
  partsAheadSteps(): ReturnType<typeof partsAheadSteps> {
    this.tyreGeos ??= tyresOf(this.model); // the new ones, before any is swapped for a worn look (each keeps its looks in its userData)
    const t = this.tyres?.tread;
    const looks = t ? () => [...new Set([...nextLook(t.front ?? 1), ...nextLook(t.rear ?? 1)])] : undefined;
    return partsAheadSteps(this.model, { looks, plasticMarks: this.plasticMarks, bedBay: this.utv, tyres: this.tyreGeos });
  }

  /** Draws the cracked plastic and the cable ties on the model when they change (plasticMarks.js). */
  syncPlastics(): void {
    const f = this.faults;
    this.plasticMarks?.sync({ cracked: f.started.plastic ? f.plasticPiece : -1, tied: f.kept.tied });
  }

  /** An impact (from crashDamage.js, `dir` being the way it was shoved in the world) bends what it bends. Returns what it bent. */
  crash(impact: Impact): Damage[] {
    const local = new THREE.Vector3(impact.dir.x, 0, impact.dir.z).applyQuaternion(this.currQuat.clone().invert());
    const eligible = new Set(this.faults.tyreWheels);
    const wheels = this.wheels.flatMap((w, i) => (eligible.has(i) ? [{ x: w.x, z: w.z, front: !!(w.front ?? i < 2), index: i }] : []));
    const pieces = this.faults.plasticPieces.length && this.plasticMarks ? this.plasticMarks.pieces : this.faults.plasticPieces;
    const bent = damageFor(impact, wheels, { x: local.x, z: local.z }, this.crashWatch.params, this.faults.random, pieces);
    for (const b of bent) this.faults.damage(b.kind, b.level, b.wheel);
    this.lastCrash = { impact, bent };
    return bent;
  }

  /** For the panel: the obstacle dead ahead and the quad knocked straight back off it. */
  crashHeadOn(strength = 1): Damage[] {
    const front = this.wheels.filter((w, i) => w.front ?? i < 2);
    const rear = this.wheels.filter((w, i) => !(w.front ?? i < 2));
    const mean = (ws: QuadWheel[]) => ws.reduce((a, w) => a + w.z, 0) / Math.max(1, ws.length);
    const ahead = Math.sign(mean(front) - mean(rear)) || 1; // which way along the model's length is forward
    const dir = new THREE.Vector3(0, 0, -ahead).applyQuaternion(this.currQuat);
    return this.crash({ type: 'hit', strength, dir: { x: dir.x, z: dir.z } });
  }

  setRider(rider: QuadRider | null, input: QuadInput | null): void {
    this.rider = rider;
    this.input = input;
    // Every model has the rider's hands on its bars; the JavaScript threw here without them, as this does, naming them.
    if (!this.riderHands) throw new TypeError(`quad: ${this.label} has no riderHands`);
    this.riderHands.visible = !!rider;
    this.ghost = null;
    if (rider) this.stir(); // what far detail has merged of it is put back whole before its parts move (world/staticMerge.ts, #1402)
    if (!rider) {
      this.throttle = 0;
      this.starter = false;
    }
  }

  /**
   * Someone other than the player at the controls: an object whose `controls`
   * ({ throttle, brake, steer, starter, reverse }, throttle and brake 0..1,
   * steer -1..1 positive left) are read each physics step in place of the
   * rider's keys. The player getting on takes over from it. Pass null to clear.
   */
  setDriver(driver: QuadDriver | null): void {
    this.driver = driver;
    this.ghost = null;
    if (!driver) this.churn = 0;
    if (!driver && (this.tractor || this.landRover || this.car)) this.shifter = new AutoShifter(); // Jess's go leaves her clumsy shifter behind
    if (!driver && this.manual && !this.input) this.parkInNeutral(); // she leaves it in neutral when she gets off
    if (!driver && !this.input) {
      this.throttle = 0;
      this.starter = false;
      this.reverse = false;
    }
  }

  /** One step of her gear changing: where the lever goes and whether she has the clutch down. */
  shift(dt: number, throttle: number, brake: number, fwd: number): number {
    const d = this.manualBox();
    const gearbox = this.gearboxOf();
    // (a novice's also says how much of the throttle she keeps: NoviceShifter)
    const out: { gear: number; clutch: boolean; throttleScale?: number } = this.shifter.update(dt, {
      gear: d.gear, gears: gearbox.gears, topSpeed: (g) => d.topSpeed(g), speed: Math.abs(fwd), throttle, brake, reverse: !!this.driver?.controls.reverse,
    });
    this.clutchHeld = out.clutch;
    if (out.gear !== d.gear) {
      // Jess forces first and second without the speed matched, and grinds them (a gearbox with no synchromesh on those); Amy double-declutches.
      if (grindsGear(this.shifter, gearbox, out.gear, fwd, this.luck('grind'))) {
        // Only a novice's shifter counts them (npc/tractorGoFeature.ts reads it); a plain one's count was never a number to read.
        if (this.shifter instanceof NoviceShifter) this.shifter.crunches++;
        this.grinds++;
      }
      d.select(out.gear, true);
    }
    return throttle * (out.throttleScale ?? 1); // a novice sometimes comes off the throttle as the clutch bites
  }

  /**
   * The gearbox's lever and clutch, on a vehicle with one (`manual` is whether it has: the constructor makes the two together). Everything that
   * reads them is for a manual only; the JavaScript read them unguarded there, and this throws, naming it, where it would have read nothing.
   */
  manualBox(): ManualDrivetrain {
    const d = this.drivetrain;
    if (!(d instanceof ManualDrivetrain)) throw new TypeError(`quad: ${this.label} has no gearbox`);
    return d;
  }

  /** Its gearbox's numbers, on a manual (see manualBox). */
  gearboxOf(): GearboxParams {
    if (!this.gearbox) throw new TypeError(`quad: ${this.label} has no gearbox`);
    return this.gearbox;
  }

  /** Neutral, clutch up, with nothing left for the shifter to finish. */
  parkInNeutral(): void {
    this.manualBox().setGear(0);
    this.shifter.reset();
    this.clutchHeld = false;
  }

  /** True while it's driving itself after the rider jumped off. */
  get isGhostRiding(): boolean {
    return !!this.ghost;
  }

  /**
   * The rider has just jumped off at speed: hold the speed and steering it had,
   * as if the throttle and bars were stuck where they were. Physics does the
   * rest. Lets go when it tips, stalls or gets stuck. Call after setRider(null).
   * Returns whether it carried on.
   */
  carryOn(throttle = 0): boolean {
    if (this.rider || !this.engine.isRunning || this.isTipped) return false;
    const speed = Math.abs(this.forwardSpeed);
    if (speed < 0.5) return false;
    this.cruise.engage(speed, throttle);
    this.ghost = { steer: this.steer, stuckTime: 0 };
    return true;
  }

  /**
   * The rider got off a quad that wasn't going anywhere while they had the throttle open: it stays revving, as if the cable
   * stuck there. Call after setRider(null). Lets go when it stalls or tips, or you get back on. Returns whether it held.
   */
  holdRev(throttle: number): boolean {
    if (this.rider || !this.engine.isRunning || this.isTipped || throttle < this.params.revHoldMin) return false;
    this.ghost = { steer: this.steer, stuckTime: 0, hold: throttle };
    return true;
  }

  /** Lets go of the stuck throttle and bars; it coasts and parks like any riderless quad. */
  releaseGhost(): void {
    this.ghost = null;
    this.throttle = 0;
  }

  /** Cruise throttle for this step, or null once it's time to let go. */
  ghostThrottle(dt: number, fwd: number): number | null {
    const p = this.params;
    const g = this.ghost;
    if (this.isTipped || !this.engine.isRunning) return null;
    // Asked only while it carries on by itself; the JavaScript threw here without one, as this does, naming it.
    if (!g) throw new TypeError(`quad: ${this.label} is not carrying on by itself`);
    if (g.hold !== undefined) return g.hold; // revving on the spot: the throttle stays where it was left
    // Moving the other way to the way it was going (bounced off something) counts as stuck.
    const along = this.reverse ? -fwd : fwd;
    g.stuckTime = along < this.cruise.target * p.ghostStuckSpeed ? g.stuckTime + dt : 0;
    if (g.stuckTime > p.ghostStuckTime) return null;
    return this.cruise.update(dt, along, this.reverse ? p.reverseThrottle : 1);
  }

  /**
   * Lets someone standing next to the bike work the ignition, starter and choke
   * while looking at it. Pass null when they look away.
   */
  setRemote(input: QuadKeys | null): void {
    this.remoteInput = input;
  }

  /** Discrete inputs (key presses), handled once per frame, from the rider or someone beside the bike. */
  handleFrameInput(dt: number): void {
    const input: QuadKeys | null = this.input ?? this.remoteInput;
    if (!this.input) this.radioKeyState?.reset(); // a press left half done when you got out does nothing
    if (!input) return;
    if (this.input) this.input.takeWheelSteps(); // (the same one as `input`)
    // Switching on wants a key in it (workshop/keyBoard.ts sets `keyCheck` on the farm's vehicles, #210); switching off never does.
    if (input.wasPressed('KeyK') && (this.engine.ignitionOn || !this.keyCheck || this.keyCheck())) this.engine.toggleIgnition();
    if (this.engine.params.manualTiming) this.timingKeys(input, dt);
    if (this.engine.params.tickler && input.wasPressed('KeyY')) this.tickle();
    if (this.crank && !this.input && this.atCrank) {
      // The starting handle's grip: 1 thumb round it (the natural way, and the one that kicks back), 2 thumb alongside the fingers.
      if (input.wasPressed('Digit1')) this.crank.setGrip('round');
      if (input.wasPressed('Digit2')) this.crank.setGrip('along');
    }
    if (input.wasPressed('KeyF') && !this.fuel.params.noTap) {
      if (this.quirks.pressTap()) this.fuel.cycleTap();
      else this.say('The fuel tap is stiff: keep working it');
    }
    if ((this.drive || this.drivetrain.hasLow) && this.input) this.driveKeys(input);
    if (this.lights && this.input && input.wasPressed('KeyP')) this.lights.cycle();
    if (this.barLights && this.input && input.wasPressed('KeyP')) this.barLights.cycle();
    if (this.input && input.wasPressed('Digit9')) {
      // A bodged light bar's toggle is on 9 as well: it is the same kind of lamp, and a quad with both switches both.
      const spot = this.spotlamps.fitted ? this.spotlamps.toggle() : null;
      const bar = this.bodges.toggleBar();
      const onOff = (v: boolean) => (v ? 'on' : 'off');
      if (spot !== null && bar !== null) this.say(spot === bar ? `Spotlamps and light bar ${onOff(spot)}` : `Spotlamps ${onOff(spot)}, light bar ${onOff(bar)}`);
      else if (spot !== null) this.say(spot ? 'Spotlamps on' : 'Spotlamps off');
      else if (bar !== null) this.say(bar ? 'Light bar switched on' : 'Light bar switched off');
    }
    if (this.radio && this.input) this.radioKey(input, dt);
    if (this.signals && this.input) {
      if (input.wasPressed('Comma')) this.signals.press('left');
      if (input.wasPressed('Period')) this.signals.press('right');
      if (input.wasPressed('Equal')) this.signals.press('hazard');
    }
    if (this.wipers && this.input && input.wasPressed('KeyX')) this.wipers.step();
    if (this.manual) this.manualKeys(input);
    // An automatic's reverse is a button, pressed with the brake held (the two-strokes have none).
    if (this.input && !this.manual && !this.tractor && input.wasPressed('KeyB') && this.reverseCheck(input)) this.reverse = true;
    this.handOff = 1;
    if (!this.tractor && hasChoke(this.engine.params)) { // (an injected engine or a diesel has no choke: Jess's Griffin, your car)
      const reach = chokeReach(this.chokeStyle, Math.abs(this.forwardSpeed), !!this.input, this.controlsParams);
      const keys = [CHOKE_MORE_KEY, CHOKE_LESS_KEY];
      if (reach.ok) {
        if (keys.some((k) => input.isDown(k))) this.handOff = reach.steer; // a hand is off the bars while you reach for it
        this.chokeKey(dt, input, CHOKE_MORE_KEY, 1);
        this.chokeKey(dt, input, CHOKE_LESS_KEY, -1);
      } else if (keys.some((k) => input.wasPressed(k))) this.say(reach.why);
    }
    if (input.wasPressed('KeyT') && this.isTipped) this.rightItself();
  }

  /** The old bike's advance-retard lever on the left bar: [ eases it towards retarded, ] towards advanced (from the seat, or reaching over from beside it). */
  timingKeys(input: QuadKeys, dt: number): void {
    const e = this.engine;
    const rate = e.params.advanceRate ?? 0.6;
    if (input.isDown('BracketLeft')) e.advance = Math.max(0, e.advance - rate * dt);
    if (input.isDown('BracketRight')) e.advance = Math.min(1, e.advance + rate * dt);
  }

  /** A press on the carb's tickler (Y): the engine floods a little fuel in, and the button goes down. */
  tickle(): void {
    if (this.engine.tickle()) {
      this.tickleShown = 1;
      this.say(this.engine.tickled > this.engine.params.tickleFloodAbove ? 'That is a lot of petrol: it will be flooded' : 'Tickled');
    }
  }

  /** The gear lever, and the tractor's stop knob. */
  manualKeys(input: QuadKeys): void {
    if (this.tractor && input.wasPressed(STOP_KNOB_KEY)) {
      this.engine.stopKnob();
      this.stopPull = 1; // the knob comes out for a moment (poseTractorControls)
    }
    if (!this.input) return; // standing beside it you can reach the knob but not the lever
    for (const [code, gear] of Object.entries(GEAR_KEYS)) {
      if (!input.wasPressed(code)) continue;
      if (gear < 0) {
        const ok = this.reverseCheck(input);
        if (!ok) continue;
      }
      const ip = this.engine.params;
      const revs = THREE.MathUtils.clamp((this.engine.rpm - ip.idleRpmWarm) / (ip.maxRpm - ip.idleRpmWarm), 0, 1);
      const r = this.manualBox().select(gear, false, this.forwardSpeed, revs);
      const gearbox = this.gearboxOf();
      if (r === 'ok' && gear > 0 && gear <= (gearbox.crashGears ?? 0) && Math.abs(this.forwardSpeed) > (gearbox.crashSpeed ?? 1)) this.declutched = true; // a girl watching sees it
      if (r === 'crunch' || r === 'mismatch') this.grinds++;
      if (r === 'crunch') this.say('Crunch! No synchromesh on first or second: nearly stop, or double-declutch (neutral, clutch up, rev to match, clutch down)');
      else if (r === 'mismatch') this.say('Crunch! The revs do not match the road speed: blip the throttle in neutral to match them');
      else if (r === 'clutch') this.say('Clutch in (hold Shift) to change gear');
      else if (r === 'missed') this.say('Missed the gear: it is in neutral. Clutch down a moment longer');
    }
  }

  /** Whether this quad's reverse can be engaged right now by whoever is at it; says why not if it can't (controls.js). */
  reverseCheck(input: QuadKeys): boolean {
    const r = reverseAllowed(this.reverseStyle, { speed: Math.abs(this.forwardSpeed), steering: input.isDown('KeyA') || input.isDown('KeyD'), braking: input.isDown('KeyS') }, this.controlsParams);
    if (!r.ok) this.say(r.why);
    return r.ok;
  }

  /** A manual's starter interlock: in neutral or with the clutch down, never in gear with the pedal up. The girls just take it out of gear. */
  starterAllowed(): boolean {
    if (!this.manual || this.manualBox().mayCrank) return true;
    if (!this.input && !this.remoteInput) {
      this.manualBox().setGear(0);
      return true;
    }
    this.say('It is in gear: hold Shift for the clutch, or put it in neutral ([0]), to use the starter');
    return false;
  }

  /** G flips between 2WD and 4WD; U puts the diff lock in and out where there is one. A switch on the bars, so always in reach. It says
   * nothing: you look at the switch, or the pod if one's fitted. With low range and a 2WD / 4WD switch (the Tor, the Crag, the Bruin and
   * the Yak) G steps 2WD, 4WD, 4WD low; on the tractor and the Ursa, which have no 2WD / 4WD, it moves the range lever between high and low. */
  driveKeys(input: QuadKeys): void {
    const d = this.drive;
    const low = !!this.drivetrain.hasLow;
    if (input.wasPressed('KeyG')) {
      if (!d) {
        if (low) this.changeRange(this.drivetrain.range === 'low' ? 'high' : 'low');
      } else {
        const range = low ? this.drivetrain.range : 'high';
        const next = stepTransfer({ mode: d.mode, range, hasLow: low });
        if (next.range === range || this.changeRange(next.range)) d.mode = next.mode;
      }
    }
    if (d?.hasLock && input.wasPressed('KeyU')) d.toggleLock();
  }

  /**
   * Moves the range lever to 'high' or 'low'. On a manual it goes in stopped with the clutch down; on the move or with the clutch up it
   * crunches and stays, and says why. On an automatic (the Bruin, the Ursa, the Yak) it goes in stopped with the brake held; otherwise the
   * lever won't go, and it says why. Low puts the front axle in where there's a 2WD / 4WD switch. Returns whether it went in.
   */
  changeRange(range: string): boolean {
    const braking = this.brake > 0.1 || this.parkBrake || (!this.reverse && !!this.input?.isDown?.('KeyS')); // S held, the brake, or the parking brake on
    const d = this.drivetrain;
    // (a manual's lever takes no notice of the brake: it wants the clutch)
    const r = d instanceof ManualDrivetrain ? d.selectRange(range, this.forwardSpeed) : d.selectRange(range, this.forwardSpeed, braking);
    if (r === 'moving' || r === 'brake') {
      // In reverse S backs it up, so the brake to hold is the parking brake.
      const hold = this.reverse ? 'put the parking brake on ([Space])' : 'hold the brake ([S])';
      this.say(r === 'moving' ? `The range lever only moves stopped: stop, ${hold}, then [G]` : `${hold[0].toUpperCase()}${hold.slice(1)} to move the range lever`);
      return false;
    }
    if (r === 'crunch') {
      this.grinds++;
      // Only a manual's lever crunches, and every manual has its gearbox. (Read here, not through gearboxOf: tests run this on a stand-in.)
      const box = this.gearbox;
      if (!box) throw new TypeError(`quad: ${this.label} crunched its range with no gearbox`);
      this.say(Math.abs(this.forwardSpeed) > box.rangeSpeed ? 'Crunch! The range only changes stopped: stop, clutch down (Shift), then [G]' : 'Crunch! Clutch down (hold Shift) to change the range');
      return false;
    }
    if (r === 'ok' && range === 'low') this.drive?.engage4wd();
    return r === 'ok';
  }

  /**
   * The radio key. Shift+I is louder and Alt+I quieter. Plain I switches the radio on; with it on, a short press changes station and
   * holding it switches it off (RadioKey). It needs the key on, and says so when it hasn't it.
   */
  radioKey(input: QuadKeys, dt: number): void {
    const r = this.radio;
    // Worked only on a vehicle with a radio; the JavaScript threw below without one, as this does, naming it.
    if (!r) throw new TypeError(`quad: ${this.label} has no radio`);
    const key = (this.radioKeyState ??= new RadioKey());
    const pressed = input.wasPressed('KeyI');
    const shift = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const alt = input.isDown('AltLeft') || input.isDown('AltRight');
    if (pressed && (shift || alt)) {
      key.reset();
      if (shift) r.louder();
      else r.quieter();
    } else {
      const did = key.update(dt, pressed, input.isDown('KeyI'), r.on, r.P.holdSeconds);
      if (did === 'on') r.set(true);
      else if (did === 'off') r.set(false);
      else if (did === 'station') r.nextStation();
      if (!did) return;
    }
    if (r.on && !this.engine.hasPower) this.say('The radio needs the key on');
    else this.say(r.on ? `${stationById(r.station).name}, ${Math.round(r.volume * 100)}%` : 'Radio off');
  }

  /** Tells whoever's at the controls something, for a moment; the game shows it (takeNote). */
  say(text: string | undefined): void {
    if (this.note?.text === text) return; // still showing it
    this.note = { text, left: NOTE_SECONDS };
  }

  /** The current note if it's new since last asked, else null. */
  takeNote(): string | null | undefined {
    const n = this.note;
    if (!n || n.shown) return null;
    n.shown = true;
    return n.text;
  }

  /** One choke step per press, repeating while the key is held. */
  chokeKey(dt: number, input: QuadKeys, code: string, direction: number): void {
    const timers = (this.chokeTimers ??= {});
    let step = false;
    if (input.wasPressed(code)) {
      step = true;
      timers[code] = CHOKE_REPEAT_DELAY;
    } else if (input.isDown(code)) {
      timers[code] -= dt;
      if (timers[code] <= 0) {
        step = true;
        timers[code] += CHOKE_REPEAT_INTERVAL;
      }
    }
    if (step) {
      this.choke = Math.round(THREE.MathUtils.clamp(this.choke + direction * CHOKE_STEP, 0, 1) * 10) / 10;
    }
  }

  /** Your throttle from the keys (`target`: 1, or the automatics' gentler reverse), opened gradually while held (pedalKeys.js). */
  squeezeThrottle(target: number, dt: number): number {
    // On a trigger the pedal is where your finger is, so there is no squeezing it in over a second.
    const pedal = this.reverse ? 'KeyS' : 'KeyW';
    if (this.input?.fromPad?.(pedal)) this.throttleKey = this.input.amount(pedal);
    else this.throttleKey = stepPedalKey(this.throttleKey, target > 0, dt, DEFAULT_THROTTLE_KEY_PARAMS);
    return target * this.throttleKey;
  }

  fixedUpdate(dt: number): void {
    // On the bale trailer's ramps or bed: its body is held where the trailer puts it (vehicle/hayTrailer.ts), nothing else about it runs.
    if (this.pinned) {
      this.physics.pin(this.pinned.pos, this.pinned.quat);
      return;
    }
    const p = this.params;
    const fwd = this.forwardSpeed;
    let throttleInput = 0;
    let brakeInput = 0;
    let steerInput = 0;

    if (this.tractor && this.input) {
      // The tractor: foot throttle and brake, a hand throttle that stays put, a clutch pedal and a gear lever.
      const input = this.input;
      steerInput = input.steerAxis();
      // In reverse gear S is the throttle (backwards) and W the brake, as on every other vehicle.
      [throttleInput, brakeInput] = pedals(input.isDown('KeyW'), input.isDown('KeyS'), this.reverse);
      throttleInput = this.squeezeThrottle(throttleInput, dt);
      this.clutchHeld = CLUTCH_KEYS.some((k) => input.isDown(k));
      this.handSetting = stepHand(this.handSetting, input.isDown(HAND_THROTTLE_UP_KEY), input.isDown(HAND_THROTTLE_DOWN_KEY), dt);
      this.starter = input.isDown('KeyR') && this.starterAllowed();
    } else if (this.input) {
      const input = this.input;
      const w = input.isDown('KeyW');
      const s = input.isDown('KeyS');
      steerInput = input.steerAxis();
      this.starter = input.isDown('KeyR') && this.starterAllowed();
      if (this.manual) this.clutchHeld = CLUTCH_KEYS.some((k) => input.isDown(k));
      if (this.handLever) {
        this.handSetting = stepHand(this.handSetting, input.isDown(HAND_KNOB_OUT_KEY), input.isDown(HAND_KNOB_IN_KEY), dt);
      }

      if (this.manual) {
        // The lever decides which way it goes. In reverse gear S is the throttle (backwards) and W the brake, as on the automatics.
        [throttleInput, brakeInput] = pedals(w, s, this.reverse);
      } else {
        if (w) {
          if (this.reverse && fwd < -0.3) brakeInput = 1;
          else {
            this.reverse = false;
            throttleInput = 1;
          }
        }
        if (s) {
          // With the reverse button pressed (handleFrameInput) S backs it up; otherwise S is only the brake.
          if (this.reverse) throttleInput = p.reverseThrottle;
          else brakeInput = 1;
        }
      }
      throttleInput = this.squeezeThrottle(throttleInput, dt);
      if (!this.reverse && !brakeInput) throttleInput = Math.max(throttleInput, this.handThrottle);
    } else {
      // Someone beside the bike can still hold the starter.
      this.starter = ((!!this.remoteInput && this.remoteInput.isDown('KeyR')) || this.helperStarter) && this.starterAllowed();
      this.clutchHeld = false;
      // And the hand throttle can be raised and lowered from the ground beside it, with the keys it has on the seat.
      const beside = this.remoteInput;
      if (beside && !this.driver && this.tractor) this.handSetting = stepHand(this.handSetting, beside.isDown(HAND_THROTTLE_UP_KEY), beside.isDown(HAND_THROTTLE_DOWN_KEY), dt);
      else if (beside && !this.driver && this.handLever) this.handSetting = stepHand(this.handSetting, beside.isDown(HAND_KNOB_OUT_KEY), beside.isDown(HAND_KNOB_IN_KEY), dt);
      throttleInput = this.helperThrottle;
      if (this.driver) {
        const c = this.driver.controls;
        if (!!c.reverse !== this.reverse && Math.abs(fwd) < 0.3) this.reverse = !!c.reverse;
        throttleInput = c.throttle;
        brakeInput = c.brake;
        steerInput = c.steer;
        this.starter ||= !!c.starter;
      } else if (this.ghost) {
        const cruise = this.ghostThrottle(dt, fwd);
        if (cruise === null) this.releaseGhost();
        else throttleInput = cruise;
      }
      // A girl driving a manual works the clutch and lever herself. A runaway keeps whatever gear it was left in.
      if (this.driver && this.manual) throttleInput = this.shift(dt, throttleInput, brakeInput, fwd);
    }
    // On the keyboard the brake squeezes in while the key is held rather than snatching full on (pedalKeys.js), as the throttle does.
    const brakePedal = this.reverse ? 'KeyW' : 'KeyS';
    if (this.input?.fromPad?.(brakePedal)) this.brakeKey = brakeInput > 0 ? this.input.amount(brakePedal) : 0;
    else this.brakeKey = this.input ? stepPedalKey(this.brakeKey, brakeInput > 0, dt, DEFAULT_BRAKE_KEY_PARAMS) : 0;
    if (this.input) brakeInput = this.brakeKey;
    else this.throttleKey = 0;

    // The hand throttle holds the engine up wherever it was left, ridden or not.
    if (this.tractor || this.handLever) throttleInput = Math.max(throttleInput, this.handSetting);

    // Left in first with the hand throttle open and nobody on it, the tractor walks off by itself; against a hedge it stalls.
    if (this.tractor) {
      const c = this.creep.update(dt, {
        allowed: mayCreep({ attended: !!(this.input || this.driver), running: this.engine.isRunning, gear: this.manualBox().gear, hand: this.handSetting, parkBrake: this.parkBrake, tipped: this.isTipped, towed: this.towed }),
        hand: this.handSetting,
        speed: fwd,
      });
      this.creeping = c.creeping;
      this.creepLimit = c.limit;
      if (c.stall && this.engine.stopKnob()) this.creepStalled = true;
    }

    // The recoil pull-start (the two-strokes): hold O to draw the cord, let go to yank. The Tor's or Crag's starting handle works the same
    // way, but only from the front of it, and not while you're nursing your hand.
    // A girl swinging it (helperPull) holds it her own way (helperGrip): Jess wraps her thumb round it, Amy never does.
    const byYou = !!this.remoteInput && this.atCrank && this.crank?.ready && this.remoteInput.isDown('KeyP');
    const byHer = this.helperPull && this.crank?.ready;
    const pullDown = this.crank
      ? byYou || byHer // the Tor's starting handle, from the front on foot (its lights are on P too, but only from the seat)
      : this.lights
      ? false // P is the UTV's and the 200TDi's light switch
      : this.input ? this.input.isDown(PULL_KEY) : (!!this.remoteInput && this.remoteInput.isDown(PULL_KEY)) || this.helperPull;
    if (pullDown) {
      this.pullHeld += dt;
      this.pullByHer = !!this.crank && !byYou;
    } else if (this.pullHeld > 0) {
      const locked = this.kickLocked;
      const swung = locked ? null : this.engine.pull(this.pullHeld);
      this.pullHeld = 0;
      if (locked) this.say('The kickstart is seized solid: free it at the bench first');
      else if (this.engine.params.kickStart && swung === 0 && this.engine.kicked > 0) {
        this.kickBack = this.engine.kicked; // it fired against the piston and the pedal came back at your foot
        this.say('Ow! It kicked back: the lever is too far advanced. Retard it with [ and try again');
      }
      if (swung !== null && this.crank?.swing(this.pullByHer ? this.helperGrip : undefined) === 'kick') {
        // Thumb round the handle: it caught a compression and spun back. No turn, and a sore hand.
        this.engine.pullLeft = 0;
        if (!this.pullByHer) this.kicked = true; // hers is the girl's own business (crankAttempt.js)
        if (!this.pullByHer) this.say('Ow! It kicked back. Thumb alongside your fingers, not round the handle ([2])');
      }
    }
    this.crank?.update(dt);

    // Faults that develop: a sticking cable holds the throttle open, a flat tyre pulls the bars over.
    const up = this.physics.body.linvel().y;
    const jolt = dt > 0 ? Math.abs(up - this.lastUp) / dt : 0;
    this.lastUp = up;
    const slipNow = this.manual && this.faults.hasClutch ? clutchSlipping(this.manualBox(), { running: this.engine.isRunning, throttle: throttleInput, slope: this.climb, speed: fwd }, this.faults.params) : 0;
    this.faults.update(dt, { running: this.engine.isRunning, speed: Math.abs(fwd), throttle: throttleInput, jolt, clutchSlip: slipNow, punctureFactor: this.tyres.punctureFactor, temperature: this.world.weather?.temperature ?? 12 });
    this.shedEffects(dt);
    this.clutchSlip = this.manual && this.manualBox().gear !== 0 ? clutchSlipUnderPower(this.faults.clutchWear, this.drivetrain.clutch > 0.5 ? this.throttle : 0, this.faults.params) : 0;
    this.checkCrash(dt);
    this.dust = this.world.dustParams ? dustLevel(this.world.dustParams, this.world.stubbleAt?.(this.position.x, this.position.z) ?? 0, this.world.wet ?? 0, fwd) : 0;
    this.filter.update(dt, { running: this.engine.isRunning, speed: fwd, dust: Math.max(this.dust, this.dustIn) * (this.world.dustParams?.filterBoost ?? 1), mud: Math.max(...this.physics.wheelInfo.map((w) => w.mud ?? 0)), puddle: Math.max(...this.physics.wheelInfo.map((w) => w.puddle ?? 0)) });
    // She has the sense to switch off a quad whose throttle has stuck open.
    if (this.driver && ((this.faults.stuck && this.faults.heldThrottle > 0.3) || (this.iceCable.mode === 'open' && this.iceCable.frozen && this.iceCable.held > 0.3)) && this.engine.isRunning) this.engine.setIgnition(false);
    this.throttle = this.iceCable.throttle(this.faults.stickThrottle(dt, throttleInput, this.engine.isRunning), this.engine.isRunning);
    this.brake = brakeInput;

    if (this.ghost) {
      // The bars stay where they were left.
      this.steer = this.ghost.steer;
    } else {
      // Steering lock reduces with speed.
      // Someone sat on the front rack makes the bars a little heavier.
      const rackLoad = this.rackRider ? 1 - p.rackSteerLoss : 1;
      const fx = this.drive ? this.driveEffects : null;
      const maxSteer = (((p.maxSteerDeg * Math.PI) / 180) * rackLoad * (fx?.steerScale ?? 1)) / (1 + p.steerSpeedReduction * Math.abs(fwd));
      this.steer += (steerInput * this.handOff * maxSteer - this.steer) * Math.min(1, p.steerRate * (fx?.steerRate ?? 1) * dt);
    }

    const e = this.engine;
    this.drivetrain.update({
      dt,
      clutchHeld: this.clutchHeld,
      rpm: e.rpm,
      power: e.power,
      running: e.isRunning,
      throttle: this.throttle,
      brake: this.brake,
      forwardSpeed: fwd,
      slope: this.climb,
      speedLimit: this.creeping ? this.creepLimit : Infinity,
      reverse: this.reverse,
      maxRpm: e.params.maxRpm,
      lugDrop: e.isRunning ? Math.max(0, e.freeTargetRpm - e.targetRpm) : 0,
    });
    if (this.manual) this.reverse = this.manualBox().gear < 0; // the lever decides, not S held at a stop
    if (this.manual && this.manualBox().takeEvent() === 'jumped') this.say('It jumped out of gear');
    const d = this.drivetrain;
    this.engineLoad.update(dt, {
      throttle: this.throttle,
      brake: this.brake,
      forwardSpeed: fwd,
      reverse: this.reverse,
      driveForce: d.driveForce * this.bladeDrive, // what the blade takes off the drive is its own load (governed), not a hill the engine sees
      available: d.available,
      clutch: d.clutch,
      coupled: d.coupled,
      mass: p.mass + this.rackLoad.kg,
      wheels: this.physics.wheelLoads(),
      grip: this.physics.traction.putDown, // wheelspin from last step
      ratio: this.manual ? 1 : d.rangeFactor, // an automatic in low range revs as if going faster
    });

    // In a bog it sinks, faster with the wheels spinning, and the mud holds it.
    const at = this.physics.body.translation();
    const lin = this.physics.body.linvel();
    // A wet day makes the bogs worse.
    const wet = this.world.wet ?? 0;
    const inBog = Math.min(1, (this.world.bogAt?.(at.x, at.z) ?? 0) * (0.85 + 0.3 * wet));
    const groundSpeed = Math.hypot(lin.x, lin.z);
    // Held by the mud with the power on, the wheels churn round without it going anywhere.
    const churn = inBog > 0.1 && Math.abs(d.driveForce) > 300 && groundSpeed < 1 ? (Math.abs(d.driveForce) / p.maxDriveForce) * 6 * (1 - groundSpeed) : 0;
    this.physics.bogSpin += (churn - this.physics.bogSpin) * Math.min(1, dt * 4);
    this.bog.update(dt, { bog: inBog, spin: this.physics.spinSlip, speed: groundSpeed, drive: d.driveForce });
    const hold = this.bog.holdForce(p.mass);

    this.brakes.update(dt, { puddle: Math.max(0, ...this.physics.wheelInfo.map((w) => w.puddle ?? 0)), speed: fwd, pressure: this.brake });
    let brake = this.brake * p.maxBrake * this.tow.brakeFactor * this.rackLoad.brakeFactor * this.brakes.grip * this.faults.brakeFactor; // wet brakes barely bite until they dry
    // Someone at the controls with nothing pressed and stopped: it holds itself, unless it's an automatic on a steep slope, which rolls back.
    // With nobody on it (and not carrying on by itself) it only holds if the parking brake was set, or it rolls off down a slope; the tractor
    // still holds itself. Not while it's being winched (vehicle/handbrake.ts).
    const attended = !!(this.input || this.ghost || this.driver || this.creeping);
    const idle = holdsItself({ towed: this.towed, attended, throttle: throttleInput, speed: fwd, parkBrake: this.parkBrake, tractor: this.tractor, manual: this.manual, climb: this.climb }, p.selfHoldSlope);
    if (this.driver) this.parkBrake = false; // she takes it off before she sets off
    if (idle) brake = Math.max(brake, p.parkingBrake);
    if (this.parkBrake && (this.input || this.ghost)) brake = p.maxBrake; // a stuck throttle with nobody on it doesn't undo it
    // Stubble and tarmac roll easier than grass (world/surfaces.ts), judged where the quad is.
    const feel = this.world.surfaceFeelAt?.(this.position.x, this.position.z) ?? { roll: 1 };
    this.physics.setGroundDrag(feel.roll);
    const rolling = p.rollingResistance * this.tyres.rollingFactor * feel.roll; // harder tyres roll easier
    brake = Math.max(brake, rolling);
    // Wheel brakes alone let a parked quad creep down a slope, so a stationary one is held.
    this.physics.setParked((idle && throttleInput === 0 && Math.abs(fwd) < 0.3) || (this.parkBrake && Math.abs(fwd) < 0.3));

    // Rapier's raycast wheels ignore the brake on a wheel with any engine force
    // (even engine braking on the overrun), so braking drops the drive. The bog's
    // hold takes its share of the drive first.
    const drive = brake > rolling ? 0 : this.drivetrain.driveForce;
    if (this.drive) {
      this.driveEffects = driveEffects(this.drive.mode, this.driveParams);
      this.physics.frontDriven = this.driveEffects.frontDriven;
      this.physics.traction.gripScale = this.driveEffects.gripScale;
    }
    this.physics.hold = hold + this.bog.dragForce(inBog, p.mass, groundSpeed) + this.brakes.drag * p.mass; // a binding brake drags
    let wheelSteer = this.steer + this.faults.steerPull + this.faults.rodPull + this.tyres.steerPull + this.quirks.brakePull(this.brake) + this.bodges.tyrePull(this.forwardSpeed ?? 0);
    if (this.bike) wheelSteer = this.balanceBike(dt, wheelSteer);
    // Its hidden strength (strength.js): a little more drive uphill or on tarmac, a little more grip in mud or on tarmac.
    const sf = this.strengthSpec ? strengthEffects(this.strengthSpec, this.groundUnder()) : null;
    this.physics.strengthGrip = this.strengthSpec ? { mud: bonusFor(this.strengthSpec, 'mud'), tarmac: bonusFor(this.strengthSpec, 'tarmac') } : null;
    // What the world has of these, read as the step starts (the physics asks them within it), and called on the world as before.
    const ice = this.world.ice;
    const surfaceFeel = this.world.surfaceFeelAt;
    const tarmacAt = this.world.tarmacAt;
    this.physics.applyControls({
      driveForce: (sf?.drive ?? 1) * Math.sign(drive) * (this.towJam && drive < 0 ? 0 : 1) * Math.max(0, Math.abs(drive) * this.faults.driveFactor * this.bodges.driveFactor * (1 - this.faults.params.clutchDriveLoss * this.clutchSlip) * this.tyres.driveFactor * this.tow.driveFactor * this.bladeDrive * this.rackLoad.driveFactor * (this.drive ? this.driveEffects.driveScale : 1) - hold),
      brake,
      steer: wheelSteer,
      mudAt: (x, z) => Math.max(this.world.mudAt(x, z), this.churn),
      puddleAt: (x, z) => this.world.puddleAt?.(x, z) ?? 0,
      iceAt: ice ? (x, z) => ice.coverAt(x, z) : undefined, // the puddles', the ponds' and the rivers' edges' (world/pondIce.ts)
      iceGrip: this.world.ice?.params.gripSlip,
      bogAt: (x, z) => this.world.bogAt?.(x, z) ?? 0,
      feelAt: surfaceFeel ? (x, z, i) => surfaceFeel.call(this.world, x, z, this.snowChains.share(i)) : undefined, // a chained wheel grips in snow
      tarmacAt: tarmacAt ? (x, z) => tarmacAt.call(this.world, x, z) : undefined,
      wet,
      dt,
    });
    // Wheels on ice load it until it cracks and breaks (world/puddleIce.ts, pondIce.js); the ride sounds take what happened.
    if (this.world.ice) {
      for (const w of this.physics.wheelInfo) {
        if (w.ice <= 0.2) continue;
        const hit = this.world.ice.load(w.point.x, w.point.z, w.load, groundSpeed, dt);
        if (hit && this.iceHits.length < 8) this.iceHits.push(hit);
      }
    }
    // Mud on the tyres: picked up on the track and in bogs, wiped off on grass, left on the road (world/roadMud.ts).
    if (this.world.roadMud) {
      const wheels = this.physics.wheelInfo;
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i];
        if (w.contact) this.tyreMud[i] = this.world.roadMud.roll(this.tyreMud[i] ?? 0, w.point.x, w.point.z, groundSpeed * dt, Math.max(w.mud, w.puddle * 0.7));
      }
    }
    // Every wheel on the move wears the ground under it, more with wheelspin, more in the wet (world/groundWear.js).
    if (this.world.wear && groundSpeed + this.physics.spinSlip > 0.3) {
      const weight = Math.min(2, Math.max(0.6, p.mass / 300));
      for (const w of this.physics.wheelInfo) {
        if (w.contact) this.world.wear.trample(w.point.x, w.point.z, groundSpeed * dt, { spin: w.driven ? this.physics.spinSlip : 0, wet, dt, weight });
      }
    }
    // Every wheel on the move presses the long grass of the hay patch flat, and it springs back (world/grassTracks.js).
    if (this.world.grassTracks && groundSpeed > 0.3) {
      for (const w of this.physics.wheelInfo) {
        if (w.contact) this.world.grassTracks.press(w.point.x, w.point.z, groundSpeed);
      }
    }
    // Tread wears with every metre rolled, faster on tarmac and under wheelspin, slower in mud (tyres.js).
    if (!this.pinned && (groundSpeed > 0.2 || this.physics.spinSlip > 0.05)) {
      const wheels = this.physics.wheelInfo;
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i];
        if (!w.contact) continue;
        // A chain on it wears off the snow, and wears the tyre under it faster (snowChains.js).
        this.tyres.wearWheel(i, {
          metres: this.snowChains.tyreMetres(i, groundSpeed * dt, this.world.weather?.cover ?? 0),
          tarmac: this.world.roadMud?.tarmacAt(w.point.x, w.point.z) ?? 0,
          mud: Math.max(w.mud ?? 0, w.puddle ?? 0),
          spin: this.physics.spinSlip,
          seconds: dt,
          driven: !!w.driven,
        });
      }
    }
    // Someone on foot shoving it along its length (the game sets pushDir while they hold the key); not with the parking brake on.
    this.pushLeft = Math.max(0, this.pushLeft - dt);
    if (this.pushDir && !this.input && !this.driver && !this.parkBrake && !this.isTipped && !this.towed) {
      this.pushLeft = 1;
      this.physics.setParked(false);
      this.physics.pushAlong(this.pushDir * this.controlsParams.pushSpeed, dt);
    } else if (this.pushDir && this.driver?.stranded && !this.parkBrake && !this.isTipped && !this.towed) {
      // A girl stuck in a bog, working the throttle while you shove (npc/stranded.ts): it loosens in the mud, and moves off once it is free.
      this.pushLeft = 1;
      this.bog.shove(dt);
      if (!this.bog.stuck) this.physics.pushAlong(this.pushDir * this.controlsParams.pushSpeed, dt);
    }
    // Whoever's aboard, sat up on it, leans it further over on a slope (vehicle/topple.ts).
    const load = toppleLoad(p, { front: !!(this.rider || this.driver), back: !!(this.passenger || this.backRider) });
    if (load > 0) this.physics.topple(load, dt);
    if (this.bike) this.physics.rollTorque(this.bike.out.rollTorque, dt);
    if (this.riderLean) {
      const bars = Math.max(-1, Math.min(1, this.steer / ((p.maxSteerDeg * Math.PI) / 180)));
      this.physics.rollTorque(this.riderLean.update(dt, { bars, speed: this.physics.forwardSpeed, aboard: !!(this.rider || this.driver), girl: !!this.driver }), dt);
    }
    this.physics.update(dt);
  }

  /**
   * A two-wheeler's balance for this step (bikeLean.js): returns the front wheel's angle and sets the tyres' grip; the roll torque it asks
   * for is applied just before the physics steps. Only you can come off it: a girl riding asks for a gentle lean and one with nobody on
   * it holds itself up.
   */
  balanceBike(dt: number, barAngle: number): number {
    const p = this.params;
    const { lean, rate } = this.physics.lean();
    const live = this.physics.wheelInfo.filter((w) => w.contact);
    const grip = live.length ? live.reduce((a, w) => a + w.grip, 0) / live.length / p.grassFrictionSlip : 1;
    const bike = this.bike;
    // Balanced only on a two-wheeler; the JavaScript threw here without one, as this does, naming it.
    if (!bike) throw new TypeError(`quad: ${this.label} is not a two-wheeler`);
    const wasFallen = bike.fallen;
    const out = bike.update(dt, {
      lean,
      leanRate: rate,
      speed: this.physics.forwardSpeed,
      bars: Math.max(-1, Math.min(1, this.steer / ((p.maxSteerDeg * Math.PI) / 180))),
      barAngle,
      throttle: this.throttle,
      brake: this.brake,
      grip,
      safe: !this.input,
      gentle: !!this.driver,
      pillion: !!(this.passenger || this.backRider),
    });
    this.physics.gripMul = this.physics.wheels.map((w) => (w.front ? out.frontGrip : out.rearGrip));
    if (!wasFallen && bike.fallen) this.engine.setIgnition(false); // it stalls, or you kill it, on the way down
    return out.steer;
  }

  /** A two-wheeler goes over on its side now, whoever is on it, and the engine dies (a girl who has lost it, motoGo.js). */
  fallOver(side: number): void {
    if (!this.bike || this.bike.fallen) return;
    this.bike.forceFall(side);
    this.engine.setIgnition(false);
  }

  /** Record the chassis transform after the physics step, for interpolation. */
  recordTransform(): void {
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
    const t = this.physics.body.translation();
    const r = this.physics.body.rotation();
    this.currPos.set(t.x, t.y, t.z);
    this.currQuat.set(r.x, r.y, r.z, r.w).normalize(); // a drifted length would stretch whatever is attached to the model
  }

  /** Burns fuel for this frame and refills the float bowl from the tank. */
  updateFuel(dt: number): void {
    const e = this.engine;
    const w = this.world;
    const ip = e.params;
    this.carbIce.update(dt, {
      running: e.isRunning,
      throttle: this.throttle,
      revs: Math.max(0, (e.rpm - ip.idleRpmWarm) / (ip.maxRpm - ip.idleRpmWarm)),
      temperature: w.temperature ?? 12,
      damp: Math.max(w.weather?.rain ?? 0, 0.8 * (w.weather?.wet ?? 0)),
      engineTemp: e.temperature,
    });
    if (ip.compressionIgnition) {
      this.fuel.wax = stepWax(this.fuel.wax, dt, {
        temperature: w.temperature ?? 12,
        running: e.isRunning,
        engineTemp: e.temperature,
        covered: !!w.covered?.(this.position.x, this.position.z),
        sun: w.warmth ?? 0,
        antiGel: this.fuel.antiGel,
      }, this.waxParams);
      if (runsDry(this.fuel.bowlLevel, e.isRunning || this.starter, this.bleedParams)) this.fuel.airLock = 1;
    }
    this.fuel.update(dt, { rpm: e.rpm, throttle: e.throttle, choke: e.choke, running: e.isRunning, climb: this.climb });
    this.sump?.step(dt, { running: e.isRunning, work: e.lubeWork });
    this.sumpClock += dt;
  }

  /** The toolbox drain after red diesel: tank and carb emptied, the engine's soak cleared. Returns the litres lost. */
  /** Whether this one has a fuel line that can fill with air: a diesel does. */
  get canAirLock(): boolean {
    return !!this.engine.params.compressionIgnition;
  }

  /**
   * Works the lift pump's priming lever for dt seconds. It needs fuel in the tank to push; returns false (and does nothing) if there is none.
   * At the end of a full bleed a little fuel is in the bowl again.
   */
  bleed(dt: number): boolean {
    if (!this.canAirLock || this.fuel.airLock <= 0) return true;
    if (this.fuel.litres <= 0) return false;
    const before = this.fuel.airLock;
    this.fuel.airLock = stepBleed(before, dt, { pumping: true }, this.bleedParams);
    if (before > 0 && this.fuel.airLock <= 0) this.fuel.bowl = Math.max(this.fuel.bowl, this.fuel.params.bowlCapacity);
    return true;
  }

  drainFuel(): number {
    this.engine.dieselSoak = 0;
    return this.fuel.drain();
  }

  /** Doors and tailgates that opened, shut or slammed since last asked, for the sound (doorSounds.js; `heavy` for a Tor's or Crag's). */
  takeDoorSounds(): (DoorEvent & { heavy: boolean })[] {
    return this.doorEvents.splice(0);
  }

  /** How many times a gear or the range has crunched since last asked, for the grind sound. */
  takeGrinds(): number {
    const n = this.grinds;
    this.grinds = 0;
    return n;
  }

  /** What the wheels did to puddle ice since last asked: 'crack' and 'break', for the sound. */
  takeIceHits(): string[] {
    return this.iceHits.splice(0);
  }

  /** Water going up the intake, per second: the deepest puddle under a wheel, ploughed through fast. */
  waterGulp(): number {
    let puddle = 0;
    let boost = 1;
    let deep = 0;
    for (const w of this.physics.wheelInfo) {
      puddle = Math.max(puddle, w.puddle);
      if (w.puddle > 0.5) boost = Math.max(boost, this.world.gulpBoostAt?.(w.point.x, w.point.z) ?? 1);
      if (w.puddle > 0.8) deep = Math.max(deep, this.world.deepWaterAt?.(w.point.x, w.point.z) ?? 0);
    }
    const snorkel = this.snorkel.effect();
    return Math.max(waterGulp(puddle, this.speed, this.engine.params, snorkel) * boost, deepWaterGulp(deep, this.engine.params, snorkel));
  }

  /** Gives this vehicle worn starter brushes (stickyStarter.js), or takes them away. */
  giveSticky(on: boolean): void {
    this.sticky = on ? new StickyStarter(this.stickyParams, this.luck('stickyStarter')) : null; // whether it sticks on a cold morning is the day's
  }

  /** Engine controls for this frame. */
  engineControls(): EngineControls {
    const e = this.engine;
    if (this.sticky && this.sticky.step(this.starter, e.isRunning, e.temperature)) this.say('The starter only clicks, and the dash is bright: it is not the battery. Try a tap on it with the spanner');
    // A manual in gear with the clutch up turns at the road's pace: its speed over the gear's top speed times its full-throttle revs.
    const d = this.manual ? this.manualBox() : null;
    const geared = !!d && d.gear !== 0;
    const gearTop = d && geared ? d.topSpeed(d.gear) : 0;
    return {
      gearRpm: geared && gearTop > 0 ? (Math.abs(this.forwardSpeed) / gearTop) * this.engine.params.maxRpm : 0,
      gearLock: d && geared ? d.clutch * (1 - this.clutchSlip) : 0, // a slipping clutch lets the revs run away from the road
      starter: this.starter,
      throttle: Math.max(this.throttle, this.pto.throttle),
      choke: this.choke,
      load: this.drivetrain.engineLoad,
      driveLoad: Math.max(this.engineLoad.driveLoad, this.pto.load),
      resistLoad: Math.max(this.engineLoad.resistLoad, this.pto.load),
      governedLoad: this.pto.governed, // the blade: the engine holds its revs and works harder, rather than lugging as on a hill
      overrunRpm: this.engineLoad.overrunRpm,
      fuel: this.fuel.bowlLevel,
      oil: this.fuel.oil,
      sump: this.sump?.level ?? 1,
      oilBurn: this.sump ? Math.max(this.sump.burnSmoke(this.engine.throttle, Math.max(0, this.engine.rpm - this.engine.params.idleRpmWarm)), this.engine.isRunning ? this.sump.overSmoke() : 0) : 0,
      slip: Math.max(this.faults.slip, this.clutchSlip), // the belt's or the clutch's: the revs flare and the load doesn't hold them down
      dirt: this.faults.dirt,
      terminals: this.faults.terminalCorrosion,
      airLeak: this.faults.airLeak,
      exhaustLeak: this.faults.exhaustLeak,
      exhaustBlow: this.faults.exhaustBlow,
      valveLoose: this.faults.valveLoose,
      valveTight: this.faults.valveTight,
      clog: Math.min(1, this.filter.clog + (this.sump?.airboxChoke ?? 0)),
      ice: this.carbIce.ice,
      gulp: this.waterGulp(),
      diesel: this.fuel.bowlDiesel,
      additive: this.fuel.additive,
      fuelWater: fuelWaterLevel(this.fuel.bowlWater, this.fuel.waterParams),
      wax: this.fuel.wax,
      airLock: this.fuel.airLock,
      starterStuck: !!this.sticky?.stuck,
      speed: this.forwardSpeed,
      ambient: this.world.warmth ?? 0.5,
      chill: this.world.chill ?? 0,
      dayTemp: this.world.temperature ?? 12,
      dayDamp: this.world.damp ?? this.engine.params.airRefDamp,
      sheltered: this.world.warmCover?.(this.position.x, this.position.z) ?? false,
    };
  }

  /** A worn tyre shows it: its mesh swaps to a copy with the tread worn down (detail/tread.ts), by looks so it only changes now and then. */
  showTread(w: QuadWheel): void {
    const look = wearLook(this.tyres.tread[w.front ? 'front' : 'rear']);
    if (look === w.tyreLook) return;
    w.tyreLook = look;
    if (w.tyreMesh === undefined) w.tyreMesh = w.spin.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh && c.geometry?.userData.tyre) ?? null;
    if (w.tyreMesh) w.tyreMesh.geometry = wornTyre(w.tyreMesh.geometry, look);
  }

  update(dt: number, alpha: number, vibration: Shake | null | undefined): void {
    this.model.position.lerpVectors(this.prevPos, this.currPos, alpha);
    // Sunk into a bog, it sits lower in the mud.
    this.model.position.y -= this.bog.sink * this.bog.p.sinkDepth;
    this.model.quaternion.slerpQuaternions(this.prevQuat, this.currQuat, alpha);

    // A wheelie is only for show: the body and front wheels tip up about the rear axle.
    this.wheelieShown += (this.wheelie - this.wheelieShown) * Math.min(1, dt * (this.wheelie > this.wheelieShown ? 3 : 2));
    const lift = this.wheelieShown;
    const rearZ = this.rearAxleZ ??= Math.max(...this.wheels.map((w) => w.z));
    const backZ = this.backAxleZ ??= Math.min(...this.wheels.map((w) => w.z)); // +Z is forward, so the back wheels are the lowest
    let rearTurn = 0;
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      const st = this.physics.wheelState(i);
      w.object.position.set(w.x, w.topY - st.suspension / this.scale, w.z);
      if (this.wheelShake && vibration) {
        // The same heave, pitch and roll as the body, taken at the wheel's own spot.
        const b = vibration.body;
        w.object.position.y += this.wheelShake * (b.heave - w.z * b.pitch + w.x * b.roll);
      }
      w.object.position.y += (rearZ - w.z) * lift;
      // A bent rod toes that wheel out of line, and a bent rim makes its wheel wobble once a turn.
      const wobble = this.faults.wheelWobble(i);
      w.object.rotation.y = st.steering + this.faults.wheelToe(i) + wobble * Math.sin(st.rotation);
      w.object.rotation.z = wobble * 0.5 * Math.cos(st.rotation);
      // A raked front end (the mini moto's) turns about the bars' vertical axis, which is behind the axle: swing the wheel round it.
      const pivotZ = this.model.userData.steerPivotZ;
      if (pivotZ !== undefined && w.front) {
        const turn = w.object.rotation.y;
        w.object.position.x += (w.z - pivotZ) * Math.sin(turn);
        w.object.position.z += (w.z - pivotZ) * (Math.cos(turn) - 1);
      }
      w.spin.rotation.x = st.rotation;
      w.object.scale.setScalar(this.bodges.tyreScale(i)); // the bodged quad's odd tyre, smaller than the rest
      if (w.z === backZ) rearTurn = st.rotation;
      this.showTread(w);
      this.wheelHeights[i] = w.object.position.y - this.groundOffset;
    }
    if (this.model.userData.suspension) poseSuspension(this.model, this.wheelHeights);
    if (this.stand) this.model.userData.stand(this.stand.update(dt, this.standState()), this.wheelHeights);
    if (this.chainDrive) {
      // The chain hangs as slack as the fault says, and its sprockets turn with the rear wheel.
      this.chainDrive.set(chainWear(this.faults));
      this.chainDrive.spin(rearTurn);
    }

    // Vibration rocks the sprung body and shakes the bars on top of steering.
    const v = vibration;
    this.body.position.set(0, (v ? v.body.heave : 0) + rearZ * lift, 0);
    this.body.rotation.set((v ? v.body.pitch : 0) + lift, 0, v ? v.body.roll : 0);
    this.handlebars.position.copy(this.handlebarsBase);
    if (v) this.handlebars.position.add(new THREE.Vector3(v.bars.x, v.bars.y, 0));
    this.handlebars.rotation.set(0, (this.bike ? this.bike.out.steer : this.steer) * (this.model.userData.steerGain ?? 0.85) + (v ? v.bars.yaw : 0), v ? v.bars.roll : 0);

    this.updateSeats(dt, vibration);
    this.updateDash(dt);
    this.updateQuirks(dt, vibration);
    this.updateFrost(dt);
    if (this.note && (this.note.left -= dt) <= 0) this.note = null;
    this.updateFlap(dt);
    if (this.stirred()) this.stir();
  }

  /**
   * Whether anything is being done to it this frame (#1402): the starter turning, a pull-start, kickstart or starting handle drawn or turning, pushed or
   * open at the bench, or its centre stand swinging, all the while they last; the engine
   * starting or stopping, someone getting on or off, or its key, choke or hand throttle worked, the frame it happens. Each shakes or moves its parts, so
   * far detail keeps none of it merged meanwhile. Neither someone sat on it nor an engine idling is a touch after it began: the game opens with you in the
   * car and a car idling by the spawn, each merged as before, its parts that shake past `EPS` left out (world/staticMerge.ts).
   */
  stirred(): boolean {
    const e = this.engine;
    const aboard = (this.input ? 1 : 0) | (this.driver ? 2 : 0) | (this.passenger ? 4 : 0);
    const running = e.isRunning;
    const worked = this.seenKey !== null
      && (e.ignitionOn !== this.seenKey || this.choke !== this.seenChoke || this.handSetting !== this.seenHand || aboard !== this.seenOn || running !== this.seenRun);
    this.seenKey = e.ignitionOn;
    this.seenChoke = this.choke;
    this.seenHand = this.handSetting;
    this.seenOn = aboard;
    this.seenRun = running;
    return worked || this.starter || this.pullHeld > 0 || e.pullLeft > 0 || this.pushDir !== 0 || this.pushLeft > 0 || this.inHand || !!this.stand?.moving;
  }

  /**
   * Something is being done to it: what far detail has merged of it is put back whole now, under the scene's child it stands in, and merged again only once
   * it has held still for its hold after the last of these (world/staticMerge.ts `touch`, #1402). Part by part, a parked quad looked like two as it was cranked.
   */
  stir(): void {
    let root: THREE.Object3D = this.model;
    while (root.parent?.parent) root = root.parent;
    this.world?.farDetail?.stir?.(root);
  }

  /** Whether the mower's blade lever is over to on. */
  get bladeOn(): boolean {
    return !!this.blade?.engaged;
  }

  /** What the centre stand goes by. */
  standState(): StandState {
    return {
      ridden: !!(this.input || this.rider || this.driver || this.passenger || this.ghost), pushed: this.pushDir !== 0 || this.pushLeft > 0,
      carried: this.towed || !!this.pinned, tipped: this.isTipped, speed: Math.abs(this.forwardSpeed),
    };
  }

  /** Moves each seat on its own spring from the frame's bumps, and notes any that slam (seatRide.js). */
  updateSeats(dt: number, vibration: Shake | null | undefined): void {
    this.seatSlams.length = 0;
    if (!this.seatRides.length || dt <= 0) return;
    const body = vibration?.body;
    const accel = this.seatUp.update(dt, this.model.position.y + (body?.heave ?? 0), this.seatParams);
    for (const r of this.seatRides) {
      // Further behind the middle (the model's +z is the back) rides the pitch harder.
      const lift = -r.objs[0].z * this.scale * (body?.pitch ?? 0) * r.spring.param('pitch');
      const { offset, slam } = r.spring.update(dt, accel, lift);
      for (const s of r.objs) s.o.position.y = s.y + offset / this.scale;
      if (slam) this.seatSlams.push(slam);
    }
  }

  /** The tractor's exhaust flap lifts with each firing beat and rattles as it falls back, so it chatters at idle and stands open when revved. */
  updateFlap(dt: number): void {
    if (!this.exhaustFlap) return;
    const e = this.engine;
    for (const pulse of e.pulses) if (pulse.type === 'fire') this.flap = Math.min(1, this.flap + 0.55 * pulse.strength);
    this.flap *= Math.exp(-dt * 14);
    // Held up by the exhaust pressure when revved, a little jitter on top so it rattles.
    const open = e.isRunning ? Math.min(1, 0.15 + e.throttle * 0.6 + this.flap * 0.5) : 0;
    const rattle = e.isRunning ? Math.sin(e.time * 140) * 0.06 * (0.3 + this.flap) : 0;
    this.exhaustFlap.rotation.x = -(open * 1.15 + rattle);
  }

  /** Stands a pod ({ group, update }) on the bars' mount, at full size even on the small quad. Returns false if there's no mount. */
  fitPod(pod: QuadPod): boolean {
    const mount = this.model.userData.podMount;
    if (!mount || this.pod) return false;
    mount.add(pod.group);
    mount.scale.setScalar(1 / this.scale);
    this.pod = pod;
    if (this.model.userData.podPost) this.model.userData.podPost.visible = true;
    return true;
  }

  /** Takes the fitted pod off and returns it. */
  removePod(): QuadPod | null {
    const pod = this.pod;
    if (pod) {
      // A parked vehicle's still parts are drawn merged under the scene's child it stands in: put back first, or the pod stays drawn (#1615).
      let root: THREE.Object3D = this.model;
      while (root.parent?.parent) root = root.parent;
      this.world?.farDetail?.wake(root);
    }
    if (pod) pod.group.parent?.remove(pod.group);
    this.pod = null;
    if (this.model.userData.podPost) this.model.userData.podPost.visible = false;
    return pod;
  }

  /** Frost on the seat, cleared by whoever sits on it, shown as a tint on the seat material. */
  updateFrost(dt: number): void {
    if (!this.seatMaterial || (this.seatFrost <= 0 && this.shownFrost <= 0 && !((this.dayFrost ?? 0) > 0))) return;
    this.seatFrost = frostAfter(this.seatFrost, !!(this.rider || this.driver || this.passenger), dt, DEFAULT_FROST_PARAMS, this.dayFrost ?? null);
    if (Math.abs(this.seatFrost - this.shownFrost) < 0.01 && this.seatFrost > 0) return;
    this.shownFrost = this.seatFrost;
    const base = this.seatBase;
    // Taken with the seat's material when it was built; the JavaScript threw here without it, as this does, naming it.
    if (!base) throw new TypeError(`quad: ${this.label} has a seat material and no colour of it`);
    this.seatMaterial.color.setHex(frostedColour(base.color, this.seatFrost));
    this.seatMaterial.roughness = base.roughness + (DEFAULT_FROST_PARAMS.frostRoughness - base.roughness) * this.seatFrost;
    // The grain of the ice: a speckled bump, and a faint cold glow so it still reads in the shade. The map is on from the build (buildQuadLook, #1805).
    if (this.seatFrost > 0 && !this.seatMaterial.bumpMap) {
      this.seatMaterial.bumpMap = frostTexture();
      this.seatMaterial.needsUpdate = true;
    }
    this.seatMaterial.bumpScale = DEFAULT_FROST_PARAMS.bumpScale * this.seatFrost;
    this.seatMaterial.emissive.setHex(DEFAULT_FROST_PARAMS.glow).multiplyScalar(this.seatFrost);
  }

  /** The quirks that act on the quad itself: the choke creeping on with the shake, the tap's press window. */
  updateQuirks(dt: number, vibration: Shake | null | undefined): void {
    const q = this.quirks;
    q.update(dt);
    const step = q.chokeCreep(dt, { running: this.engine.isRunning, shake: vibration?.intensity ?? 0, choke: this.choke });
    if (step) this.choke = Math.round((this.choke + step) * 10) / 10;
  }

  updateDash(dt: number): void {
    const e = this.engine;
    const speed = Math.abs(this.forwardSpeed);
    this.tripMiles += (speed * dt) / 1609.34;
    const hoursBefore = this.usage.hours;
    advanceUsage(this.usage, { running: e.isRunning, speedMps: speed, dt, timeScale: dashClock().rate() });
    this.motWear?.wear(this.usage.hours - hoursBefore);
    const f = this.fuel;
    const clock = dashClock();
    this.sinceKeyOn = keyOnClock(this.sinceKeyOn, e.ignitionOn && e.hasPower, dt);
    const state = {
      rpm: e.rpm,
      maxRpm: e.params.maxRpm,
      redline: e.params.redlineRpm,
      speedMph: speed > 0.2 ? speed * 2.237 : 0,
      ...this.quirks.dash({ fuelLevel: f.level, gauge: e.gauge }, dt, speed > 1),
      reserveLevel: f.params.reserveLitres / f.params.tankCapacity,
      oilLow: !!this.sump && oilPressureLamp({ running: e.isRunning, level: this.sump.level, rpm: e.rpm, idleRpm: e.params.idleRpmWarm, t: this.sumpClock }),
      tap: f.tap,
      coldBelow: e.params.warmLightThreshold,
      ignition: e.hasPower, // the dash goes dark on a flat battery
      keyOn: e.ignitionOn,
      bladeOn: this.bladeOn, // the mower's blade lamp
      cranking: e.state === 'cranking', // the UTV's key turns on to START while it is cranking
      tripMiles: this.tripMiles,
      odoMiles: this.usage.odoMiles,
      hours: this.usage.hours,
      reverse: this.reverse,
      neutral: this.manual
        ? e.hasPower && this.manualBox().neutral
        : isNeutral({ ignition: e.hasPower && e.ignitionOn, reverse: this.reverse, speedMps: this.forwardSpeed, rpm: e.rpm, clutchEngageRpm: this.params.clutchEngageRpm }),
      gear: this.manual ? gearLabel(this.manualBox().gear, this.drivetrain.range) : null, // with an L beside it in low range
      glow: e.glowLit,
      parkBrake: this.parkBrake, // the UTV's dash has a lamp for it
      fourWd: this.drive ? this.drive.frontDriven : null, // the 4WD lamp on the red and blue's dashes (null: no switch)
      diffLock: this.drive?.hasLock ? this.drive.locked : null, // null: no diff lock to show
      hand: this.handSetting,
      choke: this.choke, // the Tor's or Crag's dash has a lamp for it
      hazardLit: !!this.signals && this.signals.mode === 'hazard' && this.signals.lit, // the 200TDi's hazard button on its cluster flashes
      hazardOn: !!this.signals && this.signals.mode === 'hazard', // and its hazard rocker on the centre stack is down while they are on
      radioOn: !!this.radio?.on, // the radios' rockers and displays
      battery: this.engine.battery, // the 200TDi's volts gauge
      indicatorLamps: this.signals ? this.signals.sides : null, // the green arrows, { left, right } (null: no indicators)
      lightLamps: this.lights ? lightLamps(this.lights.mode, e.hasPower) : null, // the UTV's lights and main beam lamps (null: no switch)
      beltLamp: this.belts ? beltLampLit(beltLampMode(e.ignitionOn, this.belts.anyUnbelted), clock.seconds()) : null, // and its seat belt lamp, flashing while someone sits unbelted
      clock: clock.text(),
      seconds: clock.seconds(),
      sinceKeyOn: this.sinceKeyOn, // for the bulb check (dashState.js bulbCheck)
      blownLamp: this.quirks.blownLamp, // the farm's blown bulb, if it is on this vehicle
    };
    this.shownFuel = state.fuelLevel; // what the fuel gauge reads, lies and all (the tank dip compares it with the real level)
    this.lamps = lampStates({ ...state, sinceKeyOn: Infinity }); // what the dash's warning lamps show, for the girl on the back to read out (a blown bulb hides its warning from her too, but the bulb check is no news)
    this.dash.update(state);
    this.pod?.update(state);
    // The light follows the engine (headlight.js) unless this quad has a battery for it, and the flickering-headlight quirk dips it further.
    this.lightTime += dt;
    const look = headlightLook({
      keyOn: e.ignitionOn,
      running: e.isRunning,
      cranking: e.state === 'cranking',
      rpm: e.rpm,
      idle: e.params.idleRpmWarm,
      max: e.params.maxRpm,
      roughness: e.roughness,
      erratic: e.erratic,
      steady: this.steadyLights,
      time: this.lightTime,
    });
    const barMode = this.barLights?.mode;
    const lit = e.ignitionOn && !this.noHeadlight && barMode !== 'off';
    // A UTV's lights are the switch's (the key must be on as well), not the engine's. The red's switch only turns the engine's light off or
    // to main beam: a longer, whiter, brighter reach, at the brightness the engine gives it.
    const beams = this.lights ? lightLook(this.lights.mode, e.hasPower) : barMode === 'high' ? lightLook('high', true) : null;
    // Lamps on the battery's supply load it, and dim when it is weak and the revs are low (engine/charging.js); the old quads' run off the magneto.
    const onBattery = lit && (beams && this.lights ? beams.level > 0 : this.steadyLights); // (with a switch there are always beams)
    // Spotlamps always run off the battery, and the key must be on as well; they load it on top of the headlamps.
    const spotSupply = this.spotlamps.fitted && this.spotlamps.on ? lampSupply(e.battery, e.rpm, e.params.idleRpmWarm, e.params.maxRpm, e.params.batteryWeakBelow) : 1;
    this.spotlamps.update(dt, e.ignitionOn && e.hasPower, spotSupply);
    setSpotlamps(this.model, this.spotlamps.fitted, this.spotlamps.level);
    // The bodged light bar is wired past the key: it lights only with the key off, and runs the battery down while it does.
    if (this.canBodge) {
      e.battery = Math.max(0, e.battery - this.bodges.updateBar(dt, { keyOn: e.ignitionOn, battery: e.batteryOut ? 0 : e.battery }));
      setBodges(this.model, this.bodges, !!e.silencerOff);
    }
    e.bodgeLoud = this.bodges.exhaustLoud; // every frame, so an engine swapped out of the bodged quad leaves the can behind
    setSnorkel(this.model, this.snorkel.fitted);
    if (this.snowBlade.canFit) setSnowBlade(this.model, this.snowBlade, (this.bladeClock += dt), this.forwardSpeed);
    if (this.snowChains.canFit) setSnowChains(this.model, this.snowChains);
    e.lightLoad = Math.min(1, (onBattery ? 1 : 0) + this.spotlamps.load);
    const supply = onBattery ? lampSupply(e.battery, e.rpm, e.params.idleRpmWarm, e.params.maxRpm, e.params.batteryWeakBelow) : 1;
    const level = (beams && this.lights ? beams.level : look.level) * this.quirks.headlight(dt) * supply;
    setHeadlights(this.model, lit, level, beams ? beams.colour : look.colour, beams);
    // For the real light the pool gives the lit vehicles (effects/vehicleLights.ts).
    this.headlightLevel = lit ? level : 0;
    this.headlightColour = beams ? beams.colour : look.colour;
    this.headlightReach = beams?.reach ?? 1;
    if (this.radio) this.radio.update(dt, { power: e.hasPower, cranking: e.state === 'cranking', rev: Math.min(1, e.rpm / (e.params.maxRpm || 6000)) });
    if (this.signals) {
      const sides = this.signals.update(dt, Math.max(-1, Math.min(1, this.steer / ((this.params.maxSteerDeg * Math.PI) / 180))), e.hasPower && e.ignitionOn);
      if (this.signals.click) this.signalClick = this.signals.click;
      poseSignalControls(this.model, { mode: this.signals.mode, lit: this.signals.lit });
      setSignalLamps(this.model, { ...sides, reverse: this.reverse && e.hasPower && e.ignitionOn ? INDICATOR_PARAMS.reverseGlow : 0 });
    }
    if (this.wipers) {
      const notch = this.wipers.positions().indexOf(this.wipers.setting);
      if (this.wipers.moved) this.wiperClick = true; // (read before update clears it: the stalk can move with the key off)
      poseWipers(this.model, this.wipers.update(dt, e.hasPower && e.ignitionOn));
      poseWiperStalk(this.model, notch, this.wipers.speeds.length);
    }
    setTaillights(this.model, lit ? taillightLevel(level, this.brake > 0.1) : 0); // the same supply, so a brake light needs it too

    if (this.tractor) {
      this.stopPull = Math.max(0, (this.stopPull ?? 0) - dt * 1.6);
      this.displayPark += ((this.parkBrake ? 1 : 0) - this.displayPark) * Math.min(1, 10 * dt);
      const box = this.manualBox(); // the tractor is always a manual
      poseTractorControls(this.model, { gear: box.gear, hand: this.handSetting, pedal: box.pedal, brake: this.brake, throttle: this.throttleKey ?? 0, park: this.displayPark, stop: this.stopPull, low: this.drivetrain.range === 'low' });
    }
    if (this.utv) {
      poseUtvControls(this.model, { reverse: this.reverse, neutral: state.neutral, low: this.drivetrain.range === 'low', fourWd: !!this.drive?.frontDriven, locked: !!this.drive?.locked, lights: got(this.lights, 'light switch').mode, horn: this.hornHeld, park: this.parkBrake });
      poseUtvBelts(this.model, got(this.belts, 'seat belts').worn());
      // The door nets swing out, at the side used, for a few seconds when you get on or off and while a girl steps in or climbs down; shut the rest of the time.
      this.doorSwing ??= new DoorSwing();
      poseUtvDoors(this.model, this.doorSwing.update(dt, { speed: this.speed, aboard: { right: !!(this.driver || this.rider), left: !!this.passenger && !(this.driver || this.rider) }, boarding: this.doorBoarding ?? {} }));
      const bonnet = got(this.bonnet, 'bonnet');
      bonnet.update(dt);
      poseBonnet(this.model, bonnet.lift); // over the radiator and the coolant's tank (#924)
    }
    if (this.landRover) {
      poseCabControls(this.model, { gear: this.manualBox().gear, gears: this.gearboxOf().gears, fourWd: !!this.drive?.frontDriven, low: this.drivetrain.range === 'low', locked: !!this.drive?.locked, choke: this.choke, hand: this.handSetting, park: this.parkBrake, clutch: this.clutchHeld ? 1 : 0, brake: this.brake, throttle: this.throttleKey });
      poseUtvBelts(this.model, got(this.belts, 'seat belts').worn()); // the same belt names as the UTV's
      if (this.rearSeats.length) poseSeatTips(this.model, this.seatTips);
      // The doors swing out at the side used, as the UTV's nets do (the Tor's and the 200TDi's), and T drops the Tor's tailgate or swings the
      // 200TDi's back door out on its hinge.
      this.doorSwing ??= new DoorSwing();
      poseTorDoors(this.model, this.doorSwing.update(dt, { speed: this.speed, aboard: { right: !!(this.driver || this.rider), left: !!this.passenger && !(this.driver || this.rider) }, boarding: this.doorBoarding ?? {} }));
      this.tailgate ??= new Tailgate();
      this.tailgate.update(dt, { speed: this.speed });
      poseTorTailgate(this.model, this.tailgate.open);
      poseCragBackDoor(this.model, this.tailgate.open);
      const bonnet = got(this.bonnet, 'bonnet');
      bonnet.update(dt);
      poseBonnet(this.model, bonnet.lift);
      this.doorSounds ??= new DoorSounds(this.model.getObjectByName('backDoor') ? 'backDoor' : 'tailgate');
      this.doorSounds.update(dt, { doors: this.doorSwing.open, rear: this.tailgate.open, speed: this.speed });
      this.doorEvents.push(...this.doorSounds.take().map((e) => ({ ...e, heavy: true })));
    }
    if (this.car) {
      poseCarControls(this.model, { gear: this.manualBox().gear, gears: this.gearboxOf().gears, choke: this.choke, park: this.parkBrake, clutch: this.clutchHeld ? 1 : 0, brake: this.brake, throttle: this.throttleKey });
      poseUtvBelts(this.model, got(this.belts, 'seat belts').worn());
      poseCarSeats(this.model, this.seatTips);
      // The Finch's doors swing out at the side used (as the Tor's and Crag's), and T lifts its hatch (a model without them poses nothing).
      this.doorSwing ??= new DoorSwing();
      poseTorDoors(this.model, this.doorSwing.update(dt, { speed: this.speed, aboard: { right: !!(this.driver || this.rider), left: !!this.passenger && !(this.driver || this.rider) }, boarding: this.doorBoarding ?? {} }));
      this.tailgate ??= new Tailgate();
      this.tailgate.update(dt, { speed: this.speed });
      const carKind: unknown = this.model.userData.carKind;
      const poseHatch = carKind === 'griffin' ? poseGriffinHatch : carKind === 'vauclair' ? poseVauclairHatch : poseFinchHatch;
      poseHatch(this.model, this.tailgate.open);
      const bonnet = got(this.bonnet, 'bonnet');
      bonnet.update(dt);
      poseBonnet(this.model, bonnet.lift); // (#921)
      this.doorSounds ??= new DoorSounds('hatch');
      this.doorSounds.update(dt, { doors: this.doorSwing.open, rear: this.tailgate.open, speed: this.speed });
      this.doorEvents.push(...this.doorSounds.take().map((e) => ({ ...e, heavy: false })));
    }
    if (this.liftSeat) {
      this.liftSeat.update(dt);
      poseSeat(this.model, this.liftSeat.lift); // (#922)
    }
    if (!this.utv && !this.landRover && !this.tractor && !this.car) {
      this.displayPark += ((this.parkBrake ? 1 : 0) - this.displayPark) * Math.min(1, 14 * dt);
      poseParkBrake(this.model, this.displayPark);
      if (this.drivetrain.hasLow) poseRangeLever(this.model, this.drivetrain.range === 'low'); // the Bruin's and the Ursa's, by your left knee
    }
    this.displayChoke += (this.choke - this.displayChoke) * Math.min(1, 12 * dt);
    // Off: lever forward. Full: pulled back towards the rider.
    if (!this.chokeLever) { /* an injected engine has no choke to pose */ }
    else if (this.chokeStyle === 'knob') this.chokeLever.position.z = this.chokeLever.userData.baseZ - this.displayChoke * 0.05; // pulled out towards you
    else if (this.chokeStyle === 'plunger') this.chokeLever.position.y = this.chokeLever.userData.baseY - this.displayChoke * (this.chokeLever.userData.travel ?? 0.045); // pulled down
    else if (this.chokeStyle === 'slide') this.chokeLever.position.x = this.chokeLever.userData.baseX - this.displayChoke * POD.slide; // pulled along its slot to apply
    else this.chokeLever.rotation.x = 0.5 - this.displayChoke * 1.45;
    if (this.bladeLever) {
      // The blade lever rests leaning forward (off) and is swung back to engage, a little slower than the blade's own spin-up.
      this.bladeShown += ((this.bladeOn ? 1 : 0) - this.bladeShown) * Math.min(1, 10 * dt);
      this.bladeLever.rotation.x = this.bladeLever.userData.restAngle - this.bladeShown * 0.9;
    }
    if (this.kickStart) {
      // A kick (the engine's pullLeft) swings the pedal its `sweep` from its rest and a spring brings it home; held it is drawn a little first, and a
      // kick-back flings it the other way. A foot that folds is turned out to stand on while there is a boot on it (#2367).
      const pull = this.engine.pullLeft > 0 ? 1 - this.engine.pullLeft / Math.max(0.01, this.engine.params.pullSeconds) : 0;
      this.kickBack = Math.max(0, this.kickBack - dt);
      const { restAngle, sweep = 1.5 } = this.kickStart.userData;
      const back = 0.5 * Math.min(1, this.engine.kicked / 0.3) + (this.pullHeld > 0 ? 0.12 : 0);
      this.kickStart.rotation.x = restAngle + sweep * Math.sin(pull * Math.PI) - Math.sign(sweep) * back;
      if (this.kickFoot) {
        const out = this.pullHeld > 0 || pull > 0 ? 1 : 0;
        this.kickOut += (out - this.kickOut) * Math.min(1, 14 * dt);
        this.kickFoot.rotation.y = this.kickFoot.userData.fold * this.kickOut;
      }
    }
    // A girl driving it works the lever as she goes: it follows what the revs want (she does not leave it where it bites).
    if (this.driver && !this.input && e.params.manualTiming && e.isRunning) e.advance += (idealAdvance(e.rpm, e.params.idleRpmWarm, e.params.maxRpm, e.params) - e.advance) * Math.min(1, 2 * dt);
    if (this.advanceArm) {
      this.advanceShown ??= this.engine.advance;
      this.advanceShown += (this.engine.advance - this.advanceShown) * Math.min(1, 12 * dt);
      this.advanceArm.rotation.x = 0.55 - this.advanceShown * 1.1; // retarded: the arm is up; advanced: it is down
    }
    if (this.tickler) {
      this.tickleShown = Math.max(0, this.tickleShown - 5 * dt);
      this.tickler.userData.baseY ??= this.tickler.position.y;
      this.tickler.position.y = this.tickler.userData.baseY - this.tickleShown * (this.tickler.userData.travel ?? 0.01);
    }
    poseThumbThrottle(this.model, this.throttle); // the red's and blue's thumb throttle lever moves; the others' stay still (poseThumbThrottle checks)
    if (this.barLights) poseBarPod(this.model, { lights: this.barLights.mode, keyOn: e.ignitionOn, cranking: e.state === 'cranking' });
    if (this.drive && this.driveRocker) {
      this.driveShown += ((this.drive.frontDriven ? 1 : 0) - this.driveShown) * Math.min(1, 15 * dt);
      this.driveRocker.rotation.x = 0.35 - this.driveShown * 0.7; // top pressed in for 4WD
      if (this.diffLockButton) this.diffLockButton.position.y = this.diffLockButton.userData.baseY - (this.drive.locked ? 0.006 : 0);
    }
    // Fuel tap: forward for ON, down for RESERVE, back for OFF.
    const taps: Record<string, number> = { on: 0, reserve: Math.PI / 2, off: Math.PI };
    const tapAngle = taps[f.tap] ?? NaN; // (always one of the three; NaN is what the JavaScript made of anything else)
    const bowl = this.sedimentWater;
    if (bowl) {
      const fill = f.sediment;
      bowl.visible = fill > 0.03;
      bowl.scale.y = Math.max(0.001, fill);
      bowl.position.y = bowl.userData.bottom + fill * bowl.userData.full * 0.5; // settles at the bottom
    }
    if (this.fuelTap) this.fuelTap.rotation.x += (tapAngle - this.fuelTap.rotation.x) * Math.min(1, 15 * dt);
  }

  /** Moves the parked quad to a spot and heading (a girl nudging it straight by hand). */
  placeAt(x: number, z: number, yaw: number): void {
    // Keeps the height it was sitting at (plus any slope), rather than dropping it from above each frame, so it stays on its wheels.
    const here = this.physics.body.translation();
    const y = here.y + this.world.heightAt(x, z) - this.world.heightAt(here.x, here.z);
    this.physics.reset(x, y, z, yaw);
    this.recordTransform();
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
    // Its model too, not at the next frame: `position` reads it, and `tp me <vehicle>` straight after stood you where the vehicle had been.
    this.model.position.copy(this.currPos);
    this.model.quaternion.copy(this.currQuat);
  }

  /** Lays it on its side where it stands (the debug panel's way of tipping it). */
  tipOver(): void {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1.75));
    const t = this.physics.body.translation();
    this.physics.body.setTranslation({ x: t.x, y: t.y + 0.25, z: t.z }, true);
    this.physics.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.physics.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.physics.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  rightItself(): void {
    this.bike?.recover();
    this.riderLean?.recover();
    const p = this.currPos;
    const yaw = this.yaw;
    this.physics.reset(p.x, this.world.heightAt(p.x, p.z) - this.groundOffset * this.scale + 0.3 * this.scale, p.z, yaw);
    this.recordTransform();
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
  }

  /** World position at a local offset from the chassis (x left, z forward). */
  localToWorld(x: number, y: number, z: number): THREE.Vector3 {
    return this.model.localToWorld(new THREE.Vector3(x, y, z));
  }
}

export { GROUND_OFFSET };
