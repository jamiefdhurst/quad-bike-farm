// Amy's cone course (#1890, from game.ts's updateCones, finishCones and sayConeTidy): you and the girl on it timed through the gaps, she is out if
// she stops doing anything about it, the cones go over under whoever moves through them and Amy stands them up again, and a score goes to the
// board with whoever is near the end saying something (coneCourse.js, world/records.ts). Its offers stay on the game (climbContext,
// startConeCourse, which sets game.coneKnocking), as the girls' chooser and your asking start one too. Tested on a stand-in game in
// tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { formatValue } from '../world/records.ts';
import { layCone, type ConeCourseView } from '../world/startLine.ts';
import { courseMarks, missedLine, type CourseRun } from './coneCourse.ts';
import { aboutIt, byIdOf, nearestRemarking, youAt, type ContestGirl, type ContestQuad, type ContestUnit, type Hud, type Later, type Point } from './contestGame.ts';

interface ConeEvent { type: string; id: string; time?: number; gatesLeft?: number; cones?: number; misses?: number }
interface RecordResult { record?: boolean; quadBest?: boolean; previous?: { who: string } | null }
interface Cone { fall: number; dx: number; dz: number }
interface ConeGame {
  companions: ContestGirl[];
  coneCourse: {
    active: boolean;
    girl?: string | null;
    pick?: string | null;
    runs: Record<string, CourseRun | undefined>;
    abort(id: string | null | undefined): void;
    hit(id: string): void;
    update(dt: number, ctx: object): ConeEvent[];
  };
  coneField: {
    cones: Cone[];
    hit(things: object[]): { id: string | null }[];
    update(dt: number): boolean;
    tidySoon(): void;
  };
  coneView: { cones: Parameters<typeof layCone>[0][], markGates: ConeCourseView['markGates'] };
  /** the girl running it means to knock the cones (set by startConeCourse) */
  coneKnocking: boolean;
  coneGates: { x: number, z: number }[];
  girlUnits: ContestUnit[];
  player: { position: Point };
  hud: Hud;
  later: Later;
  achievements: { note(what: string): void };
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): RecordResult;
  noteOutcome(who: string, what: string): void;
}
const ASKS = ['companions', 'coneCourse', 'coneField', 'coneView', 'coneKnocking', 'coneGates', 'girlUnits', 'player', 'hud', 'later', 'achievements',
  'noteRecord', 'noteOutcome'];
const isConeGame = (g: object): g is ConeGame => ASKS.every((n) => n in g);
interface Ridden { id: string; quad: ContestQuad }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r && 'id' in r;

export class ConeWatch {
  game: ConeGame;
  /** seconds the girl on the course has been doing nothing about it */
  idle = 0;
  /** how many of your run's missed gates a toast has named */
  toldMissed = 0;
  /** the gate the cones were last marked for: -1 none, 0 the start while you wait, else the next gate of your run */
  shown = -1;

  constructor(game: ConeGame) {
    this.game = game;
  }

  update(dt: number, ridden: Ridden | null): void {
    const g = this.game;
    const cc = g.coneCourse;
    const field = g.coneField;
    const byId = byIdOf(g.companions);
    const at: Record<string, object> = {};
    const q = ridden?.quad;
    const you = youAt(ridden, g.player, !!cc.runs.you);
    if (you) at.you = you;
    if (cc.active) {
      const c = cc.girl ? byId[cc.girl] : undefined;
      const quad = g.girlUnits.find((u) => u.id === cc.pick)?.quad;
      if (c && quad && cc.girl) {
        const mine = c.quad === quad && c.fsm.is('driving');
        at[cc.girl] = { x: quad.position.x, z: quad.position.z, riding: mine, running: quad.engine.isRunning };
        this.idle = aboutIt(c) ? 0 : this.idle + dt;
        if (this.idle > 4) cc.abort(cc.girl);
      } else cc.abort(cc.girl);
    } else this.idle = 0;

    // The cones go over under whoever is moving through them.
    const things: object[] = [];
    const seen = new Set<ContestQuad>();
    const add = (quad: ContestQuad | undefined, id: string | null): void => {
      if (!quad || seen.has(quad)) return;
      seen.add(quad);
      things.push({ id, x: quad.position.x, z: quad.position.z, speed: Math.abs(quad.forwardSpeed) });
    };
    add(q, 'you');
    for (const u of g.girlUnits) add(u.quad, g.companions.find((c) => c.quad === u.quad && c.fsm.is('driving'))?.character.id ?? null);
    for (const c of g.companions) if (c.fsm.is('walking')) things.push({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, speed: 1.4, foot: true });
    for (const h of field.hit(things)) {
      if (h.id) cc.hit(h.id);
      if (h.id === 'you' && cc.runs.you?.state === 'running') g.hud.toast('Cone down', 0.8);
    }
    const tidied = field.update(dt);
    field.cones.forEach((c, i) => layCone(g.coneView.cones[i], c.fall, c.dx, c.dz));
    // Amy stands the cones up, saying so if she is about.
    if (tidied && byId.amy?.availability().canRemark) byId.amy.voice.say('coneTidy', { force: true });

    const pick = cc.pick ?? undefined;
    const knocking = g.coneKnocking;
    for (const e of cc.update(dt, { at })) {
      const quadId = e.id === 'you' ? ridden?.id : pick;
      if (e.type === 'start' && e.id === 'you') {
        this.toldMissed = 0;
        g.hud.toast('Go!', 1.2);
      } else if (e.type === 'gate' && e.id === 'you') this.gate(e.gatesLeft ?? 0);
      else if (e.type === 'out') {
        if (e.id === 'you') g.hud.toast('Cone course: you are out', 2.5);
        else byId[e.id]?.voice.say('coneOut', { force: true });
        field.tidySoon();
      } else if (e.type === 'finish') this.finish(e, quadId, knocking);
    }
    // Your run on the cones (#831): the slalom poles in the next gate's cones, from when you ask, and the gates behind you gone pale. Only
    // when it changes, so a frame with nothing new makes nothing.
    const run = cc.runs.you;
    const shown = !run ? -1 : run.state === 'waiting' ? 0 : run.state === 'running' ? run.next : -1;
    if (shown !== this.shown) {
      this.shown = shown;
      g.coneView.markGates(courseMarks(run));
    }
  }

  /** Through a gate on your run: a toast, which names any gate it skipped (each one costs seconds), and the finish when it is next. */
  gate(gatesLeft: number): void {
    const missed = this.game.coneCourse.runs.you?.missed ?? [];
    const skipped = missed.slice(this.toldMissed);
    this.toldMissed = missed.length;
    const next = gatesLeft > 1 ? '' : '. The finish cones are next';
    if (skipped.length) this.game.hud.toast(`${missedLine(skipped)}${next}`, 2);
    else this.game.hud.toast(`Gate${next}`, 1);
  }

  /** Someone has been through the finish cones: the score to the board, and what is said. */
  finish(e: ConeEvent, quadId: string | undefined, knocking: boolean): void {
    const g = this.game;
    const byId = byIdOf(g.companions);
    const r = g.noteRecord('cones', e.id, e.time ?? 0, quadId);
    const clean = e.cones === 0 && e.misses === 0;
    g.coneField.tidySoon();
    if (e.id !== 'you') {
      g.noteOutcome(e.id, clean && !knocking ? 'conesClean' : 'conesMessy');
      byId[e.id]?.voice.say(r.record ? 'coneRecord' : clean && !knocking ? 'coneClean' : 'coneDone', { force: true });
      return;
    }
    g.achievements.note('coneRuns');
    if (clean) g.achievements.note('coneClean');
    const cones = e.cones ?? 0;
    const misses = e.misses ?? 0;
    const extra = [cones ? `${cones} cone${cones > 1 ? 's' : ''} down` : '', misses ? `${misses} gate${misses > 1 ? 's' : ''} missed` : ''].filter(Boolean).join(', ');
    g.hud.toast(`Cone course: ${formatValue('cones', e.time ?? 0)}${extra ? ` (${extra})` : ', a clean round'}${r.record ? '. A record!' : r.quadBest ? '. Your best on this vehicle' : ''}`, 5);
    const timer = nearestRemarking(g.companions, g.coneGates[g.coneGates.length - 1], 40);
    timer?.voice.say(r.record ? 'coneYouRecord' : 'coneYou', { force: true });
    if (r.record && r.previous && r.previous.who !== 'you') {
      const loser = byId[r.previous.who];
      if (loser && loser !== timer) g.later.add(2.5, () => loser.voice.say('coneYouRecord', { force: true }));
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const conesFeature = defineFeature({
  name: 'updateCones',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'moves',
  needs: [
    'achievements', 'coneCourse', 'coneField', 'coneGates', 'coneKnocking', 'coneView', 'companions', 'girlUnits', 'hud', 'later', 'noteOutcome',
    'noteRecord', 'player',
  ],
  setup: (game) => {
    if (!isConeGame(game)) throw new Error('updateCones needs the girls, the cone course and its cones');
    return new ConeWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
