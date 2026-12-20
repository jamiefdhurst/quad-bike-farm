// Seats that slam (#1890, from game.ts): a seat's spring bottoms out, or a trailer's bed throws her up, and whoever is sat there reacts, now and
// then. Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import type { HabitGirl } from './habitGame.ts';

interface Slam { kind: string; up?: boolean; strength: number }
interface SlamGirl extends HabitGirl {
  trailer?: { quad?: unknown } | null;
  traSlot?: { name?: string, rear?: boolean } | null;
}
interface SlamGame {
  units: { quad: { seatSlams: Slam[] } }[];
  companions: SlamGirl[];
}
const isSlamGame = (g: object): g is SlamGame => ['units', 'companions'].every((n) => n in g);

const SEAT_LINES: Record<string, string> = { pillion: 'seatPillion', rack: 'seatRack', rear: 'seatRear', bed: 'seatBed' };

export class SeatSlams {
  game: SlamGame;

  constructor(game: SlamGame) {
    this.game = game;
  }

  update(): void {
    const { units, companions } = this.game;
    for (const unit of units) {
      const q = unit.quad;
      for (const slam of q.seatSlams) {
        for (const c of companions) {
          if (c.quad !== q) continue;
          const slot = c.fsm.is('onTrailer') && c.trailer?.quad === q ? c.traSlot : null;
          const kind = slot ? (slot.name === 'bed' ? 'bed' : slot.rear ? 'rear' : 'front') : c.fsm.is('seated') ? (c.seatKind === 'rack' ? 'rack' : 'pillion') : null;
          if (kind !== slam.kind || (kind === 'front' && !slot)) continue;
          const key = kind === 'bed' && slam.up ? 'seatBedAir' : SEAT_LINES[kind ?? ''];
          if (key && slam.strength > 0.3) c.voice.say(key, { chance: 0.6 });
        }
      }
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const seatSlamsFeature = defineFeature({
  name: 'updateSeatSlams',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'event',
  needs: ['companions', 'units'],
  setup: (game) => {
    if (!isSlamGame(game)) throw new Error('updateSeatSlams needs the girls and the vehicles');
    return new SeatSlams(game);
  },
  update: (host) => host.update(),
});
