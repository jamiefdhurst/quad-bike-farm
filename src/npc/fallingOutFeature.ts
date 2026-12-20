// Falling out (#1890, from game.ts's updateFallingOut): while the girls are fallen out each tells you her side the first time you come close,
// they keep their distance, and stood about together near you it runs down faster; they make up on their own in the end (fallingOut.js,
// makeUp.js). What starts and ends it is acted on by the game (handleFallingOut), which the wheel and the debug panel reach too. Run while the
// girls act on their own or are fallen out. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import type { FeelGirl, Menu } from './feelingsGame.ts';

interface FallGirl extends FeelGirl {
  root: FeelGirl['root'] & { getWorldPosition(v: THREE.Vector3): THREE.Vector3 };
  tmpV: THREE.Vector3;
  warmingAt?: unknown;
  pendingSpot?: unknown;
  others(): FallGirl[];
  walkTo(to: THREE.Vector3, yaw: number): unknown;
}
interface FallingOutParams { togetherRange: number; togetherNearYou: number; sideRange: number; apartRange: number }
interface FallingOutGame {
  companions: FallGirl[];
  fallingOut: {
    p: FallingOutParams;
    active: boolean;
    clock: number;
    cause: { kind: string };
    update(dt: number, together: boolean): unknown;
    wantsToTell(id: string): boolean;
    tell(id: string): void;
  };
  makeUp: { update(dt: number): void, busy(id: string | undefined): boolean };
  player: { position: THREE.Vector3 };
  talkFloor: { left: number };
  banter?: { busy: boolean } | null;
  menu: Menu;
  world: {
    fields?: { areaOf(x: number, z: number): string, clampToArea(area: string, x: number, z: number, margin: number): { x: number, z: number } } | null;
    heightAt(x: number, z: number): number;
  };
  handleFallingOut(e: unknown): void;
}
const isFallingOutGame = (g: object): g is FallingOutGame =>
  ['companions', 'fallingOut', 'makeUp', 'player', 'talkFloor', 'menu', 'world', 'handleFallingOut'].every((n) => n in g);
interface FallingOutOn { fallingOut: { active: boolean } }
const isFallingOutOn = (g: object): g is FallingOutOn => 'fallingOut' in g;

export class FallingOutWatch {
  game: FallingOutGame;
  /** girl id -> the falling out's clock when she was last sent off from her friend */
  apartAt: Record<string, number> = {};

  constructor(game: FallingOutGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    const fo = g.fallingOut;
    const p = fo.p;
    g.makeUp.update(dt);
    if (g.companions.length < 2) return;
    const [a, b] = g.companions;
    const here = (c: FallGirl): THREE.Vector3 => c.root.getWorldPosition(c.tmpV.clone());
    const apart = here(a).distanceTo(here(b));
    const stood = (c: FallGirl): boolean => c.fsm.is('idle', 'resting');
    const you = g.player.position;
    const near = (c: FallGirl, range: number): boolean => here(c).distanceTo(you) < range;
    const together = fo.active && stood(a) && stood(b) && apart < p.togetherRange && near(a, p.togetherNearYou) && near(b, p.togetherNearYou);
    g.handleFallingOut(fo.update(dt, together));
    if (!fo.active) return;
    const floorFree = g.talkFloor.left <= 0 && !g.banter?.busy && !g.menu.isOpen;
    for (const c of g.companions) {
      const id = c.character.id;
      if (fo.wantsToTell(id) && floorFree && stood(c) && near(c, p.sideRange)) {
        fo.tell(id);
        c.voice.say(`side${fo.cause.kind[0].toUpperCase()}${fo.cause.kind.slice(1)}`, { force: true });
      }
      // Too close to her friend: she goes and stands further off (not a headlong rush, and not every frame).
      const clock = fo.clock;
      if (stood(c) && apart < p.apartRange && clock - (this.apartAt[id] ?? -Infinity) > 8 && !c.warmingAt && !c.pendingSpot && !g.makeUp.busy(id) && !g.makeUp.busy(c.others()[0]?.character.id)) {
        const friend = g.companions.find((o) => o !== c);
        if (!friend) continue;
        const from = here(friend);
        const me = here(c);
        const away = new THREE.Vector3(me.x - from.x, 0, me.z - from.z);
        if (away.lengthSq() < 0.01) away.set(1, 0, 0);
        away.normalize().multiplyScalar(p.apartRange + 3);
        const target = new THREE.Vector3(me.x + away.x, 0, me.z + away.z);
        const fields = g.world.fields;
        const area = fields?.areaOf(me.x, me.z);
        if (fields && area !== 'out') {
          const clamped = fields.clampToArea(area ?? '', target.x, target.z, 4);
          target.x = clamped.x;
          target.z = clamped.z;
        }
        target.y = g.world.heightAt(target.x, target.z);
        this.apartAt[id] = clock;
        c.walkTo(target, Math.atan2(from.x - target.x, from.z - target.z));
      }
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or are fallen out.
export const fallingOutFeature = defineFeature({
  name: 'updateFallingOut',
  stage: 'farm features: air',
  tier: 'tenth',
  why: 'talk',
  when: (game, frame) => frame.auto || (isFallingOutOn(game) && game.fallingOut.active),
  needs: ['banter', 'companions', 'fallingOut', 'handleFallingOut', 'makeUp', 'menu', 'player', 'talkFloor', 'world'],
  setup: (game) => {
    if (!isFallingOutGame(game)) throw new Error('updateFallingOut needs the girls, the falling out and the making up');
    return new FallingOutWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
