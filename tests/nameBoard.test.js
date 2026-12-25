import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT, NEIGHBOUR_PLAN } from '../src/world/layout.ts';
import { neighbourFarmShape } from '../src/world/neighbourFarm.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { YARD_KINDS, yardFootprints } from '../src/world/neighbourYard.ts';

// The neighbour's name board on her wall and her own letter box on the gatepost (#1481). Jamie at her gateway from the lane (#1200): "I can't see the
// sign for her farm behind the wall, it's hidden at eye level, probably needs to be on the wall, and it shouldn't be double-sided"; "Postbox is basic
// again, why would she have a public postbox on her wall?"

const S = neighbourFarmShape(LAYOUT);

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

/** Each `fillText` with the fill style it was drawn in. */
function lettering(calls) {
  let fill = null;
  const out = [];
  for (const c of calls) {
    if (c[0] === 'set' && c[1] === 'fillStyle') fill = c[2];
    if (c[0] === 'fillText') out.push({ text: c[1], fill });
  }
  return out;
}

/** The normals of a geometry's last group's triangles: the painted face's, which `facedWith` puts last. */
function lastGroupNormals(geo) {
  const g = geo.groups.at(-1);
  const p = geo.attributes.position;
  const out = [];
  for (let i = g.start; i < g.start + g.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, geo.index.array[i + k]));
    out.push(new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize());
  }
  return out;
}

const hex = (s) => (typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : null);
const pale = (s) => { const c = hex(s); return !!c && Math.min(...c) >= 0xc0; }; // white or cream
const red = (s) => { const c = hex(s); return !!c && c[0] > 0x80 && c[1] < 0x40 && c[2] < 0x40; };

/** A model stood at its spot, as `buildNeighbourFarm` stands it. */
function stood(model, spot) {
  model.position.set(spot.x, spot.y, spot.z);
  model.rotation.y = spot.yaw;
  model.updateMatrixWorld(true);
  return model;
}

describe('the neighbour\'s name board on her wall (#1481)', () => {
  it('is fixed flat to the wall\'s lane face beside the gateway, its painted face looking west to the lane, its middle about 1 m up', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildNameBoard, nameBoardSpot } = await import('../src/world/neighbourFarmProps.ts');
    const board = stood(buildNameBoard(seeded(3)), nameBoardSpot(S));
    const face = board.getObjectByName('nameBoardFace');
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(face.matrixWorld);
    expect(normal.x).toBeCloseTo(-1, 6); // west, to the lane
    const box = new THREE.Box3().setFromObject(board);
    const laneFace = S.gateway.x - S.yard.wall / 2;
    expect(box.max.x).toBeGreaterThan(laneFace); // its back a few millimetres into the stone, so no gap shows
    expect(box.max.x).toBeLessThan(laneFace + 0.01);
    expect(box.min.x).toBeGreaterThan(laneFace - 0.06); // flat to it
    const north = S.walls.find((w) => Math.abs(w.x - S.gateway.x) < 1e-6 && w.z < S.gateway.z);
    expect(box.min.z).toBeGreaterThan(north.z - north.hz);
    expect(box.max.z).toBeLessThan(S.gateway.minZ - 0.3 - 0.4 - 0.1); // clear of the north gatepost
    expect(box.max.z).toBeGreaterThan(S.gateway.minZ - 2); // beside the gateway
    expect((box.min.y + box.max.y) / 2).toBeCloseTo(1, 1);
    expect(box.max.y).toBeLessThan(S.yard.wallHeight); // under the wall's capping
  });

  it('is painted on its lane face only, her farm\'s name in cream capitals, the back plain timber against the stone', async () => {
    const calls = [];
    vi.stubGlobal('document', { createElement: () => recordingCanvas(calls) });
    const { buildNameBoard } = await import('../src/world/neighbourFarmProps.ts');
    const board = buildNameBoard(seeded(3));
    const words = lettering(calls);
    expect(words.some((w) => w.text === 'LOW HOLLINS' && pale(w.fill))).toBe(true); // what her yard's board has always said
    expect(words.every((w) => w.text === w.text.toUpperCase())).toBe(true);
    const face = board.getObjectByName('nameBoardFace');
    const painted = face.material[face.geometry.groups.at(-1).materialIndex]; // the +z face, to the lane, drawn last
    expect(painted.map).toBeTruthy();
    expect(lastGroupNormals(face.geometry).map((n) => n.z.toFixed(6))).toEqual(['1.000000', '1.000000']); // and drawn on the face to the lane, not the stone
    expect(face.material.filter((m) => m === painted)).toHaveLength(1);
    const back = board.getObjectByName('nameBoardBack');
    expect(back.material.map).toBeTruthy();
    expect(back.material.map).not.toBe(painted.map);
    expect(board.getObjectByName('nameBoardPost')).toBeUndefined();
  });

  it('has no posts and no place in her yard\'s kept-clear footprint', () => {
    expect(NEIGHBOUR_PLAN.furniture.filter((f) => f.kind === 'nameBoard')).toHaveLength(1);
    expect(YARD_KINDS.nameBoard.onWall).toBe(true);
    expect(yardFootprints(S.furniture).filter((f) => f.kind === 'nameBoard')).toEqual([]);
  });

  it('has no two faces fighting on one plane', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildNameBoard } = await import('../src/world/neighbourFarmProps.ts');
    const board = buildNameBoard(seeded(3));
    board.updateMatrixWorld(true);
    expect(coplanarOverlaps(board, { gap: 0.003, minArea: 2e-5, textured: true })).toEqual([]);
  });
});

describe('her own letter box on the gatepost (#1481)', () => {
  it('is a dark green steel box with a flap over its slot and POST in small white letters, nothing of the Royal Mail\'s', async () => {
    const calls = [];
    vi.stubGlobal('document', { createElement: () => recordingCanvas(calls) });
    const { letterBox } = await import('../src/world/kits/streetFurniture.ts');
    const box = letterBox(seeded(5));
    const words = lettering(calls);
    expect(words.filter((w) => /^(POST|LETTERS)$/.test(w.text) && pale(w.fill))).toHaveLength(1);
    expect(words.map((w) => w.text).join(' ')).not.toMatch(/GR|ER|ROYAL|MAIL|OFFICE/);
    const fills = calls.filter((c) => c[0] === 'set' && c[1] === 'fillStyle').map((c) => c[2]);
    expect(fills.filter(red)).toEqual([]);
    expect(box.getObjectByName('letterBoxBody').geometry.attributes.position.count).toBeGreaterThan(24 * 3); // the flap and the lid merged into the body
    const body = box.getObjectByName('letterBoxBody');
    expect(lastGroupNormals(body.geometry).map((n) => n.z.toFixed(6))).toEqual(['1.000000', '1.000000']); // the face texture on its front
    const size = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(0.25);
    expect(size.x).toBeLessThan(0.4);
    expect(size.y).toBeGreaterThan(0.28);
    expect(size.y).toBeLessThan(0.45);
  });

  it('is bolted to the south gatepost\'s lane face where the postbox was, its face to the lane', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { letterBoxSpot } = await import('../src/world/neighbourFarmProps.ts');
    const { letterBox } = await import('../src/world/kits/streetFurniture.ts');
    const box = stood(letterBox(seeded(5)), letterBoxSpot(S));
    const face = box.getObjectByName('letterBoxBody');
    expect(new THREE.Vector3(0, 0, 1).transformDirection(face.matrixWorld).x).toBeCloseTo(-1, 6);
    const b = new THREE.Box3().setFromObject(box);
    const pierFace = S.gateway.x - 0.4;
    expect(b.max.x).toBeGreaterThan(pierFace);
    expect(b.max.x).toBeLessThan(pierFace + 0.01);
    expect(b.min.z).toBeGreaterThan(S.gateway.maxZ + 0.3 - 0.4);
    expect(b.max.z).toBeLessThan(S.gateway.maxZ + 0.3 + 0.4);
  });

  it('has no two faces fighting on one plane', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { letterBox } = await import('../src/world/kits/streetFurniture.ts');
    const box = letterBox(seeded(5));
    box.updateMatrixWorld(true);
    expect(coplanarOverlaps(box, { gap: 0.003, minArea: 2e-5, textured: true })).toEqual([]);
  });
});

describe('her yard with the board and the box (#1481)', () => {
  // Every fixed box her farm makes and the next number her stream deals after it. On main: 88 boxes, colliderHash 79a62b1e, next 0.03149602. The
  // name board's two posts are gone with their two boxes (0.07 by 1.1 by 0.07 m half sizes, at yard (-45.4, 5.88) and (-45.4, 7.72)), re-recorded for
  // #1481; the board and the letter box add none and draw from streams of their own, and the postbox's face drew 720 numbers that are still taken.
  it('keeps every collider and every number her stream deals', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildNeighbourFarm } = await import('../src/world/neighbourFarmProps.ts');
    const c = headlessContext();
    const boxes = [];
    const random = seeded(41);
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    buildNeighbourFarm({ ...c, random, layout: LAYOUT, heights, fixedBox: (...a) => (boxes.push(a.map((v) => Number(v.toFixed(4)))), { setEnabled: () => {} }), gateParams: { swingSeconds: 1, blockBelow: 0.5, clearRadius: 3 } });
    let h = 2166136261;
    const s = JSON.stringify(boxes);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    expect({ boxes: boxes.length, colliders: (h >>> 0).toString(16), next: random().toFixed(8) }).toEqual({ boxes: 85, colliders: 'f451293', next: '0.03149602' }); // the pole light's collider gone with it (#1482)
  });
});
