// Helmets and goggles, each frame (#1890, from game.ts; npc/headgear.ts): the girls fetching, hanging up and dropping theirs, each drawn where
// it is, Amy minding your bare head and liking it when you wear one, and the goggles over your view. What helmets offer, acting on them, drawing
// them and which ride a girl is on stay on the game (game.headgear, headgearContext, handleHeadgearEvent, syncHelmets, girlRide), as the chooser,
// her dressing and the panel reach them too; the goggles' overlay is the HUD's (game.gogglesOverlay). Tested on a stand-in game in
// tests/foodFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { HEADGEAR_PARAM_RANGES } from './headgear.ts';
import { isOpenVehicle } from '../effects/lensMud.ts';
import { girlById, hasAll, type FoodGirl, type Point } from './foodGame.ts';

interface HelmetGirl extends FoodGirl { params: { helmetNags: number } }
interface Ridden { model: object; quad: { position: Point, forwardSpeed: number } }
interface HeadgearGame {
  headgear: {
    p: { praiseFavour: number };
    you: object;
    update(dt: number, ctx: object): object[];
    watch(dt: number, ctx: object): { type: string, girl: string } | null | undefined;
  };
  companions: HelmetGirl[];
  player: { isRiding: boolean, position: Point };
  favour: { add(id: string, amount: number): void };
  gogglesOverlay: { update(you: object, open: boolean): void };
  menu: { isOpen: boolean };
  headgearContext(): object;
  handleHeadgearEvent(e: object): void;
  syncHelmets(): void;
  girlRide(c: HelmetGirl): object | null;
}
const ASKS = ['headgear', 'companions', 'player', 'favour', 'gogglesOverlay', 'menu', 'headgearContext', 'handleHeadgearEvent', 'syncHelmets', 'girlRide'];
const isHeadgearGame = (g: object): g is HeadgearGame => hasAll(g, ASKS);
const isRidden = (x: object | null): x is Ridden | null => x === null || ('model' in x && 'quad' in x);

// On the feature list (src/features.ts): every frame.
export const headgearFeature = defineFeature({
  name: 'updateHeadgear',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'poses',
  needs: ['companions', 'favour', 'girlRide', 'gogglesOverlay', 'handleHeadgearEvent', 'headgear', 'headgearContext', 'menu', 'player', 'syncHelmets'],
  setup: (game) => {
    if (!isHeadgearGame(game)) throw new Error('updateHeadgear needs the helmets, the girls and you');
    return game;
  },
  tuning: (game) => [tuningGroup(TUNE.girlsMoving, 'Helmets and goggles', game.headgear.p, HEADGEAR_PARAM_RANGES)],
  update: (game, frame) => {
    const dt = frame.dt;
    const ridden = isRidden(frame.ridden) ? frame.ridden : null;
    for (const e of game.headgear.update(dt, game.headgearContext())) game.handleHeadgearEvent(e);
    game.syncHelmets();
    // Amy minding your bare head, and liking it when you wear one.
    const open = !!ridden && isOpenVehicle(ridden.model);
    const here = game.player.isRiding && ridden ? ridden.quad.position : game.player.position;
    const e = game.headgear.watch(dt, {
      riding: open,
      speed: open && ridden ? ridden.quad.forwardSpeed : 0,
      girls: game.companions.map((c) => ({
        id: c.character.id,
        nags: c.params.helmetNags > 0,
        canRemark: c.availability().canRemark || !!game.girlRide(c),
        dist: Math.hypot(c.root.position.x - here.x, c.root.position.z - here.z),
      })),
    });
    const c = e && girlById(game.companions, e.girl);
    if (e && c) {
      if (e.type === 'nag') c.voice.say('helmetNag', { urgent: true, force: true });
      else {
        c.voice.say('helmetPraise', { urgent: true, chance: 0.9 });
        game.favour.add(e.girl, game.headgear.p.praiseFavour);
      }
    }
    game.gogglesOverlay.update(game.headgear.you, open && !game.menu.isOpen);
  },
});
