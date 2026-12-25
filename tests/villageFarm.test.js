import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { villageShape } from '../src/world/village.ts';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { Frame, dormer, porch, bayWindow, crossGable } from '../src/world/villageKit.ts';

// The small farm on the lane's approach (#819), as built: what testing #1204 found flickering.
describe('the small farm\'s yard wall', () => {
  let found;
  let yard;
  let ground;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    const scene = new THREE.Scene();
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: () => {} });
    yard = LAYOUT.village.approach.farm.yard;
    ground = heights.heightAt((yard.minX + yard.maxX) / 2, (yard.minZ + yard.maxZ) / 2);
    found = coplanarOverlaps(scene.children.find((o) => o.name === 'villageApproach'), { textured: true });
  }, 60000);

  it('has no copings in one plane at its corners', () => {
    const corners = [[yard.minX, yard.minZ], [yard.maxX, yard.minZ], [yard.minX, yard.maxZ], [yard.maxX, yard.maxZ]];
    // Above the ground only: the wall's buried feet overlap where nobody sees them.
    const seen = found.filter((f) => f.at[1] > ground && corners.some(([x, z]) => Math.hypot(f.at[0] - x, f.at[2] - z) < 1.5));
    expect(seen).toEqual([]);
  });
});

// The small farm's barn (#1510): its slits were dark boxes stuck on the wall, one of them each side across a window. Everything here is measured from the meshes
// `buildBarn` makes, each opening's own tagged with what it is (`userData.opening`).
describe('the small farm\'s barn and its openings', () => {
  let root;
  let b;
  let openings;
  let boxes;
  const FACES = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0] };
  /** A point `u` along a face as you look at it, `y` up and `out` m from it. */
  const on = (face, u, y, out) => {
    const [nx, , nz] = FACES[face];
    const half = nz ? b.halfZ : b.halfX;
    return new THREE.Vector3(nx * (half + out) + nz * u, y, nz * (half + out) - nx * u);
  };
  /** How far behind a face (negative) the first thing seen straight in at (u, y) is, or null if nothing is. */
  const depthAt = (face, u, y) => {
    const ray = new THREE.Raycaster(on(face, u, y, 1), new THREE.Vector3(...FACES[face]).negate(), 0, 6);
    const [hit] = ray.intersectObject(root, true);
    return hit ? 1 - hit.distance : null;
  };
  /** What an opening's meshes cover on its face: [least u, greatest u, foot, top]. */
  const extent = (o) => {
    const box = new THREE.Box3().setFromObject(o);
    const [nx, , nz] = FACES[o.userData.opening.face];
    const us = [box.min, box.max].map((p) => nz * p.x - nx * p.z);
    return [Math.min(...us), Math.max(...us), box.min.y, box.max.y];
  };
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildBarn } = await import('../src/world/villageFarm.ts');
    const { makeVillageMaterials } = await import('../src/world/villageMaterials.ts');
    root = new THREE.Group();
    boxes = [];
    b = { ...villageShape(LAYOUT).laneBuildings.find((o) => o.kind === 'barn'), x: 0, z: 0, yaw: 0 };
    buildBarn({ root, groups: [], heights: { heightAt: () => 0 }, fixedBox: (...a) => void boxes.push(a), M: makeVillageMaterials(() => 0.5) }, b);
    root.updateMatrixWorld(true);
    openings = [];
    root.traverse((o) => o.userData.opening && openings.push(o));
  });

  it('has a door and two windows in rows of slits, slits along the back and a pitching door in each gable', () => {
    const count = {};
    for (const o of openings) {
      const { kind, face } = o.userData.opening;
      count[`${face} ${kind}`] = (count[`${face} ${kind}`] ?? 0) + 1;
    }
    expect(count).toEqual({ 'front door': 1, 'front window': 2, 'front slit': 18, 'back slit': 11, 'left hatch': 1, 'right hatch': 1 });
  });

  it('keeps every slit clear of every window, the door and each other on every face', () => {
    const touching = [];
    openings.forEach((p, i) => {
      for (const q of openings.slice(i + 1)) {
        if (p.userData.opening.face !== q.userData.opening.face) continue;
        const [a0, a1, a2, a3] = extent(p);
        const [b0, b1, b2, b3] = extent(q);
        const gap = Math.max(a0 - b1, b0 - a1, a2 - b3, b2 - a3); // its lintel, cill, frame, jambs and hooks with it
        if (gap < 0.15) touching.push(`${p.userData.opening.kind} and ${q.userData.opening.kind} on the ${p.userData.opening.face}: ${gap.toFixed(2)} m`);
      }
    });
    expect(touching).toEqual([]);
  });

  it('sets every opening back into the wall, whose face runs right up to it', () => {
    const wrong = [];
    for (const { userData: { opening: { kind, face, x, y, w, h } } } of openings) {
      const least = { slit: 0.3, window: 0.08, door: 0.1, hatch: 0.08 }[kind];
      const inside = depthAt(face, x + 0.031, y + 0.017);
      if (inside === null || inside > -least) wrong.push(`${kind} at ${x}, ${y} on the ${face} is ${inside} m from the face`);
      for (const [u, v] of [[x - w / 2 - 0.04, y], [x + w / 2 + 0.04, y], [x, y + h / 2 + 0.04]]) {
        const beside = depthAt(face, u, v);
        if (beside === null || beside < -0.001) wrong.push(`the wall beside the ${kind} at ${x}, ${y} on the ${face} is ${beside} m from its face`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('has no gap to see in by, and nothing in one plane', () => {
    const seen = [];
    for (const face of Object.keys(FACES)) {
      const half = FACES[face][2] ? b.halfX : b.halfZ;
      for (let u = -half + 0.03; u < half; u += 0.171) {
        for (let y = 0.12; y < b.wallHeight; y += 0.157) {
          const d = depthAt(face, u, y);
          if (d === null || d < -0.4) seen.push(`${face} ${u.toFixed(2)}, ${y.toFixed(2)}: ${d}`);
        }
      }
    }
    expect(seen).toEqual([]);
    // Undersides are in the ground or the roof; the roof's boards over the walls are the kit's, and the lean-to beyond them is as it was.
    const walls = coplanarOverlaps(root, { textured: true })
      .filter((o) => !(o.axis === 1 && o.dir < 0) && o.at[1] > 0 && o.at[1] < b.wallHeight - 0.45 && o.at[0] < b.halfX + 0.1);
    expect(walls.map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });

  it('steps the door\'s sill down from the doors to the yard\'s concrete, inside the 40 cm the barn\'s wall keeps you out of, as it isn\'t solid', async () => {
    const { buildBarn } = await import('../src/world/villageFarm.ts');
    const { makeVillageMaterials } = await import('../src/world/villageMaterials.ts');
    const at = new THREE.Group();
    buildBarn({ root: at, groups: [], heights: { heightAt: () => 5 }, fixedBox: () => {}, M: makeVillageMaterials(() => 0.5) }, b, 4.8);
    at.updateMatrixWorld(true);
    const top = (z) => new THREE.Raycaster(new THREE.Vector3(0.6, 6, b.halfZ + z), new THREE.Vector3(0, -1, 0)).intersectObject(at, true)[0].point.y - 4.8;
    expect(top(1.49)).toBeCloseTo(0.006, 2); // its lip on the yard
    expect(top(0.1)).toBeCloseTo(0.24, 3); // level at the doors' foot
    for (const z of [0.42, 0.7, 1.1]) expect(top(z)).toBeLessThan(0.035); // and no more than a skim of concrete over your feet where you can stand
  });

  it('is as solid as it was: one box to the walls\' faces and the lean-to\'s three posts', () => {
    expect(boxes).toHaveLength(4);
    expect(boxes[0]).toEqual([0, b.wallHeight / 2, 0, b.halfX, b.wallHeight / 2 + 0.6, b.halfZ]);
  });
});

// The lane's houses, found testing #1204: the thatched house's dormer face flush with its cheeks, the gabled house's porch slopes ending in one plane,
// and its bay window's panes sunk into the stone base. Each built on its own, so nothing else's faces get in the way.
describe('the village kit\'s dormer, porch and bay window', () => {
  const mat = (color) => new THREE.MeshStandardMaterial({ color });
  const m = { wall: mat(0x998877), roof: mat(0x554433), glass: mat(0x223344), glow: mat(0x223344), paint: mat(0xeeeeee), fascia: mat(0x333333), stone: mat(0xaaaaaa),
    lead: mat(0x555566), timber: mat(0x664422) };
  const up = (o) => !(o.axis === 1 && o.dir < 0); // an underside is in the roof or the ground on a house, where nobody sees it
  const frame = () => { const group = new THREE.Group(); return { group, f: new Frame({ group, x: 0, z: 0, yaw: 0, y0: 0, fixedBox: () => {} }) }; };
  it('builds a dormer with nothing in one plane', () => {
    const { group, f } = frame();
    const b = { halfX: 4.4, halfZ: 3.6, wallHeight: 4, ridge: 7.2 };
    const over = b.halfZ + 0.6;
    const drop = (b.ridge - b.wallHeight) * (over / b.halfZ);
    dormer(f, m, { x: 0, b, roofInfo: { over, drop, pitch: Math.atan2(drop, over), thick: 0.3 }, roofMat: m.roof });
    expect(coplanarOverlaps(group).filter(up).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
  // Each roof's ridge goes into the main roof's slope at its back end: they stood proud of it, or ended in the air (found testing #1204).
  const mainTop = (b, info, zz) => b.ridge + info.thick / Math.cos(info.pitch) - (info.drop / info.over) * zz;
  const roofOf = (b, thick, eave) => {
    const over = b.halfZ + eave;
    const drop = (b.ridge - b.wallHeight) * (over / b.halfZ);
    return { over, drop, pitch: Math.atan2(drop, over), thick };
  };
  const ridgeBuried = (group, b, info, test) => {
    const ridge = group.children.filter(test).at(-1);
    const box = new THREE.Box3().setFromObject(ridge);
    return box.max.y < mainTop(b, info, box.min.z);
  };
  for (const [name, b, thick, eave] of [['thatched cottage', { halfX: 4.4, halfZ: 3.6, wallHeight: 4, ridge: 7.2 }, 0.3, 0.6],
    ['farmhouse', { halfX: 6.5, halfZ: 4.2, wallHeight: 5, ridge: 7.6 }, 0.1, 0.4]]) {
    it(`sinks a dormer's roof into the ${name}'s slope`, () => {
      const { group, f } = frame();
      const info = roofOf(b, thick, eave);
      dormer(f, m, { x: 0, b, roofInfo: info, roofMat: m.roof });
      expect(ridgeBuried(group, b, info, (o) => o.material === m.fascia)).toBe(true);
    });
  }
  it('sinks a cross-gable\'s roof into the main slope', () => {
    const { group, f } = frame();
    const b = { halfX: 5.5, halfZ: 4.2, wallHeight: 5, ridge: 7.8 };
    const info = roofOf(b, 0.1, 0.4);
    crossGable(f, m, { x: 0, w: 3.8, projection: 1.1, wallZ: b.halfZ, wallHeight: b.wallHeight, ridge: b.wallHeight + 1.7, roofMat: m.roof, mainRidge: b.ridge, roofInfo: info });
    expect(ridgeBuried(group, b, info, (o) => o.material === m.roof && Math.abs(o.rotation.z - Math.PI / 4) < 1e-6)).toBe(true);
  });
  it('builds a porch with nothing in one plane', () => {
    const { group, f } = frame();
    porch(f, m, { x: 0, wallZ: 0, face: 1, roofMat: m.roof });
    // Behind z 0 is inside the house's wall.
    expect(coplanarOverlaps(group).filter(up).filter((o) => o.at[2] > 0).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
  it('builds a bay window whose panes sit on its base, not in it', () => {
    const { group, f } = frame();
    bayWindow(f, m, { x: 0, w: 2.6, depth: 0.55, h: 1.5, base: 0.7, wallZ: 0 });
    // On the stone base's top, where the panes' bottom rails sat.
    expect(coplanarOverlaps(group).filter(up).filter((o) => o.axis === 1 && Math.abs(o.at[1] - 0.7) < 0.01).map((o) => `${o.axis}${o.dir} ${o.area.toFixed(3)} ${o.at.map((v) => v.toFixed(2))}`)).toEqual([]);
  });
});
