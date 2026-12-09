import { describe, it, expect } from 'vitest';
import { wardrobeLook, styleFor, describeLook, LOOK_COUNT, OUTFIT_LOOKS, LAYERS, ACCESSORY_LOOKS } from '../src/debug/wardrobe.js';
import { OUTFIT_KINDS } from '../src/npc/outfits.js';
import { wardrobe, cardigans, rugbyShirts } from '../src/debug/sceneSetups.js';
import { suitColour } from '../src/npc/overalls.js';

describe('the wardrobe looks', () => {
  it('has every layer for every outfit, in order, and wraps', () => {
    expect(LOOK_COUNT).toBe(OUTFIT_LOOKS.length * LAYERS.length);
    expect(wardrobeLook(0).number).toBe(1);
    expect(wardrobeLook(0).layer).toBe(LAYERS[0]);
    expect(wardrobeLook(LAYERS.length).outfit).toBe(OUTFIT_LOOKS[1]);
    expect(wardrobeLook(LOOK_COUNT).number).toBe(1);
    expect(wardrobeLook(-1).number).toBe(LOOK_COUNT);
  });
  it('brings each set of things for the weather in turn, on each girl in her own colours, and takes the last look\'s off', () => {
    const seen = [0, 1, 2, 3].map((n) => wardrobeLook(n).accessories);
    expect(new Set(seen)).toEqual(new Set(ACCESSORY_LOOKS));
    const hat = { ...wardrobeLook(0), outfit: OUTFIT_LOOKS[0] };
    const amy = styleFor(hat, 'amy', () => true, 0);
    const jess = styleFor(hat, 'jess', () => true, 1);
    expect(amy.hat).toBeTruthy();
    expect(jess.hat).not.toBe(amy.hat);
    expect([amy.bobble, jess.bobble]).toEqual([false, true]);
    expect(amy.gloves).toBeTruthy();
    const bare = styleFor({ ...hat, accessories: ACCESSORY_LOOKS[3] }, 'amy', () => true, 0);
    expect(bare).toMatchObject({ hat: null, gloves: null, sunglasses: false, hairBand: null });
    expect(describeLook(wardrobeLook(1))).toMatch(/sunglasses pushed up/);
  });
  it('shows every outfit kind the girls can be dealt', () => {
    expect(new Set(OUTFIT_LOOKS.map((o) => o.style.kind))).toEqual(new Set(Object.keys(OUTFIT_KINDS)));
  });
  it('keeps Amy to her polo for the crop-top', () => {
    const crop = OUTFIT_LOOKS.find((o) => o.style.kind === 'cropTop');
    const look = { outfit: crop, layer: LAYERS[0], number: 1 };
    expect(styleFor(look, 'jess', () => true).kind).toBe('cropTop');
    expect(styleFor(look, 'amy', () => true).kind).toBe('polo');
    expect(styleFor(look, 'jess', () => false).kind).toBe('polo');
    expect(describeLook(look)).toMatch(/look 1 of \d+: the crop-top/);
  });
});

/** A stand-in game: records what each girl was dressed in. */
function standIn() {
  const worn = { jumper: {}, coat: {} };
  const rack = (kind) => ({
    list: [{ id: `${kind}L` }, { id: `${kind}R` }],
    colourOf: (id) => `#${id}`,
    hung: (girl) => delete worn[kind][girl],
    dressed: (girl, id) => (worn[kind][girl] = id),
    hoodHeld: {},
    clock: 0,
  });
  const girl = (id) => ({
    name: id,
    fsm: { is: () => true },
    character: { id, outfitOdds: id === 'jess' ? { cropTop: 1 } : {} },
    outfit: { style: {} },
    root: { position: { set() {} }, rotation: {} },
    holds: {},
    hold(k) { this.holds[k] = true; },
    setStyle(s) { this.style = s; },
    setJumper(c) { this.jumper = c; },
    setCoat(c) { this.coat = c; },
    setOveralls(c) { this.overalls = c; },
    setHood(u) { this.hood = u; },
  });
  const g = {
    companions: [girl('amy'), girl('jess')],
    jumpers: rack('jumper'),
    coats: rack('coat'),
    world: { heightAt: () => 0, layout: { yard: { x: 5, z: 7 } } },
    settleGirl: () => {},
    showRack: () => {},
  };
  const said = [];
  return { g, worn, said, say: (l) => said.push(l) };
}

describe('the wardrobe scene', () => {
  it('dresses both girls in the same look and moves on to the next each time', () => {
    const { g, worn, said, say } = standIn();
    const first = wardrobe(g, say);
    expect(first[0]).toMatch(/look 1 of/);
    expect(said).toEqual(['tp me 5 7 0']); // from the yard's own spot, not the player's position (which lags a tp)
    expect(g.companions.every((c) => c.style.kind === 'polo' && c.jumper === null && c.coat === null && c.holds.scene)).toBe(true);
    wardrobe(g, say); // a jumper
    expect(worn.jumper).toEqual({ amy: 'jumperL', jess: 'jumperR' });
    expect(g.companions[0].jumper).toBe('#jumperL');
    wardrobe(g, say);
    wardrobe(g, say); // coat, hood up
    expect(worn.jumper).toEqual({});
    expect(worn.coat).toEqual({ amy: 'coatL', jess: 'coatR' });
    expect(g.companions[1].hood).toBe(true);
    expect(g.coats.hoodHeld.amy.up).toBe(true);
    wardrobe(g, say);
    expect(worn.jumper.amy).toBe('jumperL');
    expect(g.companions.every((c) => c.overalls === null)).toBe(true);
    // On to the last layer: her boiler suit (#185), each girl in her own, and off again with the next look.
    while (!g.companions[0].overalls) wardrobe(g, say);
    expect(g.companions.map((c) => c.overalls)).toEqual([suitColour('amy'), suitColour('jess')]);
    wardrobe(g, say);
    expect(g.companions.every((c) => c.overalls === null)).toBe(true);
  });

  it('has the layers that come off: sleeves pushed up, a jumper tied round her waist and a coat left on the nearest rack or gate (#186)', () => {
    const { g, say } = standIn();
    const sleeves = {};
    const left = {};
    g.jumpers.tied = {};
    g.coats.slung = (girl, coat, spot) => (left[coat] = { girl, spot });
    g.coats.restoreLeft = () => Object.keys(left).forEach((k) => delete left[k]);
    g.layers = {
      spots: () => [{ kind: 'gate', id: 'south', x: 40, z: 7 }, { kind: 'quad', id: 'farm300', x: 8, z: 7 }, { kind: 'quad', id: 'hornet', x: 12, z: 7 }],
      setSleeves: (id, up) => (sleeves[id] = up),
    };
    for (const c of g.companions) c.setJumperTied = function (col) { this.tied = col; };
    g.sceneCounters = { wardrobe: LAYERS.findIndex((l) => l.name.startsWith('a jumper, its sleeves')) };
    wardrobe(g, say);
    expect(sleeves).toEqual({ amy: true, jess: true });
    expect(g.companions[0].jumper).toBe('#jumperL');
    const out = wardrobe(g, say); // her own sleeves rolled
    expect(g.companions[0].jumper).toBe(null);
    expect(out[0]).toMatch(/sleeves rolled/);
    const tied = wardrobe(g, say);
    expect(g.companions.map((c) => c.tied)).toEqual(['#jumperL', '#jumperR']);
    expect(g.jumpers.tied).toEqual({ amy: true, jess: true });
    expect(sleeves).toEqual({ amy: false, jess: false });
    expect(left).toEqual({ coatL: { girl: 'amy', spot: expect.objectContaining({ id: 'farm300' }) }, coatR: { girl: 'jess', spot: expect.objectContaining({ id: 'south' }) } }); // a rack and a gate
    expect(tied.join('\n')).toMatch(/amy's coat is over the farm300's front rack, 3 m off/i);
    wardrobe(g, say); // the next outfit: brought back in
    expect(left).toEqual({});
  });

  it('starts at the first cardigan look with scene cardigan, and goes on through its layers with scene wardrobe (#868)', () => {
    const { g, say } = standIn();
    const first = cardigans(g, say);
    expect(first[0]).toMatch(/a cardigan buttoned over her polo, nothing over it/);
    expect(g.companions.every((c) => c.style.kind === 'cardigan' && c.style.cardiganOver === 'polo' && !c.style.cardiganOpen && c.jumper === null)).toBe(true);
    wardrobe(g, say); // a jumper over it
    expect(g.companions.every((c) => c.style.kind === 'cardigan' && c.jumper)).toBe(true);
    // Its other looks follow: open over a shirt, buttoned over a plaid, open with its sleeves pushed up.
    const names = OUTFIT_LOOKS.filter((o) => o.style.kind === 'cardigan').map((o) => o.name);
    expect(names).toEqual(['a cardigan buttoned over her polo', 'a cardigan worn open over a shirt', 'a cardigan buttoned over a plaid', 'a cardigan worn open, its sleeves pushed up']);
  });

  it('starts at the first rugby shirt look with scene rugby, each girl in her own colours, and goes on through its layers (#869)', async () => {
    const { RUGBY_COLOURS } = await import('../src/npc/outfits.js');
    const { g, say } = standIn();
    const first = rugbyShirts(g, say);
    expect(first[0]).toMatch(/a rugby shirt done up, nothing over it/);
    expect(g.companions.every((c) => c.style.kind === 'rugby' && c.style.rugbyButtons === 0 && c.jumper === null)).toBe(true);
    const [a, b] = g.companions.map((c) => c.style.rugby);
    expect(a).not.toEqual(b);
    wardrobe(g, say); // a jumper over it
    expect(g.companions.every((c) => c.style.kind === 'rugby' && c.jumper)).toBe(true);
    // Its second look has both buttons undone, and between the two all four colour pairs are worn.
    const looks = OUTFIT_LOOKS.filter((o) => o.style.kind === 'rugby');
    expect(looks.map((o) => o.style.rugbyButtons)).toEqual([0, 2]);
    expect(looks.flatMap((o) => o.rugbyPairs).sort()).toEqual([0, 1, 2, 3]);
    expect(RUGBY_COLOURS).toHaveLength(4);
  });
});
