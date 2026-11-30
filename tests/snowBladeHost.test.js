import { describe, it, expect } from 'vitest';
import { SnowBladeHost } from '../src/vehicle/snowBladeHost.js';
import { SnowBlade, DEFAULT_SNOW_BLADE_PARAMS as S } from '../src/vehicle/snowBlade.js';
import { normalisePrompt } from '../src/interaction/prompt.js';
import { SnowClear } from '../src/world/snowClear.js';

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

describe('the snow blade pushing snow (#1344)', () => {
  /** The RB300 with its blade right down, on a farm under `cover`, driven north (+z) at `speed` for `seconds`. */
  function plough({ cover = 0.8, speed = 2, seconds = 5, down = true } = {}) {
    const s = standIn();
    const grid = new SnowClear({ bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 } });
    Object.assign(s.game, { snowClear: grid, weather: { cover } });
    Object.assign(s.unit.quad, { yaw: 0, forwardSpeed: speed, pto: { throttle: 0, load: 0 }, position: { x: 0.5, y: 0, z: -10 } });
    if (down) {
      s.blade.toggleLift();
      for (let t = 0; t < 3; t += 0.1) s.blade.update(0.1);
    }
    const loads = [];
    for (let t = 0; t < seconds; t += 0.05) {
      s.unit.quad.position.z += speed * 0.05;
      s.host.update(0.05, null, nothing);
      loads.push(s.unit.quad.pto.load);
    }
    return { ...s, grid, loads };
  }

  it('clears the strip a lowered blade passes over, ahead of the quad, and nothing with it up', () => {
    const { grid } = plough();
    // From z -10 + 1.6 (the blade ahead of the quad) to 0 + 1.6.
    expect(grid.coverAt(0.5, -4, 0.8)).toBeLessThan(0.25);
    expect(grid.coverAt(0.5, -10, 0.8)).toBeCloseTo(0.8, 5); // behind where the blade started (at -8.4)
    expect(grid.coverAt(4.5, -4, 0.8)).toBeCloseTo(0.8, 5); // beside it
    const up = plough({ down: false });
    expect(up.grid.coverAt(0.5, -4, 0.8)).toBe(0.8);
  });

  it('loads the engine by how deep the snow is, and lets go when it stops pushing', () => {
    const deep = plough({ cover: 0.9 });
    const thin = plough({ cover: 0.3 });
    expect(deep.loads.at(-1)).toBeGreaterThan(thin.loads.at(-1));
    expect(deep.loads.at(-1)).toBeGreaterThan(0.1);
    deep.unit.quad.forwardSpeed = 0;
    deep.host.update(0.05, null, nothing);
    expect(deep.unit.quad.pto.load).toBe(0);
  });

  it('packs snow on the face as it pushes, and it slides off once the blade is wound up', () => {
    const { host, blade, unit } = plough({ cover: 0.9, seconds: 8 });
    expect(blade.pack).toBeGreaterThan(0.4);
    unit.quad.forwardSpeed = 0;
    host.update(0.05, unit, pressT); // T: wind it up
    for (let t = 0; t < 4; t += 0.05) host.update(0.05, unit, nothing);
    expect(blade.lift).toBe(1);
    expect(blade.pack).toBe(0);
  });

  it('clears a strip behind the blade for the console', () => {
    const s = standIn();
    const grid = new SnowClear({ bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 } });
    Object.assign(s.game, { snowClear: grid, weather: { cover: 0.8 } });
    Object.assign(s.unit.quad, { yaw: 0, position: { x: 0.5, y: 0, z: 0 } });
    s.host.ploughBehind(s.unit, 10);
    expect(grid.coverAt(0.5, -4, 0.8)).toBeLessThan(0.25);
    expect(grid.coverAt(0.5, 4, 0.8)).toBe(0.8); // not ahead of it
  });
});
