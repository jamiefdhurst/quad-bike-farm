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
