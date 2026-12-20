import { describe, it, expect } from 'vitest';
import { SnowChainsHost } from '../src/vehicle/snowChainsHost.ts';
import { SnowChains, DEFAULT_SNOW_CHAIN_PARAMS as P } from '../src/vehicle/snowChains.ts';
import { normalisePrompt } from '../src/interaction/prompt.ts';

// The snow chains as the game meets them (#142), on a stand-in game: the held E at each wheel, when it shows, the clinks and the click,
// the job lost when the vehicle moves, and the clank on the road.

function standIn({ cover = 0.8, snow = 0, temperature = 2, riding = false } = {}) {
  const chains = new SnowChains(true);
  const wheelInfo = [0, 1, 2, 3].map((i) => ({ contact: true, point: { x: i, y: 0, z: 0 } }));
  const unit = { quad: { snowChains: chains, forwardSpeed: 0, isTipped: false, position: { x: 0, y: 0, z: 0 }, model: {}, physics: { wheelInfo, params: { wheelRadius: 0.38 } } } };
  const other = { quad: { snowChains: new SnowChains(false), forwardSpeed: 0, model: {} } };
  const cues = [];
  const added = [];
  const game = {
    units: [other, unit],
    player: { isRiding: riding },
    handsFull: false,
    world: { weather: { cover, snow, temperature } },
    audioHub: { useCue: (c) => cues.push(c) },
    interaction: { add: (it) => added.push(it) },
    seed: 1,
  };
  const host = new SnowChainsHost(game);
  const sounds = [];
  host.audio.play = (kind, at, strength) => sounds.push({ kind, at, strength });
  return { game, unit, chains, cues, added, sounds, host };
}

describe('fitting snow chains at a wheel', () => {
  it('adds a held E at each wheel of the vehicles that can have them, ahead of the vehicle\'s own box', () => {
    const { host, added } = standIn();
    host.setUp((model, i) => ({ wheel: i }));
    expect(added.length).toBe(4);
    for (const it of added) {
      expect(it.priority).toBe(1);
      expect(it.range()).toBeLessThan(2); // only the wheel you are stood at: reach is 3.2 m, enough to hit the far wheel through the body
      expect(it.feedback).toBe('hold');
      expect(normalisePrompt(it.prompt()).hold).toBe(true);
    }
  });

  it('says which wheel, and that cold hands are slow', () => {
    const { host, unit } = standIn({ temperature: -3 });
    expect(normalisePrompt(host.prompt(unit, 0))).toEqual({ action: 'Fit a snow chain to the front left wheel, slowly with cold hands', hold: true, keys: [] });
    unit.quad.snowChains.fit(3);
    expect(normalisePrompt(host.prompt(unit, 3)).action).toBe('Take the snow chain off the rear right wheel');
    host.work(unit, 1, 1);
    expect(host.prompt(unit, 1).action).toMatch(/^Fit a snow chain to the front right wheel \(\d+%\)$/);
  });

  it('shows only on foot with hands free and the vehicle stopped, with snow about or a chain to take off', () => {
    const { host, unit, game } = standIn({ cover: 0 });
    expect(host.canWork(unit, 0)).toBe(false); // no snow, nothing on
    game.world.weather.snow = 0.4;
    expect(host.canWork(unit, 0)).toBe(true); // snowing
    game.world.weather.snow = 0;
    unit.quad.snowChains.fit(0);
    expect(host.canWork(unit, 0)).toBe(true); // one on to take off, snow or not
    unit.quad.forwardSpeed = 3;
    expect(host.canWork(unit, 0)).toBe(false);
    unit.quad.forwardSpeed = 0;
    game.handsFull = true;
    expect(host.canWork(unit, 0)).toBe(false);
    game.handsFull = false;
    game.player.isRiding = true;
    expect(host.canWork(unit, 0)).toBe(false);
  });

  it('clinks while you work and clicks when the chain is on, slower in the cold', () => {
    const time = (temperature) => {
      const { host, unit, cues, sounds } = standIn({ temperature });
      let t = 0;
      while (!unit.quad.snowChains.fitted[0] && t < 100) {
        expect(host.work(unit, 0, 0.1)).toBe(true);
        t += 0.1;
      }
      expect(cues).toEqual(['latch']);
      expect(sounds.filter((s) => s.kind === 'clink').length).toBeGreaterThan(5);
      return t;
    };
    const warm = time(12);
    const cold = time(-10);
    expect(warm).toBeCloseTo(P.fitSeconds, 0);
    expect(cold / warm).toBeCloseTo(P.coldSlow, 1);
  });

  it('refuses the hold once the vehicle moves, and loses a half-done job', () => {
    const { host, unit } = standIn();
    host.work(unit, 0, 4);
    expect(unit.quad.snowChains.progress[0]).toBeGreaterThan(0);
    unit.quad.forwardSpeed = 2;
    expect(host.work(unit, 0, 0.1)).toBe(false);
    host.update(0.1);
    expect(unit.quad.snowChains.progress[0]).toBe(0);
  });
});

describe('the clank', () => {
  const drive = (s, seconds = 3) => {
    for (let t = 0; t < seconds; t += 0.02) s.host.update(0.02);
    return s.sounds.filter((x) => x.kind === 'clank').length;
  };

  it('clanks with chains on off the snow, more the faster it goes', () => {
    const s = standIn({ cover: 0 });
    s.chains.setAll(true);
    s.unit.quad.forwardSpeed = 3;
    const slow = drive(s);
    s.sounds.length = 0;
    s.unit.quad.forwardSpeed = 12;
    const fast = drive(s);
    expect(slow).toBeGreaterThan(3);
    expect(fast).toBeGreaterThan(slow);
    expect(s.sounds.every((x) => x.strength > 0)).toBe(true);
  });

  it('is quiet on the snow, with no chains, or stopped', () => {
    const snowy = standIn({ cover: 0.9 });
    snowy.chains.setAll(true);
    snowy.unit.quad.forwardSpeed = 8;
    expect(drive(snowy)).toBe(0);
    const bare = standIn({ cover: 0 });
    bare.unit.quad.forwardSpeed = 8;
    expect(drive(bare)).toBe(0);
    const still = standIn({ cover: 0 });
    still.chains.setAll(true);
    expect(drive(still)).toBe(0);
  });
});
