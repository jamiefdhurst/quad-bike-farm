// Rounds and logs on the trailers (#342): E with one in your hands at the tipping trailer's tub or the bale trailer's bed lays it on, E at one
// lying there takes it off, and the panel can fill either. Where they lie, how many fit and what they weigh is items/woodLoad.ts; the trailers
// hold them (vehicle/tipTrailer.ts tips them out). Built by the log splitter's set-up (items/tractorWorkHost.ts) as `game.woodOnTrailers`.

import * as THREE from 'three';
import { woodLoadPrompt, type WoodLoadParams } from './woodLoad.ts';
import type { WoodPiece } from './woodPieces.ts';
import type { ItemInteraction } from './itemShapes.ts';
import { TRAILER_SPEC } from '../vehicle/trailerModel.ts';

/** A trailer wood goes on (vehicle/tipTrailer.ts, vehicle/hayTrailer.ts): how much is on, and putting a piece on or taking it off its books. */
interface WoodTrailer {
  wood: { count: number };
  loadWood(piece: WoodPiece): boolean;
  releaseWood(piece: WoodPiece): boolean;
}

/** The tipping trailer: its tub's tip, whoever sits in it, and the box you look at to load it. */
export interface TipWoodTrailer extends WoodTrailer {
  bed: { tip: number };
  slots: { tub: { girl: unknown } };
  proxy: THREE.Object3D;
}

/** The bale trailer: a quad on it, its ramps, and its body the bed is part of. */
export interface BedWoodTrailer extends WoodTrailer {
  load: unknown;
  rampWant: unknown;
  ramp: number;
  body: THREE.Object3D;
}

/** The game, as the wood on the trailers reads it. */
export interface WoodTrailersGame {
  tipTrailer: TipWoodTrailer;
  trailer: BedWoodTrailer;
  interaction: ItemInteraction;
  heldWood: WoodPiece | null;
  woodLoadParams: Pick<WoodLoadParams, 'tubRoom' | 'bedRoom'>;
  muck: { empty: boolean };
  hay?: { onTrailer: unknown } | null;
  camera: THREE.Object3D;
  woodPieces?: unknown;
  logPieces: WoodPiece[];
  rounds: WoodPiece[];
}

export class WoodOnTrailers {
  declare g: WoodTrailersGame;
  declare bedProxy: THREE.Mesh;

  constructor(game: WoodTrailersGame) {
    this.g = game;
  }

  /** Whether `trailer` is the tipping trailer (the one other is the bale trailer). */
  isTip(trailer: TipWoodTrailer | BedWoodTrailer): trailer is TipWoodTrailer {
    return trailer === this.g.tipTrailer;
  }

  /** E at the tipping trailer's tub or the bale trailer's bed with a round or a log in your hands: lay it on. */
  setUp(onFoot: () => boolean): void {
    const g = this.g;
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    // The bale trailer's bed behind the low bales, to look at to load it (the tub has its own box already).
    const len = 0.4 - TRAILER_SPEC.rearZ;
    const bedProxy = new THREE.Mesh(new THREE.BoxGeometry(TRAILER_SPEC.bedHalfWidth * 2, 0.7, len), hidden);
    this.bedProxy = bedProxy;
    bedProxy.position.set(0, TRAILER_SPEC.bedY + 0.3, TRAILER_SPEC.rearZ + len / 2);
    g.trailer.body.add(bedProxy);
    const spots: [TipWoodTrailer | BedWoodTrailer, THREE.Object3D, string][] = [[g.tipTrailer, g.tipTrailer.proxy, 'in the trailer'], [g.trailer, bedProxy, 'on the bale trailer']];
    for (const [trailer, target, into] of spots) {
      g.interaction.add({
        target,
        isAvailable: () => !!g.heldWood && onFoot(),
        prompt: () => woodLoadPrompt({ what: this.held().kind, into, count: trailer.wood.count, room: this.room(trailer), blocked: this.blocked(trailer) }),
        feedback: 'putDown',
        interact: () => this.load(trailer),
      });
    }
  }

  /** The round or the log in your hands, which the prompt is only up for. */
  held(): WoodPiece {
    const w = this.g.heldWood;
    if (!w) throw new TypeError('no round or log in your hands');
    return w;
  }

  /** How many rounds and logs fit on `trailer` (tunable: Wood on a trailer). */
  room(trailer: TipWoodTrailer | BedWoodTrailer): number {
    const p = this.g.woodLoadParams;
    return trailer === this.g.tipTrailer ? p.tubRoom : p.bedRoom;
  }

  /** Why wood can't go on `trailer` now, or null. */
  blocked(trailer: TipWoodTrailer | BedWoodTrailer): string | null {
    const g = this.g;
    if (this.isTip(trailer)) {
      if (trailer.bed.tip > 0.02) return 'The tub is up';
      if (trailer.slots.tub.girl) return 'Someone is sitting in the tub';
      if (!g.muck.empty) return 'There is muck in the tub';
      return null;
    }
    if (trailer.load) return 'A quad is on the trailer';
    if (g.hay?.onTrailer) return 'There are hay bales on the trailer';
    if (trailer.rampWant || trailer.ramp > 0.02) return 'Put the ramps up first';
    return null;
  }

  load(trailer: TipWoodTrailer | BedWoodTrailer): boolean {
    const g = this.g;
    const w = g.heldWood;
    if (!w || this.blocked(trailer) || trailer.wood.count >= this.room(trailer)) return false;
    return trailer.loadWood(w);
  }

  /** Picks a round or a log up off the ground, or off whichever trailer it lies on. */
  pickUp(w: WoodPiece): void {
    const g = this.g;
    if (w.onTrailer) for (const t of [g.tipTrailer, g.trailer]) t.releaseWood(w);
    w.pickUp(g.camera);
  }

  /** Fills a trailer with logs (or rounds where no logs are left lying hidden) as loading them by hand would (the panel and the scene). Returns how many went on. */
  debugFill(trailer: TipWoodTrailer | BedWoodTrailer = this.g.tipTrailer): number {
    const g = this.g;
    if (!g.woodPieces || this.blocked(trailer)) return 0;
    let n = 0;
    while (trailer.wood.count < this.room(trailer)) {
      const w = g.logPieces.find((l) => l.state === 'hidden') ?? g.rounds.find((r) => r.onGround);
      if (!w || !trailer.loadWood(w)) break;
      n++;
    }
    return n;
  }
}
