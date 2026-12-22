import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { STUFFS, paletteMaterial } from '../src/world/kits/palette.ts';

// The palette (#2028): the farm's stuff by name, each made once and shared, with colour and wear as settings that are only uniforms.

// The tests' stand-in canvas, with pixels to write into for the textures that draw by pixel, so the textured stuffs get their maps.
const canvas = () => {
  const c = fakeCanvas();
  const ctx = c.getContext('2d');
  const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) });
  ctx.createImageData = pixels;
  ctx.getImageData = (_x, _y, w, h) => pixels(w, h);
  return c;
};

// What decides a material's shader program beside the scene's lights and fog: its kind, whether it has a map, whether it is drawn see-through,
// its sides, its vertex colours, its flat shading and its alpha test. A setting that changed any of these would cost a program of its own.
const programOf = (m) => [m.type, Boolean(m.map), m.transparent, m.side, m.vertexColors, m.flatShading, m.alphaTest > 0].join(' ');

describe('the palette (#2028)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: canvas }));

  it('has every stuff the issue names, and each is a shared material', () => {
    for (const s of ['paintedSteel', 'galvanised', 'rust', 'timber', 'stone', 'concrete', 'rubber', 'glass', 'plastic']) expect(STUFFS).toContain(s);
    for (const s of STUFFS) {
      const m = paletteMaterial(s);
      expect(m, s).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(paletteMaterial(s), s).toBe(m);
      expect(m.userData.palette, s).toBe(s);
    }
  });

  it('gives the same material for the same stuff and settings, however the colour is written', () => {
    const red = paletteMaterial('paintedSteel', { colour: 0xa83a2a, wear: 0.4 });
    expect(paletteMaterial('paintedSteel', { colour: '#a83a2a', wear: 0.4 })).toBe(red);
    expect(paletteMaterial('paintedSteel', { colour: new THREE.Color(0xa83a2a), wear: 0.41 })).toBe(red); // wear in steps of 0.1
    expect(paletteMaterial('paintedSteel', { colour: 0xa83a2a, wear: 0.6 })).not.toBe(red);
    expect(paletteMaterial('paintedSteel', { colour: 0x2a4aa8, wear: 0.4 })).not.toBe(red);
    expect(paletteMaterial('plastic', { colour: 0xa83a2a, wear: 0.4 })).not.toBe(red);
    expect(paletteMaterial('timber', {})).toBe(paletteMaterial('timber'));
  });

  it('gives the textured stuffs their kit\'s texture, one shared by every setting', () => {
    for (const s of ['galvanised', 'rust', 'timber', 'paintedTimber', 'stone', 'brick', 'slate', 'concrete']) {
      const map = paletteMaterial(s).map;
      expect(map, s).toBeInstanceOf(THREE.Texture);
      expect(paletteMaterial(s, { colour: 0xc8b89a, wear: 0.7 }).map, s).toBe(map);
    }
  });

  it('changes only uniforms with a setting, so no setting needs a shader program of its own', () => {
    const programs = new Set();
    for (const s of STUFFS) {
      const base = programOf(paletteMaterial(s));
      for (const settings of [{ colour: 0x3c5a7a }, { wear: 1 }, { colour: '#d8c8a0', wear: 0.5 }]) {
        expect(programOf(paletteMaterial(s, settings)), `${s} ${JSON.stringify(settings)}`).toBe(base);
      }
      programs.add(base);
    }
    expect(programs.size).toBeLessThanOrEqual(3); // plain, with a map, and the glass drawn see-through
  });

  it('weathers a stuff duller and fades its colour, and keeps it between as made and fully worn', () => {
    const asMade = paletteMaterial('paintedSteel', { colour: 0xa83a2a });
    const worn = paletteMaterial('paintedSteel', { colour: 0xa83a2a, wear: 1 });
    expect(worn.roughness).toBeGreaterThan(asMade.roughness);
    expect(worn.roughness).toBeLessThanOrEqual(1);
    expect(worn.color.getHex()).not.toBe(asMade.color.getHex());
    expect(paletteMaterial('paintedSteel', { colour: 0xa83a2a, wear: 7 })).toBe(worn);
    expect(paletteMaterial('paintedSteel', { colour: 0xa83a2a, wear: -1 })).toBe(asMade);
  });

  it('refuses a stuff it doesn\'t have', () => {
    expect(() => paletteMaterial('unobtainium')).toThrow(/no stuff "unobtainium"/);
  });
});
