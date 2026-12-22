import { describe, it, expect, vi, afterEach } from 'vitest';
import { Game } from '../src/game.ts';
import { FINISHING } from '../src/start/finishing.ts';
import { StartCardHost } from '../src/start/startCardHost.ts';
import { PadHost } from '../src/input/padHost.ts';

// The start card says "Ready" and takes the click only once everything behind it is finished (#1429): its host over a stand-in game
// (game.ts is never built in a test), and the game's own startFromPad (Game.prototype).

function standIn() {
  const h = Object.create(Game.prototype);
  const lines = [];
  Object.assign(h, {
    trafficHost: { view: { done: false } },
    player: { isRiding: false }, // not sat in anything: no mirrors to draw
    mirrorParams: { enabled: true },
    audioHub: { unlock: vi.fn() },
    input: { requestPointerLock: vi.fn(), padPlaying: false },
    guard: { run: (_name, fn) => fn(), record: vi.fn() },
    units: [], // no vehicles with wear to bake (Game.bakeWear)
    world: { farDetail: { mergeAhead: vi.fn(() => true) } },
    camera: { position: { x: 0, y: 0, z: 0 } },
  });
  h.card = new StartCardHost(h);
  h.padHost = new PadHost(h); // where the game's startFromPad hands to (input/padHost.ts)
  h.card.onStatus = (line) => lines.push(line);
  return { h, lines };
}

/** Everything behind the card finished, as the game marks each. */
function finishAll(h) {
  Object.assign(h, { shaderPrep: {}, groundPrimed: {}, beltsLaying: false, mergedAhead: true, aheadDone: true });
  h.card.coverBuilt = true;
  h.trafficHost.view.done = true;
}

afterEach(() => vi.restoreAllMocks());

describe('the start card before "Ready" (#1429)', () => {
  it('says each step in turn and is not playable until the last is done', () => {
    const { h, lines } = standIn();
    h.card.update(false);
    expect(h.card.line).toBe(FINISHING[0].say);
    expect(h.card.playable).toBeFalsy();
    h.card.coverBuilt = true;
    h.shaderPrep = {};
    h.card.update(false);
    expect(lines.at(-1)).toBe(FINISHING.find((f) => f.key === 'ground').say);
    finishAll(h);
    h.card.update(false); // the wear not baked yet
    expect(lines.at(-1)).toBe(FINISHING.find((f) => f.key === 'wear').say);
    expect(h.card.playable).toBeFalsy();
    h.card.update(true);
    expect(lines.at(-1)).toBe('Ready');
    expect(h.card.playable).toBe(true);
  });

  it('draws the mirrors last, once the rest is done', () => {
    const { h } = standIn();
    const draw = vi.spyOn(h.card, 'drawMirrors').mockReturnValue(true);
    h.card.coverBuilt = true;
    Object.assign(h, { shaderPrep: {}, groundPrimed: {} });
    h.card.update(true);
    expect(draw).not.toHaveBeenCalled();
    finishAll(h);
    h.card.update(true);
    expect(draw).toHaveBeenCalledOnce();
    expect(h.card.playable).toBe(true);
  });

  it('refuses the pad until "Ready", then starts', () => {
    const { h } = standIn();
    globalThis.document ??= { getElementById: () => ({ classList: { add: vi.fn() } }) };
    h.startFromPad();
    expect(h.audioHub.unlock).not.toHaveBeenCalled();
    finishAll(h);
    h.card.update(true);
    h.startFromPad();
    expect(h.audioHub.unlock).toHaveBeenCalledOnce();
  });

  it('is never stuck: past the cap it lets you play and says why', () => {
    const { h, lines } = standIn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    h.card.update(false);
    expect(h.card.playable).toBeFalsy();
    now.mockReturnValue(1000 + 61000);
    h.card.update(false);
    expect(h.card.playable).toBe(true);
    expect(lines.at(-1)).toBe('Ready');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Growing the grass'));
  });
});

describe('a slow machine that is still getting on (#1950)', () => {
  it('is given the cap for each step, not for all of them, so nothing is left for play', () => {
    const { h } = standIn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warn.mockClear();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    h.card.update(false);
    now.mockReturnValue(51000);
    h.card.coverBuilt = true;
    h.card.update(false);
    now.mockReturnValue(101000); // 100 s in, 50 s after the last step finished
    h.card.update(false);
    expect(h.card.playable).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    now.mockReturnValue(112000); // nothing more in 61 s
    h.card.update(false);
    expect(h.card.playable).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('60 s after the last step finished'));
    now.mockRestore();
  });
});

describe('the still merge when the cap lets you play first (#1949)', () => {
  // Play's first frame ends the merge behind the card for good (FarDetail.mergeAhead), and in play it makes no spares, so a card let go before the
  // merge had finished opened play with the yard unmerged until the next pause.
  function capped(h) {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    h.card.update(true);
    expect(h.card.playable).toBeFalsy();
    now.mockReturnValue(1000 + 61000); // nothing more finished in the cap's 60 s
    h.card.update(true);
    expect(h.card.playable).toBe(true);
  }

  it('finishes the merge whole before "Ready" when the cap is reached before the merge step', () => {
    const { h, lines } = standIn();
    finishAll(h);
    h.mergedAhead = false; // the merge step not done: a slice a frame never finishes here, all of it at once does
    const mergeAhead = vi.fn((_at, ms) => ms === Infinity);
    h.world.farDetail.mergeAhead = mergeAhead;
    capped(h);
    expect(mergeAhead).toHaveBeenCalledWith(h.camera.position, Infinity);
    expect(h.mergedAhead).toBe(true);
    expect(lines.at(-1)).toBe('Ready');
  });

  it('bakes what is left of the wear first, as a bake step throws a vehicle\'s merge away', () => {
    const { h } = standIn();
    const order = [];
    h.card.coverBuilt = true;
    Object.assign(h, { shaderPrep: {}, groundPrimed: {} }); // stuck at the wear, before the merge has begun
    h.bakeWear = vi.fn(() => (order.push('wear'), true));
    h.world.farDetail.mergeAhead = vi.fn(() => (order.push('merge'), true));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    h.card.update(false);
    now.mockReturnValue(1000 + 61000);
    h.card.update(false);
    expect(h.card.playable).toBe(true);
    expect(order).toEqual(['wear', 'merge']);
    expect(h.bakeWear).toHaveBeenCalledWith(Infinity);
    expect(h.mergedAhead).toBe(true);
  });

  it('merges nothing more when the merge was done before the cap', () => {
    const { h } = standIn();
    finishAll(h); // the merge done, the wear not baked: the cap is reached at the wear
    const mergeAhead = h.world.farDetail.mergeAhead;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    h.card.update(false);
    now.mockReturnValue(1000 + 61000);
    h.card.update(false);
    expect(h.card.playable).toBe(true);
    expect(mergeAhead).not.toHaveBeenCalled();
  });

  it('is never stuck by the merge: one that throws is counted by the guard and you still play', () => {
    const { h } = standIn();
    finishAll(h);
    h.mergedAhead = false;
    h.world.farDetail.mergeAhead = () => { throw new Error('merge'); };
    capped(h);
    expect(h.guard.record).toHaveBeenCalledOnce();
    expect(h.guard.record).toHaveBeenCalledWith('mergeAhead', expect.objectContaining({ message: 'merge' }));
  });

  it('never runs on an ordinary load, where everything finished before "Ready"', () => {
    const { h } = standIn();
    finishAll(h);
    h.card.update(true);
    expect(h.card.playable).toBe(true);
    expect(h.world.farDetail.mergeAhead).not.toHaveBeenCalled();
  });
});

describe('what was built ahead, its programs prepared before "Ready" (#1805)', () => {
  it('is not done until the scene is prepared and the roots built ahead are, and is done once nothing new is waiting', async () => {
    const { h } = standIn();
    let resolve;
    const calls = [];
    h.card.prepareAhead = () => (calls.push(1), calls.length === 1 ? new Promise((r) => (resolve = r)) : null);
    expect(h.card.aheadPrepared()).toBe(false); // the scene's own programs not ready yet
    expect(calls.length).toBe(0);
    h.shaderPrep = {};
    expect(h.card.aheadPrepared()).toBe(false); // started
    expect(h.card.aheadPrepared()).toBe(false); // still going: not started again
    expect(calls.length).toBe(1);
    resolve(3);
    await h.card.preparing;
    expect(h.aheadPrograms).toBe(3);
    expect(h.card.aheadPrepared()).toBe(false); // the lane is still building its masters: one may come after this batch
    h.trafficHost.view.done = true;
    expect(h.card.aheadPrepared()).toBe(true);
  });
});
