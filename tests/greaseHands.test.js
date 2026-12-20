import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { handWeights, mudKindOfPart } from '../src/effects/girlMud.ts';
import { GirlBench, DEFAULT_GIRL_BENCH_PARAMS as P } from '../src/npc/girlBench.ts';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.ts';
import * as muddy from '../src/npc/muddiness.ts';
import { REACTIONS } from '../src/npc/reactions.ts';
import { ToolsHost } from '../src/items/toolsHost.ts';
import { DEFAULT_WALK_PARAMS } from '../src/npc/walkRound.ts';
import { Game } from '../src/game.ts';
import { muddyGirls } from '../src/npc/muddinessFeature.ts';
import { Companion } from '../src/npc/companion.ts';
import { stream } from '../src/core/random.ts';

// Grease on her hands (#187): after the bench or the dipstick her hands are black; she wipes them on her shorts and leaves a smear,
// which the hose clears.

const { createMuddiness, updateMuddiness, cleanUp, DEFAULT_MUDDY_PARAMS: MP } = muddy;
const ok = { girl: { there: true }, unitOk: true, benchOpen: false };
const still = { ride: null, walking: false, hosed: 0 };

function run(gb, max = 300) {
  const events = [];
  for (let t = 0; t < max && gb.active; t += 0.25) events.push(...gb.update(0.25, ok));
  return events;
}

/** A girl as the bench, the wipe and the muddiness see her. */
function girl(id, { suited = false } = {}) {
  const g = {
    character: { id },
    outfit: suited ? { overalls: '#2f3d5c' } : {},
    mucky: createMuddiness(),
    setOveralls: vi.fn(),
    release: vi.fn(),
    hold: vi.fn(),
    voice: { say: vi.fn(), onMuddy: () => false },
    availability: () => ({ canRemark: true }),
    react: vi.fn(() => true),
    girlMud: { update: vi.fn() },
    soaked: {},
    quad: null,
    fsm: { is: () => false },
  };
  g.benchClothes = (e) => Companion.prototype.benchClothes.call(g, e);
  g.wipeIfGreasy = (p) => Companion.prototype.wipeIfGreasy.call(g, p);
  return g;
}

describe('The bench blackens her hands', () => {
  it('puts grease on her hands with every step, in her boiler suit or not', () => {
    for (const suit of [true, false]) {
      const gb = new GirlBench({ ...P, askChance: 0 }, DEFAULT_BENCH_PARAMS, () => 0.5);
      gb.begin(suit ? 'amy' : 'jess', 'q', 'plug', 'asked', { slips: true, suit });
      const hands = run(gb).filter((e) => e.type === 'hands');
      expect(hands.length, `suit ${suit}`).toBeGreaterThan(0);
      expect(hands.every((e) => e.amount === P.handsPerStep)).toBe(true);
    }
  });

  it('the game puts it on her hands', () => {
    const amy = girl('amy', { suited: true });
    const host = { companions: [amy], units: [], girlBench: {}, favour: { add: vi.fn() } };
    Game.prototype.handleGirlBench.call(host, { type: 'hands', girl: 'amy', amount: 0.12 });
    expect(amy.mucky.hands).toBeCloseTo(0.12);
    expect(amy.mucky.grease).toBe(0); // her clothes are under the suit
  });
});

describe('The dipstick blackens her hands', () => {
  const setUp = (amyChecks) => {
    const luck = stream(1, 'test');
    const quad = { tyres: { psi: [4, 4, 4, 4] }, faults: { started: {}, levels: {} }, fuel: null, sump: { level: 0.7, tooMuch: false } };
    const amy = {
      character: { id: 'amy' },
      quad,
      mucky: createMuddiness(),
      fsm: { is: (...n) => n.includes('driving') },
      knows: { learn: vi.fn() },
      wontRide: () => null,
      voice: { say: vi.fn(), knowsQuirk: () => false },
      chance: () => luck, // her own streams: one of the test's, the same every run
    };
    const g = {
      companions: [amy],
      units: [{ id: 'farm300', quad }],
      walkParams: { ...DEFAULT_WALK_PARAMS, amyWalks: 0 },
      sumpParams: { amyChecks, minMark: 0.3, amyTopUpMargin: 0.1 },
      dipParams: { amyDips: 0 },
      muddyParams: MP,
      notebook: { note: vi.fn() },
      eventOn: () => false,
    };
    return { tools: new ToolsHost(g), amy };
  };

  it('when Amy checks the oil before she rides', () => {
    const { tools, amy } = setUp(1);
    tools.updateOilChecks(0);
    expect(amy.mucky.hands).toBeCloseTo(MP.dipHands);
  });

  it('and not when she doesn\'t', () => {
    const { tools, amy } = setUp(0);
    tools.updateOilChecks(0);
    expect(amy.mucky.hands).toBe(0);
  });
});

describe('Wiping them on her shorts', () => {
  it('is a reaction with her hands', () => {
    expect(REACTIONS.wipeHands?.needs).toBe('hands');
  });

  it('once they are black she wipes them, leaving a smear on her shorts, and the hands no cleaner than grey', () => {
    const jess = girl('jess');
    jess.mucky.hands = 0.8;
    const host = { muddyParams: MP, companions: [jess], units: [] };
    muddyGirls(host, 0.1);
    expect(jess.react).toHaveBeenCalledWith('wipeHands');
    expect(jess.mucky.smear).toBeGreaterThan(0);
    expect(jess.mucky.hands).toBeLessThan(0.8);
    expect(jess.mucky.hands).toBeGreaterThan(0.3);
    // Not again straight away, and never clean however long she goes on wiping.
    jess.react.mockClear();
    muddyGirls(host, 0.1);
    expect(jess.react).not.toHaveBeenCalled();
    for (let i = 0; i < 40; i++) muddyGirls(host, MP.wipeGap / 4);
    expect(jess.mucky.hands).toBeGreaterThan(0.05);
  });

  it('not while she is busy, nor with clean hands', () => {
    const busy = girl('jess');
    busy.mucky.hands = 0.8;
    busy.react = vi.fn(() => false);
    expect(busy.wipeIfGreasy(MP)).toBe(false);
    expect(busy.mucky.smear).toBe(0);
    const clean = girl('jess');
    expect(clean.wipeIfGreasy(MP)).toBe(false);
    expect(clean.react).not.toHaveBeenCalled();
  });

  it('in her boiler suit, the smear goes on the suit and not her own clothes', () => {
    const amy = girl('amy', { suited: true });
    amy.mucky.hands = 0.8;
    expect(amy.wipeIfGreasy(MP)).toBe(true);
    expect(amy.mucky.smear).toBe(0);
    expect(amy.mucky.hands).toBeLessThan(0.8);
  });
});

describe('Where it is drawn', () => {
  it('on her hands, by her skin weights: her fingers wholly, her palm a little less, nothing past her wrist', () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([2, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0], 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0], 4));
    const w = handWeights(geo, ['LeftForeArm', 'LeftHand', 'LeftHandIndex2']);
    expect(w[0]).toBe(1);
    expect(w[1]).toBeCloseTo(0.8);
    expect(w[2]).toBeCloseTo(0.4); // half on her forearm: the wrist, where it fades out
  });

  it('on her gloves when she has them on, and on her shorts as cloth', () => {
    expect(mudKindOfPart('gloves', true)).toBe('glove');
    expect(mudKindOfPart('shorts', true)).toBe('cloth');
  });
});

describe('The hose clears both', () => {
  it('takes the grease off her hands and the smear off her shorts', () => {
    const s = createMuddiness();
    muddy.greaseHands(s, 1);
    s.smear = 0.6;
    // Left alone, the smear stays and her hands stay black a long while.
    for (let i = 0; i < 60; i++) updateMuddiness(s, 1, still, MP);
    expect(s.smear).toBe(0.6);
    expect(s.hands).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i++) updateMuddiness(s, 1, { ...still, hosed: 1 }, MP);
    expect(s.hands).toBe(0);
    expect(s.smear).toBe(0);
  });

  it('and so does putting her right', () => {
    const s = createMuddiness();
    s.hands = 0.5;
    s.smear = 0.5;
    cleanUp(s);
    expect([s.hands, s.smear]).toEqual([0, 0]);
  });
});
