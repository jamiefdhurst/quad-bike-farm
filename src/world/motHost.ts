// The MOT at Hollis Motors in the running game (farm/mot.ts has the rules): park a Tor or Crag square in the painted bay, get out and press E on the
// clipboard by the east door. The garage takes the money from the tin and goes over it for a while; when the time is up it reads the vehicle's own
// faults and wear, hands over the sheet, and the result goes in the farm's MOT log and Amy's logbook. VillageHost builds it and calls update();
// the debug panel and the console use the debug* methods.

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { thePhrase } from '../vehicle/names.ts';
import { MOT_PARAMS, MOT_PARAM_RANGES, MotLog, canMot, inBay, inspect, readCondition, sheetLines, whyNotTest, ITEM_NAMES, type MotParams, type MotUnit, type Sheet } from '../farm/mot.ts';
import { MotSheet } from './motView.ts';
import { pounds } from './villageShop.ts';

/** The garage's prompt: what it is doing, or what pressing does. */
type MotPrompt = { info: string } | { action: string };

/** A vehicle as the garage reads it: which model, its spec, whether its engine runs, and where it is parked. */
export interface MotVehicle extends MotUnit {
  id: string;
  model: string;
  name: string;
  spec?: { landRover?: unknown } | null;
  quad: MotUnit['quad'] & { speed: number, position: { x: number, z: number }, yaw: number };
  engine: MotUnit['engine'] & { isRunning: boolean };
}

/** A girl as the garage reads her: where she is, whether she can remark, and her voice. */
interface MotGirl {
  root: { position: { x: number, z: number } };
  availability(): { canRemark: boolean };
  voice: { say(key: string, opts?: { chance?: number }): unknown };
}

/** The game, as the garage reads it. */
export interface MotGame {
  interaction: { add(item: object): unknown };
  player: { isRiding: boolean };
  units: MotVehicle[];
  market: { purse: number, spend(n: number): boolean };
  villageHost: { chink(): void };
  farm?: { day: number } | null;
  notebook?: { note(unit: { name: string }, what: { kind: 'mot', passed: boolean, fails: string[] }, opts: { saw: boolean }): void } | null;
  saveFarm?: () => void;
  companions: MotGirl[];
}

/** The village's set pieces the garage uses: the bay, the clipboard's proxy and the garage's turn. */
export interface MotProps {
  motBay: { x: number, z: number, yaw: number };
  motProxy: { mesh: THREE.Object3D };
  shape: { garage: { yaw: number } };
}

/** A test under way: the vehicle, the seconds left and what was paid. */
interface MotRun { unit: MotVehicle; left: number; paid: number }

export class MotHost {
  declare g: MotGame;
  declare props: MotProps;
  declare params: MotParams;
  declare log: MotLog;
  declare sheet: MotSheet;
  declare run: MotRun | null;
  declare bay: MotProps['motBay'];

  constructor(game: MotGame, props: MotProps) {
    this.g = game;
    this.props = props;
    this.params = MOT_PARAMS;
    registerTuning(TUNE.world, 'MOT', this.params, MOT_PARAM_RANGES);
    this.log = new MotLog(this.params);
    this.sheet = new MotSheet();
    this.run = null; // { unit, left, paid }
    this.bay = props.motBay;
    game.interaction.add({
      target: props.motProxy.mesh,
      isAvailable: () => !game.player.isRiding,
      prompt: () => this.prompt(),
      feedback: 'paper', // the clipboard comes off its nail; the sheet and the girls' remark show the rest
      interact: () => this.start(),
    });
  }

  /** The Tor or Crag sat in the bay now: parked and square in it. */
  inTheBay(): MotVehicle | null {
    for (const u of this.g.units) {
      if (!canMot(u.spec)) continue;
      const q = u.quad;
      if (Math.abs(q.speed) < 0.6 && inBay({ x: q.position.x, z: q.position.z, yaw: q.yaw }, this.bay, this.params)) return u;
    }
    return null;
  }

  why(unit: MotVehicle | null = this.inTheBay(), purse: number = this.g.market.purse): string | null {
    return whyNotTest({ spec: unit?.spec, onBay: !!unit, purse, busy: !!this.run, running: !!unit?.engine.isRunning }, this.params);
  }

  prompt(): MotPrompt {
    if (this.run) return { info: `The garage is going over ${thePhrase(this.run.unit.model)} (${Math.ceil(this.run.left)} s)` };
    const unit = this.inTheBay();
    const why = this.why(unit);
    if (why) return { info: why };
    if (!unit) throw new TypeError('No vehicle in the MOT bay');
    return { action: `Have ${thePhrase(unit.model)} MOT tested for ${pounds(this.params.price)}` };
  }

  /** Pays and starts the test on the Tor or Crag in the bay. True if it began. */
  start({ free = false }: { free?: boolean } = {}): boolean {
    const unit = this.inTheBay();
    if (this.why(unit, free ? Infinity : this.g.market.purse) || !unit) return false;
    if (!free && !this.g.market.spend(this.params.price)) return false;
    this.run = { unit, left: this.params.testSeconds, paid: free ? 0 : this.params.price };
    this.sheet.hide();
    if (!free) this.g.villageHost.chink();
    return true;
  }

  /** The vehicle left the bay or the engine was started: the garage gives the money back. */
  abort(refund = true): void {
    if (!this.run) return;
    if (refund && this.run.paid) this.g.market.purse += this.run.paid;
    this.run = null;
  }

  /** Reads the vehicle, writes the sheet and tells the farm. Returns the sheet. */
  finish(unit: MotVehicle): Sheet {
    const g = this.g;
    const day = g.farm?.day ?? 1;
    const sheet = inspect(readCondition(unit), this.params);
    this.log.record(unit.id, day, sheet);
    this.sheet.show(sheetLines(thePhrase(unit.model), sheet, day, this.params), sheet.passed);
    g.notebook?.note(unit, { kind: 'mot', passed: sheet.passed, fails: sheet.fails.map((f) => ITEM_NAMES[f].toLowerCase()) }, { saw: true });
    this.remark(sheet.passed ? 'motPass' : 'motFail');
    g.saveFarm?.();
    return sheet;
  }

  /** The nearer girl has her say, if she is stood about. */
  remark(key: string): void {
    const g = this.g;
    const at = this.props.motProxy.mesh.getWorldPosition(new THREE.Vector3());
    let best: MotGirl | null = null;
    let bd = 25;
    for (const c of g.companions) {
      const d = Math.hypot(c.root.position.x - at.x, c.root.position.z - at.z);
      if (d < bd && c.availability().canRemark) {
        best = c;
        bd = d;
      }
    }
    best?.voice.say(key, { chance: 1 });
  }

  /** Where you stand to read the clipboard: before it on the forecourt. */
  stand(): { x: number, z: number } {
    const at = this.props.motProxy.mesh.getWorldPosition(new THREE.Vector3());
    const face = Math.cos(this.props.shape.garage.yaw) > 0 ? 1 : -1; // the way the garage faces: south, onto its forecourt
    return { x: at.x, z: at.z + face * 1.4 };
  }

  /** Whether the latest test of this model failed (the girls mind it). */
  failed(specId: string): boolean {
    return this.log.failed(specId);
  }

  update(dt: number): void {
    this.sheet.update(dt);
    if (!this.run) return;
    const u = this.run.unit;
    if (u.engine.isRunning || this.inTheBay() !== u) return this.abort();
    this.run.left -= dt;
    if (this.run.left > 0) return;
    this.run = null;
    this.finish(u);
  }

  toJSON(): ReturnType<MotLog['toJSON']> {
    return this.log.toJSON();
  }

  restore(saved: unknown): void {
    this.log.restore(saved);
  }

  /** The debug panel and the console: the sheet for the vehicle now, without paying or waiting. Returns the sheet, or null if none is in the bay. */
  debugTest(unit: MotVehicle | null = this.inTheBay()): Sheet | null {
    if (!unit || !canMot(unit.spec)) return null;
    this.run = null;
    return this.finish(unit);
  }

  /** Forgets every test and certificate (the debug panel and the console). */
  debugForget(): void {
    this.log = new MotLog(this.params);
    this.sheet.hide();
    this.abort();
  }

  describe(): string {
    return [...new Set(this.g.units.filter((u) => canMot(u.spec)).map((u) => u.id))]
      .map((id) => `${thePhrase(id)}: ${this.log.describe(id, this.g.farm?.day ?? 1)}`)
      .join('; ') || 'no Tor or Crag on this farm';
  }
}
