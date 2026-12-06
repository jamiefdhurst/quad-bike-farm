import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_COMPLEXION_PARAMS as P, COMPLEXION_PARAM_RANGES, createComplexion, updateComplexion, complexionTarget, freckleAmount } from '../src/npc/complexion.js';
import { CHARACTERS } from '../src/npc/characters.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { GirlMud } from '../src/effects/girlMud.js';

// The colour in the girls' faces (#180): the cheeks, nose and ears pink with the cold, the wind and a fast ride, the rest of the face
// paler in the cold, a warm flush in the heat, and Jess's freckles, more in summer.

const mild = { temperature: 14, wind: 0, speed: 0 };
const settle = (ctx, season = 'spring', freckles = 0) => {
  const s = createComplexion(freckles);
  for (let t = 0; t < 600; t++) updateComplexion(s, 1, ctx, P, season);
  return s;
};

describe('the colour in her face', () => {
  it('has a range for every tunable', () => {
    expect(Object.keys(COMPLEXION_PARAM_RANGES).sort()).toEqual(Object.keys(P).sort());
  });

  it('leaves her face as it is on a mild, still day standing about', () => {
    expect(settle(mild)).toMatchObject({ flush: 0, pale: 0, warm: 0 });
  });

  it('turns her cheeks, nose and ears pink and the rest of her face pale on a frosty morning, more the colder it is', () => {
    const cool = settle({ ...mild, temperature: 4 });
    const frost = settle({ ...mild, temperature: -3 });
    expect(cool.flush).toBeGreaterThan(0.2);
    expect(frost.flush).toBeGreaterThan(cool.flush);
    expect(frost.flush).toBe(1);
    expect(frost.pale).toBeGreaterThan(cool.pale);
    expect(frost.pale).toBeGreaterThan(0.5);
    expect(frost.warm).toBe(0);
  });

  it('brings the pink up with the wind and a fast ride on a mild day, but not the pallor', () => {
    const windy = settle({ ...mild, wind: 1.9 });
    const ride = settle({ ...mild, speed: 14 });
    const slow = settle({ ...mild, speed: 3 });
    expect(windy.flush).toBeGreaterThan(0.15);
    expect(ride.flush).toBeGreaterThan(0.5);
    expect(slow.flush).toBe(0);
    expect(ride.pale).toBe(0);
    expect(windy.pale).toBe(0);
  });

  it('flushes her warm on a hot afternoon, and not on a mild one', () => {
    const hot = settle({ ...mild, temperature: 29 });
    expect(hot.warm).toBe(1);
    expect(hot.flush).toBe(0);
    expect(settle({ ...mild, temperature: 18 }).warm).toBe(0);
  });

  it('comes up over about a minute and is still there a minute after the ride', () => {
    const s = createComplexion();
    const ride = { ...mild, speed: 16 };
    updateComplexion(s, 10, ride, P, 'spring');
    expect(s.flush).toBeGreaterThan(0.1);
    expect(s.flush).toBeLessThan(0.5);
    for (let t = 0; t < 60; t++) updateComplexion(s, 1, ride, P, 'spring');
    expect(s.flush).toBeCloseTo(P.rideShare, 5);
    for (let t = 0; t < 60; t++) updateComplexion(s, 1, mild, P, 'spring');
    expect(s.flush).toBeGreaterThan(0.2);
  });

  it('follows the temperature as it is now through the day', () => {
    const s = settle({ ...mild, temperature: -2 });
    for (let t = 0; t < 600; t++) updateComplexion(s, 1, { ...mild, temperature: 16 }, P, 'spring');
    expect(s.flush).toBe(0);
    expect(s.pale).toBe(0);
    expect(complexionTarget({ ...mild, temperature: 3 }, P).flush).toBeLessThan(complexionTarget({ ...mild, temperature: -1 }, P).flush);
  });

  it('gives Jess freckles and Amy none, and Jess more in summer than in winter', () => {
    const jess = CHARACTERS.find((c) => c.id === 'jess').params.freckles;
    const amy = CHARACTERS.find((c) => c.id === 'amy').params.freckles ?? 0;
    expect(jess).toBeGreaterThan(0);
    expect(amy).toBe(0);
    expect(settle(mild, 'summer', jess).freckles).toBeGreaterThan(settle(mild, 'winter', jess).freckles);
    expect(settle(mild, 'winter', jess).freckles).toBeGreaterThan(0);
    expect(settle(mild, 'summer', amy).freckles).toBe(0);
    expect(freckleAmount(1, 'summer')).toBe(1);
  });
});

describe('where her face is, for the shader', () => {
  let girls;
  beforeAll(async () => {
    girls = await buildAllGirls();
  }, 120000);

  it('puts the tip of each girl\'s nose where the masks expect it, and hands the shader the colour', () => {
    for (const { id, rig } of girls) {
      const mud = new GirlMud(rig);
      expect(mud.ok, id).toBe(true);
      const pos = mud.body.geometry.attributes.position;
      const m = mud.uniforms.uGirlHead.value;
      const v = new THREE.Vector3();
      let tip = null;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        if (Math.abs(v.y - 0.25) < 0.1 && (!tip || v.z > tip.z)) tip = v.clone();
      }
      expect(Math.abs(tip.x), id).toBeLessThan(0.02);
      expect(tip.y, id).toBeCloseTo(0.245, 1);
      expect(tip.z, id).toBeCloseTo(0.39, 1);
      mud.complexion({ flush: 0.7, pale: 0.4, warm: 0.1, freckles: 0.5 });
      expect(mud.uniforms.uGirlFlush.value).toBe(0.7);
      expect(mud.uniforms.uGirlPale.value).toBe(0.4);
      expect(mud.uniforms.uGirlWarm.value).toBe(0.1);
      expect(mud.uniforms.uGirlFreckles.value).toBe(0.5);
    }
  });
});
