import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne, heights } from './helpers/pitHillWood.js';
import { WATER_ORDER, WATER_MOVES, fanWater, mirrorSky, waterMaterial } from '../src/world/kits/water.ts';
import { RiverIceView } from '../src/world/waterIceView.ts';
import { drawnGround } from '../src/world/riverWater.ts';
import { QuadMud, DEFAULT_MUD_PARAMS } from '../src/effects/quadMud.ts';

// The river, the brook, the stream and the ponds as one water (#563), and what made the river flash: the crossing's gravel lies under the water and both are
// see-through, so with no order of their own three.js sorted them by how far off their middles were. A turn of the head swapped them, and the gravel was
// drawn on top of the river one frame and under it the next. Every see-through layer at the water has its place now, whichever way you look.

let hill;
let landmarks;
const seeThrough = (scene) => {
  const out = [];
  scene.traverse((o) => {
    if (o.isMesh && [o.material].flat().some((m) => m.transparent)) out.push(o);
  });
  return out;
};
const WATERS = ['stream', 'brook', 'pond', 'pondWater'];
/** What a material's shader is once its own changes are in, from the chunks they hang on. */
const compiled = (material) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader, null);
  return shader;
};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  hill = buildOne('buildHill').scene;
  const made = buildOne('buildFieldLandmarks').scene;
  landmarks = new THREE.Group();
  made.traverse((o) => { if (o.userData.body) landmarks.add(o.userData.body.clone()); });
  landmarks.add(made);
});

describe('the order the see-through layers at the water are drawn in (#563)', () => {
  it('has a place of its own for each, from the gravel on the bed up to the ice', () => {
    const W = WATER_ORDER;
    expect([W.gravel, W.bars, W.onBed, W.water, W.foam, W.ice]).toEqual([...new Set(Object.values(W))].sort((a, b) => a - b));
    expect(Math.max(...Object.values(W))).toBeLessThan(1); // where the tyre tracks and the spray are, with the smoke and the breath at 2
  });

  it('is never left to how far off they are: nothing see-through on the river shares the water\'s place', () => {
    const all = seeThrough(hill);
    const water = all.filter((o) => WATERS.includes(o.name));
    expect(water.length).toBeGreaterThan(8);
    for (const o of water) expect(o.renderOrder, o.name).toBe(WATER_ORDER.water);
    const rest = all.filter((o) => !WATERS.includes(o.name));
    for (const name of ['gravel', 'ruts', 'riverBar', 'riffles']) expect(rest.some((o) => o.name === name), name).toBe(true);
    for (const o of rest) expect(o.renderOrder, o.name || o.parent?.name).not.toBe(WATER_ORDER.water);
  });

  it('has the crossing\'s gravel, the bars\' pebbles and the ruts under the water one over the other, and the white water over it', () => {
    const at = (name) => seeThrough(hill).find((o) => o.name === name).renderOrder;
    expect([at('gravel'), at('riverBar'), at('ruts'), at('brook'), at('riffles')]).toEqual([WATER_ORDER.gravel, WATER_ORDER.bars, WATER_ORDER.onBed, WATER_ORDER.water, WATER_ORDER.foam]);
  });

  it('has the ice along the river over its water and its white water', () => {
    const scene = new THREE.Scene();
    const ice = { puddles: [], params: {}, isIce: () => false, reach: () => 0, rivers: [] };
    expect(new RiverIceView(scene, ice, heights, null).mesh.renderOrder).toBe(WATER_ORDER.ice);
  });

  it('has the mud round Far Field\'s pond under its water, which it hid from some sides', () => {
    const body = [];
    landmarks.traverse((o) => { if (o.name === 'farPond') body.push(o); });
    const layers = body.flatMap((o) => seeThrough(o));
    expect(layers.length).toBeGreaterThanOrEqual(2);
    for (const o of layers) if (o.name !== 'pondWater') expect(o.renderOrder).toBeLessThan(WATER_ORDER.water);
  });
});

describe('a tyre\'s track in the water (#563)', () => {
  it('is not laid on the bed, where it was drawn over the river, and is again on the bank', () => {
    const laid = [];
    const ruts = { update: (_dt, wheels) => laid.push(wheels.map((w) => w.contact)) };
    const info = [0, 1, 2, 3].map(() => ({ contact: true, mud: 0.5, puddle: 0 }));
    // In the middle of the crossing, where the water is only a wade, in a pond, on the landing, and in one of the yard's puddles, which is paint.
    const c = heights.brook.river.crossing;
    const pond = hill.getObjectByName('pond').geometry.getAttribute('position');
    const puddle = heights.puddles[0];
    const at = [[c.x, heights.brook.zAt(c.x)], [pond.getX(0), pond.getZ(0)], [c.x, heights.brook.zAt(c.x) - 11], [puddle.x, puddle.z]];
    const wheels = at.map(([x, z]) => { const object = new THREE.Object3D(); object.position.set(x, 0, z); return { object, x: 0 }; });
    const mud = Object.assign(Object.create(QuadMud.prototype), {
      params: DEFAULT_MUD_PARAMS, quad: { wheels, speed: 3, physics: { wheelInfo: info, spinSlip: 0 }, engine: {} }, world: { groundHeightAt: () => 0, waterBodyAt: heights.waterBodyAt },
      state: { wheels: [0, 0, 0, 0], body: 0 }, coat: { update: () => {} }, spray: { update: () => {} }, ruts, rutWheels: wheels.map(() => ({ x: 0, z: 0, contact: false, mud: 0, chain: 0, width: 0.25 })),
    });
    mud.update(0.016);
    expect(laid).toEqual([[false, false, true, true]]);
  });
});

describe('the one water (#563)', () => {
  it('is the same surface on the river, the stream and the ponds, and carries how deep it is everywhere', () => {
    const all = [...seeThrough(hill), ...seeThrough(landmarks)].filter((o) => WATERS.includes(o.name));
    expect(new Set(all.map((o) => o.name))).toEqual(new Set(WATERS));
    for (const o of all) {
      expect(o.material.customProgramCacheKey(), o.name).toBe('water');
      const water = o.geometry.getAttribute('water');
      expect(water.itemSize).toBe(4);
      expect(water.count).toBe(o.geometry.getAttribute('position').count);
      for (let i = 0; i < water.count; i++) expect(Number.isFinite(water.getX(i) + water.getY(i) + water.getZ(i)) && water.getW(i) >= 0, `${o.name} ${i}`).toBe(true);
    }
  });

  it('is as deep at each point as the drawn ground is under it', () => {
    const ground = drawnGround(heights.heightAt);
    const river = seeThrough(hill).find((o) => o.name === 'brook');
    const [p, water] = [river.geometry.getAttribute('position'), river.geometry.getAttribute('water')];
    for (let i = 0; i < p.count; i += 7) expect(water.getW(i)).toBeCloseTo(Math.max(0, p.getY(i) - ground(p.getX(i), p.getZ(i))), 4);
  });

  it('runs out to nothing at a pond\'s rim', () => {
    const w = fanWater([0, 1, 0, 3, 1, 0, 0, 1, -4], 3, 0.5);
    const inFrom = (i) => Math.min(w.getX(i) + w.getY(i), w.getZ(i) - w.getX(i));
    expect([inFrom(0), inFrom(1), inFrom(2)]).toEqual([3, 0, 0]);
    expect([w.getW(0), w.getW(1), w.getW(2)]).toEqual([0.5, 0, 0]);
  });

  it('mirrors the sky as it is now, not the reflections baked for the paint, and less of it in a frost', () => {
    const material = waterMaterial({ still: true });
    const { uniforms, fragmentShader, vertexShader } = compiled(material);
    const sky = (low, high) => ({ horizonColor: { value: new THREE.Color(low) }, zenithColor: { value: new THREE.Color(high) }, cloudColor: { value: new THREE.Color(high) }, cloudShadowColor: { value: new THREE.Color(high) }, cover: { value: 0.5 } });
    mirrorSky(sky(0x8899aa, 0x223344));
    expect(uniforms.uSkyLow.value.getHex()).toBe(0x8899aa);
    expect(uniforms.uSkyHigh.value.getHex()).toBe(0x223344);
    mirrorSky(sky(0x000011, 0x000000));
    expect(uniforms.uSkyLow.value.getHex()).toBe(0x000011); // the night's, in the material made before it fell
    material.envMapIntensity = 0.4; // as the ice turns it down
    expect(uniforms.uMirror.value).toBe(0.4);
    expect(uniforms.uWaterRain).toBe(WATER_MOVES.uWaterRain);
    // Every place the shader is changed at is still there in this three.js.
    for (const said of ['waterRim', 'skyIn', 'reflectedLight.indirectSpecular = vec3(0.0)', 'tilt']) expect(fragmentShader).toContain(said);
    expect(vertexShader).toContain('vWater = water');
  });
});
