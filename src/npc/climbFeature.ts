// The hill climb (#1890, from game.ts's updateClimb and finishClimb): you and the girl climbing timed through the gates, she is out if she stops
// doing anything about it, and a time goes to the board with whoever is near the top saying something (hillClimb.js, world/records.ts). Its
// offers stay on the game (climbContext, startHillClimb), as the girls' chooser and your asking start one too. Tested on a stand-in game in
// tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { formatValue } from '../world/records.ts';
import { aboutIt, byIdOf, nearestRemarking, youAt, type ContestGirl, type ContestQuad, type ContestUnit, type Hud, type Later, type Point } from './contestGame.ts';

interface ClimbEvent { type: string; id: string; time?: number; gatesLeft?: number }
interface RecordResult { record?: boolean; quadBest?: boolean; previous?: { who: string } | null }
interface ClimbGame {
  companions: ContestGirl[];
  hillClimb: {
    active: boolean;
    girl?: string | null;
    pick?: string | null;
    runs: Record<string, unknown>;
    abort(id: string | null | undefined): void;
    update(dt: number, ctx: object): ClimbEvent[];
  };
  girlUnits: ContestUnit[];
  player: { position: Point };
  climbGates: { x: number, z: number }[];
  cleanWatch: { clean: boolean, reset(): void };
  hud: Hud;
  later: Later;
  achievements: { note(what: string): void };
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): RecordResult;
  noteOutcome(who: string, what: string): void;
  noteChallenge(kind: string, value: number): { best?: boolean };
}
const ASKS = ['companions', 'hillClimb', 'girlUnits', 'player', 'climbGates', 'cleanWatch', 'hud', 'later', 'achievements', 'noteRecord', 'noteOutcome', 'noteChallenge'];
const isClimbGame = (g: object): g is ClimbGame => ASKS.every((n) => n in g);
interface Ridden { id: string; quad: ContestQuad }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r && 'id' in r;

export class ClimbWatch {
  game: ClimbGame;
  /** seconds the girl climbing has been doing nothing about it */
  idle = 0;

  constructor(game: ClimbGame) {
    this.game = game;
  }

  update(dt: number, ridden: Ridden | null): void {
    const g = this.game;
    const hc = g.hillClimb;
    const byId = byIdOf(g.companions);
    const at: Record<string, object> = {};
    const you = youAt(ridden, g.player, !!hc.runs.you);
    if (you) at.you = you;
    if (hc.active) {
      const c = hc.girl ? byId[hc.girl] : undefined;
      const quad = g.girlUnits.find((u) => u.id === hc.pick)?.quad;
      if (c && quad && hc.girl) {
        const mine = c.quad === quad && c.fsm.is('driving');
        at[hc.girl] = { x: quad.position.x, z: quad.position.z, riding: mine, running: quad.engine.isRunning };
        // She has stopped doing anything about it (told to do something else): out.
        this.idle = aboutIt(c) ? 0 : this.idle + dt;
        if (this.idle > 4) hc.abort(hc.girl);
      } else hc.abort(hc.girl);
    } else this.idle = 0;
    const pick = hc.pick ?? undefined;
    for (const e of hc.update(dt, { at })) {
      const quadId = e.id === 'you' ? ridden?.id : pick;
      if (e.type === 'start' && e.id === 'you') {
        g.cleanWatch.reset();
        g.hud.toast('Go!', 1.2);
      } else if (e.type === 'gate' && e.id === 'you') g.hud.toast((e.gatesLeft ?? 0) > 1 ? 'Gate' : 'Gate. The finish cones are next', 1.2);
      else if (e.type === 'out') {
        if (e.id === 'you') g.hud.toast('Hill climb: you are out', 2.5);
        else byId[e.id]?.voice.say('climbOut', { force: true });
      } else if (e.type === 'finish') this.finish(e, quadId);
    }
  }

  /** Someone has been through the finish cones: the time to the board, and what is said. */
  finish(e: ClimbEvent, quadId: string | undefined): void {
    const g = this.game;
    const byId = byIdOf(g.companions);
    const time = e.time ?? 0;
    const r = g.noteRecord('climb', e.id, time, quadId);
    if (e.id !== 'you') {
      g.noteOutcome(e.id, r.record ? 'climbRecord' : 'climbDone');
      byId[e.id]?.voice.say(r.record ? 'climbRecord' : 'climbDone', { force: true });
      return;
    }
    g.achievements.note('climbs');
    const clean = g.cleanWatch.clean ? g.noteChallenge('cleanClimb', time) : null;
    g.hud.toast(`Hill climb: ${formatValue('climb', time)}${r.record ? '. A record!' : r.quadBest ? '. Your best on this quad' : ''}${clean ? `. A clean run${clean.best ? ', your best' : ''}` : ''}`, 4);
    // Whoever is near the top has timed you.
    const timer = nearestRemarking(g.companions, g.climbGates[g.climbGates.length - 1], 40);
    timer?.voice.say(r.record ? 'climbYouRecord' : 'climbYou', { force: true });
    if (r.record && r.previous && r.previous.who !== 'you') {
      const loser = byId[r.previous.who];
      if (loser && loser !== timer) g.later.add(2.5, () => loser.voice.say('climbYouRecord', { force: true }));
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const climbFeature = defineFeature({
  name: 'updateClimb',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'event',
  needs: ['achievements', 'cleanWatch', 'climbGates', 'companions', 'girlUnits', 'hillClimb', 'hud', 'later', 'noteChallenge', 'noteOutcome', 'noteRecord', 'player'],
  setup: (game) => {
    if (!isClimbGame(game)) throw new Error('updateClimb needs the girls, the hill climb and its gates');
    return new ClimbWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
