// Everyone whose feet make a sound: you on foot and each girl walking. Reads where they are, works out their speed from how far they moved,
// and asks the hub to play a step on the ground under them (footsteps.ts decides when and how loud). No Three.js or DOM, so a stand-in hub tests it.

import { Footsteps, surfaceName, stepGain, type StrideParams } from './footsteps.ts';
import { createSurfaceSampler, type SurfaceWorld } from './rideEvents.ts';
import type { Where } from './soundHub.ts';

/** The footstep tunables (DEFAULT_SOUND_PARAMS's). */
type StepParams = StrideParams & { footstepRange: number, footstepGirlGain: number };

/** The hub, as the steps are played through it. */
interface StepHub {
  footstep(kind: string, level: number, at: Where | null): void;
  listenerPosition?: { x: number, z: number } | null;
}

/** A walker as she is heard: where her feet are and whether they are walking. */
interface Walker { x: number; y?: number; z: number; walking: boolean }

/** The game, as its walkers are found in it. */
export interface WalkersGame {
  audioHub: StepHub & { params: StepParams };
  world: SurfaceWorld;
  player: { position: Where, isRiding: boolean, grounded: boolean };
  companions: { character: { id: string }, root: { position: Where }, fsm: { is(state: string): boolean } }[];
}

export class FootstepWalkers {
  declare hub: StepHub;
  declare surfaceAt: (x: number, z: number) => Partial<Record<string, number>>;
  declare params: StepParams;
  declare you: () => Walker;
  declare girls: () => (Walker & { id: string })[];
  declare walkers: Map<string, { feet: Footsteps, x: number, z: number }>;

  /**
   * @param o.hub  plays a step (`footstep`) and says where you listen from
   * @param o.surfaceAt  createSurfaceSampler's
   * @param o.params  DEFAULT_SOUND_PARAMS (the footstep tunables)
   * @param o.you  walking is true on foot and on the ground
   * @param o.girls  each girl, walking while she walks
   */
  constructor({ hub, surfaceAt, params, you, girls }: {
    hub: StepHub,
    surfaceAt: (x: number, z: number) => Partial<Record<string, number>>,
    params: StepParams,
    you: () => Walker,
    girls: () => (Walker & { id: string })[],
  }) {
    this.hub = hub;
    this.surfaceAt = surfaceAt;
    this.params = params;
    this.you = you;
    this.girls = girls;
    this.walkers = new Map(); // id -> { feet: Footsteps, x, z }
  }

  /** The walkers for the game: you (on foot and on the ground) and each companion while she walks. */
  static forGame(game: WalkersGame): FootstepWalkers {
    return new FootstepWalkers({
      hub: game.audioHub,
      surfaceAt: createSurfaceSampler(game.world),
      params: game.audioHub.params,
      you: () => ({ x: game.player.position.x, y: game.player.position.y, z: game.player.position.z, walking: !game.player.isRiding && game.player.grounded }),
      girls: () => game.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, y: c.root.position.y, z: c.root.position.z, walking: c.fsm.is('walking') })),
    });
  }

  update(dt: number): void {
    if (dt <= 0) return;
    this.walk('you', this.you(), dt, false);
    for (const g of this.girls()) this.walk(g.id, g, dt, true);
  }

  walk(id: string, w: Walker, dt: number, isGirl: boolean): void {
    let state = this.walkers.get(id);
    if (!state) this.walkers.set(id, (state = { feet: new Footsteps(), x: w.x, z: w.z }));
    const speed = Math.hypot(w.x - state.x, w.z - state.z) / dt;
    state.x = w.x;
    state.z = w.z;
    const step = state.feet.step(w, { walking: w.walking, speed }, this.params);
    if (!step) return;
    const l = this.hub.listenerPosition;
    const gain = stepGain(isGirl && l ? Math.hypot(w.x - l.x, w.z - l.z) : 0, isGirl, this.params);
    if (gain <= 0) return;
    this.hub.footstep(surfaceName(this.surfaceAt(w.x, w.z)), gain * step.strength, isGirl ? { x: w.x, y: w.y ?? 0, z: w.z } : null);
  }
}
