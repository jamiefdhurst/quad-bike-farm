import { describe, it, expect, beforeAll } from 'vitest';
import { GILET_COLOURS, QUILTS, TOP_LAYERS, DEFAULT_GILET_PARAMS, giletDay, dealGilet, layersOn, describeGilet, buildStraw, NO_GILET } from '../src/npc/gilet.js';
import { weatherWear, DEFAULT_WEATHER_WEAR_PARAMS, WEATHER_WEAR_PARAM_RANGES } from '../src/npc/accessories.js';
import { completeStyle, describeOutfit } from '../src/npc/outfits.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { createRandom } from '../src/core/random.js';
import { wardrobeLook, styleFor, LAYERS, LOOK_COUNT } from '../src/debug/wardrobe.js';
import { buildAllGirls } from './helpers/girlModels.js';

// A gilet (#184): dealt on a cool day, and between the jumper and the wax jacket in the layer order.

const always = () => 0;
const girls = CHARACTERS.filter((c) => c.giletOdds);

describe('the gilet is dealt on a cool day', () => {
  it('calls a day cool at its warmest of 14 °C or under, not above', () => {
    expect(giletDay({ peak: DEFAULT_GILET_PARAMS.giletBelow }).cool).toBe(true);
    expect(giletDay({ peak: 6 }).cool).toBe(true);
    expect(giletDay({ peak: DEFAULT_GILET_PARAMS.giletBelow + 0.5 }).cool).toBe(false);
    expect(giletDay({ peak: 22 }).cool).toBe(false);
  });

  it('deals a navy, bottle green or dark olive one on a cool day for a girl keen on one, and none on a warm day', () => {
    const cool = dealGilet(always, { cool: true }, { gilet: 1 });
    expect(GILET_COLOURS.map((c) => c.colour)).toContain(cool.gilet);
    expect(GILET_COLOURS.map((c) => c.name)).toEqual(['navy', 'bottle green', 'dark olive']);
    expect(QUILTS).toContain(cool.quilt);
    expect(dealGilet(always, { cool: false }, { gilet: 1 }).gilet).toBeNull();
    expect(dealGilet(() => 0.99, { cool: true }, { gilet: 0.5 }).gilet).toBeNull();
  });

  it('draws the same number of randoms whether she has one or not, so one girl\'s deal never moves the other\'s', () => {
    for (const cool of [true, false]) {
      let n = 0;
      dealGilet(() => (n++, 0.3), { cool }, { gilet: 0.5, chest: 0.5 });
      expect(n).toBe(4);
    }
  });

  it('brings every colour and both quiltings over enough cool days, and a chest pocket on some', () => {
    const r = createRandom(42);
    const seen = Array.from({ length: 400 }, () => dealGilet(r, { cool: true }, { gilet: 1, chest: 0.3 }));
    expect(new Set(seen.map((s) => s.gilet))).toEqual(new Set(GILET_COLOURS.map((c) => c.colour)));
    expect(new Set(seen.map((s) => s.quilt))).toEqual(new Set(QUILTS));
    const chest = seen.filter((s) => s.giletChest).length / seen.length;
    expect(chest).toBeGreaterThan(0.2);
    expect(chest).toBeLessThan(0.4);
  });

  it('gives both girls odds, Amy (the cold one) the keener', () => {
    expect(girls.map((g) => g.id).sort()).toEqual(['amy', 'jess']);
    const odds = Object.fromEntries(girls.map((g) => [g.id, g.giletOdds.gilet]));
    expect(odds.amy).toBeGreaterThan(odds.jess);
  });

  it('comes with the rest of what they wear for the weather, from its own stream: on some cool days, never on a warm one', () => {
    const worn = (peak) => {
      let n = 0;
      for (let day = 1; day <= 60; day++) {
        const deal = weatherWear(1234, day, { peak, kind: 'overcast' });
        for (const g of girls) if (deal(g).gilet) n++;
      }
      return n;
    };
    expect(worn(9)).toBeGreaterThan(20);
    expect(worn(20)).toBe(0);
    // Its own stream: the same day replays the same.
    const one = weatherWear(77, 3, { peak: 9, kind: 'overcast' });
    const two = weatherWear(77, 3, { peak: 9, kind: 'overcast' });
    expect(girls.map((g) => one(g))).toEqual(girls.map((g) => two(g)));
  });

  it('is tuned with what they wear for the weather', () => {
    expect(DEFAULT_WEATHER_WEAR_PARAMS.giletBelow).toBe(DEFAULT_GILET_PARAMS.giletBelow);
    expect(WEATHER_WEAR_PARAM_RANGES.giletBelow).toHaveLength(3);
  });

  it('is off in a style dealt before gilets, and says what it is', () => {
    expect(completeStyle({})).toMatchObject(NO_GILET);
    expect(describeGilet({})).toBeNull();
    const style = completeStyle({ gilet: GILET_COLOURS[1].colour, quilt: 'channel' });
    expect(describeOutfit(style)).toMatch(/a bottle green channel-quilted gilet/);
  });
});

describe('the gilet sits between the jumper and the wax jacket', () => {
  it('in the layer order, from the inside out', () => {
    const at = (k) => TOP_LAYERS.indexOf(k);
    expect(at('top')).toBe(0);
    expect(at('jumper')).toBeLessThan(at('gilet'));
    expect(at('gilet')).toBeLessThan(at('coat'));
    expect(layersOn({ jumper: true, gilet: true, coat: true })).toEqual(['top', 'jumper', 'gilet', 'coat']);
    expect(layersOn({ gilet: true, coat: true })).toEqual(['top', 'gilet', 'coat']);
    expect(layersOn({ jumper: true, gilet: true })).toEqual(['top', 'jumper', 'gilet']);
    expect(layersOn({})).toEqual(['top']);
  });

  describe('as fitted on her', () => {
    let amy;
    let restyle, withJumper, withCoat, OUTFITS;
    beforeAll(async () => {
      ({ restyle, withJumper, withCoat, OUTFITS } = await import('../src/npc/outfit.js'));
      [amy] = await buildAllGirls({ paint: true, only: 'amy' });
    }, 60000);

    // How far out from her middle each layer's cloth stands round her chest, as she stands: the median over its points there.
    const reach = (made, neck) => {
      const out = made.built.shell.verts
        .filter((v) => !v.apart && Math.abs(v.rest[1] - (neck[1] - 0.25)) < 0.03)
        .map((v) => Math.hypot(v.rest[0] - neck[0], v.rest[2] - neck[2]))
        .sort((a, b) => a - b);
      return out[Math.floor(out.length / 2)];
    };

    it('stands outside a jumper and inside a wax jacket over them both, and leaves her arms bare', () => {
      const base = OUTFITS.farmPolo;
      restyle(amy.rig, withCoat(withJumper(base, '#5a4636'), '#4a4a32'), completeStyle({ kind: 'polo', gilet: GILET_COLOURS[0].colour }));
      const worn = (k) => amy.rig.wardrobe.get(k)?.made;
      const [jumper, gilet, coat] = ['jumper', 'gilet', 'coat'].map(worn);
      expect(jumper && gilet && coat).toBeTruthy();
      const neck = gilet.data.bones.Neck;
      expect(reach(jumper, neck)).toBeLessThan(reach(gilet, neck));
      expect(reach(gilet, neck)).toBeLessThan(reach(coat, neck));
      // Built in that order, each on the one under it.
      const names = amy.rig.outfitParts.map((m) => m.name);
      expect(names.indexOf('jumper')).toBeLessThan(names.indexOf('gilet'));
      expect(names.indexOf('gilet')).toBeLessThan(names.indexOf('coat'));
      // No sleeves: nothing of it carried mostly by her forearm or hand, and her arm's pull on the armhole eased.
      const { boneNames } = gilet.data;
      const most = (v) => boneNames[v.weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]];
      expect(gilet.built.shell.verts.filter((v) => /ForeArm|Hand/.test(most(v)))).toHaveLength(0);
      // The jumper under it is hidden where the gilet covers it, as under the coat.
      expect(jumper.mesh.geometry.index.count).toBeLessThan(jumper.mesh.userData.shellIndex.length);
    }, 60000);

    it('keeps an open plaid still under it, and a shirt\'s own chest pocket', () => {
      const base = OUTFITS.farmPolo;
      restyle(amy.rig, base, completeStyle({ kind: 'plaid', plaidOpen: true }));
      expect(amy.rig.outfitParts.some((m) => m.userData.openFront)).toBe(true);
      restyle(amy.rig, base, completeStyle({ kind: 'plaid', plaidOpen: true, gilet: GILET_COLOURS[0].colour }));
      expect(amy.rig.outfitParts.filter((m) => m.userData.openFront)).toHaveLength(0);
      restyle(amy.rig, base, completeStyle({ kind: 'shirtTie', gilet: GILET_COLOURS[0].colour }));
      expect(amy.rig.outfitParts.map((m) => m.name)).toContain('shirtPocket');
    }, 60000);

    it('has its pockets, a chest pocket when dealt one, and straw on it', () => {
      const base = OUTFITS.farmPolo;
      restyle(amy.rig, base, completeStyle({ kind: 'polo', gilet: GILET_COLOURS[2].colour, giletChest: true }));
      const gilet = amy.rig.wardrobe.get('gilet').made;
      expect(gilet.built.pockets).toHaveLength(3);
      restyle(amy.rig, base, completeStyle({ kind: 'polo', gilet: GILET_COLOURS[2].colour, giletChest: false }));
      expect(amy.rig.wardrobe.get('gilet').made.built.pockets).toHaveLength(2);
      expect(amy.rig.outfitParts.map((m) => m.name)).toContain('giletPockets');
    }, 60000);
  });
});

describe('straw on the gilet', () => {
  it('lays a few thin bits on the cloth, a little off it', () => {
    // A flat sheet of cloth facing forward, 40 cm square, carried by one bone with no change.
    const skin = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const verts = [];
    const tris = [];
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) verts.push({ rest: [i * 0.04 - 0.2, j * 0.04, 0], bind: [i * 0.04 - 0.2, j * 0.04, 0], normal: [0, 0, 1], weights: [[0, 1]], skin });
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
      const a = i * 11 + j;
      tris.push([a, a + 11, a + 1], [a + 1, a + 11, a + 12]);
    }
    const straw = buildStraw({ verts, tris }, { seed: 3, count: 6 });
    expect(straw.tris).toHaveLength(6 * 8);
    for (const v of straw.verts) {
      expect(v.rest[2]).toBeGreaterThan(0.0005);
      expect(v.rest[2]).toBeLessThan(0.004);
    }
    expect(buildStraw({ verts, tris }, { seed: 3, count: 6 })).toEqual(straw);
  });
});

describe('the wardrobe scene', () => {
  it('brings the gilet alone, over a jumper and under a wax jacket, each girl in her own colour', () => {
    const gilets = LAYERS.filter((l) => l.gilet);
    expect(gilets.map((l) => [l.jumper, l.coat])).toEqual([[false, false], [true, false], [false, true]]);
    const n = Array.from({ length: LOOK_COUNT }, (_, k) => k).find((k) => wardrobeLook(k).layer === gilets[0]);
    const look = wardrobeLook(n);
    const [amy, jess] = [styleFor(look, 'amy', () => true, 0), styleFor(look, 'jess', () => true, 1)];
    expect(amy.gilet).toBeTruthy();
    expect(jess.gilet).not.toBe(amy.gilet);
    expect(styleFor(wardrobeLook(0), 'amy', () => true, 0).gilet).toBeNull();
  });
});
