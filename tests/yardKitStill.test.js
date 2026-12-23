import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The yard kit, the hooks and the electric fence keep everything they do while their looks change (#1358): every collider they make, the boxes
// you look at to use them, where each stands, the named parts the game finds, where the chain's and the tow rope's hooks are held in your hand and
// where the log stack puts each log. These are the numbers main built before #1358; the village's sheds and the pub's extension are held by
// tests/laneVillageMoorStill.test.js.

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
});

/** FNV-1a over a string, as hex. */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const round = (v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 || 0 : v);
const flat = (v) => JSON.stringify(v, (_, x) => (ArrayBuffer.isView(x) ? Array.from(x, round) : round(x)));

/** A stand-in for the physics world and RAPIER that writes down every call made of it, with its arguments. */
function recorder(log) {
  const p = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 'rec' : (log.push(String(k)), p)),
    apply: (_, __, args) => (log.push(flat(args)), p),
  });
  return p;
}
const box = (m) => flat([m.geometry.parameters, m.position.toArray(), m.parent?.name ?? null]);
const placeOf = (o) => flat([o.position.toArray(), o.rotation.toArray().slice(0, 3), o.scale.toArray()]);
const ground = { heightAt: (x, z) => 0.3 + 0.05 * x - 0.02 * z };
const world = { ...ground, groundHeightAt: ground.heightAt, layout: LAYOUT };
const at = { position: new THREE.Vector3(2, 0, -3), yaw: 0.4 };
const item = async (file) => import(`../src/items/${file}.ts`);

describe('what each keeps (#1358)', () => {
  it('the jump ramp: its collider, its foot and where its group stands', async () => {
    const { buildJumpRamp } = await import('../src/world/jumpRamp.ts');
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const log = [];
    const rec = recorder(log);
    const r = buildJumpRamp({ scene: new THREE.Scene(), physics: rec, RAPIER: rec, layout: LAYOUT, heights });
    expect(hash(log.join('|') + flat(r.y0) + placeOf(r.group))).toBe('c38b881a');
  });

  it('the fuel tank: its colliders, the box you look at and where it stands', async () => {
    const { FuelTank } = await item('fuelTank');
    const log = [];
    const rec = recorder(log);
    const t = new FuelTank({ scene: new THREE.Scene(), physics: rec, RAPIER: rec, world, position: { x: 2, z: -3 }, yaw: 0.4 });
    expect(hash(log.join('|') + box(t.proxy) + placeOf(t.model) + flat(t.stand))).toBe('77855a63');
  });

  it('the feed bin, the hose, the toolbox and the brushwood: the box you look at and where each stands', async () => {
    const { FeedBin } = await item('feedBucket');
    const { Hose } = await item('hose');
    const { Toolbox } = await item('toolbox');
    const { BrushwoodHeap } = await item('brushwood');
    const scene = new THREE.Scene();
    const bin = new FeedBin({ scene, world, ...at });
    const hose = new Hose({ scene, world, ...at, random: () => 0.5 });
    const toolbox = new Toolbox({ scene, world, ...at });
    let n = 0;
    const brush = new BrushwoodHeap({ scene, world, x: 2, z: -3, yaw: 0.4, random: () => ((n = (n * 7 + 3) % 11), n / 11) });
    // The spray leaves the gun's nozzle and the hose meets its inlet; the hose leaves the reel at its outlet.
    const named = [hose.nozzle, hose.inlet].map((o) => flat(o.getWorldPosition(new THREE.Vector3()).toArray())).concat(placeOf(hose.reel), flat(hose.outlet.toArray()));
    expect({
      bin: hash(box(bin.proxy) + placeOf(bin.model)),
      hose: hash(box(hose.proxy) + named.join()),
      toolbox: hash(box(toolbox.proxy) + placeOf(toolbox.model)),
      brush: hash(box(brush.proxy) + placeOf(brush.model)),
    }).toEqual({ bin: '7f8db172', hose: '810c3f82', toolbox: '3950fc5a', brush: '49e9d7ab' });
  });

  it('the log stack: where it stands, the box you look at and where each of its slots puts a log', async () => {
    const { StackView } = await item('woodPieces');
    const stack = new StackView({ scene: new THREE.Scene(), heightAt: ground.heightAt, site: { x: 2, z: -3, yaw: 0.4 }, capacity: 24 });
    const slots = Array.from({ length: 24 }, (_, i) => flat(stack.slotWorld(i)));
    expect(hash(placeOf(stack.group) + box(stack.proxy) + slots.join())).toBe('492b6dfa');
  });

  it('the chain and the tow rope: where the hook in your hand is held', async () => {
    const { Chain } = await item('chain');
    const { TowRope } = await item('towRope');
    const chain = new Chain({ scene: new THREE.Scene(), tractor: { position: new THREE.Vector3(), model: new THREE.Group() }, anchor: () => new THREE.Vector3() });
    const rope = new TowRope({ scene: new THREE.Scene() });
    expect({ chain: placeOf(chain.handHook), rope: placeOf(rope.handHook) }).toEqual({ chain: '[[-0.2,-0.32,-0.43],[0,0,0],[1,1,1]]', rope: '[[-0.2,-0.32,-0.43],[0,0,0],[1,1,1]]' });
  });

  it('the electric fence: no collider, and its light where the fence\'s tick finds it', async () => {
    const { buildElectricFence } = await import('../src/world/electricFenceBuild.ts');
    const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
    const scene = new THREE.Scene();
    buildElectricFence({ scene, layout: LAYOUT, heights });
    const led = scene.getObjectByName('fence led');
    expect(led ? flat(led.getWorldPosition(new THREE.Vector3()).toArray()) : 'none').toBe('[-287.9,36.0194,482.81]');
  });
});
