import './sparesShelf.css';
import { TUNE } from '../core/tuning.ts';
import './keyBoard.css';
import * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { barnLocal, placeInBarn } from '../world/barn.js';
import { seen } from '../items/lostThings.js';
import { Keys, DEFAULT_KEY_PARAMS, KEY_PARAM_RANGES, placeWords } from '../items/keys.js';
import { buildKeyBoardModel, buildHungKey } from './keyBoardModel.js';

/**
 * The key board by the barn doors (#210): the board itself, with a hook for each farm vehicle's key and the spares; its close-up, where E
 * takes a key or hangs one back; K refused on a vehicle with no key in it, and a girl nearby saying where it is; the keys left lying in
 * the grass; and asking Jess for one she has pocketed. Where every key is lives in `keys` (items/keys.js); this is the game's side of it.
 */
export class KeyBoard {
  constructor(game) {
    this.game = game;
    this.params = { ...DEFAULT_KEY_PARAMS };
    this.keys = new Keys(this.params, createRandom(game.farmSeed ^ 0x6b3e));
    const L = game.world.layout;
    this.spot = barnLocal(L).keyBoard;
    this.floor = game.world.heightAt(L.barn.x, L.barn.z);
    this.ids = this.boardUnits().map((u) => u.id);
    this.keys.ensure(this.ids, 'board');
    this.model = null;
    this.buildModel();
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
    this.look = 0;
    this.picked = 0;
    this.build();
    this.running = false; // until the first frame: vehicles built later in the load have their keys on the board too
  }

  /** The vehicles with a hook: the farm's, here now. Not a girl's own car or yours, the rusty barn find, or one still on the mover's lorry. */
  boardUnits() {
    return this.game.units.filter((u) => !(u.spec.car && u.spec.owner) && !u.barnFind && !u.delivering && !u.collecting);
  }

  unit(id) {
    return this.game.units.find((u) => u.id === id);
  }

  /** What the board's marker and the close-up call it: its name without "the". */
  nameOf(id) {
    const label = this.unit(id)?.label ?? id;
    return label.replace(/^the /i, '');
  }

  /** The board for the vehicles there are hooks for now: built once, and laid out again in place when one comes or goes (#1806). */
  buildModel() {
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
  paint() {
    this.model.userData.setKeys(this.ids.map((id) => this.keys.keys[id]?.at === 'board'), this.ids.filter((id) => this.keys.spares[id] === 'board').length);
  }

  /** K on this vehicle asks first whether there is a key to turn (vehicle/quad.js `keyCheck`). */
  gate(unit) {
    unit.quad.keyCheck = () => this.switchOn(unit);
  }

  /** You turn the key: there is one in it, or you have it, or it is refused and a girl nearby says where it went. */
  switchOn(unit) {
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
  remark(id) {
    const me = this.game.player.position;
    const near = this.game.companions
      .filter((c) => c.availability().canRemark && c.root.position.distanceTo(me) < this.params.remarkRange)
      .sort((a, b) => a.root.position.distanceTo(me) - b.root.position.distanceTo(me))[0];
    const line = near && this.keys.lineFor(id, near.character.id);
    if (line) near.voice.say(line);
  }

  /** Who is on it now: 'you', a girl's id, or null. */
  occupant(q) {
    if (q.rider || q.passenger) return 'you'; // moved to a passenger seat in a cab is still aboard, not getting off
    if (q.driver) return this.game.companions.find((c) => c.drive === q.driver)?.character.id ?? null; // every girl at the controls sets her own drive as its driver; `c.quad` is only the last she was on
    return null;
  }

  /** Each frame: Jess gives in; every few tenths, who got on and off what, keys taken and left, and the keys lying in the grass. */
  update(dt) {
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
      if (!who && was && !q.engine.ignitionOn && !q.engine.isRunning) {
        delete this.seen[u.id];
        delete this.off[u.id];
        const p = q.position;
        const e = this.keys.left(u.id, was, { nearBoard: Math.hypot(p.x - board.x, p.z - board.z) < this.params.hangRange, cover: this.game.grassCoverAt(p.x, p.z), x: p.x, z: p.z });
        if (e) changed = true;
      } // left running, the key stays in it until it is switched off
    }
    if (changed) this.paint();
    this.showLying();
  }

  /** The keys in the grass: each lies where it was left, sunk into the grass, and shows only from close by. */
  showLying() {
    const me = this.game.player.position;
    const lying = this.keys.lying();
    for (const [id, m] of Object.entries(this.lyingModels)) if (!lying.some((l) => l.id === id)) m.model.visible = false;
    for (const { id, x, z } of lying) {
      const m = this.lyingModels[id] ?? this.makeLying(id);
      const cover = this.game.grassCoverAt(x, z);
      m.model.position.set(x, this.game.world.heightAt(x, z) + 0.004 - 0.006 * cover, z);
      m.proxy.position.set(x, this.game.world.heightAt(x, z) + 0.1, z);
      m.model.visible = seen(cover, Math.hypot(x - me.x, z - me.z), this.game.lost.p);
    }
  }

  /** A key lying flat, and what you look at to pick it up. */
  makeLying(id) {
    const i = Math.max(0, this.ids.indexOf(id));
    const model = buildHungKey(['tag', 'opener', 'twine'][(i * 7 + 2) % 3], [0xc8302c, 0xe0b21f, 0x2a64b4, 0x3c8a3a, 0xe8e4da][(i * 3) % 5]);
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
  wheelOptions(c) {
    return this.keys.keeping(c.character.id).map((id) => ({
      label: `Give me the ${this.nameOf(id)} key back`,
      run: () => {
        if (!this.keys.askFor(id, c.character.id)) return;
        c.voice.say('prankGiggle', { force: true });
      },
    }));
  }

  // The close-up ------------------------------------------------------------

  get isOpen() {
    return this.el.style.display !== 'none';
  }

  open() {
    this.picked = Math.min(this.picked, Math.max(0, this.ids.length - 1));
    this.render();
    this.el.style.display = 'block';
    document.body.classList.add('spares-open');
    this.game.player.moveEnabled = false;
  }

  close() {
    this.el.style.display = 'none';
    document.body.classList.remove('spares-open');
    this.game.player.moveEnabled = true;
  }

  handleInput(input) {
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
  useHook(id) {
    if (!id) return null;
    const act = this.keys.useBoard(id);
    if (!act) this.game.hud.toast(`Nothing on the hook for the ${this.nameOf(id)}`, 2);
    else this.game.audioHub.useCue(act.startsWith('take') ? 'pickUp' : 'putDown');
    this.paint();
    this.render();
    return act;
  }

  build() {
    const el = document.createElement('div');
    el.className = 'spares key-board';
    el.style.display = 'none';
    el.innerHTML = '<div class="sp-card"><div class="sp-title">Key board</div><div class="sp-body"></div><div class="sp-keys"></div></div>';
    document.body.appendChild(el);
    this.el = el;
    this.bodyEl = el.querySelector('.sp-body');
    this.keysEl = el.querySelector('.sp-keys');
  }

  /** One row a hook: where its key is, and the spare if it isn't on the spares hook. */
  rowText(id) {
    const k = this.keys.keys[id];
    const spare = this.keys.spares[id];
    const act = this.keys.boardAct(id);
    const doing = { hangKey: 'E hang it back', hangSpare: 'E hang the spare back', takeKey: 'E take it', takeSpare: 'E take the spare' }[act];
    return `${this.nameOf(id)}: ${placeWords(k?.at, k?.at === 'grass' ? k.last : null)}${spare !== 'board' ? `; the spare is ${placeWords(spare)}` : ''}${doing ? ` <em>(${doing})</em>` : ''}`;
  }

  render() {
    this.bodyEl.innerHTML = this.ids.map((id, i) => `<div class="sp-row${i === this.picked ? ' picked' : ''}${this.keys.keys[id]?.at === 'board' ? '' : ' none'}">${this.rowText(id)}</div>`).join('');
    this.keysEl.textContent = 'W S pick a hook   ·   E take or hang back   ·   B step away';
  }

  // The farm save, the debug panel and the console ----------------------------

  toJSON() {
    return this.keys.toJSON();
  }

  restore(data) {
    if (data) this.keys.restore(data);
    this.ids = this.boardUnits().map((u) => u.id);
    this.keys.ensure(this.ids, 'board');
    this.buildModel();
    for (const u of this.boardUnits()) if (u.quad.engine.ignitionOn) this.keys.started(u.id, null); // a vehicle left switched on has its key in it
    this.paint();
    this.showLying();
  }

  describe() {
    return this.keys.describe((id) => this.nameOf(id));
  }

  /** The vehicle you're on or looking at, or the first with a hook: what the debug tools act on. */
  debugUnit() {
    return this.game.riddenUnit ?? this.boardUnits()[0] ?? null;
  }

  /** Puts a vehicle's key somewhere: 'board', 'in', 'you', 'jess' or 'grass' (ahead of you). */
  debugPut(id, at) {
    const k = this.keys.keys[id];
    if (!k) return `no key for ${id}`;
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
  debugHangAll() {
    for (const id of Object.keys(this.keys.keys)) this.keys.keys[id] = { at: 'board', last: this.keys.keys[id].last };
    for (const id of Object.keys(this.keys.spares)) this.keys.spares[id] = 'board';
    this.paint();
    this.showLying();
    return 'every key on its hook';
  }
}

// On the feature list (src/features.js, #1885): the key board by the barn doors, where every farm vehicle's key is.
export const keyBoardFeature = defineFeature({
  name: 'updateKeyBoard',
  stage: 'world, weather and effects: boards',
  needs: [
    'audioHub', 'companions', 'farmSeed', 'grassCoverAt', 'hud', 'interaction', 'lost', 'player', 'riddenUnit', 'scene', 'units', 'world',
  ],
  field: 'keyBoard',
  tuning: (host) => [tuningGroup(TUNE.items, 'Keys', host.params, KEY_PARAM_RANGES)],
  setup: (game) => new KeyBoard(game),
  update: (host, frame) => host.update(frame.dt),
});
