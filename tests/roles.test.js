import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES, dressFor, dealRole, roleOutfit, roleLayers, roleRandom, RolesToday, topsFor, dayWeather, COAT_IN_RAIN } from '../src/npc/roles.ts';
import { dealOutfit, cardiganDay, OUTFIT_KINDS } from '../src/npc/outfits.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { createRandom } from '../src/core/random.ts';
import { dealPonytail } from '../src/npc/ponytail.ts';
import { weatherWear } from '../src/npc/accessories.ts';
import { KIDS_TOPS } from '../src/world/kids.ts';
import { postieOutfit } from '../src/world/postRound.ts';
import { tunerOutfit } from '../src/world/tunerLook.js';
import { neighbourOutfit } from '../src/world/neighbourLook.ts';
import { isSource } from '../tools/sourceFiles.mjs';

// Everyone else dressed from the girls' wardrobe (#867): each role's clothes dealt each day as the girls' are, from a farm-seed stream of its own.

const IDS = ['neighbour', 'post', 'tuner', 'mover', 'kid'];
const week = (fn) => Array.from({ length: 7 }, (_, d) => fn(d + 1));

describe('the roles table', () => {
  it('has the neighbour, the post driver, the tuner, a van driver and a lane kid, each with odds, colours, buttons and a height', () => {
    expect(Object.keys(ROLES)).toEqual(IDS);
    for (const [id, r] of Object.entries(ROLES)) {
      expect(r.label, id).toBeTruthy();
      expect(Object.keys(r.odds).every((k) => OUTFIT_KINDS[k]), id).toBe(true);
      expect(r.polos.length, id).toBeGreaterThan(0);
      if (id !== 'kid') expect(r.coats.length, id).toBeGreaterThan(0); // a lane kid never wears the wax jacket (below)
      expect(r.poloOpen, id).toHaveLength(2);
      expect(r.height, id).toBeGreaterThan(1.2);
    }
  });

  it('draws from the post driver\'s red, the neighbour\'s plum jumper and the kids\' tops', () => {
    expect(ROLES.post.polos).toEqual(['#c8102e']);
    expect(postieOutfit().outfit.polo).toBe('#c8102e');
    expect(ROLES.neighbour.jumpers).toContain('#6b4a6e');
    expect(ROLES.kid.polos).toBe(KIDS_TOPS);
    expect(ROLES.kid.jumpers).toBe(KIDS_TOPS);
  });

  it('never deals the crop-top, which is Jess\'s alone, and keeps every button range to a few', () => {
    for (const [id, r] of Object.entries(ROLES)) {
      expect(r.odds.cropTop ?? 0, id).toBe(0);
      expect(topsFor(r), id).not.toContain('cropTop');
      expect(r.poloOpen[1], id).toBeLessThanOrEqual(2);
      expect((r.shirtButtons ?? [0, 0])[1], id).toBeLessThanOrEqual(1);
      for (let d = 1; d <= 60; d++) expect(dealRole(r, roleRandom(9, d, r)).style.kind, `${id} day ${d}`).not.toBe('cropTop');
    }
  });

  it('puts the jumper on under its warmth and the wax jacket on in the cold or the rain', () => {
    const r = ROLES.neighbour;
    expect(roleLayers(r, { temperature: r.jumperBelow + 1, rain: 0 })).toEqual({ jumper: false, coat: false });
    expect(roleLayers(r, { temperature: r.jumperBelow - 1, rain: 0 })).toEqual({ jumper: true, coat: false });
    expect(roleLayers(r, { temperature: r.coatBelow - 1, rain: 0 })).toEqual({ jumper: true, coat: true });
    expect(roleLayers(r, { temperature: 22, rain: COAT_IN_RAIN + 0.2 })).toEqual({ jumper: false, coat: true });
    const deal = dealRole(r, createRandom(4));
    const cold = roleOutfit(r, deal, { temperature: 2, rain: 0 }).outfit;
    expect(cold.jumper).toBe(deal.jumper);
    expect(cold.coat).toBe(deal.coat);
    const warm = roleOutfit(r, deal, { temperature: 22, rain: 0 }).outfit;
    expect(warm.jumper).toBeUndefined();
    expect(warm.coat).toBeUndefined();
  });

  it('puts a lane kid in her jumper on a cool day, never the wax jacket, which came through her sat on her mini moto', () => {
    expect(roleLayers(ROLES.kid, { temperature: -2, rain: 1 })).toEqual({ jumper: true, coat: false });
    expect(roleLayers(ROLES.kid, { temperature: ROLES.kid.jumperBelow + 1, rain: 0 })).toEqual({ jumper: false, coat: false });
  });

  it('keeps a uniform\'s own layers for the weather, dealing it only its buttons', () => {
    for (const [id, uniform] of [['post', postieOutfit], ['tuner', tunerOutfit]]) {
      for (const w of [{ temperature: 20, rain: 0 }, { temperature: 9, rain: 0 }, { temperature: 3, rain: 0.5 }]) {
        const deal = dealRole(ROLES[id], createRandom(11));
        const { outfit, wears } = roleOutfit(ROLES[id], deal, w);
        const own = uniform(w);
        expect({ ...outfit, poloOpen: undefined, style: undefined }, id).toEqual({ ...own.outfit, poloOpen: undefined, style: undefined });
        expect(outfit.poloOpen).toBe(deal.poloOpen);
        expect(wears.slice(0, own.wears.length)).toEqual(own.wears);
      }
    }
  });
});

describe('dressFor', () => {
  it('deals the style through dealOutfit, with the role\'s odds and ranges', () => {
    for (const id of IDS) {
      const r = ROLES[id];
      const { style } = dressFor(r, createRandom(77), { temperature: 10 });
      const same = dealOutfit(createRandom(77), r.odds, { warm: false, popped: r.popped, underOpen: r.underOpen ?? [0, 0], shirtButtons: r.shirtButtons ?? [0, 0], tieLoose: r.tieLoose ?? 0 });
      expect(style, id).toEqual(same);
    }
  });

  it('dresses one of a role the same for the same day, and differently over a week', () => {
    for (const id of IDS) {
      for (let slot = 0; slot < (ROLES[id].slots ?? 1); slot++) {
        const once = week((d) => new RolesToday(3, d, () => ({ peak: 10, rain: 0 })).dress(id, { slot }).wears.join());
        const again = week((d) => new RolesToday(3, d, () => ({ peak: 10, rain: 0 })).dress(id, { slot }).wears.join());
        expect(again, `${id} ${slot}`).toEqual(once);
        expect(new Set(once).size, `${id} ${slot}: ${once.join(' | ')}`).toBeGreaterThan(1);
      }
    }
  });

  it('dresses each lane kid from her own place in the line', () => {
    const today = new RolesToday(3, 2, () => ({ peak: 10, rain: 0 }));
    const kids = [0, 1, 2].map((slot) => today.deal('kid', slot));
    expect(new Set(kids.map((k) => JSON.stringify(k))).size).toBe(3);
  });

  it('keeps the same clothes all day: dressed for the weather the day is first asked about, however it turns', () => {
    const w = { peak: 18, rain: 0, temperature: 18 };
    const today = new RolesToday(5, 4, () => w);
    const first = today.dress('neighbour', { base: neighbourOutfit() });
    w.peak = 2;
    w.rain = 0.9;
    expect(today.dress('neighbour', { base: neighbourOutfit() })).toBe(first);
    expect(today.weather()).toEqual(dayWeather({ peak: 18, rain: 0 }));
    expect(first.outfit.colors.hair).toBe(neighbourOutfit().colors.hair); // her grey hair under it
  });

  it('describes each of them today, one line each', () => {
    const lines = new RolesToday(3, 1, () => ({ peak: 9, rain: 0 })).describe();
    expect(lines).toHaveLength(7);
    expect(lines[0]).toMatch(/^the neighbour: a .*polo/);
    expect(lines.slice(4).every((l, i) => l.startsWith(`a lane kid ${i + 1}:`))).toBe(true);
  });
});

describe('nobody else\'s deal moves', () => {
  it('gives each role a farm-seed stream of its own, used by nothing else', () => {
    const streams = Object.values(ROLES).map((r) => r.stream);
    expect(new Set(streams).size).toBe(streams.length);
    const files = [];
    const walk = (dir) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (isSource(p)) files.push(p);
      }
    };
    walk(new URL('../src', import.meta.url).pathname);
    const used = new Set();
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/farmSeed \^ \(?(0x[0-9a-f]+)/gi)) used.add(Number(m[1]));
    for (const s of streams) expect(used.has(s), s.toString(16)).toBe(false);
  });

  // The girls' clothes dealt as game.js deals them (with the cardigan and rugby shirt, #868, #869), pinned from main before roles existed
  // (#867): the same on these farms and days after.
  it('leaves the girls\' clothes on a given seed and day as they were', () => {
    const PINNED = [
      [3, 1, 'amy', 'cardigan', true, 'jeans', '#1f3a2c'],
      [3, 1, 'jess', 'polo', false, 'leggings', '#1f3a2c'],
      [77, 4, 'amy', 'doublePolo', false, 'shorts', null],
      [77, 4, 'jess', 'plaid', false, 'shorts', null],
      [12345, 9, 'amy', 'polo', true, 'jeans', null],
      [12345, 9, 'jess', 'polo', false, 'jeans', '#46472f'],
    ];
    const seen = [];
    for (const [farmSeed, day, peak, kind] of [[3, 1, 12, 'overcast'], [77, 4, 19, 'sunny'], [12345, 9, 2, 'rain']]) {
      new RolesToday(farmSeed, day, () => ({ peak, rain: 0 })).describe(); // every role dealt and dressed first
      const outfitRandom = createRandom((farmSeed ^ 0x0f17) + day * 7919);
      const shirtTieRandom = createRandom((farmSeed ^ 0x7e1e) + day * 7919);
      const cardiganRandom = createRandom((farmSeed ^ 0xca2d) + day * 7919);
      const rugbyRandom = createRandom((farmSeed ^ 0x2b9e) + day * 7919);
      const ponytailRandom = createRandom((farmSeed ^ 0x9a17) + day * 7919);
      const wear = weatherWear(farmSeed, day, { peak, kind, temperature: peak, rain: kind === 'rain' ? 0.6 : 0 });
      for (const c of CHARACTERS) {
        const style = dealOutfit(outfitRandom, c.outfitOdds, {
          warm: peak > 20, popped: c.poppedChance ?? 0, underOpen: c.underOpen, shirtButtons: c.shirtButtons, tieLoose: c.tieLooseChance ?? 0, extra: shirtTieRandom,
          cool: cardiganDay(peak), knit: cardiganRandom, cardiganOpenChance: c.cardiganOpenChance ?? 0, cardiganButtons: c.cardiganButtons, cardiganPushed: !!c.cardiganPushed,
          rugger: rugbyRandom, rugbyButtons: c.rugbyButtons,
        });
        Object.assign(style, dealPonytail(ponytailRandom, c.ponytailChance ?? 0), wear(c));
        seen.push([farmSeed, day, c.id, style.kind, style.ponytail, style.bottoms, style.gilet]);
      }
    }
    expect(seen).toEqual(PINNED);
  });
});
