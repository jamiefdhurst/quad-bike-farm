import { describe, it, expect, vi, afterEach } from 'vitest';
import { Game } from '../src/game.js';
import { FINISHING } from '../src/start/finishing.js';

// The start card says "Ready" and takes the click only once everything behind it is finished (#1429): a stand-in game (game.js is never built
// in a test) run through the game's own code (Game.prototype.finishCard, letPlay, startFromPad).

function standIn() {
  const h = Object.create(Game.prototype);
  const lines = [];
  Object.assign(h, {
    onCardStatus: (line) => lines.push(line),
    trafficHost: { view: { done: false } },
    player: { isRiding: false }, // not sat in anything: no mirrors to draw
    mirrorParams: { enabled: true },
    audioHub: { unlock: vi.fn() },
    input: { requestPointerLock: vi.fn(), padPlaying: false },
  });
  return { h, lines };
}

/** Everything behind the card finished, as the game marks each. */
function finishAll(h) {
  Object.assign(h, { coverBuilt: true, shaderPrep: {}, groundPrimed: {}, beltsLaying: false, mergedAhead: true });
  h.trafficHost.view.done = true;
}

afterEach(() => vi.restoreAllMocks());

describe('the start card before "Ready" (#1429)', () => {
  it('says each step in turn and is not playable until the last is done', () => {
    const { h, lines } = standIn();
    h.finishCard(false);
    expect(lines.at(-1)).toBe(FINISHING[0].say);
    expect(h.playable).toBeFalsy();
    Object.assign(h, { coverBuilt: true, shaderPrep: {} });
    h.finishCard(false);
    expect(lines.at(-1)).toBe(FINISHING.find((f) => f.key === 'ground').say);
    finishAll(h);
    h.finishCard(false); // the wear not baked yet
    expect(lines.at(-1)).toBe(FINISHING.find((f) => f.key === 'wear').say);
    expect(h.playable).toBeFalsy();
    h.finishCard(true);
    expect(lines.at(-1)).toBe('Ready');
    expect(h.playable).toBe(true);
  });

  it('draws the mirrors last, once the rest is done', () => {
    const { h } = standIn();
    const draw = vi.spyOn(h, 'drawMirrorsAhead').mockReturnValue(true);
    Object.assign(h, { coverBuilt: true, shaderPrep: {}, groundPrimed: {} });
    h.finishCard(true);
    expect(draw).not.toHaveBeenCalled();
    finishAll(h);
    h.finishCard(true);
    expect(draw).toHaveBeenCalledOnce();
    expect(h.playable).toBe(true);
  });

  it('refuses the pad until "Ready", then starts', () => {
    const { h } = standIn();
    globalThis.document ??= { getElementById: () => ({ classList: { add: vi.fn() } }) };
    h.startFromPad();
    expect(h.audioHub.unlock).not.toHaveBeenCalled();
    finishAll(h);
    h.finishCard(true);
    h.startFromPad();
    expect(h.audioHub.unlock).toHaveBeenCalledOnce();
  });

  it('is never stuck: past the cap it lets you play and says why', () => {
    const { h, lines } = standIn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    h.finishCard(false);
    expect(h.playable).toBeFalsy();
    now.mockReturnValue(1000 + 61000);
    h.finishCard(false);
    expect(h.playable).toBe(true);
    expect(lines.at(-1)).toBe('Ready');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Growing the grass'));
  });
});
