// The longest jump (#1890, from game.ts's updateJumpRecords): whoever is on a quad is measured from take-off to landing, and a good one goes to
// the board (records.js). Tested on a stand-in game in tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { JumpMeasure } from './records.ts';

interface JumpQuad { airborne?: boolean; position: { x: number, z: number } }
interface JumpUnit { id: string; quad: JumpQuad }
interface JumpGame {
  girlUnits: JumpUnit[];
  companions: { character: { id: string }, quad: unknown, fsm: { is(...s: string[]): boolean } }[];
  recordParams: { jumpMinAir: number, jumpMinDistance: number };
  hud: { toast(text: string, seconds?: number): void };
  noteRecord(kind: string, who: string, value: number, quadId: string | undefined): object;
}
const isJumpGame = (g: object): g is JumpGame => ['girlUnits', 'companions', 'recordParams', 'hud', 'noteRecord'].every((n) => n in g);
const isUnit = (r: object | null): r is JumpUnit => !!r && 'quad' in r && 'id' in r;

export class JumpRecords {
  game: JumpGame;
  /** quad -> its measure, for whoever is on it */
  measures = new Map<JumpQuad, JumpMeasure>();

  constructor(game: JumpGame) {
    this.game = game;
  }

  update(dt: number, ridden: JumpUnit | null): void {
    const g = this.game;
    const units = new Set(ridden ? [...g.girlUnits, ridden] : g.girlUnits);
    for (const u of units) {
      const q = u.quad;
      const driver = g.companions.find((c) => c.quad === q && c.fsm.is('driving'));
      const who = ridden === u ? 'you' : driver?.character.id;
      let m = this.measures.get(q);
      if (!who) {
        m?.reset();
        continue;
      }
      if (!m) this.measures.set(q, (m = new JumpMeasure(g.recordParams)));
      const j = m.update(dt, { airborne: !!q.airborne, x: q.position.x, z: q.position.z });
      if (!j) continue;
      if (who === 'you') g.hud.toast(`Jump: ${j.distance.toFixed(1)} m`, 2);
      g.noteRecord('jump', who, j.distance, u.id);
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const jumpRecordsFeature = defineFeature({
  name: 'updateJumpRecords',
  stage: 'farm features: lane',
  tier: 'every',
  why: 'event',
  needs: ['companions', 'girlUnits', 'hud', 'noteRecord', 'recordParams'],
  setup: (game) => {
    if (!isJumpGame(game)) throw new Error('updateJumpRecords needs the quads, the girls and the records');
    return new JumpRecords(game);
  },
  update: (host, frame) => host.update(frame.dt, isUnit(frame.ridden) ? frame.ridden : null),
});
