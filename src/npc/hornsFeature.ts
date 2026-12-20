// Horns (#1890, from game.ts's updateHorns): your beep (L), the girls' answers and Jess's creep-up (horns.js), every vehicle's horn sounding
// as it is held, and the clicks of its indicator relay and wiper stalk. The horns stay on the game (game.horns), as a girl sat waiting for you
// toots one too. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlOf, isUnit, type TalkGirl, type TalkQuad } from './talkGame.ts';

interface HornQuad extends TalkQuad {
  quirks: { horn(dt: number, held: boolean): boolean };
  hornHeld?: boolean;
  signalClick?: string | null;
  wiperClick?: boolean;
}
interface HornUnit {
  quad: HornQuad;
  ride: { setHorn(sounding: boolean): void };
}
interface HornsGame {
  achievements: { note(key: string): void };
  audioHub: { indicatorClick(on: boolean, at: object): void };
  companions: TalkGirl[];
  horns: {
    update(dt: number, ctx: object): { type: string, girl: string }[];
    beeping(id: string): boolean;
  };
  input: { isDown(code: string): boolean };
  menu: { isOpen: boolean };
  player: { position: { x: number, z: number } };
  units: HornUnit[];
}
const isHornsGame = (g: object): g is HornsGame => ['achievements', 'audioHub', 'companions', 'horns', 'input', 'menu', 'player', 'units'].every((n) => n in g);
const isHornUnit = (x: unknown): x is HornUnit => isUnit(x) && 'ride' in x;

export function updateHorns(game: HornsGame, dt: number, ridden: HornUnit | null): void {
  const { companions } = game;
  // A horn that works when it likes only sounds some of the time you hold it, and the girls only answer what they hear.
  const held = !!ridden && !game.menu.isOpen && game.input.isDown('KeyL');
  const honking = ridden ? ridden.quad.quirks.horn(dt, held) : false;
  const girls = companions.map((c) => {
    const driving = c.fsm.is('driving');
    return { id: c.character.id, x: c.root.position.x, z: c.root.position.z, yaw: c.quad.yaw, speed: Math.abs(c.quad.speed), driving, canHonk: driving || c.fsm.is('seated') };
  });
  const events = game.horns.update(dt, { you: { x: game.player.position.x, z: game.player.position.z, honking }, girls });
  for (const e of events) {
    if (e.type === 'answer') {
      girlOf(companions, e.girl)?.voice.say('hornAnswer', { force: true });
      if (ridden) game.achievements.note('hornAnswered');
    }
    else if (e.type === 'creep') girlOf(companions, 'jess')?.voice.say('hornJump', { force: true });
    else if (e.type === 'jump') girlOf(companions, e.girl)?.voice.say('hornJump', { force: true });
  }
  for (const u of game.units) {
    const c = companions.find((o) => o.quad === u.quad);
    const sounding = u === ridden ? honking : u.quad.quirks.horn(dt, !!c && game.horns.beeping(c.character.id));
    u.ride.setHorn(sounding);
    u.quad.hornHeld = sounding; // a wheel pad that sinks while it sounds
    if (u.quad.signalClick) {
      game.audioHub.indicatorClick(u.quad.signalClick === 'on', u.quad.position); // the relay, fading with distance
      u.quad.signalClick = null;
    }
    if (u.quad.wiperClick) {
      game.audioHub.indicatorClick(false, u.quad.position); // the wiper stalk's notch, the relay's lower tick
      u.quad.wiperClick = false;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const hornsFeature = defineFeature({
  name: 'updateHorns',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  needs: ['achievements', 'audioHub', 'companions', 'horns', 'input', 'menu', 'player', 'units'],
  setup: (game) => {
    if (!isHornsGame(game)) throw new Error('updateHorns needs the girls, you, the horns and the vehicles');
    return game;
  },
  update: (game, frame) => updateHorns(game, frame.dt, isHornUnit(frame.ridden) ? frame.ridden : null),
});
