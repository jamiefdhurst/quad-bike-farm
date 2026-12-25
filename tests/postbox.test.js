import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The postbox at the drive's end is a boxy lamp box on its post, textured, its door's seam round the collection plate and never through it (#1473,
// Jamie at the drive's mouth: "The postbox is weird and doesn't look right, it has a black line through the text and it should be more boxy, with a
// better texture"). Its face is `postboxTexture`'s lamp kind, moved into the Village textures kit as the second postbox; the neighbour's wall box draws
// exactly what it drew before. The lane fittings' drawn hash in laneVillageMoorStill.test.js was re-recorded for it, its colliders and colliderHash
// exactly main's (Jamie, 24 December 2026, "OK sure": a pinned drawn hash may be re-recorded when the issue rebuilds that builder's pieces).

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

async function postboxTextureFn() {
  const kit = await import('../src/world/villageTextures.ts');
  const old = await import('../src/world/neighbourTextures.ts');
  return kit.postboxTexture ?? old.postboxTexture;
}

async function lampBox() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildPostbox } = await import('../src/world/roadFurniture.ts');
  const box = buildPostbox(seeded(99));
  box.updateMatrixWorld(true);
  return box;
}

describe('the postbox at the drive\'s end (#1473)', () => {
  it('draws the neighbour\'s wall box exactly as main drew it, from the Village textures kit', async () => {
    const calls = [];
    vi.stubGlobal('document', { createElement: () => recordingCanvas(calls) });
    const postboxTexture = await postboxTextureFn();
    postboxTexture(seeded(7));
    expect(hash(said(calls))).toBe('9adbb023'); // main's, recorded before the move
    const kit = await import('../src/world/villageTextures.ts');
    expect(kit.KIT.pieces.map((p) => p.name)).toContain('postboxTexture');
    expect('postboxTexture' in (await import('../src/world/neighbourTextures.ts'))).toBe(false);
  });

  it('is a squarish lamp box about 0.3 m wide, 0.45 m tall and 0.25 m deep, not a cylinder', async () => {
    const box = await lampBox();
    const body = box.getObjectByName('lampBody');
    expect(body).toBeTruthy();
    const size = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(0.28);
    expect(size.x).toBeLessThan(0.34);
    expect(size.y).toBeGreaterThan(0.42);
    expect(size.y).toBeLessThan(0.5);
    expect(size.z).toBeGreaterThan(0.22);
    expect(size.z).toBeLessThan(0.3); // the box 0.25 m, its hood and the slot's hood a little over
    box.traverse((o) => o.isMesh && expect(o.geometry.type).not.toMatch(/Sphere/));
  });

  it('is textured all over: every surface has a map, the face its own lamp box face', async () => {
    const box = await lampBox();
    const plain = [];
    box.traverse((o) => o.isMesh && !(o.material.map || o.material.vertexColors) && plain.push(o.name));
    expect(plain).toEqual([]);
    expect(box.getObjectByName('lampFace')?.material.map).toBeTruthy();
  });

  it('runs the door\'s seam round the collection plate, never across it', async () => {
    const { POSTBOX_LAMP } = await import('../src/world/villageTextures.ts');
    const { plate, door } = POSTBOX_LAMP;
    expect(door.x0).toBeLessThan(plate.x0);
    expect(door.x1).toBeGreaterThan(plate.x1);
    expect(door.y0).toBeLessThan(plate.y0);
    expect(door.y1).toBeGreaterThan(plate.y1);
    // Nothing stands in front of the plate: no part but the face and its rust runs lies over the plate's patch of the face.
    const box = await lampBox();
    const face = new THREE.Box3().setFromObject(box.getObjectByName('lampFace'));
    const at = (u, v) => [face.min.x + u * (face.max.x - face.min.x), face.max.y - v * (face.max.y - face.min.y)];
    const [px0, py1] = at(plate.x0, plate.y0);
    const [px1, py0] = at(plate.x1, plate.y1);
    const over = [];
    const tri = new THREE.Triangle();
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    box.traverse((o) => {
      if (!o.isMesh || o.name === 'lampFace' || o.name === 'streak') return;
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, i + k).applyMatrix4(o.matrixWorld);
        if (Math.min(v[0].z, v[1].z, v[2].z) < face.max.z - 0.001) continue; // behind the face or in it
        tri.set(...v);
        const b = new THREE.Box3().setFromPoints(v);
        if (b.min.x < px1 && b.max.x > px0 && b.min.y < py1 && b.max.y > py0) over.push(`${o.name} at ${b.getCenter(new THREE.Vector3()).toArray().map((n) => n.toFixed(3))}`);
      }
    });
    expect(over).toEqual([]);
  });

  it('has no two faces fighting', async () => {
    const box = await lampBox();
    box.remove(box.getObjectByName('grass')); // the grass's blades are the nature kit's tussocks, crossing as grass does
    const fights = coplanarOverlaps(box, { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(3))}`)).toEqual([]);
  });

  it('draws from the lane\'s stream only the post\'s grain, as main did, so the bin stand after it is dealt the same', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildPostbox } = await import('../src/world/roadFurniture.ts');
    const { timberTexture } = await import('../src/world/kits/timber.ts');
    let n = 0;
    const counted = () => (n++, 0.5);
    timberTexture(counted, 'bare', [112, 96, 74]);
    const grain = n;
    n = 0;
    buildPostbox(counted);
    expect(n).toBe(grain);
  });
});
