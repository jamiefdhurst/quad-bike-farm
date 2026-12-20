// The radios (#1890, from game.ts's updateRadios): the sound of every one that is on, and a girl sat beside one reaching for it, to turn it
// up, down, off or over (radioTaste.js). The radios themselves and their sound stay on the game (radioUnits, radioAudio), as the console and
// the vehicles' switches reach them. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { RADIO_PARAMS } from '../vehicle/radio.ts';
import { RadioTaste, applyRadioMove, RADIO_TASTE_PARAMS, RADIO_TASTE_PARAM_RANGES, type RadioKnobs, type RadioState } from './radioTaste.ts';
import type { Point, TalkGirl, TalkQuad } from './talkGame.ts';

interface RadioUnit {
  id: string;
  quad: TalkQuad & { radio: RadioState & RadioKnobs };
}
interface RadiosGame {
  bigs: { cabs(): { unit?: RadioUnit | null, mount: unknown }[] };
  /** the vehicle you are on, as a rider or a passenger, or null */
  boardUnit: RadioUnit | null;
  camera: { position: Point };
  companions: TalkGirl[];
  radioAudio: { update(sets: object[], dt: number, p: object): void };
  radioUnits(): RadioUnit[];
}
const isRadiosGame = (g: object): g is RadiosGame => ['bigs', 'boardUnit', 'camera', 'companions', 'radioAudio', 'radioUnits'].every((n) => n in g);

export class Radios {
  game: RadiosGame;
  /** per girl and vehicle (`amy:tor`), made when she first sits in one */
  taste: Record<string, RadioTaste> = {};

  constructor(game: RadiosGame) {
    this.game = game;
  }

  /** The girls who are sat in this vehicle now: driving it, or in it with you. */
  girlsIn(unit: RadioUnit, mount: unknown): TalkGirl[] {
    return this.game.companions.filter((c) => (c.quad === unit.quad && c.fsm.is('driving')) || (mount && c.onHayRide && c.trailer === mount));
  }

  update(dt: number): void {
    const { bigs, boardUnit, camera, companions, radioAudio } = this.game;
    const listener = camera.position;
    const sets = [];
    const mounts = new Map(bigs.cabs().filter((l) => l.unit).map((l) => [l.unit, l.mount]));
    for (const unit of this.game.radioUnits()) {
      const radio = unit.quad.radio;
      const at = unit.quad.position;
      sets.push({ key: unit.id, radio, distance: Math.hypot(listener.x - at.x, listener.y - at.y, listener.z - at.z), inside: boardUnit === unit });
      const girls = this.girlsIn(unit, mounts.get(unit));
      for (const c of companions) {
        const id = `${c.character.id}:${unit.id}`;
        const taste = (this.taste[id] ??= new RadioTaste());
        const move = taste.update(dt, girls.includes(c), c.params.radioKeen, radio, RADIO_TASTE_PARAMS, c.chance('radio'));
        const said = move ? applyRadioMove(move, radio) : null;
        if (said) c.voice.say(said, { urgent: true });
      }
    }
    radioAudio.update(sets, dt, RADIO_PARAMS);
  }
}

// On the feature list (src/features.ts): every frame.
export const radiosFeature = defineFeature({
  name: 'updateRadios',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'sound',
  needs: ['bigs', 'boardUnit', 'camera', 'companions', 'radioAudio', 'radioUnits'],
  setup: (game) => {
    if (!isRadiosGame(game)) throw new Error('updateRadios needs the vehicles, the girls and the radios\' sound');
    return new Radios(game);
  },
  tuning: () => [tuningGroup(TUNE.girlsDo, 'Radio: the girls', RADIO_TASTE_PARAMS, RADIO_TASTE_PARAM_RANGES)],
  update: (host, frame) => host.update(frame.dt),
});
