import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The bin stand at the drive's end is a farm's own (#1474, Jamie at the drive's mouth: "The bin store is so basic it's not worth me spending any
// more time commenting on it"): a weathered timber deck on sleepers, moulded wheelie bins and a recycling box with a net and a brick, long grass
// round it. The wheelie bin is the Street furniture kit's, which took the neighbour's ribbed bin side (`binTexture`) as the second set of bins; the
// neighbour's bins draw exactly what they drew before. The lane fittings' drawn hash in laneVillageMoorStill.test.js was re-recorded for it, its
// colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned drawn hash may be re-recorded when the issue rebuilds that
// builder's pieces).

/** A canvas that writes down every call and every setting made on it. */
function recordingCanvas(calls) {
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : (...args) => (calls.push([k, ...args]), { addColorStop: (...a) => calls.push(['stop', ...a]) })),
    set: (t, k, v) => (calls.push(['set', k, v]), (t[k] = v), true),
  });
  return { width: 0, height: 0, style: {}, getContext: () => ctx };
}

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const said = (calls) => JSON.stringify(calls, (_k, v) => (typeof v === 'number' ? Number(v.toFixed(4)) : v));

async function binTextureFn() {
  const kit = await import('../src/world/kits/streetFurniture.ts').catch(() => ({}));
  const old = await import('../src/world/neighbourTextures.ts');
  return kit.binTexture ?? old.binTexture;
}

async function stand() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildBinStand } = await import('../src/world/roadFurniture.ts');
  const g = buildBinStand(seeded(99));
  g.updateMatrixWorld(true);
  return g;
}

describe('the bin stand at the drive\'s end (#1474)', () => {
  it('draws the neighbour\'s bins\' ribbed side exactly as main drew it, from the Street furniture kit', async () => {
    const calls = [];
    vi.stubGlobal('document', { createElement: () => recordingCanvas(calls) });
    const binTexture = await binTextureFn();
    binTexture(seeded(7));
    expect(hash(said(calls))).toBe('be8426a2'); // main's, recorded before the move
    const kit = await import('../src/world/kits/streetFurniture.ts');
    expect(kit.KIT.pieces.map((p) => p.name)).toEqual(expect.arrayContaining(['wheelieBin', 'binTexture']));
    expect('binTexture' in (await import('../src/world/neighbourTextures.ts'))).toBe(false);
  });

  it('is drawn in at most three draw calls: its timber, its bins and its grass', async () => {
    const meshes = [];
    (await stand()).traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes.length).toBeLessThanOrEqual(3);
    expect(meshes.map((m) => m.name).sort()).toEqual(['bins', 'grass', 'timber']);
  });

  it('has two wheelie bins on wheels and a recycling box on a deck of boards on sleepers, inside its collider', async () => {
    const g = await stand();
    const box = new THREE.Box3().setFromObject(g.getObjectByName('timber'));
    const bins = new THREE.Box3().setFromObject(g.getObjectByName('bins'));
    expect(box.min.y).toBeLessThan(0); // the sleepers and the back's posts are set in the ground
    expect(bins.min.y).toBeGreaterThan(0.08); // the bins stand on the deck, not in the ground
    expect(bins.max.y).toBeGreaterThan(1.05); // a wheelie bin is about 1.07 m tall
    for (const b of [box, bins]) { // the stand's collider is 0.8 deep (+z), 1.8 wide (x) and 1 m tall
      expect(Math.max(-b.min.x, b.max.x)).toBeLessThanOrEqual(0.92);
      expect(Math.max(-b.min.z, b.max.z)).toBeLessThanOrEqual(0.5);
    }
  });

  it('has no two faces fighting', async () => {
    const g = await stand();
    g.remove(g.getObjectByName('grass')); // the grass's blades are the nature kit's tussocks, crossing as grass does
    const fights = coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
  });

  it('draws from the lane\'s stream only the deck\'s grain, as main did, so what the lane deals after it is the same', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildBinStand } = await import('../src/world/roadFurniture.ts');
    const { timberTexture } = await import('../src/world/kits/timber.ts');
    let n = 0;
    const counted = () => (n++, 0.5);
    timberTexture(counted, 'bare', [118, 100, 78]);
    const grain = n;
    n = 0;
    buildBinStand(counted);
    expect(n).toBe(grain);
  });
});
