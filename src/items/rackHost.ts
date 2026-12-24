// The loads on the rear racks in the running game: a jerry can or the toolbox set on a farm quad's rack, the strap that holds it, what it
// takes off the quad, and the slide-off when it is loose (vehicle/rackLoad.ts, items/rackStrap.ts). game.ts builds this as `this.rackLoads`,
// keeps the cans and the toolbox themselves on itself; updateRackLoads() runs each frame as a feature on the list (items/rackLoadsFeature.ts).

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { CargoHold } from '../vehicle/cargoHold.ts';
import { DEFAULT_RACK_PARAMS, RACK_PARAM_RANGES, RackLoad, rackEffect, slidePush } from '../vehicle/rackLoad.ts';
import { looseDrive, type DEFAULT_LOOSE_PARAMS } from '../vehicle/looseThings.ts';
import { buildRackStrap, prepareRackStraps } from './rackStrap.ts';
import { keysOf, type ItemInteraction, type ItemWorld } from './itemShapes.ts';
import type { JerryCan } from './jerryCan.ts';
import type { Toolbox } from './toolbox.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import { prop } from '../core/saveData.ts';

/** What goes on a rack: a jerry can or the toolbox. */
type RackItem = JerryCan | Toolbox;
/** The save's names for them, which the save keeps a strapped load under. */
const RACK_KEYS = ['petrolCan', 'premixCan', 'dieselCan', 'toolbox'] as const;
type RackKey = (typeof RACK_KEYS)[number];
const isRackKey = (k: unknown): k is RackKey => RACK_KEYS.some((r) => r === k);

/** A farm quad, as its rack reads it. */
interface RackQuad {
  mugAnchor?: THREE.Object3D | null;
  isTipped: boolean;
  speed: number;
  position: THREE.Vector3;
  model: THREE.Object3D;
  rackLoad: { kg: number, driveFactor: number, brakeFactor: number };
  unit?: { vibration?: { intensity: number } };
}

/** A vehicle, as the racks read it: the real unit, its spec telling a farm quad from the rest. */
type RackUnit = QuadUnit; // the real one the game hands in (#1891)

/** One quad's rack: where the load stands, the hold that slides it, and the strap. */
interface RackKit {
  unit: RackUnit;
  quad: RackQuad;
  anchor: THREE.Object3D;
  hold: CargoHold;
  rack: RackLoad;
  strap: THREE.Object3D | null;
  touched: boolean;
  prev: { vy: number, speed?: number, y?: number } | null;
}

/** The game, as the racks read it. */
export interface RackGame {
  scene: THREE.Object3D;
  world: ItemWorld;
  units: RackUnit[];
  interaction: ItemInteraction;
  player: { isRiding: boolean };
  camera: THREE.Object3D;
  handsFull: boolean;
  toolbox: Toolbox;
  petrolCan: JerryCan;
  premixCan: JerryCan;
  dieselCan: JerryCan;
  teaMugs: Record<string, THREE.Object3D>;
  farm: { save?: Record<string, unknown> | null }; // vehicles, each with its rack, read unchecked
  audioHub: { useCue(name: string): void };
  loose: { p: typeof DEFAULT_LOOSE_PARAMS };
  heldLoad(): object | null;
  updateLooseBed(hold: CargoHold, quad: RackQuad, dt: number): void;
}

export class RackHost {
  declare g: RackGame;
  declare params: typeof DEFAULT_RACK_PARAMS;
  declare kits: RackKit[];

  constructor(game: RackGame) {
    this.g = game;
    this.params = { ...DEFAULT_RACK_PARAMS };
    this.kits = [];
    prepareRackStraps(); // the straps' pieces, made once (#1806)
  }

  /** A quad with a rear rack that takes a load: the farm quads (not the tractor, the UTV, the Tor, the Crag or the cars). */
  hasRackForLoad(unit: RackUnit): boolean {
    const s = unit.spec;
    return !!unit.quad.mugAnchor && !s.tractor && !s.utv && !s.landRover && !s.car;
  }

  /** Which sort of load a thing is for the rack, or null when it will not go on one. */
  rackKind(item: unknown): 'toolbox' | 'can' | null {
    return item === this.g.toolbox ? 'toolbox' : [this.g.petrolCan, this.g.premixCan, this.g.dieselCan].some((c) => c === item) ? 'can' : null;
  }

  /** The can or the toolbox, if that is what this thing is. */
  rackItem(item: unknown): RackItem | null {
    return [this.g.toolbox, this.g.petrolCan, this.g.premixCan, this.g.dieselCan].find((i) => i === item) ?? null;
  }

  /** Whether this can or the toolbox is standing on a rack. */
  onRack(item: object): boolean {
    return this.kits?.some((k) => k.rack.item === item) ?? false;
  }

  /** What to call a thing on the rack in a prompt. */
  rackName(item: unknown): string {
    return item === this.g.toolbox ? 'toolbox' : 'jerry can';
  }

  /** The key a strapped load is kept under in the save, or null. */
  rackSave(unit: RackUnit): RackKey | null {
    const kit = this.kits?.find((k) => k.unit === unit);
    if (!kit?.rack.strapped) return null;
    return RACK_KEYS.find((k) => this.g[k] === kit.rack.item) ?? null;
  }

  /**
   * A place on each rack-carrying quad's rear rack for a jerry can or the toolbox, and a ratchet strap to hold it (vehicle/rackLoad.ts).
   * E with one in your hands sets it on the rack; with it there, a tap on E takes it off and holding E straps it down (or, strapped,
   * undoes the strap and takes it).
   */
  setUpRackLoads(): void {
    registerTuning(TUNE.items, 'Rack loads', this.params, RACK_PARAM_RANGES);
    for (const unit of this.g.units) {
      if (!this.hasRackForLoad(unit)) continue;
      const quad = unit.quad;
      const mugs = quad.mugAnchor;
      if (!mugs?.parent) throw new TypeError('a rack with no mug anchor on the quad'); // hasRackForLoad has just checked it
      const anchor = new THREE.Object3D();
      anchor.name = 'rackLoadAnchor';
      anchor.position.copy(mugs.position);
      mugs.parent.add(anchor);
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
      proxy.position.y = 0.2;
      anchor.add(proxy);
      const hold = new CargoHold({
        scene: this.g.scene,
        ground: (x: number, z: number) => this.g.world.heightAt(x, z),
        anchors: [anchor],
        yawFor: (item: unknown) => (item === this.g.toolbox ? 0 : Math.PI / 2),
        random: quad.luck('tipOut'), // the vehicle's own, as its bed's is
      });
      const kit: RackKit = { unit, quad, anchor, hold, rack: new RackLoad(this.params), strap: null, touched: false, prev: null };
      this.kits.push(kit);
      this.g.interaction.add({
        target: proxy,
        priority: 2, // over a can or the toolbox standing on it, whose own box would otherwise be hit first
        isAvailable: () => !this.g.player.isRiding && !quad.isTipped && (kit.rack.loaded || !!this.rackKind(this.g.heldLoad())),
        prompt: () => this.rackPrompt(kit),
        feedback: () => (kit.rack.loaded ? 'own' : 'putDown'), // the strap has its own click
        interact: () => this.rackPress(kit),
        hold: (dt) => {
          kit.touched = true;
          const done = kit.rack.hold(dt);
          if (done) this.rackDone(kit, done);
          return false;
        },
        holdSound: 'own', // the strap's own click
      });
      // A strapped load kept in the save is back on its rack.
      const key = prop(prop(this.g.farm.save?.vehicles, unit.id), 'rack');
      const item = isRackKey(key) ? this.g[key] : null;
      if (item && !item.held && !this.onRack(item)) {
        this.rackPut(kit, item);
        kit.rack.strapped = true;
        this.rackShowStrap(kit);
      }
    }
  }

  /** Debug panel and console: put the can or toolbox on this quad's rack (loose), strap or unstrap what is there, or clear the rack. */
  debugRack(unit: RackUnit, what: string): string {
    const kit = this.kits?.find((k) => k.unit === unit);
    if (!kit) return 'it has no rack for a load';
    const { rack } = kit;
    if (what === 'clear') {
      if (!rack.loaded) return 'nothing on the rack';
      const item = this.loaded(rack.clear());
      this.rackHideStrap(kit);
      this.rackWeigh(kit);
      item.putDown(item.model.getWorldPosition(new THREE.Vector3()), 0); // down on the ground where it stood
      return 'rack cleared';
    }
    if (what === 'strap') {
      if (!rack.loaded) return 'nothing on the rack to strap';
      rack.strapped = !rack.strapped;
      rack.slide = 0;
      if (rack.strapped) this.rackShowStrap(kit);
      else this.rackHideStrap(kit);
      return rack.strapped ? 'strapped down' : 'strap undone';
    }
    const item = what === 'toolbox' ? this.g.toolbox : this.g.petrolCan;
    if (rack.loaded) return 'the rack is taken';
    if (item.held || this.onRack(item)) return `the ${this.rackName(item)} is in your hands or on another rack`;
    this.rackPut(kit, item);
    return `${this.rackName(item)} on the rack`;
  }

  /** For the panel and console: what is on this quad's rack. */
  rackSummary(unit: RackUnit): string {
    const kit = this.kits?.find((k) => k.unit === unit);
    if (!kit) return 'no rack for a load';
    const { rack } = kit;
    if (!rack.loaded) return 'empty';
    return `${this.rackName(rack.item)}, ${rack.strapped ? 'strapped' : `loose (slide-off ${rack.slide.toFixed(2)})`}, ${rack.kg} kg`;
  }

  rackPrompt(kit: RackKit): string | { text: string, keys?: [string, string][] } {
    const { rack } = kit;
    const held = this.g.heldLoad();
    if (!rack.loaded) return `Put the ${this.rackName(held)} on the rack`;
    const what = this.rackName(rack.item);
    if (Object.values(this.g.teaMugs).some((m) => m.parent === kit.quad.mugAnchor)) return { text: 'There is tea on the rack' };
    if (this.g.handsFull) return { text: `The ${what} is on the rack   ·   [G] put what you are holding down` };
    if (rack.strapped) return { text: `Hold [E] to undo the strap and take the ${what}` };
    return { text: `Hold [E] to strap the ${what} down`, keys: [['E', 'Tap to take it off']] };
  }

  /** E pressed on a rack: a load in your hands goes on, one already there starts a tap or a hold. */
  rackPress(kit: RackKit): void {
    if (!kit.rack.loaded) {
      const item = this.rackItem(this.g.heldLoad());
      const kind = this.rackKind(item);
      if (item && kind && !Object.values(this.g.teaMugs).some((m) => m.parent === kit.quad.mugAnchor)) this.rackPut(kit, item);
      return;
    }
    if (!this.g.handsFull) kit.rack.press();
  }

  /** What a rack held, which only ever has the cans or the toolbox put on it (rackPut). */
  loaded(item: unknown): RackItem {
    const i = this.rackItem(item);
    if (!i) throw new TypeError('the rack held something that is not a can or the toolbox');
    return i;
  }

  /** Draws every part of a load again: the far-detail pass left some out while it stood somewhere far off, and no longer looks at it once it is on a rack. */
  rackShow(item: RackItem): void {
    item.model.traverse((o) => o.layers.set(0));
  }

  /** Stands a held can or the toolbox on the rack, loose. */
  rackPut(kit: RackKit, item: RackItem): void {
    this.rackShow(item);
    kit.hold.load(item);
    kit.rack.put(item, this.rackKind(item));
    kit.prev = null;
    this.rackWeigh(kit);
  }

  /** What the load takes off the quad (and the nothing it takes when the rack is bare). */
  rackWeigh(kit: RackKit): void {
    const kg = kit.rack.kg;
    Object.assign(kit.quad.rackLoad, { kg, ...rackEffect(kg, this.params) });
  }

  rackShowStrap(kit: RackKit): void {
    this.rackHideStrap(kit);
    const strap = buildRackStrap(String(kit.rack.kind)); // (only ever strapped with something on it; an empty rack's null kind gets the can's)
    kit.strap = strap;
    kit.anchor.add(strap);
    const item = this.loaded(kit.rack.item);
    const m = item.model;
    delete m.userData.loose; // righted, and straight, under the strap
    m.position.set(0, 0, 0);
    m.rotation.set(0, kit.hold.yawFor(item), 0);
  }

  rackHideStrap(kit: RackKit): void {
    if (kit.strap) kit.anchor.remove(kit.strap);
    kit.strap = null;
  }

  /** Takes the load off the rack into your hands. */
  rackTake(kit: RackKit): void {
    const item = kit.rack.clear();
    this.rackHideStrap(kit);
    this.rackWeigh(kit);
    if (!item) return;
    const taken = this.loaded(item);
    this.rackShow(taken);
    taken.pickUp(this.g.camera);
  }

  /** The hold on a rack finished: the strap is tight, or undone with the load taken. */
  rackDone(kit: RackKit, what: string): void {
    this.g.audioHub.useCue('latch');
    if (what === 'strapped') {
      this.rackShowStrap(kit);
    } else {
      this.rackTake(kit);
      this.g.audioHub.useCue('pickUp');
    }
  }

  updateRackLoads(dt: number, input: object): void {
    for (const kit of this.kits ?? []) {
      const { rack, quad } = kit;
      kit.hold.update(dt);
      // Let go of E, or looked away, or the quad has gone: the press ends.
      if (rack.pressing) {
        if (!keysOf(input).isDown('KeyE')) {
          if (rack.release() === 'takeOff' && !this.g.handsFull) {
            this.rackTake(kit);
            this.g.audioHub.useCue('pickUp');
          }
        } else if (!kit.touched && rack.pressed > 0) {
          rack.cancel();
        }
      }
      if (Math.abs(quad.speed) > 1) rack.cancel();
      kit.touched = false;
      if (!rack.loaded) continue;
      // How hard the quad is shoving the load: its slowing, its bounce, its shake.
      const y = quad.position.y;
      let long = 0;
      let vert = 0;
      let prev = kit.prev;
      if (prev && dt > 0) {
        long = (quad.speed - (prev.speed ?? 0)) / dt;
        const vy = (y - (prev.y ?? 0)) / dt;
        vert = (vy - prev.vy) / dt;
        prev.vy = vy;
      } else {
        prev = { vy: 0 };
        kit.prev = prev;
      }
      prev.speed = quad.speed;
      prev.y = y;
      long = Math.max(-40, Math.min(40, long));
      vert = Math.max(-80, Math.min(80, vert));
      if (rack.strapped) continue;
      this.g.updateLooseBed(kit.hold, quad, dt);
      const shake = quad.unit?.vibration?.intensity ?? 0;
      if (rack.update(dt, slidePush(looseDrive(shake, this.g.loose.p), long, vert, this.params)) === 'slid') {
        const back = new THREE.Vector3(0, 0, -1).applyQuaternion(quad.model.getWorldQuaternion(new THREE.Quaternion()));
        back.y = 0;
        kit.hold.tipOut(back.normalize());
        rack.clear();
        this.rackWeigh(kit);
        this.g.audioHub.useCue('putDown');
      }
    }
  }
}
