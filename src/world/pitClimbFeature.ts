// Your pit climb (#1890, from game.ts's updatePitClimb and finishPitClimb): the clock, the gate and the finish up the gravel pit's wall, and the
// time to the board with whoever is near the top saying something (pitClimb.js, records.js). Tested on a stand-in game in
// tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { pitMessage } from './pitClimb.ts';

interface Point { x: number; z: number }
interface PitQuad { position: Point; engine: { isRunning: boolean } }
interface PitGirl {
  root: { position: Point };
  voice: { say(key: string, o?: object): unknown };
  availability(): { canRemark?: boolean };
}
interface PitEvent { type: string; time?: number }
interface PitGame {
  /** null on a farm with no gravel pit */
  pitClimb: { run: unknown, update(dt: number, at: object | null): PitEvent[] } | null;
  pitGates: Point[] | null;
  player: { position: Point };
  companions: PitGirl[];
  /** pitMessage gives null for an event with nothing to say, as before */
  hud: { toast(text: string | null, seconds?: number): void };
  achievements: { note(what: string): void };
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): { record?: boolean };
}
const isPitGame = (g: object): g is PitGame => ['pitClimb', 'pitGates', 'player', 'companions', 'hud', 'achievements', 'noteRecord'].every((n) => n in g);
interface Ridden { id: string; quad: PitQuad }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r && 'id' in r;

export class PitClimbWatch {
  game: PitGame;

  constructor(game: PitGame) {
    this.game = game;
  }

  update(dt: number, ridden: Ridden | null): void {
    const g = this.game;
    const pc = g.pitClimb;
    if (!pc) return;
    const q = ridden?.quad;
    let at = null;
    if (q) at = { x: q.position.x, z: q.position.z, riding: true, running: q.engine.isRunning };
    else if (pc.run) at = { x: g.player.position.x, z: g.player.position.z, riding: false, running: false };
    for (const e of pc.update(dt, at)) {
      if (e.type === 'finish') this.finish(e, ridden);
      else g.hud.toast(pitMessage(e), e.type === 'out' ? 2.5 : 1.2);
    }
  }

  /** You have been through the finish cones over the lip: the time to the board, and whoever is near the top says something. */
  finish(e: PitEvent, ridden: Ridden | null): void {
    const g = this.game;
    const r = g.noteRecord('pit', 'you', e.time ?? 0, ridden?.id);
    g.achievements.note('pitClimbs');
    g.hud.toast(pitMessage(e, r), 4);
    const top = g.pitGates?.[g.pitGates.length - 1];
    if (!top) return;
    const d = (c: PitGirl): number => Math.hypot(c.root.position.x - top.x, c.root.position.z - top.z);
    const timer = g.companions.filter((c) => c.availability().canRemark && d(c) < 45).sort((a, b) => d(a) - d(b))[0];
    timer?.voice.say(r.record ? 'pitRecord' : 'pitYou', { force: true });
  }
}

// On the feature list (src/features.ts): every frame, on a farm with a gravel pit.
export const pitClimbFeature = defineFeature({
  name: 'updatePitClimb',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'event',
  needs: ['achievements', 'companions', 'hud', 'noteRecord', 'pitClimb', 'pitGates', 'player'],
  setup: (game) => {
    if (!isPitGame(game)) throw new Error('updatePitClimb needs the pit climb, its gates and the girls');
    return new PitClimbWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
