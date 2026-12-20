// Sulking in the cab (#1890, from game.ts's updateSulking): after a row or a slight she goes and sits alone in a Tor or Crag, engine on, and
// comes out when she's over it or you've come round (sulking.js); while she sits there she keeps a cold engine alive, and Jess blips it when you
// knock. Knocking, and Jess's blip (game.sulkRev), stay on the game with the wheel that starts them. It runs while the girls act on their own or
// one is sulking. Tested on a stand-in game in tests/feelingsFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { mindColdEngine } from './readyWaiting.ts';
import { girlOf, type FeelGirl } from './feelingsGame.ts';

interface SulkQuad {
  engine: { isRunning: boolean, temperature: number, params: { warmLightThreshold: number } };
  choke: number;
  helperThrottle: number;
}
interface SulkEvent { type: string; girl: string; why?: string }
interface CabPlace { reason: string; state: string; cab: string }
interface SulkingGame {
  companions: FeelGirl[];
  sulking: {
    who: string | null;
    isIn(id: string): boolean;
    update(dt: number, ctx: object): SulkEvent[];
    drop(id: string): void;
  };
  cabShelter: { of(id: string): CabPlace | null | undefined; drop(id: string, out: unknown[]): void };
  favour: { mood(id: string): string };
  bigs: { unitOf(cab: string): { quad: SulkQuad } };
  /** Jess's blip of the engine from the seat beside, while it lasts (set when you knock) */
  sulkRev?: { quad: SulkQuad, left: number } | null;
  sendToCab(id: string, reason: string): boolean;
  handleCabEvent(e: object): void;
}
const isSulkingGame = (g: object): g is SulkingGame =>
  ['companions', 'sulking', 'cabShelter', 'favour', 'bigs', 'sendToCab', 'handleCabEvent'].every((n) => n in g);

export class SulkWatch {
  game: SulkingGame;
  /** the cab whose cold engine she is minding, so its choke and throttle are let go once she stops */
  choke: SulkQuad | null = null;

  constructor(game: SulkingGame) {
    this.game = game;
  }

  update(dt: number): void {
    const g = this.game;
    const s = g.sulking;
    const girls = g.companions.map((c) => {
      const m = g.cabShelter.of(c.character.id);
      return {
        id: c.character.id,
        free: c.availability().free,
        neglected: g.favour.mood(c.character.id) === 'neglected',
        cab: m?.reason === 'sulk' ? m.state : null,
      };
    });
    for (const e of s.update(dt, { girls })) {
      const c = girlOf(g.companions, e.girl);
      if (e.type === 'go') {
        if (g.sendToCab(e.girl, 'sulk')) c?.voice.say('sulkGo', { force: true });
        else s.drop(e.girl);
      } else if (e.type === 'out') {
        const m = g.cabShelter.of(e.girl);
        if (m) {
          g.handleCabEvent({ type: 'out', girl: e.girl, cab: m.cab, reason: 'sulk' });
          g.cabShelter.drop(e.girl, []);
        }
        c?.voice.say(e.why === 'round' ? 'sulkRound' : 'sulkOut', { force: true });
      } else if (e.type === 'over') {
        const m = g.cabShelter.of(e.girl);
        if (m?.reason === 'sulk') g.cabShelter.drop(e.girl, []);
      }
    }
    // She keeps a little choke and throttle on while a cold engine warms, or it dies on her once she's stopped minding it.
    const sat = s.who && s.isIn(s.who) ? g.cabShelter.of(s.who) : null;
    if (sat) {
      const q = g.bigs.unitOf(sat.cab).quad;
      if (q.engine.isRunning && q.engine.temperature < q.engine.params.warmLightThreshold) {
        mindColdEngine(q, !!g.sulkRev); // and a touch of throttle from the seat beside
        this.choke = q;
      } else if (this.choke === q) {
        q.choke = 0;
        if (!g.sulkRev) q.helperThrottle = 0;
        this.choke = null;
      }
    } else if (this.choke) {
      this.choke.choke = 0;
      this.choke.helperThrottle = 0;
      this.choke = null;
    }
    // Jess's revving: the engine blipped open for a moment at a time.
    const rev = g.sulkRev;
    if (rev) {
      rev.left -= dt;
      const q = rev.quad;
      if (rev.left <= 0 || !q.engine.isRunning) {
        q.helperThrottle = 0;
        g.sulkRev = null;
      } else q.helperThrottle = 1;
    }
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or one is sulking.
export const sulkingFeature = defineFeature({
  name: 'updateSulking',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'mood',
  when: (game, frame) => frame.auto || (isSulkingGame(game) && !!game.sulking.who),
  needs: ['bigs', 'cabShelter', 'companions', 'favour', 'handleCabEvent', 'sendToCab', 'sulkRev', 'sulking'],
  setup: (game) => {
    if (!isSulkingGame(game)) throw new Error('updateSulking needs the girls, the sulking and the cabs');
    return new SulkWatch(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
