import * as THREE from 'three';
import { vi } from 'vitest';
import { Companion } from '../../src/npc/companion.ts';
import { DEFAULT_COMPANION_PARAMS } from '../../src/npc/companionParams.ts';
import { detourVia, DEFAULT_DETOUR_PARAMS } from '../../src/npc/detour.ts';
import { chances } from '../../src/core/random.ts';
import { LAYOUT } from '../../src/world/layout.ts';
import { buildingsWalkedRound } from '../../src/world/walkedRound.ts';
import { farmPlacements, boxCorners } from '../../src/world/farmPlacement.ts';
import { fakeCanvas } from './vehicleModels.js';
import { headlessContext } from './worldModels.js';

// A girl walking over the farm as the game walks her (#615): the real `walkToward`, the fields' way through the gateways and the buildings she
// walks round as the world gives them (world/walkedRound.ts), with her probes hitting the colliders where the farm puts them: what `farmPlacements`
// lists as solid, and the Dutch barn's own walls, stanchions and bales as its builder makes them (its footprint in the list is the whole barn,
// open front and all). On flat ground, so only the way round things is tried, not the slopes.

/** A ray from (px, pz) along (dx, dz) for `dist` metres: whether it starts in or crosses the polygon [[x, z], ...]. */
export function rayHits(px, pz, dx, dz, dist, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  if (inside) return true;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j];
    const [bx, bz] = poly[i];
    const ex = bx - ax;
    const ez = bz - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ax - px) * ez - (az - pz) * ex) / den;
    const u = ((ax - px) * dz - (az - pz) * dx) / den;
    if (t >= 0 && t <= dist && u >= 0 && u <= 1) return true;
  }
  return false;
}

/** The colliders the Dutch barn's builder makes (outbuildingProps.ts `buildDutchBarn`), caught as it makes them: boxes and the bales' cylinders, as footprints. */
function dutchBarnColliders() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const c = headlessContext();
  const out = [];
  const fixedBox = (x, _y, z, hx, _hy, hz, turn = 0) => out.push(boxCorners(x, z, hx, hz, turn));
  const desc = (hh, r) => {
    const d = { r, at: null, setTranslation: (x, y, z) => ((d.at = { x, z }), d), setRotation: () => d, setFriction: () => d };
    return d;
  };
  // A bale lies on its side, so its footprint is its length by its diameter; a square of the diameter holds it whichever way it lies along.
  const physics = { createCollider: (d) => d?.at && out.push(boxCorners(d.at.x, d.at.z, d.r, d.r)) };
  const RAPIER = { ColliderDesc: { cylinder: desc } };
  const ob = { ...LAYOUT, fieldShed: null, muckHeap: null };
  return import('../../src/world/outbuildingProps.ts').then(({ buildOutbuildings }) => {
    const bale = { geo: new THREE.CylinderGeometry(0.7, 0.7, 1.2, 8), straw: new THREE.MeshStandardMaterial() };
    buildOutbuildings({ ...c, layout: ob, fixedBox, physics, RAPIER, bale });
    vi.unstubAllGlobals();
    return out;
  });
}

/** What she can walk into on the farm: footprints [[x, z], ...] with their bounds, for the probes. */
export async function farmSolids(layout = LAYOUT) {
  const solids = farmPlacements(layout).filter((p) => p.solid && p.name !== 'the Dutch barn').map((p) => p.corners);
  solids.push(...(await dutchBarnColliders()));
  return solids.map((poly) => {
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    return { poly, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  });
}

/** Whether (x, z) is in something solid. */
export const inSolid = (solids, x, z) => solids.some((s) => x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ && rayHits(x, z, 1, 0, 0, s.poly));

/** The world as her walking reads it: the fields' way through the gateways and the buildings she walks round. */
export function walkingWorld(fields, layout = LAYOUT) {
  const buildings = buildingsWalkedRound(layout);
  return {
    heightAt: () => 0,
    fields,
    nextWaypoint: (from, to, way) => fields.nextWaypoint(from, to, 1.5, 1.5, way),
    detour: (from, to, prefer = null) => detourVia(from, to, buildings, DEFAULT_DETOUR_PARAMS, prefer),
  };
}

/** A stand-in girl at (x, z) walking with the real walkToward, her probes hitting `solids`. */
export function standInWalker(world, solids, x, z, params = {}) {
  const her = Object.assign(Object.create(Companion.prototype), {
    chance: chances(1, 'test'),
    root: new THREE.Object3D(),
    heading: 0,
    world,
    rig: { play: () => {}, setTimeScale: () => {}, mix: () => {}, poseSeat: null, legSpread: 0 },
    params: { ...DEFAULT_COMPANION_PARAMS, ...params },
    fsm: { is: (s) => s === 'walking' },
    tmpV: new THREE.Vector3(),
    lastPos: new THREE.Vector3(),
    paceBoost: 1,
    paceMul: 1,
    carryPace: 1,
    avoidTimer: 0,
    holdTimer: 0,
    stuckTimer: 0,
    avoidSide: 1,
    ground: null,
  });
  // As `blocked` casts its rays at knee height (companion.ts), on the footprints instead.
  her.blocked = (angle, d) => {
    if (d <= 0.05) return false;
    const p = her.root.position;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const reach = d + her.params.probeWidth;
    const offsets = d > 1 ? [0, -her.params.probeWidth, her.params.probeWidth] : [0];
    for (const s of solids) {
      if (s.maxX < p.x - reach || s.minX > p.x + reach || s.maxZ < p.z - reach || s.minZ > p.z + reach) continue;
      for (const off of offsets) if (rayHits(p.x + dz * off, p.z - dx * off, dx, dz, d, s.poly)) return true;
    }
    return false;
  };
  her.root.position.set(x, 0, z);
  her.lastPos.copy(her.root.position);
  return her;
}

/**
 * Walks her at `target` for up to `seconds`: { arrived, pinned, at }. `pinned` is whether she was ever 20 s without once getting 3 m from where
 * she had been, which is how being stuck looks (pacing up and down a wall) whether or not she arrives in the end; a long way round that comes
 * back past where it started is not.
 */
export function walkFor(her, target, seconds = 60, dt = 0.1) {
  const trail = [];
  const every = Math.round(1 / dt);
  for (let k = 0; k * dt < seconds; k++) {
    if (her.walkToward(dt, target)) return { arrived: true, pinned: false, at: [her.root.position.x, her.root.position.z] };
    if (k % every === 0) {
      const p = her.root.position;
      trail.push([p.x, p.z]);
      const window = trail.slice(-21);
      const [ox, oz] = window[0];
      if (window.length === 21 && window.every(([x, z]) => Math.hypot(x - ox, z - oz) < 3)) return { arrived: false, pinned: true, at: [p.x, p.z] };
    }
  }
  return { arrived: false, pinned: false, at: [her.root.position.x, her.root.position.z] };
}
