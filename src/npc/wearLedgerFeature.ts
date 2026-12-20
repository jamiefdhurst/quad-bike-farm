// Who is at the controls of each of the girls' quads (#1890, from game.ts): you, or a girl's id, and the wear that lands on them (engine/
// wearLedger.js), and who left one running with nobody on it (leftRunning.js). The girls' voices, their sights and keeping a sick quad going read
// it, as game.wearWatch. Tested on a stand-in game in tests/faultFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { WearLedger, LEDGER_PARAM_RANGES } from '../engine/wearLedger.ts';
import { LeftRunning, LEFT_PARAM_RANGES } from './leftRunning.ts';

interface LedgerUnit {
  id: string;
  quad: { rider?: unknown, driver?: unknown, passenger?: unknown };
  engine: { wear: number, isRunning: boolean };
}
interface LedgerGame {
  girlUnits: LedgerUnit[];
  companions: { character: { id: string }, quad: unknown, fsm: { is(...states: string[]): boolean } }[];
  riddenUnit: LedgerUnit | null;
}
const isLedgerGame = (g: object): g is LedgerGame => ['girlUnits', 'companions', 'riddenUnit'].every((n) => n in g);

export class WearWatch {
  game: LedgerGame;
  ledger = new WearLedger();
  left = new LeftRunning();
  /** each of the girls' quads with somebody at its controls -> who: 'you' or a girl's id; filled again each frame */
  drivers = new Map<LedgerUnit, string>();

  constructor(game: LedgerGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { girlUnits, companions, riddenUnit } = this.game;
    this.drivers.clear();
    for (const unit of girlUnits) {
      const girl = companions.find((c) => c.fsm.is('driving') && c.quad === unit.quad);
      const who = unit === riddenUnit ? 'you' : girl ? girl.character.id : null;
      if (who) this.drivers.set(unit, who);
      this.ledger.record(unit.id, unit.engine.wear, who);
      // A girl having a go at starting it has it too, so when she wanders off the blame is hers.
      const starter = companions.find((c) => c.fsm.is('starting') && c.quad === unit.quad);
      const q = unit.quad;
      this.left.record(unit.id, dt, {
        running: unit.engine.isRunning,
        attended: !!(q.rider || q.driver || q.passenger || starter),
        who: who ?? starter?.character.id ?? null,
      });
    }
  }
}

// On the feature list (src/features.ts): the first of the faults, so the rest of the frame sees who is driving what.
export const wearLedgerFeature = defineFeature({
  name: 'updateWearLedger',
  stage: 'farm features: faults',
  tier: 'half',
  why: 'wear',
  needs: ['companions', 'girlUnits', 'riddenUnit'],
  field: 'wearWatch',
  setup: (game) => {
    if (!isLedgerGame(game)) throw new Error('updateWearLedger needs the girls\' quads and the girls');
    return new WearWatch(game);
  },
  tuning: (host) => [
    tuningGroup(TUNE.girlsAndYou, 'Who wore it out', host.ledger.p, LEDGER_PARAM_RANGES),
    tuningGroup(TUNE.girlsAndYou, 'Left running', host.left.p, LEFT_PARAM_RANGES),
  ],
  update: (host, frame) => host.update(frame.dt),
});
