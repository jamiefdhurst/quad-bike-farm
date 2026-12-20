import { describe, it, expect } from 'vitest';
import { MindsHost } from '../src/npc/mindsHost.ts';
import { GO_KINDS } from '../src/npc/tractorGo.ts';

// What a girl weighs, through a stand-in game, since game.ts is never built in a test: every feature it asks offers nothing unless the test says so.
// `offersFor` is asked every time a girl thinks, so anything that throws in it stops the girls choosing at all (#263, #764).
const nothing = new Proxy(() => [], { get: (_, k) => (k === Symbol.iterator ? [][Symbol.iterator].bind([]) : nothing), apply: () => [] });
const standIn = (given) => new Proxy({ seed: 1, ...given }, { get: (t, k) => (k in t ? t[k] : nothing) });
const girl = { character: { id: 'jess' }, boredOffers: () => [{ key: 'wander' }], seatOffers: () => [] };
const goOffer = { girl: 'jess', key: 'tractorGo' };

function setup(unitOf) {
  const taken = [];
  const game = standIn({
    bigs: { unitOf },
    tractorGo: { offers: () => [goOffer], take: (o) => o },
    tractorGoContext: () => ({}),
    handleGoEvent: (e) => taken.push(e),
    hayLoading: null,
  });
  return { host: new MindsHost(game), taken };
}

describe('what a girl weighs', () => {
  it('comes back without throwing, with her own choices in it', () => {
    const { host } = setup(() => null);
    expect(host.offersFor(girl, null).map((o) => o.key)).toContain('wander');
  });

  it('tells her needs how soaked she is, so she wants to get dry (#609)', () => {
    const scene = {};
    const game = standIn({ scene, weather: { warmth: 0.2, chill: 0.5, rain: 0 }, camera: { position: { x: 30, y: 1.6, z: 0 } }, world: { inBarn: () => false, layout: { bonfire: { x: 99, z: 99 } } } });
    const soaked = {
      ...girl,
      root: { parent: scene, getWorldPosition: (v) => v.set(0, 0, 0) },
      soaked: { soak: 0.8, cold: 0.5 },
      params: { needAttentionRange: 8, needLonelyRange: 15, needCloseRange: 6 },
      others: () => [],
      fsm: { is: () => false },
      availability: () => ({ free: true }),
      sittingAbout: () => false,
    };
    const ctx = new MindsHost(game).needsContext(soaked);
    expect(ctx.soak).toBe(0.8);
    expect(ctx.cold).toBe(0.5);
  });

  it('has a go on the big vehicles only when one of them is there, and taking it starts the go', () => {
    expect(setup(() => null).host.offersFor(girl, null).map((o) => o.key)).not.toContain('tractorGo');
    for (const kind of GO_KINDS) {
      const { host, taken } = setup((k) => (k === kind ? {} : null));
      const offer = host.offersFor(girl, null).find((o) => o.key === 'tractorGo');
      expect(offer, kind).toBeTruthy();
      offer.take();
      expect(taken).toEqual([goOffer]);
    }
  });
});
