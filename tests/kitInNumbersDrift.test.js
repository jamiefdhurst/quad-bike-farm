import { it, expect, vi } from 'vitest';
import { resolve } from 'node:path';
import { kitModules } from '../tools/kitModules.mjs';

// A kit's piece placed in numbers goes through the kit (#2029): `placeInNumbers` (src/world/kits/inNumbers.ts), which can carry its far version, never
// `tiledInstances` or `instanceModel` by hand. Every world model is built in node (tests/helpers/worldModels.js) with each kit's pieces marking what
// they make, and a marked geometry handed to `tiledInstances` from anywhere but `placeInNumbers` (`instanceModel` hands it on too) fails, naming the
// caller and the piece. Nothing from src is imported above, so the stand-ins below are what the builders get. It sees what `buildWorldModels`
// builds, not what a view builds in play (the hay, the conkers), and not a piece whose geometry is merged with others first (mergeGeometries drops
// the mark), nor an InstancedMesh made by hand, which the world rules forbid for things scattered in numbers.

const ROOT = resolve(import.meta.dirname, '..');
const isClass = (f) => /^class\b/.test(Function.prototype.toString.call(f));

/** Marks what a piece made (a geometry, a model's root and its meshes' geometries, or pieces for `addPieces`, each `{ role, geo }`) with the piece's name. */
function mark(made, name) {
  if (made?.isBufferGeometry) made.userData.kitPiece ??= name;
  else if (Array.isArray(made)) made.forEach((p) => p?.geo?.isBufferGeometry && mark(p.geo, name));
  else if (made?.geo?.isBufferGeometry) mark(made.geo, name);
  else if (made?.isObject3D) {
    made.userData.kitPiece ??= name;
    made.traverse((o) => o.isMesh && o.geometry && (o.geometry.userData.kitPiece ??= name));
  }
  return made;
}

it('places no kit piece in numbers but through the kit', async () => {
  const marked = new Set();
  for (const path of kitModules(ROOT)) {
    vi.doMock(`../${path}`, async (importOriginal) => {
      const mod = await importOriginal();
      const out = { ...mod };
      for (const { name } of mod.KIT?.pieces ?? []) {
        const f = mod[name];
        if (typeof f !== 'function' || isClass(f)) continue;
        out[name] = function (...args) {
          marked.add(name);
          return mark(f.apply(this, args), name);
        };
      }
      return out;
    });
  }
  const byHand = new Set();
  vi.doMock('../src/world/tiledInstances.ts', async (importOriginal) => {
    const mod = await importOriginal();
    return {
      ...mod,
      tiledInstances(geometry, ...rest) {
        const piece = geometry?.userData?.kitPiece;
        const stack = new Error().stack.split('\n').slice(2);
        if (piece && !stack.some((l) => l.includes('placeInNumbers'))) {
          const caller = stack.find((l) => l.includes('/src/') && !l.includes('/src/world/tiledInstances.ts') && !l.includes('/src/world/assets.ts')) ?? '?';
          byHand.add(`${caller.trim().replace(/^at /, '').replace(/\(?\S*\/(src\/[^:]+):(\d+):\d+\)?$/, '$1:$2')}: ${piece}`);
        }
        return mod.tiledInstances(geometry, ...rest);
      },
    };
  });
  const { buildWorldModels } = await import('./helpers/worldModels.js');
  await buildWorldModels();
  expect(marked.size, 'no kit piece was marked: the stand-ins above are not what the builders got').toBeGreaterThan(10);
  expect([...byHand].sort(), 'place these through placeInNumbers (src/world/kits/inNumbers.ts), not tiledInstances or instanceModel').toEqual([]);
}, 120000);
