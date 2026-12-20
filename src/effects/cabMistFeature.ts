// Mist on the inside of the glass of the cabs near you (#1890, from game.ts; cabMist.ts, drawn by cabMistView.ts): people aboard fog it on a
// cold wet day, the heater clears it once the engine is warm (from the demister slots up), the wipers clear what they sweep, and a girl who
// has said so wipes her side or draws on it. Each cab's mist and the tuning stay on the game, as the start makes them ahead and the console and
// the panel mist and clear them. Tested on a stand-in game in tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { createRandom } from '../core/random.ts';
import { cabMistRates, updateCabMist, wipeCabMistSector, cabMistCover, sideX, smileyStrokes, drawLine, wipeSwipe } from './cabMist.ts';
import type { CabMist, DEFAULT_CAB_MIST_PARAMS } from './cabMist.ts';
import type { AirGirl, AirUnit, Point } from './airGame.ts';

interface CabMistState {
  grid: CabMist;
  view: { update(): void, setLight(v: number): void };
  wipers: Parameters<typeof wipeCabMistSector>[1][];
  blade: number;
  acc: number;
  dirty: boolean;
  talk: { update(dt: number, ctx: object, random: () => number, p: object): { type: string, girl: string }[] };
  slots: number[];
}
interface CabQuad {
  model: { userData: { cabin?: unknown } };
  wipers?: { blade: number };
}
interface CabUnit extends AirUnit {
  quad: AirUnit['quad'] & CabQuad;
  engine: { temperature: number, isRunning: boolean };
  cabMist?: CabMistState | null;
}
interface CabMistGame {
  units: CabUnit[];
  companions: AirGirl[];
  camera: { position: Point };
  weather: { rain: number, wet?: number, temperature: number };
  world: { covered?(x: number, z: number): unknown };
  daylight?: { darkness: number };
  seed: number;
  cabMistParams: typeof DEFAULT_CAB_MIST_PARAMS;
  makeCabMist(q: object): CabMistState | null;
}
// The tuning is made later in the load than the list is set up (it is read only in update), so it isn't asked for.
const isCabMistGame = (g: object): g is CabMistGame => ['units', 'companions', 'camera', 'weather', 'world', 'seed', 'makeCabMist'].every((n) => n in g);

export class CabMistHost {
  game: CabMistGame;
  random: () => number;

  constructor(game: CabMistGame) {
    this.game = game;
    this.random = createRandom(game.seed ^ 0x3157);
  }

  /** One frame of the mist in the cabs near you: `ridden` the unit you are on, or null. */
  update(dt: number, ridden: object | null): void {
    const { units, companions, weather, world, daylight } = this.game;
    const p = this.game.cabMistParams;
    const cam = this.game.camera.position;
    for (const u of units) {
      const q = u.quad;
      if (!q.model.userData.cabin) continue;
      if (q.position.distanceTo(cam) > 40 && u !== ridden) continue; // too far to see the glass
      const ms = (u.cabMist ??= this.game.makeCabMist(q));
      if (!ms) continue;
      const blade = q.wipers?.blade ?? 0;
      if (blade !== ms.blade) {
        for (const w of ms.wipers) wipeCabMistSector(ms.grid, w, ms.blade, blade);
        ms.blade = blade;
        ms.dirty = true;
      }
      ms.acc += dt;
      if (ms.acc < 0.1) {
        if (ms.dirty) {
          ms.dirty = false;
          ms.view.update();
        }
        continue;
      }
      const step = ms.acc;
      ms.acc = 0;
      const aboard = companions.filter((c) => c.quad === q && (c.fsm.is('seated') || c.fsm.is('driving')));
      const driving = u === ridden || aboard.some((c) => c.fsm.is('driving'));
      const people = (u === ridden ? 1 : 0) + aboard.length;
      const covered = !!world.covered?.(q.position.x, q.position.z);
      const wet = Math.max(weather.rain, covered ? 0 : weather.wet ?? 0);
      const rates = cabMistRates({ people, wet, air: weather.temperature, warmth: u.engine.temperature, running: u.engine.isRunning }, p);
      const changed = updateCabMist(ms.grid, step, { ...rates, slots: ms.slots, people }, this.random, p);
      for (const ev of ms.talk.update(step, { cover: cabMistCover(ms.grid), driving: driving && q.speed > 0.5, girls: aboard.map((c) => c.character.id) }, this.random, p)) {
        const girl = companions.find((c) => c.character.id === ev.girl);
        if (ev.type === 'say') girl?.voice.say('screenMisty', { urgent: true });
        else if (this.act(ms, ev.girl, aboard.find((c) => c === girl)?.fsm.is('driving'))) girl?.voice.say('screenWipe', { urgent: true });
      }
      ms.view.setLight(1 - (daylight?.darkness ?? 0));
      if (changed || ms.dirty) ms.view.update();
      ms.dirty = false;
    }
  }

  /** Amy wipes her side of the screen with her sleeve, Jess draws a face on it; the driver's side if she's driving, else the other. */
  act(ms: CabMistState, girlId: string, driving: boolean | undefined): boolean {
    const side = driving ? -1 : 1;
    const x = sideX(ms.grid, side);
    const [, y0, , y1] = ms.grid.box;
    const yMid = (y0 + y1) / 2;
    if (girlId === 'jess') {
      for (const stroke of smileyStrokes(x, yMid + (y1 - y0) * 0.05, Math.min(0.3, (y1 - y0) * 0.55))) drawLine(ms.grid, stroke);
    } else wipeSwipe(ms.grid, [x - 0.18, yMid - (y1 - y0) * 0.18], [x + 0.18, yMid + (y1 - y0) * 0.25], 0.09);
    ms.dirty = true;
    return true;
  }
}

// On the feature list (src/features.ts): every frame, after the rain on the screens.
export const cabMistFeature = defineFeature({
  name: 'updateCabMist',
  stage: 'girls: village',
  tier: 'every',
  why: 'moves',
  needs: ['cabMistParams', 'camera', 'companions', 'daylight', 'makeCabMist', 'seed', 'units', 'weather', 'world'],
  setup: (game) => {
    if (!isCabMistGame(game)) throw new Error('updateCabMist needs the vehicles, the girls, the camera, the weather and the world');
    return new CabMistHost(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
