import { describe, it, expect, beforeAll, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.js';
import { TUNER, HARGREAVE, SOFTSHELL_BELOW, tunerOutfit } from '../src/world/tunerLook.js';
import { OUTFITS, PALETTE } from '../src/npc/outfit.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { POSTIE, postieOutfit } from '../src/world/postRound.js';
import { neighbourOutfit, NEIGHBOUR_HEIGHT } from '../src/world/neighbourLook.js';
import { VISITOR_KINDS, Visit, visitPlaces, DEFAULT_TRAFFIC_PARAMS } from '../src/world/traffic.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The rolling road's tuner (#1507): a look of her own in the Hargreave uniform, nobody's hair but hers, her Crag always, and stepping out and in by its door.

const toHex = (rgb) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
const girls = CHARACTERS.map((c) => ({ id: c.id, height: c.params.height, outfit: OUTFITS[c.params.outfit] }));
// Every other woman on the farm: her hair's colour and how she wears it, and her height.
const others = [
  ...girls.map((g) => ({ who: g.id, hair: g.outfit.colors?.hair ?? toHex(PALETTE.hair), style: ['loose', 'ponytail'], height: g.height })), // the girls wear theirs down or in a high ponytail (npc/ponytail.js)
  { who: 'Bev', hair: postieOutfit().outfit.colors.hair, style: ['ponytail'], height: POSTIE.height },
  { who: 'the neighbour', hair: neighbourOutfit().colors.hair, style: ['loose'], height: NEIGHBOUR_HEIGHT },
];
const styleOf = (o) => (o.style?.ponytail ? (o.style.low ? 'low ponytail' : 'ponytail') : 'loose');

describe('her look', () => {
  const { outfit } = tunerOutfit();
  it('is not the girls\' model as it comes, nor a jumper over it', () => {
    expect(outfit).not.toEqual(OUTFITS.original);
    expect(outfit.jumper).toBeUndefined();
    expect(Object.keys(outfit.colors)).toEqual(expect.arrayContaining(['hair', 'shirt', 'trousers', 'shoes']));
  });
  it('shares its hair with nobody: a colour and a style of her own', () => {
    for (const o of others) {
      expect(outfit.colors.hair.toLowerCase(), o.who).not.toBe(o.hair.toLowerCase());
      expect(o.style, o.who).not.toContain(styleOf(outfit));
    }
    expect(styleOf(outfit)).toBe('low ponytail'); // tied back for work
    expect(outfit.colors.hair).toBe(TUNER.hair);
  });
  it('stands at a height nobody else does, taller than Amy', () => {
    for (const o of others) expect(Math.abs(TUNER.height - o.height), o.who).toBeGreaterThan(0.04);
    expect(TUNER.height).toBeGreaterThan(CHARACTERS.find((c) => c.id === 'amy').params.height);
  });
  it('is the Hargreave uniform: the slate polo with the name in cream, dark work trousers with knee pockets, black safety boots', () => {
    expect(outfit.polo).toBe(HARGREAVE.slate);
    expect(outfit.colors.shirt).toBe(HARGREAVE.slate);
    expect(outfit.logo).toEqual({ text: 'HARGREAVE', thread: HARGREAVE.cream });
    expect(outfit.poloCut.buttons).toHaveLength(3); // a three-button placket
    expect(outfit.kneePockets).toBeTruthy();
    expect(outfit.boots).toBe('#161616');
    expect(outfit.shorts).toBeUndefined(); // trousers, not bare legs
    expect(outfit.colors.trousers).not.toBe('skin');
  });
  it('puts the slate softshell on over the polo when it is cold or wet, and not otherwise', () => {
    expect(tunerOutfit({ temperature: 15, rain: 0 }).outfit.softshell).toBeUndefined();
    expect(tunerOutfit({ temperature: SOFTSHELL_BELOW - 1, rain: 0 }).outfit.softshell).toBe(HARGREAVE.slate);
    expect(tunerOutfit({ temperature: 18, rain: 0.5 }).outfit.softshell).toBe(HARGREAVE.slate);
    expect(tunerOutfit({ temperature: 5 }).wears).toEqual(['polo', 'softshell', 'trousers', 'boots']);
    expect(tunerOutfit({ temperature: 5 }).outfit.logo.text).toBe('HARGREAVE'); // on the softshell's chest too (outfit.js `addSoftshell`)
  });
  it('takes the firm\'s colours from the trailer\'s signboard', async () => {
    const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/world/rollingRoadModel.js', import.meta.url), 'utf8'));
    expect(src).toContain(HARGREAVE.slate);
    expect(src).toContain(HARGREAVE.cream);
  });
});

describe('her Crag', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));
  it('is always the farm\'s Crag, with its own back door and tailpipe', async () => {
    expect(VISITOR_KINDS.tuner.model).toBe('crag');
    const { MODELS } = await import('../src/world/trafficView.js');
    const model = MODELS.crag.build(VISITOR_KINDS.tuner.colour, VISITOR_KINDS.tuner.regs[0]);
    expect(model.getObjectByName('backDoor')).toBeTruthy();
    expect(model.getObjectByName('exhaustTip')).toBeTruthy();
    expect(MODELS.crag.build.toString()).toContain("variant: 'crag'");
  });
  it('steps her out with the girls\' climb by the driver\'s door, and back in before she starts it and goes', () => {
    const visit = new Visit({ kind: 'tuner', places: visitPlaces(LAYOUT), from: 1, to: -1, leaveOpen: false, params: { ...DEFAULT_TRAFFIC_PARAMS }, colour: 0 });
    const kinds = visit.steps.map((s) => (s.type === 'act' ? s.act : s.type === 'event' ? s.event : s.type));
    expect(kinds).not.toContain('exit');
    expect(kinds).not.toContain('enter');
    const out = kinds.indexOf('climbOut');
    const stay = kinds.indexOf('stay');
    const back = kinds.indexOf('climbIn');
    expect(kinds[out - 1]).toBe('arrived');
    expect(out).toBeLessThan(stay);
    expect(back).toBeGreaterThan(stay);
    expect(kinds[back + 1]).toBe('started');
    // The door held open while she climbs, shut as she steps back clear of it and opened before she steps up to it (postRound.js cabOut, cabIn, #1707).
    expect(visit.steps[out]).toMatchObject({ doors: { driver: 'openHold' }, startEvent: 'doorOpen' });
    expect(visit.steps[out + 1]).toMatchObject({ act: 'stepBack', doors: { driver: 'shutAfter' }, endEvent: 'doorShut' });
    expect(visit.steps[back - 1]).toMatchObject({ act: 'stepUp', doors: { driver: 'openFirst' }, startEvent: 'doorOpen' });
    expect(visit.steps[back]).toMatchObject({ doors: { driver: 'holdShut' }, endEvent: 'doorShut' });
    expect(visit.steps[back].seat).toBe(true);
  });
});
