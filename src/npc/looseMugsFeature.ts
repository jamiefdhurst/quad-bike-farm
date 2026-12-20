// A mug on a rack creeps with the shake of the quad under it, and goes over the edge in the end (#1890, from game.ts; vehicle/looseThings.ts).
// How far a shaking vehicle walks its loose things (game.loose, its "Things walk off" tuning and game.looseOf) stays on the game, as a load in a bed
// walks the same way. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { creepStep, offRack, type DEFAULT_LOOSE_PARAMS, type Loose } from '../vehicle/looseThings.ts';
import { hasAll } from './foodGame.ts';

interface MugModel { parent: unknown; position: { set(x: number, y: number, z: number): unknown } }
interface MugUnit { id: string; quad: { mugAnchor?: unknown }; vibration: { intensity: number } }
interface LooseMugsGame {
  teaMugs: Record<string, MugModel>;
  tea: { mugOf(girl: string): { spec?: string } | null | undefined, shaken(girl: string): object | null | undefined };
  units: MugUnit[];
  loose: { p: typeof DEFAULT_LOOSE_PARAMS, random: () => number };
  looseOf(model: MugModel): Loose;
  handleTeaEvent(e: object): void;
}
const isLooseMugsGame = (g: object): g is LooseMugsGame => hasAll(g, ['teaMugs', 'tea', 'units', 'loose', 'looseOf', 'handleTeaEvent']);

// On the feature list (src/features.ts): every frame.
export const looseMugsFeature = defineFeature({
  name: 'updateLooseMugs',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'moves',
  needs: ['handleTeaEvent', 'loose', 'looseOf', 'tea', 'teaMugs', 'units'],
  setup: (game) => {
    if (!isLooseMugsGame(game)) throw new Error('updateLooseMugs needs the mugs on the racks and the quads');
    return game;
  },
  update: (game, frame) => {
    for (const [girl, mug] of Object.entries(game.teaMugs)) {
      const spec = game.tea.mugOf(girl)?.spec;
      const unit = game.units.find((u) => u.id === spec);
      if (!unit || mug.parent !== unit.quad.mugAnchor) continue;
      const s = creepStep(game.looseOf(mug), frame.dt, unit.vibration.intensity, game.loose.p, game.loose.random);
      mug.position.set(s.x, 0, s.z);
      if (offRack(s, game.loose.p)) {
        const e = game.tea.shaken(girl);
        if (e) game.handleTeaEvent(e);
      }
    }
  },
});
