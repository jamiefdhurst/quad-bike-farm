import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { bodyMesh } from '../../src/npc/outfit.ts';
import { buildAllGirls } from './girlModels.js';
import { posedPoints } from './clothesThrough.js';
import { quickRays } from './rays.js';

// What the outfit tests share, split between files that run side by side (#2008): the girls dressed as the game dresses them, a change of
// clothes fitted in a worker and held to a fresh fitting, and her clothes looked at with rays as she stands.

/** The outfit modules, loaded once a file. */
export async function outfitLibs() {
  const lib = await import('../../src/npc/outfit.ts');
  const { completeStyle } = await import('../../src/npc/outfits.ts');
  const { CHARACTERS } = await import('../../src/npc/characters.ts');
  const outfitOf = (id) => lib.OUTFITS[CHARACTERS.find((c) => c.id === id).params.outfit];
  return { lib, completeStyle, outfitOf };
}

/** Amy's own outfit in a top of `kind`, with any more of the style. */
export function amyIn({ completeStyle, outfitOf }) {
  return (kind, more = {}) => ({ ...outfitOf('amy'), style: completeStyle({ kind, ...more }) });
}

/** The pieces she has on by name. */
export const part = (rig, name) => rig.outfitParts.find((m) => m.name === name);

/**
 * Every mesh she has on, by name: where its points are, the triangles it draws, whether it shows and (with `on`) whether it is on her; and
 * her own meshes (her hair, squashed under a hood that's up).
 */
export function snapshot(rig, { on = true } = {}) {
  const seen = {};
  const out = {};
  rig.root.updateMatrixWorld(true);
  for (const p of rig.outfitParts) {
    p.traverse((o) => {
      if (!o.isMesh) return;
      const n = (seen[o.name] = (seen[o.name] ?? 0) + 1);
      const s = { pos: Array.from(o.geometry.attributes.position.array), index: o.geometry.index ? Array.from(o.geometry.index.array) : null, visible: o.visible };
      if (on) s.on = !!o.parent;
      out[`${o.name}#${n}`] = s;
    });
  }
  rig.model.traverse((o) => {
    if (o.isSkinnedMesh && !rig.outfitParts.includes(o)) out[`own ${o.name}`] = { pos: Array.from(o.geometry.attributes.position.array), index: null, visible: o.visible };
  });
  return out;
}

/** Two snapshots the same, naming each mesh that differs and in what. */
export function same(a, b, label) {
  expect(Object.keys(a).sort(), label).toEqual(Object.keys(b).sort());
  const differ = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  expect(differ.map((k) => `${k}: ${['pos', 'index', 'visible', 'on'].filter((f) => JSON.stringify(a[k][f]) !== JSON.stringify(b[k][f])).join()}`), label).toEqual([]);
}

/**
 * A change of clothes fitted in a worker (#1641), the worker's handler run in the test's own thread with its messages copied each way as a
 * worker's are, and no page to make anything with while it runs (no `document`): one Amy fitted through it (`amy`), one on the page to hold it
 * to (`ref`).
 */
export async function workerKit() {
  const [amy] = await buildAllGirls({ paint: true, only: 'amy' });
  const [ref] = await buildAllGirls({ paint: true, only: 'amy' });
  const libs = await outfitLibs();
  const { lib } = libs;
  const fit = await import('../../src/npc/fitter.ts');
  // The handler with no document while it runs, so anything in the worker that would need the page fails here.
  const pageless = () => {
    const handle = fit.makeFittingHandler();
    return fit.inThreadLink((msg) => {
      const page = globalThis.document;
      delete globalThis.document;
      try {
        return handle(msg);
      } finally {
        globalThis.document = page;
      }
    });
  };
  // A fitter whose swaps are looked at just before each happens.
  const fitterFor = (rig) => {
    const fitter = new fit.Fitter(rig, { link: pageless() });
    fitter.swaps = [];
    const swapIn = fitter.swapIn.bind(fitter);
    fitter.swapIn = (outfit, r) => {
      fitter.swaps.push({ outfit, before: snapshot(rig), waiting: [...fitter.meshes.values()].filter((m) => !m.parent) });
      swapIn(outfit, r);
    };
    return fitter;
  };
  return { amy, ref, lib, fit, base: amyIn(libs), pageless, fitterFor };
}

/** Both girls, and `dress(girl, style, layers)`: her own outfit under any jumper or coat, in a top of `style`, over `under` (the style's defaults). */
export async function dressedGirls(under = {}) {
  const libs = await outfitLibs();
  const { lib, completeStyle, outfitOf } = libs;
  const girls = await buildAllGirls({ paint: true });
  const dress = (girl, style, layers = {}) => {
    lib.restyle(girl.rig, lib.withCoat(lib.withJumper(outfitOf(girl.id), layers.jumper ?? null), layers.coat ?? null), completeStyle({ ...under, ...style }));
    girl.rig.root.updateMatrixWorld(true);
  };
  return { ...libs, girls, dress };
}

// Looking at what she has on with rays as she stands (the cardigan's tests, #868, the rugby shirt's, #869, and the dungarees', #870).

/** The pieces she has on whose names match, and that show. */
export const shown = (rig, re) =>
  rig.outfitParts.filter((m) => {
    if (!re.test(m.name) || !m.isMesh) return false;
    for (let p = m; p; p = p.parent) if (!p.visible) return false;
    return true;
  });

/**
 * A plain mesh of a piece as she stands, hit from both sides, drawing only the triangles it draws (or, `whole`, all of it: the cloth of a
 * top under dungarees is left undrawn where the bib covers it, #870).
 */
export const flat = (mesh, whole = false) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posedPoints(mesh), 3));
  if (whole && mesh.userData.shellIndex) geo.setIndex(mesh.userData.shellIndex.slice());
  else if (mesh.geometry.index) geo.setIndex(mesh.geometry.index.clone());
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.updateMatrixWorld(true);
  return quickRays(m);
};

/**
 * Rays at her from round about her (`angles`, degrees from straight in front, at heights `from` to `to` metres above her Neck bone),
 * stopped by her body: where one meets the outside of the outer pieces and the inner within 3 cm of each other, how often the inner is
 * nearer by over 1 mm (showing through the outer), out of how many met both. The outer's inside, met first, is the far side of an
 * opening the inner is seen through, not the inner coming through it.
 */
export const through = (rig, outerRe, innerRe, { angles, from, to, outside = true, within = 0.03, whole = false, span = 0.26 }) => {
  const outer = shown(rig, outerRe).map((m) => flat(m));
  const inner = shown(rig, innerRe).map((m) => flat(m, whole));
  const own = flat(bodyMesh(rig));
  const isOuter = new Set(outer);
  const caster = new THREE.Raycaster();
  const neck = rig.bones.Neck.getWorldPosition(new THREE.Vector3());
  const turn = rig.root.getWorldQuaternion(new THREE.Quaternion());
  const up = new THREE.Vector3(0, 1, 0);
  let both = 0;
  let wrong = 0;
  for (const deg of angles) {
    const dir = new THREE.Vector3(0, 0, -1).applyAxisAngle(up, (deg * Math.PI) / 180).applyQuaternion(turn); // towards her
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    for (let h = from; h <= to; h += 0.006) {
      for (let s = -span; s <= span; s += 0.006) {
        caster.set(neck.clone().addScaledVector(up, h).addScaledVector(side, s).addScaledVector(dir, -1), dir);
        caster.far = 2;
        const all = caster.intersectObjects([...outer, ...inner, own], false);
        const stop = all.findIndex((x) => x.object === own);
        const hits = stop < 0 ? all : all.slice(0, stop);
        const o = hits.find((x) => isOuter.has(x.object));
        const i = hits.find((x) => !isOuter.has(x.object));
        if (!o || !i || Math.abs(o.distance - i.distance) > within) continue;
        if (outside && o.face.normal.clone().transformDirection(o.object.matrixWorld).dot(dir) > 0) continue;
        both++;
        if (i.distance < o.distance - 0.001) wrong++;
      }
    }
  }
  return { both, wrong };
};

// Changes of clothes one after another, each held to a fresh fitting. A long run of them is split between files that run side by side
// (#2008): a part goes through the steps before its own as the whole run does, without holding her to a fresh fitting at each, so it starts
// with all the run's history behind it (a layer taken off is kept built and put back on later, #1835).

/** A day of changes in the worker (#1641, #1642): her tops, layers, gilet and overalls, ending in a shirt and tie under her coat. */
export function workerDay(base, lib) {
  const style = { ponytail: true, band: '#151515' };
  return [
    base('doublePolo', style),
    lib.withJumper(base('doublePolo', style), '#3b5a7a'),
    lib.withCoat(lib.withJumper(base('doublePolo', style), '#3b5a7a'), '#4b4a32'),
    lib.withCoat(base('doublePolo', style), '#4b4a32'),
    { ...lib.withCoat(base('doublePolo', style), '#4b4a32'), poloOpen: 3 },
    { ...base('doublePolo', style), poloOpen: 3 },
    base('plaid', { ...style, plaidOpen: true }),
    lib.withJumper(base('plaid', { ...style, plaidOpen: true }), '#3b5a7a'),
    base('cardigan', style),
    { ...base('rugby', { ...style, dungarees: true, bottoms: 'jeans' }), jumper: '#3b5a7a' },
    { ...base('polo', { ...style, gilet: '#556b2f' }), overalls: '#2b3a55' },
    base('polo', { ...style, gilet: '#556b2f' }),
    base('shirtTie', { ...style, shirtOverPolo: true }),
    lib.withCoat(base('shirtTie', { ...style, shirtOverPolo: true }), '#4b4a32'),
  ];
}

/**
 * Layers on and off over dungarees (#1761): a top kept from her last fitting was tucked under them while they were still drawn in under a
 * jumper since taken off, so she ended unlike a fresh fitting; and each tuck and hide is kept by the shapes it was worked out from.
 */
export function dungareesLayers(base, lib) {
  const plaid = base('plaid', { plaidOpen: true, bottoms: 'jeans', dungarees: true, strapDown: true });
  const polo = base('polo', { bottoms: 'jeans', dungarees: true });
  const jumper = (o) => lib.withJumper(o, '#3b5a7a');
  const coat = (o) => lib.withCoat(o, '#4b4a32');
  return [plaid, jumper(plaid), plaid, coat(plaid), coat(jumper(plaid)), jumper(plaid), plaid, polo, jumper(polo), polo];
}

/**
 * A button over dungarees (#1834): they are laid over her top as it would be done up, so they are kept through its buttons. Her own polo,
 * under a plaid shirt, and the second polo over hers, its buttons the ones done and undone.
 */
export function buttonDay(base, kind) {
  const day = base(kind, { bottoms: 'jeans', dungarees: true, plaidOpen: false });
  return [0, 2, 3, 1, 0].map((poloOpen) => ({ ...day, poloOpen }));
}

/**
 * Amy fitted afresh in `steps[0]` and changed in the worker through each step to `steps[to]`, as the whole run does, and after each change
 * from `steps[from]` on exactly as `ref` fitted afresh in it. `each(outfit, i)` looks at her after each of those changes, before she is held
 * to the fresh fitting. The fitter, its swaps looked at.
 */
export async function changesInWorker({ amy, ref, lib, fitterFor }, steps, [from, to], each = () => {}) {
  lib.refitOutfit(amy.rig, steps[0], { fresh: true });
  const fitter = fitterFor(amy.rig);
  await fitter.adopt(steps[0]);
  for (let i = 1; i <= from; i++) await fitter.refit(steps[i]); // the run so far, held to a fresh fitting in an earlier part
  for (let i = from + 1; i <= to; i++) {
    await fitter.refit(steps[i]);
    each(steps[i], i);
    lib.refitOutfit(ref.rig, steps[i], { fresh: true });
    same(snapshot(amy.rig), snapshot(ref.rig), `${i}`);
  }
  return fitter;
}

/**
 * A day of changes on the page (#872): Amy changed through `steps[from]` to `steps[to]`, a hood up, and after each change exactly as she is
 * fitted afresh in it. Each change is made from a fresh fitting of the one before, so a part of the day starting at its own fresh fitting
 * makes the same changes as the whole day did.
 */
export function refitDaySuite([from, to]) {
  describe('refitOutfit keeps what did not change', () => {
    let amy;
    let lib;
    let base;
    beforeAll(async () => {
      [amy] = await buildAllGirls({ paint: true, only: 'amy' });
      const libs = await outfitLibs();
      lib = libs.lib;
      base = amyIn(libs);
    }, 60000);

    it(`leaves her exactly as a fresh fitting would, through a day of changes (steps ${from} to ${to})`, () => {
      const style = { ponytail: true, band: '#151515' };
      const steps = [
        base('doublePolo', style),
        lib.withJumper(base('doublePolo', style), '#3b5a7a'),
        lib.withCoat(lib.withJumper(base('doublePolo', style), '#3b5a7a'), '#4b4a32'),
        lib.withCoat(base('doublePolo', style), '#4b4a32'),
        { ...lib.withCoat(base('doublePolo', style), '#4b4a32'), poloOpen: 3 },
        { ...base('doublePolo', style), poloOpen: 3 },
        base('plaid', { ...style, plaidOpen: true }),
        lib.withJumper(base('plaid', { ...style, plaidOpen: true }), '#3b5a7a'),
        base('shirtTie', { ...style, shirtOverPolo: true }),
        lib.withCoat(base('shirtTie', { ...style, shirtOverPolo: true }), '#4b4a32'),
      ];
      amy.rig.hoodIsUp = true;
      lib.refitOutfit(amy.rig, steps[from], { fresh: true });
      for (let i = from + 1; i <= to; i++) {
        lib.refitOutfit(amy.rig, steps[i]);
        const kept = snapshot(amy.rig, { on: false });
        lib.refitOutfit(amy.rig, steps[i], { fresh: true });
        same(kept, snapshot(amy.rig, { on: false }), `${i}`);
      }
      amy.rig.hoodIsUp = false;
    }, 120000);
  });
}
