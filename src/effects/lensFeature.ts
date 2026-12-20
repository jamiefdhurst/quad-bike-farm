// Mud and drops on your view riding an open vehicle (#1890, from game.ts; lensMud.ts, lensMudView.ts): what a puddle, the quad ahead or hard rain
// throws up, drying, and X to wipe it. The lens, its tuning, its stream and its canvas stay where the load makes them: the console and the panel
// splat and wipe it, and the canvas is stacked among the page's other overlays in the order the load adds them. Tested on a stand-in game in
// tests/weatherFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { updateLens, wipeLens, leaderAhead, isOpenVehicle } from './lensMud.ts';
import type { Lens, LensParams } from './lensMud.ts';
import type { AirUnit } from './airGame.ts';

interface LensGame {
  units: AirUnit[];
  weather: { rain: number };
  world: { covered(x: number, z: number): unknown };
  headgear: { you: { goggles: boolean }, guard(): number };
  menu: { isOpen: boolean };
  input: { wasPressed(code: string): boolean };
  hud: { toast(text: string, seconds?: number): void };
  daylight?: { darkness: number };
  lens: Lens;
  lensParams: LensParams;
  lensRandom: () => number;
  lensView: { setLight(v: number): void, update(dt: number, lens: Lens, active: boolean): void };
}
// The lens and its tuning are made later in the load than the list is set up (they are read only in update), so they aren't asked for.
const isLensGame = (g: object): g is LensGame => ['units', 'weather', 'world', 'headgear', 'menu', 'input', 'hud'].every((n) => n in g);
const isUnit = (u: unknown): u is AirUnit => typeof u === 'object' && u !== null && 'quad' in u;

/** One frame of your view: `ridden` the unit you are on, or null. */
export function muddyLens(game: LensGame, dt: number, ridden: AirUnit | null): void {
  const { lens, lensParams } = game;
  const p = game.headgear.you.goggles ? { ...lensParams, guard: Math.max(lensParams.guard, game.headgear.guard()) } : lensParams; // goggles keep the mud off
  const open = !!ridden && isOpenVehicle(ridden.model);
  let situation = null;
  if (ridden && open) {
    const q = ridden.quad;
    const others = game.units
      .filter((u) => u !== ridden && u.quad.speed > 0)
      .map((u) => {
        const m = u.quad.physics.wheelMud;
        return { x: u.quad.position.x, z: u.quad.position.z, speed: u.quad.speed, mud: m.length ? m.reduce((a, b) => a + b, 0) / m.length : 0 };
      });
    situation = {
      speed: q.forwardSpeed,
      puddle: Math.max(0, ...q.physics.wheelInfo.map((w) => w.puddle ?? 0)),
      leader: leaderAhead({ x: q.position.x, z: q.position.z, yaw: q.yaw }, others, p),
      rain: game.weather.rain,
      covered: game.world.covered(q.position.x, q.position.z),
    };
    if (!game.menu.isOpen && game.input.wasPressed('KeyX')) {
      const had = lens.splats.length;
      wipeLens(lens, p);
      if (had) game.hud.toast(lens.splats.length ? 'Smeared it about' : 'Wiped it clear', 1.2);
    }
  }
  updateLens(lens, dt, situation, game.lensRandom, p);
  game.lensView.setLight(1 - (game.daylight?.darkness ?? 0)); // drawn with its own colours, so dimmed with the day like the other fixed-colour effects
  game.lensView.update(dt, lens, open);
}

// On the feature list (src/features.ts): every frame, after the shed's talk.
export const lensFeature = defineFeature({
  name: 'updateLens',
  stage: 'girls: village',
  tier: 'every',
  why: 'key',
  needs: ['daylight', 'headgear', 'hud', 'input', 'lens', 'lensParams', 'lensRandom', 'lensView', 'menu', 'units', 'weather', 'world'],
  setup: (game) => {
    if (!isLensGame(game)) throw new Error('updateLens needs the vehicles, the weather, the world, your gear, the keys and the hud');
    return game;
  },
  update: (game, frame) => muddyLens(game, frame.dt, frame.ridden && isUnit(frame.ridden) ? frame.ridden : null),
});
