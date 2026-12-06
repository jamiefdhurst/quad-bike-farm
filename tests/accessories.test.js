import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import {
  accessoryDay,
  dealAccessories,
  accessoriesShown,
  onHead,
  describeAccessories,
  DEFAULT_ACCESSORY_PARAMS,
  HAT_COLOURS,
  GLOVE_COLOURS,
  HAIR_BAND_COLOURS,
} from '../src/npc/accessories.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { buildAllGirls } from './helpers/girlModels.js';

const always = { hat: 1, gloves: 1, sunglasses: 1, hairBand: 1, bobble: 1 };
const fixed = (x) => () => x;
const counting = () => {
  const r = () => (r.n++, 0.5);
  r.n = 0;
  return r;
};

describe('which days bring them out', () => {
  it('a hat and gloves on a frosty day, not a mild one', () => {
    expect(accessoryDay({ peak: -2, kind: 'fog' }).cold).toBe(true);
    expect(accessoryDay({ peak: DEFAULT_ACCESSORY_PARAMS.hatBelow, kind: 'overcast' }).cold).toBe(true);
    expect(accessoryDay({ peak: 10, kind: 'overcast' }).cold).toBe(false);
  });

  it('sunglasses on a sunny or sunny-intervals day, not an overcast one', () => {
    expect(accessoryDay({ peak: 18, kind: 'sunny' }).bright).toBe(true);
    expect(accessoryDay({ peak: 18, kind: 'fair' }).bright).toBe(true);
    expect(accessoryDay({ peak: 18, kind: 'overcast' }).bright).toBe(false);
  });

  it('a hair band on a windy day, not a still one', () => {
    expect(accessoryDay({ peak: 10, kind: 'rain' }).windy).toBe(true);
    expect(accessoryDay({ peak: 10, kind: 'storm' }).windy).toBe(true);
    expect(accessoryDay({ peak: 10, kind: 'fog' }).windy).toBe(false);
    expect(accessoryDay({ peak: 10, kind: 'sunny' }).windy).toBe(false);
  });
});

describe('dealAccessories', () => {
  const day = (kind, peak) => accessoryDay({ kind, peak });

  it('deals each from the day it suits, and nothing on a mild still grey day', () => {
    const frost = dealAccessories(fixed(0), day('fog', -3), always);
    expect(HAT_COLOURS.map((c) => c.colour)).toContain(frost.hat);
    expect(GLOVE_COLOURS.map((c) => c.colour)).toContain(frost.gloves);
    expect(frost.bobble).toBe(true);
    const bright = dealAccessories(fixed(0), day('sunny', 20), always);
    expect(bright).toMatchObject({ hat: null, gloves: null, sunglasses: true, hairBand: null });
    const windy = dealAccessories(fixed(0), day('rain', 10), always);
    expect(windy.hat).toBeNull();
    expect(windy.sunglasses).toBe(false);
    expect(HAIR_BAND_COLOURS.map((c) => c.colour)).toContain(windy.hairBand);
    expect(dealAccessories(fixed(0), day('overcast', 10), { ...always, hairBand: 0 })).toMatchObject({ hat: null, gloves: null, sunglasses: false, hairBand: null });
  });

  it('puts one thing on her head: a hat over sunglasses on a frosty sunny day', () => {
    const d = dealAccessories(fixed(0), day('sunny', -2), always);
    expect(d.hat).not.toBeNull();
    expect(d.sunglasses).toBe(false);
    expect(d.hairBand).toBeNull();
  });

  it('keeps to her odds: no bobble on Amy, and none of it at odds of nothing', () => {
    const amy = CHARACTERS.find((c) => c.id === 'amy').accessoryOdds;
    expect(dealAccessories(fixed(0), day('fog', -3), amy).bobble).toBe(false);
    expect(dealAccessories(fixed(0), day('fog', -3), {})).toMatchObject({ hat: null, gloves: null });
  });

  it('draws the same number of randoms whatever the day, so one girl never moves the other', () => {
    const counts = [day('fog', -3), day('sunny', 20), day('rain', 10), day('overcast', 10)].map((d) => {
      const r = counting();
      dealAccessories(r, d, always);
      return r.n;
    });
    expect(new Set(counts).size).toBe(1);
  });

  it('gives both girls odds for each', () => {
    for (const c of CHARACTERS) for (const k of ['hat', 'gloves', 'sunglasses', 'hairBand']) expect(c.accessoryOdds?.[k]).toBeGreaterThan(0);
  });
});

describe('accessoriesShown', () => {
  const all = { hat: '#3b3d42', gloves: '#262629', sunglasses: true, hairBand: '#1b1b1e' };

  it('takes off what is on her head under a helmet and puts it back after, and keeps her gloves on', () => {
    for (const style of [{ hat: '#3b3d42' }, { sunglasses: true }, { hairBand: '#1b1b1e' }]) {
      const key = Object.keys(style)[0];
      expect(accessoriesShown(style)[key]).toBe(true);
      expect(accessoriesShown(style, { helmet: true })[key]).toBe(false);
      expect(accessoriesShown(style, { helmet: false })[key]).toBe(true);
    }
    expect(accessoriesShown({ gloves: '#262629' }, { helmet: true }).gloves).toBe(true);
  });

  it('puts what is on her head away under her hood, and back after', () => {
    for (const style of [{ hat: '#3b3d42' }, { sunglasses: true }, { hairBand: '#1b1b1e' }]) {
      const key = Object.keys(style)[0];
      expect(accessoriesShown(style, { hood: true })[key]).toBe(false);
      expect(accessoriesShown(style, { hood: false })[key]).toBe(true);
    }
    expect(accessoriesShown({ gloves: '#262629' }, { hood: true }).gloves).toBe(true);
  });

  it('shows one thing on her head even when the panel sets them all', () => {
    expect(onHead(all)).toEqual({ hat: true, sunglasses: false, hairBand: false });
    expect(onHead({ ...all, hat: null })).toEqual({ hat: false, sunglasses: true, hairBand: false });
    expect(accessoriesShown({ ...all, hat: null, sunglasses: false })).toMatchObject({ hairBand: true, hat: false, sunglasses: false });
  });

  it('describes them in words', () => {
    expect(describeAccessories({ hat: '#8b7f6b', bobble: true, gloves: '#55595f' })).toBe('an oatmeal woolly hat with a bobble, grey gloves');
    expect(describeAccessories({})).toBeNull();
  });
});

// On the real model, as the game dresses her: each fitted to her and off under a helmet, back on after.
describe('on her', () => {
  let amy;
  let lib;
  let dressed;
  beforeAll(async () => {
    [amy] = await buildAllGirls({ paint: true, only: 'amy' });
    lib = await import('../src/npc/outfit.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const outfit = lib.OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit];
    dressed = (more) => {
      amy.rig.underHelmet = false;
      lib.refitOutfit(amy.rig, { ...outfit, style: completeStyle({ kind: 'polo', ...more }) }, { fresh: true });
      amy.rig.root.updateMatrixWorld(true);
    };
  }, 60000);

  const parts = (names) => amy.rig.outfitParts.filter((m) => names.includes(m.name));
  const hairPoints = () => {
    const out = [];
    amy.rig.model.traverse((o) => {
      if (o.isSkinnedMesh && !amy.rig.outfitParts.includes(o)) out.push(Array.from(o.geometry.attributes.position.array));
    });
    return out;
  };
  // Every point of `mesh` (world) against her own points the Head bone carries most (world, posed): how far the furthest is from her.
  const furthestFromHer = (meshes) => {
    const head = [];
    const v = new THREE.Vector3();
    amy.rig.model.traverse((o) => {
      if (!o.isSkinnedMesh || amy.rig.outfitParts.includes(o)) return;
      const idx = o.geometry.attributes.skinIndex;
      const wt = o.geometry.attributes.skinWeight;
      for (let i = 0; i < idx.count; i++) {
        let best = 0;
        for (let k = 1; k < 4; k++) if (wt.getComponent(i, k) > wt.getComponent(i, best)) best = k;
        if (!o.skeleton.bones[idx.getComponent(i, best)]?.name.startsWith('Head')) continue;
        o.getVertexPosition(i, v);
        head.push(v.clone().applyMatrix4(o.matrixWorld));
      }
    });
    let worst = 0;
    for (const m of meshes) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 7) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        let near = Infinity;
        for (const h of head) near = Math.min(near, h.distanceToSquared(v));
        worst = Math.max(worst, Math.sqrt(near));
      }
    }
    return worst;
  };

  for (const [what, style, names, reach] of [
    ['a woolly hat', { hat: '#2b3447', bobble: true }, ['woollyHat'], 0.07],
    ['sunglasses', { sunglasses: true }, ['sunglasses'], 0.03],
    ['a hair band', { hairBand: '#28324a' }, ['hairBand'], 0.03],
  ]) {
    it(`fits ${what} to her head, squashes her hair under it, and takes it off under a helmet and back on after`, () => {
      dressed({});
      const loose = hairPoints();
      dressed(style);
      const on = parts(names);
      expect(on.length).toBe(names.length); // one draw each: the frame budget counts every mesh on the girls
      expect(on.every((m) => m.visible)).toBe(true);
      expect(furthestFromHer(on)).toBeLessThan(reach); // sat on her, not floating off her (the bobble stands up off the crown)
      const squashed = hairPoints();
      expect(squashed).not.toEqual(loose);
      amy.rig.underHelmet = true;
      lib.settleHead(amy.rig);
      expect(on.every((m) => !m.visible)).toBe(true);
      expect(hairPoints()).toEqual(loose); // her hair let out under the helmet
      amy.rig.underHelmet = false;
      lib.settleHead(amy.rig);
      expect(on.every((m) => m.visible)).toBe(true);
      expect(hairPoints()).toEqual(squashed);
    });
  }

  it('keeps her hair pressed under a hair band with a wax jacket on and its hood down', () => {
    dressed({ hairBand: '#28324a' });
    const squashed = hairPoints();
    amy.rig.hoodIsUp = false;
    lib.refitOutfit(amy.rig, { ...lib.OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit], coat: '#4a4a32', style: amy.rig.accessoryStyle });
    expect(amy.rig.hood).toBeTruthy();
    expect(hairPoints()).toEqual(squashed);
  });

  it('fits gloves over her hands and keeps them on under a helmet', () => {
    dressed({ gloves: '#55595f' });
    const [gloves] = parts(['gloves']);
    expect(gloves?.isSkinnedMesh).toBe(true);
    expect(gloves.skeleton).toBeTruthy();
    expect(gloves.geometry.index.count / 3).toBeGreaterThan(200);
    amy.rig.underHelmet = true;
    lib.settleHead(amy.rig);
    expect(gloves.visible).toBe(true);
  });
});
