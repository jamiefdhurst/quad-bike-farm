import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The bin stand at the drive's end is a farm's own (#1474, Jamie at the drive's mouth: "The bin store is so basic it's not worth me spending any
// more time commenting on it"): a weathered timber deck on sleepers, moulded wheelie bins and a recycling box with a net and a brick, long grass
// round it. The wheelie bin is the Street furniture kit's, which took the neighbour's ribbed bin side (`binTexture`) as the second set of bins, and
// the neighbour's bins are the kit's wheelie bin too, where hers stood. The lane fittings' drawn hash in laneVillageMoorStill.test.js was re-recorded for it, its
// colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned drawn hash may be re-recorded when the issue rebuilds that
// builder's pieces). The recheck's fixes built the neighbour's bins from the kit's wheelie bin as well, so the farmhouse's drawing changed with them
// (the same "OK sure"), its colliders and its stream exactly main's.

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

/** Her farmhouse as the bench builds it, its fixed boxes and the next number its stream deals after it. */
async function farmhouse() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildFarmhouse } = await import('../src/world/neighbourFarmProps.ts');
  const { neighbourFarmShape } = await import('../src/world/neighbourFarm.ts');
  const { LAYOUT } = await import('../src/world/layout.ts');
  const boxes = [];
  const random = seeded(31);
  const { group } = buildFarmhouse(neighbourFarmShape(LAYOUT), 0, { fixedBox: (...a) => boxes.push(a), random });
  group.updateMatrixWorld(true);
  return { group, boxes, colliders: hash(said(boxes)), next: random().toFixed(8) };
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

  // Her bins were rebuilt from the kit's moulded wheelie bin by the recheck's fix (#1474): what her farmhouse draws changed with them (Jamie, 24
  // December 2026, "OK sure": a builder's drawn hash may be re-recorded when the issue rebuilds its pieces), its colliders and its stream main's.
  it('stands the neighbour\'s bins as the kit\'s wheelie bins where main stood hers: every collider and every number dealt after them main\'s', async () => {
    const { group, boxes, colliders, next } = await farmhouse();
    expect({ boxes: boxes.length, colliders, next }).toEqual({ boxes: 20, colliders: 'd13a625e', next: '0.61234579' }); // main's, recorded before the change
    const { wheelieBinMaterial } = await import('../src/world/kits/streetFurniture.ts');
    const bins = [];
    group.traverse((o) => o.isMesh && o.material === wheelieBinMaterial() && bins.push(o));
    expect(bins.length).toBe(1); // both bins, one draw call
    expect(bins[0].geometry.getAttribute('color')).toBeTruthy();
    const binBoxes = boxes.filter((b) => b[3] === 0.34 && b[4] === 0.52 && b[5] === 0.4); // her bins' colliders, main's
    expect(binBoxes.length).toBe(2);
    const drawn = new THREE.Box3().setFromObject(bins[0]);
    const xs = binBoxes.map((b) => b[0]);
    expect(drawn.min.x).toBeGreaterThan(Math.min(...xs) - 0.36);
    expect(drawn.max.x).toBeLessThan(Math.max(...xs) + 0.36);
    expect(drawn.min.z).toBeGreaterThan(binBoxes[0][2] - 0.42);
    expect(drawn.max.z).toBeLessThan(binBoxes[0][2] + 0.42);
    expect(drawn.max.y).toBeGreaterThan(1.0); // a wheelie bin, lid and all
  });

  it('weathers its timber grey, each board its own shade, in the timber kit\'s material: no green in it (the moss is the strips in the grass\'s mesh)', async () => {
    const timber = (await stand()).getObjectByName('timber');
    expect(timber.material.name).toBe('timber shaded');
    const c = timber.geometry.getAttribute('color');
    let green = 0;
    for (let i = 0; i < c.count; i++) green = Math.max(green, c.getY(i) - Math.max(c.getX(i), c.getZ(i)));
    expect(green).toBeLessThan(0.02);
  });

  it('paints its bins\' number on the handle side, the neighbour\'s different from the stand\'s', async () => {
    const { wheelieBin } = await import('../src/world/kits/streetFurniture.ts');
    const strokes = (number) => wheelieBin({ body: '#3d7f45', lid: '#25552c', number }).getAttribute('position').array.join(',');
    expect(strokes('14')).toBe(strokes(undefined)); // the stand's, as it was
    expect(strokes('17')).not.toBe(strokes('14'));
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

  it('stands it and the postbox clear of the drive\'s bellmouth tarmac, its worn patch in front on the grass (Jamie, 25 December 2026, "Yes")', async () => {
    const { LAYOUT } = await import('../src/world/layout.ts');
    const { roadNetwork } = await import('../src/world/roads.ts');
    const { BIN_STAND_PATCH: P } = await import('../src/world/laneFittingsProps.ts');
    const net = roadNetwork(LAYOUT);
    const F = LAYOUT.laneFittings;
    // Every 2 cm cell of a footprint, measured with the road network's own surface: none may be tarmac.
    const onTarmac = (cx, cz, inside, [x0, x1, z0, z1]) => {
      const cells = [];
      for (let x = x0; x <= x1 + 1e-9; x += 0.02) for (let z = z0; z <= z1 + 1e-9; z += 0.02) {
        const s = inside(x, z) && net.surfaceAt(cx + x, cz + z);
        if (s && s.surface === 'tarmac' && s.t > 0) cells.push([+(cx + x).toFixed(2), +(cz + z).toFixed(2)]);
      }
      return cells;
    };
    const all = () => true;
    expect(onTarmac(F.postbox.x, F.postbox.z, all, [-0.25, 0.25, -0.25, 0.25]), 'the postbox').toEqual([]);
    expect(onTarmac(F.binStand.x, F.binStand.z, all, [-0.5, 0.43, -0.91, 0.91]), 'the bin stand').toEqual([]);
    const ellipse = (x, z) => (x / P.rx) ** 2 + (z / P.rz) ** 2 <= 1;
    expect(onTarmac(F.binStand.x + P.dx, F.binStand.z + P.dz, ellipse, [-P.rx, P.rx, -P.rz, P.rz]), 'the worn patch').toEqual([]);
    expect(P.dx - P.rx, 'the patch starts at the stand\'s front').toBeLessThanOrEqual(0.43);
  });

  it('has no two faces fighting', async () => {
    const g = await stand();
    g.remove(g.getObjectByName('grass')); // the grass's blades are the nature kit's tussocks, crossing as grass does, and the moss's lumpy strips in its mesh lie over the wood a centimetre thick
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
