// The gamepad's rumble as a feature (#1890, from game.ts): the seat's shake under you, sent to the pad's two motors each frame (input/rumble.js
// says what the motors should do). Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { Rumble, DEFAULT_RUMBLE_PARAMS, RUMBLE_RANGES, playRumble } from './rumble.ts';

interface RumbleGame {
  player: { seat: string | null };
  /** the vehicle you are on, front or back */
  boardUnit: { vibration: object } | null;
}
const isRumbleGame = (g: object): g is RumbleGame => 'player' in g && 'boardUnit' in g;

export class RumbleHost {
  game: RumbleGame;
  rumble: Rumble;

  constructor(game: RumbleGame) {
    this.game = game;
    this.rumble = new Rumble({ ...DEFAULT_RUMBLE_PARAMS });
  }

  update(dt: number): void {
    const board = this.game.boardUnit;
    const effect = this.rumble.update(dt, board ? board.vibration : null, { rider: this.game.player.seat === 'rider' });
    if (effect) playRumble(effect, navigator.getGamepads?.());
  }
}

// On the feature list (src/features.ts): every frame, once you have moved.
export const rumbleFeature = defineFeature({
  name: 'updateRumble',
  stage: 'player and items: rumble',
  tier: 'every',
  why: 'key',
  needs: ['boardUnit', 'player'],
  setup: (game) => {
    if (!isRumbleGame(game)) throw new Error('updateRumble needs you and what you are on');
    return new RumbleHost(game);
  },
  tuning: (host: RumbleHost) => [tuningGroup(TUNE.driving, 'Gamepad rumble', host.rumble.params, RUMBLE_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
