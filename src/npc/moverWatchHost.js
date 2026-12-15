// The girls watching the vehicle mover in the running game (#1349; npc/moverWatch.js has the rules). It tells the pure module what the mover
// is doing (world/deliveryHost.js unloading something you bought, world/collectionHost.js fetching and loading something you sold) and where
// the girls are, walks a girl who chose to come to her spot beside the trailer, holds her there and has her say her line. The minds host
// (npc/mindsHost.js) builds it, asks it for offers and calls update() each frame inside its own frame guard (game.js is at its ceiling).

import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.js';
import { STRENGTH_KINDS } from '../vehicle/strength.js';
import { deliveryStop } from '../world/deliveryRoute.js';
import { MoverWatch, MOVER_WATCH_PARAM_RANGES, watchSpot } from './moverWatch.js';

const HOLD = 'moverWatch';

export class MoverWatchHost {
  constructor(game, watch = new MoverWatch()) {
    this.g = game;
    this.watch = watch;
    registerTuning(TUNE.girlsDo, 'Watching the mover', watch.p, MOVER_WATCH_PARAM_RANGES);
  }

  /**
   * What the mover is at that is worth watching: { job, arriving, host, unit } while she has stopped to unload a bought vehicle and until it is
   * down, or from fetching a sold one until it is up and strapped; otherwise null.
   */
  work() {
    const t = this.g.trafficHost;
    const m = t?.mover;
    if (m?.visit && m.record && (m.state === 'stopped' || m.state === 'unloading')) return { job: m.record, arriving: true, host: m, unit: m.unit };
    const c = t?.collector;
    if (c?.visit && c.job && ['fetch', 'bring', 'load'].includes(c.phase)) return { job: c.job, arriving: false, host: c, unit: c.unit };
    return null;
  }

  girl(id) {
    return this.g.companions.find((c) => c.character.id === id);
  }

  /** Her spot (index 0 or 1) beside the trailer, on the side away from the mover's pump. */
  spot(work, index) {
    const h = work.host;
    const s = watchSpot(h.trailer, deliveryStop(h.circle).pump, index, this.watch.p, work.arriving ? null : h.path);
    return { point: new THREE.Vector3(s.x, this.g.world.heightAt(s.x, s.z), s.z), facing: s.facing };
  }

  /** The offers for every girl (npc/chooser.js): those free and in the yard while the mover is at work. */
  offers() {
    const work = this.work();
    if (!work) return [];
    const { x, z } = work.host.circle;
    const girls = this.g.companions.map((c) => ({ id: c.character.id, free: c.availability().free, near: Math.hypot(c.root.position.x - x, c.root.position.z - z), weight: c.params.moverWatchWeight ?? 0 }));
    return this.watch.offers({ work, girls });
  }

  /** She's coming (her offer, or the panel's and the console's force): she's held, and walks to her spot. Returns false if there is nothing to watch. */
  take(o) {
    const work = this.work();
    const c = this.girl(o.girl);
    if (!work || !c) return false;
    const unit = work.unit;
    const ridden = unit ? STRENGTH_KINDS.reduce((s, k) => s + c.opinion.seconds(unit.id, k), 0) : 0;
    const fond = !!unit && (unit.spec?.owner === o.girl || this.g.ownership?.ownerOf?.(unit.id) === o.girl || ridden >= this.watch.p.fondAfter);
    const e = this.watch.take({ girl: o.girl, doubt: c.params.moverDoubt ?? 0, fond }, work);
    c.hold(HOLD, 'watching the mover');
    const s = this.spot(work, e.index);
    c.walkTo(s.point, s.facing);
    return true;
  }

  update() {
    if (!this.watch.active) return;
    const work = this.work();
    const girls = this.g.companions.map((c) => {
      const s = work && this.watch.watching.has(c.character.id) ? this.spot(work, this.watch.watching.get(c.character.id).index) : null;
      const there = !!s && c.fsm.is('idle') && Math.hypot(c.root.position.x - s.point.x, c.root.position.z - s.point.z) < this.watch.p.thereWithin;
      return { id: c.character.id, there, staying: c.fsm.is('idle', 'walking') };
    });
    for (const e of this.watch.update(0, { work, girls })) {
      const c = this.girl(e.girl);
      if (!c) continue;
      if (e.type === 'say') {
        c.voice.say(e.key, { urgent: true, force: true });
        if (work?.arriving) this.g.marketTalk?.said?.('moneyArrived'); // she has had her say on it: no "it has turned up" from the money talk as well
      }
      else if (e.type === 'done') c.release(HOLD);
    }
  }

  /** The panel's and the console's "come and watch the mover": a girl comes now if the mover is at work. Returns what happened. */
  force(id) {
    if (!this.work()) return 'the mover is not loading or unloading anything just now';
    if (this.watch.watching.has(id)) return 'she is already watching';
    return this.take({ girl: id }) ? 'she is coming over to watch' : 'she could not';
  }
}
