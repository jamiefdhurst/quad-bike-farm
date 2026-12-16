import { FINISHING, finishingStatus } from './finishing.js';
import { mirrorHidden } from '../vehicle/mirrorView.js';
import { buildAhead } from './buildAhead.js';
import { prepareAheadShaders } from '../core/gameShaders.ts';
import { layBeltsAhead } from '../npc/beltSurface.js';

const BELTS_AHEAD_MS = 12; // milliseconds a paused frame spends laying the girls' belts behind the card (layGirlsBelts, #1818), as the wear's bake has
const BUILD_AHEAD_MS = 16; // and building what arrives in play (buildAhead.js, #1801): a vehicle's look is built whole, then baked a piece at a time
const CAP_MS = 60000; // the longest the start card finishes before "Ready": past it, whatever is left is let go and done in play

/**
 * Behind the start or pause card: each girl sat belted in a car has her worn belt laid over her, `ms` a frame, so play starts with it laid
 * rather than laying it whole in one of its first frames (#1818). In play the cab does the same within the "Seat belts" `layMs` (updateCab).
 * The card's picture is drawn again once the last is laid.
 */
export function layGirlsBelts(g, ms) {
  const laying = layBeltsAhead(g.bigs.cabs(), g.companions, ms);
  if (g.beltsLaying && !laying) g.redraw = true;
  g.beltsLaying = laying;
}

/**
 * The start card before "Ready" (#1429): each paused frame, which of its steps (finishing.js) have finished, its line for them (`onStatus`,
 * set by main.js), and once all have, "Ready" and the click let through (`playable`). Clicking in the moment "Ready" showed used to start play
 * with the shaders, the first view's ground, the wear, the still merge and the lane's traffic still to do. It is never stuck: past `CAP_MS`, or
 * if a step throws, it lets you play anyway and says so in the console.
 */
export class StartCardHost {
  constructor(g) {
    this.g = g;
    this.done = new Set();
    this.line = FINISHING[0].say;
    this.playable = false;
    this.coverBuilt = false; // the ground cover planted (main.js, after World.buildLater)
    this.onStatus = null; // (line) => void: the card's line, from main.js
    this.since = null;
    this.preparing = null; // what was built ahead, its programs being prepared (aheadPrepared)
    this.prepareAhead = prepareAheadShaders; // (g) => a promise, or null when nothing new is waiting
  }

  /**
   * Behind any card, the start card's or a pause's: the girls' belts laid and what arrives in play built (buildAhead.js), each guarded as a feature.
   * `baked` is whether every vehicle's wear is baked.
   */
  ahead(baked) {
    const g = this.g;
    g.guard.run('layBeltsAhead', () => layGirlsBelts(g, BELTS_AHEAD_MS));
    g.guard.run('buildAhead', () => (g.aheadDone = !buildAhead(g, BUILD_AHEAD_MS, baked) && this.aheadPrepared()));
  }

  /**
   * Once what arrives in play is built, and the scene's own programs are ready, its programs and shadows prepared apart (gameShaders.js prepareAheadShaders,
   * #1805), so the first time it shows links nothing. Says whether that is done for everything built so far.
   */
  aheadPrepared() {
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
  update(baked) {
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
    if (performance.now() - (this.since ??= performance.now()) > CAP_MS) this.letPlay(`still at "${line}" after ${CAP_MS / 1000} s`);
    return !this.playable;
  }

  /** Says "Ready" and takes the click. With `why`, it was let go before it had finished, which is said, so it is never stuck. */
  letPlay(why) {
    if (why) console.warn(`The start card let you play before it had finished: ${why}`);
    this.playable = true;
    this.readyAt = performance.now(); // ms from opening the page, for the frame report (#1780)
    this.onStatus?.((this.line = 'Ready'));
    this.g.redraw = true;
  }

  /** Every mirror of the car you sit in drawn once, so play opens with them whole rather than dull glass until each one's turn comes round. */
  drawMirrors() {
    const g = this.g;
    const unit = g.riddenUnit;
    if (!unit || !g.mirrorParams.enabled) return true;
    const view = g.mirrorViewOf(unit);
    const far = g.mirrorParams.drawDistance;
    const hidden = mirrorHidden(unit.quad.model, g.companions, far > 0 ? far : Infinity);
    g.scene.updateMatrixWorld(); // a picture draws on the matrices the frame worked out (#1811), and behind the card this comes before the frame's own drawing
    for (let i = 0; i < view.count; i++) view.render(g.renderer, g.scene, i, hidden);
    view.setLive(true);
    g.redraw = true;
    return true;
  }
}
