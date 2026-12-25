import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { measureSignBoard } from './helpers/signBoard.js';

// The cattle grid's warning sign is the standard British triangle alone, point up, with no "CATTLE GRID" plate under it and no grey board round it
// (#1472, Jamie at the drive's grid: "The cattle grid sign should just be the triangle, not the text, like a standard British sign"). The Moor's grids
// stand this sign; the drive's is checked in drive.test.js. The Moor's drawn hash in laneVillageMoorStill.test.js was re-recorded for it, its
// colliders and colliderHash exactly main's (Jamie, 24 December 2026, "OK sure": a pinned drawn hash may be re-recorded when the issue rebuilds that
// builder's pieces).

/** A canvas that writes down what is drawn on it. */
function recordingCanvas(calls) {
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : (...args) => (calls.push([k, ...args]), { addColorStop() {} })),
    set: (t, k, v) => ((t[k] = v), true),
  });
  const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx };
  calls.canvas = canvas;
  return canvas;
}

describe('the cattle grid sign (#1472)', () => {
  it('draws the triangle alone: no lettering, and the texture the triangle\'s own shape with no room for a plate under it', async () => {
    const calls = [];
    vi.stubGlobal('document', { createElement: () => recordingCanvas(calls) });
    const { cattleGridSignTexture } = await import('../src/world/villageTextures.ts');
    cattleGridSignTexture();
    expect(calls.filter(([k]) => k === 'fillText' || k === 'strokeText')).toEqual([]);
    const { width, height } = calls.canvas;
    expect(height / width).toBeCloseTo(Math.sqrt(3) / 2, 1); // a 750 mm triangle's height over its side
  });

  it('stands the Moor\'s sign as a three-sided board, point up, about 750 mm a side, with nothing hanging under it', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildCattleGridSign } = await import('../src/world/roadSigns.ts');
    const { paletteMaterial } = await import('../src/world/kits/palette.ts');
    const sign = buildCattleGridSign();
    const { board, outside, fill, below } = measureSignBoard(sign);
    expect(board).not.toBeNull();
    expect(outside).toBe(0);
    expect(fill).toBeGreaterThan(0.95);
    expect(below).toEqual([]);
    expect(board.material).toContain(paletteMaterial('galvanised')); // the back and edge plain galvanised
    const clips = [];
    sign.traverse((o) => o.name === 'signClip' && clips.push(o));
    expect(clips.length).toBeGreaterThan(0);
    const fights = coplanarOverlaps(sign, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
  });

  it('keeps the sign\'s post where it stood on main, its foot on the ground and its top at 1.92 m', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildCattleGridSign } = await import('../src/world/roadSigns.ts');
    const sign = buildCattleGridSign();
    sign.updateMatrixWorld(true);
    const post = new THREE.Box3().setFromObject(sign.getObjectByName('signPost'));
    const middle = post.getCenter(new THREE.Vector3());
    expect(middle.x).toBeCloseTo(0, 3);
    expect(middle.z).toBeCloseTo(-0.03, 3); // where buildSignPost stood it
    expect(post.min.y).toBeLessThan(0);
    expect(post.max.y).toBeCloseTo(1.92, 2);
  });
});
