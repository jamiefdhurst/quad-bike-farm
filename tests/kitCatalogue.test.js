import { describe, it, expect, beforeAll, vi } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { PAGE, LIST, catalogue, isKitModule, renderPage } from './helpers/kitCatalogue.js';
import { sourceFiles } from '../tools/sourceFiles.mjs';
import { wholeSourceTest } from './helpers/wholeSource.js';
import { KITS } from '../src/debug/kitList.ts';

// Every kit says what is in it (#1895): each kit module exports `KIT`, a list of its pieces (src/world/kits/catalogue.ts), and docs/kits.md is
// written from those lists. `node tools/kitCatalogue.mjs` (UPDATE_KIT_CATALOGUE=1) writes the page; otherwise a page behind the kits fails.

const ROOT = resolve(import.meta.dirname, '..');
const kitFiles = sourceFiles('src', ROOT).filter(isKitModule);

// The tests' stand-in canvas, which also gives pixels to write into for the textures that draw by pixel (the trim's).
const canvas = () => {
  const c = fakeCanvas();
  const ctx = c.getContext('2d');
  const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) });
  ctx.createImageData = pixels;
  ctx.getImageData = (_x, _y, w, h) => pixels(w, h);
  return c;
};

const meshes = (o) => {
  let k = 0;
  o.traverse((x) => { if (x.isMesh || x.isLine || x.isPoints) k++; });
  return k;
};

describe('the kit catalogue (#1895)', () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: canvas }));

  it('has every kit module on the list, and nothing else', () => {
    expect(kitFiles.length).toBeGreaterThan(40);
    expect(KITS.map((k) => k.file).sort()).toEqual([...kitFiles].sort());
  });

  it('has each kit module export the list it is given by', async () => {
    for (const { file, kit } of KITS) {
      const mod = await import(join(ROOT, file));
      expect(mod.KIT, `${file} exports KIT`).toBe(kit);
    }
  });

  // One test a module, so `-t <file>` checks one kit's list while it is written.
  it.each(kitFiles)('%s exports KIT: a name and a line, and pieces it exports, each with a line, what it takes and a sample of each kind, and every other export a helper with why', async (file) => {
    const mod = await import(join(ROOT, file));
    const kit = mod.KIT;
    expect(kit, `${file} exports no KIT`).toBeTruthy();
    expect(kit.name, file).toBeTruthy();
    expect(kit.about, file).toBeTruthy();
    if (!kit.pieces.length && !kit.heard) expect(kit.noPieces, `${file} has no pieces and doesn't say why`).toBeTruthy();
    const helpers = kit.helpers ?? {};
    const pieces = new Set(kit.pieces.map((p) => p.name));
    for (const [name, about] of Object.entries(kit.heard ?? {})) { // a kit of sounds' pieces (#1896)
      expect(typeof mod[name], `${file} lists a sound ${name} it doesn't export`).toBe('function');
      expect(about, `${file} ${name}: say what it is`).toBeTruthy();
      expect(pieces.has(name) || name in helpers, `${file} ${name} is listed twice`).toBe(false);
      pieces.add(name);
    }
    for (const [name, why] of Object.entries(helpers)) {
      expect(typeof mod[name], `${file} names a helper ${name} it doesn't export`).toBe('function');
      expect(why, `${file} ${name}: say why it isn't a piece`).toBeTruthy();
      expect(pieces.has(name), `${file} ${name} is both a piece and a helper`).toBe(false);
    }
    const neither = Object.keys(mod).filter((k) => typeof mod[k] === 'function' && !pieces.has(k) && !(k in helpers));
    expect(neither, `${file} exports these and lists them neither as pieces nor as helpers with why (KIT.helpers)`).toEqual([]);
    for (const p of kit.pieces) {
      const at = `${file} ${p.name}`;
      expect(typeof mod[p.name], `${at} is not exported by its module`).toBe('function');
      expect(p.about, at).toBeTruthy();
      expect(p.takes, at).toBeTruthy();
      // A far version (#2029) is what `placeInNumbers` is handed as `far`: made by the kit, so the page's column names something that is there.
      if (p.far) expect(typeof mod[p.far], `${at}'s far version ${p.far} is not exported by its module`).toBe('function');
      for (const kind of p.kinds ?? [undefined]) {
        const o = p.sample(kind);
        expect(o, `${at} ${kind ?? ''}`).toBeInstanceOf(THREE.Object3D);
        expect(meshes(o), `${at} ${kind ?? ''} builds nothing to see`).toBeGreaterThan(0);
      }
    }
  });

  it('names each kit once', () => {
    const names = KITS.map((k) => k.kit.name);
    expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([]);
  });

  wholeSourceTest('has the page up to date with the kits (node tools/kitCatalogue.mjs writes it)', 60_000, () => {
    const page = renderPage(catalogue(KITS, ROOT));
    if (process.env.UPDATE_KIT_CATALOGUE) writeFileSync(join(ROOT, PAGE), page);
    expect(existsSync(join(ROOT, PAGE)), `${PAGE} is missing: run node tools/kitCatalogue.mjs`).toBe(true);
    const onDisk = readFileSync(join(ROOT, PAGE), 'utf8');
    expect(onDisk === page, `${PAGE} is behind the kits (${LIST}): run node tools/kitCatalogue.mjs and commit the page`).toBe(true);
  });
});
