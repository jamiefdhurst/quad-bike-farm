// The girls bickering (#1890, from game.ts's updateBanter and updateGossip): what has just happened and what is going on round them become
// banter's triggers (banterWatch.js, pubVisit.js, race.js, quadOpinion.js, earlier.js, fallingOut.js), banter picks an exchange when the floor
// is free (banter.js), and they talk about you while they think you can't hear (gossip.js). Banter's own state stays on the game, made the
// first time this runs as it was (game.banter, game.banterWatch), as what you say to them and the falling out read it too. Every frame.
// Tested on a stand-in game in tests/feelingsFeatures.test.js.

import type * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import { Banter } from './banter.ts';
import { BANTER } from './banterLines.ts';
import { BanterWatch } from './banterWatch.ts';
import { disagreements, agreements, type QuadOpinion } from './quadOpinion.ts';
import type { FeelGirl, Menu, Point } from './feelingsGame.ts';

/** The banter that adds friction between them when it is said (fallingOut.js: digs). */
const FRICTION_BANTER = ['idle', 'favoured', 'rivals', 'strengths', 'watching', 'sharing', 'riding', 'corrected', 'swapped', 'stuck'];

import type { Trigger } from './banter.ts';
import { stream } from '../core/random.ts';
interface Riding { quad: { speed: number } }
const isRiding = (r: object | null): r is Riding => !!r && 'quad' in r;
type Speak = (speaker: string, text: string, opts?: object) => number;
interface BanterGirl extends FeelGirl {
  root: FeelGirl['root'] & { getWorldPosition(v: THREE.Vector3): THREE.Vector3 };
  tmpV: THREE.Vector3;
  isSeated?: boolean;
  opinion: QuadOpinion;
  params: { voice?: unknown };
  voice: FeelGirl['voice'] & {
    head: Point;
    lastDiagnosis?: { guess: string, truth: string } | null;
    speak(text: string, opts?: object): number;
    cut(): void;
  };
}
interface BanterTalk { busy: boolean; update(dt: number, triggers: Trigger[], speak: Speak, floorFree: boolean): object | null }
/** What an exchange that has just started was set off by, if it has. */
const whenOf = (exchange: object | null): string | null => (exchange && 'when' in exchange && typeof exchange.when === 'string' ? exchange.when : null);
interface BanterGame {
  seed: number;
  companions: BanterGirl[];
  banter?: BanterTalk | null;
  banterWatch?: { triggers(dt: number, ctx: object): Trigger[] } | null;
  camera: { position: Point };
  menu: Menu;
  player: { isRiding: boolean, position: Point, velocity: { x: number, z: number } };
  world: { props: { village?: { shape: { pubStop?: object | null } } | null } };
  units: { quad: { engine: { isRunning: boolean }, position: Point } }[];
  favour: { rivalry(): { favoured: string, other: string } | null };
  pubVisit: { triggers(dt: number, pub: object | null, you: Point, speed: number, girls: object[]): Trigger[] };
  /** who won the race just finished, for them to bicker about; set by the race */
  raceResult?: object | null;
  /** who led and who followed after follow the leader swapped; set by the convoy */
  convoySwapped?: object | null;
  race: { rivalry(): object | null };
  strengthTruth: (id: string, kind: string) => number;
  earlier: { triggers(dt: number, events: unknown[], ready: boolean): Trigger[], spoke(started: object | null): void };
  dayEvents: { list: unknown[] };
  fallingOut: { active: boolean };
  fallingOutEvents: Trigger[];
  talkFloor: { left: number, banter: boolean };
  gossip: { busy: boolean, p: { noticeRange: number }, update(dt: number, ctx: object, speak: Speak, cutAll: () => void): { type: string, girl: string }[] };
  comparing: { busy: boolean };
  strengthIds(): string[];
  noteFriction(kind: string): void;
  girlSees(c: BanterGirl, at: Point): boolean;
  notice(kind: string, at: { x: number, y: number, z: number }, o: { key: string }): void;
}
// game.dayEvents is made after the features are set up (farm/endOfDayHost.ts), so it is not asked for here; banter reads it once play starts.
const isBanterGame = (g: object): g is BanterGame =>
  ['seed', 'companions', 'camera', 'menu', 'player', 'world', 'units', 'favour', 'pubVisit', 'race', 'strengthTruth', 'earlier', 'fallingOut',
    'fallingOutEvents', 'talkFloor', 'gossip', 'comparing', 'strengthIds', 'noteFriction', 'girlSees', 'notice'].every((n) => n in g);

export class BanterHost {
  game: BanterGame;
  /** which of them raises their differing views of the quads next: Amy when true */
  strengthTurn = false;

  constructor(game: BanterGame) {
    this.game = game;
  }

  /** The girls bickering with each other (banter.js), when there's a moment for it. */
  update(dt: number, ridden: object | null): void {
    const g = this.game;
    const companions = g.companions;
    if (companions.length < 2) return;
    const banter = g.banter ?? (g.banter = new Banter(BANTER, { random: stream(g.seed, 'banter') }));
    const watch = g.banterWatch ?? (g.banterWatch = new BanterWatch());
    let triggers = watch.triggers(dt, { companions, ridden, you: g.camera.position, wheelOpen: g.menu.isOpen, rivalry: g.favour.rivalry() });
    const byId = Object.fromEntries(companions.map((c) => [c.character.id, c]));
    // Jess has just guessed wrong about a running quad with Amy close by: she puts her right.
    const jess = byId.jess;
    const said = jess?.voice?.lastDiagnosis;
    if (jess && said) {
      jess.voice.lastDiagnosis = null;
      const amy = byId.amy;
      if (amy && !amy.fsm.is('driving', 'starting') && amy.voice.head.distanceTo(jess.voice.head) < 10) {
        triggers.push({ when: 'corrected', edge: true, roles: { guesser: 'jess', corrector: 'amy', guess: said.guess, truth: said.truth } });
      }
    }
    // Waiting in the village pub's car park with you, and pulling away from it (npc/pubVisit.ts).
    const at = (c: BanterGirl): THREE.Vector3 => c.root.getWorldPosition(c.tmpV.clone());
    triggers.push(
      ...g.pubVisit.triggers(
        dt,
        g.world.props.village?.shape.pubStop ?? null,
        g.camera.position,
        isRiding(ridden) && g.player.isRiding ? ridden.quad.speed : 0,
        companions.map((c) => ({ x: at(c).x, z: at(c).z, settled: c.fsm.is('idle', 'resting') || (c.isSeated && !c.fsm.is('driving')) })),
      ),
    );
    // A race has just finished, or one of them is well ahead on wins (npc/race.ts).
    if (g.raceResult) {
      triggers.push({ when: 'raced', edge: true, roles: g.raceResult });
      g.raceResult = null;
    }
    if (g.convoySwapped) {
      triggers.push({ when: 'swapped', edge: true, roles: g.convoySwapped });
      g.convoySwapped = null;
    }
    const rivals = g.race.rivalry();
    const [first, second] = companions;
    if (rivals && first.fsm.is('idle') && second.fsm.is('idle') && first.root.position.distanceTo(second.root.position) < 12) triggers.push({ when: 'rivals', roles: rivals });
    // They have each worked out which quad is best at what, and differ (or for once agree): npc/quadOpinion.ts.
    if (first.fsm.is('idle') && second.fsm.is('idle') && first.root.position.distanceTo(second.root.position) < 12) {
      const ids = g.strengthIds();
      const clash: { kind: string }[] = disagreements(first.opinion, second.opinion, ids, g.strengthTruth);
      if (clash.length) {
        const turn = this.strengthTurn ? 'amy' : 'jess';
        for (const d of clash) triggers.push({ when: 'strengths', roles: { kind: d.kind, starter: turn } });
      }
      const agreed: { kind: string }[] = agreements(first.opinion, second.opinion, ids, g.strengthTruth);
      for (const a of agreed) triggers.push({ when: 'strengthsAgree', roles: { kind: a.kind } });
    }
    // Something from earlier today is old enough to bring up while they are stood about together (npc/earlier.ts).
    const stoodAbout = first.fsm.is('idle') && second.fsm.is('idle') && first.root.position.distanceTo(second.root.position) < 12;
    triggers.push(...g.earlier.triggers(dt, g.dayEvents.list, stoodAbout && !g.fallingOut.active));
    // Fallen out: the friendly digs stop and the bickering turns sharp.
    for (const t of g.fallingOutEvents.splice(0)) triggers.push(t);
    if (g.fallingOut.active) {
      const standingAbout = triggers.some((t) => t.when === 'idle');
      triggers = triggers.filter((t) => !['idle', 'favoured', 'rivals'].includes(t.when));
      if (standingAbout) triggers.push({ when: 'fallenOut' });
    }
    const speak: Speak = (speaker, text, opts) => {
      const c = byId[speaker];
      return c?.params.voice ? c.voice.speak(text, opts) : 0;
    };
    const started = banter.update(dt, triggers, speak, g.talkFloor.left <= 0 && !g.menu.isOpen && !g.gossip.busy && !g.comparing.busy);
    g.earlier.spoke(started);
    const when = whenOf(started);
    if (when === 'strengths') this.strengthTurn = !this.strengthTurn; // the other one raises it next time
    if (when !== null && FRICTION_BANTER.includes(when)) g.noteFriction('digs');
    g.talkFloor.banter = banter.busy || g.gossip.busy || g.comparing.busy;
    this.updateGossip(dt, byId, speak, banter);
  }

  /** Talking about you while they think you can't hear (npc/gossip.ts). */
  updateGossip(dt: number, byId: Record<string, BanterGirl | undefined>, speak: Speak, banter: BanterTalk): void {
    const g = this.game;
    const you = g.player.position;
    const girls = g.companions.map((c) => ({
      id: c.character.id,
      x: c.root.position.x,
      z: c.root.position.z,
      free: c.availability().free,
      sees: g.girlSees(c, you),
    }));
    const loud = g.menu.isOpen || g.units.some((u) => u.quad.engine.isRunning && girls.some((o) => Math.hypot(u.quad.position.x - o.x, u.quad.position.z - o.z) < g.gossip.p.noticeRange));
    const v = g.player.velocity;
    const ctx = { you: { x: you.x, z: you.z, onFoot: !g.player.isRiding, speed: Math.hypot(v.x, v.z) }, girls, loud, floorFree: g.talkFloor.left <= 0 && !banter.busy };
    for (const e of g.gossip.update(dt, ctx, speak, () => g.companions.forEach((c) => c.voice.cut()))) {
      if (e.type === 'noticed') g.notice('creep', { x: you.x, y: you.y + 1.6, z: you.z }, { key: 'creep' }); // they turn to look as they stop dead
      else byId[e.girl]?.voice.say('gossipCaught', { urgent: true, force: true });
    }
  }
}

// On the feature list (src/features.ts): every frame, last of the farm's features.
export const banterFeature = defineFeature({
  name: 'updateBanter',
  stage: 'farm features: air',
  tier: 'tenth',
  why: 'talk',
  needs: [
    'seed',
    'banter', 'banterWatch', 'camera', 'companions', 'comparing', 'convoySwapped', 'dayEvents', 'earlier', 'fallingOut', 'fallingOutEvents',
    'favour', 'girlSees', 'gossip', 'menu', 'noteFriction', 'notice', 'player', 'pubVisit', 'race', 'raceResult', 'strengthIds', 'strengthTruth',
    'talkFloor', 'units', 'world',
  ],
  setup: (game) => {
    if (!isBanterGame(game)) throw new Error('updateBanter needs the girls, banter and what it is about');
    return new BanterHost(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
