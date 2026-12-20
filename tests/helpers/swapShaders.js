import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildAllGirls } from './girlModels.js';
import { LAYERS, OUTFIT_LOOKS, describeLook, styleFor, wardrobeLook } from '../../src/debug/wardrobe.ts';

// Every material a change of clothes can put on a girl has the program it is drawn with asked for before she is drawn in it (#1950): each outfit and
// each layer, through the fitter the game uses, then a frame's mud, shake and wind, which patch what she wears.

/** What three.js tells one program of a material from another by, as far as her clothes use it. */
const programOf = (m) => JSON.stringify([m.type, m.transparent, m.blending, m.alphaTest > 0, m.side, m.vertexColors, m.flatShading,
  ...['map', 'alphaMap', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].map((k) => !!m[k]), m.customProgramCacheKey()]);

/** Every outfit with nothing over it, then every layer over her polo; the hats, gloves, bottoms and boots come round with them. */
export const SWAPS = [...OUTFIT_LOOKS.map((_, i) => i * LAYERS.length), ...LAYERS.map((_, i) => i).slice(1)];

/** The looks dealt between `of` files that run side by side (the checking rules, "The unit tests' time"): this is file `part`, from 1. */
export const swapsFor = (part, of) => SWAPS.filter((_, i) => i % of === part - 1);

export const swapSuite = (part, of) => describe(`a change of clothes links nothing as she is first drawn in it (#1950), ${part} of ${of}`, () => {
  let rig;
  let frame;
  let wear;
  const asked = new Map(); // material -> the programs asked for it

  beforeAll(async () => {
    const lib = await import('../../src/npc/outfit.ts');
    const fit = await import('../../src/npc/fitter.ts');
    const { completeStyle } = await import('../../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../../src/npc/characters.ts');
    const { GirlMud } = await import('../../src/effects/girlMud.ts');
    const { BodyShake } = await import('../../src/npc/bodyShakeView.ts');
    const { ClothWind } = await import('../../src/npc/clothWindView.ts');
    [{ rig }] = await buildAllGirls({ paint: true, only: 'jess' }); // Jess, as she alone can be dealt every outfit
    const base = lib.OUTFITS[CHARACTERS.find((c) => c.id === 'jess').params.outfit];
    new GirlMud(rig);
    const shake = (rig.bodyShake = new BodyShake(rig, { figure: () => ({ bust: 1 }) }));
    const wind = (rig.clothWind = new ClothWind(rig));
    rig.hairAir = () => ({ wind: { heading: 0, strength: 2 }, sheltered: false }); // blowing, so an open shirt's fronts move
    frame = () => {
      shake.update(1 / 60);
      wind.update(1 / 60);
    };
    const renderer = {
      compile: (root) => root.traverse((o) => {
        if (!o.material) return;
        if (!asked.has(o.material)) asked.set(o.material, new Set());
        asked.get(o.material).add(programOf(o.material));
      }),
      properties: { get: (m) => (asked.has(m) ? { programs: new Map() } : {}) }, // as three.js: kept once asked for, so nothing is asked twice
    };
    const outfitFor = (look) => {
      let o = { ...base, style: completeStyle({ ...base.style, ...styleFor(look, 'jess', () => true, 1) }) };
      const { layer } = look;
      if (layer.jumper) o = lib.withJumper(o, '#3b5a7a');
      if (layer.tied) o = lib.withTiedJumper(o, '#3b5a7a');
      if (layer.coat) o = lib.withCoat(o, '#4b4a32');
      if (layer.overalls) o = lib.withOveralls(o, '#2b3a55');
      rig.hoodIsUp = layer.hood;
      return lib.withSleevesUp(o, layer.sleevesUp);
    };
    const first = outfitFor(wardrobeLook(0));
    lib.refitOutfit(rig, first, { fresh: true });
    frame();
    renderer.compile(rig.model); // what she has on at load is in the scene, so in its own pass
    const scene = new THREE.Scene();
    rig.shadersAhead = (meshes) => lib.readyGarmentShaders(meshes, renderer, scene, new THREE.PerspectiveCamera());
    const handle = fit.makeFittingHandler();
    const fitter = new fit.Fitter(rig, { link: fit.inThreadLink((msg) => {
      const page = globalThis.document;
      delete globalThis.document; // the worker has no page
      try {
        return handle(msg);
      } finally {
        globalThis.document = page;
      }
    }) });
    await fitter.adopt(first);
    wear = (look) => fitter.refit(outfitFor(look), { repaint: true });
  }, 60000);

  for (const n of swapsFor(part, of)) {
    const look = wardrobeLook(n);
    it(describeLook(look), async () => {
      await wear(look);
      frame();
      const late = [];
      rig.model.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        if (!asked.get(o.material)?.has(programOf(o.material))) late.push(`${o.name}: ${asked.has(o.material) ? 'changed after it was asked for' : 'never asked for'}`);
        // Her bottoms' cloth once took the shader over after her mud and her shake had patched it, so a change of clothes left them clean and stiff.
        for (const [mark, what] of [['girlMud', 'mud'], ['bodyShake', 'shake']]) {
          if (o.material.userData[mark] && !o.material.customProgramCacheKey().includes(mark)) late.push(`${o.name}: her ${what} wiped off it`);
        }
        if (o.material.map && o.material.alphaTest > 0 && !o.customDepthMaterial) late.push(`${o.name}: no shadow material of its own`);
      });
      expect(late).toEqual([]);
    }, 60000);
  }
});
