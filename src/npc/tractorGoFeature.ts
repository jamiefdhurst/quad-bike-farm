// A go on the big vehicles (#1890, from game.ts): Jess takes the tractor, the UTV, a Tor, a Crag or a car now and then, Amy has her day, each says
// what's happening on her go (the starting handle, setting off, stalls, lurches, crunched gears, done), and the other may climb in beside her
// (tractorGo.js, tractorGoLines.js). What a go is dealt and offered stays on the game, as the girls' chooser and the wheel ask it too
// (game.tractorGo, tractorGoContext, handleGoEvent, and tractorSeen, which a go started from the wheel resets). Tested on a stand-in game in
// tests/bigVehicleFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { GO_KINDS, TractorGo, TRACTORGO_PARAM_RANGES, type GoContext } from './tractorGo.ts';
import { girlOf, getOff, type LaterLine, type Point, type RideGirl, type Slot } from './rideGame.ts';

interface GoQuad { position: Point; shifter: { hops?: number, crunches?: number } }
interface GoGirl extends RideGirl {
  crankEvents: string[];
  drive?: { phase?: string, stalls: number, result?: string };
  homeQuad?: unknown;
}
/** What has been noticed about her go already, for her lines (game.tractorSeen). */
export interface Seen {
  stalls: number; hops: number; crunches: number; setOff: boolean; wasDriving: boolean; kind: string; vehicle?: string; joinRolled: boolean; joined: string | null;
}
interface Mount { freeSlot(at: Point): Slot | null }
interface GoGame {
  bigs: { unitOf(x: string): { quad: GoQuad } | null, mountOf(x: string): Mount | null, rideOf(x: string): { ask(id: string): void, dismiss(id: string): void } | null };
  companions: GoGirl[];
  tractorGo: TractorGo;
  tractorSeen: Record<string, Seen>;
  hayLater: LaterLine[];
  tractorGoContext(ridden: object | null): GoContext;
  handleGoEvent(ev: object): void;
}
const ASKS = ['bigs', 'companions', 'tractorGo', 'tractorSeen', 'hayLater', 'tractorGoContext', 'handleGoEvent']; // one list, as `when` asks it every frame
const isGoGame = (g: object): g is GoGame => ASKS.every((n) => n in g);

/** The start of each kind's lines on a go: a bought Vauclair is anyone's (#1438). */
const LINES: Record<string, string> = { tractor: 'tractorGo', utv: 'utvGo', tor: 'torGo', crag: 'cragGo', finch: 'carGo', griffin: 'carGo', vauclair: 'carGo' };

export class GoWatch {
  game: GoGame;
  /** the other girl on her way to climb in beside a driver */
  joins: { left: number, girl: GoGirl, kind: string, driver: string }[] = [];

  constructor(game: GoGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null): void {
    const g = this.game;
    for (const ev of g.tractorGo.update(dt, g.tractorGoContext(ridden))) g.handleGoEvent(ev);
    const later = (left: number, girl: GoGirl | undefined, key: string) => g.hayLater.push({ left, girl, key });
    for (const c of g.companions) {
      const id = c.character.id;
      const seen = (g.tractorSeen[id] ??= { stalls: 0, hops: 0, crunches: 0, setOff: false, wasDriving: false, kind: 'tractor', joinRolled: false, joined: null });
      const other = c.others()[0];
      const kind = seen.kind;
      const q = g.bigs.unitOf(seen.vehicle ?? kind)?.quad; // the one she chose
      if (!q) continue;
      const pre = LINES[kind];
      // The starting handle, on a flat battery.
      for (const e of c.crankEvents.splice(0)) {
        if (e === 'swing') c.voice.say('torGoSwing', { urgent: true });
        else if (e === 'kick') {
          c.voice.say('torGoKick', { urgent: true });
          later(1.5, other, 'torGoKickWatch');
        } else if (e === 'noLuck') {
          c.voice.say('torGoNoLuck', { urgent: true });
          seen.wasDriving = false;
        }
      }
      // The other girl may climb in beside her as she gets in (the tractor's is the mudguard ride's).
      if (kind !== 'tractor' && !seen.joinRolled && c.quad === q && c.fsm.is('mounting')) {
        seen.joinRolled = true;
        const go = g.tractorGo;
        if (go.random() < go.p.joinChance && other && other.fsm.is('idle') && other.root.position.distanceTo(q.position) < 30) {
          this.joins.push({ left: go.p.joinDelayMin + go.random() * (go.p.joinDelayMax - go.p.joinDelayMin), girl: other, kind: seen.vehicle ?? kind, driver: id });
          seen.joined = other.character.id;
        }
      }
      const driving = c.quad === q && c.fsm.is('driving');
      if (driving) {
        const d = c.drive ?? { stalls: 0 };
        seen.wasDriving = true;
        if (d.phase === 'drive' && !seen.setOff) {
          seen.setOff = true;
          c.voice.say(`${pre}SetOff`, { urgent: true });
          later(4, other, `${pre}Watch`);
        }
        if (d.stalls > seen.stalls) {
          seen.stalls = d.stalls;
          if (kind === 'tractor') c.voice.say('tractorGoStall', { urgent: true });
        }
        if ((q.shifter.hops ?? 0) > (seen.hops ?? 0)) {
          seen.hops = q.shifter.hops ?? 0;
          c.voice.say('tractorGoLurch', { urgent: true });
          if (other.root.position.distanceTo(q.position) < 30) later(1.4, other, 'tractorGoLurch');
        }
        if ((q.shifter.crunches ?? 0) > seen.crunches) {
          seen.crunches = q.shifter.crunches ?? 0;
          c.voice.say('torGoCrunch', { urgent: true });
          if (other.root.position.distanceTo(q.position) < 30) later(1.2, other, 'torGoCrunchWatch');
        }
      } else if (seen.wasDriving) {
        seen.wasDriving = false;
        if (c.drive?.result !== 'gaveUp') c.voice.say(`${pre}Done`, { urgent: true });
        this.endJoin(seen, seen.vehicle ?? kind);
      }
      // Back to her own quad once she's off it, so everything else that looks at her quad finds one of the girls'.
      if (c.homeQuad && c.quad === q && c.fsm.is('idle')) {
        c.quad = c.homeQuad;
        c.homeQuad = null;
      }
    }
    // The other girl setting off to climb in.
    for (const j of this.joins) j.left -= dt;
    for (const j of this.joins.filter((x) => x.left <= 0)) {
      const mount = g.bigs.mountOf(j.kind);
      const slot = mount && j.girl.fsm.is('idle') ? mount.freeSlot(j.girl.root.position) : null;
      if (mount && slot && j.girl.boardTrailer(mount, slot)) {
        g.bigs.rideOf(j.kind)?.ask(j.girl.character.id); // she stays until the driver's done
        j.girl.voice.say('utvBoard', { urgent: true });
      }
    }
    this.joins = this.joins.filter((x) => x.left > 0);
  }

  /** The driver is done: the girl who climbed in beside her climbs out. */
  endJoin(seen: Seen, kind: string): void {
    const id = seen.joined;
    seen.joined = null;
    const c = id ? girlOf(this.game.companions, id) : undefined;
    const mount = this.game.bigs.mountOf(kind);
    if (!c || !id || c.trailer !== mount) return;
    this.game.bigs.rideOf(kind)?.dismiss(id);
    getOff(c);
  }
}

// On the feature list (src/features.ts): while the girls act on their own and there is a vehicle on the farm they may have a go on.
export const tractorGoFeature = defineFeature({
  name: 'updateTractorGo',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'talk',
  when: (game, frame) => frame.auto && isGoGame(game) && GO_KINDS.some((k: string) => game.bigs.unitOf(k)),
  needs: ['bigs', 'companions', 'handleGoEvent', 'hayLater', 'tractorGo', 'tractorGoContext', 'tractorSeen'],
  setup: (game) => {
    if (!isGoGame(game)) throw new Error('updateTractorGo needs the big vehicles, the girls and their goes');
    return new GoWatch(game);
  },
  tuning: (host) => [tuningGroup(TUNE.girlsDo, 'Tractor go', host.game.tractorGo.p, TRACTORGO_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
