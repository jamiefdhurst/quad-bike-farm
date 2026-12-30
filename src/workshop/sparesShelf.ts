import './sparesShelf.css';
import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { stream } from '../core/random.ts';
import { elementIn } from '../core/pageElement.ts';
import type { Input } from '../core/input.ts';
import type { ItemInteraction } from '../items/itemShapes.ts';
import { buildSparesModel } from './sparesModel.ts';
import { buildTyreRackModel } from './tyreRackModel.ts';
import { barnShape, barnLocal, placeInBarn, type BarnData } from '../world/barn.ts';
import { engineName, familyWords } from '../vehicle/engineSwap.ts';
import { Spares, DEFAULT_SPARES_PARAMS, SPARES_PARAM_RANGES, PARTS, PART_IDS, TYRE_IDS, ALL_PART_IDS, partCount, rackPartFor, type SparesParams, type SpareEngine } from './spares.ts';
import { needs } from '../core/needs.ts';
import { prop } from '../core/saveData.ts';
import { keysIn } from '../input/keysNow.ts';
import { NewParts, NEW_PART_PARAM_RANGES, type NewPartsGame } from './newParts.ts';

/** The keys, as a card open on the screen reads them. */
export type CardKeys = Pick<Input, 'takeWheelSteps' | 'wasPressed'>;

/** The post van and the girls about the yard (visitors/trafficHost.ts), as the rack sends for the post and says a part has run low. */
interface SparesTraffic {
  places: { parcel: { x: number, z: number } };
  view: { addParcel(x: number, z: number, size: number): void, clearParcel(): void };
  traffic: { visit: unknown };
  debugVisit(kind: string): boolean;
  remark(key: string, at: THREE.Vector3, chance: number): void;
}

/** How worn a spare engine is, from the condition it carries with it (vehicle/engineSwap.ts): none said is none. */
function wearOf(p: SpareEngine): number {
  const wear = prop(needs(p.condition, "the spare engine's condition"), 'wear');
  return typeof wear === 'number' ? wear : 0;
}

/** The game, as the parts rack reads it: and as a new part off it does (newParts.ts, #2189). */
export interface SparesGame extends NewPartsGame {
  seed: number;
  scene: THREE.Object3D;
  world: {
    layout: { barn: BarnData, bench: { x: number, length: number }, helmetHooks: { x: number, length: number }, sparesRack: { x: number, z: number } };
    heightAt(x: number, z: number): number;
    groundHeightAt(x: number, z: number): number;
    floorTopAt(x: number, z: number): number;
  };
  trafficHost: SparesTraffic;
  interaction: ItemInteraction;
  handsFull: boolean;
  hud: { toast(text: string, seconds?: number): void };
  player: NewPartsGame['player'] & { moveEnabled: boolean };
  daylight?: { darkness: number } | null;
}

/**
 * The parts rack on the bench's wall in the barn, past the bench's end: the parts in their trays and on their pegs, as many as the spares shelf (spares.js) has, the order
 * panel you open with E, and the parcel the post van leaves at the barn door, which you open with E to put the order on the shelf. The tyre rack on the
 * wall at the barn's own +z (the west end, as the barn stands) is the same shelf's other half: its own stacks and its own order panel (`mode` says which is open), one parcel and one van.
 */
export class SparesShelf {
  declare game: SparesGame;
  declare params: SparesParams;
  declare spares: Spares;
  declare model: THREE.Group;
  declare tyreModel: THREE.Group;
  declare tyreProxy: THREE.Mesh;
  declare mode: string;
  declare proxy: THREE.Mesh;
  declare parcelProxy: THREE.Mesh;
  declare seen: Record<string, number | undefined>;
  declare el: HTMLElement;
  declare titleEl: HTMLElement;
  declare bodyEl: HTMLElement;
  declare keysEl: HTMLElement;
  declare newParts: NewParts;

  constructor(game: SparesGame) {
    this.game = game;
    this.params = { ...DEFAULT_SPARES_PARAMS };
    this.spares = new Spares(this.params, stream(game.seed, 'spares'));
    registerTuning(TUNE.items, 'Spares shelf', this.params, SPARES_PARAM_RANGES);
    const L = game.world.layout;
    const own = barnLocal(L); // the racks are placed in the barn's own frame and put in the world turned with it
    const { x, z } = own.sparesRack;
    const floor = game.world.heightAt(L.barn.x, L.barn.z); // the barn's floor is level
    this.model = buildSparesModel();
    placeInBarn(L, this.model, x, floor, z);
    game.scene.add(this.model);
    // The tyre rack on the wall at the barn's own +z, facing in.
    const inner = barnShape(L).inner;
    const hooks = own.helmetHooks; // the helmet hooks take the middle of that wall: the rack fills the corner to their left
    const tx = (inner.minX + hooks.x - hooks.length / 2 - 0.1) / 2;
    const tz = inner.maxZ - 0.22; // the rack's back posts just touch the wall
    this.tyreModel = buildTyreRackModel();
    this.tyreModel.rotation.y = Math.PI;
    placeInBarn(L, this.tyreModel, tx, floor, tz);
    game.scene.add(this.tyreModel);
    this.tyreProxy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 1), new THREE.MeshBasicMaterial({ visible: false }));
    placeInBarn(L, this.tyreProxy, tx, floor + 1.3, tz - 0.4);
    game.scene.add(this.tyreProxy);
    this.mode = 'parts'; // which rack's panel is open: 'parts' or 'tyres'
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    placeInBarn(L, this.proxy, x, floor + 1.4, z + 0.1);
    game.scene.add(this.proxy);
    const door = game.trafficHost.places.parcel;
    this.parcelProxy = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
    this.parcelProxy.position.set(door.x, game.world.groundHeightAt(door.x, door.z) + 0.3, door.z);
    game.scene.add(this.parcelProxy);
    game.interaction.add({
      target: this.proxy,
      isAvailable: () => !game.handsFull,
      prompt: () => 'Look at the parts rack',
      feedback: 'paper',
      interact: () => this.open(),
    });
    game.interaction.add({
      target: this.tyreProxy,
      isAvailable: () => !game.handsFull,
      prompt: () => 'Look at the tyre rack',
      feedback: 'paper',
      interact: () => this.open('tyres'),
    });
    game.interaction.add({
      target: this.parcelProxy,
      priority: 1,
      isAvailable: () => this.spares.hasParcel && !game.handsFull,
      prompt: () => 'Open the parcel from the post',
      feedback: 'pickUp',
      interact: () => this.collect(),
    });
    this.seen = {};
    this.build();
    this.paintCrates();
    const unseen = this.proxy.material;
    if (Array.isArray(unseen)) throw new TypeError('the parts rack\'s target has one unseen look');
    this.newParts = new NewParts(game, { parts: this.model, tyres: this.tyreModel, tyreTarget: this.tyreProxy, unseen }, this.spares); // a part a job by hand fits, fetched off the racks (#2189)
    registerTuning(TUNE.items, 'New parts', this.newParts.params, NEW_PART_PARAM_RANGES); // the glow on the rack while a job wants its part (#2220)
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  /** The parcel is there to see on a day that starts with one in it (the farm remembers). */
  showParcel(): void {
    const door = this.game.trafficHost.places.parcel;
    if (this.spares.hasParcel) this.game.trafficHost.view.addParcel(door.x, door.z, 0.4);
  }

  collect(): void {
    const got = this.spares.collect();
    this.game.trafficHost.view.clearParcel();
    const list = Object.entries(got).map(([id, n]) => partCount(id, n));
    this.game.hud.toast(list.length ? `In the parcel: ${list.join(', ')}. Put on the rack` : 'The parcel is empty');
    this.paintCrates();
  }

  /** Orders a pack of a part; says what happened either way. */
  order(id: string): boolean {
    const r = this.spares.order(id);
    this.game.hud.toast(r.ok ? `Ordered ${partCount(id, this.spares.pack(id))}: the post van will bring them` : `Can't order: ${r.why}`);
    this.render();
    return r.ok;
  }

  /** The rack shows as many of each part as there are on the shelf. */
  paintCrates(): void {
    this.model.userData.setCounts(this.spares.counts);
    this.tyreModel.userData.setCounts(this.spares.counts);
  }

  /** The ids the open panel orders: the parts rack's eight, or the tyre rack's sizes. */
  get ids(): string[] {
    return this.mode === 'tyres' ? TYRE_IDS : PART_IDS;
  }

  open(mode = 'parts'): void {
    this.mode = mode;
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('spares-open');
    this.game.player.moveEnabled = false;
  }

  close(): void {
    this.el.style.display = 'none';
    document.body.classList.remove('spares-open');
    this.game.player.moveEnabled = true;
  }

  handleInput(input: CardKeys): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) return this.close();
    for (let i = 1; i <= 9; i++) {
      for (const code of [`Digit${i}`, `Numpad${i}`]) {
        const id = input.wasPressed(code) && rackPartFor(code, this.ids);
        if (id) this.order(id);
      }
    }
  }

  /** Counts the order down, sends the post when it is due, and keeps the crates in step with the shelf. */
  update(dt: number): void {
    const host = this.game.trafficHost;
    const free = !host.traffic.visit && (this.game.daylight?.darkness ?? 0) < 0.7;
    if (this.spares.update(dt, free) && host.debugVisit('post')) this.spares.sentOff();
    this.paintCrates();
    this.remarkOnStock();
    this.newParts.update(dt);
  }

  /** A girl near the barn says so when a part runs down to the last one, or out. */
  remarkOnStock(): void {
    for (const id of PART_IDS) {
      const n = this.spares.count(id);
      const was = this.seen[id] ?? n;
      this.seen[id] = n;
      if (n < was && n <= 1) this.game.trafficHost.remark(n === 0 ? 'sparesOut' : 'sparesLow', this.model.position, 0.9);
    }
  }

  // Debug panel and console -------------------------------------------------

  describe(): string {
    const sp = this.spares;
    return `${this.newParts.describe()}; ${ALL_PART_IDS.map((id) => `${id} ${sp.count(id)}${sp.ordered[id] ? `+${sp.ordered[id]} ordered` : ''}${sp.waiting[id] ? `+${sp.waiting[id]} parcel` : ''}`).join(', ')}${sp.due !== null ? `; van due in ${Math.max(0, Math.round(sp.due))} s` : ''}`;
  }

  /** Every crate to `n` (the debug panel's fill and empty). */
  debugSetAll(n: number): void {
    for (const id of ALL_PART_IDS) this.spares.counts[id] = n;
    this.paintCrates();
  }

  debugOrderAll(): void {
    for (const id of ALL_PART_IDS) this.spares.order(id);
  }

  build(): void {
    const el = document.createElement('div');
    el.className = 'spares';
    el.style.display = 'none';
    el.innerHTML = '<div class="sp-card"><div class="sp-title"></div><div class="sp-body"></div><div class="sp-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.titleEl = elementIn(el, '.sp-title');
    this.bodyEl = elementIn(el, '.sp-body');
    this.keysEl = elementIn(el, '.sp-keys');
  }

  /** The engines standing on the floor by the rack (pulled at the bench, waiting for a quad), one line each. */
  engineRows(): string {
    return this.spares.engines.map((p) => `<div class="sp-row"><span class="key">·</span>${engineName(p)}: ${familyWords(p.family, prop(p.params, 'kickStart') === true)}, ${Math.round(wearOf(p) * 100)}% worn</div>`).join('');
  }

  render(): void {
    this.titleEl.textContent = this.mode === 'tyres' ? 'Tyre rack' : 'Parts rack';
    this.bodyEl.innerHTML = this.ids.map((id, i) => {
      const full = this.spares.total(id) + this.spares.pack(id) > this.params.maxOnShelf;
      return `<div class="sp-row${this.spares.has(id) ? '' : ' none'}"><span class="key">${i + 1}</span>${PARTS[id].many[0].toUpperCase()}${PARTS[id].many.slice(1)}: ${this.spares.line(id)}${full ? '' : ` <em>(order ${this.spares.pack(id)})</em>`}</div>`;
    }).join('') + (this.mode === 'parts' ? this.engineRows() : '');
    this.keysEl.textContent = keysIn('Press a number to order a pack   ·   the post van brings it   ·   [B] step away', 'notebook');
  }
}
