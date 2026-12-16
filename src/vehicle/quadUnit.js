import * as THREE from 'three';
import { hasLiftSeat } from './bonnet.ts';
import { quadLayout } from './quadPhysics.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { EngineModel } from '../engine/engineModel.ts';
import { DEFAULT_ENGINE_PARAMS, ENGINE_PARAM_RANGES } from '../engine/engineParams.ts';
import { SEAT_PARAM_RANGES } from './seatRide.ts';
import { TorqueRock } from '../vibration/torqueRock.ts';
import { VibrationModel } from '../vibration/vibrationModel.ts';
import { DEFAULT_VIBRATION_PARAMS, VIBRATION_PARAM_RANGES } from '../vibration/vibrationParams.ts';
import { EngineAudio } from '../audio/engineAudio.ts';
import { RideAudio } from '../audio/rideAudio.ts';
import { DEFAULT_AUDIO_PARAMS, AUDIO_PARAM_RANGES } from '../audio/audioParams.ts';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS, SMOKE_PARAM_RANGES } from '../effects/exhaustSmoke.ts';
import { DustCloud } from '../effects/dustCloud.ts';
import { MudSpray } from '../effects/mudSpray.ts';
import { MudRuts } from '../effects/mudRuts.ts';
import { QuadMud, DEFAULT_MUD_PARAMS, MUD_PARAM_RANGES, MUD_STATE_RANGES } from '../effects/quadMud.ts';
import { WEAR_LOOK_RANGES } from '../effects/mudCoat.ts';
import { Quad } from './quad.js';
import { DEFAULT_VEHICLE_PARAMS, VEHICLE_PARAM_RANGES } from './vehicleParams.ts';
import { FAULT_PARAM_RANGES } from './faults.ts';
import { CRASH_PARAM_RANGES } from './crashDamage.ts';
import { DEFAULT_FUEL_PARAMS, FUEL_PARAM_RANGES } from './fuelSystem.ts';
import { DEFAULT_CONTROLS_PARAMS, CONTROLS_PARAM_RANGES } from './controls.ts';
import { DEFAULT_GEARBOX_PARAMS, GEARBOX_PARAM_RANGES } from './manualDrivetrain.ts';
import { SHIFTER_PARAM_RANGES } from './autoShifter.ts';
import { buildAtcModel, T185_LAYOUT, T185_GROUND_OFFSET, T185_PROXY } from './t185Model.js';
import { buildMiniMotoModel, MOTO_LAYOUT, MOTO_GROUND_OFFSET, MOTO_PROXY } from './miniMotoModel.js';
import { buildPloverModel, PLOVER_LAYOUT, PLOVER_GROUND_OFFSET, PLOVER_PROXY } from './ploverModel.js';
import { buildAgModel, AG_LAYOUT, AG_GROUND_OFFSET, AG_PROXY } from './shepherdModel.js';
import { buildMowerModel, MOWER_LAYOUT, MOWER_GROUND_OFFSET, MOWER_PROXY } from './mowerModel.js';
import { buildTractorModel, TRACTOR_LAYOUT, TRACTOR_GROUND_OFFSET, TRACTOR_PROXY } from './tractorModel.js';
import { buildUtvModel, UTV_LAYOUT, UTV_GROUND_OFFSET, UTV_PROXY, UTV_STAND } from './utvModel.js';
import { buildCabModel, TOR_LAYOUT, CRAG_LAYOUT, CAB_GROUND_OFFSET, CAB_PROXY, CAB_STAND } from './cabModel.js';
import { buildCarModel, carModelOptions, carLayout, carProxy, CAR_GROUND_OFFSET, CAR_STAND } from './carModel.js';
import { CrankHandle, DEFAULT_CRANK_PARAMS, CRANK_PARAM_RANGES } from './crankHandle.ts';

import { hotSteam } from '../engine/heat.ts';
import { steamSource } from './steamSource.ts';
import { Radio, RADIO_PARAMS, hasRadio } from './radio.ts';
import { BodyAge } from './bodyAge.ts';

// What steam looks like: pale, quick and rising. Where it leaves is steamSource.js's (each water-cooled spec's `radiatorAt`).
const STEAM_SMOKE = { opacity: 1.2, maxPerSecond: 40, lifeMin: 0.8, lifeMax: 2.4, startSize: 0.1, endSize: 1.0, exitSpeed: 1.6, drag: 1.4, buoyancy: 1.1 };

/**
 * A vehicle's smoke systems: its exhaust, its radiator's steam if it is water-cooled and the steam off a hot engine, hidden until it is first wanted.
 * Built with the vehicle, or ahead of time in a holder of their own for one that arrives in play (looksAhead.js, #1801).
 */
/** A vehicle's dust and mud (its spray and its ruts), in `scene`: made with it, or ahead of it for one that arrives in play (looksAhead.js, #1806). */
export function unitEffects(spec, scene, world) {
  const ground = (x, z) => world.groundHeightAt(x, z);
  const mudParams = { ...DEFAULT_MUD_PARAMS, ...spec.mud };
  return { dust: new DustCloud(scene, ground, world.dustParams), mudParams, spray: new MudSpray(scene, ground, mudParams), ruts: new MudRuts(scene, ground, mudParams) };
}

export function unitSmokes(spec, scene, world) {
  const groundAt = (x, z) => world.groundHeightAt(x, z);
  const waterCooled = { ...DEFAULT_ENGINE_PARAMS, ...spec.engine }.waterCooled;
  const heatSteam = new ExhaustSmoke(scene, groundAt, { ...DEFAULT_SMOKE_PARAMS, ...STEAM_SMOKE });
  heatSteam.points.visible = false;
  return {
    smoke: new ExhaustSmoke(scene, groundAt, { ...DEFAULT_SMOKE_PARAMS, ...spec.smoke }),
    steam: waterCooled ? new ExhaustSmoke(scene, groundAt, { ...DEFAULT_SMOKE_PARAMS, ...STEAM_SMOKE }) : null,
    heatSteam,
  };
}

/**
 * What `Quad` is built with for `spec`, but the scene, the physics, the engine and where it stands: its model's options, layout and controls. The same
 * options build its look ahead of time (`buildQuadLook`, vehicle/looksAhead.js) for a vehicle that arrives in play (#1801).
 */
export function quadOptions(spec) {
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
    liftSeat: hasLiftSeat(spec), // the four-wheeled quads' seats come off (bonnet.js, #922)
    strengthSpec: spec, // names its hidden strength, if any (strength.js)
    ...(spec.wheels && { layout: quadLayout(spec.wheels) }), // a quad on its own real track and tyres (#235): the Hornet, the Adder
    decay: spec.decay ?? null, // the barn find's damage (rustyDamage.js): rack bars gone or hanging
    reverseStyle: spec.reverseStyle,
    chokeStyle: spec.chokeStyle,
    barLights: spec.barLights || false, // true: the pod's off / dipped / main beam; 'switch': a plain on / off switch
    tapStyle: spec.tapStyle,
    drive: spec.driveSwitch ? { lock: !!spec.diffLock } : null,
    controlsParams: { ...DEFAULT_CONTROLS_PARAMS },
    fuelParams: { ...DEFAULT_FUEL_PARAMS, ...spec.fuel },
    ...((spec.tractor || spec.manual) && { gearbox: { ...DEFAULT_GEARBOX_PARAMS, ...spec.gearbox } }),
    ...(spec.miniMoto && {
      build: ({ dashStyle }) => buildMiniMotoModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: MOTO_LAYOUT,
      groundOffset: MOTO_GROUND_OFFSET,
      proxy: MOTO_PROXY,
      wheelShake: spec.wheelShake,
    }),
    ...(spec.classicBike && {
      build: ({ dashStyle }) => buildPloverModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: PLOVER_LAYOUT,
      groundOffset: PLOVER_GROUND_OFFSET,
      proxy: PLOVER_PROXY,
      wheelShake: spec.wheelShake,
    }),
    ...(spec.farmBike && {
      build: ({ dashStyle }) => buildAgModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: AG_LAYOUT,
      groundOffset: AG_GROUND_OFFSET,
      proxy: AG_PROXY,
      wheelShake: spec.wheelShake,
    }),
    ...(spec.mower && {
      build: ({ dashStyle }) => buildMowerModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: MOWER_LAYOUT,
      groundOffset: MOWER_GROUND_OFFSET,
      proxy: MOWER_PROXY,
      wheelShake: spec.wheelShake,
    }),
    ...(spec.threeWheeler && {
      build: ({ dashStyle }) => buildAtcModel({ bodyColor: spec.bodyColor, dashStyle, chokeStyle: spec.chokeStyle }),
      layout: T185_LAYOUT,
      groundOffset: T185_GROUND_OFFSET,
      proxy: T185_PROXY,
      wheelShake: spec.wheelShake,
    }),
    ...(spec.tractor && {
      tractor: true,
      build: ({ dashStyle }) => buildTractorModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: TRACTOR_LAYOUT,
      groundOffset: TRACTOR_GROUND_OFFSET,
      proxy: TRACTOR_PROXY,
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      noHeadlight: spec.noHeadlight,
    }),
    ...(spec.utv && {
      build: ({ dashStyle }) => buildUtvModel({ bodyColor: spec.bodyColor, dashStyle }),
      layout: UTV_LAYOUT,
      groundOffset: UTV_GROUND_OFFSET,
      proxy: UTV_PROXY,
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      driverStand: UTV_STAND.driver,
      benchStand: UTV_STAND.left,
      lightSwitch: true, // P cycles off, dipped and main beam (lightSwitch.js)
      utv: true,
    }),
    ...(spec.landRover && {
      build: ({ dashStyle }) => buildCabModel({ bodyColor: spec.bodyColor, dashStyle, variant: spec.crag ? 'crag' : 'tor' }),
      layout: spec.crag ? CRAG_LAYOUT : TOR_LAYOUT,
      groundOffset: CAB_GROUND_OFFSET,
      proxy: CAB_PROXY,
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      landRover: true,
      lightSwitch: true, // P cycles off, dipped and main beam from the seat (lightSwitch.js)
      driverStand: CAB_STAND.driver,
      benchStand: CAB_STAND.left,
      handLever: !spec.crag, // the Tor's hand throttle knob on its dash
      crank: spec.crag ? null : new CrankHandle({ ...DEFAULT_CRANK_PARAMS }), // and its starting handle
    }),
    ...(spec.car && {
      build: ({ dashStyle }) => buildCarModel({ ...carModelOptions(spec), bodyColor: spec.bodyColor, dashStyle }),
      layout: carLayout(spec.car),
      groundOffset: CAR_GROUND_OFFSET,
      proxy: carProxy(spec.car),
      wheelShake: spec.wheelShake,
      steadyLights: spec.steadyLights,
      car: true,
      lightSwitch: true, // P cycles off, dipped and main beam from the seat (lightSwitch.js)
      driverStand: CAR_STAND.driver,
      benchStand: CAR_STAND.left,
    }),
  };
}

/**
 * Everything one quad needs, built from a spec in quadSpecs.js: the engine
 * model, the bike and its physics, vibration, exhaust smoke and engine sound. The tractor (a spec with `tractor: true`) is built the same
 * way with its own body, wheel layout and a clutch and gearbox in place of the CVT.
 * Each quad has its own copies of every parameter, tunable in its own folder.
 */
export class QuadUnit {
  /** @param {{ spec: *, id?: string | null, spawn: *, scene: *, physics: *, RAPIER: *, world: *, audioHub: *, look?: * }} o (typed for farm/vehicleDeal.ts) */
  constructor({ spec, id = null, spawn, scene, physics, RAPIER, world, audioHub, look = null }) {
    this.spec = spec;
    this.model = spec.id; // what it is: its name, its lines, everything kept per model (vehicle/unitIds.ts, #1340)
    this.id = id ?? spec.id; // which one it is: its save, its wear, the girls' opinion of it. The first of a model has the model's id
    this.name = spec.name;
    this.label = spec.label;

    this.engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...spec.engine });
    this.quad = new Quad({ scene, physics, RAPIER, world, engine: this.engine, spawn, look: look?.quad ?? null, ...quadOptions(spec) });
    this.quad.unit = this;
    this.quad.radio = hasRadio(spec) ? new Radio(spec.id, RADIO_PARAMS) : null; // the Tor's and Crag's and the girls' cars' (radio.js)
    this.torqueRock = new TorqueRock();
    this.vibration = new VibrationModel({ ...DEFAULT_VIBRATION_PARAMS, ...spec.vibration });
    this.airbox = new THREE.Vector3(); // scratch: where a spit back puffs from, under the seat
    const smokes = look?.smokes ?? unitSmokes(spec, scene, world);
    if (look) for (const fx of Object.values(smokes)) fx?.moveTo(scene); // made ahead in a holder of their own (looksAhead.js)
    this.smoke = smokes.smoke;
    // The orange's radiator steams when it's low on coolant (a second smoke system, white, rising from the front).
    this.steam = smokes.steam ?? undefined;
    if (this.steam) this.radiator = new THREE.Vector3();
    this.heatSteam = smokes.heatSteam; // and any hot engine's own, hidden until the first time it steams (updateHotSteam)
    this.scene = scene;
    this.world = world;
    this.engineAt = new THREE.Vector3(); // scratch: where a hot engine's steam leaves
    this.dustAt = new THREE.Vector3(); // scratch: where dust lifts, behind the quad
    const fx = look?.effects ?? unitEffects(spec, scene, world);
    if (look) scene.add(fx.dust.points, fx.spray.points, fx.ruts.mesh); // made ahead in a holder of their own, as its smoke is (#1806)
    this.dustCloud = fx.dust;
    if (look?.screenRain) this.screenRain = look.screenRain; // its glass's rain and mist, made with its look (start/propsAhead.ts)
    if (look?.cabMist) this.cabMist = look.cabMist;
    this.mud = new QuadMud({ scene, world, quad: this.quad, sport: spec.style?.startsWith('sport'), params: fx.mudParams, coat: look?.coat ?? null, spray: fx.spray, ruts: fx.ruts });
    // The mud coat swaps every body material for a copy, so the seat's frost has to tint that copy.
    const seat = this.quad.model.userData.seatMaterial;
    const seatCopy = seat && this.mud.coat?.bodyCopies?.get(seat);
    if (seatCopy) this.quad.seatMaterial = seatCopy;
    this.bodyAge = new BodyAge(spec.bodyWear ?? 0); // the body's wear, grown with use from what the spec dealt (vehicle/bodyAge.ts)
    this.mud.coat.look.wear = this.bodyAge.wear;
    this.audio = new EngineAudio(audioHub, { ...DEFAULT_AUDIO_PARAMS, ...spec.audio });
    this.ride = new RideAudio(audioHub, this, world);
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
      registerTuning(TUNE.vehicle, `${folder}/Gearbox`, this.quad.gearbox, GEARBOX_PARAM_RANGES);
      if (!this.quad.tractor) registerTuning(TUNE.vehicle, `${folder}/Her gear changes`, this.quad.shifter.params, SHIFTER_PARAM_RANGES);
    }
    registerTuning(TUNE.vehicle, `${folder}/Vehicle`, this.quad.params, VEHICLE_PARAM_RANGES, {
      onChange: () => this.quad.physics.applyParams(),
    });
  }

  fixedUpdate(dt) {
    this.quad.fixedUpdate(dt);
    this.ride.step(dt);
  }

  /** After the physics step. */
  recordTransform() {
    this.quad.recordTransform();
  }

  update(dt, alpha) {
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
    this.smoke.update(dt, this.engine, this.quad.exhaustTip, this.quad.velocity);
    for (const e of this.engine.events) {
      // The airbox is under the seat: a puff comes up from there, not the pipe.
      if (e.type === 'spitBack' && this.quad.riderAnchor) this.smoke.spit(this.quad.riderAnchor.getWorldPosition(this.airbox), this.quad.velocity, e.strength);
    }
    if (this.steam && this.steamAt(this.radiator).from === 'radiator') this.steam.steam(dt, this.radiator, this.engine.steam, this.quad.velocity);
    this.updateHotSteam(dt);
    this.mud.update(dt);
    this.updateDust(dt);
    this.audio.onBoard = this.listenerOnBoard;
    this.audio.update(dt, this.engine, this.quad.position);
    this.ride.update(dt);
  }

  /**
   * Steam off a hot engine (engine/heat.js hotSteam): a wisp when it's cooking, and more when rain falls on a hot one out in the open.
   * It has its own smoke system, made with the vehicle and hidden until the first time any is wanted, so the quads that never get hot don't draw one
   * and one that does builds nothing in play (#1801).
   */
  updateHotSteam(dt) {
    const e = this.engine;
    const w = this.world.weather;
    const level = hotSteam({ running: e.isRunning, heat: e.heat, soak: e.soak, rain: w?.rain ?? 0, wet: w?.wet ?? 0, covered: !!this.world.covered?.(this.quad.position.x, this.quad.position.z) }, e.params);
    if (level <= 0.005 && !this.heatSteam.points.visible) return;
    this.heatSteam.points.visible = true;
    this.steamAt(this.engineAt);
    this.heatSteam.steam(dt, this.engineAt, level, this.quad.velocity);
  }

  /**
   * Puts where steam leaves this vehicle into `out`, in the world (steamSource.js): the radiator on a water-cooled engine, else just above
   * the seat anchor, where an air-cooled quad's engine sits (the exhaust end for the ones with no seat anchor). Returns steamSource's answer.
   */
  steamAt(out) {
    const s = steamSource(this.spec, !!this.engine.params.waterCooled);
    if (s.from === 'radiator') this.quad.model.localToWorld(out.set(s.at.x, s.at.y, s.at.z));
    else {
      (this.quad.riderAnchor ?? this.quad.exhaustTip ?? this.quad.model).getWorldPosition(out);
      out.y += s.rise;
    }
    return s;
  }

  /** Dust lifted off dry stubble behind the quad (world/dust.js). */
  updateDust(dt) {
    const q = this.quad;
    this.dustAt.set(q.position.x - Math.sin(q.yaw) * 0.9, 0, q.position.z - Math.cos(q.yaw) * 0.9);
    this.dustCloud.update(dt, q.dust, this.dustAt, q.velocity);
  }

  setViewport(heightPx, fovDeg) {
    this.smoke.setViewport(heightPx, fovDeg);
    this.steam?.setViewport(heightPx, fovDeg);
    this.heatSteam?.setViewport(heightPx, fovDeg);
    this.viewport = [heightPx, fovDeg];
    this.mud.setViewport(heightPx, fovDeg);
    this.dustCloud.setViewport(heightPx, fovDeg);
  }

  /** Puts the bike back where it started, on its wheels. */
  resetToSpawn(world) {
    const s = this.quad.spawn;
    this.quad.physics.reset(s.x, world.heightAt(s.x, s.z) - this.quad.groundOffset * this.quad.scale + 0.15, s.z, s.yaw);
  }
}
