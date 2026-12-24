// The scrap bin by the workbench and the old parts round it (#2190), drawn and worked. The old parts themselves (where each is) are
// workshop/oldParts.ts, kept by the bench; this stands the bin (workshop/scrapBinModel.ts) on the barn floor at `layout.scrapBin`, draws the
// old parts lying on the bench, in your hands and on top of the bin's scrap as copies of the models you held them up as (partModels.ts
// PartShelf.copy, so nothing is built in play), and gives E on each: a part on the bench into your hands, the one in your hands into the bin
// or back on the bench, and with empty hands everything in your pocket into the bin, with the clatter each makes. G puts the one in your hands
// down: on the bench if you are by it, otherwise in your pocket. Nothing runs each frame but a look at whether anything has moved, and G.

import * as THREE from 'three';
import { buildScrapBin, binSpots, lyingLift } from './scrapBinModel.ts';
import { MOST_SHOWN, oldName, type OldParts } from './oldParts.ts';
import { holdInView } from '../items/heldView.ts';
import type { PartShelf } from './partModels.ts';
import { PART_READINGS, type PartReading } from './heldPart.ts';
import type { ItemInteraction } from '../items/itemShapes.ts';
import { laidSound } from './handSound.ts';
import { benchTopSpots } from './benchTopModel.ts';
import type { HandSoundKind } from '../audio/workshopAudio.ts';

/** A place in the barn as the layout resolves it, in the world. */
interface Spot { x: number, z: number, yaw?: number }

/** The game, as the scrap bin reads it. */
export interface ScrapBinGame {
  scene: THREE.Object3D;
  camera: THREE.Object3D;
  interaction: ItemInteraction;
  handsFull: boolean;
  player: { isRiding: boolean, position: THREE.Vector3 };
  world: { layout: { scrapBin: Spot, bench: Spot & { length: number, height: number } }, heightAt(x: number, z: number): number, floorTopAt(x: number, z: number): number;
    props?: { barn?: object }; // the barn the world built, which the bin stands in (benchHost.ts makes none without it, as in a stand-in game)
  };
  input?: { wasPressed(code: string): boolean } | null;
  audioHub?: { useCue?(name: string): void } | null;
}

/** The bench, as the scrap bin reads it: its old parts, the box you look at it by, the models of the parts and whether one is held up now. */
export interface ScrapBench {
  old: OldParts;
  proxy: THREE.Object3D;
  parts: PartShelf | undefined;
  held: unknown;
  laid: string | null; // the part the job itself has lying on the bench, its own model, which goes once the job is past it
  clearPart(): void;
  hand?: { sounds: { play(kind: HandSoundKind, at: { x: number, y: number, z: number } | null): void } }; // the knock of a part laid on it (#2191)
}

/** How near the bench you are for G to lay the old part in your hands back on it, in metres from its middle (the toolbox's reach is 2.5). */
const BY_THE_BENCH = 2.5;

/** m: how far along the bench past the middle of its top's rag the first old part lies, clear of the rag's corner (#2227), and each the next. */
const SLOT = { pastRag: 0.234, step: 0.11 };

/**
 * Where the `i`th old part on a bench `length` long lies, from the middle of its top: `along` it towards the vice, past the bench top's rag
 * (#2227: the first lay on its corner), `out` towards its front, and how far each is turned askew.
 */
export function benchSlot(length: number, i: number): { along: number, out: number, askew: number } {
  return { along: benchTopSpots(length).rag.x + SLOT.pastRag + i * SLOT.step, out: 0.16, askew: 0.3 * Math.sin(i * 2.3) };
}

/** A drawn copy of an old part and the reading it shows. */
interface Shown { key: string, model: THREE.Group }

export class ScrapBin {
  declare game: ScrapBinGame;
  declare bench: ScrapBench;
  declare model: THREE.Group;
  declare binParts: THREE.Group;
  declare benchSlots: Shown[];
  declare binSlots: Shown[];
  declare inHand: Shown | null;
  declare proxy: THREE.Mesh;
  declare slotProxies: THREE.Mesh[];
  declare pool: Map<string, THREE.Group[]>;
  declare seen: number;
  declare ownSeen: boolean;

  constructor(game: ScrapBinGame, bench: ScrapBench, unseen: THREE.Material) {
    this.game = game;
    this.bench = bench;
    const at = game.world.layout.scrapBin;
    const y = game.world.floorTopAt(at.x, at.z);
    this.model = buildScrapBin();
    this.model.position.set(at.x, y, at.z);
    this.model.rotation.y = at.yaw ?? 0;
    game.scene.add(this.model);
    // The parts thrown in lie beside the bin's own group, not in it, as the bin's still meshes are merged (world/staticMerge.ts).
    this.binParts = new THREE.Group();
    this.binParts.name = 'scrapBinParts';
    this.binParts.position.set(at.x, y, at.z);
    this.binParts.rotation.y = at.yaw ?? 0;
    game.scene.add(this.binParts);
    this.benchSlots = [];
    this.binSlots = [];
    this.inHand = null;
    this.pool = new Map();
    // Every copy that can be shown at once, made now at load: a clone made in play makes a throwaway geometry and material for each of its
    // meshes (a bare Mesh's own, before the shared ones go in), which the smoke test counts as built in play. The bench and the bin show
    // at most MOST_SHOWN each, and one more is in your hands.
    const shelf = bench.parts;
    if (shelf) {
      for (const part of ['plug', 'piston']) {
        for (const kind of PART_READINGS[part] ?? []) this.pool.set(`${part}:${kind}`, Array.from({ length: MOST_SHOWN * 2 + 1 }, () => shelf.copy({ part, kind, gap: 0.7 })));
      }
    }
    this.seen = -1;
    this.ownSeen = false;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.36), unseen);
    this.proxy.position.set(at.x, y + 0.25, at.z);
    this.proxy.visible = false;
    this.proxy.name = 'scrapBinTarget';
    game.scene.add(this.proxy);
    const old = bench.old;
    const handsEmpty = (): boolean => !game.handsFull;
    game.interaction.add({
      target: this.proxy,
      priority: 1,
      isAvailable: () => !game.player.isRiding && !!old.binPrompt(handsEmpty()),
      prompt: () => old.binPrompt(handsEmpty()),
      feedback: 'own', // the clatter of each part going in (throwIn), metal or soft
      interact: () => this.throwIn(),
    });
    // E on an old part lying on the bench picks it up; with one in your hands, E on the bench lays it back.
    this.slotProxies = [];
    for (let i = 0; i < MOST_SHOWN; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), unseen);
      p.visible = false;
      p.name = `oldPart${i}`;
      game.scene.add(p);
      this.slotProxies.push(p);
      game.interaction.add({
        target: p,
        priority: 3, // over the bench's own box and the logbook lying on it
        isAvailable: () => !game.player.isRiding && !game.handsFull && !bench.held && !!old.onBench[i],
        prompt: () => `Pick up the ${oldName(old.onBench[i]?.part ?? 'part')}`,
        feedback: 'pickUp',
        interact: () => {
          if (this.jobsOwn() && i === old.onBench.length - 1) bench.clearPart(); // the job's own model of it goes with it
          old.pickUp(i);
          this.sync();
        },
      });
    }
    game.interaction.add({
      target: bench.proxy,
      priority: 1,
      isAvailable: () => !game.player.isRiding && !!old.inHand,
      prompt: () => ({ action: `Put the ${oldName(old.inHand?.part ?? 'part')} back on the bench`, keys: [['G', 'Put it down']] }),
      feedback: 'putDown',
      interact: () => {
        this.knockOnBench();
        old.layBack();
        this.sync();
      },
    });
    this.sync();
  }

  /** E on the bin: the old part in your hands, or everything in your pocket, in it, each with its clatter. */
  throwIn(): void {
    const cues = this.bench.old.throwIn(!this.game.handsFull);
    for (const cue of new Set(cues)) this.game.audioHub?.useCue?.(cue);
    this.sync();
  }

  /** The old part in your hands laid back on the bench: a knock on its top for what it is made of (#2191). */
  knockOnBench(): void {
    const part = this.bench.old.inHand?.part;
    const b = this.game.world.layout.bench;
    if (part) this.bench.hand?.sounds.play(laidSound(part), { x: b.x, y: b.height, z: b.z });
  }

  /** G with an old part in your hands: back on the bench if you are by it, otherwise in your pocket. */
  putDown(): void {
    const old = this.bench.old;
    if (!old.inHand) return;
    const b = this.game.world.layout.bench;
    const p = this.game.player.position;
    if (Math.hypot(p.x - b.x, p.z - b.z) < BY_THE_BENCH) {
      this.knockOnBench();
      old.layBack();
    } else old.pocketHeld();
    this.game.audioHub?.useCue?.('putDown');
    this.sync();
  }

  /** A copy of `reading`'s model from the pool, or a new one sharing the held model's geometry and materials. */
  copyOf(reading: PartReading): Shown | null {
    const shelf = this.bench.parts;
    if (!shelf) return null;
    const key = `${reading.part}:${reading.kind}`;
    const model = this.pool.get(key)?.pop() ?? shelf.copy(reading);
    return { key, model };
  }

  /** Puts a copy back in the pool, out of the scene. */
  free(s: Shown | null): void {
    if (!s) return;
    s.model.removeFromParent();
    const list = this.pool.get(s.key) ?? [];
    list.push(s.model);
    this.pool.set(s.key, list);
  }

  /** The copies in `slots` made to show `readings`, a copy kept where its slot shows the same reading. */
  fill(slots: Shown[], readings: PartReading[]): void {
    while (slots.length > readings.length) this.free(slots.pop() ?? null);
    readings.forEach((r, i) => {
      if (slots[i]?.key === `${r.part}:${r.kind}`) return;
      this.free(slots[i] ?? null);
      const s = this.copyOf(r);
      if (s) slots[i] = s;
    });
  }

  /** Where each old part is drawn: lying along the bench top's front towards the vice, in your hands, or on top of the bin's scrap. */
  sync(): void {
    const old = this.bench.old;
    this.seen = old.version;
    this.ownSeen = this.jobsOwn();
    const g = this.game;
    const b = g.world.layout.bench;
    const yaw = b.yaw ?? 0;
    const top = g.world.heightAt(b.x, b.z) + b.height + 0.01;
    const onBench = old.onBench;
    this.fill(this.benchSlots, onBench);
    this.benchSlots.forEach((s, i) => {
      const { along, out, askew } = benchSlot(b.length, i);
      const x = b.x + Math.cos(yaw) * along + Math.sin(yaw) * out;
      const z = b.z - Math.sin(yaw) * along + Math.cos(yaw) * out;
      const part = onBench[i].part;
      s.model.position.set(x, top + lyingLift(part), z);
      s.model.rotation.set(0, yaw + askew, Math.PI / 2); // on its side, each a little askew
      s.model.visible = !(this.ownSeen && i === onBench.length - 1); // the newest not drawn twice while the job's own model of it lies there
      if (s.model.parent !== g.scene) g.scene.add(s.model);
      this.slotProxies[i].position.set(x, top + 0.03, z);
    });
    const inBin = old.inBin;
    this.fill(this.binSlots, inBin);
    const spots = binSpots(inBin.length);
    this.binSlots.forEach((s, i) => {
      const at = spots[i];
      s.model.position.set(at.x, at.y + lyingLift(inBin[i].part), at.z);
      s.model.rotation.set(0, at.yaw, Math.PI / 2, 'YXZ');
      if (s.model.parent !== this.binParts) this.binParts.add(s.model);
    });
    const held = old.inHand;
    if (this.inHand && (!held || this.inHand.key !== `${held.part}:${held.kind}`)) {
      this.free(this.inHand);
      this.inHand = null;
    }
    if (held && !this.inHand) {
      this.inHand = this.copyOf(held);
      if (this.inHand) {
        g.camera.add(this.inHand.model);
        holdInView(this.inHand.model, `${held.part}Part`); // as it was held up, its grip out of shot
      }
    }
  }

  /** Each frame, from the bench's: G with one in your hands, and a look at whether anything has moved (laid by a job, pocketed in the yard). */
  update(): void {
    if (this.bench.old.inHand && !this.game.player.isRiding && this.game.input?.wasPressed('KeyG')) this.putDown();
    if (this.bench.old.version !== this.seen || this.jobsOwn() !== this.ownSeen) this.sync();
  }

  /** Whether the newest old part on the bench is still the job's own model, laid there by the look step (bench.ts layOnBench). */
  jobsOwn(): boolean {
    const last = this.bench.old.onBench.at(-1);
    return !!last && this.bench.laid === last.part;
  }

  /**
   * For the panel, the console and the scene: `where` 'bench' lays an old plug on the bench as a plug change would, 'bin' throws one of its own
   * in, leaving whatever is in your hands and pocket (#2227), and 'clear' takes every old part away. The plug's reading goes round them in
   * turn, so each looks different.
   */
  debugOld(where: 'bench' | 'bin' | 'clear'): string {
    const old = this.bench.old;
    if (where === 'clear') old.clear();
    else {
      const kinds = PART_READINGS.plug ?? ['oily'];
      const reading = { part: 'plug', kind: kinds[(old.binned + old.bench.length) % kinds.length], gap: 0.7 };
      if (where === 'bench') old.lay(reading);
      else old.throwOne(reading);
    }
    this.sync();
    return old.describe();
  }

  /** For the panel and the console: where the bin stands and where the old parts are. */
  describe(): string {
    const at = this.game.world.layout.scrapBin;
    return `the scrap bin at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}, at the workbench's back-wall end; ${this.bench.old.describe()}`;
  }
}
