import * as THREE from 'three';
import type { TyrePsi } from './tyres.ts';
import { hasLiftSeat } from './bonnet.ts';
import { quadLayout, type SHARED_WHEELS } from './quadPhysics.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { EngineModel } from '../engine/engineModel.ts';
import { DEFAULT_ENGINE_PARAMS, ENGINE_PARAM_RANGES, type EngineParams } from '../engine/engineParams.ts';
import { SEAT_PARAM_RANGES } from './seatRide.ts';
import { TorqueRock } from '../vibration/torqueRock.ts';
import { VibrationModel } from '../vibration/vibrationModel.ts';
import { DEFAULT_VIBRATION_PARAMS, VIBRATION_PARAM_RANGES, type VibrationParams } from '../vibration/vibrationParams.ts';
import { EngineAudio, type AudioHub, type EngineSoundParams } from '../audio/engineAudio.ts';
import { RideAudio, type RideHub, type RideWorld } from '../audio/rideAudio.ts';
import { DEFAULT_AUDIO_PARAMS, AUDIO_PARAM_RANGES } from '../audio/audioParams.ts';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS, SMOKE_PARAM_RANGES, type SmokeParams } from '../effects/exhaustSmoke.ts';
import { DustCloud, type DustParams } from '../effects/dustCloud.ts';
import { MudSpray } from '../effects/mudSpray.ts';
import { MudRuts } from '../effects/mudRuts.ts';
import { QuadMud, DEFAULT_MUD_PARAMS, MUD_PARAM_RANGES, MUD_STATE_RANGES, type MudParams, type MudWorld } from '../effects/quadMud.ts';
import { WEAR_LOOK_RANGES, type MudCoat } from '../effects/mudCoat.ts';
import type { ScreenRain, CabMist } from './glass.ts';
import { Quad, type QuadLook, type QuadOpts, type QuadWorld } from './quad.ts';
import type { QuadModelOpts } from './quadModel.ts';
import { DEFAULT_VEHICLE_PARAMS, VEHICLE_PARAM_RANGES } from './vehicleParams.ts';
import { FAULT_PARAM_RANGES } from './faults.ts';
import { CRASH_PARAM_RANGES } from './crashDamage.ts';
import { DEFAULT_FUEL_PARAMS, FUEL_PARAM_RANGES, type FuelParams } from './fuelSystem.ts';
import { DEFAULT_CONTROLS_PARAMS, CONTROLS_PARAM_RANGES } from './controls.ts';
import { DEFAULT_GEARBOX_PARAMS, GEARBOX_PARAM_RANGES, type GearboxParams } from './manualDrivetrain.ts';
import { SHIFTER_PARAM_RANGES } from './autoShifter.ts';
import { buildAtcModel, T185_LAYOUT, T185_GROUND_OFFSET, T185_PROXY } from './t185Model.ts';
import { buildMiniMotoModel, MOTO_LAYOUT, MOTO_GROUND_OFFSET, MOTO_PROXY } from './miniMotoModel.ts';
import { buildPloverModel, PLOVER_LAYOUT, PLOVER_GROUND_OFFSET, PLOVER_PROXY } from './ploverModel.ts';
import { buildAgModel, AG_LAYOUT, AG_GROUND_OFFSET, AG_PROXY } from './shepherdModel.ts';
import { buildMowerModel, MOWER_LAYOUT, MOWER_GROUND_OFFSET, MOWER_PROXY } from './mowerModel.ts';
import { buildTractorModel, TRACTOR_LAYOUT, TRACTOR_GROUND_OFFSET, TRACTOR_PROXY } from './tractorModel.ts';
import { buildUtvModel, UTV_LAYOUT, UTV_GROUND_OFFSET, UTV_PROXY, UTV_STAND } from './utvModel.ts';
import { TOR_LAYOUT, CRAG_LAYOUT, CAB_GROUND_OFFSET, CAB_PROXY, CAB_STAND } from './cabModel.ts';
import { buildCabModel } from './cabBuild.ts';
import { buildCarModel, carModelOptions, carLayout, carProxy, CAR_GROUND_OFFSET, CAR_STAND } from './carModel.ts';
import { CRANK_PARAM_RANGES } from './crankHandle.ts';
import { stream, vehicleLuck } from '../core/random.ts';

import { hotSteam } from '../engine/heat.ts';
import { steamSource, type SteamSource, type SteamSpec } from './steamSource.ts';
import { Radio, RADIO_PARAMS, hasRadio } from './radio.ts';
import { BodyAge } from './bodyAge.ts';
import type { StrengthSpec } from './strength.ts';
import type { BarnFind } from './barnFind.ts';
import type { RustyLook } from './rustyDamage.ts';
import type { EngineOrigin } from './engineSwap.ts';
import type { TuneSettings, TuneStock } from './tuneUp.ts';

// What steam looks like: pale, quick and rising. Where it leaves is steamSource.ts's (each water-cooled spec's `radiatorAt`).
const STEAM_SMOKE = { opacity: 1.2, maxPerSecond: 40, lifeMin: 0.8, lifeMax: 2.4, startSize: 0.1, endSize: 1.0, exitSpeed: 1.6, drag: 1.4, buoyancy: 1.1 };

/**
 * A vehicle's spec (quadSpecs.ts), as its unit reads it: what it is, how it is built and its own tuning over the shared defaults. What kind of vehicle
 * it is (`tractor`, `utv`, `car` and the rest) is read for truth, as the specs and the ads hand them over.
 */
export interface UnitSpec extends StrengthSpec, SteamSpec {
  id: string;
  name: string;
  label: string; // every spec has one (quadSpecs.ts)
  tyrePsi?: TyrePsi; // its kind's stock tyre pressures, front and rear; none on a quad (#2183)
  engine?: Partial<EngineParams>;
  vehicle?: Partial<typeof DEFAULT_VEHICLE_PARAMS>;
  fuel?: Partial<FuelParams>;
  gearbox?: Partial<GearboxParams>;
  mud?: Partial<MudParams>;
  smoke?: Partial<SmokeParams>;
  vibration?: Partial<VibrationParams>;
  audio?: Partial<EngineSoundParams>;
  bodyColor?: number;
  dashStyle?: string;
  style?: string;
  wipers?: readonly string[] | null;
  scale?: number;
  solo?: boolean;
  plateNumber?: string;
  wheels?: Partial<typeof SHARED_WHEELS> | null;
  decay?: QuadModelOpts['decay'];
  reverseStyle?: string;
  chokeStyle?: string;
  barLights?: boolean | string;
  tapStyle?: string;
  wheelShake?: number;
  steadyLights?: boolean;
  noHeadlight?: boolean;
  bodyWear?: number;
  /** whose it is: 'amy', 'jess' or 'you' */
  owner?: string;
  chainDrive?: boolean;
  driveSwitch?: boolean;
  diffLock?: boolean;
  manual?: boolean;
  tractor?: boolean;
  utv?: boolean;
  landRover?: boolean;
  crag?: boolean;
  /** Which of the girls' cars it is ('finch', 'griffin', 'vauclair'). */
  car?: string;
  /** The registration dealt to one you bought or spawned (farm/registrations.ts); none on the farm's own, which carry their model's (ownPlates.ts). */
  reg?: string;
  miniMoto?: boolean;
  classicBike?: boolean;
  farmBike?: boolean;
  mower?: boolean;
  threeWheeler?: boolean;
}

/** A spec as its look, its smoke and its options are built from it: all of it but its name (an ad's spec, looksAhead.ts, has none). */
export type LookableSpec = Omit<UnitSpec, 'name' | 'label'> & { label?: string }; // a look is made from a market spec too, which has no name or label

/** The world as a unit reads it: what its quad drives on, where its mud and dust fall, and what its ride sounds hear. */
export type UnitWorld = QuadWorld & MudWorld & RideWorld & { groundHeightAt(x: number, z: number): number; dustParams: DustParams };

/** A vehicle's smoke: its exhaust's, its radiator's steam if it is water-cooled, and a hot engine's. */
export interface UnitSmokes { smoke: ExhaustSmoke; steam: ExhaustSmoke | null; heatSteam: ExhaustSmoke }
/** A vehicle's dust cloud, and its mud's tuning, spray and ruts. */
export interface UnitEffects { dust: DustCloud; mudParams: MudParams; spray: MudSpray; ruts: MudRuts }

/**
 * A vehicle's look built ahead (vehicle/looksAhead.ts): its quad's look, smoke and effects, its mud coat, and the glass's rain and a cab's mist that
 * are made with it (start/propsAhead.ts).
 */
export interface UnitLook {
  quad: QuadLook;
  smokes: UnitSmokes;
  effects: UnitEffects;
  coat?: MudCoat | null;
  screenRain?: ScreenRain | null;
  cabMist?: CabMist | null;
}

/** What `Quad` is built with that comes from the spec: all of its options but the scene, the physics, the world, the engine and where it stands. */
export type UnitQuadOptions = Omit<QuadOpts, 'scene' | 'physics' | 'RAPIER' | 'world' | 'engine' | 'spawn' | 'look' | 'luck'>;

/** Which of the girls' cars a spec is: a car's spec always names it, as the JavaScript read it. */
function carKindOf(spec: LookableSpec): string {
  if (typeof spec.car !== 'string') throw new TypeError(`vehicle spec ${spec.id}: a car with no kind of car`);
  return spec.car;
}

/**
 * A vehicle's smoke systems: its exhaust, its radiator's steam if it is water-cooled and the steam off a hot engine, hidden until it is first wanted.
 * Built with the vehicle, or ahead of time in a holder of their own for one that arrives in play (looksAhead.ts, #1801).
 */
/**
 * A vehicle's dust and mud (its spray and its ruts), in `scene`: made with it, or ahead of it for one that arrives in play (looksAhead.ts, #1806).
 * Their puffs and clods are dealt for the day, `seed`, apart for each vehicle (`each`: its id, or the key of the look built ahead).
 */
export function unitEffects(spec: LookableSpec, scene: THREE.Object3D, world: Pick<UnitWorld, 'groundHeightAt' | 'dustParams'>, seed: number, each: string): UnitEffects {
  const ground = (x: number, z: number): number => world.groundHeightAt(x, z);
  const mudParams = { ...DEFAULT_MUD_PARAMS, ...spec.mud };
  const dust = new DustCloud(scene, ground, world.dustParams, stream(seed, 'dustCloud', each));
  return { dust, mudParams, spray: new MudSpray(scene, ground, mudParams, stream(seed, 'mudSpray', each)), ruts: new MudRuts(scene, ground, mudParams) };
}

/** The same, its puffs dealt for the day and apart for each vehicle, as `unitEffects`'s are. */
export function unitSmokes(spec: LookableSpec, scene: THREE.Object3D, world: Pick<UnitWorld, 'groundHeightAt'>, seed: number, each: string): UnitSmokes {
  const groundAt = (x: number, z: number): number => world.groundHeightAt(x, z);
  const waterCooled = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine }.waterCooled;
  const heatSteam = new ExhaustSmoke(scene, groundAt, { ...DEFAULT_SMOKE_PARAMS, ...STEAM_SMOKE }, stream(seed, 'hotEngineSteam', each));
  heatSteam.points.visible = false;
  return {
    smoke: new ExhaustSmoke(scene, groundAt, { ...DEFAULT_SMOKE_PARAMS, ...spec.smoke }, stream(seed, 'exhaustSmoke', each)),
    steam: waterCooled ? new ExhaustSmoke(scene, groundAt, { ...DEFAULT_SMOKE_PARAMS, ...STEAM_SMOKE }, stream(seed, 'radiatorSteam', each)) : null,
    heatSteam,
  };
}

/**
 * What `Quad` is built with for `spec`, but the scene, the physics, the engine and where it stands: its model's options, layout and controls. The same
 * options build its look ahead of time (`buildQuadLook`, vehicle/looksAhead.ts) for a vehicle that arrives in play (#1801).
 * (A kind's options are spread in only when the spec is that kind: `{}` in place of the JavaScript's falsy `&&`, which spread nothing either.)
 */
export function quadOptions(spec: LookableSpec): UnitQuadOptions {
  return {
    params: { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle },
    label: spec.label,
    bodyColor: spec.bodyColor,
    dashStyle: spec.dashStyle,
    style: spec.style,
    wipers: spec.wipers ?? null,
    scale: spec.scale,
    solo: spec.solo,
    plateNumber: spec.plateNumber,
    chainDrive: !!spec.chainDrive,
    tyrePsi: spec.tyrePsi ?? null, // its kind's own tyre pressures (#2183)
    liftSeat: hasLiftSeat(spec), // the four-wheeled quads' seats come off (bonnet.ts, #922)
    strengthSpec: spec, // names its hidden strength, if any (strength.ts)
    ...(spec.wheels && { layout: quadLayout(spec.wheels) }), // a quad on its own real track and tyres (#235): the Hornet, the Adder
    decay: spec.decay ?? null, // the barn find's damage (rustyDamage.ts): rack bars gone or hanging
    reverseStyle: spec.reverseStyle,
    chokeStyle: spec.chokeStyle,
    barLights: spec.barLights || false, // true: the pod's off / dipped / main beam; 'switch': a plain on / off switch
    tapStyle: spec.tapStyle,
    drive: spec.driveSwitch ? { lock: !!spec.diffLock } : null,
    controlsParams: { ...DEFAULT_CONTROLS_PARAMS },
    fuelParams: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel },
    ...(spec.tractor || spec.manual ? { gearbox: { ...DEFAULT_GEARBOX_PARAMS, ...spec.gearbox } } : {}),
    ...(spec.miniMoto ? {
      build: ({ dashStyle }: { dashStyle?: string }) => buildMiniMotoModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: MOTO_LAYOUT,
      groundOffset: MOTO_GROUND_OFFSET,
      proxy: MOTO_PROXY,
      wheelShake: spec.wheelShake,
    } : {}),
    ...(spec.classicBike ? {
      build: ({ dashStyle }: { dashStyle?: string }) => buildPloverModel({ bodyColor: spec.bodyColor, dashStyle, reg: spec.reg }),
      layout: PLOVER_LAYOUT,
      groundOffset: PLOVER_GROUND_OFFSET,
      proxy: PLOVER_PROXY,
      wheelShake: spec.wheelShake,
    } : {}),
    ...(spec.farmBike ? {
      build: ({ dashStyle }: { dashStyle?: string }) => buildAgModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: AG_LAYOUT,
      groundOffset: AG_GROUND_OFFSET,
      proxy: AG_PROXY,
      wheelShake: spec.wheelShake,
    } : {}),
    ...(spec.mower ? {
      build: ({ dashStyle }: { dashStyle?: string }) => buildMowerModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: MOWER_LAYOUT,
      groundOffset: MOWER_GROUND_OFFSET,
      proxy: MOWER_PROXY,
      wheelShake: spec.wheelShake,
    } : {}),
    ...(spec.threeWheeler ? {
      // (the T185's choke is drawn by its model alone: it takes no choke style)
      build: ({ dashStyle }: { dashStyle?: string }) => buildAtcModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: T185_LAYOUT,
      groundOffset: T185_GROUND_OFFSET,
      proxy: T185_PROXY,
      wheelShake: spec.wheelShake,
    } : {}),
    ...(spec.tractor ? {
      tractor: true,
      build: ({ dashStyle }: { dashStyle?: string }) => buildTractorModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: TRACTOR_LAYOUT,
      groundOffset: TRACTOR_GROUND_OFFSET,
      proxy: TRACTOR_PROXY,
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      noHeadlight: spec.noHeadlight,
    } : {}),
    ...(spec.utv ? {
      build: ({ dashStyle }: { dashStyle?: string }) => buildUtvModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: UTV_LAYOUT,
      groundOffset: UTV_GROUND_OFFSET,
      proxy: UTV_PROXY,
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      driverStand: UTV_STAND.driver,
      benchStand: UTV_STAND.left,
      lightSwitch: true, // P cycles off, dipped and main beam (lightSwitch.ts)
      utv: true,
    } : {}),
    ...(spec.landRover ? {
      build: ({ dashStyle }: { dashStyle?: string }) => buildCabModel({ bodyColor: spec.bodyColor, dashStyle, variant: spec.crag ? 'crag' : 'tor', reg: spec.reg }),
      layout: spec.crag ? CRAG_LAYOUT : TOR_LAYOUT,
      groundOffset: CAB_GROUND_OFFSET,
      proxy: CAB_PROXY,
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      landRover: true,
      lightSwitch: true, // P cycles off, dipped and main beam from the seat (lightSwitch.ts)
      driverStand: CAB_STAND.driver,
      benchStand: CAB_STAND.left,
      handLever: !spec.crag, // the Tor's hand throttle knob on its dash
      crank: !spec.crag, // and its starting handle
    } : {}),
    ...(spec.car ? {
      // (the cars' model takes no dash style: its dash is its own)
      build: () => buildCarModel({ ...carModelOptions({ car: carKindOf(spec), owner: spec.owner }), bodyColor: spec.bodyColor, reg: spec.reg }),
      layout: carLayout(carKindOf(spec)),
      groundOffset: CAR_GROUND_OFFSET,
      proxy: carProxy(carKindOf(spec)),
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      car: true,
      lightSwitch: true, // P cycles off, dipped and main beam from the seat (lightSwitch.ts)
      driverStand: CAR_STAND.driver,
      benchStand: CAR_STAND.left,
    } : {}),
  };
}

/** What a unit is built with: its spec, which one of its model it is, where it stands, and the game's scene, physics, world and sound. */
export interface UnitOpts {
  spec: UnitSpec;
  id?: string | null;
  spawn: QuadOpts['spawn'];
  scene: THREE.Object3D;
  physics: QuadOpts['physics'];
  RAPIER: QuadOpts['RAPIER'];
  world: UnitWorld;
  audioHub: AudioHub & RideHub;
  /** The day's seed: its own chances in the day (`luck` on the Quad, the engine's and the shake's) and its smoke's and dust's are dealt from it, apart for each vehicle (#1893). */
  seed: number;
  /** Its look, built ahead for a vehicle that arrives in play (looksAhead.ts). */
  look?: UnitLook | null;
}

/**
 * Everything one quad needs, built from a spec in quadSpecs.ts: the engine
 * model, the bike and its physics, vibration, exhaust smoke and engine sound. The tractor (a spec with `tractor: true`) is built the same
 * way with its own body, wheel layout and a clutch and gearbox in place of the CVT.
 * Each quad has its own copies of every parameter, tunable in its own folder.
 */
export class QuadUnit {
  // The fields are declared only (`declare`), so stripping the types leaves the class as it was: each is made where the constructor sets it.
  declare spec: UnitSpec;
  declare model: string;
  declare id: string;
  declare name: string;
  declare label: string;
  declare engine: EngineModel;
  declare quad: Quad;
  declare torqueRock: TorqueRock;
  declare vibration: VibrationModel;
  declare airbox: THREE.Vector3;
  declare smoke: ExhaustSmoke;
  declare steam: ExhaustSmoke | undefined;
  declare radiator: THREE.Vector3 | undefined;
  declare heatSteam: ExhaustSmoke;
  declare scene: THREE.Object3D;
  declare world: UnitWorld;
  declare engineAt: THREE.Vector3;
  declare dustAt: THREE.Vector3;
  declare dustCloud: DustCloud;
  declare screenRain?: ScreenRain | null; // (null: a model with no rain glass; start/propsAhead.ts)
  declare cabMist?: CabMist | null;
  declare mud: QuadMud;
  declare bodyAge: BodyAge;
  declare audio: EngineAudio;
  declare ride: RideAudio;
  declare listenerOnBoard: boolean;
  declare viewport?: [number, number];
  // What the deal, a delivery, the barn finds and the engine swap hang on a unit after it is built (farm/vehicleDeal.ts, farm/deliveryJoin.ts,
  // vehicle/engineSwap.ts), so the game's units are typed as what they are.
  declare where?: string;
  declare idleRpm?: number;
  declare dealtIdle?: number;
  declare topRpm?: number;
  declare variation?: { roughness: number; litres: number };
  declare leftovers?: { stock: TuneStock, settings: TuneSettings } | null;
  declare barnFind?: BarnFind | null;
  declare tarp?: THREE.Mesh | null;
  declare rustyLook?: RustyLook | null;
  declare interaction?: unknown; // its E, once added (interaction/unitPrompt.ts)
  declare engineOut?: boolean;
  declare engineOrigin?: EngineOrigin | null;
  declare delivering?: boolean;
  declare collecting?: boolean;

  constructor({ spec, id = null, spawn, scene, physics, RAPIER, world, audioHub, seed, look = null }: UnitOpts) {
    this.spec = spec;
    this.model = spec.id; // what it is: its name, its lines, everything kept per model (vehicle/unitIds.ts, #1340)
    this.id = id ?? spec.id; // which one it is: its save, its wear, the girls' opinion of it. The first of a model has the model's id
    this.name = spec.name;
    this.label = spec.label;

    const luck = vehicleLuck(seed, this.id);
    this.engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: luck('engine') });
    this.quad = new Quad({ scene, physics, RAPIER, world, engine: this.engine, spawn, look: look?.quad ?? null, luck, ...quadOptions(spec) });
    this.quad.unit = this;
    this.quad.radio = hasRadio(spec) ? new Radio(spec.id, RADIO_PARAMS) : null; // the Tor's and Crag's and the girls' cars' (radio.ts)
    this.torqueRock = new TorqueRock();
    this.vibration = new VibrationModel({ ...DEFAULT_VIBRATION_PARAMS, ...spec.vibration }, { random: luck('shake') });
    this.airbox = new THREE.Vector3(); // scratch: where a spit back puffs from, under the seat
    const smokes = look?.smokes ?? unitSmokes(spec, scene, world, seed, this.id);
    if (look) for (const fx of Object.values(smokes)) fx?.moveTo(scene); // made ahead in a holder of their own (looksAhead.ts)
    this.smoke = smokes.smoke;
    // The orange's radiator steams when it's low on coolant (a second smoke system, white, rising from the front).
    this.steam = smokes.steam ?? undefined;
    if (this.steam) this.radiator = new THREE.Vector3();
    this.heatSteam = smokes.heatSteam; // and any hot engine's own, hidden until the first time it steams (updateHotSteam)
    this.scene = scene;
    this.world = world;
    this.engineAt = new THREE.Vector3(); // scratch: where a hot engine's steam leaves
    this.dustAt = new THREE.Vector3(); // scratch: where dust lifts, behind the quad
    const fx = look?.effects ?? unitEffects(spec, scene, world, seed, this.id);
    if (look) scene.add(fx.dust.points, fx.spray.points, fx.ruts.mesh); // made ahead in a holder of their own, as its smoke is (#1806)
    this.dustCloud = fx.dust;
    if (look?.screenRain) this.screenRain = look.screenRain; // its glass's rain and mist, made with its look (start/propsAhead.ts)
    if (look?.cabMist) this.cabMist = look.cabMist;
    this.mud = new QuadMud({ scene, world, quad: this.quad, sport: spec.style?.startsWith('sport'), params: fx.mudParams, coat: look?.coat ?? null, spray: fx.spray, ruts: fx.ruts });
    // The mud coat swaps every body material for a copy, so the seat's frost has to tint that copy.
    const seat: unknown = this.quad.model.userData.seatMaterial;
    const seatCopy = seat instanceof THREE.Material ? this.mud.coat?.bodyCopies?.get(seat) : undefined;
    if (seatCopy) this.quad.seatMaterial = seatCopy;
    this.bodyAge = new BodyAge(spec.bodyWear ?? 0); // the body's wear, grown with use from what the spec dealt (vehicle/bodyAge.ts)
    this.mud.coat.look.wear = this.bodyAge.wear;
    this.audio = new EngineAudio(audioHub, luck('engineSound'), { ...DEFAULT_AUDIO_PARAMS, ...spec.audio });
    this.ride = new RideAudio(audioHub, this, world, luck('rideSound'));
    this.listenerOnBoard = false; // set by the game while you're riding this one

    const folder = this.name;
    registerTuning(TUNE.vehicle, `${folder}/Engine`, this.engine.params, ENGINE_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Controls`, this.quad.controlsParams, CONTROLS_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Vibration`, this.vibration.params, VIBRATION_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Seats`, this.quad.seatParams, SEAT_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Audio`, this.audio.params, AUDIO_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Smoke`, this.smoke.params, SMOKE_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Mud`, this.mud.params, MUD_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Mud on it`, this.mud.state, MUD_STATE_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Wear`, this.mud.coat.look, WEAR_LOOK_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Fuel`, this.quad.fuel.params, FUEL_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Faults`, this.quad.faults.params, FAULT_PARAM_RANGES);
    registerTuning(TUNE.vehicle, `${folder}/Crash damage`, this.quad.crashWatch.params, CRASH_PARAM_RANGES);
    if (this.quad.crank) registerTuning(TUNE.vehicle, `${folder}/Starting handle`, this.quad.crank.p, CRANK_PARAM_RANGES);
    if (this.quad.manual) {
      registerTuning(TUNE.vehicle, `${folder}/Gearbox`, this.quad.gearboxOf(), GEARBOX_PARAM_RANGES);
      if (!this.quad.tractor) registerTuning(TUNE.vehicle, `${folder}/Her gear changes`, this.quad.shifter.params, SHIFTER_PARAM_RANGES);
    }
    registerTuning(TUNE.vehicle, `${folder}/Vehicle`, this.quad.params, VEHICLE_PARAM_RANGES, {
      onChange: () => this.quad.physics.applyParams(),
    });
  }

  fixedUpdate(dt: number): void {
    this.quad.fixedUpdate(dt);
    this.ride.step(dt);
  }

  /** After the physics step. */
  recordTransform(): void {
    this.quad.recordTransform();
  }

  update(dt: number, alpha: number): void {
    this.quad.updateFuel(dt);
    this.engine.update(dt, this.quad.engineControls());
    // A sharp blip on a standing quad (parking brake on, or nobody driving it) twists it on its springs.
    const q = this.quad;
    const standing = q.parkBrake || (!q.rider && !q.driver);
    this.vibration.torqueKick(this.torqueRock.update(dt, q.throttle || q.helperThrottle, this.engine.isRunning && Math.abs(q.speed) < 0.5 && standing, this.vibration.params));
    this.vibration.mountWear = q.faults.mountWear;
    // Ground jolts only show from outside: with you on it, it shakes as it always has.
    this.vibration.update(dt, this.engine, this.quad.rider || this.quad.driver || this.quad.passenger ? 0 : this.quad.speed);
    // The cattle grid shakes it ridden or not.
    if (this.ride?.grid) this.vibration.gridJolts(dt, this.quad.speed, this.ride.gridShare, this.ride.grid.pitch);
    this.quad.update(dt, alpha, this.vibration);
    // Every vehicle's model has its exhaust's end; the JavaScript threw here without one, as this does, naming it.
    const tip = this.quad.exhaustTip;
    if (!tip) throw new TypeError(`${this.name}: the model has no exhaustTip`);
    this.smoke.update(dt, this.engine, tip, this.quad.velocity);
    for (const e of this.engine.events) {
      // The airbox is under the seat: a puff comes up from there, not the pipe. (A spit back always has its strength: engineModel.ts.)
      if (e.type === 'spitBack' && this.quad.riderAnchor && e.strength !== undefined) this.smoke.spit(this.quad.riderAnchor.getWorldPosition(this.airbox), this.quad.velocity, e.strength);
    }
    // (the radiator's scratch vector is made with the steam, so it is always there with it)
    if (this.steam && this.radiator && this.steamAt(this.radiator).from === 'radiator') this.steam.steam(dt, this.radiator, this.engine.steam, this.quad.velocity);
    this.updateHotSteam(dt);
    this.mud.update(dt);
    this.updateDust(dt);
    this.audio.onBoard = this.listenerOnBoard;
    this.audio.update(dt, this.engine, this.quad.position);
    this.ride.update(dt);
  }

  /**
   * Steam off a hot engine (engine/heat.ts hotSteam): a wisp when it's cooking, and more when rain falls on a hot one out in the open.
   * It has its own smoke system, made with the vehicle and hidden until the first time any is wanted, so the quads that never get hot don't draw one
   * and one that does builds nothing in play (#1801).
   */
  updateHotSteam(dt: number): void {
    const e = this.engine;
    const w = this.world.weather;
    const level = hotSteam({ running: e.isRunning, heat: e.heat, soak: e.soak, rain: w?.rain ?? 0, wet: w?.wet ?? 0, covered: !!this.world.covered?.(this.quad.position.x, this.quad.position.z) }, e.params);
    if (level <= 0.005 && !this.heatSteam.points.visible) return;
    this.heatSteam.points.visible = true;
    this.steamAt(this.engineAt);
    this.heatSteam.steam(dt, this.engineAt, level, this.quad.velocity);
  }

  /**
   * Puts where steam leaves this vehicle into `out`, in the world (steamSource.ts): the radiator on a water-cooled engine, else just above
   * the seat anchor, where an air-cooled quad's engine sits (the exhaust end for the ones with no seat anchor). Returns steamSource's answer.
   */
  steamAt(out: THREE.Vector3): SteamSource {
    const s = steamSource(this.spec, !!this.engine.params.waterCooled);
    if (s.from === 'radiator') this.quad.model.localToWorld(out.set(s.at.x, s.at.y, s.at.z));
    else {
      (this.quad.riderAnchor ?? this.quad.exhaustTip ?? this.quad.model).getWorldPosition(out);
      out.y += s.rise;
    }
    return s;
  }

  /** Dust lifted off dry stubble behind the quad (world/dust.js). */
  updateDust(dt: number): void {
    const q = this.quad;
    this.dustAt.set(q.position.x - Math.sin(q.yaw) * 0.9, 0, q.position.z - Math.cos(q.yaw) * 0.9);
    this.dustCloud.update(dt, q.dust, this.dustAt, q.velocity);
  }

  setViewport(heightPx: number, fovDeg: number): void {
    this.smoke.setViewport(heightPx, fovDeg);
    this.steam?.setViewport(heightPx, fovDeg);
    this.heatSteam?.setViewport(heightPx, fovDeg);
    this.viewport = [heightPx, fovDeg];
    this.mud.setViewport(heightPx, fovDeg);
    this.dustCloud.setViewport(heightPx, fovDeg);
  }

  /** Puts the bike back where it started, on its wheels. */
  resetToSpawn(world: Pick<QuadWorld, 'heightAt'>): void {
    const s = this.quad.spawn;
    this.quad.physics.reset(s.x, world.heightAt(s.x, s.z) - this.quad.groundOffset * this.quad.scale + 0.15, s.z, s.yaw);
  }
}
