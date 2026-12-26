import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';

// The windows of Nether Thornby and its lane read as glass (#1517). Jamie: "How do we make the windows look less basic and black? They're a bit terrible in
// all cases and should look a bit more like glass". The panes are counted in the village as `buildVillage` leaves it, merged, by the pages they are drawn
// from; the depth of the glass is measured in the pieces the kit makes, and the rooms and the dirt in what is painted.

const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
let kit;
let windows;
let M;
let panes; // every pane of the village and its approach: { room, at, normal, w, h, material }
let materials;

/** The panes in a merged mesh of glass: each is a box, 36 vertices, and its widest face is the one that looks out. */
function panesOf(mesh) {
  const { position, uv } = mesh.geometry.attributes;
  const out = [];
  const p = (i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
  for (let b = 0; b < position.count; b += 36) {
    let best = null;
    for (let f = 0; f < 6; f++) {
      const i = b + f * 6;
      const n = p(i + 1).sub(p(i)).cross(p(i + 2).sub(p(i)));
      const area = n.length();
      if (!best || area > best.area + 1e-6) best = { i, n: n.normalize(), area };
    }
    const corners = Array.from({ length: 6 }, (_, k) => p(best.i + k));
    const u = Array.from({ length: 6 }, (_, k) => uv.getX(best.i + k));
    const v = Array.from({ length: 6 }, (_, k) => uv.getY(best.i + k));
    const box = new THREE.Box3().setFromPoints(corners);
    out.push({ at: box.getCenter(new THREE.Vector3()), normal: best.n, corners, u, v, material: mesh.material });
  }
  return out;
}

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  kit = await import('../src/world/villageKit.ts');
  windows = await import('../src/world/villageWindows.ts').catch(() => null); // (main has none)
  const { makeVillageMaterials } = await import('../src/world/villageMaterials.ts');
  const { buildVillage } = await import('../src/world/villageProps.ts');
  M = makeVillageMaterials(() => 0.5, { doorColours: ['#7a1f2b'] });
  const scene = new THREE.Scene();
  buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
  scene.updateMatrixWorld(true);
  panes = [];
  const looks = JSON.stringify([M.glow.map?.uuid, M.glass.map?.uuid]);
  scene.traverse((o) => { if (o.isMesh && o.material.map && (windows ? looks.includes(o.material.map.uuid) : o.material.map === o.material.map && o.material.emissiveMap)) panes.push(...panesOf(o)); });
  materials = new Set(panes.map((q) => q.material));
});
afterAll(() => vi.unstubAllGlobals());

const roomOf = ({ u, v }) => {
  const mid = (l) => ((Math.min(...l) + Math.max(...l)) / 2) % 1;
  return Math.floor(mid(u) * windows.ROOMS.across) + Math.floor(mid(v) * windows.ROOMS.up) * windows.ROOMS.across;
};

describe('the village\'s windows read as glass (#1517)', () => {
  it('has every pane of the village and its lane in two materials, the lit and the unlit, off one page of rooms', () => {
    expect(panes.length).toBeGreaterThan(150);
    if (process.env.PANES) console.log(`${panes.length} panes`);
    expect(materials.size).toBe(2);
    for (const m of materials) {
      expect(m.map).toBe(windows.windowPages().rooms);
      expect(m.roughnessMap).toBe(windows.windowPages().sash);
    }
  });

  it('looks into one room at each pane, and never the same one from two windows side by side or one over the other', () => {
    const alike = [];
    for (const p of panes) {
      for (const [l, n] of [[p.u, windows.ROOMS.across], [p.v, windows.ROOMS.up]]) {
        expect(Math.floor(Math.min(...l) * n)).toBe(Math.floor(Math.max(...l) * n));
        expect((Math.max(...l) - Math.min(...l)) * n).toBeCloseTo(0.996, 3);
      }
      for (const q of panes) {
        const to = q.at.clone().sub(p.at);
        if (q === p || p.normal.dot(q.normal) < 0.99 || Math.abs(to.dot(p.normal)) > 1.5 || to.length() > 3.3) continue;
        if (roomOf(p) === roomOf(q)) alike.push(`${p.at.toArray().map((n) => n.toFixed(1))} and ${q.at.toArray().map((n) => n.toFixed(1))}: ${roomOf(p)}`);
      }
    }
    expect(alike).toEqual([]);
    // A pane carries its own width, so a wide one has more wall in it rather than a stretched lamp, and no nets are stretched across one.
    for (const p of panes) {
      const across = new THREE.Vector3(p.normal.z, 0, -p.normal.x);
      const wide = Math.max(...p.corners.map((c) => c.dot(across))) - Math.min(...p.corners.map((c) => c.dot(across)));
      expect(Math.abs(Math.floor(p.u[0]) / 10 - wide)).toBeLessThan(0.051);
      if (wide > 1.3) expect([1, 3, 5]).not.toContain(roomOf(p));
    }
    expect(new Set(panes.map((p) => Math.floor(p.v[0])))).toEqual(new Set([0, 1, 2]));
    expect(new Set(panes.map(roomOf)).size).toBe(windows.ROOM_COUNT);
  });

  it('paints no flat black room: each has light and dark in it, and none is another\'s picture', () => {
    const { ROOMS, ROOM_COUNT, paintRooms } = windows;
    const w = ROOMS.across * 64;
    const h = ROOMS.up * 80;
    const data = new Uint8ClampedArray(w * h * 4);
    paintRooms(data, w, h);
    const rooms = Array.from({ length: ROOM_COUNT }, (_, r) => {
      const out = [];
      for (let y = 0; y < 80; y++) for (let x = 0; x < 64; x++) {
        const i = ((ROOMS.up - 1 - Math.floor(r / ROOMS.across)) * 80 + y) * w + (r % ROOMS.across) * 64 + x;
        out.push((data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3);
      }
      return out;
    });
    const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
    for (const [r, l] of rooms.entries()) {
      expect(mean(l), `room ${r}`).toBeGreaterThan(50);
      expect(Math.sqrt(mean(l.map((v) => (v - mean(l)) ** 2))), `room ${r}`).toBeGreaterThan(14);
      for (const [q, k] of rooms.entries()) if (q > r) expect(mean(l.map((v, i) => Math.abs(v - k[i]))), `rooms ${r} and ${q}`).toBeGreaterThan(14);
    }
  });

  it('keeps every lamp, plant and jug off the bare middle of the far wall, which a wide pane draws out and a bay\'s side pane is filled with', () => {
    const { ROOMS, ROOM_COUNT, paintRooms } = windows;
    const w = ROOMS.across * ROOMS.w;
    const data = new Uint8ClampedArray(w * ROOMS.up * ROOMS.h * 4);
    paintRooms(data, w, ROOMS.up * ROOMS.h);
    for (let r = 0; r < ROOM_COUNT; r++) {
      if ([1, 3, 5].includes(r)) continue; // never in a wide pane or a bay
      const x = (r % ROOMS.across) * ROOMS.w + ROOMS.w / 2;
      for (let y = ROOMS.h * 0.45; y < ROOMS.h * 0.9; y++) { // from the picture rail to the sill
        const i = ((ROOMS.up - 1 - Math.floor(r / ROOMS.across)) * ROOMS.h + Math.floor(y)) * w + x;
        expect(Math.max(...data.slice(i * 4, i * 4 + 3)), `room ${r}, ${Math.floor(y)} px down`).toBeLessThan(125);
      }
    }
  });

  it('sets the glass back behind the frame\'s faces in a window, a bay and a dormer, and in front of the wall', () => {
    const made = (build) => {
      const group = new THREE.Group();
      const m = { ...M, wall: M.brick, roof: M.clay, ridgeCap: M.clay };
      build(new kit.Frame({ group, x: 0, z: 0, yaw: 0, y0: 0, fixedBox: () => {} }), m);
      group.updateMatrixWorld(true);
      const box = (o) => new THREE.Box3().setFromObject(o);
      const all = [];
      group.traverse((o) => { if (o.isMesh) all.push(o); });
      return { glass: all.filter((o) => o.material === M.glow).map(box), paint: all.filter((o) => o.material === M.paint).map(box) };
    };
    const front = (list) => Math.max(...list.map((b) => b.max.z));
    const back = (list) => Math.min(...list.map((b) => b.max.z));
    const window = made((f, m) => kit.windowAt(f, m, { x: 0, y: 2, wallZ: 3 }));
    expect(back(window.paint) - front(window.glass)).toBeGreaterThan(0.055);
    expect(front(window.glass) - 3).toBeGreaterThan(0.01);
    const behind = made((f, m) => kit.windowAt(f, m, { x: 0, y: 2, wallZ: -3, face: -1 }));
    expect(Math.min(...behind.glass.map((b) => b.min.z)) - Math.max(...behind.paint.map((b) => b.min.z))).toBeGreaterThan(0.055);
    const bay = made((f, m) => kit.bayWindow(f, m, { x: 0, wallZ: 3 }));
    expect(bay.glass).toHaveLength(3);
    expect(front(bay.paint) - front(bay.glass)).toBeGreaterThan(0.035);
    const b = { halfZ: 3, ridge: 7.2 };
    const dormer = made((f, m) => kit.dormer(f, m, { x: 0, b, roofInfo: { over: 3.4, drop: 2.5 }, roofMat: M.clay }));
    expect(front(dormer.paint) - front(dormer.glass)).toBeGreaterThan(0.04);
    expect(front(dormer.glass) - (3 * 0.7 + 0.04)).toBeGreaterThan(0.005);
  });

  it('has smooth, shining glass between painted bars, a shadow line under each and dirt in the corners', () => {
    const w = 256;
    const h = 320;
    const data = new Uint8ClampedArray(w * h * 4);
    windows.paintSash(data, w, h);
    const at = (x, y) => data.slice((Math.floor(y * h) * w + Math.floor(x * w)) * 4).slice(0, 3); // y down from the head
    const middle = at(0.25, 0.5);
    expect(middle[0]).toBe(0);
    expect(middle[1]).toBeLessThan(5);
    expect(middle[2]).toBeGreaterThan(240);
    for (const y of [0.004, 1 / 3, 2 / 3, 0.995]) expect(at(0.25, y)[0], `rail at ${y}`).toBeGreaterThan(190);
    for (const x of [0.01, 0.5, 0.99]) expect(at(x, 0.5)[0], `upright at ${x}`).toBeGreaterThan(190);
    for (const y of [5 / 160, 1 / 3 + 2.5 / 160, 2 / 3 + 2.5 / 160]) expect(at(0.25, y + 0.004)[2], `under the rail at ${y}`).toBeLessThan(150);
    const corner = at(0.5 - 2.5 / 128 - 0.02, 1 / 3 - 2.5 / 160 - 0.02);
    expect(corner[1]).toBeGreaterThan(40);
  });

  it('patches three\'s own shader at every place it means to, the snow\'s after it', () => {
    for (const m of [M.glow, M.glass]) {
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(shader, null);
      for (const part of ['PANE_SHINE', 'paneCell + seen', 'roughness * mix', 'tilt.x', 'specularColor = material.specularColorBlended = mix', 'vec3 walls = iblIrradiance']) expect(shader.fragmentShader).toContain(part);
      expect(shader.fragmentShader).toContain('#include <normal_fragment_maps>');
      expect(m.metalness).toBe(0);
    }
    expect(THREE.ShaderChunk.lights_physical_fragment).toContain('material.specularColorBlended');
    expect(THREE.ShaderChunk.common).toContain('vec3 transformNormalByInverseViewMatrix(');
  });

  it('lights its windows after dark as it did: the whole lit sash over each pane, as bright', () => {
    const map = M.glow.emissiveMap;
    map.updateMatrix();
    for (const p of panes) {
      const at = p.u.map((u, i) => new THREE.Vector2(u, p.v[i]).applyMatrix3(map.matrix)).map((q) => [q.x % 1, q.y % 1]);
      for (const k of [0, 1]) {
        expect(Math.min(...at.map((q) => q[k]))).toBeLessThan(0.005);
        expect(Math.max(...at.map((q) => q[k]))).toBeGreaterThan(0.995);
      }
    }
    expect([map.wrapS, map.wrapT]).toEqual([THREE.RepeatWrapping, THREE.RepeatWrapping]);
    M.setNight(0);
    expect(M.glow.emissiveIntensity).toBe(0);
    M.setNight(1);
    expect(M.glow.emissiveIntensity).toBeCloseTo(0.9);
    expect(M.glow.emissive.getHex()).toBe(0xffffff);
    expect(M.glass.emissive.getHex()).toBe(0);
    M.setNight(0);
  });
});
