// A girl's phone ringing, each frame (#1890, from game.ts; npc/phoneCalls.ts): whether she is free and at the spot she walked off to, how far you
// are, and the phone kept at her ear while she talks. The calls' module, its tuning and acting on a call stay on the game (game.phoneCalls,
// handlePhoneCall), built after the feature list is set up and started by the chooser, the panel and the console; so this asks for them each
// frame. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlById, hasAll, type FoodGirl, type Point } from './foodGame.ts';

interface PhoneGirl extends FoodGirl {
  callSpot?: { x: number, z: number } | null;
  standingIdles?: { name?: string, left: number, force(name: string): void } | null;
}
interface PhoneGame {
  phoneCalls: { active: boolean, girl: string | null, session?: { phase?: string } | null, update(dt: number, ctx: object): object[] };
  companions: PhoneGirl[];
  player: { position: Point };
  handlePhoneCall(e: object): void;
}
const isPhoneGame = (g: object): g is PhoneGame => hasAll(g, ['phoneCalls', 'companions', 'player', 'handlePhoneCall']);

// On the feature list (src/features.ts): while the girls act on their own, or while a call is on.
export const phoneCallFeature = defineFeature({
  name: 'updatePhoneCall',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'talk',
  when: (game, frame) => frame.auto || (isPhoneGame(game) && game.phoneCalls.active),
  needs: ['companions', 'handlePhoneCall', 'phoneCalls', 'player'],
  setup: (game) => game,
  update: (game, frame) => {
    if (!isPhoneGame(game)) throw new Error('updatePhoneCall needs the phone calls, the girls and you');
    const pc = game.phoneCalls;
    const c = girlById(game.companions, pc.girl);
    const ctx = {
      girl: c
        ? {
            free: c.availability({ asked: true, mine: 'phoneCall' }).free,
            there: !!c.callSpot && c.fsm.is('idle') && Math.hypot(c.root.position.x - c.callSpot.x, c.root.position.z - c.callSpot.z) < 1.2,
            youDistance: c.root.position.distanceTo(game.player.position),
          }
        : null,
    };
    const idles = c?.standingIdles;
    if (c && pc.session?.phase === 'talking') {
      // Keeps the phone at her ear for the whole call (an idle pose only holds for a while), turned away from you.
      if (idles?.name !== 'phoneCall') idles?.force('phoneCall');
      if (idles) idles.left = Math.max(idles.left, 2);
    }
    for (const e of pc.update(frame.dt, ctx)) game.handlePhoneCall(e);
  },
});
