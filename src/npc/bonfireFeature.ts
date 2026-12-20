// The fire, each frame (#1890, from game.ts): it burns on the weather, draws itself, warns a vehicle that gets too close, and the girls sit by it
// (world/bonfire.js, npc/fireSit.ts). The fire, its view, its seats and acting on a sit stay on the game (game.bonfire, bonfireView, fireSpots,
// fireSit, handleFireEvent), built by the fire's host (npc/fireHost.ts) after the feature list is set up and reached by the chooser, the panel and the console; so
// this asks for them each frame. Tested on a stand-in game in tests/foodFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { hasAll, type FoodGirl, type Point } from './foodGame.ts';

interface Wind { x: number; z: number }
interface Fire { burning: boolean; blazing: boolean; p: { dangerRange: number }; update(dt: number, w: { rain: number, wind: number }): { type: string, why?: string }[] }
interface BonfireGame {
  bonfire: Fire;
  bonfireView: { update(dt: number, f: Fire, o: { wind: Wind, darkness: number }): void };
  weather: { rain: number };
  wind: Wind;
  world: { layout: { bonfire: { x: number, z: number } } };
  player: { position: Point };
  hud: { toast(text: string, seconds?: number): void };
  daylight: { darkness: number } | null | undefined;
  fireSpots: unknown[];
  companions: FoodGirl[];
  fireSit: { sessions: Map<string, unknown>, p: { youRange: number }, seatOf(id: string): number, update(dt: number, ctx: object): object[] };
  favour: { mood(id: string): string };
  handleFireEvent(e: object): void;
}
const ASKS = ['bonfire', 'bonfireView', 'weather', 'wind', 'world', 'player', 'hud', 'daylight', 'fireSpots', 'companions', 'fireSit', 'favour', 'handleFireEvent'];
const isBonfireGame = (g: object): g is BonfireGame => hasAll(g, ASKS);

export class FireWatch {
  game: object;
  /** seconds since the farm loaded, for spacing the warnings */
  clock = 0;
  /** when you were last told to mind the fire */
  lastWarned = -Infinity;

  constructor(game: object) {
    this.game = game;
  }

  update(dt: number, ridden: { quad: { position: Point } } | null): void {
    const g = this.game;
    if (!isBonfireGame(g)) throw new Error('updateBonfire needs the fire, the weather and the girls');
    const f = g.bonfire;
    const s = g.world.layout.bonfire;
    const you = g.player.position;
    this.clock += dt;
    for (const e of f.update(dt, { rain: g.weather.rain, wind: Math.hypot(g.wind.x, g.wind.z) })) {
      if (e.type === 'out' && Math.hypot(you.x - s.x, you.z - s.z) < 60) {
        g.hud.toast(e.why === 'rain' ? 'The rain has put the fire out' : e.why === 'wind' ? 'The wind has blown the fire out' : 'The fire has burnt out', 3);
      }
    }
    g.bonfireView.update(dt, f, { wind: g.wind, darkness: g.daylight?.darkness ?? 0 });
    if (f.burning && ridden && Math.hypot(ridden.quad.position.x - s.x, ridden.quad.position.z - s.z) < f.p.dangerRange + 0.9) {
      if (this.clock - this.lastWarned > 8) {
        this.lastWarned = this.clock;
        g.hud.toast('Mind the fire!', 1.6);
      }
    }
    const spots = g.fireSpots;
    const girls: Record<string, object> = {};
    for (const c of g.companions) {
      const id = c.character.id;
      if (!g.fireSit.sessions.has(id)) continue;
      const seat = g.fireSit.seatOf(id);
      girls[id] = {
        free: c.availability({ asked: true, mine: 'fire' }).free,
        seated: c.isResting && c.restPhase === 'sat' && c.restSpot === spots[seat],
        youNear: Math.hypot(c.root.position.x - you.x, c.root.position.z - you.z) < g.fireSit.p.youRange,
        favoured: g.favour.mood(id) === 'favoured',
      };
    }
    for (const e of g.fireSit.update(dt, { blazing: f.blazing, girls })) g.handleFireEvent(e);
  }
}

const isRidden = (x: object | null): x is { quad: { position: Point } } | null => x === null || 'quad' in x;

// On the feature list (src/features.ts): every frame.
export const bonfireFeature = defineFeature({
  name: 'updateBonfire',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'moves',
  needs: ASKS,
  setup: (game) => new FireWatch(game),
  update: (host, frame) => host.update(frame.dt, isRidden(frame.ridden) ? frame.ridden : null),
});
