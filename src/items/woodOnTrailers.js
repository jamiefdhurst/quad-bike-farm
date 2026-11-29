// Rounds and logs on the trailers (#342): E with one in your hands at the tipping trailer's tub or the bale trailer's bed lays it on, E at one
// lying there takes it off, and the panel can fill either. Where they lie, how many fit and what they weigh is items/woodLoad.js; the trailers
// hold them (vehicle/tipTrailer.js tips them out). Built by the log splitter's set-up (items/tractorWorkHost.js) as `game.woodOnTrailers`.

import * as THREE from 'three';
import { woodLoadPrompt } from './woodLoad.js';
import { TRAILER_SPEC } from '../vehicle/trailerModel.js';

export class WoodOnTrailers {
  constructor(game) {
    this.g = game;
  }

  /** E at the tipping trailer's tub or the bale trailer's bed with a round or a log in your hands: lay it on. */
  setUp(onFoot) {
    const g = this.g;
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    // The bale trailer's bed behind the low bales, to look at to load it (the tub has its own box already).
    const len = 0.4 - TRAILER_SPEC.rearZ;
    this.bedProxy = new THREE.Mesh(new THREE.BoxGeometry(TRAILER_SPEC.bedHalfWidth * 2, 0.7, len), hidden);
    this.bedProxy.position.set(0, TRAILER_SPEC.bedY + 0.3, TRAILER_SPEC.rearZ + len / 2);
    g.trailer.body.add(this.bedProxy);
    for (const [trailer, target, into] of [[g.tipTrailer, g.tipTrailer.proxy, 'in the trailer'], [g.trailer, this.bedProxy, 'on the bale trailer']]) {
      g.interaction.add({
        target,
        isAvailable: () => !!g.heldWood && onFoot(),
        prompt: () => woodLoadPrompt({ what: g.heldWood.kind, into, count: trailer.wood.count, room: this.room(trailer), blocked: this.blocked(trailer) }),
        feedback: 'putDown',
        interact: () => this.load(trailer),
      });
    }
  }

  /** How many rounds and logs fit on `trailer` (tunable: Wood on a trailer). */
  room(trailer) {
    const p = this.g.woodLoadParams;
    return trailer === this.g.tipTrailer ? p.tubRoom : p.bedRoom;
  }

  /** Why wood can't go on `trailer` now, or null. */
  blocked(trailer) {
    const g = this.g;
    if (trailer === g.tipTrailer) {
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

  load(trailer) {
    const g = this.g;
    const w = g.heldWood;
    if (!w || this.blocked(trailer) || trailer.wood.count >= this.room(trailer)) return false;
    return trailer.loadWood(w);
  }

  /** Picks a round or a log up off the ground, or off whichever trailer it lies on. */
  pickUp(w) {
    const g = this.g;
    if (w.onTrailer) for (const t of [g.tipTrailer, g.trailer]) t.releaseWood(w);
    w.pickUp(g.camera);
  }

  /** Fills a trailer with logs (or rounds where no logs are left lying hidden) as loading them by hand would (the panel and the scene). Returns how many went on. */
  debugFill(trailer = this.g.tipTrailer) {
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
