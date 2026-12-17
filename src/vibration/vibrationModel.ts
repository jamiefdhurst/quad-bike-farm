// Turns the engine's individual firing pulses into motion for the bike body,
// the handlebars and the rider's head. Each pulse is a kick with a slightly
// random direction into a damped oscillator, so it reads as one thumping
// cylinder rather than a smooth sine wave. A quad moving with nobody on it
// also takes jolts from the ground, more and harder the faster it goes, so it
// visibly bounces along when it's driving itself. Pure logic, no Three.js.

import { DEFAULT_VIBRATION_PARAMS } from './vibrationParams.ts';
import type { VibrationParams } from './vibrationParams.ts';
import { gridRumble } from '../world/cattleGrid.ts';
import { engineShare, passThrough, lurchKick, MountClonk } from './engineMounts.ts';

/** A firing to shake the machine with: when in the update (s), what kind and how hard. */
export interface VibrationKick {
  t: number;
  type: string;
  strength: number;
}

/** An engine's firing pulse: a kick, with how long until the next is due. */
export interface VibrationPulse extends VibrationKick {
  period: number;
}

/** Anything with revs, roughness and the pulses of its last update (EngineModel), and whether it runs and its throttle. */
export interface VibrationEngine {
  rpm: number;
  roughness: number;
  pulses: VibrationPulse[];
  isRunning?: boolean;
  throttle?: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const SUBSTEP = 1 / 600;

class Oscillator {
  declare x: number;
  declare v: number;

  constructor() {
    this.x = 0;
    this.v = 0;
  }

  kick(dv: number): void {
    this.v += dv;
  }

  step(h: number, freq: number, damping: number): void {
    const w = 2 * Math.PI * freq;
    // Semi-implicit Euler is stable at this substep for the frequencies we use.
    this.v += (-w * w * this.x - 2 * damping * w * this.v) * h;
    this.x += this.v * h;
  }
}

/** The oscillators the kicks go into. */
interface Oscillators {
  heave: Oscillator;
  pitch: Oscillator;
  roll: Oscillator;
  torque: Oscillator;
  mountRoll: Oscillator;
  mountPitch: Oscillator;
  barsX: Oscillator;
  barsY: Oscillator;
  barsYaw: Oscillator;
  barsRoll: Oscillator;
  camX: Oscillator;
  camY: Oscillator;
  camZ: Oscillator;
  camPitch: Oscillator;
  camRoll: Oscillator;
}

export class VibrationModel {
  declare params: VibrationParams;
  declare random: () => number;
  declare osc: Oscillators;
  declare body: { heave: number; pitch: number; roll: number };
  declare bars: { x: number; y: number; yaw: number; roll: number };
  declare camera: { x: number; y: number; z: number; pitch: number; roll: number };
  declare intensity: number;
  declare groundDistance: number;
  declare gridPhase: number;
  declare jolts: number[];
  declare mountWear: number;
  declare mountClonk: MountClonk;
  declare wasRunning: boolean;
  declare rock: number;
  declare pending: VibrationKick[];
  declare lastDt: number; // set with `pending`, so there whenever a pending kick is read

  constructor(params: VibrationParams = { ...DEFAULT_VIBRATION_PARAMS }, { random = Math.random }: { random?: () => number } = {}) {
    this.params = params;
    this.random = random;
    this.osc = {
      heave: new Oscillator(),
      pitch: new Oscillator(),
      roll: new Oscillator(),
      torque: new Oscillator(), // the slow sway from a blip of the throttle (torqueRock.js)
      mountRoll: new Oscillator(), // the engine rocking on its mounts (engineMounts.js), and how much of it reaches the frame
      mountPitch: new Oscillator(),
      barsX: new Oscillator(),
      barsY: new Oscillator(),
      barsYaw: new Oscillator(),
      barsRoll: new Oscillator(),
      camX: new Oscillator(),
      camY: new Oscillator(),
      camZ: new Oscillator(),
      camPitch: new Oscillator(),
      camRoll: new Oscillator(),
    };
    this.body = { heave: 0, pitch: 0, roll: 0 };
    this.bars = { x: 0, y: 0, yaw: 0, roll: 0 };
    this.camera = { x: 0, y: 0, z: 0, pitch: 0, roll: 0 };
    this.intensity = 0; // smoothed 0..1-ish shake level, handy for HUD and debugging
    this.groundDistance = 0; // metres travelled since the last ground jolt
    this.gridPhase = 0; // knocks owed from the cattle grid, in whole knocks
    this.jolts = []; // sizes of this update's ground jolts (in groundGain units), for the ride sounds
    this.mountWear = 0; // 0..1, how worn the engine mounts are (set from the quad's faults)
    this.mountClonk = new MountClonk();
    this.wasRunning = false;
    this.rock = 1; // which way the next firing's side-to-side kicks go when the engine is steady (steadiness)
    this.pending = []; // a multi-cylinder's later firings from a pulse, due after this update (times from the start of the update that queued them)
  }

  /** How much of a full kick survives at this rpm. */
  rpmFactor(rpm: number, floor: number): number {
    const p = this.params;
    const over = Math.max(0, rpm - p.idleRpm) / p.smoothRpmRange;
    return floor + (1 - floor) / (1 + over * over * 2.5);
  }

  /**
   * @param dt
   * @param engine  Anything with rpm, roughness and pulses[{t, type, strength}].
   * @param speed  Ground speed in m/s for jolts from the ground; pass 0 to leave them out.
   */
  update(dt: number, engine: VibrationEngine, speed = 0): void {
    const p = this.params;
    const pulses = this.firings(engine, dt);
    const bodyFactor = this.rpmFactor(engine.rpm, p.highRpmFloor);
    const barsFactor = this.rpmFactor(engine.rpm, p.barsHighRpmFloor);
    // Roughness shakes it harder, much more so near the top of the range.
    const roughBoost = 1 + p.roughnessGain * engine.roughness + p.roughnessGainTop * engine.roughness ** 3;
    this.jolts.length = 0;
    this.mountEvents(dt, engine);

    let pulseIndex = 0;
    const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
    const h = dt / steps;
    let kickSum = 0;
    for (let s = 0; s < steps; s++) {
      const tEnd = (s + 1) * h;
      while (pulseIndex < pulses.length && pulses[pulseIndex].t <= tEnd) {
        kickSum += this.kick(pulses[pulseIndex++], bodyFactor, barsFactor, roughBoost);
      }
      this.integrate(h);
    }
    // Any pulses timestamped at the very end.
    while (pulseIndex < pulses.length) {
      kickSum += this.kick(pulses[pulseIndex++], bodyFactor, barsFactor, roughBoost);
    }
    this.groundJolts(dt, speed);

    const o = this.osc;
    this.body.heave = o.heave.x;
    const pass = passThrough(this.mountWear, p);
    this.body.pitch = o.pitch.x + o.mountPitch.x * pass;
    this.body.roll = o.roll.x + o.torque.x + o.mountRoll.x * pass;
    this.bars.x = o.barsX.x;
    this.bars.y = o.barsY.x;
    this.bars.yaw = o.barsYaw.x;
    this.bars.roll = o.barsRoll.x;
    this.camera.x = o.camX.x;
    this.camera.y = o.camY.x;
    this.camera.z = o.camZ.x;
    this.camera.pitch = o.camPitch.x + o.mountPitch.x * pass * p.mountCamera;
    this.camera.roll = o.camRoll.x + o.torque.x * p.torqueCamera + o.mountRoll.x * pass * p.mountCamera;

    const rate = dt > 0 ? kickSum / dt : 0;
    this.intensity += (clamp(rate / 20, 0, 2) - this.intensity) * Math.min(1, 4 * dt);
  }

  /**
   * The kicks due in this update. The engine model gives one pulse per cycle, as a single would; a multi-cylinder engine (the
   * tractor's four) fires `firingsPerCycle` times in that cycle, so each pulse is spread into that many kicks evenly through its
   * period, and any that fall after this update wait in `pending`.
   */
  firings(engine: VibrationEngine, dt: number): VibrationKick[] {
    const n = Math.max(1, Math.round(this.params.firingsPerCycle ?? 1));
    if (n === 1 && !this.pending.length) return engine.pulses;
    const due: VibrationKick[] = [];
    const later: VibrationKick[] = [];
    const add = (k: VibrationKick): number => (k.t <= dt ? due : later).push(k);
    for (const k of this.pending) add({ ...k, t: k.t - this.lastDt });
    for (const q of engine.pulses) {
      const gap = (q.period > 0 ? q.period : 120 / Math.max(engine.rpm, 60)) / n;
      for (let i = 0; i < n; i++) add({ t: q.t + i * gap, type: q.type, strength: q.strength });
    }
    this.pending = later;
    this.lastDt = dt;
    return due.sort((a, b) => a.t - b.t);
  }

  /** The engine's torque twisting the body on its springs (a kick in rad/s from torqueRock.js). */
  torqueKick(v: number): void {
    this.osc.torque.kick(v);
  }

  /** The engine lurching on its mounts as it stops or catches, and worn mounts clonking as the throttle goes on or off. */
  mountEvents(dt: number, engine: VibrationEngine): void {
    const p = this.params;
    const running = !!engine.isRunning;
    if (running !== this.wasRunning && (p.mountGain > 0 || this.mountWear > 0)) {
      this.osc.mountRoll.kick(lurchKick(this.mountWear, running, p) * (this.random() < 0.5 ? -1 : 1));
      this.osc.mountPitch.kick(lurchKick(this.mountWear, running, p) * 0.6);
    }
    this.wasRunning = running;
    const clonk = this.mountClonk.update(dt, running ? (engine.throttle ?? 0) : 0, running ? this.mountWear : 0, p);
    if (clonk) {
      this.osc.mountPitch.kick(clonk);
      this.osc.mountRoll.kick(clonk * (this.random() < 0.5 ? -0.6 : 0.6));
    }
  }

  kick(pulse: VibrationKick, bodyFactor: number, barsFactor: number, roughBoost: number): number {
    const p = this.params;
    const r = this.random;
    let typeScale = 1;
    if (pulse.type === 'compression') typeScale = p.compressionScale;
    else if (pulse.type === 'sputter') typeScale = p.sputterScale;
    else if (pulse.type === 'misfire') typeScale = p.misfireScale;

    const base = p.pulseGain * pulse.strength * typeScale * roughBoost;
    // The share the engine takes up on its mounts shakes it instead of the frame (engineMounts.js).
    const mounted = engineShare(this.mountWear, p);
    const frame = 1 - clamp(p.mountGain, 0, 1);
    const body = base * bodyFactor * frame;
    const bars = base * barsFactor;
    const j = p.directionJitter;
    // Mostly the same direction each time with some variation, plus random sign on the side-to-side parts.
    // Steadiness pulls both towards a fixed pattern: every kick the same size, the side-to-side ones rocking left and right in turn.
    const st = clamp(p.steadiness ?? 0, 0, 1);
    this.rock = -this.rock;
    const vary = (): number => 1 - j * 0.5 + j * (r() * (1 - st) + 0.5 * st);
    const side = (): number => ((r() * 2 - 1) * (1 - st) + this.rock * 0.7 * st) * (0.4 + 0.6 * j);

    const o = this.osc;
    if (mounted > 0) {
      const engineKick = base * bodyFactor * mounted * p.mountKick;
      o.mountPitch.kick(engineKick * p.pitchGain * vary());
      o.mountRoll.kick(engineKick * p.rollGain * side());
    }
    o.heave.kick(body * p.heaveGain * vary());
    o.pitch.kick(body * p.pitchGain * vary());
    o.roll.kick(body * p.rollGain * side());
    o.barsX.kick(bars * p.barsGain * side());
    o.barsY.kick(bars * p.barsGain * vary());
    o.barsYaw.kick(bars * p.barsRotGain * side() * 0.3);
    o.barsRoll.kick(bars * p.barsRotGain * side());
    o.camX.kick(body * p.cameraGain * side());
    o.camY.kick(body * p.cameraGain * vary());
    o.camZ.kick(body * p.cameraGain * side() * 0.5);
    o.camPitch.kick(body * p.cameraRotGain * side());
    o.camRoll.kick(body * p.cameraRotGain * side());
    return body;
  }

  /**
   * The cattle grid: a fast run of small knocks while `share` (0..1) of the wheels are on the bars, which the springs turn into a buzz.
   * Unlike the ground jolts it shows when you're on board, and it isn't added to `jolts` (the ride sounds make their own).
   */
  gridJolts(dt: number, speed: number, share: number, pitch: number): void {
    const p = this.params;
    const { rate, size } = gridRumble(speed, share, pitch, p);
    if (rate <= 0) {
      this.gridPhase = 0;
      return;
    }
    this.gridPhase += rate * dt;
    const o = this.osc;
    const r = this.random;
    while (this.gridPhase >= 1) {
      this.gridPhase -= 1;
      const k = size * (0.7 + r() * 0.6);
      const sign = this.gridPhase < 0.5 ? 1 : -1;
      o.heave.kick(k * p.heaveGain * sign);
      o.pitch.kick(k * p.pitchGain * 0.6 * (r() < 0.5 ? -1 : 1));
      o.roll.kick(k * p.rollGain * (r() < 0.5 ? -1 : 1));
      o.barsX.kick(k * p.barsGain * 0.5 * (r() < 0.5 ? -1 : 1));
      o.barsRoll.kick(k * p.barsRotGain * 0.5 * (r() < 0.5 ? -1 : 1));
      o.camY.kick(k * p.cameraGain * sign);
      o.camPitch.kick(k * p.cameraRotGain * (r() < 0.5 ? -1 : 1));
      o.camRoll.kick(k * p.cameraRotGain * (r() < 0.5 ? -1 : 1));
    }
  }

  /** A sudden shock through the whole machine and the rider (an electric fence's zap): one big kick of `size` pulse kicks in every direction. */
  zap(size: number): void {
    const p = this.params;
    const o = this.osc;
    const r = this.random;
    const sign = (): number => (r() < 0.5 ? -1 : 1);
    o.heave.kick(size * p.heaveGain * 1.2);
    o.pitch.kick(size * p.pitchGain * sign());
    o.roll.kick(size * p.rollGain * sign());
    o.barsX.kick(size * p.barsGain * sign());
    o.barsRoll.kick(size * p.barsRotGain * sign());
    o.camY.kick(size * p.cameraGain);
    o.camPitch.kick(size * p.cameraRotGain * sign());
    o.camRoll.kick(size * p.cameraRotGain * sign());
  }

  /**
   * Uneven ground: a jolt every so many metres, harder with speed, mostly small
   * with the odd big one. They land between physics bumps, which the terrain is
   * too smooth to give at this scale.
   */
  groundJolts(dt: number, speed: number): void {
    const p = this.params;
    if (speed < 0.3 || p.groundGain <= 0) return;
    this.groundDistance += speed * dt;
    const spacing = 1 / p.groundJoltsPerMetre;
    const size = p.groundGain * Math.min(1.5, speed / p.groundFullSpeed);
    const o = this.osc;
    const r = this.random;
    const sign = (): number => (r() < 0.5 ? -1 : 1);
    while (this.groundDistance >= spacing) {
      this.groundDistance -= spacing * (0.5 + r());
      const k = size * (0.3 + r() * r() * 1.7);
      this.jolts.push(k / p.groundGain);
      o.heave.kick(k * p.heaveGain * sign());
      o.pitch.kick(k * p.pitchGain * sign());
      o.roll.kick(k * p.rollGain * sign());
      o.barsX.kick(k * p.barsGain * 0.5 * sign());
      o.barsRoll.kick(k * p.barsRotGain * 0.5 * sign());
      o.camY.kick(k * p.cameraGain * sign());
      o.camPitch.kick(k * p.cameraRotGain * sign());
      o.camRoll.kick(k * p.cameraRotGain * sign());
    }
  }

  integrate(h: number): void {
    const p = this.params;
    const o = this.osc;
    o.heave.step(h, p.heaveFreq, p.heaveDamping);
    o.pitch.step(h, p.pitchFreq, p.pitchDamping);
    o.roll.step(h, p.rollFreq, p.rollDamping);
    o.torque.step(h, p.torqueFreq, p.torqueDamping);
    o.mountRoll.step(h, p.mountFreq, p.mountDamping);
    o.mountPitch.step(h, p.mountFreq * 0.85, p.mountDamping);
    o.barsX.step(h, p.barsFreq, p.barsDamping);
    o.barsY.step(h, p.barsFreq * 1.13, p.barsDamping);
    o.barsYaw.step(h, p.barsFreq * 0.8, p.barsDamping);
    o.barsRoll.step(h, p.barsFreq * 0.9, p.barsDamping);
    o.camX.step(h, p.cameraFreq, p.cameraDamping);
    o.camY.step(h, p.cameraFreq * 1.2, p.cameraDamping);
    o.camZ.step(h, p.cameraFreq * 0.9, p.cameraDamping);
    o.camPitch.step(h, p.cameraFreq * 1.1, p.cameraDamping);
    o.camRoll.step(h, p.cameraFreq * 0.85, p.cameraDamping);
  }
}
