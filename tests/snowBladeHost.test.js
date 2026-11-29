import { describe, it, expect } from 'vitest';
import { SnowBladeHost } from '../src/vehicle/snowBladeHost.js';
import { SnowBlade, DEFAULT_SNOW_BLADE_PARAMS as S } from '../src/vehicle/snowBlade.js';
import { normalisePrompt } from '../src/interaction/prompt.js';

// The snow blade as the game meets it (#141), on a stand-in game: T from the seat, the winch heard, the seat's prompt and E's prompt.

function standIn({ fitted = true, trailer = false } = {}) {
  const blade = new SnowBlade(true);
  if (fitted) blade.fit();
  const unit = { quad: { snowBlade: blade, forwardSpeed: 0, isTipped: false, position: { x: 1, y: 0, z: 2 } } };
  const other = { quad: { snowBlade: new SnowBlade(false), forwardSpeed: 0, position: { x: 0, y: 0, z: 0 } } };
  const cues = [];
  const creaks = [];
  const game = {
    units: [other, unit],
    handsFull: false,
    audioHub: { useCue: (c) => cues.push(c) },
    winchAudio: { creak: (s, at) => creaks.push({ s, at }) },
    trailerOf: () => (trailer ? {} : null),
  };
  return { game, unit, other, blade, cues, creaks, host: new SnowBladeHost(game) };
}
const pressT = { wasPressed: (k) => k === 'KeyT' };
const nothing = { wasPressed: () => false };

describe('the snow blade from the RB300\'s seat', () => {
  it('finds the one vehicle that can have a blade', () => {
    const { host, unit } = standIn();
    expect(host.unit).toBe(unit);
  });

  it('lets it down on T with the switch\'s click, and the winch groans while it moves and stops when it is there', () => {
    const { host, unit, blade, cues, creaks } = standIn();
    host.update(0.016, unit, pressT);
    expect(blade.lowered).toBe(true);
    expect(cues).toEqual(['latch']);
    expect(creaks.length).toBe(1);
    for (let t = 0; t < S.liftSeconds + 0.5; t += 0.1) host.update(0.1, unit, nothing);
    expect(blade.down).toBe(true);
    const heard = creaks.length;
    expect(heard).toBeGreaterThan(2);
    host.update(0.5, unit, nothing);
    host.update(0.5, unit, nothing);
    expect(creaks.length).toBe(heard); // still once it is down
    host.update(0.016, unit, pressT);
    expect(blade.lowered).toBe(false);
    expect(creaks.at(-1).s).toBeGreaterThan(creaks[0].s); // winding it up works the winch harder
  });

  it('ignores T from another vehicle, with full hands, tipped over, with no blade on, or with a trailer on the hook', () => {
    for (const [why, set] of [
      ['another vehicle', (s) => s.host.update(0.016, s.other, pressT)],
      ['hands full', (s) => ((s.game.handsFull = true), s.host.update(0.016, s.unit, pressT))],
      ['tipped', (s) => ((s.unit.quad.isTipped = true), s.host.update(0.016, s.unit, pressT))],
    ]) {
      const s = standIn();
      set(s);
      expect(s.blade.lowered, why).toBe(false);
    }
    const bare = standIn({ fitted: false });
    bare.host.update(0.016, bare.unit, pressT);
    expect(bare.blade.lowered).toBe(false);
    expect(bare.cues).toEqual([]);
    const towing = standIn({ trailer: true });
    towing.host.update(0.016, towing.unit, pressT);
    expect(towing.blade.lowered).toBe(false);
  });

  it('prompts T from the seat at a crawl, saying which way it will go, and not at speed, towing or on another vehicle', () => {
    const { host, unit, other, blade } = standIn();
    expect(normalisePrompt(host.seatPrompt(unit))).toEqual({ info: 'Snow blade up', keys: [['T', 'Let it down']] });
    blade.toggleLift();
    blade.nextAngle();
    expect(normalisePrompt(host.seatPrompt(unit))).toEqual({ info: 'Snow blade down, angled left', keys: [['T', 'Wind it up']] });
    unit.quad.forwardSpeed = 5;
    expect(host.seatPrompt(unit)).toBe(null);
    unit.quad.forwardSpeed = 0;
    expect(host.seatPrompt(other)).toBe(null);
    const towing = standIn({ trailer: true });
    expect(towing.host.seatPrompt(towing.unit)).toBe(null);
    const bare = standIn({ fitted: false });
    expect(bare.host.seatPrompt(bare.unit)).toBe(null);
  });
});

describe('the snow blade on foot', () => {
  it('says what E will do to its angle, and moves the pin round straight, left and right', () => {
    const { host, unit, blade } = standIn();
    const said = [];
    for (let i = 0; i < 3; i++) {
      said.push(normalisePrompt(host.footPrompt(unit)).action);
      host.nextAngle(unit);
    }
    expect(said).toEqual(['Angle the snow blade to the left', 'Angle the snow blade to the right', 'Set the snow blade straight']);
    expect(blade.angle).toBe(0);
  });
});
