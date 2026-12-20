// Round the back of the barn, and her quad (#1890, from game.ts's updateRomance): a girl who likes you a lot asks you round the back of the
// barn, then onto her favourite quad, the scene plays through its fade, and tipping the quad you share with the girl you're locked in with is
// the one thing she won't forgive (romance.js, tryst.js). Asking is an offer the chooser and the wheel reach, so what it reads, how an event is
// acted on and how a scene starts and ends stay on the game (romanceContext, handleRomanceEvent, game.tryst, lookAtHer, endTryst). Run while
// the girls act on their own or a scene is playing. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { barnFrame } from '../world/barn.ts';
import type { FeelGirl } from './feelingsGame.ts';

interface RomanceQuad { isTipped: boolean }
interface RomanceGirl extends FeelGirl {
  root: FeelGirl['root'] & { position: { set(x: number, y: number, z: number): unknown }, rotation: { y: number } };
  heading: number;
}
interface Tryst {
  scene: { kind: string, fade: number, update(dt: number): string[] };
  girl: RomanceGirl;
}
interface Barn { x: number; z: number; halfX: number }
interface RomanceGame {
  companions: RomanceGirl[];
  romance: { lockedGirl: string | null, p: { betrayScore: number }, update(dt: number, ctx: object): object[], betray(id: string): void };
  favour: { unlock(id: string, score: number): void };
  tryst: Tryst | null;
  riddenUnit: { quad: RomanceQuad } | null | undefined;
  world: { layout: { barn: Barn }, heightAt(x: number, z: number): number };
  player: { moveTo(at: { x: number, y: number, z: number }): void };
  hud: { setFade(f: number): void };
  herOn(q: RomanceQuad): RomanceGirl | null;
  romanceContext(): object;
  handleRomanceEvent(e: object): void;
  lookAtHer(c: RomanceGirl): void;
  endTryst(c: RomanceGirl, kind: string): void;
}
const isRomanceGame = (g: object): g is RomanceGame =>
  ['companions', 'romance', 'favour', 'tryst', 'riddenUnit', 'world', 'player', 'hud', 'herOn', 'romanceContext', 'handleRomanceEvent', 'lookAtHer', 'endTryst']
    .every((n) => n in g);
interface TrystOn { tryst: unknown }
const isTrystOn = (g: object): g is TrystOn => 'tryst' in g;

export class RomanceWatch {
  game: RomanceGame;
  /** the quad you're on with the girl you're locked in with, to catch the moment you tip it */
  sharedQuad: RomanceQuad | null = null;
  sharedFor = 0;
  sharedTipped = false;

  constructor(game: RomanceGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    this.watchTippedQuads(dt);
    if (g.tryst) this.updateTryst(dt, g.tryst);
    else for (const e of g.romance.update(dt, g.romanceContext())) g.handleRomanceEvent(e);
  }

  /** The scene playing: put you and her in place behind the barn, her line at the moment and after, and the fade. */
  updateTryst(dt: number, tryst: Tryst): void {
    const g = this.game;
    const { scene, girl: c } = tryst;
    const kind = scene.kind;
    for (const e of scene.update(dt)) {
      if (e === 'place') {
        if (kind === 'barn') {
          // Behind the barn, you facing her.
          const b = g.world.layout.barn;
          const frame = barnFrame(g.world.layout);
          const behind = frame.toWorld(b.x - b.halfX - 3.2, b.z);
          const you = { x: behind.x, y: g.world.heightAt(behind.x, behind.z), z: behind.z };
          g.player.moveTo(you);
          const her = frame.toWorld(b.x - b.halfX - 2, b.z);
          c.root.position.set(her.x, g.world.heightAt(her.x, her.z), her.z);
          c.heading = frame.headingToWorld(-Math.PI / 2);
          c.root.rotation.y = c.heading;
        }
        g.lookAtHer(c);
      } else if (e === 'moment') {
        g.lookAtHer(c);
        c.voice.say(kind === 'quad' ? 'trystQuad' : 'trystBarn', { force: true });
      } else if (e === 'back') {
        c.voice.say(kind === 'quad' ? 'afterQuad' : 'afterBarn', { force: true });
      } else if (e === 'done') g.endTryst(c, kind);
    }
    g.hud.setFade(scene.fade);
  }

  /** The one thing she won't forgive: you tip a quad over with her on it. */
  watchTippedQuads(dt: number): void {
    const g = this.game;
    const locked = g.companions.find((c) => c.character.id === g.romance.lockedGirl);
    const q = g.riddenUnit?.quad;
    if (q && locked && !q.isTipped && g.herOn(q) === locked) {
      this.sharedQuad = q;
      this.sharedFor = 0;
    } else if (this.sharedQuad) {
      this.sharedFor += dt; // a tip throws you off first, so give it a few seconds
      if (!locked || this.sharedFor > 4) this.sharedQuad = null;
    }
    const tipped = this.sharedQuad?.isTipped;
    if (tipped && !this.sharedTipped && locked) {
      const id = locked.character.id;
      g.romance.betray(id);
      g.favour.unlock(id, g.romance.p.betrayScore);
      locked.voice.say('betrayed', { force: true });
      this.sharedQuad = null;
    }
    this.sharedTipped = !!tipped;
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or a scene is playing.
export const romanceFeature = defineFeature({
  name: 'updateRomance',
  stage: 'farm features: air',
  tier: 'every',
  why: 'camera',
  when: (game, frame) => frame.auto || (isTrystOn(game) && !!game.tryst),
  needs: [
    'companions', 'endTryst', 'favour', 'handleRomanceEvent', 'herOn', 'hud', 'lookAtHer', 'player', 'riddenUnit', 'romance', 'romanceContext',
    'tryst', 'world',
  ],
  setup: (game) => {
    if (!isRomanceGame(game)) throw new Error('updateRomance needs the girls, the romance and the scene');
    return new RomanceWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
