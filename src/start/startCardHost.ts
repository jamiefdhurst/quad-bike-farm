import { FINISHING, finishingStatus } from './finishing.ts';
import { mirrorHidden } from '../vehicle/mirrorView.ts';
import { buildAhead } from './buildAhead.ts';
import type { BuildAheadGame } from './buildAhead.ts';
import { prepareAheadShaders } from '../core/gameShaders.ts';
import type { ShaderGame } from '../core/gameShaders.ts';
import { layBeltsAhead } from '../npc/beltSurface.ts';
import type { BeltCab, SeatedGirl } from '../npc/beltSurface.ts';
import type { Object3D } from 'three';
import { needs } from '../core/needs.ts';
import type { MergeGame } from '../world/mergeAheadFeature.ts';

const BELTS_AHEAD_MS = 12; // milliseconds a paused frame spends laying the girls' belts behind the card (layGirlsBelts, #1818), as the wear's bake has
const BUILD_AHEAD_MS = 16; // and building what arrives in play (buildAhead.ts, #1801): a vehicle's look is built whole, then baked a piece at a time
const CAP_MS = 60000; // the longest the start card waits on one step before "Ready": past it, whatever is left is let go and done in play. A step, not all of them: a slow machine still getting on is not stuck (#1950)

/** The game as the girls' belts are laid behind the card. */
export interface BeltsGame {
  bigs: { cabs(): Iterable<BeltCab> };
  companions: Iterable<SeatedGirl>;
  beltsLaying?: boolean;
  redraw?: boolean;
}

/** A car's mirrors' pictures (vehicle/mirrorView.ts). */
interface MirrorView { count: number, render(renderer: unknown, scene: unknown, i: number, hidden: unknown): void, setLive(on: boolean): void }

/** The game as the start card reads it: what it builds ahead, its shaders and belts, and what says each step is done. */
export type StartCardGame = BuildAheadGame & ShaderGame & BeltsGame & MergeGame & {
  guard: { run(name: string, fn: () => unknown): unknown, record(name: string, e: unknown): void };
  bakeWear(budgetMs: number): boolean; // every vehicle's wear baked, `budgetMs` of it (Game.bakeWear): whether it is all done
  aheadDone?: boolean;
  aheadPrograms?: number;
  groundPrimed?: object | null; // what priming the ground did, once it has
  mergedAhead?: boolean;
  trafficHost: { view: { done?: boolean } };
  riddenUnit: { quad: { model: Object3D } } | null;
  mirrorParams: { enabled: number, drawDistance: number }; // enabled: 0 or 1, a tunable
  mirrorViewOf(unit: { quad: { model: Object3D } }): MirrorView | undefined;
  companions: { root: Object3D }[];
  bench: { hand: { sounds: { attach(): void } } }; // the workshop's sounds of a job by hand, made behind the card once the sound is built (#2191)
};

/**
 * Behind the start or pause card: each girl sat belted in a car has her worn belt laid over her, `ms` a frame, so play starts with it laid
 * rather than laying it whole in one of its first frames (#1818). In play the cab does the same within the "Seat belts" `layMs` (updateCab).
 * The card's picture is drawn again once the last is laid.
 */
export function layGirlsBelts(g: BeltsGame, ms: number): void {
  const laying = layBeltsAhead(g.bigs.cabs(), g.companions, ms);
  if (g.beltsLaying && !laying) g.redraw = true;
  g.beltsLaying = laying;
}

/**
 * The start card before "Ready" (#1429): each paused frame, which of its steps (finishing.ts) have finished, its line for them (`onStatus`,
 * set by main.ts), and once all have, "Ready" and the click let through (`playable`). Clicking in the moment "Ready" showed used to start play
 * with the shaders, the first view's ground, the wear, the still merge and the lane's traffic still to do. It is never stuck: `CAP_MS` after the last
 * step to finish, or if a step throws, it lets you play anyway and says so in the console.
 */
export class StartCardHost {
  declare g: StartCardGame;
  declare done: Set<string>;
  declare line: string;
  declare playable: boolean;
  declare coverBuilt: boolean;
  declare onStatus: ((line: string) => void) | null;
  declare since: number | null;
  declare finished: number;
  declare preparing: Promise<unknown> | null;
  declare prepareAhead: (g: ShaderGame) => Promise<number> | null;
  declare readyAt: number;

  constructor(g: StartCardGame) {
    this.g = g;
    this.done = new Set();
    this.line = FINISHING[0].say;
    this.playable = false;
    this.coverBuilt = false; // the ground cover planted (main.ts, after World.buildLater)
    this.onStatus = null; // (line) => void: the card's line, from main.ts
    this.since = null; // when the last step finished, or the card's first frame
    this.finished = 0; // how many had then
    this.preparing = null; // what was built ahead, its programs being prepared (aheadPrepared)
    this.prepareAhead = prepareAheadShaders; // (g) => a promise, or null when nothing new is waiting
  }

  /**
   * Behind any card, the start card's or a pause's: the girls' belts laid and what arrives in play built (buildAhead.ts), each guarded as a feature.
   * `baked` is whether every vehicle's wear is baked.
   */
  ahead(baked: boolean): void {
    const g = this.g;
    g.guard.run('layBeltsAhead', () => layGirlsBelts(g, BELTS_AHEAD_MS));
    g.guard.run('buildAhead', () => (g.aheadDone = !buildAhead(g, BUILD_AHEAD_MS, baked) && this.aheadPrepared()));
    g.guard.run('workshopSounds', () => g.bench.hand.sounds.attach()); // its samples, not in a frame of play (#2191)
  }

  /**
   * Once what arrives in play is built, and the scene's own programs are ready, its programs and shadows prepared apart (gameShaders.ts prepareAheadShaders,
   * #1805), so the first time it shows links nothing. Says whether that is done for everything built so far.
   */
  aheadPrepared(): boolean {
    const g = this.g;
    if (!g.shaderPrep || this.preparing) return false;
    const p = this.prepareAhead(g);
    // Nothing new waiting is done only once the lane has built its last master (a frame at a time, beside this): one built while an earlier
    // batch was being prepared would otherwise be left for the first frame it casts a shadow in.
    if (!p) return !!g.trafficHost.view.done;
    this.preparing = p.then(
      (n) => (g.aheadPrograms = (g.aheadPrograms ?? 0) + n),
      (e) => console.error('preparing what was built ahead', e),
    ).finally(() => (this.preparing = null));
    return false;
  }

  /** One paused frame behind the card; `baked` is whether every vehicle's wear is baked. Returns whether it is still finishing. */
  update(baked: boolean): boolean {
    if (this.playable) return false;
    const g = this.g;
    const done = this.done;
    if (this.coverBuilt) done.add('cover');
    if (g.shaderPrep) done.add('shaders');
    if (g.groundPrimed) done.add('ground');
    if (baked) done.add('wear');
    if (g.beltsLaying === false) done.add('belts');
    if (g.mergedAhead) done.add('merge');
    if (g.trafficHost.view.done) done.add('traffic');
    if (g.aheadDone) done.add('ahead');
    // The mirrors last, so their pictures have the ground, the wear and the merge in them.
    if (!done.has('mirrors') && FINISHING.every((f) => f.key === 'mirrors' || done.has(f.key)) && this.drawMirrors()) done.add('mirrors');
    const line = finishingStatus(done);
    if (line === 'Ready') return this.letPlay(), false;
    if (line !== this.line) this.onStatus?.((this.line = line));
    if (done.size > this.finished) {
      this.finished = done.size;
      this.since = performance.now();
    }
    if (performance.now() - (this.since ??= performance.now()) > CAP_MS) this.letPlay(`still at "${line}" ${CAP_MS / 1000} s after the last step finished`);
    return !this.playable;
  }

  /** Says "Ready" and takes the click. With `why`, it was let go before it had finished, which is said, so it is never stuck. */
  letPlay(why?: string): void {
    if (why) console.warn(`The start card let you play before it had finished: ${why}`);
    this.mergeNow(); // done already unless it was let go early
    this.playable = true;
    this.readyAt = performance.now(); // ms from opening the page, for the frame report (#1780)
    this.onStatus?.((this.line = 'Ready'));
    this.g.redraw = true;
  }

  /**
   * Before "Ready", the merge behind the card made sure of. On an ordinary load it is done and this does nothing. Let go before it had finished
   * (the cap or a throw, #1949), what stands still is merged now, whole, behind the card, as play's first frame ends the merge behind it
   * for good and play makes no spares, so play would open with the yard unmerged until the next pause. What is left of the wear is baked first, as a
   * bake step throws a vehicle's merge away (#1819). One long paused frame, only when the card gave up; guarded, so a throw never keeps you out.
   * Given all the time it needs one call merges the lot (FarDetail.mergeAhead), so a third is never wanted. In this one function and not a closure
   * handed to the guard, so the smoke run, whose loads never give up, still reaches it (smokeCoverage.mjs counts whole functions).
   */
  mergeNow(): void {
    const g = this.g;
    if (g.mergedAhead) return;
    try {
      g.bakeWear(Infinity);
      for (let i = 0; i < 3 && !g.mergedAhead; i++) g.mergedAhead = g.world.farDetail.mergeAhead(g.camera.position, Infinity);
    } catch (e) {
      g.guard.record('mergeAhead', e); // counted and logged as the feature's own, and you still play
    }
  }

  /** Every mirror of the car you sit in drawn once, so play opens with them whole rather than dull glass until each one's turn comes round. */
  drawMirrors(): boolean {
    const g = this.g;
    const unit = g.riddenUnit;
    if (!unit || !g.mirrorParams.enabled) return true;
    const view = needs(g.mirrorViewOf(unit), 'the mirrors of the car you sit in');
    const far = g.mirrorParams.drawDistance;
    const hidden = mirrorHidden(unit.quad.model, g.companions, far > 0 ? far : Infinity);
    g.scene.updateMatrixWorld(); // a picture draws on the matrices the frame worked out (#1811), and behind the card this comes before the frame's own drawing
    for (let i = 0; i < view.count; i++) view.render(g.renderer, g.scene, i, hidden);
    view.setLive(true);
    g.redraw = true;
    return true;
  }
}
