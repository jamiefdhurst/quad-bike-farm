import './sparesShelf.css';
import { TUNE } from '../core/tuning.ts';
import './keyBoard.css';
import * as THREE from 'three';
import { createRandom, stream } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { barnLocal, placeInBarn, type BarnData } from '../world/barn.ts';
import { seen, type DEFAULT_LOST_PARAMS } from '../items/lostThings.ts';
import { Keys, DEFAULT_KEY_PARAMS, KEY_PARAM_RANGES, placeWords, type KeyParams, type KeyPlace, type BoardAct } from '../items/keys.ts';
import { elementIn } from '../core/pageElement.ts';
import type { Input } from '../core/input.ts';
import type { ItemInteraction } from '../items/itemShapes.ts';
import { buildKeyBoardModel, buildHungKey } from './keyBoardModel.ts';
import { needs } from '../core/needs.ts';
import { keysIn } from '../input/keysNow.ts';
import { inBay, type Bay } from './benchJobs.ts';

/** A farm vehicle, as the key board finds its hook and its key. */
export interface BoardUnit {
  id: string;
  label: string;
  spec: { car?: boolean, owner?: unknown };
  barnFind?: unknown;
  delivering?: unknown;
  collecting?: unknown;
  quad: {
    keyCheck?: (() => boolean) | null;
    rider: unknown;
    passenger?: unknown;
    driver: unknown;
    position: THREE.Vector3;
    engine: { ignitionOn: boolean, isRunning: boolean, setIgnition(on: boolean): void };
  };
}

/** A girl, as the key board hears her say where a key went and asks her for one back. */
interface KeyGirl {
  character: { id: string };
  drive: unknown;
  root: { position: THREE.Vector3 };
  availability(): { canRemark: boolean };
  voice: { say(key: string, how?: { force?: boolean }): void };
}

/** The game, as the key board reads it: the feature's `needs`. */
interface KeyBoardGame {
  audioHub: { useCue(name: string): void };
  bench?: { hand?: { unit: unknown } | null } | null; // a job by hand on a vehicle (#1861): built after the features (game.ts)
  companions: KeyGirl[];
  farmSeed: number;
  grassCoverAt(x: number, z: number): number;
  hud: { toast(text: string, seconds?: number): void };
  interaction: ItemInteraction;
  lost: { p: typeof DEFAULT_LOST_PARAMS };
  player: { position: THREE.Vector3, isRiding: boolean, moveEnabled: boolean, yaw?: number };
  riddenUnit: BoardUnit | null;
  scene: THREE.Object3D;
  toolBoard?: { standingOpen?: boolean } | null; // the toolbox stood open by a vehicle (#1616)
  units: BoardUnit[];
  workshop?: { putBy?: unknown } | null; // the vehicle it was stood open by
  world: { layout: { barn: BarnData, keyBoard: { x: number, z: number, yaw?: number }, bay: Bay, bay2: Bay }, heightAt(x: number, z: number): number };
}
const NEEDS = ['audioHub', 'bench', 'companions', 'farmSeed', 'grassCoverAt', 'hud', 'interaction', 'lost', 'player', 'riddenUnit', 'scene', 'toolBoard', 'units', 'workshop', 'world'];
/** What is on the game when the features are set up: the bench, the tool kit and the toolbox's jobs come after (game.ts, src/features.ts), so they are read as they may be missing. */
const AT_SETUP = NEEDS.filter((n) => n !== 'bench' && n !== 'toolBoard' && n !== 'workshop');
const isKeyBoardGame = (g: object): g is KeyBoardGame => AT_SETUP.every((n) => n in g);

/** What E on a hook does, as its row says it. */
const DOING: Record<BoardAct, string> = { hangKey: '[E] hang it back', hangSpare: '[E] hang the spare back', takeKey: '[E] take it', takeSpare: '[E] take the spare' };

/**
 * The key board by the barn doors (#210): the board itself, with a hook for each farm vehicle's key and the spares; its close-up, where E
 * takes a key or hangs one back; K refused on a vehicle with no key in it, and a girl nearby saying where it is; the keys left lying in
 * the grass; and asking Jess for one she has pocketed. Where every key is lives in `keys` (items/keys.ts); this is the game's side of it.
 */
export class KeyBoard {
  declare game: KeyBoardGame;
  declare params: KeyParams;
  declare keys: Keys;
  declare spot: { x: number, z: number, yaw?: number };
  declare floor: number;
  declare ids: string[];
  declare model: THREE.Group;
  declare proxy: THREE.Mesh;
  declare lyingModels: Record<string, { model: THREE.Group, proxy: THREE.Mesh }>;
  declare lyingShape: [THREE.BoxGeometry, THREE.MeshBasicMaterial];
  declare seen: Record<string, string | undefined>;
  declare off: Record<string, boolean | undefined>;
  declare hungOff: Record<string, 'key' | 'spare' | undefined>;
  declare look: number;
  declare picked: number;
  declare running: boolean;
  declare el: HTMLElement;
  declare lyingKeys: () => number;
  declare bodyEl: HTMLElement;
  declare keysEl: HTMLElement;

  constructor(game: KeyBoardGame) {
    this.game = game;
    this.params = { ...DEFAULT_KEY_PARAMS };
    this.keys = new Keys(this.params, stream(game.farmSeed, 'keys'));
    this.lyingKeys = stream(game.farmSeed, 'lyingKeys'); // how a key dropped in the grass hangs on its ring
    const L = game.world.layout;
    this.spot = barnLocal(L).keyBoard;
    this.floor = game.world.heightAt(L.barn.x, L.barn.z);
    this.ids = this.boardUnits().map((u) => u.id);
    this.keys.ensure(this.ids, 'board');
    this.buildModel(); // the board is built the first time (no model yet), and laid out again after
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    placeInBarn(L, this.proxy, this.spot.x - 0.15, this.floor + 1.5, this.spot.z);
    this.proxy.rotation.y = this.model.rotation.y;
    game.scene.add(this.proxy);
    game.interaction.add({
      target: this.proxy,
      isAvailable: () => !game.player.isRiding,
      prompt: () => 'Look at the key board',
      feedback: 'paper',
      interact: () => this.open(),
    });
    this.lyingModels = {}; // vehicle id -> { model, proxy } for a key left in the grass, made the first time one is, of the board's own pieces
    this.lyingShape = [new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshBasicMaterial({ visible: false })]; // every lying key's proxy (#1806)
    this.seen = {}; // vehicle id -> who was on it when last looked, kept while it is left running
    this.off = {}; // vehicle id -> true once whoever was on it has got off (so Jess's pocket is rolled once a getting off)
    this.hungOff = {}; // vehicle id -> 'key' or 'spare' while that is on the board only because it was left by it switched off (#1861), not by hand
    this.look = 0;
    this.picked = 0;
    this.build();
    this.running = false; // until the first frame: vehicles built later in the load have their keys on the board too
  }

  /** The vehicles with a hook: the farm's, here now. Not a girl's own car or yours, the rusty barn find, or one still on the mover's lorry. */
  boardUnits(): BoardUnit[] {
    return this.game.units.filter((u) => !(u.spec.car && u.spec.owner) && !u.barnFind && !u.delivering && !u.collecting);
  }

  unit(id: string): BoardUnit | undefined {
    return this.game.units.find((u) => u.id === id);
  }

  /** What the board's marker and the close-up call it: its name without "the". */
  nameOf(id: string): string {
    const label = this.unit(id)?.label ?? id;
    return label.replace(/^the /i, '');
  }

  /** The board for the vehicles there are hooks for now: built once, and laid out again in place when one comes or goes (#1806). */
  buildModel(): void {
    const game = this.game;
    const names = this.ids.map((id) => this.nameOf(id));
    if (this.model) this.model.userData.setNames(names, createRandom(0x4b3d));
    else {
      this.model = buildKeyBoardModel(names, createRandom(0x4b3d));
      this.model.rotation.y = this.spot.yaw ?? 0;
      placeInBarn(game.world.layout, this.model, this.spot.x, this.floor, this.spot.z);
      game.scene.add(this.model);
    }
    this.paint();
  }

  /** The board shows the keys and spares that are on their hooks. */
  paint(): void {
    this.model.userData.setKeys(this.ids.map((id) => this.keys.keys[id]?.at === 'board'), this.ids.filter((id) => this.keys.spares[id] === 'board').length);
  }

  /** K on this vehicle asks first whether there is a key to turn (vehicle/quad.ts `keyCheck`). */
  gate(unit: BoardUnit): void {
    unit.quad.keyCheck = () => this.switchOn(unit);
  }

  /** You turn the key: there is one in it, or you have it, or it is refused and a girl nearby says where it went. */
  switchOn(unit: Pick<BoardUnit, 'id'>): boolean {
    if (!this.keys.needsKey(unit.id)) return true;
    const r = this.keys.switchOn(unit.id);
    if (r.ok) {
      this.paint();
      return true;
    }
    this.game.hud.toast(`No key in the ${this.nameOf(unit.id)}`, 2);
    this.remark(unit.id);
    return false;
  }

  /** The nearest girl who could say so says where the key is or who had it last. */
  remark(id: string): void {
    const me = this.game.player.position;
    const near = this.game.companions
      .filter((c) => c.availability().canRemark && c.root.position.distanceTo(me) < this.params.remarkRange)
      .sort((a, b) => a.root.position.distanceTo(me) - b.root.position.distanceTo(me))[0];
    const line = near && this.keys.lineFor(id, near.character.id);
    if (line) near.voice.say(line);
  }

  /** Who is on it now: 'you', a girl's id, or null. */
  occupant(q: Pick<BoardUnit['quad'], 'rider' | 'passenger' | 'driver'>): string | null {
    if (q.rider || q.passenger) return 'you'; // moved to a passenger seat in a cab is still aboard, not getting off
    if (q.driver) return this.game.companions.find((c) => c.drive === q.driver)?.character.id ?? null; // every girl at the controls sets her own drive as its driver; `c.quad` is only the last she was on
    return null;
  }

  /** Each frame: Jess gives in; every few tenths, who got on and off what, keys taken and left, and the keys lying in the grass. */
  update(dt: number): void {
    for (const e of this.keys.update(dt)) if (e.type === 'giveIn') this.paint();
    this.look -= dt;
    if (this.look > 0) return;
    this.look = 0.4;
    const units = this.boardUnits();
    const ids = units.map((u) => u.id);
    if (ids.join() !== this.ids.join()) {
      this.keys.ensure(ids, this.running ? 'in' : 'board'); // one bought since comes with its key in it; one built later in the load is on its hook
      this.ids = ids;
      this.buildModel();
    }
    this.running = true;
    for (const u of units) if (!u.quad.keyCheck) this.gate(u);
    const board = this.model.position;
    let changed = false;
    for (const u of units) {
      const q = u.quad;
      const who = this.occupant(q);
      const was = this.seen[u.id] ?? null;
      if (who) {
        this.seen[u.id] = who;
        delete this.off[u.id];
      } else if (was && !this.off[u.id]) {
        // Just got off: Jess may pocket the key there and then, running or not (it is her who switches it off, by taking it).
        this.off[u.id] = true;
        if (this.keys.gotOff(u.id, was)) {
          if (q.engine.ignitionOn) q.engine.setIgnition(false); // a diesel's key doesn't stop it: it runs on until the stop knob
          changed = true;
        }
      }
      if ((q.engine.ignitionOn || q.engine.isRunning) && !this.keys.inIgnition(u.id) && (who || !this.off[u.id])) { // not one running on after Jess took its key
        this.keys.started(u.id, who ?? was);
        changed = true;
      }
      if (who) delete this.hungOff[u.id];
      if (!who && was && !q.engine.ignitionOn && !q.engine.isRunning) {
        delete this.seen[u.id];
        delete this.off[u.id];
        const p = q.position;
        // Left in the bench's bays it is there to be worked on, and keeps its key for as long as it stands there (#1861).
        const nearBoard = Math.hypot(p.x - board.x, p.z - board.z) < this.params.hangRange && !this.inBenchBay(p);
        const e = this.keys.left(u.id, was, { nearBoard, cover: this.game.grassCoverAt(p.x, p.z), x: p.x, z: p.z });
        if (e) changed = true;
        if (e?.type === 'hung') this.hungOff[u.id] = e.which;
      } // left running, the key stays in it until it is switched off
      // Work started on it (a job by hand, or the toolbox stood open by it) after its key (or the spare it ran on) went back on the board as
      // you got off: you had not really hung it up yet, so it is back in, where it was when you parked it to work on (#1861).
      const hung = this.hungOff[u.id];
      if (hung && !who && this.workedOn(u)) {
        delete this.hungOff[u.id];
        const k = this.keys.keys[u.id];
        if (hung === 'key' && k?.at === 'board') {
          k.at = 'in';
          changed = true;
        } else if (hung === 'spare' && this.keys.spares[u.id] === 'board') {
          this.keys.spares[u.id] = 'in';
          changed = true;
        }
      }
    }
    if (changed) this.paint();
    this.showLying();
  }

  /** Whether `p` is in one of the bench's bays, the small one or the big one, inside its painted lines (#1861). */
  inBenchBay(p: { x: number, z: number }): boolean {
    const L = this.game.world.layout;
    return [L.bay, L.bay2].some((b) => !!b && inBay(b, p.x, p.z));
  }

  /** Whether work has started on `u`: a job by hand on it, at the bench or from the toolbox, or the toolbox stood open by it (#1861). */
  workedOn(u: BoardUnit): boolean {
    const g = this.game;
    return g.bench?.hand?.unit === u || (!!g.toolBoard?.standingOpen && g.workshop?.putBy === u);
  }

  /** The keys in the grass: each lies where it was left, sunk into the grass, and shows only from close by. */
  showLying(): void {
    const me = this.game.player.position;
    const lying = this.keys.lying();
    for (const [id, m] of Object.entries(this.lyingModels)) if (!lying.some((l) => l.id === id)) m.model.visible = false;
    for (const l of lying) {
      const { id } = l;
      const x = needs(l.x, 'where the key lies'); // a key in the grass always has its spot (items/keys.ts left, restore)
      const z = needs(l.z, 'where the key lies');
      const m = this.lyingModels[id] ?? this.makeLying(id);
      const cover = this.game.grassCoverAt(x, z);
      m.model.position.set(x, this.game.world.heightAt(x, z) + 0.004 - 0.006 * cover, z);
      m.proxy.position.set(x, this.game.world.heightAt(x, z) + 0.1, z);
      m.model.visible = seen(cover, Math.hypot(x - me.x, z - me.z), this.game.lost.p);
    }
  }

  /** A key lying flat, and what you look at to pick it up. */
  makeLying(id: string): { model: THREE.Group, proxy: THREE.Mesh } {
    const i = Math.max(0, this.ids.indexOf(id));
    const model = buildHungKey(['tag', 'opener', 'twine'][(i * 7 + 2) % 3], [0xc8302c, 0xe0b21f, 0x2a64b4, 0x3c8a3a, 0xe8e4da][(i * 3) % 5], this.lyingKeys);
    model.name = 'lyingKey';
    model.rotation.set(-Math.PI / 2, 0, (i * 1.7) % (Math.PI * 2)); // flat on the ground
    model.scale.setScalar(1.3); // a little larger than life, so it can be found at all once you are on top of it
    this.game.scene.add(model);
    const proxy = new THREE.Mesh(...this.lyingShape);
    this.game.scene.add(proxy);
    this.game.interaction.add({
      target: proxy,
      isAvailable: () => this.keys.keys[id]?.at === 'grass' && model.visible && !this.game.player.isRiding,
      prompt: () => `Pick up the ${this.nameOf(id)} key`,
      feedback: 'pickUp',
      interact: () => {
        this.keys.pickUp(id);
        model.visible = false;
      },
    });
    return (this.lyingModels[id] = { model, proxy });
  }

  /** The wheel's slice on a girl with a key in her pocket. */
  wheelOptions(c: Pick<KeyGirl, 'character' | 'voice'>): { label: string, run: () => void }[] {
    return this.keys.keeping(c.character.id).map((id) => ({
      label: `Give me the ${this.nameOf(id)} key back`,
      run: () => {
        if (!this.keys.askFor(id, c.character.id)) return;
        c.voice.say('prankGiggle', { force: true });
      },
    }));
  }

  // The close-up ------------------------------------------------------------

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  open(): void {
    this.picked = Math.min(this.picked, Math.max(0, this.ids.length - 1));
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

  handleInput(input: Pick<Input, 'takeWheelSteps' | 'wasPressed'>): void {
    this.game.player.moveEnabled = false;
    input.takeWheelSteps();
    if (input.wasPressed('KeyB') || input.wasPressed('Escape')) return this.close();
    const step = (input.wasPressed('KeyS') || input.wasPressed('ArrowDown') ? 1 : 0) - (input.wasPressed('KeyW') || input.wasPressed('ArrowUp') ? 1 : 0);
    if (step && this.ids.length) {
      this.picked = (this.picked + step + this.ids.length) % this.ids.length;
      this.render();
    }
    if (input.wasPressed('KeyE')) this.useHook(this.ids[this.picked]);
  }

  /** E on a hook: hang back what you have, or take the key, or the spare. */
  useHook(id: string | undefined): BoardAct | null {
    if (!id) return null;
    delete this.hungOff[id]; // where you put it by hand, it stays
    const act = this.keys.useBoard(id);
    if (!act) this.game.hud.toast(`Nothing on the hook for the ${this.nameOf(id)}`, 2);
    else this.game.audioHub.useCue(act.startsWith('take') ? 'pickUp' : 'putDown');
    this.paint();
    this.render();
    return act;
  }

  build(): void {
    const el = document.createElement('div');
    el.className = 'spares key-board';
    el.style.display = 'none';
    el.innerHTML = '<div class="sp-card"><div class="sp-title">Key board</div><div class="sp-body"></div><div class="sp-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.bodyEl = elementIn(el, '.sp-body');
    this.keysEl = elementIn(el, '.sp-keys');
  }

  /** One row a hook: where its key is, and the spare if it isn't on the spares hook. */
  rowText(id: string): string {
    const k = this.keys.keys[id];
    const spare = this.keys.spares[id];
    const act = this.keys.boardAct(id);
    const doing = act ? DOING[act] : undefined;
    return `${this.nameOf(id)}: ${placeWords(String(k?.at), k?.at === 'grass' ? k.last : null)}${spare !== 'board' ? `; the spare is ${placeWords(String(spare))}` : ''}${doing ? ` <em>(${keysIn(doing, 'notebook')})</em>` : ''}`;
  }

  render(): void {
    this.bodyEl.innerHTML = this.ids.map((id, i) => `<div class="sp-row${i === this.picked ? ' picked' : ''}${this.keys.keys[id]?.at === 'board' ? '' : ' none'}">${this.rowText(id)}</div>`).join('');
    this.keysEl.textContent = keysIn('[W] [S] pick a hook   ·   [E] take or hang back   ·   [B] step away', 'notebook');
  }

  // The farm save, the debug panel and the console ----------------------------

  toJSON(): ReturnType<Keys['toJSON']> {
    return this.keys.toJSON();
  }

  restore(data: unknown): void {
    if (data) this.keys.restore(data);
    this.ids = this.boardUnits().map((u) => u.id);
    this.keys.ensure(this.ids, 'board');
    this.buildModel();
    for (const u of this.boardUnits()) if (u.quad.engine.ignitionOn) this.keys.started(u.id, null); // a vehicle left switched on has its key in it
    this.paint();
    this.showLying();
  }

  describe(): string {
    return this.keys.describe((id) => this.nameOf(id));
  }

  /** The vehicle you're on or looking at, or the first with a hook: what the debug tools act on. */
  debugUnit(): BoardUnit | null {
    return this.game.riddenUnit ?? this.boardUnits()[0] ?? null;
  }

  /** Puts a vehicle's key somewhere: 'board', 'in', 'you', 'jess' or 'grass' (ahead of you). */
  debugPut(id: string, at: KeyPlace): string {
    const k = this.keys.keys[id];
    if (!k) return `no key for ${id}`;
    delete this.hungOff[id];
    if (at === 'grass') {
      const p = this.game.player.position;
      const yaw = this.game.player.yaw ?? 0;
      Object.assign(k, { at: 'grass', x: p.x - Math.sin(yaw) * 2, z: p.z - Math.cos(yaw) * 2 });
    } else {
      k.at = at;
      if (at === 'jess') {
        k.last = 'jess';
        k.until = this.keys.clock + this.params.keepFor;
      }
    }
    this.paint();
    this.showLying();
    return `${this.nameOf(id)}: ${placeWords(k.at)}`;
  }

  /** Every key and spare back on the board. */
  debugHangAll(): string {
    for (const id of Object.keys(this.keys.keys)) this.keys.keys[id] = { at: 'board', last: this.keys.keys[id].last };
    for (const id of Object.keys(this.keys.spares)) this.keys.spares[id] = 'board';
    this.hungOff = {};
    this.paint();
    this.showLying();
    return 'every key on its hook';
  }
}

// On the feature list (src/features.ts, #1885): the key board by the barn doors, where every farm vehicle's key is.
export const keyBoardFeature = defineFeature({
  name: 'updateKeyBoard',
  stage: 'world, weather and effects: boards',
  tier: 'tenth',
  why: 'record',
  needs: NEEDS,
  field: 'keyBoard',
  setup: (game) => {
    if (!isKeyBoardGame(game)) throw new Error('updateKeyBoard needs the vehicles, the girls, you and the world');
    return new KeyBoard(game);
  },
  tuning: (host) => [tuningGroup(TUNE.items, 'Keys', host.params, KEY_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
