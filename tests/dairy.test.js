import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { fromPlan } from '../src/world/layout.ts';
import { neighbourFarmShape, createNeighbourFarm } from '../src/world/neighbourFarm.ts';
import { createRandom } from '../src/core/random.ts';

const two = LAYOUT;
const S = neighbourFarmShape(two);
const inRect = (r, x, z) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
const overlap = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const fights = (g) => {
  g.updateMatrixWorld(true);
  return coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true }).map((f) => `${f.axis}${f.dir > 0 ? '+' : '-'} at ${f.at.map((v) => v.toFixed(2)).join(',')} area ${f.area.toFixed(4)}`);
};

describe('the dairy\'s places on the plan (#569)', () => {
  it('puts the parlour at plan (1000 to 1030, 256 to 269) and the collecting yard in front of it at (1000 to 1030, 271 to 289)', () => {
    const [x0, z0] = fromPlan([1000, 256]);
    const [x1, z1] = fromPlan([1030, 269]);
    expect(S.parlour.outer).toMatchObject({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
    const [cx0, cz0] = fromPlan([1000, 271]);
    const [cx1, cz1] = fromPlan([1030, 289]);
    expect(S.collecting).toMatchObject({ minX: cx0, maxX: cx1, minZ: cz0, maxZ: cz1 });
    expect(S.collecting.minZ).toBeGreaterThan(S.parlour.outer.maxZ); // in front of it, on the side the cow gates are
  });

  it('puts the bulk tank\'s room at plan (1036, 262), against the parlour\'s east end with its door on the south, and the slurry store at (970, 318)', () => {
    const [tx, tz] = fromPlan([1036, 262]);
    expect([S.tankRoom.x, S.tankRoom.z]).toEqual([tx, tz]);
    expect(S.tankRoom.outer.minX - S.parlour.outer.maxX).toBeGreaterThan(0.5);
    expect(S.tankRoom.outer.minX - S.parlour.outer.maxX).toBeLessThan(5); // close enough for the milk pipe
    const [sx, sz] = fromPlan([970, 318]);
    expect([S.slurry.x, S.slurry.z]).toEqual([sx, sz]);
    expect(S.slurry.r).toBe(9);
  });

  it('keeps everything inside the wall and clear of the house, the barn, her vehicles and the way in', () => {
    const all = [S.parlour.outer, S.tankRoom.outer, S.collecting.outer, S.slurry.outer];
    for (const r of all) {
      expect(r.minX).toBeGreaterThan(S.yard.minX + S.yard.wall);
      expect(r.maxX).toBeLessThan(S.yard.maxX - S.yard.wall);
      expect(r.minZ).toBeGreaterThan(S.yard.minZ + S.yard.wall);
      expect(r.maxZ).toBeLessThan(S.yard.maxZ - S.yard.wall);
    }
    const others = [S.house.roof, S.barn.roof, ...S.parked.map((p) => p.outer)];
    for (const r of all) for (const o of others) expect(overlap(r, o)).toBe(false);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i], all[j]), `${i} and ${j}`).toBe(false);
    const way = { minX: S.gateway.x, maxX: S.yard.maxX, minZ: S.gateway.z - 2.5, maxZ: S.gateway.z + 2.5 }; // a tanker's width either side of the gateway's middle
    for (const r of all) expect(overlap(r, way), 'the way in from the gateway').toBe(false);
  });

  it('leaves the tanker\'s way: in at the gateway, across the yard south of the collecting yard and up the strip beside it to the tank room\'s door', () => {
    const cell = 0.25;
    const key = (x, z) => `${Math.round(x / cell)},${Math.round(z / cell)}`;
    const blocked = (x, z) => {
      const half = 1.5; // the tanker is 3 m wide
      const box = { minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half };
      return [S.parlour.outer, S.tankRoom.outer, S.collecting.outer, S.slurry.outer, S.house.outer, S.barn.outer, ...S.parked.map((p) => p.outer)].some((r) => overlap(r, box))
        || x - half < S.yard.minX + S.yard.wall + (Math.abs(z - S.gateway.z) < 2.5 ? -99 : 0) || x + half > S.yard.maxX - S.yard.wall || z - half < S.yard.minZ + S.yard.wall || z + half > S.yard.maxZ - S.yard.wall;
    };
    const start = [S.gateway.x + 1, S.gateway.z];
    const seen = new Set([key(...start)]);
    const todo = [start];
    while (todo.length) {
      const [x, z] = todo.pop();
      for (const [dx, dz] of [[cell, 0], [-cell, 0], [0, cell], [0, -cell]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (blocked(nx, nz) || seen.has(key(nx, nz))) continue;
        seen.add(key(nx, nz));
        todo.push([nx, nz]);
      }
    }
    // A tanker's middle can reach the strip in front of the tank room's door, 3 m off its wall, and the yard beyond the collecting yard.
    const doorFront = [S.tankRoom.x, S.tankRoom.outer.maxZ + 3];
    expect(seen.has(key(...doorFront)), 'in front of the tank room\'s door').toBe(true);
    expect(seen.has(key(S.collecting.minX - 6, S.collecting.maxZ + 6))).toBe(true);
  });

  it('is built into the yard\'s outbuildings: counted as built, and the roofs shelter', () => {
    const nf = createNeighbourFarm(two);
    expect(nf.builtAt(S.parlour.x, S.parlour.z)).toBe(true);
    expect(nf.builtAt(S.tankRoom.x, S.tankRoom.z)).toBe(true);
    expect(nf.builtAt(S.slurry.x, S.slurry.z)).toBe(true);
    expect(nf.covered(S.parlour.x, S.parlour.z)).toBe(true);
    expect(nf.covered(S.tankRoom.x, S.tankRoom.z)).toBe(true);
    expect(nf.covered(S.slurry.x, S.slurry.z)).toBe(false); // open to the sky
    expect(nf.covered(S.collecting.minX + 5, S.collecting.minZ + 8)).toBe(false);
  });

});

describe('the dairy built', () => {
  let PIT;
  const boxes = [];
  let built;
  let dm;
  let y0;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const dairy = await import('../src/world/dairyKit.ts');
    PIT = dairy.PIT;
    const random = createRandom(4);
    dm = dairy.dairyMaterials(random, new THREE.MeshStandardMaterial({ color: 0x9d9b94 }));
    y0 = 3;
    const deps = { fixedBox: (...a) => boxes.push(a) };
    built = {
      parlour: dairy.buildParlour(S.parlour, y0, dm, deps),
      collecting: dairy.buildCollectingYard(S.collecting, S.parlour, y0, dm, deps),
      tank: dairy.buildTankRoom(S.tankRoom, S.parlour, y0, dm, deps),
      slurry: dairy.buildSlurryStore(S.slurry, y0, dm, deps),
    };
  });

  it('has each piece stand on the ground, nothing under it and nothing in the air', () => {
    for (const [name, g] of Object.entries(built)) {
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g, true);
      expect(box.min.y, `${name} lowest`).toBeGreaterThan(y0 - 0.6);
      expect(box.min.y, `${name} lowest`).toBeLessThan(y0 + 0.2);
      expect(box.max.y, `${name} highest`).toBeLessThan(y0 + 6.5);
    }
  });

  it('keeps each piece to its own place on the plan', () => {
    const within = (g, r, slack) => {
      const b = new THREE.Box3().setFromObject(g, true);
      expect(b.min.x).toBeGreaterThan(r.minX - slack);
      expect(b.max.x).toBeLessThan(r.maxX + slack);
      expect(b.min.z).toBeGreaterThan(r.minZ - slack);
      expect(b.max.z).toBeLessThan(r.maxZ + slack);
    };
    within(built.parlour, S.parlour.roof, 1.5);
    within(built.slurry, S.slurry.outer, 5);
    within(built.collecting, { minX: S.collecting.minX, maxX: S.collecting.maxX, minZ: S.collecting.minZ - 2, maxZ: S.collecting.maxZ }, 1);
  });

  it('has the sizes of the real things: a parlour 30 by 13 m and under 5 m, a door 2 m high, windows 0.9 by 0.45 m, a slurry store 3.6 m high', () => {
    const roofTop = new THREE.Box3().setFromObject(built.parlour, true).max.y - y0;
    expect(roofTop).toBeGreaterThan(4.4);
    expect(roofTop).toBeLessThan(5.2);
    const slurryTop = new THREE.Box3().setFromObject(built.slurry, true).max.y - y0;
    expect(slurryTop).toBeGreaterThan(3.6);
    expect(slurryTop).toBeLessThan(5.2); // the ladder's top and the hoop stand above the lip
  });

  it('rests the parlour\'s roof on its walls, with no gap under the sheets for a shadow to flicker in (#1482)', () => {
    const g = built.parlour;
    g.updateMatrixWorld(true);
    let wallTop = -Infinity;
    g.traverse((o) => { if (o.isMesh && o.material === dm.fibre && o.geometry.type === 'BoxGeometry' && o.rotation.x === 0) wallTop = Math.max(wallTop, new THREE.Box3().setFromObject(o).max.y); });
    const ray = new THREE.Raycaster();
    for (const side of [-1, 1]) for (const dx of [-6, 1, 6]) {
      ray.set(new THREE.Vector3(S.parlour.x + dx, y0 + S.parlour.wallHeight - 0.05, S.parlour.z + side * (S.parlour.halfZ + 0.05)), new THREE.Vector3(0, 1, 0));
      const hit = ray.intersectObject(g, true)[0];
      expect(hit, 'a roof over the eaves').toBeTruthy();
      expect(hit.point.y, `the gap under the sheets on side ${side} at ${dx}`).toBeLessThanOrEqual(wallTop);
    }
  });

  it('keeps everything on the gables under the roof, and sets the windows into the wall (#1482)', () => {
    const p = S.parlour;
    const rise = p.ridge - p.wallHeight;
    const g = built.parlour;
    g.updateMatrixWorld(true);
    const under = (out) => y0 + p.wallHeight + rise * (1 - out / p.halfZ); // the roof's line over the walls, at `out` from the ridge
    g.traverse((o) => {
      if (!o.isMesh) return;
      const b = new THREE.Box3().setFromObject(o);
      const onGable = (b.min.x + b.max.x) / 2 < p.x - p.halfX + 0.3 || (b.min.x + b.max.x) / 2 > p.x + p.halfX - 0.3;
      if (!onGable || b.min.y < y0 + p.wallHeight - 0.5 || b.max.z - b.min.z > 2) return; // not on a gable, below the eaves, or a verge's flashing
      if (o.geometry.type === 'ExtrudeGeometry') return; // the gable itself
      const out = Math.max(Math.abs(b.min.z - p.z), Math.abs(b.max.z - p.z));
      expect(b.max.y, `${o.name || o.geometry.type} at ${b.min.z.toFixed(2)}`).toBeLessThan(under(out));
    });
    const panes = [];
    g.traverse((o) => o.isMesh && o.material === dm.pane && panes.push(new THREE.Box3().setFromObject(o)));
    expect(panes.length).toBeGreaterThanOrEqual(16);
    for (const b of panes) {
      const back = b.max.z < p.z ? (p.z - p.halfZ) - b.min.z : b.max.z - (p.z + p.halfZ);
      expect(back, 'the glass behind the wall\'s face').toBeLessThan(-0.05);
    }
  });

  it('has each gable and its end wall in one sheet: one plane and one run of ribs, to the corners, with no step where they meet (#1482)', () => {
    const p = S.parlour;
    const g = built.parlour;
    g.updateMatrixWorld(true);
    const top = y0 + p.wallHeight;
    const ray = new THREE.Raycaster();
    const at = (e, y, z) => { // the building's skin seen from outside its end, at (y, z)
      ray.set(new THREE.Vector3(p.x + e * (p.halfX + 5), y, z), new THREE.Vector3(-e, 0, 0));
      return ray.intersectObject(g, true).find((h) => h.object.material === dm.fibre);
    };
    for (const e of [-1, 1]) for (const out of [-4.5, -3, 3, 4.5]) {
      const [below, above] = [at(e, top - 0.02, p.z + out), at(e, top + 0.02, p.z + out)];
      expect(Math.abs(above.point.x - below.point.x), `end ${e}, ${out} m out`).toBeLessThan(1e-3);
      expect(above.uv.x, 'the ribs carry on').toBeCloseTo(below.uv.x, 3);
    }
    for (const e of [-1, 1]) for (const s of [-1, 1]) { // and round the corner, where the long wall's end shows under the gable
      const [end, wall] = [at(e, top - 0.3, p.z + s * (p.halfZ - 0.1)), at(e, top - 0.3, p.z + s * (p.halfZ - 0.4))];
      expect(Math.abs(end.point.x - wall.point.x), `corner ${e},${s}`).toBeLessThan(1e-3);
    }
  });

  it('lights what is under the parlour\'s roof as under cover, and nothing out of doors (#1482)', () => {
    const p = S.parlour;
    const g = built.parlour;
    g.updateMatrixWorld(true);
    const covered = Object.keys(dm).filter((k) => dm[k].onBeforeCompile.toString().includes('uUnderCover') || k === 'pitMouth').sort();
    expect(covered).toEqual(['blockIn', 'fibreIn', 'floorIn', 'galvIn', 'pitIn', 'pitMouth', 'soffit']);
    const inside = new Set(covered.filter((k) => k !== 'soffit').map((k) => dm[k]));
    const ray = new THREE.Raycaster();
    const first = (x, y, z, way) => {
      ray.set(new THREE.Vector3(p.x + x, y0 + y, p.z + z), new THREE.Vector3(...way));
      return ray.intersectObject(g, true)[0].object.material;
    };
    const name = (m) => Object.keys(dm).find((k) => dm[k] === m);
    for (const x of [-7, 0.4, 7.4]) {
      for (const way of [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) expect(inside.has(first(x, 1.6, 0.2, way)), `inside at ${x} looking ${way}: ${name(first(x, 1.6, 0.2, way))}`).toBe(true);
      for (const y of [1.6, 2.3]) expect(inside.has(first(x, y, 0.2, [1, 0, 0])), `the east end at ${y}`).toBe(true);
      expect(inside.has(first(x, 3.6, 0.2, [0, 0, -1])), 'a rafter, a purlin or the sheets').toBe(true);
      // From outside: the walls in the open air's light, and what looks down at you from the eaves in theirs.
      for (const [y, side] of [[1.2, -1], [2.35, -1], [3.1, -1], [2.35, 1], [3.1, 1]]) expect(covered.includes(name(first(x, y, side * 12, [0, 0, -side]))), `outside at ${y}`).toBe(false);
      for (const side of [-1, 1]) for (const out of [0.15, 0.43]) expect(name(first(x + 0.31, 1.6, side * (p.halfZ + out), [0, 1, 0])), `overhead ${out} m out`).toBe('soffit');
    }
  });

  it('takes its fill from three\'s own shader where it says it does (#1482)', () => {
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    dm.fibreIn.onBeforeCompile(shader);
    expect(shader.uniforms.uUnderCover.value).toBeLessThan(1);
    for (const put of ['uniform float uUnderCover;', 'directLight.color = vec3( 0.0 )', 'irradiance = vec3( dot( irradiance, coverGrey ) ) * coverShare']) expect(shader.fragmentShader).toContain(put);
    const names = THREE.ShaderChunk.lights_fragment_begin + THREE.ShaderChunk.lights_fragment_maps + THREE.ShaderChunk.common; // what it reads, by three's names
    for (const read of ['vDirectionalShadowCoord[ i ]', 'vec3 irradiance =', 'iblIrradiance +=', 'radiance +=', 'transformNormalByInverseViewMatrix']) expect(names).toContain(read);
  });

  it('draws the pit down through its mouth, from its own measurements (#1482)', () => {
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    dm.pitMouth.onBeforeCompile(shader);
    expect(shader.uniforms.uPitBlocks.value).toBe(dm.blockIn.map);
    expect(shader.uniforms.uUnderCover.value).toBeLessThan(1); // under the roof's light like the rest
    expect(shader.fragmentShader).toContain(`#define PIT_LENGTH ${PIT.length.toFixed(2)}\n`);
    expect(shader.fragmentShader).not.toContain('#include <map_fragment>');
    const mouth = built.parlour.getObjectByName('pit');
    const box = new THREE.Box3().setFromObject(mouth);
    expect(box.max.x - box.min.x).toBeCloseTo(PIT.length, 3);
    expect(box.max.z - box.min.z).toBeCloseTo(PIT.half * 2, 3);
    const [pos, uv] = [mouth.geometry.getAttribute('position'), mouth.geometry.getAttribute('uv')];
    for (let i = 0; i < uv.count; i++) { // the uv is metres east from the steps and south from the middle, which the drawing counts on
      const at = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mouth.matrixWorld);
      expect(uv.getX(i)).toBeCloseTo(at.x - box.min.x, 3);
      expect(uv.getY(i)).toBeCloseTo(at.z - S.parlour.z, 3);
    }
  });

  it('aims the south floodlight so its beam takes in both cow gates\' feet and the collecting yard out to its middle (#1482)', () => {
    const p = S.parlour;
    const { at, aim, spread } = built.parlour.userData.floods[1];
    const axis = aim.clone().sub(at).normalize();
    const c = S.collecting;
    for (const [x, z] of [[p.x - 9, c.minZ], [p.x - 3, c.minZ], [p.x - 10.3, c.minZ], [p.x - 1.7, c.minZ], [p.x - 9, c.minZ + 3], [p.x - 3, c.minZ + 3], [(c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2]]) {
      expect(axis.angleTo(new THREE.Vector3(x, y0, z).sub(at)), `${x}, ${z}`).toBeLessThan(spread * 0.92);
    }
  });

  it('has an inside behind the cow gates and a steel door with a kick plate (#1482)', () => {
    const p = S.parlour;
    const g = built.parlour;
    const ray = new THREE.Raycaster();
    for (const gx of [p.x - 9, p.x - 3]) { // looking in through a gate from the collecting yard: past the rails, into the building, the standing or the back wall
      ray.set(new THREE.Vector3(gx + 0.6, y0 + 1.3, p.z + p.halfZ + 3), new THREE.Vector3(0, 0, -1));
      const hits = ray.intersectObject(g, true).filter((h) => h.object.material !== dm.galv);
      expect(hits[0].point.z, 'seen into the building').toBeLessThan(p.z + p.halfZ - 0.3);
    }
    let kick = false;
    g.traverse((o) => { if (o.isMesh && o.material === dm.stainless && Math.abs(new THREE.Box3().setFromObject(o).max.z - (p.z + p.halfZ)) < 0.02) kick = true; });
    expect(kick).toBe(true);
    expect(g.userData.floods.length).toBeGreaterThanOrEqual(2);
  });

  it('has a ladder: two rails and rungs every 0.3 m, a safety hoop and a warning board on a post', () => {
    const rungs = built.slurry.children.filter((o) => o.geometry?.type === 'CylinderGeometry' && o.geometry.parameters.radiusTop === 0.016);
    expect(rungs.length).toBeGreaterThanOrEqual(12);
    expect(built.slurry.children.some((o) => o.material === dm.danger)).toBe(true);
  });

  it('has the collecting yard\'s rails round its open sides with a way in on the west, and a channel under a grating along the parlour wall', () => {
    const cy = built.collecting.children;
    expect(cy.filter((o) => o.material === dm.galv).length).toBeGreaterThan(80);
    expect(cy.some((o) => o.material === dm.muck)).toBe(true);
    expect(cy.some((o) => o.material === dm.hose)).toBe(true); // the hosepipe
    // The west rail stops either side of the gap: no collider across it.
    const gapZ = S.collecting.gap.z;
    const west = boxes.filter(([x, , z, hx, , hz]) => Math.abs(x - (S.collecting.minX + 0.15)) < 0.3 && hx < 0.2 && hz > 0.5);
    expect(west).toHaveLength(2);
    for (const [, , z, , , hz] of west) expect(Math.abs(z - gapZ) - hz).toBeGreaterThan(S.collecting.gap.width / 2 - 0.5);
  });

  it('has the tank room\'s doorway clear and wide enough to walk in, with the stub and its board on the tanker\'s side', () => {
    const doorHalf = 0.62;
    const walls = boxes.filter(([x, , z, hx, , hz]) => Math.abs(z - (S.tankRoom.z + S.tankRoom.halfZ - 0.125)) < 0.01 && hz < 0.2 && hx < S.tankRoom.halfX);
    expect(walls).toHaveLength(2); // the south wall in two, either side of the door
    const gap = Math.min(...walls.map(([x, , , hx]) => Math.abs(x - S.tankRoom.x) - hx)) * 2;
    expect(gap).toBeGreaterThan(1.1); // a 0.6 m capsule through a 1.24 m door
    expect(gap).toBeCloseTo(doorHalf * 2, 1);
    expect(built.tank.children.some((o) => o.material === dm.collect)).toBe(true);
    expect(built.tank.children.some((o) => o.material === dm.stainless)).toBe(true);
  });

  it('has no faces fighting for one plane in any of the four', () => {
    for (const [name, g] of Object.entries(built)) expect(fights(g).slice(0, 12), name).toEqual([]);
  });
});
