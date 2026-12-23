import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { enableShadows } from './assets.ts';
import { earthMaterial } from './kits/ground.ts';
import { fieldStoneMaterial, plantMaterial, stoneModel, tussockModel } from './kits/nature.ts';
import { streamFor } from './propStreams.ts';
import type * as R from '@dimforge/rapier3d';
import type { BuildContext } from './buildContext.ts';

/**
 * The jump in the field (layout.jumpRamp): a packed earth wedge rising to a worn lip (#1358), with a convex-hull collider of the wedge so the
 * wheels ride up it. Its foot sits at the ground height there, and the slope's top is a little above whatever the ground does beside it.
 */
export function buildJumpRamp(
  { scene, physics, RAPIER, layout, heights }: Pick<BuildContext, 'scene' | 'physics' | 'RAPIER' | 'layout' | 'heights'>,
): { group: THREE.Group, collider: R.Collider | null, y0: number } {
  const r = layout.jumpRamp;
  const y0 = heights.heightAt(r.x, r.z);
  const buried = 0.6; // how far the wedge goes below the foot, so no gap shows under it on a slope
  const sin = Math.sin(r.yaw);
  const cos = Math.cos(r.yaw);
  // Local frame: x across (right of the way it points), z along it, y up from the foot.
  const world = (lx: number, ly: number, lz: number): THREE.Vector3 => new THREE.Vector3(r.x + lx * cos + lz * sin, y0 + ly, r.z - lx * sin + lz * cos);
  const hw = r.width / 2;

  const corners = [
    [-hw, 0.02, 0], [hw, 0.02, 0], [-hw, r.height, r.length], [hw, r.height, r.length],
    [-hw, -buried, 0], [hw, -buried, 0], [-hw, -buried, r.length], [hw, -buried, r.length],
  ].map(([x, y, z]) => world(x, y, z));
  const points = new Float32Array(corners.flatMap((v) => [v.x, v.y, v.z]));
  const desc = RAPIER.ColliderDesc.convexHull(points);
  const collider = desc ? physics.createCollider(desc.setFriction(1)) : null;

  // The shape to look at (#1358): a bank of packed earth over the collider's wedge, built along x (foot at 0, lip at `length`) and across z. Its
  // face is smoothed by tyres, a little crowned, two tracks pressed into it, rounding over at the lip; its sides and back are battered out from
  // the collider's edges into the ground, rough earth with grass grown over the shoulders and stones in it. Nothing here draws from the farm's
  // streams: the grass and the stones have streams of their own.
  const L = r.length;
  const top = (x: number): number => {
    const t = Math.min(1, Math.max(0, x / L));
    const round = Math.max(0, (x - (L - 0.35)) / 0.35);
    return 0.02 + (r.height - 0.02) * t - 0.05 * round * round; // the lip worn round
  };
  const batter = (x: number): number => 0.1 + 0.32 * (x / L); // how far the sides spread past the collider at the foot
  const wob = (x: number, s: number): number => 1 + 0.3 * Math.sin(x * 2.3 + s * 1.7) + 0.15 * Math.sin(x * 5.9 + s * 0.6); // and how that wanders
  const groundAt = (x: number, z: number): number => { // the ground under a point of the group (x along, z across), from its foot's height
    const p = world(-z, 0, x);
    return heights.heightAt(p.x, p.z) - y0;
  };
  const SH = 0.2; // the shoulder, where the face rounds down into a side
  const rows = 28;
  const cols = 14;
  const lanes = [-0.2, 0.2].map((u) => u * r.width); // the tracks, across
  const faceY = (x: number, z: number): number => {
    const crown = 0.02 * (1 - (z / (hw - SH)) ** 2);
    const rut = lanes.reduce((d, c) => d + 0.022 * Math.exp(-(((z - c) / 0.13) ** 2)), 0) * Math.min(1, x / 0.6);
    return top(x) + crown - rut;
  };
  const grid = (nu: number, nv: number, at: (i: number, j: number) => readonly [number, number, number, number, number]): THREE.BufferGeometry => {
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const [x, y, z, u, v] = at(i, j);
        pos.push(x, y, z);
        uv.push(u, v);
      }
    }
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j;
        index.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const face = grid(rows, cols, (i, j) => {
    const x = (i / rows) * L;
    const z = -(hw - SH) + (j / cols) * 2 * (hw - SH);
    return [x, faceY(x, z), z, (z + hw) / r.width, x / L];
  });
  // A side, from the shoulder down to below the ground, in four steps out: the bank's rough earth a metre a tile.
  // A side's profile across it at `x`, [out from the middle, height] from the shoulder to the foot. Its foot feathered out over the ground along
  // a wandering line, not ruled straight (#1358's recheck): the last two steps laid on the ground as it lies there, the outer one just under it,
  // so the bank spreads into the field as a heap of earth does.
  const sideSteps = (x: number, s: number): [number, number][] => {
    const y0_ = faceY(x, s * (hw - SH));
    const out = batter(x) * wob(x, s);
    const z3 = hw + out * 0.7;
    const z4 = hw + out + 0.12;
    return [[hw - SH, y0_], [hw - 0.05, y0_ - 0.07 * Math.min(1, x)], [hw + out * 0.35, y0_ * 0.5], [z3, groundAt(x, s * z3) + 0.015], [z4, groundAt(x, s * z4) - 0.03]];
  };
  /** The bank's height at `x` along and `out` from the middle on side `s`: the face's inside the shoulder, the side's profile beyond it. */
  const sideY = (x: number, s: number, out: number): number => {
    const steps = sideSteps(x, s);
    if (out <= steps[0][0]) return faceY(x, s * out);
    for (let k = 1; k < steps.length; k++) {
      const [z0, y0s] = steps[k - 1];
      const [z1, y1s] = steps[k];
      if (out <= z1) return y0s + ((out - z0) / (z1 - z0)) * (y1s - y0s);
    }
    return groundAt(x, s * out);
  };
  const side = (s: number): THREE.BufferGeometry => grid(rows, 4, (i, j) => {
    const x = (i / rows) * L;
    const [zz, y] = sideSteps(x, s)[s > 0 ? j : 4 - j];
    return [x, y, s * zz, x, s > 0 ? 1 - j / 4 : j / 4]; // v from the foot (0, where the bank kind's grass grows) to the shoulder (1)
  });
  // The back, from +z to -z so it faces out over the lip: its top edge is the face's and both sides' own last row, point for point, so no gap
  // opens at its corners, and it runs down from there onto the ground behind.
  const rim: [number, number][] = [
    ...sideSteps(L, 1).reverse(),
    ...Array.from({ length: cols - 1 }, (_, n): [number, number] => {
      const z = (hw - SH) - ((n + 1) / cols) * 2 * (hw - SH);
      return [z, faceY(L, z)];
    }),
    ...sideSteps(L, -1).map(([z, y]): [number, number] => [-z, y]),
  ];
  const back = grid(rim.length - 1, 3, (j, k) => {
    const [z, edge] = rim[j];
    const t = k / 3;
    const corner = Math.min(1, Math.max(0, (Math.abs(z) - (hw - SH)) / (SH + 0.3))); // slumping further out towards the corners, so the hip rounds
    const x = L + (0.6 + 0.4 * corner) * t * t;
    return [x, edge * (1 - t) + (groundAt(x, z) - 0.03) * t, z, z, 1 - t];
  });
  // The face's ends meet its sides and back; the back's ends close down over the sides' last row.
  const group = new THREE.Group();
  group.name = 'jumpRamp';
  const earth = new THREE.Mesh(face, earthMaterial('ramp'));
  earth.name = 'rampFace';
  const banks = new THREE.Mesh(mergeGeometries([side(1), side(-1), back].map((g) => g.toNonIndexed()), false), earthMaterial('bank'));
  banks.name = 'rampBanks';
  group.add(earth, banks);
  // The tracks running on from its foot into the grass for a few metres, laid on the ground as it lies there.
  const ruts = grid(6, 1, (i, j) => {
    const x = -(i / 6) * 3;
    const z = (0.5 - j) * r.width * 0.9; // from +z to -z as x runs back, so it faces up
    const p = world(-z, 0, x); // the group's z is the other way to the collider's across
    return [x, heights.heightAt(p.x, p.z) - y0 + 0.025, z, j, i / 6];
  });
  const rutMesh = new THREE.Mesh(ruts, earthMaterial('ruts'));
  rutMesh.name = 'rampRuts';
  group.add(rutMesh);
  // Grass grown over its shoulders and down its sides, thickest where tyres don't go, and stones in the earth and clods knocked off at its foot.
  const grow = streamFor('jumpRampGrass');
  const tufts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (let x = 0.4; x < L - 0.2; x += 0.32 + grow() * 0.3) {
      const out = grow();
      // Over the shoulder and down the side as it is built here, wandering foot and all, each sat a little into the earth (#1358's recheck).
      const across = hw - SH * 0.7 + out * (batter(x) * wob(x, s) * 0.7 + SH * 0.7);
      const z = s * across;
      const y = sideY(x, s, across) - 0.03;
      const tuft = tussockModel(grow, { height: 0.18 + grow() * 0.22, blades: 14 + Math.floor(grow() * 10) });
      tufts.push(tuft.rotateY(grow() * Math.PI * 2).translate(x, y, z));
    }
  }
  for (let k = 0; k < 6; k++) { // a few along the back's foot
    const z = (grow() - 0.5) * r.width;
    const tuft = tussockModel(grow, { height: 0.25, blades: 16 });
    const bx = L + 0.62 + grow() * 0.1; // just past where the back meets the ground
    tufts.push(tuft.translate(bx, groundAt(bx, z) - 0.03, z));
  }
  for (const s of [-1, 1]) { // a row where each side meets the field, so the bank grows out of the grass rather than standing on it
    for (let x = 0.6; x < L + 0.2; x += 0.35 + grow() * 0.25) {
      const xs = Math.min(x, L);
      const across = hw + batter(xs) * wob(xs, s) * (0.55 + grow() * 0.3);
      tufts.push(tussockModel(grow, { height: 0.22 + grow() * 0.16, blades: 18 }).rotateY(grow() * 6).translate(x, sideY(xs, s, across) - 0.04, s * across));
    }
  }
  const grass = new THREE.Mesh(mergeGeometries(tufts, false), plantMaterial());
  grass.name = 'rampGrass';
  const pick = streamFor('jumpRampStones');
  const stones: THREE.BufferGeometry[] = [];
  const lump = stoneModel();
  for (let k = 0; k < 26; k++) {
    const x = 0.2 + pick() * (L - 0.4);
    const s = pick() < 0.5 ? -1 : 1;
    const onFace = k < 6;
    const z = onFace ? s * (hw - SH - pick() * 0.5) : s * (hw - 0.05 + pick() * batter(x) * wob(x, s) * 0.6);
    const y = onFace ? faceY(x, z) - 0.01 : sideY(x, s, Math.abs(z)) - 0.03;
    const size = onFace ? 0.03 + pick() * 0.03 : 0.05 + pick() * 0.08;
    stones.push(lump.clone().scale(size, size, size).rotateY(pick() * 6).translate(x, y, z));
  }
  for (let k = 0; k < 8; k++) { // clods at the foot, knocked off by wheels
    const size = 0.05 + pick() * 0.06;
    stones.push(lump.clone().scale(size, size * 1.5, size * 0.8).rotateY(pick() * 6).rotateZ((pick() - 0.5) * 0.8).translate(-0.2 - pick() * 0.9, 0.01, (pick() - 0.5) * r.width));
  }
  const stoneMesh = new THREE.Mesh(mergeGeometries(stones.slice(0, 26), false), fieldStoneMaterial());
  stoneMesh.name = 'rampStones';
  const clods = new THREE.Mesh(mergeGeometries(stones.slice(26), false), earthMaterial('bank'));
  clods.name = 'rampClods';
  group.add(grass, stoneMesh, clods);
  enableShadows(group);
  rutMesh.castShadow = false;
  grass.castShadow = false;
  // The group's x is along the ramp: turn it so that is the way the ramp points.
  group.rotation.y = r.yaw - Math.PI / 2;
  group.position.set(r.x, y0, r.z);
  scene.add(group);
  return { group, collider, y0 };
}
