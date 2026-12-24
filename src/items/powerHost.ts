// The batteries, the booster pack, the bench charger and the generator in the running game: lifting a battery out, carrying it, putting it
// on the charger or back in its vehicle, and the diesel set that powers the charger and the barn bulb (items/battery.ts, items/boosterPack.ts,
// workshop/charger.ts, items/generator.ts). game.ts builds this, keeps the things it makes (batteries, charger, boosterPack, generator) on
// itself for the other features to read. updateCharger() and updateGenerator() are run each frame by their features
// (items/chargerFeature.ts, items/generatorFeature.ts).

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { stream } from '../core/random.ts';
import { BatteryItem, hasBattery, type BatteryUnit } from './battery.ts';
import { BoosterPack, BOOSTER_ID, DEFAULT_BOOSTER_PARAMS, BOOSTER_PARAM_RANGES, boostStep, packOvernight, type BoostedEngine } from './boosterPack.ts';
import { Charger, CHARGER_PARAM_RANGES } from '../workshop/charger.ts';
import { buildChargerModel, CHARGER_SLOT } from '../workshop/chargerModel.ts';
import { GeneratorAudio, type GeneratorHub } from '../audio/generatorAudio.ts';
import { Generator, GENERATOR_PARAM_RANGES } from './generator.ts';
import { buildGeneratorModel, GENERATOR_SIZE, GENERATOR_EXHAUST, type GeneratorModel } from './generatorModel.ts';
import { ExhaustSmoke, DEFAULT_SMOKE_PARAMS } from '../effects/exhaustSmoke.ts';
import { barnFrame, barnLocal, type BarnData } from '../world/barn.ts';
import type { ItemWorld, ItemInteraction, ItemPhysics, ItemRapier } from './itemShapes.ts';
import type { JerryCan } from './jerryCan.ts';

/** A battery or the booster pack: the batteries map keeps both, so carrying and the charger treat them alike. */
export type Pack = BatteryItem | BoosterPack;

/** A vehicle, as its battery and the pack read it. */
export interface PowerUnit extends BatteryUnit {
  engine: BatteryUnit['engine'] & BoostedEngine;
  quad: NonNullable<BatteryUnit['quad']> & { position: { x: number, z: number } };
}

/** A spot on the bench or by the barn, facing `yaw`. */
interface Spot {
  x: number;
  z: number;
  yaw: number;
}

/** The game, as the power reads it. The fields it makes are optional, as they are not there until it has made them. */
export interface PowerGame {
  seed: number;
  scene: THREE.Object3D;
  world: ItemWorld & {
    layout: { barn: BarnData, benchCharger: { x: number, z: number, yaw?: number }, bench: { x: number, z: number, height: number }, benchPack: Spot, generator: Spot };
    groundHeightAt(x: number, z: number): number;
    indoor(x: number, z: number): number;
  };
  physics: ItemPhysics;
  RAPIER: ItemRapier;
  interaction: ItemInteraction;
  units: PowerUnit[];
  camera: THREE.Object3D;
  player: { position: THREE.Vector3, yaw: number };
  hud: { toast(text: string, seconds?: number): void, setStatus(text: string): void };
  handsFull: boolean;
  can: JerryCan;
  audioHub: GeneratorHub;
  wind: { x: number, z: number };
  companions: { availability(): { canRemark: boolean }, root: { position: THREE.Vector3 }, voice: { say(key: string, how?: { chance?: number }): void } }[];
  notice(kind: string, at: { x: number, y: number, z: number }, how: { key: string, strength: number }): void;
  eHeld?: number;
  batteries?: Map<string, Pack>;
  charger?: Charger;
  boosterPack?: BoosterPack;
  generator?: Generator;
  generatorAt?: { x: number, y: number, z: number };
  generatorSmoke?: ExhaustSmoke;
}

export class PowerHost {
  declare g: PowerGame;
  declare boosterParams: typeof DEFAULT_BOOSTER_PARAMS;
  declare chargerModel: ReturnType<typeof buildChargerModel>;
  declare generatorAudio: GeneratorAudio;
  declare generatorModel: GeneratorModel;
  declare generatorSmokeTop: THREE.Vector3;
  declare generatorSmokeBudget: number;
  declare generatorNoVel: { x: number, y: number, z: number };
  declare generatorClock: number;
  declare generatorPuffs: () => number;

  constructor(game: PowerGame) {
    this.g = game;
    this.generatorPuffs = stream(game.seed, 'generatorPuffs'); // how long each puff from its stack lasts
  }

  // What setUpBatteries and setUpGenerator make, which everything after them reads.
  batteries(): Map<string, Pack> {
    const b = this.g.batteries;
    if (!b) throw new TypeError('the batteries are not set up yet (setUpBatteries)');
    return b;
  }

  charger(): Charger {
    const c = this.g.charger;
    if (!c) throw new TypeError('the charger is not set up yet (setUpBatteries)');
    return c;
  }

  pack(): BoosterPack {
    const p = this.g.boosterPack;
    if (!p) throw new TypeError('the booster pack is not set up yet (setUpBatteries)');
    return p;
  }

  generator(): Generator {
    const gen = this.g.generator;
    if (!gen) throw new TypeError('the generator is not set up yet (setUpGenerator)');
    return gen;
  }

  /** Where the generator stands, its stack's height: set up with it. */
  generatorAt(): { x: number, y: number, z: number } {
    const at = this.g.generatorAt;
    if (!at) throw new TypeError('the generator is not set up yet (setUpGenerator)');
    return at;
  }

  /** The bench charger and the batteries: every vehicle with a starter has a battery that can come out (items/battery.ts). */
  setUpBatteries(): void {
    const L = this.g.world.layout;
    this.g.batteries = new Map(); // by vehicle id, made when the battery first comes out
    const charger = new Charger();
    this.g.charger = charger;
    this.boosterParams = { ...DEFAULT_BOOSTER_PARAMS };
    registerTuning(TUNE.items, 'Booster pack', this.boosterParams, BOOSTER_PARAM_RANGES);
    this.setUpBoosterPack();
    registerTuning(TUNE.items, 'Battery charger', charger.params, CHARGER_PARAM_RANGES);
    const built = buildChargerModel();
    this.chargerModel = built;
    const top = this.g.world.heightAt(L.benchCharger.x, L.benchCharger.z) + L.bench.height;
    built.group.position.set(L.benchCharger.x, top, L.benchCharger.z);
    built.group.rotation.y = L.benchCharger.yaw ?? 0; // it faces the bay, turned with the barn
    this.g.scene.add(built.group);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(CHARGER_SLOT.x / 2, 0.12, 0.02);
    built.group.add(proxy);
    this.g.interaction.add({
      target: proxy,
      priority: 1, // it sits on the bench, whose box would otherwise be hit first
      isAvailable: () => !!this.heldBattery() || (!!this.chargedBattery() && !this.g.handsFull),
      prompt: () => {
        const held = this.heldBattery();
        if (held) return this.charger().busy ? { text: 'The charger already has a battery on   ·   [G] put it down' } : `Put the ${held.name} on the charger${this.generator().powered ? '' : ' (it needs the generator running)'}`;
        return `Pick up the ${this.onCharger().name}`;
      },
      feedback: () => (this.heldBattery() ? 'putDown' : 'pickUp'),
      interact: () => {
        const held = this.heldBattery();
        if (held && !this.charger().busy) this.putOnCharger(held);
        else if (!held && !this.g.handsFull) this.pickUpBattery(this.onCharger());
      },
    });
  }

  /** The next morning: a battery that was on the charger is on it still and has had all night; any other loose one is left on the floor by the bench. */
  restoreBatteries(saved: Record<string, { where?: string } | undefined> = {}): void {
    const L = this.g.world.layout;
    let n = 0;
    for (const unit of this.g.units) {
      if (!unit.engine.batteryOut) continue;
      const b = this.batteryOf(unit);
      if (saved[unit.id]?.where === 'charger' && !this.charger().busy) {
        this.putOnCharger(b);
        unit.engine.battery = 1;
        this.charger().full = true;
      } else {
        const bench = barnLocal(L).bench; // on the floor in front of the bench, along it
        const spot = barnFrame(L).toWorld(bench.x - 1.4 + n * 0.4, bench.z + 0.85);
        b.putDown(new THREE.Vector3(spot.x, 0, spot.z), 0.3 * n);
        n++;
      }
    }
  }

  /** The next morning: the pack has lost a little sitting about; if it was on the charger it is on it still, and full. */
  restoreBoosterPack(saved: { charge?: number, where?: string } | null | undefined): void {
    if (!saved) return;
    const pack = this.pack();
    pack.engine.battery = packOvernight(saved.charge ?? 1, this.boosterParams);
    if (saved.where === 'charger' && !this.charger().busy) {
      this.putOnCharger(pack);
      pack.engine.battery = 1;
      this.charger().full = true;
    }
  }

  /** Where a unit's battery is, in words (the debug panel). */
  batteryWhere(unit: { id: string }): string {
    const b = this.batteries().get(unit.id);
    return !b?.out ? 'in the vehicle' : b.held ? 'in your hands' : b.where === 'charger' ? 'on the bench charger' : 'loose, out of the vehicle';
  }

  describeBoosterPack(): string {
    const p = this.pack();
    return `${Math.round(p.engine.battery * 100)}%, ${p.held ? 'in your hands' : p.where === 'charger' ? 'on the charger' : 'loose'}`;
  }

  /** The panel's and the console's pack setting: its charge, 0 to 1. */
  debugBoosterCharge(v: number): void {
    this.pack().engine.battery = Math.max(0, Math.min(1, v));
  }

  describeCharger(): string {
    const b = this.chargedBattery();
    return b ? `${b.name} at ${Math.round(b.engine.battery * 100)}%${this.charger().full ? ', full' : ''}` : 'empty';
  }

  debugBatteryOut(unit: PowerUnit): void {
    if (!hasBattery(unit)) return this.g.hud.toast('It has no battery to take out');
    const b = this.batteryOf(unit);
    if (b.out) return;
    const q = unit.quad.position;
    b.putDown({ x: q.x + 1.6, z: q.z }, 0.4);
  }


  debugBatteryIn(unit: PowerUnit): void {
    if (this.batteries().get(unit.id)?.out) this.batteryIn(unit);
  }

  debugChargerClear(): void {
    const b = this.chargedBattery();
    if (b) this.pickUpBattery(b);
  }

  /** The debug panel's and the console's generator buttons call the real game methods. */
  describeGenerator(): string {
    return `${this.generator().describe()}; the barn bulb is ${this.generator().powered ? 'on' : 'off'}${this.charger().busy ? ', the charger is drawing on it' : ''}`;
  }

  debugGeneratorPull(): void {
    const r = this.pullGenerator('debug');
    this.g.hud.toast(r === null ? (this.generator().running ? 'It is already running' : 'A pull is in hand') : r === 'caught' ? 'The generator catches' : r === 'dry' ? 'Empty tank' : 'It coughs');
  }

  debugGeneratorFuel(litres: number): void {
    if (this.generator().running) this.switchGeneratorOff();
    this.generator().fuel = Math.max(0, Math.min(this.generator().params.tank, litres));
  }

  /** The battery on the charger, or null. */
  chargedBattery(): Pack | null {
    const charger = this.charger();
    return charger.busy && charger.unitId !== null ? this.batteries().get(charger.unitId) ?? null : null;
  }

  /** The battery on the charger, which the charger's prompt reads only when there is one. */
  onCharger(): Pack {
    const b = this.chargedBattery();
    if (!b) throw new TypeError('no battery is on the charger');
    return b;
  }

  /** The battery in your hands, or null. */
  heldBattery(): Pack | null {
    for (const b of this.g.batteries?.values() ?? []) if (b.held) return b;
    return null;
  }

  /** The battery in your hands, which the prompts and keys for a battery read only when you have one. */
  inHand(): Pack {
    const b = this.heldBattery();
    if (!b) throw new TypeError('no battery in your hands');
    return b;
  }

  /** The unit's battery item, made on first use. */
  batteryOf(unit: PowerUnit): Pack {
    const batteries = this.batteries();
    let b = batteries.get(unit.id);
    if (!b) {
      const made = new BatteryItem({ scene: this.g.scene, world: this.g.world, unit });
      b = made;
      batteries.set(unit.id, made);
      this.g.interaction.add({
        target: made.proxy,
        isAvailable: () => made.out && !made.held && !this.g.handsFull,
        prompt: () => `Pick up the ${made.name}`,
        feedback: 'pickUp',
        interact: () => this.pickUpBattery(made),
      });
    }
    return b;
  }

  pickUpBattery(b: Pack): void {
    if (this.charger().holds(b.unitId)) {
      this.charger().take();
      this.chargerModel.set({});
    }
    b.pickUp(this.g.camera);
  }

  /** Lifts a unit's battery out into your hands (the bench job). */
  batteryOut(unit: PowerUnit): boolean {
    if (!hasBattery(unit)) return false;
    this.pickUpBattery(this.batteryOf(unit));
    return true;
  }

  /** Fits the battery you hold into its vehicle (the bench job, or E at the vehicle). */
  batteryIn(unit: { id: string }): boolean {
    const b = this.batteries().get(unit.id);
    if (!b?.out) return false;
    if (this.charger().holds(unit.id)) this.charger().take();
    if (!('fit' in b)) throw new TypeError('the booster pack is not a vehicle\'s battery to fit');
    b.fit();
    return true;
  }

  /** The booster pack lies on the workbench with a full charge; it is in the `batteries` map so carrying and the charger treat it as one (items/boosterPack.ts). */
  setUpBoosterPack(): void {
    const L = this.g.world.layout;
    const pack = new BoosterPack({ scene: this.g.scene, world: this.g.world });
    this.batteries().set(BOOSTER_ID, pack);
    this.g.boosterPack = pack;
    pack.putDown(new THREE.Vector3(L.benchPack.x, 0, L.benchPack.z), L.benchPack.yaw, this.g.world.heightAt(L.benchPack.x, L.benchPack.z) + L.bench.height);
    this.g.interaction.add({
      target: pack.proxy,
      priority: 1, // it sits on the bench, whose box would otherwise be hit first
      isAvailable: () => !this.g.handsFull && pack.where === 'loose',
      prompt: () => 'Pick up the booster pack',
      feedback: 'pickUp',
      interact: () => this.pickUpBattery(pack),
    });
  }

  /** Holding E at a vehicle with the booster pack in your hands: pushes charge into its battery, up to starting. True while it flows. */
  boostWithPack(unit: PowerUnit, dt: number): boolean {
    const how = boostStep(this.pack().engine, unit.engine, dt, this.boosterParams);
    const held = (this.g.eHeld ?? 0) + dt;
    this.g.eHeld = held;
    if (how === 'boosting') {
      this.g.hud.setStatus(`Boosting the ${unit.label}: battery ${Math.round(unit.engine.battery * 100)}%, pack ${Math.round(this.pack().engine.battery * 100)}%`);
    } else if (held < 0.6) {
      const why = { out: `The ${unit.label} has no battery in it`, running: `The ${unit.label} is running: switch it off first`, enough: `The ${unit.label} has enough to start on`, flat: 'The booster pack is flat: put it on the charger' };
      this.g.hud.toast(why[how], 2.5);
    }
    return how === 'boosting';
  }

  batteryPrompt(unit: PowerUnit): string | { text: string } | { action: string, hold: boolean, keys: [string, string][] } {
    const b = this.inHand();
    if (b.unitId === BOOSTER_ID) {
      if (unit.engine.batteryOut) return { text: `The ${unit.label} has no battery in it   ·   [G] put the pack down` };
      return { action: `Boost the ${unit.label} from the pack (${Math.round(b.engine.battery * 100)}%)`, hold: true, keys: [['G', 'Put the pack down']] };
    }
    if (b.unitId !== unit.id) return { text: `That is the ${b.name}, not the ${unit.label}'s   ·   [G] put it down` };
    if (unit.engine.isRunning || unit.engine.state === 'cranking') return { text: `Switch the ${unit.label} off first   ·   [G] put the battery down` };
    return `Fit the battery in the ${unit.label}   ·   [G] put it down`;
  }

  fitHeldBattery(unit: PowerUnit): void {
    const b = this.inHand();
    if (b.unitId !== unit.id || unit.engine.isRunning || unit.engine.state === 'cranking') return;
    this.batteryIn(unit);
    this.g.hud.toast(unit.engine.battery >= 0.9 ? `The ${unit.label} battery is back in, fully charged` : `The ${unit.label} battery is back in, though it is not fully charged`);
  }

  putBatteryDown(): void {
    const b = this.inHand();
    const p = this.g.player.position;
    const yaw = this.g.player.yaw;
    b.putDown(new THREE.Vector3(p.x - Math.sin(yaw) * 0.7, 0, p.z - Math.cos(yaw) * 0.7), yaw);
  }

  putOnCharger(b: Pack): void {
    const g = this.chargerModel.group;
    const at = g.localToWorld(new THREE.Vector3(CHARGER_SLOT.x, 0.006, CHARGER_SLOT.z));
    b.setOnCharger(at, g.rotation.y);
    this.charger().put(b.unitId, b.engine);
  }

  /** The charger working: the needle and lamps follow the battery on it. */
  updateCharger(dt: number): void {
    const b = this.chargedBattery();
    // It runs off the generator: with that off, the lamps are dark and nothing charges.
    const live = this.generator().powered;
    if (this.charger().update(live ? dt : 0, b?.engine) === 'full') this.g.hud.toast(`The charger light has gone green: the ${b?.name} is full`);
    this.chargerModel.set({ level: live ? b?.engine.battery ?? 0 : 0, charging: !!b && live, full: this.charger().full });
  }

  // The generator ----------------------------------------------------------------

  /** The diesel set outside the barn door (items/generator.ts): it powers the barn bulb and the bench charger, and is off every morning. */
  setUpGenerator(): void {
    const L = this.g.world.layout.generator;
    const generator = new Generator(undefined, stream(this.g.seed, 'generatorCord')); // whether a pull of the cord catches
    this.g.generator = generator;
    registerTuning(TUNE.items, 'Generator', generator.params, GENERATOR_PARAM_RANGES);
    this.generatorAudio = new GeneratorAudio(this.g.audioHub);
    const built = buildGeneratorModel();
    this.generatorModel = built;
    const y = this.g.world.heightAt(L.x, L.z);
    built.group.position.set(L.x, y, L.z);
    built.group.rotation.y = L.yaw;
    this.g.scene.add(built.group);
    this.g.generatorAt = { x: L.x, y: y + 0.4, z: L.z };
    // A thin grey-blue puff from the stack while it runs: a few a second, thicker for the first seconds after it catches and with the charger on.
    this.g.generatorSmoke = new ExhaustSmoke(this.g.scene, (x: number, z: number) => this.g.world.groundHeightAt(x, z), { ...DEFAULT_SMOKE_PARAMS, startSize: 0.07, endSize: 1.1, lifeMin: 1.4, lifeMax: 3, buoyancy: 0.5, opacity: 1.7, tint: '#d8e0ea' }, stream(this.g.seed, 'generatorSmoke'));
    built.group.updateMatrixWorld(true);
    this.generatorSmokeTop = built.group.localToWorld(new THREE.Vector3(GENERATOR_EXHAUST.x, GENERATOR_EXHAUST.y, GENERATOR_EXHAUST.z));
    this.generatorSmokeBudget = 0;
    this.generatorNoVel = { x: 0, y: 0, z: 0 };
    this.generatorClock = 0;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(GENERATOR_SIZE.x, GENERATOR_SIZE.y, GENERATOR_SIZE.z), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = GENERATOR_SIZE.y / 2;
    built.group.add(proxy);
    // A set that cannot be walked through.
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), L.yaw);
    this.g.physics.createCollider(
      this.g.RAPIER.ColliderDesc.cuboid(GENERATOR_SIZE.x / 2, GENERATOR_SIZE.y / 2, GENERATOR_SIZE.z / 2).setTranslation(L.x, y + GENERATOR_SIZE.y / 2, L.z).setRotation(q),
    );
    this.g.interaction.add({
      target: proxy,
      isAvailable: () => !this.g.handsFull || !!this.g.can.held,
      prompt: () => this.generatorPrompt(),
      feedback: 'own',
      interact: () => {
        if (this.g.can.held) return;
        if (generator.running) this.switchGeneratorOff();
        else this.pullGenerator();
      },
      hold: (dt) => this.pourIntoGenerator(dt),
      holdSound: () => ({ sound: 'pourPetrol', full: this.generator().fuel / this.generator().params.tank }), // diesel from the can (#2230)
    });
  }

  generatorPrompt(): string | { text: string } {
    const g = this.generator();
    const fuel = `${g.fuel.toFixed(1)} / ${g.params.tank} L`;
    if (this.g.can.held) {
      if (g.running) return { text: `The generator is running: switch it off before you refuel it (${fuel})` };
      if (this.g.can.diesel < 0.5 || this.g.can.litres < 0.01) return { text: `The generator takes red diesel: this can has ${this.g.can.litres < 0.01 ? 'nothing in it' : 'petrol in it'}` };
      if (g.space < 0.01) return { text: `The generator's tank is full (${fuel})` };
      return { text: `Hold [E] to fill the generator with diesel (${fuel})` };
    }
    if (g.running) return `Switch the generator off (${fuel})`;
    return g.fuel <= 0 ? 'Pull the cord (the tank looks empty)' : `Pull the cord to start the generator (${fuel})`;
  }

  /** Holding E with a can: red diesel into the generator's tank, while it is off. */
  pourIntoGenerator(dt: number): boolean {
    const g = this.generator();
    if (!this.g.can.held || g.running || this.g.can.diesel < 0.5 || g.space < 0.01) return false;
    const poured = g.add(this.g.can.take(Math.min(g.params.pourRate * dt, g.space)), this.g.can.diesel);
    return poured > 0;
  }

  /** A pull of the cord, by you or a girl. Returns what came of it ('caught', 'coughed', 'dry' or null if one was in hand). */
  pullGenerator(by = 'you'): 'caught' | 'coughed' | 'dry' | null {
    const g = this.generator();
    const result = g.pull();
    const at = this.generatorAt();
    if (result === 'caught') {
      this.generatorAudio.catch(at);
      this.g.notice('engineStart', at, { key: 'generator', strength: 1 });
      this.g.hud.toast('The generator catches');
    } else if (result === 'coughed' || result === 'dry') {
      this.generatorAudio.crank(at, result === 'dry');
      if (by === 'you') this.g.hud.toast(result === 'dry' ? 'Nothing happens: the tank is empty' : 'It coughs and dies. Pull again');
    }
    return result;
  }

  switchGeneratorOff(): void {
    if (!this.generator().stop()) return;
    this.generatorAudio.stop(this.generatorAt());
    this.g.hud.toast('The generator is off');
  }

  /** The set running: fuel burning (more with the charger on), its sound and shake, and the dial on its panel. */
  updateGenerator(dt: number): void {
    const g = this.generator();
    this.generatorClock += dt;
    if (g.update(dt, this.charger().busy ? 1 : 0) === 'stalled') {
      this.generatorAudio.stop(this.generatorAt(), true);
      this.g.notice('stall', this.generatorAt(), { key: 'generator', strength: 1 });
      this.g.hud.toast('The generator has run out of diesel');
      const near = this.g.companions.filter((c) => c.availability().canRemark && c.root.position.distanceTo(this.g.camera.position) < 30);
      near[0]?.voice.say('generatorOut', { chance: 0.9 });
    }
    if (g.running) {
      this.generatorAudio.ensureLoop(this.generatorAt());
      this.generatorAudio.update(this.generatorAt(), this.g.world.indoor(this.g.camera.position.x, this.g.camera.position.z));
    }
    // The smoke: puffs from the stack leaning downwind, the first few seconds after it catches the thickest.
    const sm = this.g.generatorSmoke;
    if (!sm) throw new TypeError('the generator is not set up yet (setUpGenerator)');
    sm.params.windX = this.g.wind.x;
    sm.params.windZ = this.g.wind.z;
    const choke = g.running ? Math.max(0, 1 - g.ranFor / 4) : 0;
    this.generatorSmokeBudget = Math.min(this.generatorSmokeBudget + (g.running ? 3 + 5 * choke + 3 * (this.charger().busy ? 1 : 0) : 0) * dt, 3);
    sm.tipPos.copy(this.generatorSmokeTop);
    sm.tipDir.set(0, 1, 0.1);
    while (this.generatorSmokeBudget >= 1) {
      this.generatorSmokeBudget -= 1;
      sm.spawn(0.2 + 0.25 * choke + (g.fuel < g.params.sputterAt ? 0.2 : 0), 0.55 - 0.3 * choke, 0.7 + this.generatorPuffs() * 0.5, this.generatorNoVel, 0);
    }
    sm.simulate(dt);
    this.generatorModel.set({ level: g.level, running: g.running, pull: g.pulling > 0 ? Math.sin((1 - g.pulling / g.params.pullSeconds) * Math.PI) : 0, time: this.generatorClock });
  }
}
