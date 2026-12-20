// The drag race down the strip (#1890, from game.ts's updateDrag and updateDragYou): you lined up on your side of the grid, the girl racing you
// out if she stops doing anything about it, her blip of the throttle said once, and the drag race's events acted on (drag.js). Its offers stay on
// the game (dragContext, dragApproach, dragYou, dragRoute), as the girls' chooser and the panel start one too. Tested on a stand-in game in
// tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';
import { onDragGrid } from './drag.ts';
import { stripFrame, stripPoint } from '../world/layout.ts';
import { aboutIt, byIdOf, type ContestGirl, type ContestQuad, type ContestUnit, type Hud, type Later } from './contestGame.ts';

interface Strip { x: number; z: number; yaw: number; length: number }
interface DragState {
  active: boolean;
  forced: boolean;
  phase: string;
  girl?: string | null;
  lane: number;
  picks?: Record<string, string> | null;
  ready: Set<string>;
  p: { gridBack: number, laneOffset: number, gridRadius: number, gridYaw: number };
  grid(id: string): void;
  ungrid(id: string): void;
  go(): boolean;
  finish(id: string): void;
  abort(id: string): void;
  update(dt: number, ctx: object): DragEvent[];
}
interface DragEvent { type: string; girl?: string; id?: string; lane?: number; blipped?: boolean; picks?: Record<string, string>; place?: number; time?: number }
interface DragGame {
  companions: ContestGirl[];
  drag: DragState;
  race: { active: boolean, p: { keepRidingChance: number } };
  world: { layout: { dragStrip: Strip } };
  girlUnits: ContestUnit[];
  /** you asking for one (askGirls), or null */
  asking: { kind: string } | null;
  ownership: { claims: object };
  hud: Hud;
  later: Later;
  achievements: { note(what: string): void };
  seed: number;
  /** game.recalling is set only once the bell has been rung, so it is not asked for */
  recalling?: unknown;
  askedGirls(asked: boolean): object[];
  askedOptions(ridden: object | null, asked: boolean): object;
  dragYou(ridden: object | null): object;
  dragRoute(lane: number): object[];
  dragApproach(e: DragEvent, ridden: object | null): void;
  sendToDrive(c: ContestGirl, quad: ContestQuad, options: object): void;
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): object;
  noteOutcome(who: string, what: string): void;
}
const ASKS = ['companions', 'drag', 'race', 'world', 'girlUnits', 'asking', 'ownership', 'hud', 'later', 'achievements', 'seed', 'askedGirls',
  'askedOptions', 'dragYou', 'dragRoute', 'dragApproach', 'sendToDrive', 'noteRecord', 'noteOutcome'];
const isDragGame = (g: object): g is DragGame => ASKS.every((n) => n in g);
// What `when` asks every frame: only the drag race, as the rest is checked once at setup.
interface DragOn { recalling?: unknown; drag: { active: boolean, forced: boolean } }
const isDragOn = (g: object): g is DragOn => 'drag' in g;
interface Ridden { id: string; quad: ContestQuad }
const isRidden = (r: object | null): r is Ridden => !!r && 'quad' in r && 'id' in r;

export class DragWatch {
  game: DragGame;
  /** seconds the girl racing you has been doing nothing about it */
  idle = 0;
  /** her blip of the throttle has been said, this drag race */
  blipSaid = false;
  /** whether she rides on after the finish */
  random: () => number;

  constructor(game: DragGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0xd7a9);
  }

  /** Your part: lined up on your side of the grid. */
  updateYou(ridden: Ridden | null): void {
    const drag = this.game.drag;
    if (drag.phase !== 'gather' && drag.phase !== 'countdown') return;
    const q = ridden?.quad;
    const s = this.game.world.layout.dragStrip;
    const point = stripPoint(s, -drag.p.gridBack, -drag.lane * drag.p.laneOffset);
    const dist = q ? Math.hypot(q.position.x - point.x, q.position.z - point.z) : Infinity;
    // Once lined up you may roll a little on a slope; the count-down only drops you if you really move off.
    const speed = q ? (drag.ready.has('you') && Math.abs(q.forwardSpeed) < 2 ? 0 : q.forwardSpeed) : 9;
    const on = !!q && ridden?.id === drag.picks?.you && onDragGrid({ dist, speed, yaw: q.yaw }, s.yaw, drag.p);
    if (on && !drag.ready.has('you')) {
      drag.grid('you');
      this.game.hud.toast('On the line. Waiting for her', 2);
    } else if (!on) drag.ungrid('you');
  }

  update(dt: number, ridden: Ridden | null): void {
    const g = this.game;
    const { drag, hud } = g;
    const s = g.world.layout.dragStrip;
    const byId = byIdOf(g.companions);
    const asked = g.asking?.kind === 'drag';
    const girls = g.askedGirls(asked);
    const options = g.askedOptions(ridden, asked);
    // The girl racing you has stopped doing anything about it (told to do something else, say): she's out.
    const racer = drag.active && drag.phase !== 'over' && drag.girl ? byId[drag.girl] : undefined;
    if (racer && drag.girl) {
      this.idle = aboutIt(racer) ? 0 : this.idle + dt;
      if (this.idle > 4) drag.abort(drag.girl);
    } else this.idle = 0;
    if (!drag.active) this.blipSaid = false;
    else if (drag.phase === 'blip' && !this.blipSaid) {
      this.blipSaid = true;
      if (drag.girl) byId[drag.girl]?.voice.say('dragBlip', { force: true });
    }
    this.updateYou(ridden);
    const along: Record<string, number> = {};
    if (drag.phase === 'countdown' || drag.phase === 'race') {
      const mine = ridden?.quad;
      if (mine) along.you = stripFrame(s, mine.position.x, mine.position.z).along;
      const spec = drag.girl ? drag.picks?.[drag.girl] : undefined;
      const hers = g.girlUnits.find((u) => u.id === spec)?.quad;
      if (hers && drag.girl) along[drag.girl] = stripFrame(s, hers.position.x, hers.position.z).along;
    }
    const race = (id: string, lane: number): object => ({
      route: g.dragRoute(lane),
      gridIndex: 1,
      assistYaw: s.yaw,
      cruise: 30, // flat out: the quad's power decides
      throttle: 1,
      keepDriving: this.random() < g.race.p.keepRidingChance,
      go: () => drag.go(),
      alive: () => drag.active,
      onGrid: () => drag.grid(id),
      onFinish: () => drag.finish(id),
      onAbort: () => drag.abort(id),
    });
    for (const e of drag.update(dt, { girls, options, claims: g.ownership.claims, busy: g.race.active, you: g.dragYou(ridden), along, length: s.length })) {
      const her = e.girl ? byId[e.girl] : undefined;
      const theirs = e.id ? byId[e.id] : undefined;
      if (e.type === 'approach') g.dragApproach(e, ridden);
      else if (e.type === 'chicken') her?.voice.say('dragChicken', { force: true });
      else if (e.type === 'invite' && her && e.girl) {
        her.voice.say(e.blipped ? 'dragAccepted' : 'dragAsked', { force: true });
        hud.toast('Drag race: line up on your side of the start line, pointing along the strip', 4);
        const r = race(e.girl, (e.lane ?? 0) * drag.p.laneOffset);
        const quad = g.girlUnits.find((u) => u.id === e.picks?.[e.girl ?? ''])?.quad;
        if (!quad) continue;
        if (her.fsm.is('driving') && her.drive && her.quad === quad) her.drive.reroute?.(r);
        else g.sendToDrive(her, quad, { race: r });
      } else if (e.type === 'countdown') {
        if (drag.girl) byId[drag.girl]?.voice.say('dragCount', { force: true });
      } else if (e.type === 'falseStart') {
        her?.voice.say('dragFalseStart', { force: true });
        hud.toast('False start. Back on the line', 2.5);
      } else if (e.type === 'go') hud.toast('Go!', 1.2);
      else if (e.type === 'finish' && e.id) {
        g.noteRecord('drag', e.id, e.time ?? 0, drag.picks?.[e.id]);
        if (e.id === 'you') {
          g.achievements.note('drags');
          if (e.place === 1) g.achievements.note('dragWins');
        }
        if (e.id === 'you') hud.toast(e.place === 1 ? 'You won!' : 'She won', 3);
        else if (e.place === 1) theirs?.voice.say('dragWin', { force: true });
        else g.later.add(2, () => theirs?.voice.say('dragLose', { force: true }));
        g.noteOutcome(e.id, e.place === 1 ? 'dragWon' : 'dragLost');
      } else if (e.type === 'out') {
        if (e.id === 'you') hud.toast('You are out of the race', 2.5);
        else theirs?.voice.say('dragOut', { force: true });
      } else if (e.type === 'cancel') hud.toast('Drag race called off', 2);
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or a drag race is on or asked for, and the bell has not been rung.
export const dragFeature = defineFeature({
  name: 'updateDrag',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'timer',
  when: (game, frame) => isDragOn(game) && !game.recalling && (frame.auto || game.drag.active || game.drag.forced),
  needs: [
    'achievements', 'askedGirls', 'askedOptions', 'asking', 'companions', 'drag', 'dragApproach', 'dragRoute', 'dragYou', 'girlUnits', 'hud', 'later',
    'noteOutcome', 'noteRecord', 'ownership', 'race', 'recalling', 'seed', 'sendToDrive', 'world',
  ],
  setup: (game) => {
    if (!isDragGame(game)) throw new Error('updateDrag needs the girls, the drag race and the strip');
    return new DragWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
