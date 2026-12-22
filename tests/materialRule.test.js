import { describe, it, expect } from 'vitest';
import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import farm from '../tools/eslintMaterials.mjs';
import { kitModules } from '../tools/kitModules.mjs';

// The lint's rule against a material made outside a kit or the palette (#2028): what it counts as making one, and the files it leaves out.

const linter = new Linter({ configType: 'flat' });
const config = [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser }, plugins: { farm }, rules: { 'farm/material-from-kit': 'error' } }];
const found = (code) => linter.verify(code, config, 'src/world/somePlace.ts').map((m) => m.message.split(': ').pop());

describe('a material made outside a kit or the palette (#2028)', () => {
  it.each([
    ['new THREE.MeshStandardMaterial({ color: 0x808080 })', 'new MeshStandardMaterial'],
    ['new MeshBasicMaterial()', 'new MeshBasicMaterial'],
    ['new THREE.SpriteMaterial({})', 'new SpriteMaterial'],
    ['new GlowMaterial()', 'new GlowMaterial'],
    ['class Glow extends THREE.ShaderMaterial {}', 'a class of ShaderMaterial'],
    ['mat.clone()', 'mat.clone()'],
    ['mesh.material.clone()', 'material.clone()'],
    ['mesh.material?.clone()', 'material.clone()'],
    ['rimMat.clone()', 'rimMat.clone()'],
    ['mats[k].clone()', 'mats.clone()'],
    ['MAT.plastic.clone()', 'MAT.plastic.clone()'],
    ['PAL.chrome?.clone()', 'PAL.chrome.clone()'],
    ['this.bodyMats.rim.clone()', 'bodyMats.rim.clone()'],
    ['const M = THREE.MeshLambertMaterial; new M()', 'MeshLambertMaterial taken as a value'],
    ['pool([[THREE.MeshBasicMaterial, 4]])', 'MeshBasicMaterial taken as a value'],
  ])('fails %s', (code, what) => {
    expect(found(code)).toEqual([what]);
  });

  it.each([
    'm instanceof THREE.MeshStandardMaterial',
    'm instanceof THREE.Material',
    'new THREE.Mesh(geo, paletteMaterial(\'timber\'))',
    'format.clone(); matrix.clone(); v.clone(); geo.clone()',
    'material.color.clone(); mat.color.clone(); MAT.plastic.color.clone(); mesh.position.clone()',
    'import { MeshBasicMaterial } from \'three\'; let m: MeshBasicMaterial | null = null',
    'let m: THREE.MeshStandardMaterial; type Std = THREE.MeshStandardMaterial; const p: THREE.MeshStandardMaterialParameters = {}',
    'const a = { MeshStandardMaterial: 1 }',
  ])('passes %s', (code) => {
    expect(found(code)).toEqual([]);
  });

  it('runs over src, leaving out the kit modules and the palette among them', async () => {
    const eslint = new ESLint();
    const severity = async (file) => (await eslint.calculateConfigForFile(file)).rules?.['farm/material-from-kit']?.[0];
    expect(kitModules()).toContain('src/world/kits/palette.ts');
    for (const kit of ['src/world/kits/palette.ts', 'src/world/kits/metal.ts', 'src/vehicle/detail/parts.ts', 'src/world/yardKit.ts']) {
      expect(await severity(kit), kit).toBeUndefined();
    }
    for (const place of ['src/world/hutBuild.ts', 'src/world/kits/catalogue.ts', 'src/vehicle/quadModel.ts', 'src/game.ts']) {
      expect(await severity(place), place).toBe(2);
    }
    expect(await severity('tests/palette.test.js')).toBeUndefined();
  });
});
