// Conkers (#1890, from game.ts's updateConkers): in autumn Jess throws one at you from the woods, from her hand as it goes back, and the throw
// plays out (conkers.js). Its context and its events stay on the game (conkerContext, handleConkerEvent), as the chooser and the panel start a
// throw too, and so does the conker's mesh, which the first throw makes. Tested on a stand-in game in tests/talkFeatures.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import { girlOf, isUnit, type TalkGirl, type TalkUnit } from './talkGame.ts';

interface ConkerGirl extends TalkGirl {
  rig?: { bones?: { RightHand?: THREE.Object3D } };
}
interface Spot { x: number, y: number, z: number }
interface ConkersGame {
  autumn: boolean;
  companions: ConkerGirl[];
  conkers: { update(dt: number, ctx: object): object[], position(): Spot | null };
  /** made when the first conker is thrown, so it is null until then */
  conkerMesh: { position: { set(x: number, y: number, z: number): void } } | null;
  conkerContext(ridden: TalkUnit | null): object;
  handleConkerEvent(e: object): void;
}
const ASKS = ['autumn', 'companions', 'conkers', 'conkerMesh', 'conkerContext', 'handleConkerEvent']; // one list, as `when` asks it every frame
const isConkersGame = (g: object): g is ConkersGame => ASKS.every((n) => n in g);

export class ConkerThrows {
  game: ConkersGame;
  /** where Jess's hand is, read into each frame rather than made */
  hand = new THREE.Vector3();

  constructor(game: ConkersGame) {
    this.game = game;
  }

  update(dt: number, ridden: TalkUnit | null): void {
    const game = this.game;
    const jess = girlOf(game.companions, 'jess');
    const ctx: { hand: Spot | null } = { ...game.conkerContext(ridden), hand: null };
    const hand = jess?.rig?.bones?.RightHand;
    if (hand) {
      const v = hand.getWorldPosition(this.hand);
      ctx.hand = { x: v.x, y: v.y, z: v.z };
    }
    for (const e of game.conkers.update(dt, ctx)) game.handleConkerEvent(e);
    const at = game.conkers.position();
    if (at && game.conkerMesh) game.conkerMesh.position.set(at.x, at.y, at.z);
  }
}

// On the feature list (src/features.ts): while the girls act on their own, in autumn.
export const conkersFeature = defineFeature({
  name: 'updateConkers',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'moves',
  when: (game, frame) => frame.auto && isConkersGame(game) && game.autumn,
  needs: ['autumn', 'companions', 'conkerContext', 'conkerMesh', 'conkers', 'handleConkerEvent'],
  setup: (game) => {
    if (!isConkersGame(game)) throw new Error('updateConkers needs the girls and the conkers');
    return new ConkerThrows(game);
  },
  update: (host, frame) => host.update(frame.dt, isUnit(frame.ridden) ? frame.ridden : null),
});
