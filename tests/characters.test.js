import { describe, it, expect } from 'vitest';
import { CHARACTERS, linesFor } from '../src/npc/characters.ts';
import { VOICE_LINES } from '../src/npc/voiceLines.ts';
import { JESS_LINES } from '../src/npc/jessLines.ts';
import { Companion } from '../src/npc/companion.ts';
import { JESS_ONLY_QUAD_SITUATIONS } from '../src/npc/quadLines.ts';
import { JESS_ONLY_SMOKE_SITUATIONS } from '../src/npc/smokeLines.ts';
import { JESS_ONLY_DIESEL_SITUATIONS } from '../src/npc/dieselLines.ts';
import { JESS_ONLY_LPLATE_SITUATIONS } from '../src/npc/lPlateLines.ts';
import { JESS_ONLY_HANDBRAKE_SITUATIONS } from '../src/npc/handbrakeLines.ts';
import { JESS_ONLY_FOUR_WD_SITUATIONS } from '../src/npc/fourWdLines.ts';
import { JESS_ONLY_DROWNOUT_SITUATIONS } from '../src/npc/drownOutLines.ts';
import { JESS_ONLY_DARE_SITUATIONS } from '../src/npc/dareLines.ts';
import { JESS_ONLY_CAR_SITUATIONS } from '../src/npc/carLines.ts';
import { JESS_ONLY_CONKER_SITUATIONS } from '../src/npc/conkerLines.ts';
import { JESS_ONLY_STICKY_SITUATIONS } from '../src/npc/stickyLines.ts';
import { JESS_ONLY_TANK_SLOSH_SITUATIONS } from '../src/npc/tankDipLines.ts';
import { JESS_ONLY_MOT_SITUATIONS } from '../src/npc/motLines.ts';
import { JESS_ONLY_TIDY_UP_SITUATIONS } from '../src/npc/tidyUpLines.ts';
import { JESS_ONLY_DRIVING_TEST_SITUATIONS } from '../src/npc/drivingTestLines.ts';
import { JESS_ONLY_CONTROLS_SITUATIONS } from '../src/npc/controlsLines.ts';
import { JESS_ONLY_POST_SITUATIONS } from '../src/npc/postieLines.ts';

describe('characters', () => {
  it('are all grown women: Amy 23, Jess 22, and nobody under 18 (#1626)', () => {
    for (const c of CHARACTERS) expect(c.age, c.id).toBeGreaterThanOrEqual(18);
    expect(CHARACTERS.find((c) => c.id === 'amy').age).toBe(23);
    expect(CHARACTERS.find((c) => c.id === 'jess').age).toBe(22);
  });

  it('only give their own lines for situations that exist, keeping cooldowns and shouts', () => {
    for (const situation of Object.keys(JESS_LINES).filter((s) => ![...JESS_ONLY_QUAD_SITUATIONS, ...JESS_ONLY_SMOKE_SITUATIONS, ...JESS_ONLY_DIESEL_SITUATIONS, ...JESS_ONLY_LPLATE_SITUATIONS, ...JESS_ONLY_HANDBRAKE_SITUATIONS, ...JESS_ONLY_FOUR_WD_SITUATIONS, ...JESS_ONLY_DROWNOUT_SITUATIONS, ...JESS_ONLY_DARE_SITUATIONS, ...JESS_ONLY_CAR_SITUATIONS, ...JESS_ONLY_CONKER_SITUATIONS, ...JESS_ONLY_STICKY_SITUATIONS, ...JESS_ONLY_MOT_SITUATIONS, ...JESS_ONLY_TIDY_UP_SITUATIONS, ...JESS_ONLY_DRIVING_TEST_SITUATIONS, ...JESS_ONLY_CONTROLS_SITUATIONS, ...JESS_ONLY_TANK_SLOSH_SITUATIONS, ...JESS_ONLY_POST_SITUATIONS].includes(s))) expect(VOICE_LINES, situation).toHaveProperty(situation);
    const lines = linesFor({ leftBehind: ['Oi!'] });
    expect(lines.leftBehind.lines).toEqual(['Oi!']);
    expect(lines.leftBehind.cooldown).toBe(VOICE_LINES.leftBehind.cooldown);
    expect(lines.leftBehind.shout).toBe(VOICE_LINES.leftBehind.shout);
    expect(lines.rideFun).toBe(VOICE_LINES.rideFun);
  });

  it('each have kind words for you, and never call you he, she or they', () => {
    for (const character of Object.values(CHARACTERS)) {
      const id = character.id;
      for (const situation of ['loveYou', 'careForYou']) {
        const lines = character.lines[situation].lines;
        expect(lines.length, `${id} ${situation}`).toBeGreaterThan(4);
        for (const l of lines) expect(l, l).not.toMatch(/\b(he|she|they)\b/i);
      }
    }
  });

  it('each have lines for being favoured, neglected, turning you down and gloating', () => {
    for (const character of Object.values(CHARACTERS)) {
      for (const situation of ['favouredWarm', 'neglectedSulk', 'refuseRequest', 'gloatTakeOver', 'sulkOff']) {
        const lines = character.lines[situation].lines;
        expect(lines.length, `${character.id} ${situation}`).toBeGreaterThanOrEqual(4);
        // The ones said to you never talk about you as he, she or they (the others are about her friend).
        if (['favouredWarm', 'neglectedSulk'].includes(situation)) {
          for (const l of lines) if (typeof l === 'string') expect(l, l).not.toMatch(/\b(he|she|they)\b/i);
        }
      }
    }
  });

  it('have different names and voice banks', () => {
    expect(new Set(CHARACTERS.map((c) => c.name)).size).toBe(CHARACTERS.length);
    expect(new Set(CHARACTERS.map((c) => c.voiceBank)).size).toBe(CHARACTERS.length);
  });
});

describe('two companions and one quad', () => {
  const claimed = Object.getOwnPropertyDescriptor(Companion.prototype, 'claimedQuad').get;
  const fake = (state, data, quad) => {
    const c = { quad, fsm: { name: state, data, is: (...names) => names.includes(state) } };
    Object.defineProperty(c, 'claimedQuad', { get: () => claimed.call(c) });
    return c;
  };
  const q = { label: 'farm300' };

  it('a quad is hers while she is heading to it, starting it or on it', () => {
    expect(fake('idle', null, q).claimedQuad).toBe(null);
    expect(fake('walking', { goal: 'wander' }, q).claimedQuad).toBe(null);
    expect(fake('walking', { goal: 'stand' }, q).claimedQuad).toBe(null);
    for (const goal of ['mount', 'start', 'drive']) expect(fake('walking', { goal }, q).claimedQuad).toBe(q);
    for (const state of ['starting', 'mounting', 'seated', 'driving', 'shuffling', 'dismounting']) expect(fake(state, null, q).claimedQuad).toBe(q);
  });

  it('the other one leaves it alone', () => {
    const other = fake('seated', null, q);
    const me = { others: () => [other] };
    expect(Companion.prototype.takenByOther.call(me, q)).toBe(true);
    expect(Companion.prototype.takenByOther.call(me, { label: 'bruin' })).toBe(false);
  });
});
