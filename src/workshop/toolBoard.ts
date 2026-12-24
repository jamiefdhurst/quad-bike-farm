import * as THREE from 'three';
import { TUNE } from '../core/tuning.ts';
import { defineFeature, tuningGroup } from '../core/feature.ts';
import { barnFrame, barnLocal, placeInBarn, type BarnData } from '../world/barn.ts';
import { seen, type DEFAULT_LOST_PARAMS } from '../items/lostThings.ts';
import { holdInView } from '../items/heldView.ts';
import { ToolKit, TOOL_BY_ID, TOOL_IDS, DEFAULT_TOOL_KIT_PARAMS, TOOL_KIT_PARAM_RANGES, PANEL_TOOLS } from '../items/toolKit.ts';
import type { ToolKitParams, ToolAt, BorrowOffer } from '../items/toolKit.ts';
import { buildToolModels, hangPose } from '../items/toolModels.ts';
import { TOOL_SHAPES } from '../items/toolShapes.ts';
import { BOX_SLOTS, layFlat, type Toolbox } from '../items/toolbox.ts';
import type { ItemInteraction } from '../items/itemShapes.ts';
import { BOARD, BOARD_SLOTS, buildToolBoardModel, hangTool, hungMiddle } from './toolBoardModel.ts';
import { buildBenchTop } from './benchTopModel.ts';
import { needs } from '../core/needs.ts';

/** A slice of the wheel: what it says and what it does. */
export interface WheelOption {
  label: string;
  run: () => void;
}

/** A girl, as the tool kit has her borrow a tool, tidy one away or give one back. */
export interface ToolGirl {
  character: { id: string };
  root: { position: THREE.Vector3 };
  params: { borrowToolWeight?: number };
  availability(): { free: boolean };
  voice: { say(key: string, how?: { force?: boolean }): void };
  sneakTo(at: { x: number, z: number }, then: () => void, range?: number): boolean;
  chance(name: string): () => number; // her own streams (Companion)
}

/** The game, as the tool kit reads it: the feature's `needs`. */
interface ToolBoardGame {
  audioHub?: { useCue?: (name: string) => void } | null;
  bench?: { isOpen: boolean, toolboxHere?: () => boolean, hand?: { active?: boolean, yard?: boolean, wheelOptions(c: ToolGirl): WheelOption[] } | null } | null;
  camera: THREE.Object3D;
  companions: ToolGirl[];
  grassCoverAt(x: number, z: number): number;
  handsFull: boolean;
  interaction: ItemInteraction;
  lost: { p: typeof DEFAULT_LOST_PARAMS };
  openWheel?: ((title: string, options: WheelOption[]) => void) | null;
  player: { position: THREE.Vector3, yaw: number, isRiding: boolean, lookEnabled: boolean, moveEnabled: boolean };
  scene: THREE.Object3D;
  toolbox: Toolbox;
  world: {
    layout: { barn: BarnData, toolBoard: { x: number, z: number, yaw?: number, stand: { x: number, z: number } }, bench: { x: number, z: number, length: number, depth: number, height: number } };
    heightAt(x: number, z: number): number;
  };
}
const NEEDS = ['audioHub', 'bench', 'camera', 'companions', 'grassCoverAt', 'handsFull', 'interaction', 'lost', 'openWheel', 'player', 'scene', 'toolbox', 'world'];
/** What is on the game when the features are set up: the bench is built after them (game.ts), so it is read as it may be missing. */
const AT_SETUP = NEEDS.filter((n) => n !== 'bench');
const isToolBoardGame = (g: object): g is ToolBoardGame => AT_SETUP.every((n) => n in g);

/** Where a tool lies: a spot it was given, as the kit keeps it. One not given reads as NaN in the sums, as it did before (#1891). */
const spotOf = (a: ToolAt): { x: number, z: number, yaw: number } => ({ x: a.x ?? NaN, z: a.z ?? NaN, yaw: a.yaw ?? NaN });

/**
 * The tool kit in the running game (#517): the board over the bench with the tools that hang on it, the tools in the toolbox's trays, the one in
 * your hands, and any left lying about. `kit` (items/toolKit.ts) says where every tool is; this puts each model there, offers taking one down
 * or out, hanging it back and putting it in the box, and answers the bench and the toolbox when they ask what is to hand. Jess
 * borrowing one and Amy putting one back are offers to the girls' chooser; the game walks them there.
 */
const UP = new THREE.Vector3(0, 1, 0);
/** What the toolbox on the bench says through a job begun there (#2188), as it stands shut with its tools on the board. */
export const SHUT_WORDS = 'Its tools are on the board while you work at the bench';
/** Degrees: a look this near a tool on the board takes it (Interactable.cone), as a look near a job's part does (#2118); the places are spaced for it (#2188). */

export class ToolBoard {
  declare game: ToolBoardGame;
  declare params: ToolKitParams;
  declare kit: ToolKit;
  declare spot: { x: number, z: number, yaw?: number, stand: { x: number, z: number } };
  declare floor: number;
  declare board: THREE.Group;
  declare benchTop: THREE.Group;
  declare stand: { x: number, z: number };
  declare models: Record<string, THREE.Group>;
  declare carrying: { id: string, girl: string } | null;
  declare look: number;
  declare lying: Record<string, THREE.Mesh>;
  declare boardProxy: THREE.Mesh;
  declare wellProxy: THREE.Mesh;
  declare standingOpen?: boolean;
  declare hanging: boolean;

  constructor(game: ToolBoardGame) {
    this.game = game;
    this.params = { ...DEFAULT_TOOL_KIT_PARAMS };
    this.kit = new ToolKit(this.params);
    const L = game.world.layout;
    this.spot = barnLocal(L).toolBoard;
    this.floor = game.world.heightAt(L.barn.x, L.barn.z);
    this.board = buildToolBoardModel();
    this.board.rotation.y = this.spot.yaw ?? 0;
    placeInBarn(L, this.board, this.spot.x, this.floor, this.spot.z);
    game.scene.add(this.board);
    // What lies on the bench for no job: the oil can, the jars of screws and the rag (#1411).
    const bench = barnLocal(L).bench;
    this.benchTop = buildBenchTop(bench.length);
    placeInBarn(L, this.benchTop, bench.x, this.floor + bench.height, bench.z);
    game.scene.add(this.benchTop);
    const f = barnFrame(L);
    this.stand = f.toWorld(this.spot.stand.x, this.spot.stand.z);
    this.models = buildToolModels();
    this.carrying = null; // a tool a girl has in her hand on the way to put it back: { id, girl }
    this.look = 0;
    this.addBoardActs();
    this.addBoxActs();
    this.hanging = false; // the toolbox on the bench, its tools hung on the board (#2188): set by sync
    this.lying = {}; // tool id -> proxy for picking one up where it lies
    for (const id of TOOL_IDS) this.addLyingAct(id);
    this.sync();
  }

  get toolbox(): Toolbox {
    return this.game.toolbox;
  }

  name(id: string): string {
    return TOOL_BY_ID[id].name;
  }

  /** What you'd say: "the pliers", "the 13 mm spanner". */
  the(id: string): string {
    return `the ${this.name(id)}`;
  }

  /** The tool in your hands, where the code here takes one as there. */
  heldNow(): string {
    return needs(this.kit.held(), 'the tool in your hands');
  }

  // Taking down, hanging back, putting in the box ------------------------------------------------------------------

  addBoardActs(): void {
    const g = this.game;
    const free = () => !g.player.isRiding && !g.handsFull;
    // Each tool on the board: look at it, or near it, to take it down. The toolbox's own hang there while the box is on the bench (#2188).
    for (const id of Object.keys(BOARD_SLOTS)) {
      const shape = TOOL_SHAPES[id];
      const w = Math.max(0.06, ...(BOARD_SLOTS[id].outline ?? shape.outline).map((p) => (p.length === 3 ? p[2] * 2 : p[2])));
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, shape.len + 0.02, 0.08), new THREE.MeshBasicMaterial({ visible: false }));
      const mid = hungMiddle(id);
      proxy.position.set(mid.x, BOARD.y + mid.y, BOARD.batten + BOARD.depth + 0.04);
      this.board.add(proxy);
      g.interaction.add({
        target: proxy,
        priority: 1,
        cone: () => this.params.coneDegrees,
        isAvailable: () => free() && this.onBoard(id),
        prompt: () => `Take ${this.the(id)} down`,
        feedback: 'pickUp',
        interact: () => this.takeOut(id),
      });
    }
    // The board as a whole, with a tool in your hands: hang it back on its outline.
    this.boardProxy = new THREE.Mesh(new THREE.BoxGeometry(BOARD.width, BOARD.height, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    this.boardProxy.position.set(BOARD.x, BOARD.y, BOARD.batten + 0.06);
    this.board.add(this.boardProxy);
    g.interaction.add({
      target: this.boardProxy,
      isAvailable: () => !g.player.isRiding && !!this.kit.held(),
      prompt: () => {
        const id = this.heldNow();
        if (TOOL_BY_ID[id].home !== 'board' && !this.hanging) return { info: `${this.name(id)[0].toUpperCase()}${this.name(id).slice(1)} live${id === 'pliers' ? '' : 's'} in the toolbox`, keys: [['G', 'Put it down']] };
        return { action: `Hang ${this.the(id)} on its outline`, keys: [['G', 'Put it down']] };
      },
      feedback: 'putDown',
      interact: () => this.hangUp(),
    });
    // The toolbox, standing somewhere, with a tool in your hands: it goes in. Over picking the box up, which wants your hands free anyway. On
    // the bench one of its own hangs on the board instead, so only a board tool goes in there, to take out to the yard (#2188).
    g.interaction.add({
      target: this.toolbox.proxy,
      priority: 1,
      isAvailable: () => !g.player.isRiding && !!this.kit.held() && !this.toolbox.held && !this.toolbox.carried && !(this.hanging && TOOL_BY_ID[this.heldNow()].home === 'box'),
      prompt: () => ({ action: `Put ${this.the(this.heldNow())} in the toolbox`, keys: [['G', 'Put it down']] }),
      feedback: 'putDown',
      interact: () => this.putInBox(),
    });
  }

  /**
   * The tools in the open box (#1616, where the panel had "Take a tool out"): E on one lying in a tray or the well takes it into your hands,
   * as E on one on the board takes it down. A board tool put in the box has no place of its own there and lies out of sight in the well, so
   * E on the well takes it, or opens a wheel of them when there are several.
   */
  addBoxActs(): void {
    const g = this.game;
    const open = () => !g.player.isRiding && !g.handsFull && this.toolbox.open > 0.5 && !this.toolbox.held && !this.toolbox.carried;
    for (const id of Object.keys(BOX_SLOTS)) {
      const shape = TOOL_SHAPES[id];
      const w = Math.max(0.04, ...shape.outline.map((p) => (p.length === 3 ? p[2] * 2 : p[2])));
      // On the model, along it as it lies (its length up its y, as on the board), so it goes where the tool goes in the tray.
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, shape.len + 0.02, 0.06), new THREE.MeshBasicMaterial({ visible: false }));
      proxy.position.y = (shape.flip ? -1 : 1) * (shape.len / 2);
      this.models[id].add(proxy);
      g.interaction.add({
        target: proxy,
        priority: 3, // over picking up the box it lies in, and over the well's board tools: the spanners lie in the well, under its target (#2125)
        isAvailable: () => open() && this.kit.place(id) === 'box',
        prompt: () => `Take ${this.the(id)} out of the toolbox`,
        feedback: 'pickUp',
        interact: () => this.takeOut(id),
      });
    }
    this.wellProxy = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.12), new THREE.MeshBasicMaterial({ visible: false }));
    this.wellProxy.position.y = 0.03;
    this.toolbox.model.userData.well?.add(this.wellProxy);
    g.interaction.add({
      target: this.wellProxy,
      priority: 2,
      isAvailable: () => open() && this.inWell().length > 0,
      prompt: () => (this.inWell().length === 1 ? `Take ${this.the(this.inWell()[0])} out of the toolbox` : 'Take a tool out of the toolbox'),
      feedback: () => (this.inWell().length === 1 ? 'pickUp' : 'own'), // a wheel of them opens, and picking one makes the sound
      interact: () => this.takeFromWell(),
    });
  }

  /** The board's tools put in the box, which lie in its well with no place of their own. */
  inWell(): string[] {
    return this.kit.inPlace('box').filter((id) => !BOX_SLOTS[id]);
  }

  takeFromWell(): void {
    const ids = this.inWell();
    if (ids.length === 1) {
      this.takeOut(ids[0]);
      return;
    }
    if (!ids.length || !this.game.openWheel) return;
    this.game.openWheel('Take out of the toolbox', ids.map((id) => ({ label: `The ${this.name(id)}`, run: () => (this.takeOut(id), this.game.audioHub?.useCue?.('pickUp')) })));
    this.game.player.lookEnabled = false;
    this.game.player.moveEnabled = false;
  }

  /** A proxy for a tool lying somewhere, to pick it up. */
  addLyingAct(id: string): void {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.visible = false;
    this.game.scene.add(proxy);
    this.lying[id] = proxy;
    this.game.interaction.add({
      target: proxy,
      priority: 1,
      isAvailable: () => this.kit.place(id) === 'ground' && this.models[id].visible && !this.game.player.isRiding && !this.game.handsFull && this.carrying?.id !== id,
      prompt: () => `Pick up ${this.the(id)}`,
      feedback: 'pickUp',
      interact: () => this.takeOut(id),
    });
  }

  takeOut(id: string): boolean {
    if (!this.kit.takeOut(id)) return false;
    this.sync();
    return true;
  }

  /** E on the board with a tool in your hands: on its outline, or one of the toolbox's on its own place while the box is on the bench (#2188). */
  hangUp(): void {
    const id = this.kit.held();
    if (!id) return;
    if (TOOL_BY_ID[id].home === 'box' ? !(this.hanging && this.kit.putInBox()) : !this.kit.hangUp()) return;
    this.sync();
  }

  /**
   * Whether the toolbox is on the bench, its tools hung on the board (#2188): there, not in your hands or a girl's, and not stood open by a
   * vehicle in a bay as in the yard. The bench says what "there" is (Bench.toolboxHere), as it wants the box there to open.
   */
  boxHangs(): boolean {
    return !this.standingOpen && !this.toolbox.held && !this.toolbox.carried && !!this.game.bench?.toolboxHere?.();
  }

  /** Whether `id` hangs on the board now: on its outline, or one of the toolbox's in it while the box is on the bench. */
  onBoard(id: string): boolean {
    const p = this.kit.place(id);
    return p === 'board' || (p === 'box' && this.hanging && TOOL_BY_ID[id].home === 'box');
  }

  /** While a job by hand begun at the bench is on, the toolbox there stands shut, as its tools are on the board (#2188): its prompt says so. */
  shutForJob(): boolean {
    const hand = this.game.bench?.hand;
    return this.hanging && !!hand?.active && !hand.yard;
  }

  putInBox(): void {
    if (!this.kit.putInBox()) return;
    this.sync();
  }

  /** G: the tool in your hands goes down at your feet, on whatever is there. */
  putDown(): void {
    const p = this.game.player.position;
    const yaw = this.game.player.yaw;
    const x = p.x - Math.sin(yaw) * 0.6;
    const z = p.z - Math.cos(yaw) * 0.6;
    this.kit.putDown({ x, z, yaw }); // on the ground there, sunk into long grass if it is
    this.sync();
  }

  /** Whether you have a tool in your hands. */
  get held(): boolean {
    return !!this.kit.held();
  }

  // What is to hand ------------------------------------------------------------------------------------------------

  /** Why a toolbox job's quick way can't be done for want of a tool in the box (`job` is a PANEL_TOOLS key), or null. */
  panelWhyNot(job: string): string | null {
    return this.kit.whyNot(PANEL_TOOLS[job] ?? [], false);
  }

  /** Why a bench job's steps can't be done for want of a tool (`slots` are their tool slots), or null. */
  benchWhyNot(slots: string[]): string | null {
    return this.kit.whyNot(slots, true);
  }

  /** Whether a bench step's tool slot is filled by something to hand. */
  toHand(slot: string): boolean {
    return !this.kit.missing([slot], true);
  }

  /** The tools in the box, in the kit's order. */
  inBox(): string[] {
    return this.kit.inPlace('box');
  }

  // Each frame ----------------------------------------------------------------------------------------------------

  update(dt: number): void {
    for (const id of this.kit.update(dt)) this.leaveOnBench(id); // Jess gives in, and leaves it on the bench rather than its outline
    // The toolbox opens while it stands open by a vehicle (#1616). On the bench it stays shut and its tools hang on the board over it (#2188,
    // where #1860 had it open through a job): put there they go up, picked up they go back in, a board tool packed in it hangs back up.
    this.toolbox.setOpen(!!this.standingOpen);
    if (this.toolbox.held || this.toolbox.carried) this.standingOpen = false;
    const hangs = this.boxHangs();
    if (hangs !== this.hanging) {
      if (hangs) for (const id of this.inWell()) this.kit.put(id, 'board');
      this.sync();
    }
    this.toolbox.update(dt);
    this.look -= dt;
    if (this.look > 0) return;
    this.look = 0.4;
    this.showLying();
  }

  /** The tools lying about: sunk into long grass, and from far off not seen there at all. */
  showLying(): void {
    const me = this.game.player.position;
    for (const id of TOOL_IDS) {
      const a = this.kit.at[id];
      const m = this.models[id];
      if (a.place !== 'ground' || this.carrying?.id === id) continue;
      const { x, z } = spotOf(a);
      const cover = a.y === null || a.y === undefined ? this.game.grassCoverAt(x, z) : 0;
      m.visible = cover === 0 || seen(cover, Math.hypot(x - me.x, z - me.z), this.game.lost.p);
    }
  }

  /** Puts every model where the kit says its tool is. */
  sync(): void {
    const g = this.game;
    this.hanging = this.boxHangs();
    const inBox = this.hanging ? [] : this.kit.inPlace('box'); // on the bench the box's own hang on the board (#2188)
    this.toolbox.holdTools(Object.fromEntries(Object.entries(this.models).filter(([id]) => inBox.includes(id))), inBox);
    for (const id of TOOL_IDS) {
      const a = this.kit.at[id];
      const m = this.models[id];
      const proxy = this.lying[id];
      proxy.visible = false;
      hangPose(m, id, false); // shut and fanned as it lies; hangTool opens or folds it again
      if (a.place === 'box' && BOX_SLOTS[id] && !this.hanging) continue; // the toolbox lays it in its slot (holdTools)
      if (a.place === 'box' && !BOX_SLOTS[id]) {
        m.removeFromParent(); // a board tool put in the box has no slot of its own there: in it, out of sight
        continue;
      }
      if (m.parent?.userData?.boxSlot) m.parent.remove(m);
      m.visible = true;
      m.scale.setScalar(1);
      m.rotation.order = 'XYZ';
      if (a.place === 'board' || a.place === 'box') hangTool(this.board, m, id); // a box tool here only while the box is on the bench
      else if (a.place === 'held') {
        g.camera.add(m);
        holdInView(m, `tool:${id}`); // its handle, and your hand, just out of shot (heldView.ts)
      } else if (a.place === 'jess' || this.carrying?.id === id) {
        m.visible = false;
        g.scene.add(m);
      } else {
        const { x, z, yaw } = spotOf(a);
        const ground = g.world.heightAt(x, z);
        const y = a.y ?? ground;
        const cover = a.y === null || a.y === undefined ? g.grassCoverAt(x, z) : 0;
        g.scene.add(m);
        layFlat(m, id);
        const wrap = m.position.clone().applyAxisAngle(UP, yaw); // its middle on the spot, turned to where it was put down
        m.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ'); // laid flat, then turned about the upright
        m.position.set(x + wrap.x, y + wrap.y - 0.012 * cover, z + wrap.z);
        proxy.position.set(x, y + 0.08, z);
        proxy.visible = true;
      }
    }
    this.toolbox.showLoose();
  }

  /** A tool Jess had goes down on the bench top, by the toolbox's place. */
  leaveOnBench(id: string): void {
    const at = this.benchSpot(id);
    this.kit.put(id, 'ground', at);
    this.sync();
  }

  /** A spot on the bench top for a tool left there: in a row along its front edge, clear of the toolbox and the rest, each lying lengthways. */
  benchSpot(id: string): { x: number, z: number, y: number, yaw: number } {
    const L = this.game.world.layout;
    const b = barnLocal(L).bench;
    const f = barnFrame(L);
    const i = TOOL_IDS.indexOf(id);
    const shape = TOOL_SHAPES[id];
    const wide = Math.max(...shape.outline.map((o) => (o.length === 3 ? o[2] * 2 : o[2]))); // across it, lying flat
    const lengthways = wide < shape.len; // most lie along the bench; one wider than it is long (the socket set's case) lies across
    const across = lengthways ? wide : shape.len;
    const p = f.toWorld(b.x - 1.35 + (i % 6) * 0.28, b.z + b.depth / 2 - Math.max(0.1, across / 2 + 0.03));
    return { x: p.x, z: p.z, y: this.floor + b.height + 0.004, yaw: f.yaw + (lengthways ? Math.PI / 2 : 0) + (i % 2) * Math.PI };
  }

  // The girls -----------------------------------------------------------------------------------------------------

  /** Jess's offers: borrowing a tool off the board (chooser.js 'borrowTool'). */
  borrowOffers(c: ToolGirl): (BorrowOffer & { take: () => void })[] {
    const me = c.root.position;
    const ctx = { girls: [{ id: c.character.id, free: c.availability().free, weight: c.params.borrowToolWeight ?? 0, distance: Math.hypot(me.x - this.stand.x, me.z - this.stand.z) }], pick: c.chance('borrowPick') }; // which she takes
    return this.kit.offers(ctx, this.hanging).map((o) => ({ ...o, take: () => this.handleBorrow(this.kit.take(o)) }));
  }

  /** She goes to the board and takes it down, giggling, and keeps it until you ask. */
  handleBorrow(e: { girl: string, tool: string }): void {
    const c = this.game.companions.find((o) => o.character.id === e.girl);
    if (!c) return;
    const go = c.sneakTo(this.stand, () => {
      if (!this.kit.borrowed(e.tool, e.girl, this.hanging)) return; // off the board, where the box's hang while it is on the bench
      this.sync();
      c.voice.say('prankGiggle', { force: true });
    });
    if (!go) this.kit.borrowFrom = this.kit.clock; // she couldn't set off: no cooldown
  }

  /** The debug panel and console: she borrows one now, whatever she'd choose. */
  forceBorrow(girl = 'jess', id: string | null = null): string {
    const tool = id ?? this.kit.borrowable(this.hanging)[0];
    if (!tool) return 'nothing on the board to borrow';
    this.handleBorrow({ girl, tool });
    return `${girl} is off to borrow the ${this.name(tool)}`;
  }

  /** The wheel's slices for what she has borrowed. */
  wheelOptions(c: ToolGirl): WheelOption[] {
    const pass = this.game.bench?.hand?.wheelOptions(c) ?? []; // the tool a job by hand wants, passed to you (workshop/handJobHost.ts, #220)
    return pass.concat(this.kit.keeping(c.character.id).map((id) => ({
      label: `Give me ${this.the(id)} back`,
      run: () => {
        const p = this.game.player.position;
        const yaw = this.game.player.yaw;
        if (!this.kit.askFor(id, { x: p.x - Math.sin(yaw) * 0.6, z: p.z - Math.cos(yaw) * 0.6, yaw })) return;
        this.sync();
        c.voice.say('prankGiggle', { force: true });
      },
    })));
  }

  /** Tools lying out of place, for Amy's tidy-ups (npc/tidyUp.ts): [{ id, kind: 'tool', x, z }]. */
  tidyThings(): { id: string, kind: string, x: number | undefined, z: number | undefined }[] {
    return TOOL_IDS.filter((id) => this.kit.place(id) === 'ground' && this.carrying?.id !== id && this.models[id].visible)
      .map((id) => ({ id: `tool:${id}`, kind: 'tool', x: this.kit.at[id].x, z: this.kit.at[id].z }));
  }

  /**
   * Amy goes to a tool left lying, picks it up and takes it where it lives: on its outline, or in the toolbox if the box is standing
   * somewhere. A tool from the box with the box in your hands goes on the bench by the board. `done(ok)` when she has finished or given up.
   */
  tidy(c: ToolGirl, thingId: string, done: (ok: boolean) => void): void {
    const id = thingId.slice(5);
    const a = this.kit.at[id];
    if (a?.place !== 'ground') return done(false);
    const here = c.root.position;
    const { x: ax, z: az } = spotOf(a);
    const d = Math.hypot(here.x - ax, here.z - az) || 1;
    const spot = { x: ax + ((here.x - ax) / d) * 0.6, z: az + ((here.z - az) / d) * 0.6 };
    const pick = () => {
      if (this.kit.place(id) !== 'ground') return done(false);
      this.carrying = { id, girl: c.character.id };
      this.sync();
      const toBox = TOOL_BY_ID[id].home === 'box' && !this.toolbox.held && !this.toolbox.carried;
      const box = this.toolbox.model.position;
      const dest = TOOL_BY_ID[id].home === 'board' || this.hanging ? this.stand : toBox ? { x: box.x + 0.6, z: box.z + 0.6 } : this.stand; // the box on the bench: its place on the board
      const put = () => {
        this.carrying = null;
        if (TOOL_BY_ID[id].home === 'board') this.kit.put(id, 'board');
        else if (toBox && !this.toolbox.held && !this.toolbox.carried) this.kit.put(id, 'box');
        else this.kit.put(id, 'ground', this.benchSpot(id));
        this.sync();
        done(true);
      };
      if (!c.sneakTo(dest, put, 2.6)) {
        this.carrying = null;
        this.kit.put(id, 'ground', { x: c.root.position.x, z: c.root.position.z, yaw: a.yaw });
        this.sync();
        done(false);
      }
    };
    if (!c.sneakTo(spot, pick, 2.6)) done(false);
  }

  /** She was called away with it in her hand: it goes down where she is. */
  dropCarried(): void {
    const carrying = this.carrying;
    if (!carrying) return;
    const c = this.game.companions.find((o) => o.character.id === carrying.girl);
    const id = carrying.id;
    this.carrying = null;
    const p = c?.root.position ?? this.stand;
    this.kit.put(id, 'ground', { x: p.x, z: p.z, yaw: 0 });
    this.sync();
  }

  // The farm save, the debug panel and the console ---------------------------------------------------------------

  toJSON(): ReturnType<ToolKit['toJSON']> {
    const p = this.game.player.position;
    const id = this.kit.held();
    const feet = id ? { x: p.x, z: p.z, yaw: this.game.player.yaw } : null;
    const carried = this.carrying?.id;
    const data = this.kit.toJSON(feet, (tool) => this.benchSpot(tool)); // each of Jess's in its own spot on the bench
    if (carried) data.tools[carried] = { place: TOOL_BY_ID[carried].home }; // she was putting it back: it is back
    return data;
  }

  restore(data: unknown): void {
    this.kit.restore(data);
    this.carrying = null;
    if (this.boxHangs()) for (const id of this.inWell()) this.kit.put(id, 'board'); // a board tool packed in it, loaded on the bench, hangs up
    this.sync();
  }

  describe(): string {
    return this.kit.describe();
  }

  /** Debug: stand the toolbox open where it is, or shut it. */
  debugOpen(open: boolean): string {
    if (this.toolbox.held) return 'put the toolbox down first';
    this.standingOpen = open;
    return open ? 'the toolbox is open on its trays' : 'the toolbox is shut';
  }

  /** Debug: put a tool somewhere ('box', 'board', 'bench' top, 'here' at your feet, 'hand'), or every tool home. */
  debugPut(id: string, where: string): string {
    if (id === 'all') {
      const held = this.kit.held();
      if (held) this.kit.put(held, TOOL_BY_ID[held].home);
      this.kit.home();
      this.sync();
      return 'every tool back where it lives';
    }
    if (!TOOL_BY_ID[id]) return `no tool called ${id}: ${TOOL_IDS.join(', ')}`;
    if (where === 'hand') {
      const had = this.kit.held();
      if (had && had !== id) this.kit.put(had, TOOL_BY_ID[had].home);
      this.kit.put(id, 'held');
    } else if (where === 'here') {
      const p = this.game.player.position;
      const yaw = this.game.player.yaw;
      this.kit.put(id, 'ground', { x: p.x - Math.sin(yaw) * 2, z: p.z - Math.cos(yaw) * 2, yaw });
    } else if (where === 'bench') this.kit.put(id, 'ground', this.benchSpot(id)); // left on the bench top, as Jess leaves one
    else if (where === 'box' || where === 'board') this.kit.put(id, where);
    else return 'where: box, board, bench, here or hand';
    this.sync();
    return `${this.name(id)}: ${where}`;
  }
}

// On the feature list (src/features.ts, #1885): the tool kit, the board over the bench, the tools in the toolbox and in your hands.
export const toolBoardFeature = defineFeature({
  name: 'updateToolBoard',
  stage: 'world, weather and effects: boards',
  tier: 'every',
  why: 'moves',
  needs: NEEDS,
  field: 'toolBoard',
  setup: (game) => {
    if (!isToolBoardGame(game)) throw new Error('updateToolBoard needs the toolbox, the bench, the girls, you and the world');
    return new ToolBoard(game);
  },
  tuning: (host) => [tuningGroup(TUNE.items, 'Tool kit', host.params, TOOL_KIT_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
