import { describe, it, expect, vi } from 'vitest';
import { GirlBench, DEFAULT_GIRL_BENCH_PARAMS as P } from '../src/npc/girlBench.js';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { suitColour, suitsUp, SUIT_COLOURS } from '../src/npc/overalls.js';
import { createMuddiness, updateMuddiness, addGrease, cleanUp, DEFAULT_MUDDY_PARAMS as MP } from '../src/npc/muddiness.js';
import { withOveralls, bodyColours } from '../src/npc/outfit.js';
import { mudKindOfPart } from '../src/effects/girlMud.js';
import { Game } from '../src/game.js';
import { Companion } from '../src/npc/companion.js';

// Overalls for the bench (#185): Amy pulls her boiler suit on before a job at the bench and takes it off after; Jess doesn't, and gets
// grease on her clothes.

const odds = (id) => CHARACTERS.find((c) => c.id === id).overallsOdds;
const ok = { girl: { there: true }, unitOk: true, benchOpen: false };
const make = (random = () => 0.5) => new GirlBench({ ...P, askChance: 0 }, DEFAULT_BENCH_PARAMS, random);

/** Runs the bench until it ends, or `max` seconds; every event in order, with the phase she was in when it came. */
function run(gb, { ctx = () => ok, max = 300 } = {}) {
  const events = [];
  for (let t = 0; t < max && gb.active; t += 0.25) for (const e of gb.update(0.25, ctx(t))) events.push({ ...e, at: t });
  return events;
}

/** A girl as handleGirlBench sees her: what it does to her suit and her mud. */
function girl(id) {
  const g = { character: { id }, outfit: {}, mucky: createMuddiness(), setOveralls: vi.fn(), release: vi.fn(), hold: vi.fn(), voice: { say: vi.fn() } };
  g.benchClothes = (e) => Companion.prototype.benchClothes.call(g, e);
  return g;
}

describe('Who puts a boiler suit on', () => {
  it('Amy always does and Jess never does, as weights on each, not a rule', () => {
    expect(odds('amy')).toBe(1);
    expect(odds('jess')).toBe(0);
    expect(suitsUp(odds('amy'), () => 0.99)).toBe(true);
    expect(suitsUp(odds('jess'), () => 0)).toBe(false);
    expect(suitsUp(0.5, () => 0.4)).toBe(true);
    expect(suitsUp(0.5, () => 0.6)).toBe(false);
  });

  it('gives each girl her own suit, navy or green', () => {
    expect(suitColour('amy')).toBe(SUIT_COLOURS.find((c) => c.name === 'navy').colour);
    expect(suitColour('jess')).toBe(SUIT_COLOURS.find((c) => c.name === 'green').colour);
    expect(suitColour('someone')).toBe(SUIT_COLOURS[0].colour);
  });

  it('carries the suit on her offer to work at the bench, from her odds', () => {
    const gb = make();
    gb.update(P.startAfter + 1, ok);
    const girls = [
      { id: 'amy', free: true, distance: 10, weight: 1, slip: 0, overalls: odds('amy') },
      { id: 'jess', free: true, distance: 10, weight: 1, slip: 1, overalls: odds('jess') },
    ];
    const [amy, jess] = gb.offers({ girls, bay: { unit: 'q', kind: 'plug' } });
    expect(amy.suit).toBe(true);
    expect(jess.suit).toBe(false);
    gb.take(amy);
    expect(gb.session.suit).toBe(true);
  });

  it('goes by her own odds when she is asked to the bench rather than offering', () => {
    const amy = make();
    amy.begin('amy', 'q', 'plug', 'asked');
    expect(amy.session.suit).toBe(true);
    const jess = make();
    jess.begin('jess', 'q', 'plug', 'asked', { slips: true });
    expect(jess.session.suit).toBe(false);
  });
});

describe('Amy at the bench in her boiler suit', () => {
  it('pulls it on before the first step and takes it off after the job is done', () => {
    const gb = make();
    gb.begin('amy', 'q', 'plug', 'asked', { suit: true });
    const events = run(gb);
    const types = events.map((e) => (e.type === 'suit' ? `suit ${e.on ? 'on' : 'off'}` : e.type === 'say' ? e.line : e.type));
    // On before she starts (and before she says so), off once the job is finished, then done.
    expect(types.indexOf('suit on')).toBeLessThan(types.indexOf('benchGirlStart'));
    expect(types.indexOf('suit on')).toBeLessThan(types.indexOf('finish'));
    expect(types.indexOf('finish')).toBeLessThan(types.indexOf('suit off'));
    expect(types.indexOf('suit off')).toBeLessThan(types.indexOf('end'));
    expect(types.filter((t) => t.startsWith('suit'))).toEqual(['suit on', 'suit off']);
    // It takes her a while each way.
    const on = events.find((e) => e.type === 'suit' && e.on);
    const finish = events.find((e) => e.type === 'finish');
    const off = events.find((e) => e.type === 'suit' && !e.on);
    expect(on.at).toBeGreaterThanOrEqual(P.suitOnSeconds - 0.5);
    expect(off.at - finish.at).toBeGreaterThanOrEqual(P.suitOffSeconds - 0.5);
    expect(events.find((e) => e.type === 'end').why).toBe('done');
    // And none of the grease gets on her own clothes.
    expect(events.filter((e) => e.type === 'grease')).toEqual([]);
  });

  it('says what she is doing while she puts it on and takes it off', () => {
    const gb = make();
    gb.begin('amy', 'q', 'plug', 'asked', { suit: true });
    gb.update(0.25, ok);
    expect(gb.describe()).toBe('amy: pulling her boiler suit on');
    run(gb, { max: 200 });
    expect(gb.active).toBe(false);
  });

  it('takes it off there and then if the job is lost part way', () => {
    const gb = make();
    gb.begin('amy', 'q', 'plug', 'asked', { suit: true });
    // The bench opened on her once she has it on and has started.
    const events = run(gb, { ctx: (t) => (t > P.suitOnSeconds + 1 ? { ...ok, benchOpen: true } : ok) });
    const suits = events.filter((e) => e.type === 'suit').map((e) => e.on);
    expect(suits).toEqual([true, false]);
    expect(events.at(-1)).toMatchObject({ type: 'end', why: 'lost' });
  });

  it('never leaves it on: not put on at all if the job is lost before she has it on', () => {
    const gb = make();
    gb.begin('amy', 'q', 'plug', 'asked', { suit: true });
    const events = run(gb, { ctx: (t) => (t > 2 ? { ...ok, unitOk: false } : ok) });
    expect(events.filter((e) => e.type === 'suit')).toEqual([]);
  });
});

describe('Jess at the bench without one', () => {
  it('gets grease on her clothes with each step she does, and never puts a suit on', () => {
    const gb = make();
    gb.begin('jess', 'q', 'plug', 'asked', { slips: true, suit: false });
    const events = run(gb);
    expect(events.filter((e) => e.type === 'suit')).toEqual([]);
    const grease = events.filter((e) => e.type === 'grease');
    expect(grease.length).toBeGreaterThan(0);
    expect(grease.every((e) => e.girl === 'jess' && e.amount === P.greasePerStep)).toBe(true);
    // She starts straight away, with no time spent dressing.
    expect(events.find((e) => e.line === 'benchGirlStart').at).toBeLessThan(1);
  });

  it('grease builds up on her and stays: it does not dry or brush off, and the hose shifts it only slowly', () => {
    const s = createMuddiness();
    for (let i = 0; i < 5; i++) addGrease(s, P.greasePerStep);
    expect(s.grease).toBeCloseTo(5 * P.greasePerStep);
    addGrease(s, 5);
    expect(s.grease).toBe(1);
    s.grease = 0.5;
    for (let i = 0; i < 600; i++) updateMuddiness(s, 1, { ride: null, walking: true, hosed: 0 }, MP);
    expect(s.grease).toBe(0.5);
    const hosedMud = createMuddiness();
    hosedMud.mud = 0.5;
    updateMuddiness(s, 1, { ride: null, walking: false, hosed: 1 }, MP);
    updateMuddiness(hosedMud, 1, { ride: null, walking: false, hosed: 1 }, MP);
    expect(s.grease).toBeLessThan(0.5);
    expect(0.5 - s.grease).toBeLessThan((0.5 - hosedMud.mud) / 5);
    expect(cleanUp(s).grease).toBe(0);
  });

  it('is drawn on her clothes, not her buttons or skin', () => {
    expect(mudKindOfPart('shorts', true)).toBe('cloth');
    expect(mudKindOfPart('polo', true)).toBe('cloth');
    expect(mudKindOfPart('poloButtons', true)).toBeNull();
  });
});

describe('The game acting on the bench', () => {
  const host = (c) => ({ companions: [c], units: [], girlBench: make(), favour: { add: vi.fn() } });

  it('puts her suit on and takes it off when the bench says, in her own colour', () => {
    const amy = girl('amy');
    const h = host(amy);
    Game.prototype.handleGirlBench.call(h, { type: 'suit', girl: 'amy', on: true });
    expect(amy.setOveralls).toHaveBeenLastCalledWith(suitColour('amy'));
    Game.prototype.handleGirlBench.call(h, { type: 'suit', girl: 'amy', on: false });
    expect(amy.setOveralls).toHaveBeenLastCalledWith(null);
  });

  it('puts the grease on her clothes', () => {
    const jess = girl('jess');
    Game.prototype.handleGirlBench.call(host(jess), { type: 'grease', girl: 'jess', amount: 0.07 });
    expect(jess.mucky.grease).toBeCloseTo(0.07);
  });
});

describe('The suit as an outfit', () => {
  it('goes on and comes off without touching the rest of what she has on', () => {
    const base = { polo: '#3a5690', jumper: '#5a4636', coat: '#4a4a32', style: { kind: 'polo' } };
    const on = withOveralls(base, '#2f3d5c');
    expect(on).toMatchObject({ ...base, overalls: '#2f3d5c' });
    expect(withOveralls(on, null)).toEqual(base);
  });

  it('paints her body the suit colour wherever it could show through, top and legs', () => {
    const base = { polo: '#3a5690', colors: { shirt: '#3a5690', trousers: 'skin', shoes: '#2f4a2c' }, style: { kind: 'polo' } };
    expect(bodyColours(withOveralls(base, '#2f3d5c'))).toMatchObject({ shirt: '#2f3d5c', trousers: '#2f3d5c' });
    expect(bodyColours(base).trousers).toBe('skin');
  });
});
